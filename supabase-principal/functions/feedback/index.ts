// Physiq Bloco 2 — feedback (banco principal): envio de feedback/erro/melhoria com foto opcional (qualquer usuário logado)
// + gestão no Painel Master (listar paginado com foto assinada e alterar status/nota).
//
// POST, headers: Authorization: Bearer <access_token do principal> · x-schema: public|staging. Corpo: { acao, ... }
//   upload_url        { content_type, tamanho }                       → URL assinada de upload (1 uso, bucket privado `feedbacks`)
//   enviar            { tipo, mensagem, tela?, versao_app?, plataforma?, foto_path? } → grava + e-mail para bertoldo.code@gmail.com
//   master_listar     { status?, busca?, pagina? }                    → só master (+2FA): lista paginada (20/pág) + contagens + foto_url
//   master_atualizar  { id, status?, nota_master? }                   → só master (+2FA): atualiza status e/ou nota interna
//
// verify_jwt = true. Publicar:
//   scripts/deploy_function.sh hkxvtsbwctxkrqzkkdoz supabase-principal/functions feedback true
// Segredos: RESEND_API_KEY, RESEND_FROM, SITE_URL (+ os automáticos).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { avisarErro } from "../_shared/avisar-erro.ts";
import { criarLog } from "../_shared/log.ts";
import { claimsDoJwt, origemPermitida } from "../_shared/login-regras.ts";
import { decidirPorta, ehUuid, origemDoApp, schemaDoPedido } from "../_shared/master-regras.ts";
import { criarFreio, faltaNoEmail } from "../_shared/enviar-aluno-regras.ts";
import type { Schema } from "../_shared/convites-regras.ts";
import {
  BUCKET_FEEDBACKS,
  EMAIL_DESTINO_FEEDBACK,
  FEEDBACK_MAX_BYTES,
  assuntoEmailFeedback,
  caminhoFotoFeedback,
  destinoEmailFeedback,
  ehStatusFeedback,
  extensaoFotoFeedback,
  htmlEmailFeedback,
  textoEmailFeedback,
  validarEntradaFeedback,
  type StatusFeedback,
} from "../_shared/feedback-regras.ts";
import { TEMPO_MS, buscarComTempo } from "../_shared/tempo.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const RESEND_FROM = Deno.env.get("RESEND_FROM") ?? "";
const SITE_URL = Deno.env.get("SITE_URL") ?? "";
const log = criarLog("feedback", { avisar: avisarErro });

const URL_API_PROPRIA = "https://api-principal.physiqcalc.com.br";
const urlPropria = (u: string | null | undefined): string | null =>
  u ? u.replace(SUPABASE_URL.replace(/\/+$/, ""), URL_API_PROPRIA) : null;

const POR_PAGINA = 20;
const freioEnvio = criarFreio(10, 60 * 60_000);
const freioUpload = criarFreio(20, 60 * 60_000);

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

async function enviarEmailResend(
  schema: Schema,
  para: string,
  assunto: string,
  html: string,
  texto: string,
): Promise<{ enviado: boolean; id: string | null; erro: string | null }> {
  const falta = faltaNoEmail(schema, { resendApiKey: RESEND_API_KEY, resendFrom: RESEND_FROM, siteUrl: SITE_URL });
  if (falta.length) {
    log.erro({ codigo: "sem_configuracao_email", schema, msg: `falta ${falta.join(", ")}` });
    return { enviado: false, id: null, erro: "sem_resend" };
  }
  try {
    const r = await buscarComTempo(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ from: RESEND_FROM, to: [para], subject: assunto, html, text: texto }),
      },
      TEMPO_MS.email,
    );
    const corpo = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) {
      log.erro({ codigo: "resend_falhou", schema, status: r.status, externo: { resend_erro: corpo.name } });
      return { enviado: false, id: null, erro: `resend_${r.status}` };
    }
    return { enviado: true, id: typeof corpo.id === "string" ? corpo.id : null, erro: null };
  } catch (e) {
    log.excecao(e, { codigo: "resend_rede", schema });
    return { enviado: false, id: null, erro: "resend_rede" };
  }
}

async function verificarMaster(
  db: SupabaseClient,
  uid: string,
  token: string,
  origin: string | null,
): Promise<{ ok: true } | { ok: false; status: number; erro: string }> {
  if (origemDoApp(origin)) return { ok: false, status: 403, erro: "so_no_site" };
  const [{ data: adm, error: eAdm }, { data: perf, error: ePerf }] = await Promise.all([
    db.auth.admin.getUserById(uid),
    db.from("profiles").select("role").eq("id", uid).maybeSingle(),
  ]);
  if (ePerf) throw ePerf;
  const claims = claimsDoJwt(token);
  const decisao = decidirPorta({
    authErro: eAdm,
    usuario: adm?.user
      ? { app_metadata: adm.user.app_metadata as Record<string, unknown> | null, factors: adm.user.factors }
      : null,
    papelPerfil: (perf as { role?: string | null } | null)?.role ?? null,
    aal: claims?.aal ?? null,
  });
  if (decisao === "auth_indisponivel") return { ok: false, status: 503, erro: "auth_indisponivel" };
  if (decisao === "so_master") return { ok: false, status: 403, erro: "so_master" };
  if (decisao === "precisa_2fa") return { ok: false, status: 403, erro: "precisa_2fa" };
  return { ok: true };
}

