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
}

export interface ExtrasSnapshotIa {
  datasTreinosConcluidos?: string[];
  diasSemanaPlanejados?: number[];
  seriesUltimos30d?: SerieResumoIa[];
  rotinasAdesaoPct?: number | null;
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
  treinos_feitos_mes: number;
  treinos_meta_mes: number;
  faltas_por_dia_semana: Record<string, number>;
  evolucao_cargas: EvolucaoCargaItem[];
  media_sono_min: number | null;
  noites_sono_registradas: number;
  origem_sono: string | null;
  media_passos: number | null;
  rotinas_adesao_pct: number | null;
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
  provedor?: string;
  criado_em: string;
}
