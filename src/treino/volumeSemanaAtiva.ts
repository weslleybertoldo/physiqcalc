// Physiq — Cálculo do volume semanal científico a partir da semana ativa do aluno na aba Treino.
// Mesmas 8 regiões do Personalizador Científico + contagem de Alongamento/Mobilidade,
// respeitando o nº de séries configurado por exercício/treino (`seriesPadrao.ts`).
import { blocoDoGrupoMuscular } from "@/lib/gruposMusculares";
import { chaveTreino, numSeriesPadrao } from "@/lib/seriesPadrao";
import type { DiaSlot } from "./tipos";

export type NivelBarraVolume = "enfase" | "normal" | "leve";

export interface VolumeRegiaoSemana {
  id: string;
  nome: string;
  seriesSemana: number;
  nivel: NivelBarraVolume;
}

export type SeloVolumeSemana = "EQUILIBRADO" | "VOLUME ALTO" | "VOLUME LEVE" | "SEM TREINO";

export interface ResumoVolumeSemanaAtiva {
  regioes: VolumeRegiaoSemana[];
  totalSeries: number;
  maxSeries: number;
  diasComTreino: number;
  alongamentoSeries: number;
  alongamentoExercicios: number;
  selo: SeloVolumeSemana;
}

interface DefinicaoRegiaoVolume {
  id: string;
  nome: string;
  blocos: readonly string[];
  leveMax: number;
  enfaseMin: number;
  limiteAlto: number;
}

const REGIOES_VOLUME: readonly DefinicaoRegiaoVolume[] = [
  { id: "peitoral", nome: "Peitoral", blocos: ["peito"], leveMax: 5, enfaseMin: 14, limiteAlto: 22 },
  { id: "ombros", nome: "Ombros", blocos: ["ombro"], leveMax: 5, enfaseMin: 14, limiteAlto: 24 },
  { id: "costas", nome: "Costas", blocos: ["costas"], leveMax: 5, enfaseMin: 14, limiteAlto: 24 },
  { id: "quadriceps", nome: "Quadríceps", blocos: ["quadriceps"], leveMax: 5, enfaseMin: 14, limiteAlto: 22 },
  { id: "gluteo_posterior", nome: "Glúteo / Post.", blocos: ["gluteo", "posterior"], leveMax: 5, enfaseMin: 14, limiteAlto: 24 },
  { id: "biceps_triceps", nome: "Braços (Bíc/Tríc)", blocos: ["biceps", "triceps"], leveMax: 5, enfaseMin: 14, limiteAlto: 24 },
  { id: "panturrilha", nome: "Panturrilha", blocos: ["panturrilha"], leveMax: 4, enfaseMin: 12, limiteAlto: 20 },
  { id: "abdomen", nome: "Abdômen", blocos: ["abdomen"], leveMax: 4, enfaseMin: 12, limiteAlto: 22 },
];

function regiaoPorGrupoMuscular(grupoMuscular: string | null | undefined): string | "alongamento" | null {
  const bloco = blocoDoGrupoMuscular(grupoMuscular || "");
  if (bloco === "alongamento") return "alongamento";
  for (const r of REGIOES_VOLUME) {
    if (r.blocos.includes(bloco)) return r.id;
  }
  return null;
}

function nivelDaRegiao(def: DefinicaoRegiaoVolume, series: number): NivelBarraVolume {
  if (series >= def.enfaseMin) return "enfase";
  if (series <= def.leveMax) return "leve";
  return "normal";
}

export function calcularVolumeSemanaAtiva(
  diasSlots: readonly (readonly DiaSlot[])[],
  mapaSeries: Map<string, number>,
  seriesPadraoAluno: number,
): ResumoVolumeSemanaAtiva {
  const contagem = new Map<string, number>();
  for (const r of REGIOES_VOLUME) contagem.set(r.id, 0);

  let diasComTreino = 0;
  let alongamentoSeries = 0;
  let alongamentoExercicios = 0;

  for (const slotsDia of diasSlots) {
    const ativos = slotsDia.filter((s) => Boolean(s.grupo));
    if (ativos.length > 0) diasComTreino += 1;

    for (const slot of ativos) {
      const grupoKey = slot.grupo
        ? chaveTreino(slot.grupoPessoal ? null : slot.grupo.id, slot.grupoPessoal ? slot.grupo.id : null)
        : null;

      for (const ex of slot.exercicios) {
        const reg = regiaoPorGrupoMuscular(ex.tb_exercicios?.grupo_muscular);
        if (!reg) continue;
        const nSeries = numSeriesPadrao(
          mapaSeries,
          grupoKey,
          ex.exercicio_usuario_id ? null : ex.exercicio_id,
          ex.exercicio_usuario_id ?? null,
          seriesPadraoAluno,
        );
        if (reg === "alongamento") {
          alongamentoSeries += nSeries;
          alongamentoExercicios += 1;
        } else {
          contagem.set(reg, (contagem.get(reg) ?? 0) + nSeries);
        }
      }
    }
  }

  const regioes: VolumeRegiaoSemana[] = [];
  let totalSeries = 0;
  let algumaAcimaLimite = false;

  for (const def of REGIOES_VOLUME) {
    const s = contagem.get(def.id) ?? 0;
    if (s <= 0) continue;
    totalSeries += s;
    if (s > def.limiteAlto) algumaAcimaLimite = true;
    regioes.push({
      id: def.id,
      nome: def.nome,
      seriesSemana: s,
      nivel: nivelDaRegiao(def, s),
    });
  }

  const maxSeries = Math.max(16, ...regioes.map((r) => r.seriesSemana));

  let selo: SeloVolumeSemana = "SEM TREINO";
  if (totalSeries > 0) {
    const media = regioes.length > 0 ? totalSeries / regioes.length : 0;
    if (algumaAcimaLimite) selo = "VOLUME ALTO";
    else if (media < 6) selo = "VOLUME LEVE";
    else selo = "EQUILIBRADO";
  }

  return {
    regioes,
    totalSeries,
    maxSeries,
    diasComTreino,
    alongamentoSeries,
    alongamentoExercicios,
    selo,
  };
}
