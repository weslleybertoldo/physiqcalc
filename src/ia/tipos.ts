export interface PesoHistorico {
  data: string;
  peso_kg: number;
}

export interface CicloIa {
  inicio_ciclo: string;
  dias_no_ciclo: number;
  dias_restantes: number;
  ultimo_peso_kg: number | null;
  peso_anterior_kg: number | null;
  peso_atualizado_em: string | null;
  peso_mes_preenchido_em: string | null;
  adiado_em: string | null;
  opt_in_ia_em: string | null;
  historico_pesos: PesoHistorico[];
}

export interface PontoDiagnostico {
  area: string;
  texto: string;
}

export interface ItemPlanoMelhoria {
  titulo: string;
  detalhe: string;
}

export interface DiaMapa30 {
  dia: string;
  dieta: "verde" | "amarelo" | "vermelho" | "vazio";
  treino: boolean;
  sono_ok: boolean;
}

export interface EvolucaoCargaItem {
  exercicio: string;
  carga_anterior_kg: number;
  carga_atual_kg: number;
  status: "subiu" | "estagnado" | "caiu";
}

export interface SerieResumoIa {
  exercicio: string;
  data_treino: string;
  peso: number;
  grupo_muscular?: string | null;
}

export interface VolumeMuscularIa {
  musculo: string;
  series_7d: number;
  media_semanal_30d: number;
  status: "baixo" | "ideal" | "alto";
}

export interface EvolucaoCorporalIa {
  ultima_data: string;
  peso_kg: number | null;
  gordura_pct: number | null;
  massa_magra_kg: number | null;
  massa_gorda_kg: number | null;
  imc: number | null;
  medidas_atuais?: Record<string, number>;
  variacao?: {
    periodo_dias: number;
    peso_kg?: number | null;
    gordura_pct?: number | null;
    massa_magra_kg?: number | null;
    cintura_cm?: number | null;
    abdomen_cm?: number | null;
    braco_d_cm?: number | null;
    coxa_d_cm?: number | null;
  } | null;
  historico_peso?: Array<{ data: string; peso_kg: number; gordura_pct?: number | null }>;
}

export interface GradeDiaInputIa {
  /** 0 = Domingo ... 6 = Sábado */
  diaIdx: number;
  treinos: string[];
  exercicios: string[];
}

export interface GradeDiaSnapshotIa {
  dia: string;
  treinos: string[];
  exercicios: string[];
  feitos_30d: number;
  faltas_30d: number;
}

export interface TreinoPuladoIa {
  treino: string;
  dia: string;
  faltas: number;
  feitos: number;
}

export interface RotinaDetalheIa {
  rotina: string;
  tipo: string;
  horario?: string | null;
  feitas_14d: number;
  esperado_14d: number;
  adesao_pct: number;
}

export interface RefeicaoSnapshotIa {
  refeicao: string;
  horario?: string | null;
  kcal: number;
  proteina_g: number;
  itens: string[];
  origem: "interativa" | "prescrita";
}

export interface ReferenciaCientificaIa {
  citacao: string;
  resumo: string;
  url?: string | null;
  fonte?: "base" | "pubmed";
}

export interface ExtrasSnapshotIa {
  datasTreinosConcluidos?: string[];
  diasSemanaPlanejados?: number[];
  gradeSemanal?: GradeDiaInputIa[];
  catalogoExercicios?: Record<string, string[]>;
  seriesUltimos30d?: SerieResumoIa[];
  equipamentosAcademia?: string[];
  evolucaoCorporal?: EvolucaoCorporalIa | null;
  rotinasAdesaoPct?: number | null;
  rotinasDetalhes?: RotinaDetalheIa[];
  refeicoesPrescritasHoje?: RefeicaoSnapshotIa[];
}

export interface SnapshotAnonimizado {
  objetivo: string;
  peso_atual_kg: number | null;
  peso_anterior_kg: number | null;
  peso_meta_kg: number | null;
  meta_kcal: number | null;
  meta_proteina_g: number | null;
  media_kcal_14d: number | null;
  media_proteina_14d: number | null;
  media_gordura_14d: number | null;
  dias_verdes_dieta: number;
  dias_registrados_dieta: number;
  top_alimentos_caloricos: Array<{ alimento: string; kcal: number; gordura_g: number; refeicao?: string }>;
  refeicoes_hoje?: RefeicaoSnapshotIa[];
  treinos_feitos_mes: number;
  treinos_meta_mes: number;
  faltas_por_dia_semana: Record<string, number>;
  grade_semanal?: GradeDiaSnapshotIa[];
  treinos_pulados_30d?: TreinoPuladoIa[];
  catalogo_exercicios?: Record<string, string[]>;
  equipamentos_academia?: string[];
  volume_semanal_musculos?: VolumeMuscularIa[];
  evolucao_corporal?: EvolucaoCorporalIa | null;
  evolucao_cargas: EvolucaoCargaItem[];
  media_sono_min: number | null;
  noites_sono_registradas: number;
  origem_sono: string | null;
  media_passos: number | null;
  rotinas_adesao_pct: number | null;
  rotinas_detalhes?: RotinaDetalheIa[];
  mapa_30_dias: DiaMapa30[];
  mes_anterior: { nota: number | null; variacao_peso_kg: number | null; media_sono_min: number | null } | null;
}

export interface ResumoAvaliacaoMensal {
  nota: number;
  status_ritmo: string;
  diagnostico_titulo: string;
  pontos_diagnostico: PontoDiagnostico[];
  acertos_do_mes: string[];
  plano_melhoria: ItemPlanoMelhoria[];
  projecao_texto: string;
  provedor: string;
  snapshot: SnapshotAnonimizado;
  gerado_em: string;
}

export interface AvaliacaoMensalSalva {
  id: string;
  ciclo_ref: string;
  nota: number;
  resumo: ResumoAvaliacaoMensal;
  criado_em: string;
}

export interface EstadoPhysiqIa {
  hoje: string;
  ciclo: CicloIa;
  ciclo_completo: boolean;
  peso_preenchido: boolean;
  precisa_peso_mensal: boolean;
  mostrar_popup_peso: boolean;
  elegivel_avaliacao: boolean;
  avaliacao_aguardando: boolean;
  uso_hoje: number;
  limite_diario: number;
  avaliacoes: AvaliacaoMensalSalva[];
}

export interface TrocaSugerida {
  antes: string;
  depois: string;
  kcal_antes: number;
  kcal_depois: number;
  economia_kcal: number;
  dia_antes?: number;
  dia_depois?: number;
  resumo_impacto?: string;
}

export interface MensagemChatIa {
  id: string;
  papel: "aluno" | "ia";
  titulo?: string;
  texto: string;
  troca_sugerida?: TrocaSugerida | null;
  troca_aplicada?: boolean;
  referencias?: ReferenciaCientificaIa[];
  provedor?: string;
  criado_em: string;
}
