// Physiq — Fase 2: motor científico puro do Personalizador de Treino.
// Regras baseadas em volume semanal hipertrofia (Schoenfeld/Israetel), descanso >= 48h entre estímulos do mesmo músculo,
// 4 níveis por região (Remover = 0, Leve = 4–6, Normal = 8–12, Ênfase = 14–18 séries/sem) + Alongamento e mobilidade nos mesmos 4 níveis.
import { type DiaSemana, type TreinoPronto } from "@/app-aluno/sozinho/regras";
import { entrada3d } from "@/lib/exercicios3d";
import { blocoDoGrupoMuscular } from "@/lib/gruposMusculares";
import { estimarDuracaoMin } from "../duracao";
import type {
  ConfigPersonalizador,
  DefinicaoRegiao,
  DiaTreinoGerado,
  ExercicioCatalogo,
  ExercicioGerado,
  LocalTreino,
  NivelExperiencia,
  NivelRegiao,
  RegiaoId,
  TreinoPersonalizadoGerado,
  VolumeRegiao,
} from "./tipos";

export const REGIOES_CORPO: readonly DefinicaoRegiao[] = [
  { id: "peitoral", nome: "Peitoral", nomeCurto: "Peito", blocos: ["peito"], seriesBase: { leve: 5, normal: 10, enfase: 16 }, grande: true },
  { id: "ombros", nome: "Ombros", nomeCurto: "Ombros", blocos: ["ombro"], seriesBase: { leve: 4, normal: 10, enfase: 14 }, grande: false },
  { id: "costas", nome: "Costas", nomeCurto: "Costas", blocos: ["costas"], seriesBase: { leve: 5, normal: 12, enfase: 16 }, grande: true },
  { id: "quadriceps", nome: "Quadríceps", nomeCurto: "Quadríc.", blocos: ["quadriceps"], seriesBase: { leve: 5, normal: 12, enfase: 16 }, grande: true },
  { id: "gluteo_posterior", nome: "Glúteo / Post.", nomeCurto: "Glút./Post.", blocos: ["gluteo", "posterior"], seriesBase: { leve: 5, normal: 10, enfase: 16 }, grande: true },
  { id: "biceps_triceps", nome: "Braços (Bíc/Tríc)", nomeCurto: "Braços", blocos: ["biceps", "triceps"], seriesBase: { leve: 4, normal: 8, enfase: 14 }, grande: false },
  { id: "panturrilha", nome: "Panturrilha", nomeCurto: "Pant.", blocos: ["panturrilha"], seriesBase: { leve: 4, normal: 8, enfase: 12 }, grande: false },
  { id: "abdomen", nome: "Abdômen", nomeCurto: "Abdômen", blocos: ["abdomen"], seriesBase: { leve: 4, normal: 8, enfase: 12 }, grande: false },
] as const;

export const ORDEM_NIVEIS: readonly NivelRegiao[] = ["normal", "enfase", "leve", "remover"] as const;

export const ROTULO_NIVEL_REGIAO: Record<NivelRegiao, string> = {
  remover: "Removido",
  leve: "Leve",
  normal: "Normal",
  enfase: "Ênfase",
};

export const DESCRICAO_NIVEL_REGIAO: Record<NivelRegiao, string> = {
  remover: "0 exercícios · fora do treino",
  leve: "poucos exercícios",
  normal: "dentro da meta",
  enfase: "mais exercícios",
};

/** Ordem visual na UI (Segunda a Domingo), usando as chaves oficiais do banco (tb_semana_treinos). */
export const DIAS_SEMANA_UI: readonly DiaSemana[] = ["SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM"] as const;

export const ROTULO_DIA_CURTO: Record<DiaSemana, string> = {
  SEG: "Seg",
  TER: "Ter",
  QUA: "Qua",
  QUI: "Qui",
  SEX: "Sex",
  SAB: "Sáb",
  DOM: "Dom",
};

export const CONFIG_PADRAO_PERSONALIZADOR: ConfigPersonalizador = {
  dias: ["SEG", "QUA", "SEX", "SAB"],
  duracao: 60,
  experiencia: "intermediario",
  local: "academia",
  regioes: {
    peitoral: "normal",
    ombros: "normal",
    costas: "normal",
    quadriceps: "normal",
    gluteo_posterior: "normal",
    biceps_triceps: "normal",
    panturrilha: "normal",
    abdomen: "normal",
  },
  alongamento: "normal",
};

const MULT_EXPERIENCIA: Record<NivelExperiencia, number> = {
  iniciante: 0.8,
  intermediario: 1.0,
  avancado: 1.15,
};

