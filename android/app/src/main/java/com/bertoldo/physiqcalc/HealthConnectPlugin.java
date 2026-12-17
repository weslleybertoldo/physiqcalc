package com.bertoldo.physiqcalc;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.activity.result.ActivityResultLauncher;
import androidx.annotation.NonNull;
import androidx.health.connect.client.HealthConnectClient;
import androidx.health.connect.client.PermissionController;
import androidx.health.connect.client.permission.HealthPermission;
import androidx.health.connect.client.records.SleepSessionRecord;
import androidx.health.connect.client.records.StepsRecord;
import androidx.health.connect.client.request.ReadRecordsRequest;
import androidx.health.connect.client.response.ReadRecordsResponse;
import androidx.health.connect.client.time.TimeRangeFilter;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import kotlin.coroutines.Continuation;
import kotlin.coroutines.CoroutineContext;
import kotlin.coroutines.EmptyCoroutineContext;
import kotlin.coroutines.intrinsics.IntrinsicsKt;
import kotlin.jvm.JvmClassMappingKt;

/**
 * Physiq Fase 3 (02/12/2026) — Ponte nativa Capacitor para o Google Health Connect (leitura opcional de Sono e Passos).
 * Protegido por Build.VERSION.SDK_INT >= 26 para preservar minSdk 24 do app sem quebrar aparelhos antigos.
 *
 * Métodos expostos para src/sono/healthConnect.ts:
 *   disponivel()             -> { disponivel, precisaInstalar?, motivo? }
 *   temPermissao()           -> { concedida, sono, passos }
 *   pedirPermissao()         -> { concedida, sono, passos }
 *   lerUltimosDias({ dias }) -> { itens: [{ data_noite, minutos_dormidos, dispositivo, passos_dia }] }
 *   abrirConfiguracoes()     -> { ok }
 */
@CapacitorPlugin(name = "HealthConnect")
public class HealthConnectPlugin extends Plugin {

    private static final String TAG = "PhysiqHealthConnect";
    private static final String HC_PACKAGE = "com.google.android.apps.healthdata";

    private ActivityResultLauncher<Set<String>> permLauncher;
    private PluginCall chamadaPermissaoPendente;

