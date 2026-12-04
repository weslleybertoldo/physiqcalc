/**
 * Substituição / remoção de exercício no treino.
 *
 * `data_treino = null` → vale em qualquer data (DEFINITIVA).
 * `data_treino = "2026-08-11"` → vale SÓ naquele dia (e ganha da definitiva).
 *
 * Linha COM exercício novo = troca (o novo entra no lugar do original).
 * Linha SEM exercício novo (novo_id e novo_usuario_id nulos) = REMOÇÃO
 * (o original sai do treino naquele escopo).
 *
 * Grupo pessoal + definitiva é resolvido editando o grupo direto
 * (tb_grupos_exercicios_usuario); estas linhas cobrem o escopo "do dia" em
 * qualquer grupo e o definitivo em grupo do treinador (catálogo).
 */

export interface Substituicao {
  id?: string;
  created_at?: string | null;
  updated_at?: string | null;
  grupo_id: string;
  slot_idx: number | null;
  exercicio_origem_id: string;
  exercicio_novo_id: string | null;
  exercicio_novo_usuario_id: string | null;
  data_treino: string | null;
}

export interface ExercicioAlvo {
  id: string;
  nome: string;
  grupo_muscular: string;
  emoji: string;
  tipo?: string;
  imagem_url?: string | null;
  subgrupo?: string | null;
  dica?: string | null;
  isPessoal?: boolean;
}

/** Prefixo usado em exercicio_origem_id para exercícios adicionados só no treino de hoje (sem alterar a ficha fixa). */
export const PREFIXO_EXTRA_DIA = "extra:";

export interface ItemTreino {
  exercicio_id: string;
  exercicio_usuario_id?: string;
  ordem: number;
  tb_exercicios: ExercicioAlvo;
  /** Preenchido quando o item veio de uma substituição */
  substituindo?: { id: string; nome: string; escopo: "dia" | "definitiva"; trocadoEm: string | null };
  /** Preenchido quando o item foi adicionado só no treino de hoje */
  adicionadoNoDia?: boolean;
}

/** Exercício que saiu do treino por uma remoção (linha sem exercício novo) */
export interface ItemRemovido {
  /** Id do exercício de origem (o programado no grupo) */
  exercicio_id: string;
  nome: string;
  emoji: string;
  escopo: "dia" | "definitiva";
}

/** Linha sem exercício novo = remoção do exercício de origem */
export function ehRemocao(sub: Substituicao): boolean {
  return !sub.exercicio_novo_id && !sub.exercicio_novo_usuario_id;
}

/** Linha com prefixo extra: e data_treino = exercício adicionado só no treino daquele dia */
export function ehAdicaoDoDia(sub: Substituicao): boolean {
  return typeof sub.exercicio_origem_id === "string"
    && sub.exercicio_origem_id.startsWith(PREFIXO_EXTRA_DIA)
    && Boolean(sub.data_treino)
    && !ehRemocao(sub);
}