export function proximoNivelRegiao(atual: NivelRegiao): NivelRegiao {
  const idx = ORDEM_NIVEIS.indexOf(atual);
  return ORDEM_NIVEIS[(idx + 1) % ORDEM_NIVEIS.length];
}

export function ordenarDiasSemana(dias: readonly DiaSemana[]): DiaSemana[] {
  const unicos = Array.from(new Set(dias));
  return unicos.sort((a, b) => DIAS_SEMANA_UI.indexOf(a) - DIAS_SEMANA_UI.indexOf(b));
}

/** Pisos semanais alinhados com `REGIOES_VOLUME` em `volumeSemanaAtiva.ts` para que Ênfase nunca caia para Equilibrado nem Normal caia para Leve. */
const ENFASE_MIN_SEMANA: Record<RegiaoId, number> = {
  peitoral: 14,
  ombros: 14,
  costas: 14,
  quadriceps: 14,
  gluteo_posterior: 14,
  biceps_triceps: 14,
  panturrilha: 12,
  abdomen: 12,
};

const NORMAL_MIN_SEMANA: Record<RegiaoId, number> = {
  peitoral: 6,
  ombros: 6,
  costas: 6,
  quadriceps: 6,
  gluteo_posterior: 6,
  biceps_triceps: 6,
  panturrilha: 5,
  abdomen: 5,
};

export function seriesAlvoRegiao(regiao: RegiaoId, nivel: NivelRegiao, experiencia: NivelExperiencia): number {
  if (nivel === "remover") return 0;
  const def = REGIOES_CORPO.find((r) => r.id === regiao)!;
  const bruto = Math.round(def.seriesBase[nivel] * MULT_EXPERIENCIA[experiencia]);
  const piso = nivel === "enfase" ? ENFASE_MIN_SEMANA[regiao] : nivel === "normal" ? NORMAL_MIN_SEMANA[regiao] : 3;
  return Math.max(piso, Math.min(20, bruto));
}

export function configAlongamento(nivel: NivelRegiao): { exerciciosPorSessao: number; minutosPorSessao: number } {
  if (nivel === "remover") return { exerciciosPorSessao: 0, minutosPorSessao: 0 };
  if (nivel === "leve") return { exerciciosPorSessao: 1, minutosPorSessao: 4 };
  if (nivel === "enfase") return { exerciciosPorSessao: 3, minutosPorSessao: 12 };
  return { exerciciosPorSessao: 2, minutosPorSessao: 8 };
}

/** Classifica um exercício do catálogo na sua região do personalizador (ou alongamento, ou null se cardio/outros). */
export function regiaoDoExercicio(e: Pick<ExercicioCatalogo, "grupo_muscular">): RegiaoId | "alongamento" | null {
  const bloco = blocoDoGrupoMuscular(e.grupo_muscular || "");
  if (bloco === "alongamento") return "alongamento";
  for (const r of REGIOES_CORPO) {
    if (r.blocos.includes(bloco)) return r.id;
  }
  return null;
}

const EQUIP_LOCAL: Record<LocalTreino, ReadonlySet<string>> = {
  academia: new Set(["barra", "halteres", "polia", "maquina", "smith", "peso_corporal", "anilha", "kettlebell", "elastico", "suspensao"]),
  halteres: new Set(["halteres", "peso_corporal", "anilha", "kettlebell", "elastico"]),
  casa: new Set(["peso_corporal", "elastico"]),
};

const PADROES_COMPOSTOS = new Set([
  "supino_inclinado",
  "supino_reto",
  "supino_declinado",
  "puxada_vertical",
  "remada",
  "desenvolvimento",
  "agachamento",
  "afundo",
  "terra_stiff",
  "elevacao_pelvica",
  "mergulho",
]);

/** Prioridade de padrões por região para garantir variedade biomecânica (compostos primeiro, isoladores depois). */
const ORDEM_PADROES: Record<RegiaoId, readonly string[]> = {
  peitoral: ["supino_inclinado", "supino_reto", "crucifixo", "supino_declinado"],
  ombros: ["desenvolvimento", "elevacao_lateral", "crucifixo_invertido", "elevacao_frontal", "remada_alta"],
  costas: ["puxada_vertical", "remada", "pulldown", "encolhimento", "extensao_lombar"],
  quadriceps: ["agachamento", "afundo", "extensao_joelho"],
  gluteo_posterior: ["elevacao_pelvica", "terra_stiff", "flexao_joelho", "abducao_quadril", "coice_gluteo", "aducao_quadril"],
  biceps_triceps: ["rosca_direta", "triceps_extensao", "rosca_martelo", "triceps_frances", "rosca_scott", "mergulho"],
  panturrilha: ["panturrilha"],
  abdomen: ["abdominal_supra", "prancha", "abdominal_infra", "abdominal_obliquo"],
};

