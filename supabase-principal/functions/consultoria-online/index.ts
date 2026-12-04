// Physiq Bloco 3 — consultoria-online (banco principal):
// Consultoria individual ao vivo (30 min, R$ 50) via Google Meet na Agenda de alunos sem personal/nutricionista.
// Pagamento direto ao personal via Pix Mercado Pago (créditos acumuláveis: compra 1 ou vários, agenda 1 ou vários),
// ocupa slot real na agenda de bertoldo.code@gmail.com respeitando regras/travas/bloqueios + regra do próximo dia útil,
// cria/atualiza evento no Google Agenda com Google Meet e envia e-mail com política explícita de não reembolso.
//
// verify_jwt = true. Publicar:
//   scripts/deploy_function.sh hkxvtsbwctxkrqzkkdoz supabase-principal/functions consultoria-online true
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { avisarErro } from "../_shared/avisar-erro.ts";
import { criarLog } from "../_shared/log.ts";
import { origemPermitida } from "../_shared/login-regras.ts";
import { ehUuid, schemaDoPedido } from "../_shared/master-regras.ts";
import { criarFreio, faltaNoEmail } from "../_shared/enviar-aluno-regras.ts";
import type { Schema } from "../_shared/convites-regras.ts";
import { credencialDoSchema, mpFetch, type CredencialMp } from "../_shared/cobranca-mp.ts";
import { modoConfere, type PagamentoMp } from "../_shared/cobranca-regras.ts";
import {
  AVISO_SEM_REEMBOLSO,
  DURACAO_CONSULTORIA_MIN,
  PERSONAL_CONSULTORIA_EMAIL_PADRAO,
  PERSONAL_CONSULTORIA_UID_PADRAO,
  VALOR_CONSULTORIA_CENTAVOS,
  VALOR_CONSULTORIA_REAIS,
  assuntoEmailConsultoria,
  dataIsoSPDeTimestamp,
  destinoEmailConsultoria,
  hojeIsoSP,
  htmlEmailConsultoria,
  inicioRespeitaProximoDiaUtil,
  primeiroDiaUtilApos,
  reagendamentoDentroDaJanela,
  referenciaConsultoria,
  somarDiasIso,
  textoEmailConsultoria,
  validarQuantidadeCreditos,
  type DadosEmailConsultoria,
} from "../_shared/consultoria-regras.ts";
import { ORCAMENTO_MS, TEMPO_MS, buscarComTempo, prazo } from "../_shared/tempo.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const RESEND_FROM = Deno.env.get("RESEND_FROM") ?? "";
const SITE_URL = Deno.env.get("SITE_URL") ?? "";
const MP_TEST_PAYER_EMAIL = Deno.env.get("MP_TEST_PAYER_EMAIL") ?? "";
const PERSONAL_EMAIL = (Deno.env.get("CONSULTORIA_PERSONAL_EMAIL") ?? PERSONAL_CONSULTORIA_EMAIL_PADRAO).trim().toLowerCase();
const PERSONAL_UID_ENV = (Deno.env.get("CONSULTORIA_PERSONAL_UID") ?? PERSONAL_CONSULTORIA_UID_PADRAO).trim();

const GOOGLE_CLIENT_ID = (Deno.env.get("GOOGLE_CALENDAR_CLIENT_ID") ?? "").trim();
const GOOGLE_CLIENT_SECRET = (Deno.env.get("GOOGLE_CALENDAR_CLIENT_SECRET") ?? "").trim();
const GOOGLE_REFRESH_TOKEN = (Deno.env.get("GOOGLE_CALENDAR_REFRESH_TOKEN") ?? "").trim();
const GOOGLE_CALENDAR_ID = (Deno.env.get("GOOGLE_CALENDAR_ID") ?? "primary").trim();

const log = criarLog("consultoria-online", { avisar: avisarErro });
const freioCompra = criarFreio(15, 60 * 60_000);
const freioAgenda = criarFreio(20, 60 * 60_000);

function cors(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origemPermitida(origin) ? origin! : "https://physiqcalc.com.br",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-schema",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(origin) } });

function googleCalendarConfigurado(): boolean {
  return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && GOOGLE_REFRESH_TOKEN);
}

async function obterAccessTokenGoogle(schema: Schema): Promise<string | null> {
  if (!googleCalendarConfigurado()) return null;
  try {
    const r = await buscarComTempo(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          refresh_token: GOOGLE_REFRESH_TOKEN,
          grant_type: "refresh_token",
        }).toString(),
      },
      TEMPO_MS.google,
    );
    const corpo = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok || typeof corpo.access_token !== "string") {
      log.erro({ codigo: "google_token_falhou", schema, status: r.status });
      return null;
    }
    return corpo.access_token;
  } catch (e) {
    log.excecao(e, { codigo: "google_token_rede", schema });
    return null;
  }
}

