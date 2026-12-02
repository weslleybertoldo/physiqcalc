// Physiq — Fase 1 / 1B: persistência local versionada + mesclagem com a nuvem (offline-first + histórico de 35 dias).
import type { EstadoDietaInterativa, RefeicaoInterativa } from "./tipos";

const PREFIXO = "physiq_dieta_interativa_v1:";
const MAX_DIAS_HISTORICO = 35;

export function estadoInicialDieta(): EstadoDietaInterativa {
  return {
    versao: 1,
    perfil: null,
    modelo_escolhido: null,
    cardapio_padrao: null,
    dias: {},
    meus_alimentos: [],
  };
}

export function hojeLocalISO(agora: Date = new Date()): string {
  const y = agora.getFullYear();
  const m = String(agora.getMonth() + 1).padStart(2, "0");
  const d = String(agora.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function clonarRefeicoes(lista: readonly RefeicaoInterativa[], zerarConcluidas = false): RefeicaoInterativa[] {
  return lista.map((r) => ({
    ...r,
    concluida: zerarConcluidas ? false : r.concluida,
    itens: r.itens.map((it) => ({ ...it })),
  }));
}

export function podarHistoricoDias(dias: Record<string, RefeicaoInterativa[]>): Record<string, RefeicaoInterativa[]> {
  const chaves = Object.keys(dias).sort();
  if (chaves.length <= MAX_DIAS_HISTORICO) return dias;
  const manter = new Set(chaves.slice(-MAX_DIAS_HISTORICO));
  const out: Record<string, RefeicaoInterativa[]> = {};
  for (const k of chaves) {
    if (manter.has(k)) out[k] = dias[k];
  }
  return out;
}

export function normalizarEstadoDieta(raw: unknown, atualizadoEmFallback?: string | null): EstadoDietaInterativa | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const parsed = raw as Partial<EstadoDietaInterativa>;
  if (parsed.versao !== 1) return null;
  const atualizado =
    typeof parsed.atualizado_em === "string" && parsed.atualizado_em
      ? parsed.atualizado_em
      : typeof atualizadoEmFallback === "string" && atualizadoEmFallback
        ? atualizadoEmFallback
        : undefined;
  return {
    versao: 1,
    perfil: parsed.perfil && typeof parsed.perfil === "object" ? parsed.perfil : null,
    modelo_escolhido: parsed.modelo_escolhido ?? null,
    cardapio_padrao: Array.isArray(parsed.cardapio_padrao) ? parsed.cardapio_padrao : null,
    dias: parsed.dias && typeof parsed.dias === "object" && !Array.isArray(parsed.dias) ? podarHistoricoDias(parsed.dias) : {},
    meus_alimentos: Array.isArray(parsed.meus_alimentos) ? parsed.meus_alimentos : [],
    ...(atualizado ? { atualizado_em: atualizado } : {}),
  };
}

export function estadoTemDados(e: EstadoDietaInterativa | null | undefined): boolean {
  if (!e) return false;
  return Boolean(e.perfil || e.cardapio_padrao || Object.keys(e.dias).length > 0);
}

function timestampMs(e: EstadoDietaInterativa | null | undefined): number {
  if (!e) return 0;
  const iso = e.atualizado_em ?? e.perfil?.atualizado_em;
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

export interface ResultadoMesclaDieta {
  estado: EstadoDietaInterativa;
  /** true quando o estado final mudou em relação ao local (a tela precisa atualizar). */
  mudouLocal: boolean;
  /** true quando a nuvem estava vazia ou desatualizada e devemos subir o estado mesclado. */
  precisaSubirNuvem: boolean;
}

/**
 * Mescla o estado do aparelho com o da nuvem de forma segura:
 * - Se só um lado tem dados, usa o que tem dados.
 * - Se ambos têm dados, vence o mais recente (por `atualizado_em`), preservando dias históricos que só existem no outro lado.
 */
export function mesclarEstadosDieta(
  local: EstadoDietaInterativa,
  nuvem: EstadoDietaInterativa | null,
): ResultadoMesclaDieta {
  const temLocal = estadoTemDados(local);
  const temNuvem = estadoTemDados(nuvem);

  if (!temLocal && !temNuvem) {
    return { estado: local, mudouLocal: false, precisaSubirNuvem: false };
  }
  if (!temNuvem && temLocal) {
    return { estado: local, mudouLocal: false, precisaSubirNuvem: true };
  }
  if (!temLocal && nuvem) {
    return { estado: nuvem, mudouLocal: true, precisaSubirNuvem: false };
  }

  // Ambos têm dados: compara timestamp (em empate, prefere a nuvem como fonte da verdade)
  const n = nuvem!;
  const tLocal = timestampMs(local);
  const tNuvem = timestampMs(n);
  const localVence = tLocal > tNuvem;

  const base = localVence ? local : n;
  const outro = localVence ? n : local;

  const diasMesclados: Record<string, RefeicaoInterativa[]> = { ...outro.dias, ...base.dias };
  const diasExtrasDoOutro = Object.keys(outro.dias).some((k) => !(k in base.dias));
  const mesclado: EstadoDietaInterativa = {
    ...base,
    dias: podarHistoricoDias(diasMesclados),
  };

  return {
    estado: mesclado,
    mudouLocal: !localVence || diasExtrasDoOutro,
    precisaSubirNuvem: localVence || diasExtrasDoOutro,
  };
}

export function lerEstadoDieta(userId: string | null | undefined): EstadoDietaInterativa {
  if (!userId || typeof localStorage === "undefined") return estadoInicialDieta();
  try {
    const bruto = localStorage.getItem(PREFIXO + userId);
    if (!bruto) return estadoInicialDieta();
    return normalizarEstadoDieta(JSON.parse(bruto)) ?? estadoInicialDieta();
  } catch {
    return estadoInicialDieta();
  }
}

export function salvarEstadoDieta(userId: string | null | undefined, estado: EstadoDietaInterativa): EstadoDietaInterativa {
  const limpo: EstadoDietaInterativa = {
    ...estado,
    dias: podarHistoricoDias(estado.dias),
    atualizado_em: estado.atualizado_em ?? new Date().toISOString(),
  };
  if (userId && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(PREFIXO + userId, JSON.stringify(limpo));
    } catch {
      /* sem armazenamento disponível */
    }
  }
  return limpo;
}