const SUPERIORES: readonly RegiaoId[] = ["peitoral", "costas", "ombros", "biceps_triceps"];
const EMPURRAR: readonly RegiaoId[] = ["peitoral", "ombros", "biceps_triceps"];
const PUXAR: readonly RegiaoId[] = ["costas", "biceps_triceps", "ombros"];
const INFERIORES: readonly RegiaoId[] = ["quadriceps", "gluteo_posterior", "panturrilha", "abdomen"];

interface TemplateDia {
  nome: string;
  nomeCurto: string;
  regioes: RegiaoId[];
  focoMobilidade: "superior" | "inferior" | "geral";
}

function filtrarAtivas(lista: readonly RegiaoId[], regioes: Record<RegiaoId, NivelRegiao>): RegiaoId[] {
  return lista.filter((r) => regioes[r] !== "remover");
}

function montarTemplatesDivisao(
  diasOrdenados: DiaSemana[],
  regioes: Record<RegiaoId, NivelRegiao>,
): { nomeDivisao: string; templates: TemplateDia[] } {
  const n = diasOrdenados.length;
  const ativas = REGIOES_CORPO.map((r) => r.id).filter((id) => regioes[id] !== "remover");
  const temSup = SUPERIORES.some((r) => regioes[r] !== "remover");
  const temInf = INFERIORES.some((r) => regioes[r] !== "remover");
  const enfases = ativas.filter((r) => regioes[r] === "enfase");

  // Se o aluno deixou só superiores ou só inferiores (removeu o outro hemisfério), faz rodízio focado nas regiões ativas.
  if (!temSup || !temInf) {
    const focoMob = temSup ? "superior" : "inferior";
    const nomeFoco = temSup ? "Superiores" : "Inferiores";
    const templates: TemplateDia[] = diasOrdenados.map((_, idx) => ({
      nome: `${nomeFoco} ${String.fromCharCode(65 + idx)}`,
      nomeCurto: `${nomeFoco.slice(0, 5)} ${String.fromCharCode(65 + idx)}`,
      regioes: [...ativas],
      focoMobilidade: focoMob,
    }));
    return { nomeDivisao: `${nomeFoco} (${n}×/sem)`, templates };
  }

  // 1 ou 2 dias → Full Body equilibrado
  if (n <= 2) {
    const templates: TemplateDia[] = diasOrdenados.map((_, idx) => ({
      nome: idx === 0 ? "Corpo Inteiro A" : "Corpo Inteiro B",
      nomeCurto: idx === 0 ? "Full A" : "Full B",
      regioes: [...ativas],
      focoMobilidade: "geral",
    }));
    return { nomeDivisao: "Corpo Inteiro (Full Body)", templates };
  }

  // 3 dias → Full Body A/B/C se houver folga de 48h+ ou PPL se dias forem consecutivos
  if (n === 3) {
    const temConsecutivos = diasOrdenados.some((d, i) => {
      const prox = diasOrdenados[(i + 1) % n];
      const diff = (DIAS_SEMANA_UI.indexOf(prox) - DIAS_SEMANA_UI.indexOf(d) + 7) % 7;
      return diff === 1;
    });
    if (temConsecutivos) {
      return {
        nomeDivisao: "Push / Pull / Legs (ABC)",
        templates: [
          { nome: "Empurrar (Peito + Ombro + Tríc.)", nomeCurto: "Push", regioes: filtrarAtivas([...EMPURRAR, "abdomen"], regioes), focoMobilidade: "superior" },
          { nome: "Puxar (Costas + Bíceps)", nomeCurto: "Pull", regioes: filtrarAtivas(["costas", "biceps_triceps"], regioes), focoMobilidade: "superior" },
          { nome: "Inferiores (Pernas + Glúteos)", nomeCurto: "Pernas", regioes: filtrarAtivas(INFERIORES, regioes), focoMobilidade: "inferior" },
        ],
      };
    }
    return {
      nomeDivisao: "Corpo Inteiro A / B / C",
      templates: [
        { nome: "Corpo Inteiro A", nomeCurto: "Full A", regioes: [...ativas], focoMobilidade: "geral" },
        { nome: "Corpo Inteiro B", nomeCurto: "Full B", regioes: [...ativas], focoMobilidade: "geral" },
        { nome: "Corpo Inteiro C", nomeCurto: "Full C", regioes: [...ativas], focoMobilidade: "geral" },
      ],
    };
  }

  // 4 dias → Upper / Lower (Superior / Inferior) 2×, com ordenação dando prioridade às regiões de ênfase
  if (n === 4) {
    const supA = filtrarAtivas(["peitoral", "costas", "ombros", "biceps_triceps"], regioes);
    const infA = filtrarAtivas(["quadriceps", "gluteo_posterior", "panturrilha", "abdomen"], regioes);
    const supB = filtrarAtivas(["ombros", "peitoral", "costas", "biceps_triceps"], regioes);
    const infB = filtrarAtivas(["gluteo_posterior", "quadriceps", "panturrilha", "abdomen"], regioes);
    return {
      nomeDivisao: "Upper / Lower (Superior / Inferior)",
      templates: [
        { nome: "Superiores A (Peito + Costas)", nomeCurto: "Sup. A", regioes: supA, focoMobilidade: "superior" },
        { nome: "Inferiores A (Quadríc. + Glút.)", nomeCurto: "Inf. A", regioes: infA, focoMobilidade: "inferior" },
        { nome: "Superiores B (Ombros + Braços)", nomeCurto: "Sup. B", regioes: supB, focoMobilidade: "superior" },
        { nome: "Inferiores B (Post. + Glúteos)", nomeCurto: "Inf. B", regioes: infB, focoMobilidade: "inferior" },
      ],
    };
  }

  // 5 dias → Upper / Lower + Push / Pull / Legs
  if (n === 5) {
    return {
      nomeDivisao: "Upper / Lower + Push / Pull / Legs",
      templates: [
        { nome: "Superiores (Força)", nomeCurto: "Superiores", regioes: filtrarAtivas(["peitoral", "costas", "ombros", "biceps_triceps"], regioes), focoMobilidade: "superior" },
        { nome: "Inferiores A (Quadríceps)", nomeCurto: "Pernas A", regioes: filtrarAtivas(["quadriceps", "gluteo_posterior", "panturrilha"], regioes), focoMobilidade: "inferior" },
        { nome: "Empurrar (Peito + Ombro)", nomeCurto: "Push", regioes: filtrarAtivas(["peitoral", "ombros", "biceps_triceps", "abdomen"], regioes), focoMobilidade: "superior" },
        { nome: "Puxar (Costas + Bíceps)", nomeCurto: "Pull", regioes: filtrarAtivas(["costas", "biceps_triceps", "ombros"], regioes), focoMobilidade: "superior" },
        { nome: "Inferiores B (Glút. + Post.)", nomeCurto: "Pernas B", regioes: filtrarAtivas(["gluteo_posterior", "quadriceps", "panturrilha", "abdomen"], regioes), focoMobilidade: "inferior" },
      ],
    };
  }

  // 6 ou 7 dias → Push / Pull / Legs 2× (+ dia de Ênfase/Core se 7 dias)
  const ppl: TemplateDia[] = [
    { nome: "Empurrar A (Peito + Ombro)", nomeCurto: "Push A", regioes: filtrarAtivas(EMPURRAR, regioes), focoMobilidade: "superior" },
    { nome: "Puxar A (Costas + Bíceps)", nomeCurto: "Pull A", regioes: filtrarAtivas(PUXAR, regioes), focoMobilidade: "superior" },
    { nome: "Inferiores A (Quadríceps)", nomeCurto: "Pernas A", regioes: filtrarAtivas(INFERIORES, regioes), focoMobilidade: "inferior" },
    { nome: "Empurrar B (Ombro + Peito)", nomeCurto: "Push B", regioes: filtrarAtivas(["ombros", "peitoral", "biceps_triceps"], regioes), focoMobilidade: "superior" },
    { nome: "Puxar B (Costas + Braços)", nomeCurto: "Pull B", regioes: filtrarAtivas(["costas", "biceps_triceps", "abdomen"], regioes), focoMobilidade: "superior" },
    { nome: "Inferiores B (Glút. + Post.)", nomeCurto: "Pernas B", regioes: filtrarAtivas(["gluteo_posterior", "quadriceps", "panturrilha"], regioes), focoMobilidade: "inferior" },
  ];
  if (n === 7) {
    const focoExtra = enfases.length > 0 ? enfases : filtrarAtivas(["abdomen", "panturrilha", "ombros"], regioes);
    ppl.push({
      nome: enfases.length > 0 ? "Ênfase + Mobilidade" : "Core + Mobilidade",
      nomeCurto: enfases.length > 0 ? "Ênfase" : "Core",
      regioes: focoExtra.length > 0 ? focoExtra : ativas.slice(0, 2),
      focoMobilidade: "geral",
    });
  }
  return { nomeDivisao: n === 7 ? "Push / Pull / Legs 2× + Ênfase" : "Push / Pull / Legs 2×", templates: ppl };
}

