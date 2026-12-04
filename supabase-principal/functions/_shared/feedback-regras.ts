// Physiq Bloco 2 — regras PURAS do feedback do app (erro, melhoria, outro + foto opcional).
// Sem Deno e sem rede: usado pela Edge Function `feedback`, pela UI e testado no Vitest (src/feedback/feedback.test.ts).
import { CAIXA_DE_TESTE_RESEND, emailDeTesteDoPhysiq, type Schema } from "./convites-regras.ts";
import { iniciaisDe, montarEmail, textoDaReserva } from "./email-modelo.ts";

export const TIPOS_FEEDBACK = ["erro", "melhoria", "outro"] as const;
export type TipoFeedback = (typeof TIPOS_FEEDBACK)[number];

export const STATUS_FEEDBACK = ["aberto", "em_analise", "resolvido"] as const;
export type StatusFeedback = (typeof STATUS_FEEDBACK)[number];

export const BUCKET_FEEDBACKS = "feedbacks";
export const FEEDBACK_MAX_BYTES = 5 * 1024 * 1024;
export const EMAIL_DESTINO_FEEDBACK = "bertoldo.code@gmail.com";

export const ROTULO_TIPO_FEEDBACK: Record<TipoFeedback, string> = {
  erro: "Erro / Bug",
  melhoria: "Sugestão de melhoria",
  outro: "Outro assunto",
};

export const ROTULO_STATUS_FEEDBACK: Record<StatusFeedback, string> = {
  aberto: "Aberto",
  em_analise: "Em análise",
  resolvido: "Resolvido",
};

const MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

export function ehTipoFeedback(v: unknown): v is TipoFeedback {
  return typeof v === "string" && (TIPOS_FEEDBACK as readonly string[]).includes(v);
}

export function ehStatusFeedback(v: unknown): v is StatusFeedback {
  return typeof v === "string" && (STATUS_FEEDBACK as readonly string[]).includes(v);
}

export function extensaoFotoFeedback(mime: string | null | undefined): string | null {
  const m = String(mime ?? "").trim().toLowerCase().split(";")[0];
  return MIME_EXT[m] ?? null;
}

export function caminhoFotoFeedback(schema: Schema, userId: string, arquivoId: string, ext: string): string {
  return `${schema}/${userId}/${arquivoId}.${ext}`;
}

export function caminhoFotoFeedbackValido(schema: Schema, userId: string, caminho: string | null | undefined): boolean {
  if (!caminho) return true;
  const limpo = caminho.trim();
  if (limpo.length > 400 || limpo.includes("..") || limpo.includes("\\")) return false;
  const prefixo = `${schema}/${userId}/`;
  if (!limpo.startsWith(prefixo)) return false;
  const resto = limpo.slice(prefixo.length);
  return /^[a-z0-9-]+\.(jpg|png|webp|heic|heif)$/i.test(resto);
}

export interface EntradaFeedback {
  tipo: TipoFeedback;
  mensagem: string;
  tela: string | null;
  versao_app: string | null;
  plataforma: string | null;
  foto_path: string | null;
}

export function validarEntradaFeedback(
  bruto: Record<string, unknown>,
  schema: Schema,
  userId: string,
): { ok: true; dados: EntradaFeedback } | { ok: false; erro: string } {
  const tipo = bruto.tipo;
  if (!ehTipoFeedback(tipo)) return { ok: false, erro: "tipo_invalido" };
  const mensagem = String(bruto.mensagem ?? "").trim();
  if (mensagem.length < 3) return { ok: false, erro: "mensagem_curta" };
  if (mensagem.length > 4000) return { ok: false, erro: "mensagem_longa" };
  const telaRaw = bruto.tela != null ? String(bruto.tela).trim().slice(0, 200) : "";
  const versaoRaw = bruto.versao_app != null ? String(bruto.versao_app).trim().slice(0, 40) : "";
  const platRaw = bruto.plataforma != null ? String(bruto.plataforma).trim().slice(0, 40) : "";
  const fotoRaw = bruto.foto_path != null ? String(bruto.foto_path).trim() : "";
  if (fotoRaw && !caminhoFotoFeedbackValido(schema, userId, fotoRaw)) {
    return { ok: false, erro: "foto_invalida" };
  }
  return {
    ok: true,
    dados: {
      tipo,
      mensagem,
      tela: telaRaw || null,
      versao_app: versaoRaw || null,
      plataforma: platRaw || null,
      foto_path: fotoRaw || null,
    },
  };
}

