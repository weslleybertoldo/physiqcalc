// Physiq — Fase 1: tipos da Nutrição Interativa (meta científica, 3 modelos prontos, montagem livre, semáforo e dicas em tempo real).

export type ObjetivoNutri = "emagrecer" | "ganhar_massa" | "recomposicao" | "manter";
export type SexoBiologico = "masculino" | "feminino";
export type RitmoMeta = "leve" | "moderado" | "intenso";
export type NivelModelo = "simples" | "normal" | "completa" | "personalizado";
export type CategoriaAlimento = "proteina" | "carboidrato" | "gordura" | "laticinio" | "fruta" | "vegetal";
export type CorSemaforo = "verde" | "amarelo" | "vermelho" | "neutro";

export interface PerfilNutri {
  objetivo: ObjetivoNutri;
  sexo: SexoBiologico;
  idade: number;
  /** Data de nascimento ISO YYYY-MM-DD (editável em Perfil › Conta; quando presente, calcula a idade automaticamente). */
  data_nascimento?: string | null;
  altura_cm: number;
  peso_atual_kg: number;
  peso_alvo_kg: number;
  dias_treino_semana: number;
  ritmo: RitmoMeta;
  /** Data ISO YYYY-MM-DD do início do ciclo mensal de peso (usado na Fase 4 para popup mensal). */
  ciclo_peso_em: string;
  atualizado_em: string;
  /** Marcadores sincronizados em nuvem dos módulos concluídos no tutorial inicial (permitem upgrade de plano sem repetir etapas). */
  tutorial_treino_ok?: boolean;
  tutorial_dieta_ok?: boolean;
}

export interface ProjecaoPeso {
  direcao: "ganho" | "perda";
  kg_por_mes: number;
  mes_estimado: string;
  semanas_estimadas: number;
  frase: string;
}

export interface DivergenciaDieta {
  direcao: "acima" | "abaixo";
  kcal_dieta: number;
  kcal_meta: number;
  diferenca_kcal: number;
  tag: string;
  titulo: string;
  mensagem: string;
}

export interface MetaCientifica {
  tmb_kcal: number;
  get_kcal: number;
  kcal_meta: number;
  delta_kcal: number;
  proteina_g: number;
  carboidrato_g: number;
  gordura_g: number;
  fibra_g: number;
  agua_ml: number;
  semanas_estimadas: number | null;
  ritmo_kg_semana: number;
  aviso_piso: string | null;
}

export interface MacrosResumo {
  kcal: number;
  proteina_g: number;
  carboidrato_g: number;
  gordura_g: number;
  fibra_g: number;
}

export interface AlimentoBase {
  id: string;
  nome: string;
  categoria: CategoriaAlimento;
  /** Valores por 100 g (base TACO). */
  kcal_100g: number;
  proteina_100g: number;
  carboidrato_100g: number;
  gordura_100g: number;
  fibra_100g: number;
  /** Porção padrão sugerida ao adicionar (em gramas). */
  porcao_g: number;
  /** Rótulo amigável da porção padrão (ex.: "1 unidade", "2 fatias", "1 escumadeira"). */
  medida_caseira: string;
  /** IDs sugeridos como troca mais leve / equilibrada (em ordem de prioridade). */
  trocas_leves?: string[];
  /** Marca se o alimento é denso em gordura (para detecção de excesso no semáforo/dicas). */
  alto_em_gordura?: boolean;
  /** Criado pelo próprio aluno. */
  proprio?: boolean;
}

export interface ItemRefeicaoLivre {
  id: string;
  alimento_id: string;
  nome: string;
  gramas: number;
  kcal_100g: number;
  proteina_100g: number;
  carboidrato_100g: number;
  gordura_100g: number;
  fibra_100g: number;
  categoria?: CategoriaAlimento;
  alto_em_gordura?: boolean;
}

export interface RefeicaoInterativa {
  id: string;
  nome: string;
  horario: string;
  /** Fração esperada das calorias diárias (ex.: 0.22 para café, 0.34 para almoço). */
  peso_meta: number;
  itens: ItemRefeicaoLivre[];
  concluida: boolean;
}

export interface AvaliacaoMacro {
  atual: number;
  meta: number;
  diferenca: number;
  pct: number;
  cor: CorSemaforo;
  rotulo: string;
}

export interface AvaliacaoRefeicao {
  refeicao_id: string;
  totais: MacrosResumo;
  meta_kcal: number;
  cor: CorSemaforo;
  rotulo: string;
  gordura_alta: boolean;
}

export interface AvaliacaoDia {
  totais: MacrosResumo;
  calorias: AvaliacaoMacro;
  proteina: AvaliacaoMacro;
  carboidrato: AvaliacaoMacro;
  gordura: AvaliacaoMacro;
  geral: CorSemaforo;
  rotulo_geral: string;
  por_refeicao: Record<string, AvaliacaoRefeicao>;
  tem_alimentos: boolean;
}

export interface TrocaSugerida {
  refeicao_id: string;
  refeicao_nome: string;
  item_id: string;
  de_nome: string;
  de_gramas: number;
  para_alimento: AlimentoBase;
  para_gramas: number;
  economia_kcal: number;
  economia_gordura_g: number;
  ganho_proteina_g: number;
}

export interface AdicaoSugerida {
  refeicao_id: string;
  refeicao_nome: string;
  alimento: AlimentoBase;
  gramas: number;
  ganho_proteina_g: number;
  ganho_kcal: number;
}

export interface DicaNutricional {
  id: string;
  cor: CorSemaforo;
  titulo: string;
  texto: string;
  troca?: TrocaSugerida;
  adicao?: AdicaoSugerida;
}

export interface ModeloProntoResumo {
  nivel: Exclude<NivelModelo, "personalizado">;
  titulo: string;
  subtitulo: string;
  destaque: string;
  resumo_alimentos: string;
  refeicoes: RefeicaoInterativa[];
  totais: MacrosResumo;
}

export interface EstadoDietaInterativa {
  versao: 1;
  perfil: PerfilNutri | null;
  modelo_escolhido: NivelModelo | null;
  /** Cardápio padrão salvo pelo aluno para preencher novos dias com 1 toque. */
  cardapio_padrao: RefeicaoInterativa[] | null;
  /** Registro diário indexado por YYYY-MM-DD (mantém histórico dos últimos 35 dias para IA/relatório mensal). */
  dias: Record<string, RefeicaoInterativa[]>;
  /** Alimentos próprios criados pelo aluno neste modo. */
  meus_alimentos: AlimentoBase[];
  /** Timestamp ISO da última edição local ou sincronizada na nuvem (Fase 1B). */
  atualizado_em?: string;
}