/** Resumo vivo mostrado no rodapé do Passo 1 antes mesmo de clicar em Gerar. */
export function descreverDivisaoCalculada(config: ConfigPersonalizador): {
  divisao: string;
  texto: string;
  podeGerar: boolean;
} {
  const dias = ordenarDiasSemana(config.dias);
  const ativas = REGIOES_CORPO.filter((r) => config.regioes[r.id] !== "remover");
  if (dias.length === 0) {
    return { divisao: "Escolha os dias", texto: "Selecione pelo menos 1 dia da semana para montar seu treino.", podeGerar: false };
  }
  if (ativas.length === 0 && config.alongamento === "remover") {
    return { divisao: "Nenhuma região ativa", texto: "Ative pelo menos uma região muscular ou alongamento para gerar.", podeGerar: false };
  }
  const { nomeDivisao } = montarTemplatesDivisao(dias, config.regioes);
  const enfases = ativas.filter((r) => config.regioes[r.id] === "enfase").map((r) => r.nome);
  const removidas = REGIOES_CORPO.filter((r) => config.regioes[r.id] === "remover").map((r) => r.nome);

  const partes: string[] = [];
  if (enfases.length > 0) {
    const listaEnfases = enfases.length <= 1 ? enfases[0] : `${enfases.slice(0, -1).join(", ")} e ${enfases[enfases.length - 1]}`;
    partes.push(`ênfase em ${listaEnfases}`);
  }
  const detalhes: string[] = ["48h+ de descanso"];
  if (removidas.length > 0) detalhes.push(`sem ${removidas.slice(0, 2).join(", ")}${removidas.length > 2 ? ` (+${removidas.length - 2})` : ""}`);
  if (config.alongamento !== "remover") detalhes.push(`+ mobilidade (${ROTULO_NIVEL_REGIAO[config.alongamento].toLowerCase()})`);

  const titulo = partes.length > 0 ? `${nomeDivisao} + ${partes[0]}` : nomeDivisao;
  return {
    divisao: nomeDivisao,
    texto: `${titulo} (${detalhes.join("; ")}).`,
    podeGerar: true,
  };
}

