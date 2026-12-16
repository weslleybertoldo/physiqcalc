// Physiq — Regras puras do tutorial obrigatório no 1º login do aluno sem profissional.
// Suporta os 3 formatos de plano (só Treino, só Alimentação, Treino + Alimentação)
// e retoma somente o módulo que ficou faltando quando o aluno faz upgrade de plano.
import type { DiaSemana } from "@/app-aluno/sozinho/regras";
import type { ObjetivoNutri } from "@/dieta-interativa/tipos";
import { ehProfissional, matriculaDoApp, type Situacao } from "@/nucleo/situacao";

export type EtapaTutorial = "dados" | "treino" | "dieta";
export type DecisaoTutorial = EtapaTutorial | "concluido";

export interface ModulosTutorial {
  comTreino: boolean;
  comAlimentacao: boolean;
}

export interface ModulosConcluidosLocal {
  treino: boolean;
  nutricao: boolean;
}

const PREFIXO_CONCLUIDO = "physiq_tutorial_inicial_v2:";
const PREFIXO_LEGADO = "physiq_tutorial_inicial_v1:";

/**
 * Só alunos sem profissional passam pelo tutorial inicial:
 * precisa ter matrícula ativa do app (`app === true`), não ser profissional/master
 * e não possuir matrícula ativa com personal ou nutricionista.
 */
export function devePassarPeloTutorial(situacao: Situacao | null | undefined): boolean {
  if (!situacao || ehProfissional(situacao)) return false;
  const doApp = matriculaDoApp(situacao);
  if (!doApp) return false;
  const temProfissionalAtivo = situacao.matriculas.some((m) => !m.app && m.ativo);
  if (temProfissionalAtivo) return false;
  return doApp.modulos.includes("treino") || doApp.modulos.includes("nutricao");
}

/** Quais módulos o plano atual do aluno sem profissional libera. */
export function modulosDoTutorial(situacao: Situacao | null | undefined): ModulosTutorial {
  const doApp = matriculaDoApp(situacao);
  return {
    comTreino: !!doApp?.modulos.includes("treino"),
    comAlimentacao: !!doApp?.modulos.includes("nutricao"),
  };
}

/** Lista ordenada de etapas exibidas no stepper do tutorial. */
export function etapasDoTutorial(modulos: ModulosTutorial): readonly EtapaTutorial[] {
  const lista: EtapaTutorial[] = ["dados"];
  if (modulos.comTreino) lista.push("treino");
  if (modulos.comAlimentacao) lista.push("dieta");
  return lista;
}

/** Converte o objetivo escolhido em Boas-vindas (`objetivo_app`) para o formato da Dieta Interativa. */
export function objetivoDoAppParaNutri(obj: string | null | undefined): ObjetivoNutri | null {
  if (obj === "emagrecer" || obj === "ganhar_massa" || obj === "manter" || obj === "recomposicao") return obj;
  return null;
}

const DIAS_POR_FREQUENCIA: Record<number, readonly DiaSemana[]> = {
  1: ["QUA"],
  2: ["TER", "SEX"],
  3: ["SEG", "QUA", "SEX"],
  4: ["SEG", "TER", "QUI", "SEX"],
  5: ["SEG", "TER", "QUA", "QUI", "SEX"],
  6: ["SEG", "TER", "QUA", "QUI", "SEX", "SAB"],
  7: ["SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM"],
};

/** Converte a quantidade de dias/semana preenchida na Etapa 1 em dias iniciais sugeridos para o Personalizador de Treino. */
export function diasSugeridosPorFrequencia(diasPorSemana: number): DiaSemana[] {
  const n = Math.max(1, Math.min(7, Math.round(diasPorSemana || 4)));
  return [...(DIAS_POR_FREQUENCIA[n] ?? DIAS_POR_FREQUENCIA[4])];
}

export interface EstadoVerificacaoTutorial {
  comTreino: boolean;
  comAlimentacao: boolean;
  concluidoLocal: ModulosConcluidosLocal;
  temPerfil: boolean;
  temTreino: boolean;
  temDieta: boolean;
}

/** Confere se todos os módulos liberados no plano atual já foram concluídos localmente. */
export function jaConcluiuModulosAtuais(modulos: ModulosTutorial, local: ModulosConcluidosLocal): boolean {
  const treinoOk = !modulos.comTreino || local.treino;
  const dietaOk = !modulos.comAlimentacao || local.nutricao;
  return treinoOk && dietaOk;
}

/**
 * Decide qual etapa abrir no 1º login ou em upgrade de plano:
 * - Todos os módulos do plano atual já concluídos localmente → liberado.
 * - Todos os módulos do plano atual já montados (treino/dieta reais) → liberado.
 * - Aluno antigo que já tinha treino/dieta antes do tutorial (sem perfil salvo) → liberado (não trava).
 * - Upgrade de plano: se já tem perfil e já montou 1 módulo, abre SOMENTE o módulo que ficou faltando.
 * - Sem perfil salvo ainda → começa na etapa "dados".
 */
export function decidirEtapaInicial(estado: EstadoVerificacaoTutorial): DecisaoTutorial {
  if (jaConcluiuModulosAtuais({ comTreino: estado.comTreino, comAlimentacao: estado.comAlimentacao }, estado.concluidoLocal)) {
    return "concluido";
  }

  const faltaTreino = estado.comTreino && !estado.temTreino && !estado.concluidoLocal.treino;
  const faltaDieta = estado.comAlimentacao && !estado.temDieta && !estado.concluidoLocal.nutricao;

  if (!faltaTreino && !faltaDieta) return "concluido";

  // Proteção para aluno antigo anterior ao tutorial (já tinha treino ou dieta sem nunca ter passado pelo passo de perfil).
  if (!estado.temPerfil && ((estado.comTreino && estado.temTreino) || (estado.comAlimentacao && estado.temDieta))) {
    return "concluido";
  }

  if (!estado.temPerfil) return "dados";
  if (faltaTreino) return "treino";
  if (faltaDieta) return "dieta";
  return "concluido";
}

export function lerModulosConcluidos(userId: string | null | undefined): ModulosConcluidosLocal {
  if (!userId || typeof localStorage === "undefined") return { treino: false, nutricao: false };
  try {
    const bruto = localStorage.getItem(PREFIXO_CONCLUIDO + userId);
    if (bruto) {
      const parsed = JSON.parse(bruto) as Partial<ModulosConcluidosLocal>;
      return { treino: parsed.treino === true, nutricao: parsed.nutricao === true };
    }
    if (localStorage.getItem(PREFIXO_LEGADO + userId) === "1") {
      return { treino: true, nutricao: true };
    }
    return { treino: false, nutricao: false };
  } catch {
    return { treino: false, nutricao: false };
  }
}

export function marcarModulosConcluidos(
  userId: string | null | undefined,
  parcial: Partial<ModulosConcluidosLocal>,
): ModulosConcluidosLocal {
  const atual = lerModulosConcluidos(userId);
  const proximo: ModulosConcluidosLocal = {
    treino: atual.treino || parcial.treino === true,
    nutricao: atual.nutricao || parcial.nutricao === true,
  };
  if (userId && typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(PREFIXO_CONCLUIDO + userId, JSON.stringify(proximo));
    } catch {
      /* sem armazenamento disponível */
    }
  }
  return proximo;
}
