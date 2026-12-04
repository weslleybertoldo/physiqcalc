// Physiq Bloco 3 — regras PURAS da Consultoria ao vivo (30 min, R$ 50, créditos Mercado Pago, próximo dia útil, Google Agenda/Meet).
// Sem Deno e sem rede: usado pela Edge Function `consultoria-online`, pela `mp-webhook-aluno`, pela UI e testado no Vitest.
import { CAIXA_DE_TESTE_RESEND, emailDeTesteDoPhysiq, type Schema } from "./convites-regras.ts";
import { iniciaisDe, montarEmail, textoDaReserva } from "./email-modelo.ts";

export const VALOR_CONSULTORIA_CENTAVOS = 5000;
export const VALOR_CONSULTORIA_REAIS = 50;
export const DURACAO_CONSULTORIA_MIN = 30;
export const MAX_CREDITOS_POR_COMPRA = 10;
export const PERSONAL_CONSULTORIA_EMAIL_PADRAO = "bertoldo.code@gmail.com";
export const PERSONAL_CONSULTORIA_UID_PADRAO = "1ddcadb8-c727-4783-84da-0ddab580532b";
export const AVISO_SEM_REEMBOLSO =
  "Em caso de não comparecimento ou cancelamento, não haverá reembolso e o crédito utilizado não é estornado.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Referência externa no Mercado Pago: `physiq:<schema>:consultoria:<compra_id>`. */
export function referenciaConsultoria(schema: Schema, compraId: string): string {
  return `physiq:${schema}:consultoria:${compraId}`;
}

export function lerReferenciaConsultoria(ref: string | null | undefined): { schema: Schema; compraId: string } | null {
  const partes = String(ref ?? "").split(":");
  if (partes.length !== 4 || partes[0] !== "physiq" || partes[2] !== "consultoria") return null;
  const [, schema, , compraId] = partes;
  if (schema !== "public" && schema !== "staging") return null;
  if (!UUID.test(compraId)) return null;
  return { schema, compraId };
}

/** Data atual (YYYY-MM-DD) no fuso America/Sao_Paulo. */
export function hojeIsoSP(agora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(agora);
  const get = (t: string) => partes.find((p) => p.type === t)?.value ?? "01";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Extrai YYYY-MM-DD em America/Sao_Paulo de um timestamp ISO. */
export function dataIsoSPDeTimestamp(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return hojeIsoSP(d);
}

/** Soma N dias a uma data YYYY-MM-DD em UTC puro (sem DST). */
export function somarDiasIso(isoData: string, dias: number): string {
  const [y, m, d] = isoData.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + dias));
  return dt.toISOString().slice(0, 10);
}

/** Dia da semana (0=dom … 6=sáb) de uma data YYYY-MM-DD. */
export function diaSemanaIso(isoData: string): number {
  const [y, m, d] = isoData.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
}

/**
 * Regra do Weslley: nunca no mesmo dia, sempre a partir do próximo dia útil.
 * Ex.: segunda→terça · quinta→sexta · sexta→segunda (+3) · sábado→segunda (+2) · domingo→segunda (+1).
 */
export function primeiroDiaUtilApos(hojeDataIso: string): string {
  const dow = diaSemanaIso(hojeDataIso);
  if (dow === 5) return somarDiasIso(hojeDataIso, 3); // sexta → segunda
  if (dow === 6) return somarDiasIso(hojeDataIso, 2); // sábado → segunda
  return somarDiasIso(hojeDataIso, 1); // dom..qui → amanhã (seg..sex)
}

/** Verifica se o timestamp de início respeita a trava "a partir do próximo dia útil". */
export function inicioRespeitaProximoDiaUtil(inicioIso: string, agora: Date = new Date()): boolean {
  const dataSlot = dataIsoSPDeTimestamp(inicioIso);
  if (!dataSlot) return false;
  const minimo = primeiroDiaUtilApos(hojeIsoSP(agora));
  return dataSlot >= minimo;
}

/** Confere a janela de reagendamento configurada pelo personal (`mes`, `mes_seguinte`, `livre`). */
export function reagendamentoDentroDaJanela(
  inicioAtualIso: string,
  novoInicioIso: string,
  janela: "mes" | "mes_seguinte" | "livre",
): boolean {
  if (janela === "livre") return true;
  const atual = dataIsoSPDeTimestamp(inicioAtualIso);
  const novo = dataIsoSPDeTimestamp(novoInicioIso);
  if (!atual || !novo) return false;
  const [ya, ma] = atual.split("-").map(Number);
  const [yn, mn] = novo.split("-").map(Number);
  const diffMeses = (yn - ya) * 12 + (mn - ma);
  if (janela === "mes") return diffMeses === 0;
  return diffMeses >= 0 && diffMeses <= 1;
}

export function validarQuantidadeCreditos(qtd: unknown): number | null {
  const n = Number(qtd);
  if (!Number.isInteger(n) || n < 1 || n > MAX_CREDITOS_POR_COMPRA) return null;
  return n;
}

