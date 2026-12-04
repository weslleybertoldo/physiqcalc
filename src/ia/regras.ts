import { matriculaDoApp, temAlimentacaoDoApp, type Situacao } from "@/nucleo/situacao";
import { lerEstadoDieta, salvarEstadoDieta } from "@/dieta-interativa/persistencia";
import { calcularMetaCientifica } from "@/dieta-interativa/metaCientifica";
import { ALIMENTOS_BASE, buscarAlimentosBase } from "@/dieta-interativa/alimentosBase";
import type { ItemRefeicaoLivre } from "@/dieta-interativa/tipos";
import type { Avaliacao, ChaveMedida } from "@/evolucao/tipos";
import type {
  AvaliacaoMensalSalva,
  CicloIa,
  DiaMapa30,
  EvolucaoCargaItem,
  EvolucaoCorporalIa,
  ExtrasSnapshotIa,
  GradeDiaSnapshotIa,
  RefeicaoSnapshotIa,
  RotinaDetalheIa,
  SerieResumoIa,
  SnapshotAnonimizado,
  TreinoPuladoIa,
  TrocaSugerida,
  VolumeMuscularIa,
} from "./tipos";

/**
 * Decisão comercial do Weslley (02/12/2026):
 * Physiq IA + Avaliação Mensal inclusas no plano Treino + Alimentação (R$ 35) com limite diário (20 msgs/dia + 1 avaliação/mês),
 * além de alunos com ambos os módulos (treino + nutricao) e master.
 */
export function podeUsarPhysiqIa(situacao: Situacao | null | undefined): boolean {
  if (!situacao) return false;
  if (situacao.master) return true;
  const doApp = matriculaDoApp(situacao);
  if (temAlimentacaoDoApp(doApp)) return true;
  const mods = situacao.modulos_aluno ?? [];
  return mods.includes("treino") && mods.includes("nutricao");
}