async function criarEventoGoogleMeet(
  schema: Schema,
  params: { agendamentoId: string; inicioIso: string; fimIso: string; nomeAluno: string; emailAluno: string },
): Promise<{ eventId: string | null; meetLink: string | null; erro: string | null }> {
  if (schema === "staging") {
    return {
      eventId: `staging-evt-${params.agendamentoId.slice(0, 8)}`,
      meetLink: `https://meet.google.com/stg-${params.agendamentoId.slice(0, 4)}-${params.agendamentoId.slice(9, 13)}`,
      erro: null,
    };
  }
  const accessToken = await obterAccessTokenGoogle(schema);
  if (!accessToken) return { eventId: null, meetLink: null, erro: "google_nao_configurado" };
  try {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events?conferenceDataVersion=1&sendUpdates=all`;
    const r = await buscarComTempo(
      url,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: `Consultoria Online Physiq · ${params.nomeAluno}`,
          description: `Avaliação individual ao vivo (${DURACAO_CONSULTORIA_MIN} min) com Personal Trainer pelo Physiq.\nAluno: ${params.nomeAluno} (${params.emailAluno})\n\nImportante: ${AVISO_SEM_REEMBOLSO}`,
          start: { dateTime: params.inicioIso, timeZone: "America/Sao_Paulo" },
          end: { dateTime: params.fimIso, timeZone: "America/Sao_Paulo" },
          attendees: [{ email: PERSONAL_EMAIL }, { email: params.emailAluno }],
          conferenceData: {
            createRequest: {
              requestId: params.agendamentoId,
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
        }),
      },
      TEMPO_MS.google,
    );
    const corpo = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) {
      log.erro({ codigo: "google_evento_falhou", schema, status: r.status });
      return { eventId: null, meetLink: null, erro: `google_${r.status}` };
    }
    const conf = corpo.conferenceData as { entryPoints?: Array<{ uri?: string; entryPointType?: string }> } | undefined;
    const videoEntry = conf?.entryPoints?.find((ep) => ep.entryPointType === "video")?.uri;
    const meetLink =
      (typeof corpo.hangoutLink === "string" && corpo.hangoutLink) ||
      (typeof videoEntry === "string" ? videoEntry : null);
    return { eventId: typeof corpo.id === "string" ? corpo.id : null, meetLink, erro: null };
  } catch (e) {
    log.excecao(e, { codigo: "google_evento_rede", schema });
    return { eventId: null, meetLink: null, erro: "google_rede" };
  }
}

async function atualizarEventoGoogleMeet(
  schema: Schema,
  eventId: string,
  inicioIso: string,
  fimIso: string,
): Promise<{ ok: boolean; erro: string | null }> {
  if (schema === "staging") return { ok: true, erro: null };
  const accessToken = await obterAccessTokenGoogle(schema);
  if (!accessToken) return { ok: false, erro: "google_nao_configurado" };
  try {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events/${encodeURIComponent(eventId)}?sendUpdates=all`;
    const r = await buscarComTempo(
      url,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          start: { dateTime: inicioIso, timeZone: "America/Sao_Paulo" },
          end: { dateTime: fimIso, timeZone: "America/Sao_Paulo" },
        }),
      },
      TEMPO_MS.google,
    );
    if (!r.ok) {
      log.erro({ codigo: "google_patch_falhou", schema, status: r.status });
      return { ok: false, erro: `google_${r.status}` };
    }
    return { ok: true, erro: null };
  } catch (e) {
    log.excecao(e, { codigo: "google_patch_rede", schema });
    return { ok: false, erro: "google_rede" };
  }
}

