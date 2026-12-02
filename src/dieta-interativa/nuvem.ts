// Physiq — Fase 1B: sincronização em nuvem da Dieta Interativa via Edge Function aluno-dia (Jeito 2 — zero acesso direto ao banco).
import { principal, principalConfigurado } from "@/integrations/principal/client";
import { normalizarEstadoDieta, podarHistoricoDias } from "./persistencia";
import type { EstadoDietaInterativa } from "./tipos";

export type ResultadoLeituraNuvem =
  | { ok: true; estado: EstadoDietaInterativa | null; atualizado_em: string | null }
  | { ok: false; motivo: "offline" | "nao_configurado" | "erro" };

export type ResultadoGravacaoNuvem =
  | { ok: true; atualizado_em: string | null }
  | { ok: false; motivo: "offline" | "nao_configurado" | "erro" };

function estaOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export async function lerDietaInterativaNuvem(): Promise<ResultadoLeituraNuvem> {
  if (!principalConfigurado) return { ok: false, motivo: "nao_configurado" };
  if (estaOffline()) return { ok: false, motivo: "offline" };
  try {
    const { data, error } = await principal.functions.invoke("aluno-dia", {
      body: { q: "dieta_interativa", acao: "ler" },
    });
    if (error) return { ok: false, motivo: "erro" };
    const d = (data ?? {}) as Record<string, unknown>;
    if (d.ok !== true) return { ok: false, motivo: "erro" };
    const atualizadoEm = typeof d.atualizado_em === "string" ? d.atualizado_em : null;
    const estado = d.estado ? normalizarEstadoDieta(d.estado, atualizadoEm) : null;
    return { ok: true, estado, atualizado_em: atualizadoEm };
  } catch {
    return { ok: false, motivo: "erro" };
  }
}

export async function salvarDietaInterativaNuvem(estado: EstadoDietaInterativa): Promise<ResultadoGravacaoNuvem> {
  if (!principalConfigurado) return { ok: false, motivo: "nao_configurado" };
  if (estaOffline()) return { ok: false, motivo: "offline" };
  try {
    const limpo: EstadoDietaInterativa = {
      versao: 1,
      perfil: estado.perfil,
      modelo_escolhido: estado.modelo_escolhido,
      cardapio_padrao: estado.cardapio_padrao,
      dias: podarHistoricoDias(estado.dias),
      meus_alimentos: estado.meus_alimentos ?? [],
      atualizado_em: estado.atualizado_em ?? new Date().toISOString(),
    };
    const { data, error } = await principal.functions.invoke("aluno-dia", {
      body: { estado: limpo, acao: "dieta_interativa_salvar" },
    });
    if (error) return { ok: false, motivo: "erro" };
    const d = (data ?? {}) as Record<string, unknown>;
    if (d.ok !== true) return { ok: false, motivo: "erro" };
    const atualizadoEm = typeof d.atualizado_em === "string" ? d.atualizado_em : limpo.atualizado_em ?? null;
    return { ok: true, atualizado_em: atualizadoEm };
  } catch {
    return { ok: false, motivo: "erro" };
  }
}
