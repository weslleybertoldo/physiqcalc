// Physiq — Fase 2: tipos do Personalizador Científico de Treino (Corpo inteiro + ênfase, 4 níveis por região + Alongamento e mobilidade).
import type { DiaSemana } from "@/app-aluno/sozinho/regras";

export type { DiaSemana };

export type NivelRegiao = "remover" | "leve" | "normal" | "enfase";
export type DuracaoTreino = 45 | 60 | 75;
export type NivelExperiencia = "iniciante" | "intermediario" | "avancado";
export type LocalTreino = "academia" | "halteres" | "casa";

export type RegiaoId =
  | "peitoral"
  | "ombros"
  | "costas"
  | "quadriceps"
  | "gluteo_posterior"
  | "biceps_triceps"
  | "panturrilha"
  | "abdomen";

export interface DefinicaoRegiao {
  id: RegiaoId;
  nome: string;
  nomeCurto: string;
  blocos: readonly string[];
  /** Faixas científicas de séries semanais [leve, normal, enfase] (nível intermediário). */
  seriesBase: { leve: number; normal: number; enfase: number };
  grande: boolean;
}

export interface ConfigPersonalizador {
  dias: DiaSemana[];
  duracao: DuracaoTreino;
  experiencia: NivelExperiencia;
  local: LocalTreino;
  regioes: Record<RegiaoId, NivelRegiao>;
  alongamento: NivelRegiao;
}

export interface ExercicioCatalogo {
  id: string;
  nome: string;
  grupo_muscular: string;
  subgrupo?: string | null;
  imagem_url?: string | null;
  tipo?: string | null;
  padrao_movimento?: string | null;
  equipamento?: string | null;
  variacao?: string | null;
}

export interface ExercicioGerado {
  exercicio_id: string;
  nome: string;
  grupo_muscular: string;
  regiao: RegiaoId | "alongamento";
  nivel: NivelRegiao;
  series: number;
  reps: string;
  descanso_segundos: number;
  observacao?: string | null;
  imagem_url?: string | null;
  padrao_movimento?: string | null;
  equipamento?: string | null;
  subgrupo?: string | null;
  tipo?: string | null;
}

export interface DiaTreinoGerado {
  letra: string;
  dia: DiaSemana;
  nome: string;
  nomeCurto: string;
  minutosEstimados: number;
  exercicios: ExercicioGerado[];
}

export interface VolumeRegiao {
  id: RegiaoId;
  nome: string;
  nivel: NivelRegiao;
  seriesSemana: number;
  metaAlvo: number;
}

export interface TreinoPersonalizadoGerado {
  nome: string;
  divisao: string;
  resumoCientifico: string;
  dias: DiaTreinoGerado[];
  volumes: VolumeRegiao[];
  alongamento: {
    nivel: NivelRegiao;
    exerciciosPorSessao: number;
    minutosPorSessao: number;
  };
  config: ConfigPersonalizador;
}