interface LinhaFeedback {
  id: string;
  user_id: string;
  email_usuario: string;
  nome_usuario: string | null;
  tipo: string;
  mensagem: string;
  tela: string | null;
  versao_app: string | null;
  plataforma: string | null;
  foto_path: string | null;
  status: StatusFeedback;
  nota_master: string | null;
  created_at: string;
  updated_at: string;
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
  const emailUsuario = String(ud.user.email ?? "").trim().toLowerCase();
  const db = createClient(SUPABASE_URL, SERVICE_ROLE, { db: { schema }, auth: { persistSession: false } });

  try {
    if (acao === "upload_url") {
      if (!freioUpload(`${schema}:${uid}`)) return json({ ok: false, erro: "muitos_envios" }, 429, origin);
      const ext = extensaoFotoFeedback(typeof corpo.content_type === "string" ? corpo.content_type : "");
      if (!ext) return json({ ok: false, erro: "formato_invalido" }, 400, origin);
      const tamanho = Number(corpo.tamanho ?? 0);
      if (!Number.isFinite(tamanho) || tamanho <= 0 || tamanho > FEEDBACK_MAX_BYTES) {
        return json({ ok: false, erro: "arquivo_muito_grande" }, 400, origin);
      }
      const caminho = caminhoFotoFeedback(schema, uid, crypto.randomUUID(), ext);
      const { data: up, error: eUp } = await db.storage.from(BUCKET_FEEDBACKS).createSignedUploadUrl(caminho);
      if (eUp || !up?.token) {
        log.excecao(eUp ?? new Error("sem_token_upload"), { codigo: "upload_url_falhou", schema });
        return json({ ok: false, erro: "erro_upload" }, 500, origin);
      }
      return json({ ok: true, bucket: BUCKET_FEEDBACKS, caminho, token: up.token }, 200, origin);
    }

    if (acao === "enviar") {
      if (!freioEnvio(`${schema}:${uid}`)) return json({ ok: false, erro: "muitos_envios" }, 429, origin);
      const validado = validarEntradaFeedback(corpo, schema, uid);
      if (!validado.ok) return json({ ok: false, erro: validado.erro }, 400, origin);
      const d = validado.dados;

      const { data: perf, error: ePerf } = await db.from("profiles").select("nome").eq("id", uid).maybeSingle();
      if (ePerf) throw ePerf;
      const nomeMeta = typeof ud.user.user_metadata?.nome === "string" ? ud.user.user_metadata.nome : null;
      const nomeUsuario = ((perf as { nome?: string | null } | null)?.nome ?? nomeMeta ?? "").trim() || null;

      const { data: salvo, error: eIns } = await db
        .from("feedbacks")
        .insert({
          user_id: uid,
          email_usuario: emailUsuario || "sem-email",
          nome_usuario: nomeUsuario,
          tipo: d.tipo,
          mensagem: d.mensagem,
          tela: d.tela,
          versao_app: d.versao_app,
          plataforma: d.plataforma,
          foto_path: d.foto_path,
        })
        .select("id, created_at")
        .single();
      if (eIns) throw eIns;

      let fotoUrl: string | null = null;
      if (d.foto_path) {
        const { data: assinada, error: eAss } = await db.storage
          .from(BUCKET_FEEDBACKS)
          .createSignedUrl(d.foto_path, 7 * 24 * 60 * 60);
        if (eAss) log.aviso({ codigo: "assinar_foto_email_falhou", schema });
        fotoUrl = urlPropria(assinada?.signedUrl ?? null);
      }

      const destino = destinoEmailFeedback(schema, emailUsuario);
      const dadosEmail = {
        schema,
        siteUrl: SITE_URL,
        tipo: d.tipo,
        mensagem: d.mensagem,
        nomeUsuario,
        emailUsuario: emailUsuario || "sem-email",
        tela: d.tela,
        versaoApp: d.versao_app,
        plataforma: d.plataforma,
        fotoUrl,
        paraTeste: destino.teste ? EMAIL_DESTINO_FEEDBACK : null,
      };
      const envio = await enviarEmailResend(
        schema,
        destino.para,
        assuntoEmailFeedback(dadosEmail),
        htmlEmailFeedback(dadosEmail),
        textoEmailFeedback(dadosEmail),
      );

      return json(
        {
          ok: true,
          id: (salvo as { id: string }).id,
          created_at: (salvo as { created_at: string }).created_at,
          email: { enviado: envio.enviado, teste: destino.teste, id: envio.id, erro: envio.erro },
        },
        200,
        origin,
      );
    }

    if (acao === "master_listar") {
      const porta = await verificarMaster(db, uid, token, origin);
      if (!porta.ok) return json({ ok: false, erro: porta.erro }, porta.status, origin);

      const statusFiltro = typeof corpo.status === "string" && ehStatusFeedback(corpo.status) ? corpo.status : null;
      const tipoFiltro =
        typeof corpo.tipo === "string" && ["erro", "melhoria", "outro"].includes(corpo.tipo) ? corpo.tipo : null;
      const busca = typeof corpo.busca === "string" ? corpo.busca.trim().slice(0, 120) : "";
      const pagina = Math.max(1, Math.min(500, Math.floor(Number(corpo.pagina ?? 1) || 1)));
      const inicio = (pagina - 1) * POR_PAGINA;
      const fim = inicio + POR_PAGINA - 1;

      let q = db
        .from("feedbacks")
        .select(
          "id, user_id, email_usuario, nome_usuario, tipo, mensagem, tela, versao_app, plataforma, foto_path, status, nota_master, created_at, updated_at",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .range(inicio, fim);

      if (statusFiltro) q = q.eq("status", statusFiltro);
      if (tipoFiltro) q = q.eq("tipo", tipoFiltro);
      if (busca) {
        const limpo = busca.replace(/[%_,()]/g, " ").trim();
        if (limpo) {
          q = q.or(`mensagem.ilike.%${limpo}%,email_usuario.ilike.%${limpo}%,nome_usuario.ilike.%${limpo}%,tela.ilike.%${limpo}%`);
        }
      }

      const [listaRes, cAberto, cAnalise, cResolvido] = await Promise.all([
        q,
        db.from("feedbacks").select("id", { count: "exact", head: true }).eq("status", "aberto"),
        db.from("feedbacks").select("id", { count: "exact", head: true }).eq("status", "em_analise"),
        db.from("feedbacks").select("id", { count: "exact", head: true }).eq("status", "resolvido"),
      ]);
      if (listaRes.error) throw listaRes.error;
      if (cAberto.error) throw cAberto.error;
      if (cAnalise.error) throw cAnalise.error;
      if (cResolvido.error) throw cResolvido.error;

      const linhas = (listaRes.data ?? []) as LinhaFeedback[];
      const caminhos = linhas.map((l) => l.foto_path).filter((p): p is string => Boolean(p));
      const mapaFotos = new Map<string, string>();
      if (caminhos.length) {
        const { data: urls, error: eUrls } = await db.storage
          .from(BUCKET_FEEDBACKS)
          .createSignedUrls(caminhos, 3600);
        if (eUrls) {
          log.aviso({ codigo: "assinar_fotos_master_falhou", schema });
        } else if (Array.isArray(urls)) {
          for (const u of urls) {
            if (u.path && u.signedUrl) mapaFotos.set(u.path, urlPropria(u.signedUrl) ?? u.signedUrl);
          }
        }
      }

      const itens = linhas.map((l) => ({
        ...l,
        foto_url: l.foto_path ? mapaFotos.get(l.foto_path) ?? null : null,
      }));
      const abertos = cAberto.count ?? 0;
      const emAnalise = cAnalise.count ?? 0;
      const resolvidos = cResolvido.count ?? 0;

      return json(
        {
          ok: true,
          itens,
          total: listaRes.count ?? itens.length,
          pagina,
          por_pagina: POR_PAGINA,
          contagens: {
            aberto: abertos,
            em_analise: emAnalise,
            resolvido: resolvidos,
            todos: abertos + emAnalise + resolvidos,
          },
        },
        200,
        origin,
      );
    }

    if (acao === "master_atualizar") {
      const porta = await verificarMaster(db, uid, token, origin);
      if (!porta.ok) return json({ ok: false, erro: porta.erro }, porta.status, origin);

      const id = String(corpo.id ?? "");
      if (!ehUuid(id)) return json({ ok: false, erro: "id_invalido" }, 400, origin);

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (corpo.status !== undefined) {
        if (!ehStatusFeedback(corpo.status)) return json({ ok: false, erro: "status_invalido" }, 400, origin);
        patch.status = corpo.status;
      }
      if (corpo.nota_master !== undefined) {
        const nota = corpo.nota_master === null ? null : String(corpo.nota_master).trim().slice(0, 2000);
        patch.nota_master = nota || null;
      }

      const { data: atualizado, error: eUpd } = await db
        .from("feedbacks")
        .update(patch)
        .eq("id", id)
        .select("id, status, nota_master, updated_at")
        .maybeSingle();
      if (eUpd) throw eUpd;
      if (!atualizado) return json({ ok: false, erro: "nao_encontrado" }, 404, origin);
      return json({ ok: true, item: atualizado }, 200, origin);
    }

    return json({ ok: false, erro: "acao_invalida" }, 400, origin);
  } catch (err) {
    log.excecao(err, { schema, acao });
    return json({ ok: false, erro: "erro_interno" }, 500, origin);
  }
});
