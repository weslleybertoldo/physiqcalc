package com.bertoldo.physiqcalc;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import kotlin.coroutines.intrinsics.IntrinsicsKt;
import org.junit.Test;

/**
 * Testes unitários JVM da ponte Kotlin suspend -> Java do HealthConnectPlugin.
 * Garante o funcionamento tanto no Android 14+ (retorno síncrono imediato de getGrantedPermissions)
 * quanto no Android 13 e anteriores (retorno assíncrono via COROUTINE_SUSPENDED + resumeWith).
 */
public class HealthConnectPluginTest {

    @Test
    public void executarSuspend_entregaRetornoSincronoAndroid14() {
        Set<String> esperado = new HashSet<>();
        esperado.add("android.permission.health.READ_SLEEP");

        AtomicReference<Object> recebido = new AtomicReference<>();
        AtomicInteger chamadas = new AtomicInteger(0);

        HealthConnectPlugin.executarSuspend(
            cont -> esperado,
            res -> {
                chamadas.incrementAndGet();
                recebido.set(res);
            }
        );

        assertEquals(1, chamadas.get());
        assertEquals(esperado, recebido.get());
    }

    @Test
    public void executarSuspend_entregaRetornoAssincronoAndroid13() throws Exception {
        Set<String> esperado = Collections.singleton("android.permission.health.READ_STEPS");
        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<Object> recebido = new AtomicReference<>();
        AtomicInteger chamadas = new AtomicInteger(0);

        HealthConnectPlugin.executarSuspend(
            cont -> {
                new Thread(() -> cont.resumeWith(esperado)).start();
                return IntrinsicsKt.getCOROUTINE_SUSPENDED();
            },
            res -> {
                chamadas.incrementAndGet();
                recebido.set(res);
                latch.countDown();
            }
        );

        assertTrue("Callback assíncrono deveria completar em até 2s", latch.await(2, TimeUnit.SECONDS));
        assertEquals(1, chamadas.get());
        assertEquals(esperado, recebido.get());
    }

    @Test
    public void executarSuspend_garanteEntregaUnicaSeResumeWithForChamadoDuasVezes() {
        AtomicInteger chamadas = new AtomicInteger(0);

        HealthConnectPlugin.executarSuspend(
            cont -> {
                cont.resumeWith("primeiro");
                cont.resumeWith("segundo");
                return IntrinsicsKt.getCOROUTINE_SUSPENDED();
            },
            res -> chamadas.incrementAndGet()
        );

        assertEquals(1, chamadas.get());
    }

    @Test
    public void executarSuspend_capturaExcecaoSemTravar() {
        AtomicReference<Object> recebido = new AtomicReference<>();

        HealthConnectPlugin.executarSuspend(
            cont -> {
                throw new IllegalStateException("falha_simulada");
            },
            recebido::set
        );

        assertTrue(recebido.get() instanceof IllegalStateException);
    }

    @Test
    public void nomeAmigavel_mapeiaPrincipaisAppsDeRelogio() {
        assertEquals("Samsung Health", HealthConnectPlugin.nomeAmigavel("com.sec.android.app.shealth"));
        assertEquals("Zepp", HealthConnectPlugin.nomeAmigavel("com.huami.watch.hmwatchmanager"));
        assertEquals("Garmin", HealthConnectPlugin.nomeAmigavel("com.garmin.android.apps.connectmobile"));
        assertEquals("Google Fit", HealthConnectPlugin.nomeAmigavel("com.google.android.apps.fitness"));
        assertEquals("Health Connect", HealthConnectPlugin.nomeAmigavel(null));
    }
}
