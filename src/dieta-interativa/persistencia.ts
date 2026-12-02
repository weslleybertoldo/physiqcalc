// Physiq — Fase 1: persistência local versionada por usuário (estado otimista + histórico de 35 dias para IA/Avaliação Mensal).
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

export function lerEstadoDieta(userId: string | null | undefined): EstadoDietaInterativa {
  if (!userId || typeof localStorage === "undefined") return estadoInicialDieta();
  try {
    const bruto = localStorage.getItem(PREFIXO + userId);
    if (!bruto) return estadoInicialDieta();
    const parsed = JSON.parse(bruto) as Partial<EstadoDietaInterativa>;
    if (parsed.versao !== 1) return estadoInicialDieta();
    return {
      versao: 1,
      perfil: parsed.perfil ?? null,
      modelo_escolhido: parsed.modelo_escolhido ?? null,
      cardapio_padrao: Array.isArray(parsed.cardapio_padrao) ? parsed.cardapio_padrao : null,
      dias: parsed.dias && typeof parsed.dias === "object" ? parsed.dias : {},
      meus_alimentos: Array.isArray(parsed.meus_alimentos) ? parsed.meus_alimentos : [],
    };
  } catch {
    return estadoInicialDieta();
  }
}

export function salvarEstadoDieta(userId: string | null | undefined, estado: EstadoDietaInterativa): void {
  if (!userId || typeof localStorage === "undefined") return;
  try {
    const limpo: EstadoDietaInterativa = {
      ...estado,
      dias: podarHistoricoDias(estado.dias),
    };
    localStorage.setItem(PREFIXO + userId, JSON.stringify(limpo));
  } catch {
    /* sem armazenamento disponível */
  }
}