function pontuarExercicio(e: ExercicioCatalogo, local: LocalTreino, padraoPreferido?: string): number {
  let score = 0;
  const equipPermitidos = EQUIP_LOCAL[local];
  if (!e.equipamento || equipPermitidos.has(e.equipamento)) score += 100;
  else if (local === "halteres" && e.equipamento === "barra") score += 20;
  if (entrada3d(e.id)) score += 35;
  if (e.imagem_url) score += 10;
  if (padraoPreferido && e.padrao_movimento === padraoPreferido) score += 50;
  if (e.padrao_movimento && PADROES_COMPOSTOS.has(e.padrao_movimento)) score += 12;
  return score;
}

function escolherExerciciosParaRegiao(
  regiao: RegiaoId,
  qtdExercicios: number,
  catalogo: readonly ExercicioCatalogo[],
  local: LocalTreino,
  usadosNoDia: Set<string>,
  usadosNaSemana: Map<string, number>,
): ExercicioCatalogo[] {
  const candidatos = catalogo.filter((e) => regiaoDoExercicio(e) === regiao && !usadosNoDia.has(e.id));
  if (candidatos.length === 0) return [];

  const padroesOrdem = ORDEM_PADROES[regiao] ?? [];
  const escolhidos: ExercicioCatalogo[] = [];
  const padroesUsados = new Set<string>();

  for (let i = 0; i < qtdExercicios; i++) {
    const padraoAlvo = padroesOrdem[i % Math.max(1, padroesOrdem.length)];
    const restantes = candidatos.filter((c) => !escolhidos.some((x) => x.id === c.id));
    if (restantes.length === 0) break;

    restantes.sort((a, b) => {
      const penA = (usadosNaSemana.get(a.id) ?? 0) * 28 + (a.padrao_movimento && padroesUsados.has(a.padrao_movimento) ? 22 : 0);
      const penB = (usadosNaSemana.get(b.id) ?? 0) * 28 + (b.padrao_movimento && padroesUsados.has(b.padrao_movimento) ? 22 : 0);
      const sA = pontuarExercicio(a, local, padraoAlvo) - penA;
      const sB = pontuarExercicio(b, local, padraoAlvo) - penB;
      return sB - sA || a.nome.localeCompare(b.nome, "pt-BR");
    });

    const melhor = restantes[0];
    escolhidos.push(melhor);
    usadosNoDia.add(melhor.id);
    if (melhor.padrao_movimento) padroesUsados.add(melhor.padrao_movimento);
    usadosNaSemana.set(melhor.id, (usadosNaSemana.get(melhor.id) ?? 0) + 1);
  }
  return escolhidos;
}