async function cancelarEventoGoogleMeet(schema: Schema, eventId: string): Promise<void> {
  if (schema === "staging") return;
  const accessToken = await obterAccessTokenGoogle(schema);
  if (!accessToken) return;
  try {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(GOOGLE_CALENDAR_ID)}/events/${encodeURIComponent(eventId)}?sendUpdates=all`;
    const r = await buscarComTempo(url, { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } }, TEMPO_MS.google);
    if (!r.ok && r.status !== 404 && r.status !== 410) {
      log.aviso({ codigo: "google_delete_falhou", schema, status: r.status });
    }
  } catch (e) {
    log.excecao(e, { codigo: "google_delete_rede", schema });
  }
}

async function enviarEmailConsultoria(schema: Schema, paraOriginal: string, dados: DadosEmailConsultoria): Promise<boolean> {
  const falta = faltaNoEmail(schema, { resendApiKey: RESEND_API_KEY, resendFrom: RESEND_FROM, siteUrl: SITE_URL });
  if (falta.length) return false;
  const destino = destinoEmailConsultoria(schema, paraOriginal);
  const d: DadosEmailConsultoria = { ...dados, paraTeste: destino.teste ? paraOriginal : null };
  try {
    const r = await buscarComTempo(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          from: RESEND_FROM,
          to: [destino.para],
          subject: assuntoEmailConsultoria(d),
          html: htmlEmailConsultoria(d),
          text: textoEmailConsultoria(d),
        }),
      },
      TEMPO_MS.email,
    );
    if (!r.ok) {
      log.erro({ codigo: "resend_consultoria_falhou", schema, status: r.status });
      return false;
    }
    return true;
  } catch (e) {
    log.excecao(e, { codigo: "resend_consultoria_rede", schema });
    return false;
  }
}

async function resolverAgendaDoPersonal(
  db: SupabaseClient,
  schema: Schema,
): Promise<{ personalId: string; calendarioId: string; contaId: string | null; regras: Record<string, unknown> } | null> {
  let personalId = PERSONAL_UID_ENV;
  const { data: cals, error: eCal } = await db
    .from("calendarios")
    .select("id, conta_id, nutricionista_id, padrao")
    .eq("nutricionista_id", personalId)
    .is("deleted_at", null)
    .order("padrao", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1);
  if (eCal) throw eCal;
  let cal = ((cals ?? []) as Array<{ id: string; conta_id: string | null; nutricionista_id?: string }>)[0];
  if (!cal?.id && schema === "staging") {
    const { data: calsStg, error: eStg } = await db
      .from("calendarios")
      .select("id, conta_id, nutricionista_id, padrao")
      .is("deleted_at", null)
      .order("padrao", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(1);
    if (eStg) throw eStg;
    cal = ((calsStg ?? []) as Array<{ id: string; conta_id: string | null; nutricionista_id?: string }>)[0];
    if (cal?.nutricionista_id) personalId = cal.nutricionista_id;
  }
  if (!cal?.id) return null;

  const { data: regrasRaw, error: eReg } = await db.rpc("agenda_regras_de", { p_prof: personalId });
  if (eReg) throw eReg;
  return {
    personalId,
    calendarioId: cal.id,
    contaId: cal.conta_id ?? null,
    regras: (regrasRaw ?? {}) as Record<string, unknown>,
  };
}

async function alunoTemProfissional(db: SupabaseClient, uid: string): Promise<boolean> {
  const { data, error } = await db
    .from("pacientes")
    .select("id, conta:contas!inner(origem)")
    .eq("user_id", uid)
    .eq("ativo", true)
    .is("deleted_at", null)
    .limit(20);
  if (error) throw error;
  const lista = (data ?? []) as Array<{ conta?: { origem?: string } | Array<{ origem?: string }> }>;
  return lista.some((p) => {
    const origem = Array.isArray(p.conta) ? p.conta[0]?.origem : p.conta?.origem;
    return origem !== "app";
  });
}

async function conferirPagamentoNoMp(
  db: SupabaseClient,
  schema: Schema,
  compra: { id: string; mp_payment_id: string | null; status: string },
  cred: CredencialMp,
): Promise<boolean> {
  if (compra.status === "pago") return true;
  if (!compra.mp_payment_id) return false;
  const p = prazo(ORCAMENTO_MS.usuario);
  const { status, body } = await mpFetch<PagamentoMp>(
    cred,
    `/v1/payments/${encodeURIComponent(compra.mp_payment_id)}`,
    {},
    { prazo: p },
  );
  if (status !== 200 || !body) return false;
  if (!modoConfere(schema, body.live_mode)) return false;
  if (body.status === "approved") {
    const agora = new Date().toISOString();
    const { error } = await db
      .from("consultoria_compras")
      .update({ status: "pago", pago_em: agora, updated_at: agora })
      .eq("id", compra.id)
      .eq("status", "pendente");
    if (error) throw error;
    return true;
  }
  if (body.status === "cancelled" || body.status === "rejected") {
    const { error } = await db
      .from("consultoria_compras")
      .update({ status: "cancelado", updated_at: new Date().toISOString() })
      .eq("id", compra.id)
      .eq("status", "pendente");
    if (error) throw error;
  }
  return false;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return json({ ok: false, erro: "metodo" }, 405, origin);

  const schema = schemaDoPedido(req.headers.get("x-schema"));
  if (!schema) return json({ ok: false, erro: "schema_invalido" }, 400, origin);

  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ") || auth.length < 20) return json({ ok: false, erro: "sem_login" }, 401, origin);
  const token = auth.slice(7).trim();

  let corpo: Record<string, unknown> = {};
  try {
    corpo = (await req.json()) as Record<string, unknown>;
  } catch {
    corpo = {};
  }
  const acao = String(corpo.acao ?? "").trim();

  const comoPessoa = createClient(SUPABASE_URL, ANON, {
    db: { schema },
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: ud, error: eu } = await comoPessoa.auth.getUser(token);
  if (eu || !ud?.user) return json({ ok: false, erro: "sem_login" }, 401, origin);

  const uid = ud.user.id;
  const emailAluno = String(ud.user.email ?? "").trim().toLowerCase();
  const db = createClient(SUPABASE_URL, SERVICE_ROLE, { db: { schema }, auth: { persistSession: false } });
  const cred: CredencialMp = credencialDoSchema(schema);

  try {
    const { data: perf, error: ePerf } = await db.from("profiles").select("nome").eq("id", uid).maybeSingle();
    if (ePerf) throw ePerf;
    const nomeMeta = typeof ud.user.user_metadata?.nome === "string" ? ud.user.user_metadata.nome : "";
    const nomeAluno = (((perf as { nome?: string | null } | null)?.nome ?? nomeMeta).trim() || emailAluno.split("@")[0] || "Aluno");

    if (acao === "status") {
      const [temProf, agendaProf, comprasRes, agsRes] = await Promise.all([
        alunoTemProfissional(db, uid),
        resolverAgendaDoPersonal(db, schema),
        db
          .from("consultoria_compras")
          .select("id, quantidade_total, quantidade_usada, valor_unitario_centavos, valor_total_centavos, status, mp_payment_id, pix_qr_base64, pix_copia_cola, pix_expira_em, pago_em, created_at")
          .eq("user_id", uid)
          .order("created_at", { ascending: false })
          .limit(30),
        db
          .from("consultoria_agendamentos")
          .select("id, compra_id, agendamento_id, google_event_id, meet_link, created_at, agendamento:agendamentos!inner(id, inicio, fim, status, reagendamentos)")
          .eq("user_id", uid)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      if (comprasRes.error) throw comprasRes.error;
      if (agsRes.error) throw agsRes.error;

      type CompraRow = {
        id: string;
        quantidade_total: number;
        quantidade_usada: number;
        valor_unitario_centavos: number;
        valor_total_centavos: number;
        status: string;
        mp_payment_id: string | null;
        pix_qr_base64: string | null;
        pix_copia_cola: string | null;
        pix_expira_em: string | null;
        pago_em: string | null;
        created_at: string;
      };
      const compras = (comprasRes.data ?? []) as CompraRow[];
      const agoraMs = Date.now();

      // Conferir compras pendentes recentes no MP (melhor esforço sem derrubar)
      for (const c of compras) {
        if (c.status === "pendente" && c.mp_payment_id && (!c.pix_expira_em || new Date(c.pix_expira_em).getTime() > agoraMs)) {
          try {
            const pago = await conferirPagamentoNoMp(db, schema, c, cred);
            if (pago) c.status = "pago";
          } catch (e) {
            log.aviso({ codigo: "conferir_status_mp_falhou", schema, msg: String(e) });
          }
        }
      }

      const creditosDisponiveis = compras
        .filter((c) => c.status === "pago")
        .reduce((acc, c) => acc + Math.max(0, c.quantidade_total - c.quantidade_usada), 0);
      const comprasPendentes = compras.filter(
        (c) => c.status === "pendente" && (!c.pix_expira_em || new Date(c.pix_expira_em).getTime() > agoraMs),
      );

      const regras = agendaProf?.regras ?? { reagendamentos_max: 1, janela_reagendamento: "mes", desistencia: true, slot_minutos: 30 };
      const maxReag = Number(regras.reagendamentos_max ?? 1);

      const agendamentos = ((agsRes.data ?? []) as Array<Record<string, unknown>>).map((row) => {
        const ag = (Array.isArray(row.agendamento) ? row.agendamento[0] : row.agendamento) as Record<string, unknown>;
        const inicio = String(ag?.inicio ?? "");
        const st = String(ag?.status ?? "confirmado");
        const reag = Number(ag?.reagendamentos ?? 0);
        const futura = new Date(inicio).getTime() > agoraMs;
        const cancelada = st === "desmarcado" || st === "paciente_desmarcou";
        return {
          id: String(row.id),
          agendamento_id: String(row.agendamento_id),
          inicio,
          fim: String(ag?.fim ?? ""),
          status: st,
          reagendamentos: reag,
          meet_link: (row.meet_link as string | null) ?? null,
          pode_reagendar: futura && !cancelada && reag < maxReag,
          pode_cancelar: futura && !cancelada,
        };
      });

      return json(
        {
          ok: true,
          tem_profissional: temProf,
          agenda_ativa: Boolean(agendaProf),
          google_agenda_ativo: schema === "staging" || googleCalendarConfigurado(),
          valor_reais: VALOR_CONSULTORIA_REAIS,
          duracao_minutos: DURACAO_CONSULTORIA_MIN,
          primeiro_dia_disponivel: primeiroDiaUtilApos(hojeIsoSP()),
          aviso_sem_reembolso: AVISO_SEM_REEMBOLSO,
          creditos_disponiveis: creditosDisponiveis,
          compras_pendentes: comprasPendentes,
          agendamentos,
          regras,
        },
        200,
        origin,
      );
    }

    if (acao === "comprar") {
      if (!freioCompra(`${schema}:${uid}`)) return json({ ok: false, erro: "muitas_tentativas" }, 429, origin);
      const qtd = validarQuantidadeCreditos(corpo.quantidade ?? 1);
      if (!qtd) return json({ ok: false, erro: "quantidade_invalida" }, 400, origin);

      const totalCentavos = qtd * VALOR_CONSULTORIA_CENTAVOS;
      const totalReais = Number((totalCentavos / 100).toFixed(2));
      const { data: compra, error: eIns } = await db
        .from("consultoria_compras")
        .insert({
          user_id: uid,
          email_aluno: emailAluno || "aluno@physiqcalc.com.br",
          nome_aluno: nomeAluno,
          quantidade_total: qtd,
          valor_unitario_centavos: VALOR_CONSULTORIA_CENTAVOS,
          valor_total_centavos: totalCentavos,
          status: "pendente",
        })
        .select("id")
        .single();
      if (eIns || !compra) throw eIns ?? new Error("falha_inserir_compra");
      const compraId = String((compra as { id: string }).id);

      const expiraDate = new Date(Date.now() + 30 * 60_000);
      const expira = expiraDate.toISOString();
      const expiraMp = expira.replace("Z", "-00:00");
      const payerEmail = schema === "staging" && MP_TEST_PAYER_EMAIL ? MP_TEST_PAYER_EMAIL : emailAluno || "aluno@physiqcalc.com.br";
      const p = prazo(ORCAMENTO_MS.usuario);
      const mpRes = await mpFetch<Record<string, unknown>>(
        cred,
        "/v1/payments",
        {
          method: "POST",
          headers: { "X-Idempotency-Key": `consultoria-${compraId}` },
          body: JSON.stringify({
            transaction_amount: totalReais,
            description: `Consultoria individual ao vivo (${qtd}x ${DURACAO_CONSULTORIA_MIN} min) com Personal Trainer`.slice(0, 120),
            payment_method_id: "pix",
            date_of_expiration: expiraMp,
            external_reference: referenciaConsultoria(schema, compraId),
            notification_url: `${SUPABASE_URL}/functions/v1/mp-webhook-aluno?schema=${schema}`,
            payer: { email: payerEmail },
          }),
        },
        { prazo: p },
      );

      if (mpRes.status < 200 || mpRes.status >= 300 || !mpRes.body?.id) {
        log.erro({ codigo: "mp_pix_consultoria_falhou", schema, status: mpRes.status });
        if (schema === "staging" && mpRes.status >= 500) {
          const simId = `sim-${crypto.randomUUID()}`;
          const simCode = "SIMULADO-SANDBOX-MP-INDISPONIVEL";
          const { error: eSim } = await db
            .from("consultoria_compras")
            .update({ mp_payment_id: simId, pix_copia_cola: simCode, pix_expira_em: expira, updated_at: new Date().toISOString() })
            .eq("id", compraId);
          if (eSim) throw eSim;
          return json(
            {
              ok: true,
              simulado: true,
              compra: {
                id: compraId,
                quantidade_total: qtd,
                valor_total_centavos: totalCentavos,
                mp_payment_id: simId,
                pix_copia_cola: simCode,
                pix_qr_base64: null,
                pix_expira_em: expira,
                status: "pendente",
              },
            },
            200,
            origin,
          );
        }
        const { error: eDel } = await db.from("consultoria_compras").delete().eq("id", compraId);
        if (eDel) log.aviso({ codigo: "limpar_compra_falhou", schema });
        return json({ ok: false, erro: "mp_indisponivel" }, 502, origin);
      }

      const poi = mpRes.body.point_of_interaction as { transaction_data?: { qr_code?: string; qr_code_base64?: string } } | undefined;
      const qrCode = poi?.transaction_data?.qr_code ?? null;
      const qrBase64 = poi?.transaction_data?.qr_code_base64 ?? null;
      const mpPaymentId = String(mpRes.body.id);

      const { error: eUpd } = await db
        .from("consultoria_compras")
        .update({
          mp_payment_id: mpPaymentId,
          pix_copia_cola: qrCode,
          pix_qr_base64: qrBase64,
          pix_expira_em: expira,
          updated_at: new Date().toISOString(),
        })
        .eq("id", compraId);
      if (eUpd) throw eUpd;

      return json(
        {
          ok: true,
          compra: {
            id: compraId,
            quantidade_total: qtd,
            valor_total_centavos: totalCentavos,
            mp_payment_id: mpPaymentId,
            pix_copia_cola: qrCode,
            pix_qr_base64: qrBase64,
            pix_expira_em: expira,
            status: "pendente",
          },
        },
        200,
        origin,
      );
    }

    if (acao === "conferir_compra") {
      const compraId = String(corpo.compra_id ?? "");
      if (!ehUuid(compraId)) return json({ ok: false, erro: "compra_invalida" }, 400, origin);
      const { data: c, error: eC } = await db
        .from("consultoria_compras")
        .select("id, mp_payment_id, status")
        .eq("id", compraId)
        .eq("user_id", uid)
        .maybeSingle();
      if (eC) throw eC;
      if (!c) return json({ ok: false, erro: "compra_inexistente" }, 404, origin);
      const pago = await conferirPagamentoNoMp(
        db,
        schema,
        c as { id: string; mp_payment_id: string | null; status: string },
        cred,
      );
      return json({ ok: true, pago, status: pago ? "pago" : (c as { status: string }).status }, 200, origin);
    }

    if (acao === "simular_aprovacao") {
      if (schema !== "staging") return json({ ok: false, erro: "so_em_staging" }, 403, origin);
      const compraId = String(corpo.compra_id ?? "");
      if (!ehUuid(compraId)) return json({ ok: false, erro: "compra_invalida" }, 400, origin);
      const agora = new Date().toISOString();
      const { data: upd, error: eUpd } = await db
        .from("consultoria_compras")
        .update({ status: "pago", pago_em: agora, updated_at: agora })
        .eq("id", compraId)
        .eq("user_id", uid)
        .select("id, status, quantidade_total")
        .maybeSingle();
      if (eUpd) throw eUpd;
      if (!upd) return json({ ok: false, erro: "compra_inexistente" }, 404, origin);
      return json({ ok: true, compra: upd }, 200, origin);
    }

    if (acao === "horarios") {
      const agendaProf = await resolverAgendaDoPersonal(db, schema);
      if (!agendaProf) return json({ ok: false, erro: "agenda_indisponivel" }, 503, origin);
      const minimo = primeiroDiaUtilApos(hojeIsoSP());
      const deReq = typeof corpo.de === "string" && /^\d{4}-\d{2}-\d{2}$/.test(corpo.de) ? corpo.de : minimo;
      const de = deReq < minimo ? minimo : deReq;
      const maxAte = somarDiasIso(de, 30);
      const ateReq = typeof corpo.ate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(corpo.ate) ? corpo.ate : maxAte;
      const ate = ateReq > maxAte ? maxAte : ateReq < de ? de : ateReq;
      const ignorar = typeof corpo.ignorar_agendamento_id === "string" && ehUuid(corpo.ignorar_agendamento_id) ? corpo.ignorar_agendamento_id : null;

      const { data: slots, error: eSlots } = await db.rpc("agenda_slots", {
        p_prof: agendaProf.personalId,
        p_calendario: agendaProf.calendarioId,
        p_de: de,
        p_ate: ate,
        p_duracao: DURACAO_CONSULTORIA_MIN,
        p_ignorar: ignorar,
      });
      if (eSlots) throw eSlots;
      const livres = ((slots ?? []) as Array<{ s_inicio: string; s_fim: string; s_estado: string }>)
        .filter((s) => s.s_estado === "livre" && (dataIsoSPDeTimestamp(s.s_inicio) ?? "") >= minimo)
        .map((s) => ({ inicio: s.s_inicio, fim: s.s_fim }));

      return json({ ok: true, primeiro_dia_disponivel: minimo, horarios: livres, regras: agendaProf.regras }, 200, origin);
    }

    if (acao === "agendar") {
      if (!freioAgenda(`${schema}:${uid}`)) return json({ ok: false, erro: "muitas_tentativas" }, 429, origin);
      if (corpo.aceitou_sem_reembolso !== true) return json({ ok: false, erro: "precisa_aceitar_sem_reembolso" }, 400, origin);
      const inicioIso = String(corpo.inicio ?? "").trim();
      const dataSlot = dataIsoSPDeTimestamp(inicioIso);
      if (!dataSlot) return json({ ok: false, erro: "horario_invalido" }, 400, origin);
      if (!inicioRespeitaProximoDiaUtil(inicioIso)) return json({ ok: false, erro: "somente_proximo_dia_util" }, 400, origin);

      const agendaProf = await resolverAgendaDoPersonal(db, schema);
      if (!agendaProf) return json({ ok: false, erro: "agenda_indisponivel" }, 503, origin);

      // Confirma que o slot está livre na agenda real do personal
      const { data: slots, error: eSlots } = await db.rpc("agenda_slots", {
        p_prof: agendaProf.personalId,
        p_calendario: agendaProf.calendarioId,
        p_de: dataSlot,
        p_ate: dataSlot,
        p_duracao: DURACAO_CONSULTORIA_MIN,
        p_ignorar: null,
      });
      if (eSlots) throw eSlots;
      const alvoMs = new Date(inicioIso).getTime();
      const slotLivre = ((slots ?? []) as Array<{ s_inicio: string; s_fim: string; s_estado: string }>).find(
        (s) => s.s_estado === "livre" && new Date(s.s_inicio).getTime() === alvoMs,
      );
      if (!slotLivre) return json({ ok: false, erro: "horario_ocupado" }, 409, origin);

      // Consumir 1 crédito atomicamente
      const { data: comprasPagas, error: eComp } = await db
        .from("consultoria_compras")
        .select("id, quantidade_total, quantidade_usada")
        .eq("user_id", uid)
        .eq("status", "pago")
        .order("created_at", { ascending: true })
        .limit(50);
      if (eComp) throw eComp;
      const compraDisponivel = ((comprasPagas ?? []) as Array<{ id: string; quantidade_total: number; quantidade_usada: number }>).find(
        (c) => c.quantidade_usada < c.quantidade_total,
      );
      if (!compraDisponivel) return json({ ok: false, erro: "sem_creditos" }, 402, origin);

      const { data: deb, error: eDeb } = await db
        .from("consultoria_compras")
        .update({ quantidade_usada: compraDisponivel.quantidade_usada + 1, updated_at: new Date().toISOString() })
        .eq("id", compraDisponivel.id)
        .eq("quantidade_usada", compraDisponivel.quantidade_usada)
        .select("id")
        .maybeSingle();
      if (eDeb) throw eDeb;
      if (!deb) return json({ ok: false, erro: "concorrencia_credito" }, 409, origin);

      // Inserir na agenda real do personal (ocupa o slot!)
      const { data: agCriado, error: eAg } = await db
        .from("agendamentos")
        .insert({
          nutricionista_id: agendaProf.personalId,
          calendario_id: agendaProf.calendarioId,
          conta_id: agendaProf.contaId,
          paciente_id: null,
          titulo: `Consultoria Online · ${nomeAluno}`,
          inicio: slotLivre.s_inicio,
          fim: slotLivre.s_fim,
          dia_inteiro: false,
          status: "confirmado",
          confirmacao: "confirmado",
          modulo: "treino",
          origem: "aluno",
          observacao: `Consultoria individual ao vivo (${DURACAO_CONSULTORIA_MIN} min) via Google Meet.\nAluno: ${nomeAluno} (${emailAluno}).\n${AVISO_SEM_REEMBOLSO}`,
        })
        .select("id")
        .single();
      if (eAg || !agCriado) {
        // Estornar o débito de crédito se a inserção na agenda falhar
        const { error: eEst } = await db
          .from("consultoria_compras")
          .update({ quantidade_usada: compraDisponivel.quantidade_usada, updated_at: new Date().toISOString() })
          .eq("id", compraDisponivel.id);
        if (eEst) log.erro({ codigo: "estorno_credito_falhou", schema });
        throw eAg ?? new Error("falha_inserir_agendamento");
      }
      const agendamentoId = String((agCriado as { id: string }).id);

      // Criar evento no Google Agenda + Meet
      const gcal = await criarEventoGoogleMeet(schema, {
        agendamentoId,
        inicioIso: slotLivre.s_inicio,
        fimIso: slotLivre.s_fim,
        nomeAluno,
        emailAluno,
      });

      const { data: cons, error: eCons } = await db
        .from("consultoria_agendamentos")
        .insert({
          user_id: uid,
          compra_id: compraDisponivel.id,
          agendamento_id: agendamentoId,
          profissional_id: agendaProf.personalId,
          email_aluno: emailAluno,
          nome_aluno: nomeAluno,
          google_event_id: gcal.eventId,
          meet_link: gcal.meetLink,
          google_erro: gcal.erro,
        })
        .select("id")
        .single();
      if (eCons) throw eCons;

      const dadosEmail: DadosEmailConsultoria = {
        schema,
        siteUrl: SITE_URL,
        tipo: "agendada",
        inicioIso: slotLivre.s_inicio,
        nomeAluno,
        emailAluno,
        meetLink: gcal.meetLink,
      };
      const [emailAlunoOk] = await Promise.all([
        enviarEmailConsultoria(schema, emailAluno, dadosEmail),
        enviarEmailConsultoria(schema, PERSONAL_EMAIL, dadosEmail),
      ]);

      return json(
        {
          ok: true,
          consultoria: {
            id: String((cons as { id: string }).id),
            agendamento_id: agendamentoId,
            inicio: slotLivre.s_inicio,
            fim: slotLivre.s_fim,
            meet_link: gcal.meetLink,
            google_event_id: gcal.eventId,
            email_enviado: emailAlunoOk,
          },
        },
        200,
        origin,
      );
    }

    if (acao === "reagendar") {
      if (!freioAgenda(`${schema}:${uid}`)) return json({ ok: false, erro: "muitas_tentativas" }, 429, origin);
      const consultoriaId = String(corpo.consultoria_id ?? "");
      const novoInicioIso = String(corpo.novo_inicio ?? "").trim();
      if (!ehUuid(consultoriaId)) return json({ ok: false, erro: "consultoria_invalida" }, 400, origin);
      const novaData = dataIsoSPDeTimestamp(novoInicioIso);
      if (!novaData) return json({ ok: false, erro: "horario_invalido" }, 400, origin);
      if (!inicioRespeitaProximoDiaUtil(novoInicioIso)) return json({ ok: false, erro: "somente_proximo_dia_util" }, 400, origin);

      const { data: row, error: eRow } = await db
        .from("consultoria_agendamentos")
        .select("id, agendamento_id, google_event_id, meet_link, agendamento:agendamentos!inner(id, inicio, fim, status, reagendamentos)")
        .eq("id", consultoriaId)
        .eq("user_id", uid)
        .maybeSingle();
      if (eRow) throw eRow;
      if (!row) return json({ ok: false, erro: "consultoria_inexistente" }, 404, origin);

      const ag = (Array.isArray((row as Record<string, unknown>).agendamento)
        ? ((row as Record<string, unknown>).agendamento as Array<Record<string, unknown>>)[0]
        : (row as Record<string, unknown>).agendamento) as Record<string, unknown>;
      const statusAtual = String(ag.status ?? "");
      if (statusAtual === "desmarcado" || statusAtual === "paciente_desmarcou") return json({ ok: false, erro: "ja_cancelada" }, 409, origin);
      if (new Date(String(ag.inicio)).getTime() <= Date.now()) return json({ ok: false, erro: "consulta_passada" }, 409, origin);

      const agendaProf = await resolverAgendaDoPersonal(db, schema);
      if (!agendaProf) return json({ ok: false, erro: "agenda_indisponivel" }, 503, origin);
      const maxReag = Number(agendaProf.regras.reagendamentos_max ?? 1);
      const janela = (agendaProf.regras.janela_reagendamento as "mes" | "mes_seguinte" | "livre") ?? "mes";
      const reagAtuais = Number(ag.reagendamentos ?? 0);
      if (reagAtuais >= maxReag) return json({ ok: false, erro: "limite_reagendamentos" }, 409, origin);
      if (!reagendamentoDentroDaJanela(String(ag.inicio), novoInicioIso, janela)) {
        return json({ ok: false, erro: "fora_da_janela" }, 409, origin);
      }

      const agendamentoId = String(ag.id);
      const { data: slots, error: eSlots } = await db.rpc("agenda_slots", {
        p_prof: agendaProf.personalId,
        p_calendario: agendaProf.calendarioId,
        p_de: novaData,
        p_ate: novaData,
        p_duracao: DURACAO_CONSULTORIA_MIN,
        p_ignorar: agendamentoId,
      });
      if (eSlots) throw eSlots;
      const alvoMs = new Date(novoInicioIso).getTime();
      const slotLivre = ((slots ?? []) as Array<{ s_inicio: string; s_fim: string; s_estado: string }>).find(
        (s) => s.s_estado === "livre" && new Date(s.s_inicio).getTime() === alvoMs,
      );
      if (!slotLivre) return json({ ok: false, erro: "horario_ocupado" }, 409, origin);

      const { error: eUpdAg } = await db
        .from("agendamentos")
        .update({
          inicio: slotLivre.s_inicio,
          fim: slotLivre.s_fim,
          reagendamentos: reagAtuais + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", agendamentoId);
      if (eUpdAg) throw eUpdAg;

      const googleEventId = (row as { google_event_id?: string | null }).google_event_id ?? null;
      if (googleEventId) {
        const gRes = await atualizarEventoGoogleMeet(schema, googleEventId, slotLivre.s_inicio, slotLivre.s_fim);
        const { error: eGC } = await db
          .from("consultoria_agendamentos")
          .update({ google_erro: gRes.erro, updated_at: new Date().toISOString() })
          .eq("id", consultoriaId);
        if (eGC) log.aviso({ codigo: "atualizar_google_erro_falhou", schema });
      }

      const meetLink = ((row as { meet_link?: string | null }).meet_link ?? null);
      const dadosEmail: DadosEmailConsultoria = {
        schema,
        siteUrl: SITE_URL,
        tipo: "reagendada",
        inicioIso: slotLivre.s_inicio,
        nomeAluno,
        emailAluno,
        meetLink,
      };
      await Promise.all([
        enviarEmailConsultoria(schema, emailAluno, dadosEmail),
        enviarEmailConsultoria(schema, PERSONAL_EMAIL, dadosEmail),
      ]);

      return json(
        { ok: true, inicio: slotLivre.s_inicio, fim: slotLivre.s_fim, reagendamentos: reagAtuais + 1, meet_link: meetLink },
        200,
        origin,
      );
    }

    if (acao === "cancelar") {
      const consultoriaId = String(corpo.consultoria_id ?? "");
      if (!ehUuid(consultoriaId)) return json({ ok: false, erro: "consultoria_invalida" }, 400, origin);
      const { data: row, error: eRow } = await db
        .from("consultoria_agendamentos")
        .select("id, agendamento_id, google_event_id, agendamento:agendamentos!inner(id, inicio, status)")
        .eq("id", consultoriaId)
        .eq("user_id", uid)
        .maybeSingle();
      if (eRow) throw eRow;
      if (!row) return json({ ok: false, erro: "consultoria_inexistente" }, 404, origin);

      const ag = (Array.isArray((row as Record<string, unknown>).agendamento)
        ? ((row as Record<string, unknown>).agendamento as Array<Record<string, unknown>>)[0]
        : (row as Record<string, unknown>).agendamento) as Record<string, unknown>;
      const agendamentoId = String(ag.id);

      const { error: eUpd } = await db
        .from("agendamentos")
        .update({ status: "paciente_desmarcou", confirmacao: "desmarcado", updated_at: new Date().toISOString() })
        .eq("id", agendamentoId);
      if (eUpd) throw eUpd;

      const googleEventId = (row as { google_event_id?: string | null }).google_event_id ?? null;
      if (googleEventId) await cancelarEventoGoogleMeet(schema, googleEventId);

      const dadosEmail: DadosEmailConsultoria = {
        schema,
        siteUrl: SITE_URL,
        tipo: "cancelada",
        inicioIso: String(ag.inicio),
        nomeAluno,
        emailAluno,
        meetLink: null,
      };
      await Promise.all([
        enviarEmailConsultoria(schema, emailAluno, dadosEmail),
        enviarEmailConsultoria(schema, PERSONAL_EMAIL, dadosEmail),
      ]);

      return json({ ok: true, reembolso: false }, 200, origin);
    }

    return json({ ok: false, erro: "acao_invalida" }, 400, origin);
  } catch (err) {
    log.excecao(err, { schema, acao });
    return json({ ok: false, erro: "erro_interno" }, 500, origin);
  }
});