/** Data (YYYY-MM-DD, fuso local) em que a troca foi feita — usada pro selo "trocado" */
export function dataDaTroca(sub: Substituicao): string | null {
  if (sub.data_treino) return sub.data_treino;
  const ts = sub.updated_at || sub.created_at;
  if (!ts) return null;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * Mesmo alvo: grupo + exercício de origem. A troca/remoção DO DIA é do slot em que foi
 * feita; a DEFINITIVA vale no grupo inteiro ("vale para os próximos treinos"), em
 * qualquer slot em que o grupo apareça — mesma leitura da edge admin-semana-treinos.
 */
const mesmoAlvo = (s: Substituicao, grupoId: string, slotIdx: number, exercicioId: string) =>
  s.grupo_id === grupoId &&
  s.exercicio_origem_id === exercicioId &&
  (!s.data_treino || (s.slot_idx ?? 0) === slotIdx);

/** A substituição que vale para (grupo, slot, exercício, data) — a do dia ganha da definitiva */
export function resolverSubstituicao(
  subs: Substituicao[],
  alvo: { grupoId: string; slotIdx: number; exercicioId: string; dateKey: string },
): Substituicao | null {
  const candidatas = subs.filter((s) =>
    mesmoAlvo(s, alvo.grupoId, alvo.slotIdx, alvo.exercicioId),
  );
  return (
    candidatas.find((s) => s.data_treino === alvo.dateKey) ??
    candidatas.find((s) => !s.data_treino) ??
    null
  );
}

/**
 * Troca os exercícios do slot pelos substitutos que valem naquela data e
 * tira da lista os que foram removidos.
 * Substituição cujo exercício novo não está no catálogo local é ignorada
 * (mantém o original em vez de sumir com o exercício).
 */
export function aplicarSubstituicoes(
  itens: ItemTreino[],
  subs: Substituicao[],
  ctx: { grupoId: string; slotIdx: number; dateKey: string },
  exerciciosPorId: Map<string, ExercicioAlvo>,
): ItemTreino[] {
  if (subs.length === 0) return itens;

  const base: ItemTreino[] = itens.flatMap((item): ItemTreino[] => {
    const sub = resolverSubstituicao(subs, {
      grupoId: ctx.grupoId,
      slotIdx: ctx.slotIdx,
      exercicioId: item.exercicio_id,
      dateKey: ctx.dateKey,
    });
    if (!sub) return [item];

    // Removido neste escopo: sai da lista
    if (ehRemocao(sub)) return [];

    const novoId = sub.exercicio_novo_usuario_id || sub.exercicio_novo_id;
    const novo = novoId ? exerciciosPorId.get(novoId) : undefined;
    if (!novo) return [item];

    const escopo: "dia" | "definitiva" = sub.data_treino ? "dia" : "definitiva";
    return [{
      exercicio_id: novo.id,
      exercicio_usuario_id: novo.isPessoal ? novo.id : undefined,
      ordem: item.ordem,
      tb_exercicios: novo,
      substituindo: {
        id: item.exercicio_id,
        nome: item.tb_exercicios.nome,
        escopo,
        trocadoEm: dataDaTroca(sub),
      },
    }];
  });

  // Anexa exercícios adicionados só no treino deste dia (sem alterar a ficha fixa)
  const presentes = new Set(base.map((i) => i.exercicio_id));
  const extras = subs
    .filter((s) => ehAdicaoDoDia(s) && s.grupo_id === ctx.grupoId && (s.slot_idx ?? 0) === ctx.slotIdx && s.data_treino === ctx.dateKey)
    .sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")));

  let proximaOrdem = base.reduce((m, i) => Math.max(m, i.ordem), 0) + 1;
  for (const s of extras) {
    const novoId = s.exercicio_novo_usuario_id || s.exercicio_novo_id;
    if (!novoId || presentes.has(novoId)) continue;
    const novo = exerciciosPorId.get(novoId);
    if (!novo) continue;
    presentes.add(novo.id);
    base.push({
      exercicio_id: novo.id,
      exercicio_usuario_id: novo.isPessoal ? novo.id : undefined,
      ordem: proximaOrdem++,
      tb_exercicios: novo,
      adicionadoNoDia: true,
    });
  }

  return base;
}

/**
 * Exercícios do slot que estão REMOVIDOS na data (pra oferecer "restaurar").
 * Mesma regra de precedência do resolver: se a linha que vale na data é uma
 * remoção, o exercício conta como removido (do dia ou definitivo).
 * Só entra o que foi removido NESTA data (`dataDaTroca`): a remoção definitiva
 * feita ontem continua tirando o exercício, mas não oferece mais o "restaurar".
 */
export function exerciciosRemovidos(
  itens: ItemTreino[],
  subs: Substituicao[],
  ctx: { grupoId: string; slotIdx: number; dateKey: string },
): ItemRemovido[] {
  if (subs.length === 0) return [];
  const out: ItemRemovido[] = [];
  for (const item of itens) {
    const sub = resolverSubstituicao(subs, {
      grupoId: ctx.grupoId,
      slotIdx: ctx.slotIdx,
      exercicioId: item.exercicio_id,
      dateKey: ctx.dateKey,
    });
    if (!sub || !ehRemocao(sub)) continue;
    // "Restaurar" só no dia em que a remoção foi feita: do dia = a própria data;
    // definitiva = data local do created_at/updated_at. Nos treinos seguintes o
    // exercício removido simplesmente não aparece (nem o aviso, nem o botão).
    if (dataDaTroca(sub) !== ctx.dateKey) continue;
    out.push({
      exercicio_id: item.exercicio_id,
      nome: item.tb_exercicios.nome,
      emoji: item.tb_exercicios.emoji,
      escopo: sub.data_treino ? "dia" : "definitiva",
    });
  }
  return out;
}
