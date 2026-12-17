/**
 * Duração estimada do treino (ex.: "~55 min"), compartilhada entre o card do Início (CardTreinoHoje),
 * o card da aba Treino (CartaoTreino/TreinoDoSlot) e o Personalizador Científico.
 * Módulo puro sem dependências externas para manter os chunks isolados.
 */

/** Tempo de uma série (execução) e da troca de aparelho entre exercícios, na estimativa do "~55 min". */
export const SEGUNDOS_POR_SERIE = 45;
export const SEGUNDOS_TROCA_EXERCICIO = 60;

/**
 * Duração estimada do treino (tela 1 e aba Treino: "~55 min"): cada série leva ~45 s, o descanso do exercício
 * (o prescrito — NF1 — ou o padrão do aluno) vale entre as séries, e cada troca de exercício ~1 min.
 * Arredonda para 5 min (mínimo 5).
 */
export function estimarDuracaoMin(exercicios: readonly { series: number; descansoSeg: number }[]): number | null {
  const comSeries = exercicios.filter((e) => e.series > 0);
  if (comSeries.length === 0) return null;
  let seg = 0;
  comSeries.forEach((e, i) => {
    const ultimoDoTreino = i === comSeries.length - 1;
    const descansos = ultimoDoTreino ? e.series - 1 : e.series;
    seg += e.series * SEGUNDOS_POR_SERIE + Math.max(0, descansos) * Math.max(0, e.descansoSeg) + SEGUNDOS_TROCA_EXERCICIO;
  });
  return Math.max(5, Math.round(seg / 60 / 5) * 5);
}