/** Em staging ou conta de teste, o aviso vai para a caixa de teste do Resend para não sujar a caixa real. */
export function destinoEmailFeedback(schema: Schema, emailUsuario: string): { para: string; teste: boolean } {
  if (schema === "staging" || emailDeTesteDoPhysiq(emailUsuario)) {
    return { para: CAIXA_DE_TESTE_RESEND, teste: true };
  }
  return { para: EMAIL_DESTINO_FEEDBACK, teste: false };
}

export interface DadosEmailFeedback {
  schema: Schema;
  siteUrl: string;
  tipo: TipoFeedback;
  mensagem: string;
  nomeUsuario: string | null;
  emailUsuario: string;
  tela: string | null;
  versaoApp: string | null;
  plataforma: string | null;
  fotoUrl: string | null;
  paraTeste?: string | null;
}

export function assuntoEmailFeedback(d: Pick<DadosEmailFeedback, "tipo" | "nomeUsuario" | "emailUsuario" | "paraTeste">): string {
  const quem = d.nomeUsuario?.trim() || d.emailUsuario;
  const base = `[Physiq Feedback · ${ROTULO_TIPO_FEEDBACK[d.tipo]}] ${quem}`;
  return d.paraTeste ? `[teste → ${d.paraTeste}] ${base}` : base;
}

export function htmlEmailFeedback(d: DadosEmailFeedback): string {
  const site = (d.schema === "staging" ? "https://physiqcalc-staging.vercel.app" : d.siteUrl || "https://physiqcalc.com.br").replace(/\/+$/, "");
  const linkPainel = `${site}/master/feedbacks`;
  const quem = d.nomeUsuario?.trim() || d.emailUsuario;
  const contexto = [d.tela, d.versaoApp ? `v${d.versaoApp}` : null, d.plataforma].filter(Boolean).join(" · ") || "Não informado";
  const linhas = [
    { icone: "email" as const, rotulo: "Enviado por", valor: `${quem} (${d.emailUsuario})`, href: `mailto:${d.emailUsuario}` },
    { icone: "lista" as const, rotulo: "Categoria", valor: ROTULO_TIPO_FEEDBACK[d.tipo] },
    { icone: "escudo" as const, rotulo: "Mensagem", valor: d.mensagem },
    { icone: "relogio" as const, rotulo: "Contexto", valor: contexto },
    ...(d.fotoUrl ? [{ icone: "lista" as const, rotulo: "Foto anexada", valor: "Abrir imagem anexada (válida por 7 dias)", href: d.fotoUrl }] : []),
  ];
  const secundarios = d.fotoUrl ? [{ texto: "Ver foto anexada", href: d.fotoUrl }] : [];
  return montarEmail({
    titulo: assuntoEmailFeedback(d),
    preheader: `${ROTULO_TIPO_FEEDBACK[d.tipo]} enviado por ${quem}: ${d.mensagem.slice(0, 100)}`,
    rotulo: "Feedback do app",
    destaques: [
      {
        visual: { tipo: "pessoa", iniciais: iniciaisDe(quem) },
        olho: ROTULO_TIPO_FEEDBACK[d.tipo].toUpperCase(),
        titulo: quem,
        sub: d.emailUsuario,
      },
    ],
    saudacao: ["Novo feedback recebido pelo app do Physiq."],
    linhas,
    primario: { texto: "Abrir no Painel Master", href: linkPainel },
    secundarios,
    reserva: { texto: textoDaReserva(1 + secundarios.length, "o Physiq"), href: linkPainel },
    site,
    rodape: "Aviso automático enviado para o administrador do Physiq.",
  });
}

export function textoEmailFeedback(d: DadosEmailFeedback): string {
  const site = (d.schema === "staging" ? "https://physiqcalc-staging.vercel.app" : d.siteUrl || "https://physiqcalc.com.br").replace(/\/+$/, "");
  const linkPainel = `${site}/master/feedbacks`;
  const quem = d.nomeUsuario?.trim() || d.emailUsuario;
  const contexto = [d.tela, d.versaoApp ? `v${d.versaoApp}` : null, d.plataforma].filter(Boolean).join(" · ") || "Não informado";
  return [
    `Novo feedback no Physiq (${ROTULO_TIPO_FEEDBACK[d.tipo]})`,
    `Enviado por: ${quem} <${d.emailUsuario}>`,
    `Contexto: ${contexto}`,
    "",
    "Mensagem:",
    d.mensagem,
    ...(d.fotoUrl ? ["", `Foto anexada (válida por 7 dias): ${d.fotoUrl}`] : []),
    "",
    `Painel Master: ${linkPainel}`,
  ].join("\n");
}