    @Override
    public void load() {
        super.load();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && getActivity() != null) {
            try {
                permLauncher = getActivity().registerForActivityResult(
                    PermissionController.createRequestPermissionResultContract(),
                    concedidas -> {
                        PluginCall call = chamadaPermissaoPendente;
                        chamadaPermissaoPendente = null;
                        if (call == null) return;
                        boolean sono = concedidas != null && concedidas.contains(permSono());
                        boolean passos = concedidas != null && concedidas.contains(permPassos());
                        JSObject r = new JSObject();
                        r.put("concedida", sono);
                        r.put("sono", sono);
                        r.put("passos", passos);
                        call.resolve(r);
                    }
                );
            } catch (Throwable t) {
                Log.w(TAG, "launcher_indisponivel: " + t.getClass().getSimpleName());
            }
        }
    }

    private static String permSono() {
        return HealthPermission.getReadPermission(JvmClassMappingKt.getKotlinClass(SleepSessionRecord.class));
    }

    private static String permPassos() {
        return HealthPermission.getReadPermission(JvmClassMappingKt.getKotlinClass(StepsRecord.class));
    }

    private static Set<String> permissoesDesejadas() {
        Set<String> s = new HashSet<>();
        s.add(permSono());
        s.add(permPassos());
        return s;
    }

    @PluginMethod
    public void disponivel(PluginCall call) {
        JSObject r = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            r.put("disponivel", false);
            r.put("precisaInstalar", false);
            r.put("motivo", "android_antigo");
            call.resolve(r);
            return;
        }
        try {
            int status = HealthConnectClient.getSdkStatus(getContext(), HC_PACKAGE);
            if (status == HealthConnectClient.SDK_AVAILABLE) {
                r.put("disponivel", true);
                r.put("precisaInstalar", false);
            } else if (status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
                r.put("disponivel", false);
                r.put("precisaInstalar", true);
                r.put("motivo", "precisa_instalar");
            } else {
                r.put("disponivel", false);
                r.put("precisaInstalar", false);
                r.put("motivo", "indisponivel");
            }
        } catch (Throwable t) {
            r.put("disponivel", false);
            r.put("precisaInstalar", false);
            r.put("motivo", "erro_sdk");
        }
        call.resolve(r);
    }

    @FunctionalInterface
    interface ChamadaSuspend<T> {
        Object executar(Continuation<T> cont) throws Throwable;
    }

    @FunctionalInterface
    interface EntregaResultado {
        void aceitar(Object resultado);
    }

    /**
     * Chama uma função Kotlin suspend a partir de Java tratando OS DOIS retornos válidos da ABI Kotlin:
     * - retorno síncrono imediato (!= COROUTINE_SUSPENDED) — usado no Android 14+ (HealthConnectClientUpsideDownImpl.getGrantedPermissions);
     * - retorno assíncrono (== COROUTINE_SUSPENDED), quando o resultado chega via Continuation.resumeWith.
     * Sem checar o valor de retorno síncrono, resumeWith nunca é chamado no Android 14+ e a Promise no JS trava para sempre.
     */
    static <T> void executarSuspend(ChamadaSuspend<T> chamada, EntregaResultado aoTerminar) {
        AtomicBoolean entregue = new AtomicBoolean(false);
        EntregaResultado finalizar = resultado -> {
            if (entregue.compareAndSet(false, true)) {
                aoTerminar.aceitar(resultado);
            }
        };
        Continuation<T> cont = new Continuation<T>() {
            @NonNull
            @Override
            public CoroutineContext getContext() {
                return EmptyCoroutineContext.INSTANCE;
            }

            @Override
            public void resumeWith(@NonNull Object o) {
                finalizar.aceitar(o);
            }
        };
        try {
            Object ret = chamada.executar(cont);
            if (ret != IntrinsicsKt.getCOROUTINE_SUSPENDED()) {
                finalizar.aceitar(ret);
            }
        } catch (Throwable t) {
            finalizar.aceitar(t);
        }
    }

    @PluginMethod
    public void temPermissao(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            resolverPerm(call, false, false);
            return;
        }
        try {
            HealthConnectClient client = HealthConnectClient.getOrCreate(getContext());
            executarSuspend(
                cont -> client.getPermissionController().getGrantedPermissions(cont),
                o -> {
                    try {
                        @SuppressWarnings("unchecked")
                        Set<String> granted = (o instanceof Set<?>) ? (Set<String>) o : Collections.emptySet();
                        boolean sono = granted.contains(permSono());
                        boolean passos = granted.contains(permPassos());
                        resolverPerm(call, sono, passos);
                    } catch (Throwable t) {
                        resolverPerm(call, false, false);
                    }
                }
            );
        } catch (Throwable t) {
            resolverPerm(call, false, false);
        }
    }

    @PluginMethod
    public void pedirPermissao(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || permLauncher == null) {
            resolverPerm(call, false, false);
            return;
        }
        try {
            chamadaPermissaoPendente = call;
            getActivity().runOnUiThread(() -> {
                try {
                    permLauncher.launch(permissoesDesejadas());
                } catch (Throwable t) {
                    chamadaPermissaoPendente = null;
                    resolverPerm(call, false, false);
                }
            });
        } catch (Throwable t) {
            chamadaPermissaoPendente = null;
            resolverPerm(call, false, false);
        }
    }

    @PluginMethod
    public void lerUltimosDias(PluginCall call) {
        JSObject vazio = new JSObject();
        vazio.put("itens", new JSArray());
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            call.resolve(vazio);
            return;
        }
        int dias = Math.max(1, Math.min(31, call.getInt("dias", 14)));
        try {
            HealthConnectClient client = HealthConnectClient.getOrCreate(getContext());
            Instant fim = Instant.now();
            Instant inicio = fim.minus(dias, ChronoUnit.DAYS);
            TimeRangeFilter faixa = TimeRangeFilter.between(inicio, fim);

            CompletableFuture<List<SleepSessionRecord>> futSono = lerRegistros(
                client,
                new ReadRecordsRequest<>(
                    JvmClassMappingKt.getKotlinClass(SleepSessionRecord.class),
                    faixa,
                    Collections.emptySet(),
                    true,
                    200,
                    null
                )
            );
            CompletableFuture<List<StepsRecord>> futPassos = lerRegistros(
                client,
                new ReadRecordsRequest<>(
                    JvmClassMappingKt.getKotlinClass(StepsRecord.class),
                    faixa,
                    Collections.emptySet(),
                    true,
                    500,
                    null
                )
            );

            CompletableFuture.allOf(futSono, futPassos).whenComplete((ignored, err) -> {
                try {
                    List<SleepSessionRecord> sessoes = futSono.getNow(Collections.emptyList());
                    List<StepsRecord> passosLista = futPassos.getNow(Collections.emptyList());
                    JSArray itens = agregar(sessoes, passosLista);
                    JSObject resp = new JSObject();
                    resp.put("itens", itens);
                    call.resolve(resp);
                } catch (Throwable t) {
                    call.resolve(vazio);
                }
            });
        } catch (Throwable t) {
            call.resolve(vazio);
        }
    }

    @PluginMethod
    public void abrirConfiguracoes(PluginCall call) {
        JSObject r = new JSObject();
        try {
            Context ctx = getContext();
            int status = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? HealthConnectClient.getSdkStatus(ctx, HC_PACKAGE)
                : HealthConnectClient.SDK_UNAVAILABLE;
            if (status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
                Intent market = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("market://details?id=" + HC_PACKAGE + "&url=healthconnect%3A%2F%2Fonboarding")
                );
                market.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(market);
                r.put("ok", true);
                call.resolve(r);
                return;
            }
            // No Android 14+ (e em MIUI/HyperOS) resolveActivity pode retornar null mesmo com a tela disponível:
            // tentamos abrir diretamente em cascata antes de cair nas configurações do próprio app.
            Intent[] tentativas = new Intent[] {
                new Intent("android.health.connect.action.HEALTH_CONNECT_SETTINGS"),
                new Intent("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS"),
                new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", ctx.getPackageName(), null)),
            };
            boolean abriu = false;
            for (Intent intent : tentativas) {
                try {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(intent);
                    abriu = true;
                    break;
                } catch (Throwable ignored) {
                    // tenta o próximo fallback
                }
            }
            r.put("ok", abriu);
        } catch (Throwable t) {
            r.put("ok", false);
        }
        call.resolve(r);
    }

    private static <T extends androidx.health.connect.client.records.Record> CompletableFuture<List<T>> lerRegistros(
        HealthConnectClient client,
        ReadRecordsRequest<T> req
    ) {
        CompletableFuture<List<T>> fut = new CompletableFuture<>();
        executarSuspend(
            cont -> client.readRecords(req, cont),
            o -> {
                try {
                    if (o instanceof ReadRecordsResponse<?>) {
                        @SuppressWarnings("unchecked")
                        ReadRecordsResponse<T> resp = (ReadRecordsResponse<T>) o;
                        fut.complete(resp.getRecords());
                    } else {
                        fut.complete(Collections.emptyList());
                    }
                } catch (Throwable t) {
                    fut.complete(Collections.emptyList());
                }
            }
        );
        return fut;
    }

    private static JSArray agregar(List<SleepSessionRecord> sessoes, List<StepsRecord> passosLista) {
        ZoneId zona = ZoneId.systemDefault();
        Map<String, Integer> minutosPorDia = new HashMap<>();
        Map<String, String> origemPorDia = new HashMap<>();
        Map<String, Integer> passosPorDia = new HashMap<>();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            for (SleepSessionRecord s : sessoes) {
                long min = Duration.between(s.getStartTime(), s.getEndTime()).toMinutes();
                if (min < 20 || min > 1440) continue;
                LocalDate dataAcordou = s.getEndTime().atZone(zona).toLocalDate();
                String chave = dataAcordou.toString();
                int acumulado = Math.min(1440, minutosPorDia.getOrDefault(chave, 0) + (int) min);
                minutosPorDia.put(chave, acumulado);
                if (!origemPorDia.containsKey(chave) && s.getMetadata() != null && s.getMetadata().getDataOrigin() != null) {
                    origemPorDia.put(chave, nomeAmigavel(s.getMetadata().getDataOrigin().getPackageName()));
                }
            }
            for (StepsRecord p : passosLista) {
                LocalDate data = p.getEndTime().atZone(zona).toLocalDate();
                String chave = data.toString();
                long atual = passosPorDia.getOrDefault(chave, 0);
                long soma = Math.min(200000L, atual + p.getCount());
                passosPorDia.put(chave, (int) soma);
            }
        }

        JSArray out = new JSArray();
        for (Map.Entry<String, Integer> e : minutosPorDia.entrySet()) {
            int min = e.getValue();
            if (min < 30 || min > 1440) continue;
            JSObject obj = new JSObject();
            obj.put("data_noite", e.getKey());
            obj.put("minutos_dormidos", min);
            obj.put("dispositivo", origemPorDia.getOrDefault(e.getKey(), "Health Connect"));
            Integer passos = passosPorDia.get(e.getKey());
            if (passos != null && passos > 0) {
                obj.put("passos_dia", passos);
            }
            out.put(obj);
        }
        return out;
    }

    static String nomeAmigavel(String pacote) {
        if (pacote == null || pacote.isEmpty()) return "Health Connect";
        String p = pacote.toLowerCase();
        if (p.contains("shealth") || p.contains("samsung")) return "Samsung Health";
        if (p.contains("garmin")) return "Garmin";
        if (p.contains("fitbit")) return "Fitbit";
        if (p.contains("huami") || p.contains("zepp")) return "Zepp";
        if (p.contains("xiaomi") || p.contains("wearable")) return "Mi Fitness";
        if (p.contains("fitness") || p.contains("google.android.apps.fitness")) return "Google Fit";
        if (p.contains("huawei")) return "Huawei Saúde";
        return "Health Connect";
    }

    private static void resolverPerm(PluginCall call, boolean sono, boolean passos) {
        JSObject r = new JSObject();
        r.put("concedida", sono);
        r.put("sono", sono);
        r.put("passos", passos);
        call.resolve(r);
    }
}