function escolherAlongamentos(
  qtd: number,
  foco: "superior" | "inferior" | "geral",
  catalogo: readonly ExercicioCatalogo[],
  usadosNaSemana: Map<string, number>,
): ExercicioCatalogo[] {
  if (qtd <= 0) return [];
  const todos = catalogo.filter((e) => regiaoDoExercicio(e) === "alongamento");
  if (todos.length === 0) return [];

  const preferidos =
    foco === "superior"
      ? new Set(["along_ombro", "along_coluna", "along_pescoco", "along_punho"])
      : foco === "inferior"
        ? new Set(["along_posterior", "along_quadril", "along_coluna"])
        : new Set(["along_coluna", "along_quadril", "along_ombro", "along_posterior"]);

  const ordenados = [...todos].sort((a, b) => {
    const pA = (a.padrao_movimento && preferidos.has(a.padrao_movimento) ? 40 : 0) - (usadosNaSemana.get(a.id) ?? 0) * 25;
    const pB = (b.padrao_movimento && preferidos.has(b.padrao_movimento) ? 40 : 0) - (usadosNaSemana.get(b.id) ?? 0) * 25;
    return pB - pA || a.nome.localeCompare(b.nome, "pt-BR");
  });

  const pegos = ordenados.slice(0, qtd);
  for (const al of pegos) usadosNaSemana.set(al.id, (usadosNaSemana.get(al.id) ?? 0) + 1);
  return pegos;
}