export function formatarDataHoraSP(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function destinoEmailConsultoria(schema: Schema, email: string): { para: string; teste: boolean } {
  const e = email.trim().toLowerCase();
  if (schema === "staging" || emailDeTesteDoPhysiq(e) || e.endsWith("@physiqcalc.com.br")) {
    return { para: CAIXA_DE_TESTE_RESEND, teste: true };
  }
  return { para: e, teste: false };
}

export interface DadosEmailConsultoria {
  schema: Schema;
  siteUrl: string;
  tipo: "agendada" | "reagendada" | "cancelada";
  inicioIso: string;
  nomeAluno: string;
  emailAluno: string;
  meetLink: string | null;
  paraTeste?: string | null;
}

export function assuntoEmailConsultoria(d: DadosEmailConsultoria): string {
  const quando = formatarDataHoraSP(d.inicioIso);
  const base =
    d.tipo === "agendada"
      ? `Consultoria ao vivo confirmada · ${quando}`
      : d.tipo === "reagendada"
        ? `Consultoria ao vivo reagendada · ${quando}`
        : `Consultoria ao vivo cancelada · ${quando}`;
  return d.paraTeste ? `[teste → ${d.paraTeste}] ${base}` : base;
}

export function htmlEmailConsultoria(d: DadosEmailConsultoria): string {
  const site = (d.schema === "staging" ? "https://physiqcalc-staging.vercel.app" : d.siteUrl || "https://physiqcalc.com.br").replace(/\/+$/, "");
  const linkAgenda = `${site}/perfil/agenda`;
  const quando = formatarDataHoraSP(d.inicioIso);
  const olho =
    d.tipo === "agendada"
      ? "CONSULTORIA CONFIRMADA"
      : d.tipo === "reagendada"
        ? "CONSULTORIA REAGENDADA"
        : "CONSULTORIA CANCELADA";

  const linhas = [
    { icone: "calendario" as const, rotulo: "Data e horário", valor: `${quando} (Horário de Brasília)` },
    { icone: "relogio" as const, rotulo: "Duração", valor: `${DURACAO_CONSULTORIA_MIN} minutos · Personal Trainer ao vivo` },
    {
      icone: "lista" as const,
      rotulo: "Link da consulta (Google Meet)",
      valor: d.meetLink ? d.meetLink : "O link será enviado no seu e-mail antes da consulta",
      href: d.meetLink ?? undefined,
    },
    { icone: "escudo" as const, rotulo: "Política de comparecimento", valor: AVISO_SEM_REEMBOLSO },
  ];

  const primario =
    d.meetLink && d.tipo !== "cancelada"
      ? { texto: "Entrar no Google Meet", href: d.meetLink }
      : { texto: "Abrir minha agenda", href: linkAgenda };
  const secundarios = d.meetLink && d.tipo !== "cancelada" ? [{ texto: "Ver na minha agenda", href: linkAgenda }] : [];

  return montarEmail({
    titulo: assuntoEmailConsultoria(d),
    preheader: `${olho} · ${quando}${d.meetLink ? " · Link do Google Meet incluso" : ""}`,
    rotulo: "Consultoria ao vivo",
    destaques: [
      {
        visual: { tipo: "pessoa", iniciais: iniciaisDe(d.nomeAluno) },
        olho,
        titulo: quando,
        sub: `${DURACAO_CONSULTORIA_MIN} min · Avaliação ao vivo com Personal Trainer`,
      },
    ],
    saudacao: [
      `Olá, `,
      { forte: d.nomeAluno },
      d.tipo === "agendada"
        ? "! Sua avaliação individual ao vivo no Physiq está confirmada."
        : d.tipo === "reagendada"
          ? "! Sua avaliação individual ao vivo foi reagendada com sucesso."
          : ". Sua consultoria foi cancelada conforme solicitado.",
    ],
    linhas,
    primario,
    secundarios,
    reserva: { texto: textoDaReserva(1 + secundarios.length, "o app"), href: linkAgenda },
    site,
    rodape: `${AVISO_SEM_REEMBOLSO} · Physiq`,
  });
}

export function textoEmailConsultoria(d: DadosEmailConsultoria): string {
  const site = (d.schema === "staging" ? "https://physiqcalc-staging.vercel.app" : d.siteUrl || "https://physiqcalc.com.br").replace(/\/+$/, "");
  const quando = formatarDataHoraSP(d.inicioIso);
  return [
    assuntoEmailConsultoria({ ...d, paraTeste: null }),
    "",
    `Aluno: ${d.nomeAluno} (${d.emailAluno})`,
    `Data e horário: ${quando} (Brasília)`,
    `Duração: ${DURACAO_CONSULTORIA_MIN} minutos`,
    d.meetLink ? `Google Meet: ${d.meetLink}` : "Link do Google Meet: será enviado por e-mail antes da consulta.",
    "",
    `Importante: ${AVISO_SEM_REEMBOLSO}`,
    `Agenda no app: ${site}/perfil/agenda`,
  ].join("\n");
}
