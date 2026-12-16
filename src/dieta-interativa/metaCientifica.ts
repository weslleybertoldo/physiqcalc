// Physiq — Fase 1: motor de meta nutricional científica (Mifflin-St Jeor + fator de treino + pisos seguros).
import type { MetaCientifica, ObjetivoNutri, PerfilNutri, ProjecaoPeso, RitmoMeta } from "./tipos";

export const OBJETIVOS_NUTRI: ReadonlyArray<{ id: ObjetivoNutri; rotulo: string; curto: string; dica: string }> = [
  { id: "emagrecer", rotulo: "Perder peso", curto: "Perder peso", dica: "Déficit controlado preservando massa magra" },
  { id: "ganhar_massa", rotulo: "Ganhar massa", curto: "Ganhar massa", dica: "Superávit limpo para hipertrofia" },
  { id: "recomposicao", rotulo: "Recomposição", curto: "Recomposição", dica: "Perder gordura e ganhar músculo aos poucos" },
  { id: "manter", rotulo: "Manter a forma", curto: "Manter", dica: "Equilíbrio energético e saúde no dia a dia" },
];

export const RITMOS_META: ReadonlyArray<{ id: RitmoMeta; rotulo: string; dica: string }> = [
  { id: "leve", rotulo: "Leve", dica: "Mais fácil de manter" },
  { id: "moderado", rotulo: "Moderado", dica: "Equilíbrio ideal" },
  { id: "intenso", rotulo: "Intenso", dica: "Mais rápido (exige foco)" },
];

export function rotuloObjetivoNutri(id: ObjetivoNutri): string {
  return OBJETIVOS_NUTRI.find((o) => o.id === id)?.rotulo ?? "Manter a forma";
}

/** Fator de atividade ligado aos dias de treino/semana marcados pelo aluno. */
export function fatorAtividadePorDias(diasTreino: number): number {
  const d = Math.max(0, Math.min(7, Math.round(diasTreino)));
  if (d <= 1) return 1.25;
  if (d <= 2) return 1.35;
  if (d <= 3) return 1.42;
  if (d <= 4) return 1.52;
  if (d <= 5) return 1.6;
  return 1.68;
}

/** Taxa Metabólica Basal pela equação de Mifflin-St Jeor (padrão-ouro clínico). */
export function calcularTMB(p: Pick<PerfilNutri, "sexo" | "peso_atual_kg" | "altura_cm" | "idade">): number {
  const peso = Math.max(30, Math.min(280, p.peso_atual_kg));
  const altura = Math.max(120, Math.min(230, p.altura_cm));
  const idade = Math.max(16, Math.min(95, p.idade));
  const base = 10 * peso + 6.25 * altura - 5 * idade;
  return Math.round(p.sexo === "masculino" ? base + 5 : base - 161);
}

/**
 * Calcula calorias, macros e prazo estimado com base científica e pisos seguros:
 * - Nunca desce abaixo de 1.200 kcal (mulher) / 1.500 kcal (homem) nem mais de 25% de déficit.
 * - Proteína entre 1,8 e 2,2 g/kg (no emagrecimento usa peso de referência para não exagerar em sobrepeso).
 * - Gordura mínima saudável (0,65–0,85 g/kg) para suporte hormonal; restante vai para carboidrato (energia do treino).
 */