/** Gera o treino semanal personalizado completo a partir das escolhas do aluno e do catálogo real de exercícios. */
export function gerarTreinoPersonalizado(
  config: ConfigPersonalizador,
  catalogo: readonly ExercicioCatalogo[],
): TreinoPersonalizadoGerado {
  const diasOrdenados = ordenarDiasSemana(config.dias);
  const { divisao, texto } = descreverDivisaoCalculada(config);
  const { templates } = montarTemplatesDivisao(diasOrdenados, config.regioes);
  const infoAlong = configAlongamento(config.alongamento);

  // Conta em quantos dias cada região aparece na semana para distribuir as séries semanais cientificamente
  const frequenciaPorRegiao = new Map<RegiaoId, number>();
  for (const t of templates) {
    for (const r of t.regioes) frequenciaPorRegiao.set(r, (frequenciaPorRegiao.get(r) ?? 0) + 1);
  }

  // Garante que nenhuma região ativa fique de fora da semana (ex.: se o split omitiu alguma, injeta no dia com menos regiões)
  for (const def of REGIOES_CORPO) {
    if (config.regioes[def.id] !== "remover" && (frequenciaPorRegiao.get(def.id) ?? 0) === 0 && templates.length > 0) {
      const menorDia = [...templates].sort((a, b) => a.regioes.length - b.regioes.length)[0];
      menorDia.regioes.push(def.id);
      frequenciaPorRegiao.set(def.id, 1);
    }
  }

  // Teto de séries de força por sessão pela duração escolhida (flexibilizado apenas para preservar o piso científico das ênfases)
  const tetoSeriesSessao = config.duracao === 45 ? 16 : config.duracao === 75 ? 26 : 21;
  const usadosNaSemana = new Map<string, number>();
  const seriesEfetivasPorRegiao = new Map<RegiaoId, number>();
  const ocorrenciaPorRegiao = new Map<RegiaoId, number>();
  const diasGerados: DiaTreinoGerado[] = [];

  for (let i = 0; i < diasOrdenados.length; i++) {
    const dia = diasOrdenados[i];
    const tpl = templates[i % templates.length];
    const letra = String.fromCharCode(65 + i);

    // Ordena regiões do dia colocando Ênfase primeiro, depois grandes, depois acessórios
    const regioesDia = [...new Set(tpl.regioes)].sort((a, b) => {
      const prio = (r: RegiaoId) => {
        const nv = config.regioes[r];
        const def = REGIOES_CORPO.find((d) => d.id === r)!;
        return (nv === "enfase" ? 100 : nv === "normal" ? 50 : 10) + (def.grande ? 20 : 0);
      };
      return prio(b) - prio(a);
    });

    // Calcula cota exata de séries por região neste dia (distribuindo resto pelas ocorrências) + piso científico inegociável
    const cotas = regioesDia.map((r) => {
      const nivel = config.regioes[r];
      const alvoSemana = seriesAlvoRegiao(r, nivel, config.experiencia);
      const freq = Math.max(1, frequenciaPorRegiao.get(r) ?? 1);
      const idxOcorrencia = ocorrenciaPorRegiao.get(r) ?? 0;
      ocorrenciaPorRegiao.set(r, idxOcorrencia + 1);

      const base = Math.floor(alvoSemana / freq);
      const resto = alvoSemana % freq;
      const porSessao = Math.max(2, base + (idxOcorrencia < resto ? 1 : 0));

      const pisoSemana = nivel === "enfase" ? ENFASE_MIN_SEMANA[r] : nivel === "normal" ? NORMAL_MIN_SEMANA[r] : 4;
      const pisoBase = Math.floor(pisoSemana / freq);
      const pisoResto = pisoSemana % freq;
      const piso = Math.min(porSessao, Math.max(2, pisoBase + (idxOcorrencia < pisoResto ? 1 : 0)));

      return { regiao: r, series: porSessao, piso };
    });

    // Ajusta suavemente se passar do teto de duração, cortando primeiro Leve → Normal → gordura acima do piso de Ênfase.
    // Nunca derruba uma região em Ênfase abaixo do limiar científico de Ênfase (14/12 sér./sem) nem Normal abaixo de Equilibrado (6/5 sér./sem).
    const pesoReducao = (nv: NivelRegiao) => (nv === "leve" ? 2 : nv === "normal" ? 1 : 0);
    let somaSessao = cotas.reduce((acc, c) => acc + c.series, 0);
    while (somaSessao > tetoSeriesSessao) {
      const alvoReducao = [...cotas]
        .filter((c) => c.series > c.piso)
        .sort((a, b) => {
          const wA = pesoReducao(config.regioes[a.regiao]);
          const wB = pesoReducao(config.regioes[b.regiao]);
          return wB - wA || b.series - b.piso - (a.series - a.piso) || b.series - a.series;
        })[0];
      if (!alvoReducao) break;
      alvoReducao.series -= 1;
      somaSessao -= 1;
    }

    const usadosNoDia = new Set<string>();
    const exerciciosDia: ExercicioGerado[] = [];

    for (const { regiao, series } of cotas) {
      const nivel = config.regioes[regiao];
      if (nivel === "remover" || series <= 0) continue;

      // Quantos exercícios para cobrir `series` (cada exercício 2 a 4 séries; até 4 exercícios se 13–16 séries numa sessão)
      const qtdEx = Math.max(1, Math.min(4, Math.ceil(series / 4)));
      const selecionados = escolherExerciciosParaRegiao(regiao, qtdEx, catalogo, config.local, usadosNoDia, usadosNaSemana);
      if (selecionados.length === 0) continue;

      // Distribui `series` entre os exercícios selecionados (ex.: 7 → 4 + 3; 8 → 4 + 4; 9 → 3 + 3 + 3)
      const base = Math.floor(series / selecionados.length);
      let resto = series % selecionados.length;

      selecionados.forEach((ex, idx) => {
        const sEx = Math.max(2, Math.min(5, base + (resto > 0 ? 1 : 0)));
        if (resto > 0) resto--;
        const composto = idx === 0 && !!ex.padrao_movimento && PADROES_COMPOSTOS.has(ex.padrao_movimento);
        const reps =
          regiao === "abdomen"
            ? ex.padrao_movimento === "prancha"
              ? "30–45s"
              : "12–15"
            : composto
              ? config.experiencia === "iniciante"
                ? "10–12"
                : "8–10"
              : "10–15";
        const descanso = composto ? 90 : regiao === "abdomen" || regiao === "panturrilha" ? 45 : 60;

        exerciciosDia.push({
          exercicio_id: ex.id,
          nome: ex.nome,
          grupo_muscular: ex.grupo_muscular,
          regiao,
          nivel,
          series: sEx,
          reps,
          descanso_segundos: descanso,
          observacao: nivel === "enfase" ? "Foco de ênfase — controle a excêntrica" : null,
          imagem_url: ex.imagem_url ?? null,
          padrao_movimento: ex.padrao_movimento ?? null,
          equipamento: ex.equipamento ?? null,
          subgrupo: ex.subgrupo ?? null,
          tipo: ex.tipo ?? null,
        });
        seriesEfetivasPorRegiao.set(regiao, (seriesEfetivasPorRegiao.get(regiao) ?? 0) + sEx);
      });
    }

    // Bloco final: Alongamento e mobilidade nos mesmos 4 níveis
    const alongs = escolherAlongamentos(infoAlong.exerciciosPorSessao, tpl.focoMobilidade, catalogo, usadosNaSemana);
    for (const al of alongs) {
      exerciciosDia.push({
        exercicio_id: al.id,
        nome: al.nome,
        grupo_muscular: al.grupo_muscular,
        regiao: "alongamento",
        nivel: config.alongamento,
        series: config.alongamento === "enfase" ? 3 : 2,
        reps: "30s",
        descanso_segundos: 30,
        observacao: "Alongamento e mobilidade",
        imagem_url: al.imagem_url ?? null,
        padrao_movimento: al.padrao_movimento ?? null,
        equipamento: al.equipamento ?? null,
        subgrupo: al.subgrupo ?? null,
        tipo: al.tipo ?? null,
      });
    }

    const minutosEstimados =
      estimarDuracaoMin(exerciciosDia.map((e) => ({ series: e.series, descansoSeg: e.descanso_segundos }))) ?? 15;

    diasGerados.push({
      letra,
      dia,
      nome: tpl.nome,
      nomeCurto: tpl.nomeCurto,
      minutosEstimados,
      exercicios: exerciciosDia,
    });
  }

  const volumes: VolumeRegiao[] = REGIOES_CORPO.map((r) => ({
    id: r.id,
    nome: r.nome,
    nivel: config.regioes[r.id],
    seriesSemana: seriesEfetivasPorRegiao.get(r.id) ?? 0,
    metaAlvo: seriesAlvoRegiao(r.id, config.regioes[r.id], config.experiencia),
  }));

  const enfasesNomes = REGIOES_CORPO.filter((r) => config.regioes[r.id] === "enfase").map((r) => r.nomeCurto);
  const nomeTreino =
    enfasesNomes.length > 0
      ? `Personalizado · Ênfase ${enfasesNomes.slice(0, 2).join(" + ")}`
      : `Personalizado · ${divisao}`;

  return {
    nome: nomeTreino,
    divisao,
    resumoCientifico: texto,
    dias: diasGerados,
    volumes,
    alongamento: {
      nivel: config.alongamento,
      exerciciosPorSessao: infoAlong.exerciciosPorSessao,
      minutosPorSessao: infoAlong.minutosPorSessao,
    },
    config: { ...config, dias: diasOrdenados },
  };
}