function dataHojeSP(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function deslocarData(ymd: string, delta: number): string {
  const [a, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

interface SonoLocalLite {
  data_noite: string;
  minutos_dormidos: number;
  origem?: string;
  dispositivo?: string | null;
  passos_dia?: number | null;
}

function lerSonoCacheSeguro(uid: string): SonoLocalLite[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`physiq_sono_v1_${uid}`);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

const NOMES_DIA_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;

function diaDaSemanaYmd(ymd: string): number {
  const [a, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

/** Calcula adesão percentual às rotinas diárias ativas em um período. */
export function calcularAdesaoRotinas(rotinasAtivas: number, feitasNoPeriodo: number, diasNoPeriodo: number): number | null {
  if (rotinasAtivas <= 0 || diasNoPeriodo <= 0) return null;
  const esperado = rotinasAtivas * diasNoPeriodo;
  if (esperado <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((feitasNoPeriodo / esperado) * 100)));
}

/** Calcula os detalhes de adesão de cada rotina ativa nos últimos N dias (respeitando dias_semana 1=seg..7=dom). */
export function calcularDetalhesRotinas(
  rotinas: Array<{ id: string; nome: string; tipo: string; horario: string | null; dias_semana: number[]; arquivada_em: string | null }>,
  feitas: Array<{ rotina_id: string; dia: string }>,
  hoje: string,
  diasNoPeriodo = 14,
): RotinaDetalheIa[] {
  const ativas = rotinas.filter((r) => !r.arquivada_em);
  if (ativas.length === 0 || diasNoPeriodo <= 0) return [];

  // Conta quantas ocorrências de cada dia da semana (1=seg..7=dom) existem no período
  const ocorrenciasDia = new Map<number, number>();
  for (let i = 0; i < diasNoPeriodo; i++) {
    const ymd = deslocarData(hoje, -i);
    const dowJs = diaDaSemanaYmd(ymd); // 0=dom..6=sab
    const dowIso = dowJs === 0 ? 7 : dowJs; // 1=seg..7=dom
    ocorrenciasDia.set(dowIso, (ocorrenciasDia.get(dowIso) ?? 0) + 1);
  }

  const feitasPorRotina = new Map<string, Set<string>>();
  for (const f of feitas) {
    if (!f?.rotina_id || !f?.dia) continue;
    let s = feitasPorRotina.get(f.rotina_id);
    if (!s) {
      s = new Set<string>();
      feitasPorRotina.set(f.rotina_id, s);
    }
    s.add(String(f.dia).slice(0, 10));
  }

  return ativas.slice(0, 15).map((r) => {
    const dias = Array.isArray(r.dias_semana) && r.dias_semana.length > 0 ? r.dias_semana : [1, 2, 3, 4, 5, 6, 7];
    const esperado = Math.max(
      1,
      dias.reduce((acc, d) => acc + (ocorrenciasDia.get(d) ?? 0), 0),
    );
    const feitasCount = feitasPorRotina.get(r.id)?.size ?? 0;
    return {
      rotina: r.nome.trim().slice(0, 80),
      tipo: r.tipo || "habito",
      horario: r.horario ?? null,
      feitas_14d: feitasCount,
      esperado_14d: esperado,
      adesao_pct: Math.max(0, Math.min(100, Math.round((feitasCount / esperado) * 100))),
    };
  });
}

/** Agrega a evolução real de carga (kg) nos exercícios com >= 2 datas nos últimos 30 dias. */
export function calcularEvolucaoCargas(series: SerieResumoIa[]): EvolucaoCargaItem[] {
  const porExercicio = new Map<string, Map<string, number>>();
  for (const s of series) {
    const ex = (s.exercicio || "").trim();
    const dt = (s.data_treino || "").slice(0, 10);
    const peso = Number(s.peso);
    if (!ex || !/^\d{4}-\d{2}-\d{2}$/.test(dt) || !Number.isFinite(peso) || peso <= 0) continue;
    let dias = porExercicio.get(ex);
    if (!dias) {
      dias = new Map<string, number>();
      porExercicio.set(ex, dias);
    }
    const prev = dias.get(dt) ?? 0;
    if (peso > prev) dias.set(dt, peso);
  }

  const resultado: Array<EvolucaoCargaItem & { diasCount: number }> = [];
  for (const [exercicio, mapaDias] of porExercicio.entries()) {
    const datas = [...mapaDias.keys()].sort();
    if (datas.length < 2) continue;
    const meio = Math.floor(datas.length / 2);
    const primeiraMetade = datas.slice(0, meio);
    const segundaMetade = datas.slice(meio);
    const cargaAnterior = Math.max(...primeiraMetade.map((d) => mapaDias.get(d) ?? 0));
    const cargaAtual = Math.max(...segundaMetade.map((d) => mapaDias.get(d) ?? 0));
    const diff = cargaAtual - cargaAnterior;
    const status: EvolucaoCargaItem["status"] = diff >= 0.5 ? "subiu" : diff <= -0.5 ? "caiu" : "estagnado";
    resultado.push({
      exercicio,
      carga_anterior_kg: Math.round(cargaAnterior * 10) / 10,
      carga_atual_kg: Math.round(cargaAtual * 10) / 10,
      status,
      diasCount: datas.length,
    });
  }

  return resultado
    .sort((a, b) => b.diasCount - a.diasCount || Math.abs(b.carga_atual_kg - b.carga_anterior_kg) - Math.abs(a.carga_atual_kg - a.carga_anterior_kg))
    .slice(0, 6)
    .map(({ diasCount: _d, ...item }) => item);
}

/** Agrega séries válidas concluídas por grupo muscular (últimos 7 dias e média semanal nos últimos 28 dias). */
export function calcularVolumeSemanalMusculos(series: SerieResumoIa[], hoje: string): VolumeMuscularIa[] {
  const desde7d = deslocarData(hoje, -6);
  const desde28d = deslocarData(hoje, -27);
  const contagem = new Map<string, { s7: number; s28: number }>();

  for (const s of series) {
    const gm = (s.grupo_muscular || "").trim();
    const dt = (s.data_treino || "").slice(0, 10);
    if (!gm || !/^\d{4}-\d{2}-\d{2}$/.test(dt) || dt < desde28d || dt > hoje) continue;
    let b = contagem.get(gm);
    if (!b) {
      b = { s7: 0, s28: 0 };
      contagem.set(gm, b);
    }
    b.s28++;
    if (dt >= desde7d) b.s7++;
  }

  return [...contagem.entries()]
    .map(([musculo, { s7, s28 }]) => {
      const media = Math.round((s28 / 4) * 10) / 10;
      const ref = s7 > 0 ? s7 : media;
      const status: VolumeMuscularIa["status"] = ref < 8 ? "baixo" : ref > 20 ? "alto" : "ideal";
      return { musculo, series_7d: s7, media_semanal_30d: media, status };
    })
    .sort((a, b) => b.media_semanal_30d - a.media_semanal_30d)
    .slice(0, 14);
}

const ROTULO_MEDIDA_IA: Partial<Record<ChaveMedida, string>> = {
  medida_pescoco: "Pescoço",
  medida_ombro: "Ombro",
  medida_peitoral: "Peitoral",
  medida_cintura: "Cintura",
  medida_abdomen: "Abdômen",
  medida_quadril: "Quadril",
  medida_braco_d: "Braço D",
  medida_braco_e: "Braço E",
  medida_coxa_d: "Coxa D",
  medida_coxa_e: "Coxa E",
  medida_panturrilha_d: "Panturrilha D",
  medida_panturrilha_e: "Panturrilha E",
};

const arred1 = (n: number) => Math.round(n * 10) / 10;

/** Resume o histórico de composição corporal e medidas da aba Evolução (100% anonimizado). */
export function resumirEvolucaoCorporal(
  avaliacoes: Avaliacao[],
  composicaoAtual: Avaliacao | null = null,
): EvolucaoCorporalIa | null {
  const lista = avaliacoes.length > 0 ? avaliacoes : composicaoAtual ? [composicaoAtual] : [];
  if (lista.length === 0) return null;

  const ultima = lista[lista.length - 1];
  const anterior = lista.length >= 2 ? lista[lista.length - 2] : null;

  const medidasAtuais: Record<string, number> = {};
  for (const [k, rotulo] of Object.entries(ROTULO_MEDIDA_IA)) {
    const val = ultima.medidas?.[k as ChaveMedida];
    if (typeof val === "number" && Number.isFinite(val) && val > 0 && rotulo) {
      medidasAtuais[rotulo] = arred1(val);
    }
  }

  let variacao: EvolucaoCorporalIa["variacao"] = null;
  if (anterior) {
    const d1 = Date.parse(`${anterior.data}T00:00:00Z`);
    const d2 = Date.parse(`${ultima.data}T00:00:00Z`);
    const periodoDias = Number.isFinite(d1) && Number.isFinite(d2) ? Math.max(1, Math.round((d2 - d1) / 86400000)) : 30;
    const diff = (a: number | null | undefined, b: number | null | undefined) =>
      typeof a === "number" && typeof b === "number" ? arred1(b - a) : null;
    variacao = {
      periodo_dias: periodoDias,
      peso_kg: diff(anterior.peso, ultima.peso),
      gordura_pct: diff(anterior.gordura, ultima.gordura),
      massa_magra_kg: diff(anterior.massaMagra ?? anterior.massaMuscular, ultima.massaMagra ?? ultima.massaMuscular),
      cintura_cm: diff(anterior.medidas?.medida_cintura, ultima.medidas?.medida_cintura),
      abdomen_cm: diff(anterior.medidas?.medida_abdomen, ultima.medidas?.medida_abdomen),
      braco_d_cm: diff(anterior.medidas?.medida_braco_d, ultima.medidas?.medida_braco_d),
      coxa_d_cm: diff(anterior.medidas?.medida_coxa_d, ultima.medidas?.medida_coxa_d),
    };
  }

  const historicoPeso = lista
    .filter((a) => typeof a.peso === "number" && a.peso > 0)
    .slice(-6)
    .map((a) => ({
      data: a.data,
      peso_kg: arred1(a.peso as number),
      ...(typeof a.gordura === "number" ? { gordura_pct: arred1(a.gordura) } : {}),
    }));

  return {
    ultima_data: ultima.data,
    peso_kg: typeof ultima.peso === "number" ? arred1(ultima.peso) : null,
    gordura_pct: typeof ultima.gordura === "number" ? arred1(ultima.gordura) : null,
    massa_magra_kg: typeof (ultima.massaMagra ?? ultima.massaMuscular) === "number" ? arred1((ultima.massaMagra ?? ultima.massaMuscular) as number) : null,
    massa_gorda_kg: typeof ultima.massaGorda === "number" ? arred1(ultima.massaGorda) : null,
    imc: typeof ultima.imc === "number" ? arred1(ultima.imc) : null,
    ...(Object.keys(medidasAtuais).length > 0 ? { medidas_atuais: medidasAtuais } : {}),
    ...(variacao ? { variacao } : {}),
    ...(historicoPeso.length > 0 ? { historico_peso: historicoPeso } : {}),
  };
}

/**
 * Monta snapshot 100% ANONIMIZADO dos últimos 14–30 dias a partir dos dados reais do aluno.
 * NUNCA inclui nome, e-mail, CPF, telefone ou identificador pessoal.
 */
export function montarSnapshotAnonimizado(
  uid: string,
  ciclo: CicloIa | null,
  avaliacaoAnterior: AvaliacaoMensalSalva | null = null,
  extras?: ExtrasSnapshotIa,
): SnapshotAnonimizado {
  const hoje = dataHojeSP();
  const dieta = lerEstadoDieta(uid);
  const perfil = dieta.perfil;
  const meta = perfil ? calcularMetaCientifica(perfil) : null;

  const objetivoRotulo: Record<string, string> = {
    emagrecer: "Perder peso",
    ganhar_massa: "Ganhar massa",
    recomposicao: "Recomposição corporal",
    manter: "Manter peso",
  };

  const totaisItem = (it: ItemRefeicaoLivre) => {
    const f = it.gramas / 100;
    return {
      kcal: it.kcal_100g * f,
      proteina_g: it.proteina_100g * f,
      gordura_g: it.gordura_100g * f,
    };
  };

  // Dieta: analisa os últimos 30 dias registrados
  const diasKeys = Object.keys(dieta.dias ?? {}).sort().slice(-30);
  let somaKcal = 0;
  let somaProt = 0;
  let somaGord = 0;
  let diasVerdes = 0;
  const alimentosMap = new Map<string, { alimento: string; kcal: number; gordura_g: number; refeicao?: string }>();
  const statusDiaDieta = new Map<string, "verde" | "amarelo" | "vermelho">();

  for (const d of diasKeys) {
    const refs = dieta.dias[d];
    if (!refs || refs.length === 0) continue;
    let diaKcal = 0;
    let diaProt = 0;
    let diaGord = 0;
    for (const r of refs) {
      for (const it of r.itens) {
        const ti = totaisItem(it);
        diaKcal += ti.kcal;
        diaProt += ti.proteina_g;
        diaGord += ti.gordura_g;
        const atual = alimentosMap.get(it.nome);
        if (!atual || ti.kcal > atual.kcal) {
          alimentosMap.set(it.nome, {
            alimento: it.nome,
            kcal: Math.round(ti.kcal),
            gordura_g: Math.round(ti.gordura_g * 10) / 10,
            refeicao: r.nome,
          });
        }
      }
    }
    if (diaKcal <= 0) continue;
    somaKcal += diaKcal;
    somaProt += diaProt;
    somaGord += diaGord;
    if (meta && meta.kcal_meta > 0) {
      const difPct = Math.abs((diaKcal - meta.kcal_meta) / meta.kcal_meta) * 100;
      const st = difPct <= 5 ? "verde" : difPct <= 15 ? "amarelo" : "vermelho";
      statusDiaDieta.set(d, st);
      if (st === "verde") diasVerdes++;
    } else {
      statusDiaDieta.set(d, "verde");
      diasVerdes++;
    }
  }

  const nDiasDieta = statusDiaDieta.size;
  const topAlimentos = [...alimentosMap.values()]
    .sort((a, b) => b.kcal - a.kcal)
    .slice(0, 6);

  // Sono: últimos 30 dias do cache local (Fase 3)
  const sonos = lerSonoCacheSeguro(uid).filter((s) => s.data_noite >= deslocarData(hoje, -29));
  const sonoMapa = new Map(sonos.map((s) => [s.data_noite, s]));
  const mediaSonoMin = sonos.length > 0
    ? Math.round(sonos.reduce((a, s) => a + s.minutos_dormidos, 0) / sonos.length)
    : null;
  const comPassos = sonos.filter((s) => typeof s.passos_dia === "number" && s.passos_dia > 0);
  const mediaPassos = comPassos.length > 0
    ? Math.round(comPassos.reduce((a, s) => a + (s.passos_dia ?? 0), 0) / comPassos.length)
    : null;
  const origemSono = sonos.some((s) => s.origem === "health_connect")
    ? (sonos.find((s) => s.origem === "health_connect")?.dispositivo || "Health Connect")
    : sonos.length > 0
      ? "Manual"
      : null;

  // Treinos reais dos últimos 30 dias (PowerSync: tb_treino_concluido + treino_historico + séries concluídas)
  const limite30d = deslocarData(hoje, -29);
  const datasTreinosSet = new Set(
    (extras?.datasTreinosConcluidos ?? [])
      .map((d) => String(d).slice(0, 10))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= limite30d && d <= hoje),
  );
  const diasPlanejados = new Set(
    (extras?.diasSemanaPlanejados ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
  );
  const faltasPorDia: Record<string, number> = {};
  const feitosPorDow = new Map<number, number>();
  const faltasPorDow = new Map<number, number>();
  if (diasPlanejados.size > 0) {
    // Conta feitos e faltas nos últimos 28 dias fechados (até ontem) para os dias planejados da semana
    for (let i = 28; i >= 1; i--) {
      const d = deslocarData(hoje, -i);
      const dow = diaDaSemanaYmd(d);
      if (!diasPlanejados.has(dow)) continue;
      if (datasTreinosSet.has(d)) {
        feitosPorDow.set(dow, (feitosPorDow.get(dow) ?? 0) + 1);
      } else {
        faltasPorDow.set(dow, (faltasPorDow.get(dow) ?? 0) + 1);
        const rot = NOMES_DIA_SEMANA[dow];
        faltasPorDia[rot] = (faltasPorDia[rot] ?? 0) + 1;
      }
    }
  }

  // Grade semanal completa (dia -> treinos montados + exercícios + feitos/faltas no mês)
  const ordemDow = [1, 2, 3, 4, 5, 6, 0]; // Segunda..Domingo
  const gradePorDow = new Map((extras?.gradeSemanal ?? []).map((g) => [g.diaIdx, g]));
  const gradeSemanal: GradeDiaSnapshotIa[] = [];
  const treinosPulados: TreinoPuladoIa[] = [];
  for (const dow of ordemDow) {
    const g = gradePorDow.get(dow);
    if (!g || (g.treinos.length === 0 && g.exercicios.length === 0)) continue;
    const feitos = feitosPorDow.get(dow) ?? 0;
    const faltas = faltasPorDow.get(dow) ?? 0;
    const diaRot = NOMES_DIA_SEMANA[dow];
    gradeSemanal.push({
      dia: diaRot,
      treinos: g.treinos.slice(0, 4),
      exercicios: g.exercicios.slice(0, 14),
      feitos_30d: feitos,
      faltas_30d: faltas,
    });
    if (faltas > 0) {
      treinosPulados.push({
        treino: g.treinos.join(" + ") || `Treino de ${diaRot}`,
        dia: diaRot,
        faltas,
        feitos,
      });
    }
  }
  treinosPulados.sort((a, b) => b.faltas - a.faltas || a.feitos - b.feitos);

  // Refeições de hoje (Dieta Interativa hoje/cardápio padrão + dieta prescrita pelo nutricionista, se houver)
  const refeicoesHoje: RefeicaoSnapshotIa[] = [];
  const refsInterativas = dieta.dias[hoje] ?? dieta.cardapio_padrao ?? [];
  for (const r of refsInterativas.slice(0, 8)) {
    if (!r.itens || r.itens.length === 0) continue;
    let rKcal = 0;
    let rProt = 0;
    const itensTxt: string[] = [];
    for (const it of r.itens.slice(0, 8)) {
      const ti = totaisItem(it);
      rKcal += ti.kcal;
      rProt += ti.proteina_g;
      itensTxt.push(`${it.nome} (${Math.round(it.gramas)}g)`);
    }
    refeicoesHoje.push({
      refeicao: r.nome,
      horario: r.horario ?? null,
      kcal: Math.round(rKcal),
      proteina_g: Math.round(rProt),
      itens: itensTxt,
      origem: "interativa",
    });
  }
  for (const rp of (extras?.refeicoesPrescritasHoje ?? []).slice(0, 8)) {
    refeicoesHoje.push(rp);
  }

  const evolucaoCargas = calcularEvolucaoCargas(extras?.seriesUltimos30d ?? []);
  const volumeMuscular = calcularVolumeSemanalMusculos(extras?.seriesUltimos30d ?? [], hoje);

  // Mapa visual dos 30 dias
  const mapa30: DiaMapa30[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = deslocarData(hoje, -i);
    const s = sonoMapa.get(d);
    mapa30.push({
      dia: d,
      dieta: statusDiaDieta.get(d) ?? "vazio",
      treino: datasTreinosSet.has(d),
      sono_ok: s ? s.minutos_dormidos >= 420 : false,
    });
  }

  const diasSemanaMeta = (diasPlanejados.size > 0 ? diasPlanejados.size : (perfil?.dias_treino_semana ?? 4)) * 4;

  return {
    objetivo: perfil ? (objetivoRotulo[perfil.objetivo] ?? perfil.objetivo) : "Melhorar composição corporal",
    peso_atual_kg: ciclo?.ultimo_peso_kg ?? perfil?.peso_atual_kg ?? null,
    peso_anterior_kg: ciclo?.peso_anterior_kg ?? perfil?.peso_atual_kg ?? null,
    peso_meta_kg: perfil?.peso_alvo_kg ?? null,
    meta_kcal: meta?.kcal_meta ?? null,
    meta_proteina_g: meta?.proteina_g ?? null,
    media_kcal_14d: nDiasDieta > 0 ? Math.round(somaKcal / nDiasDieta) : null,
    media_proteina_14d: nDiasDieta > 0 ? Math.round(somaProt / nDiasDieta) : null,
    media_gordura_14d: nDiasDieta > 0 ? Math.round(somaGord / nDiasDieta) : null,
    dias_verdes_dieta: diasVerdes,
    dias_registrados_dieta: nDiasDieta,
    top_alimentos_caloricos: topAlimentos,
    ...(refeicoesHoje.length > 0 ? { refeicoes_hoje: refeicoesHoje } : {}),
    treinos_feitos_mes: datasTreinosSet.size,
    treinos_meta_mes: diasSemanaMeta,
    faltas_por_dia_semana: faltasPorDia,
    ...(gradeSemanal.length > 0 ? { grade_semanal: gradeSemanal } : {}),
    ...(treinosPulados.length > 0 ? { treinos_pulados_30d: treinosPulados } : {}),
    ...(extras?.catalogoExercicios && Object.keys(extras.catalogoExercicios).length > 0
      ? { catalogo_exercicios: extras.catalogoExercicios }
      : {}),
    ...(extras?.equipamentosAcademia && extras.equipamentosAcademia.length > 0
      ? { equipamentos_academia: extras.equipamentosAcademia.slice(0, 30) }
      : {}),
    ...(volumeMuscular.length > 0 ? { volume_semanal_musculos: volumeMuscular } : {}),
    ...(extras?.evolucaoCorporal ? { evolucao_corporal: extras.evolucaoCorporal } : {}),
    evolucao_cargas: evolucaoCargas,
    media_sono_min: mediaSonoMin,
    noites_sono_registradas: sonos.length,
    origem_sono: origemSono,
    media_passos: mediaPassos,
    rotinas_adesao_pct: extras?.rotinasAdesaoPct ?? null,
    ...(extras?.rotinasDetalhes && extras.rotinasDetalhes.length > 0 ? { rotinas_detalhes: extras.rotinasDetalhes } : {}),
    mapa_30_dias: mapa30,
    mes_anterior: avaliacaoAnterior
      ? {
          nota: avaliacaoAnterior.nota,
          variacao_peso_kg:
            avaliacaoAnterior.resumo.snapshot.peso_atual_kg !== null &&
            avaliacaoAnterior.resumo.snapshot.peso_anterior_kg !== null
              ? Math.round(
                  (avaliacaoAnterior.resumo.snapshot.peso_atual_kg - avaliacaoAnterior.resumo.snapshot.peso_anterior_kg) * 10,
                ) / 10
              : null,
          media_sono_min: avaliacaoAnterior.resumo.snapshot.media_sono_min,
        }
      : null,
  };
}

/**
 * Aplica a troca sugerida pela Physiq IA na Dieta Interativa de hoje (somente após confirmação do aluno).
 * Tenta casar o alimento "antes" em uma refeição de hoje e substituir pelo "depois" no catálogo TACO.
 */
export function aplicarTrocaNaDietaDeHoje(uid: string, troca: TrocaSugerida): { ok: boolean; mensagem: string } {
  const estado = lerEstadoDieta(uid);
  const hoje = dataHojeSP();
  const refsHoje = estado.dias[hoje] ?? estado.cardapio_padrao;
  if (!refsHoje || refsHoje.length === 0) {
    return { ok: false, mensagem: "Monte ou escolha sua dieta na aba Dieta antes de aplicar a troca." };
  }

  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const palavrasAntes = norm(troca.antes).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const palavrasDepois = norm(troca.depois).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);

  // Encontra alimento substituto no catálogo TACO
  let substituto = ALIMENTOS_BASE[0];
  for (const w of palavrasDepois) {
    const achados = buscarAlimentosBase(w, "todos");
    if (achados.length > 0) {
      substituto = achados[0];
      break;
    }
  }

  const novasRefs = refsHoje.map((r) => ({ ...r, itens: [...r.itens] }));
  let trocou = false;
  for (const ref of novasRefs) {
    const idx = ref.itens.findIndex((it) => {
      const n = norm(it.nome);
      return palavrasAntes.some((w) => n.includes(w));
    });
    if (idx !== -1) {
      const gramasAlvo = troca.kcal_depois > 0 && substituto.kcal_100g > 0
        ? Math.max(30, Math.min(350, Math.round((troca.kcal_depois / substituto.kcal_100g) * 100)))
        : substituto.porcao_g;
      ref.itens[idx] = {
        id: `ia-${Date.now()}`,
        alimento_id: substituto.id,
        nome: substituto.nome,
        gramas: gramasAlvo,
        kcal_100g: substituto.kcal_100g,
        proteina_100g: substituto.proteina_100g,
        carboidrato_100g: substituto.carboidrato_100g,
        gordura_100g: substituto.gordura_100g,
        fibra_100g: substituto.fibra_100g,
      };
      trocou = true;
      break;
    }
  }

  if (!trocou) {
    // Se não achou item exato, adiciona na última refeição/lanche como sugestão aplicada
    const alvo = novasRefs.find((r) => /lanche/i.test(r.nome)) ?? novasRefs[novasRefs.length - 1];
    alvo.itens.push({
      id: `ia-${Date.now()}`,
      alimento_id: substituto.id,
      nome: substituto.nome,
      gramas: substituto.porcao_g,
      kcal_100g: substituto.kcal_100g,
      proteina_100g: substituto.proteina_100g,
      carboidrato_100g: substituto.carboidrato_100g,
      gordura_100g: substituto.gordura_100g,
      fibra_100g: substituto.fibra_100g,
    });
  }

  const proximo = {
    ...estado,
    dias: { ...estado.dias, [hoje]: novasRefs },
    atualizado_em: new Date().toISOString(),
  };
  salvarEstadoDieta(uid, proximo);
  return {
    ok: true,
    mensagem: trocou
      ? `Troca aplicada na sua dieta de hoje (${substituto.nome}).`
      : `${substituto.nome} adicionado ao seu dia na aba Dieta.`,
  };
}

export function formatarMinutosSono(min: number | null | undefined): string {
  if (!min || min <= 0) return "—";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}