export function calcularMetaCientifica(p: PerfilNutri): MetaCientifica {
  const tmb = calcularTMB(p);
  const get = Math.round(tmb * fatorAtividadePorDias(p.dias_treino_semana));

  let delta = 0;
  if (p.objetivo === "emagrecer") {
    const desejado = p.ritmo === "leve" ? -300 : p.ritmo === "intenso" ? -600 : -450;
    const maxDeficit = -Math.round(get * 0.25);
    delta = Math.max(desejado, maxDeficit);
  } else if (p.objetivo === "ganhar_massa") {
    delta = p.ritmo === "leve" ? 200 : p.ritmo === "intenso" ? 450 : 320;
  } else if (p.objetivo === "recomposicao") {
    delta = -150;
  }

  const pisoKcal = p.sexo === "masculino" ? 1500 : 1200;
  let kcalMeta = Math.round((get + delta) / 10) * 10;
  let avisoPiso: string | null = null;
  if (kcalMeta < pisoKcal) {
    kcalMeta = pisoKcal;
    delta = kcalMeta - get;
    avisoPiso = `Ajustado ao piso seguro de ${pisoKcal} kcal/dia para proteger sua saúde e massa muscular.`;
  }

  // Peso de referência para proteína: em perda de peso, limita a média entre atual e alvo para evitar exagero.
  const pesoRef =
    p.objetivo === "emagrecer" && p.peso_alvo_kg > 35 && p.peso_alvo_kg < p.peso_atual_kg
      ? Math.max(p.peso_alvo_kg, (p.peso_atual_kg + p.peso_alvo_kg) / 2)
      : p.peso_atual_kg;

  const protPorKg =
    p.objetivo === "emagrecer" ? 2.0 : p.objetivo === "recomposicao" ? 2.1 : p.objetivo === "ganhar_massa" ? 1.9 : 1.8;
  const proteinaG = Math.round(Math.max(80, Math.min(260, pesoRef * protPorKg)));

  const gordPorKg = p.objetivo === "emagrecer" ? 0.72 : p.objetivo === "ganhar_massa" ? 0.9 : 0.8;
  const gorduraG = Math.round(Math.max(40, Math.min(120, pesoRef * gordPorKg)));

  const kcalRestantes = kcalMeta - proteinaG * 4 - gorduraG * 9;
  const carboidratoG = Math.max(60, Math.round(kcalRestantes / 4));
  // Recalcula kcalMeta se o piso de carboidrato ajustou
  const kcalFinal = Math.round((proteinaG * 4 + carboidratoG * 4 + gorduraG * 9) / 10) * 10;

  const fibraG = Math.max(20, Math.round((kcalFinal / 1000) * 14));
  const aguaMl = Math.round((p.peso_atual_kg * 35) / 100) * 100;

  const deltaReal = kcalFinal - get;
  const ritmoKgSemana = Number(((deltaReal * 7) / 7700).toFixed(2));
  let semanasEstimadas: number | null = null;
  if (
    (p.objetivo === "emagrecer" && p.peso_alvo_kg < p.peso_atual_kg && deltaReal < -50) ||
    (p.objetivo === "ganhar_massa" && p.peso_alvo_kg > p.peso_atual_kg && deltaReal > 50)
  ) {
    const diffKg = Math.abs(p.peso_atual_kg - p.peso_alvo_kg);
    semanasEstimadas = Math.max(1, Math.round((diffKg * 7700) / (Math.abs(deltaReal) * 7)));
  }

  return {
    tmb_kcal: tmb,
    get_kcal: get,
    kcal_meta: kcalFinal,
    delta_kcal: deltaReal,
    proteina_g: proteinaG,
    carboidrato_g: carboidratoG,
    gordura_g: gorduraG,
    fibra_g: fibraG,
    agua_ml: aguaMl,
    semanas_estimadas: semanasEstimadas,
    ritmo_kg_semana: ritmoKgSemana,
    aviso_piso: avisoPiso,
  };
}

const MESES_PT = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

function formatarDecimalPt(valor: number): string {
  return valor.toFixed(1).replace(".", ",");
}

/** Valida se o peso meta faz sentido para o objetivo escolhido. */
export function validarPesoMeta(p: Pick<PerfilNutri, "objetivo" | "peso_atual_kg" | "peso_alvo_kg">): string | null {
  if (p.objetivo === "emagrecer" && p.peso_alvo_kg >= p.peso_atual_kg) {
    return `Para perder peso, informe um peso meta abaixo de ${p.peso_atual_kg} kg.`;
  }
  if (p.objetivo === "ganhar_massa" && p.peso_alvo_kg <= p.peso_atual_kg) {
    return `Para ganhar massa, informe um peso meta acima de ${p.peso_atual_kg} kg.`;
  }
  return null;
}

/**
 * Projeção realista para atingir o peso meta dentro do ritmo recomendado:
 * ex.: "Seguindo essa dieta, a projeção é chegar em 85 kg em abril de 2027 (ganho de ~1,2 kg/mês)."
 */
export function calcularProjecaoPeso(
  p: Pick<PerfilNutri, "objetivo" | "peso_atual_kg" | "peso_alvo_kg">,
  meta: Pick<MetaCientifica, "delta_kcal" | "semanas_estimadas">,
  referencia: Date = new Date(),
): ProjecaoPeso | null {
  if (!meta.semanas_estimadas || meta.semanas_estimadas < 1) return null;
  if (p.objetivo !== "emagrecer" && p.objetivo !== "ganhar_massa") return null;
  if (p.objetivo === "emagrecer" && p.peso_alvo_kg >= p.peso_atual_kg) return null;
  if (p.objetivo === "ganhar_massa" && p.peso_alvo_kg <= p.peso_atual_kg) return null;

  const direcao = p.objetivo === "ganhar_massa" ? "ganho" : "perda";
  const kgPorMes = Math.max(0.2, Number(((Math.abs(meta.delta_kcal) * 30) / 7700).toFixed(1)));
  const alvoData = new Date(referencia.getTime() + meta.semanas_estimadas * 7 * 86_400_000);
  const mesNome = MESES_PT[alvoData.getMonth()] ?? "mês estimado";
  const anoAlvo = alvoData.getFullYear();
  const mesEstimado = anoAlvo === referencia.getFullYear() ? mesNome : `${mesNome} de ${anoAlvo}`;
  const pesoMetaTxt = Number.isInteger(p.peso_alvo_kg) ? String(p.peso_alvo_kg) : formatarDecimalPt(p.peso_alvo_kg);

  const frase = `Seguindo essa dieta, a projeção é chegar em ${pesoMetaTxt} kg em ${mesEstimado} (${direcao} de ~${formatarDecimalPt(kgPorMes)} kg/mês).`;
  return {
    direcao,
    kg_por_mes: kgPorMes,
    mes_estimado: mesEstimado,
    semanas_estimadas: meta.semanas_estimadas,
    frase,
  };
}