/** Converte o treino personalizado gerado para o contrato oficial TreinoPronto (compatível 100% com aplicarTreinoPronto do PowerSync). */
export function converterParaTreinoPronto(gerado: TreinoPersonalizadoGerado): TreinoPronto {
  return {
    id: `personalizado-${Date.now()}`,
    codigo: `personalizado-${gerado.dias.length}x`,
    nome: gerado.nome,
    objetivo: "manter",
    nivel: gerado.config.experiencia,
    dias_por_semana: gerado.dias.length,
    divisao: gerado.dias.map((d) => d.letra).join(" · "),
    descricao: gerado.resumoCientifico,
    ordem: 0,
    grupos: gerado.dias.map((d, idx) => ({
      id: `grupo-${d.letra}-${idx}`,
      letra: d.letra,
      nome: `Treino ${d.letra} — ${d.nome}`,
      dias: [d.dia],
      ordem: idx,
      exercicios: d.exercicios.map((ex, eIdx) => ({
        id: `ex-${d.letra}-${eIdx}`,
        exercicio_id: ex.exercicio_id,
        ordem: eIdx,
        series: ex.series,
        reps: ex.reps,
        descanso_segundos: ex.descanso_segundos,
        observacao: ex.observacao ?? null,
        exercicio: {
          id: ex.exercicio_id,
          nome: ex.nome,
          grupo_muscular: ex.grupo_muscular,
          imagem_url: ex.imagem_url ?? null,
          tipo: ex.tipo ?? null,
        },
      })),
    })),
  };
}

export function rotuloDiaCompleto(dia: DiaSemana): string {
  const mapa: Record<DiaSemana, string> = {
    SEG: "Segunda",
    TER: "Terça",
    QUA: "Quarta",
    QUI: "Quinta",
    SEX: "Sexta",
    SAB: "Sábado",
    DOM: "Domingo",
  };
  return mapa[dia] ?? ROTULO_DIA_CURTO[dia] ?? dia;
}
