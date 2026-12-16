// Physiq — Fase 1: semáforo nutricional em tempo real (Verde = dentro da meta · Amarelo = saindo · Vermelho = fora).
import { macrosDoItemLivre, somarMacrosLivres } from "./alimentosBase";
import { rotuloObjetivoNutri } from "./metaCientifica";
import type {
  AvaliacaoDia,
  AvaliacaoMacro,
  AvaliacaoRefeicao,
  CorSemaforo,
  DivergenciaDieta,
  MetaCientifica,
  PerfilNutri,
  RefeicaoInterativa,
} from "./tipos";

function avaliarCalorias(atual: number, meta: number, temAlimentos: boolean): AvaliacaoMacro {
  const diferenca = Math.round(atual - meta);
  const pct = meta > 0 ? Math.round((atual / meta) * 100) : 0;
  if (!temAlimentos) {
    return { atual, meta, diferenca, pct, cor: "neutro", rotulo: "Comece a preencher" };
  }
  const desvio = Math.abs(atual - meta) / Math.max(1, meta);
  if (desvio <= 0.05) return { atual, meta, diferenca, pct, cor: "verde", rotulo: "Na meta" };
  if (desvio <= 0.15) return { atual, meta, diferenca, pct, cor: "amarelo", rotulo: diferenca > 0 ? "Saindo da meta" : "Quase na meta" };
  return { atual, meta, diferenca, pct, cor: "vermelho", rotulo: diferenca > 0 ? "Fora da meta" : "Muito abaixo" };
}

function avaliarProteina(atual: number, meta: number, temAlimentos: boolean): AvaliacaoMacro {
  const diferenca = Math.round(atual - meta);
  const pct = meta > 0 ? Math.round((atual / meta) * 100) : 0;
  if (!temAlimentos) return { atual, meta, diferenca, pct, cor: "neutro", rotulo: "Pendente" };
  // Proteína um pouco acima é segura e ajuda saciedade/massa magra (verde de 90% a 135%)
  if (pct >= 90 && pct <= 135) return { atual, meta, diferenca, pct, cor: "verde", rotulo: "Na meta" };
  if ((pct >= 75 && pct < 90) || (pct > 135 && pct <= 155)) return { atual, meta, diferenca, pct, cor: "amarelo", rotulo: pct < 90 ? "Falta proteína" : "Um pouco alta" };
  return { atual, meta, diferenca, pct, cor: "vermelho", rotulo: pct < 75 ? "Proteína baixa" : "Excesso" };
}

function avaliarGordura(atual: number, meta: number, temAlimentos: boolean): AvaliacaoMacro {
  const diferenca = Math.round(atual - meta);
  const pct = meta > 0 ? Math.round((atual / meta) * 100) : 0;
  if (!temAlimentos) return { atual, meta, diferenca, pct, cor: "neutro", rotulo: "Pendente" };
  if (pct >= 65 && pct <= 105) return { atual, meta, diferenca, pct, cor: "verde", rotulo: "Na meta" };
  if ((pct > 105 && pct <= 122) || (pct >= 50 && pct < 65)) return { atual, meta, diferenca, pct, cor: "amarelo", rotulo: pct > 105 ? "Saindo da meta" : "Pouca gordura" };
  return { atual, meta, diferenca, pct, cor: "vermelho", rotulo: pct > 122 ? "Gordura alta" : "Muito baixa" };
}

function avaliarCarbo(atual: number, meta: number, temAlimentos: boolean): AvaliacaoMacro {
  const diferenca = Math.round(atual - meta);
  const pct = meta > 0 ? Math.round((atual / meta) * 100) : 0;
  if (!temAlimentos) return { atual, meta, diferenca, pct, cor: "neutro", rotulo: "Pendente" };
  if (pct >= 85 && pct <= 110) return { atual, meta, diferenca, pct, cor: "verde", rotulo: "Na meta" };
  if ((pct >= 70 && pct < 85) || (pct > 110 && pct <= 125)) return { atual, meta, diferenca, pct, cor: "amarelo", rotulo: pct > 110 ? "Saindo da meta" : "Quase na meta" };
  return { atual, meta, diferenca, pct, cor: "vermelho", rotulo: pct > 125 ? "Fora da meta" : "Muito baixo" };
}

function piorCor(cores: CorSemaforo[]): CorSemaforo {
  if (cores.includes("vermelho")) return "vermelho";
  if (cores.includes("amarelo")) return "amarelo";
  if (cores.includes("verde")) return "verde";
  return "neutro";
}

export function avaliarRefeicao(r: RefeicaoInterativa, meta: MetaCientifica, somaPesos: number): AvaliacaoRefeicao {
  const totais = somarMacrosLivres(r.itens.map(macrosDoItemLivre));
  const fracao = somaPesos > 0 ? r.peso_meta / somaPesos : 0.25;
  const metaKcal = Math.max(150, Math.round(meta.kcal_meta * fracao));
  const metaGordRef = Math.max(12, meta.gordura_g * fracao);

  if (r.itens.length === 0) {
    return { refeicao_id: r.id, totais, meta_kcal: metaKcal, cor: "neutro", rotulo: "Falta montar", gordura_alta: false };
  }

  const gorduraAlta = totais.gordura_g > metaGordRef * 1.65 && totais.gordura_g >= 24;
  const desvioKcal = (totais.kcal - metaKcal) / Math.max(1, metaKcal);

  if (gorduraAlta || desvioKcal > 0.25) {
    return { refeicao_id: r.id, totais, meta_kcal: metaKcal, cor: "vermelho", rotulo: "Fora da meta", gordura_alta: gorduraAlta };
  }
  if (Math.abs(desvioKcal) > 0.18 || (totais.gordura_g > metaGordRef * 1.4 && totais.gordura_g >= 20)) {
    return { refeicao_id: r.id, totais, meta_kcal: metaKcal, cor: "amarelo", rotulo: desvioKcal > 0 ? "Saindo da meta" : "Abaixo", gordura_alta: false };
  }
  return { refeicao_id: r.id, totais, meta_kcal: metaKcal, cor: "verde", rotulo: "Na meta", gordura_alta: false };
}

export function avaliarDiaInterativo(refeicoes: readonly RefeicaoInterativa[], meta: MetaCientifica): AvaliacaoDia {
  const todosItens = refeicoes.flatMap((r) => r.itens);
  const temAlimentos = todosItens.length > 0;
  const totais = somarMacrosLivres(todosItens.map(macrosDoItemLivre));

  const calorias = avaliarCalorias(totais.kcal, meta.kcal_meta, temAlimentos);
  const proteina = avaliarProteina(totais.proteina_g, meta.proteina_g, temAlimentos);
  const carboidrato = avaliarCarbo(totais.carboidrato_g, meta.carboidrato_g, temAlimentos);
  const gordura = avaliarGordura(totais.gordura_g, meta.gordura_g, temAlimentos);

  const somaPesos = refeicoes.reduce((acc, r) => acc + (r.peso_meta > 0 ? r.peso_meta : 0.25), 0);
  const porRefeicao: Record<string, AvaliacaoRefeicao> = {};
  for (const r of refeicoes) {
    porRefeicao[r.id] = avaliarRefeicao(r, meta, somaPesos);
  }

  let geral: CorSemaforo = "neutro";
  if (temAlimentos) {
    // Se calorias ou gordura estão vermelhas → dia vermelho; se proteína está vermelha mas ainda faltam refeições vazias → amarelo
    const temVazias = refeicoes.some((r) => r.itens.length === 0);
    if (calorias.cor === "vermelho" && calorias.diferenca > 0) geral = "vermelho";
    else if (gordura.cor === "vermelho" && gordura.diferenca > 0) geral = "vermelho";
    else if (temVazias) geral = calorias.cor === "verde" ? "verde" : "amarelo";
    else geral = piorCor([calorias.cor, proteina.cor, carboidrato.cor, gordura.cor]);
  }

  const rotuloGeral =
    geral === "verde"
      ? "Dentro da meta"
      : geral === "amarelo"
        ? "Saindo da meta"
        : geral === "vermelho"
          ? "Fora da meta"
          : "Preencha suas refeições";

  return {
    totais,
    calorias,
    proteina,
    carboidrato,
    gordura,
    geral,
    rotulo_geral: rotuloGeral,
    por_refeicao: porRefeicao,
    tem_alimentos: temAlimentos,
  };
}

/**
 * Detecta quando a alimentação montada está divergente do objetivo/meta atual do aluno
 * (ex.: mudou objetivo de Perder peso para Ganhar massa sem atualizar a dieta).
 */
export function avaliarDivergenciaDieta(
  refeicoes: readonly RefeicaoInterativa[],
  perfil: Pick<PerfilNutri, "objetivo">,
  meta: Pick<MetaCientifica, "kcal_meta" | "get_kcal">,
): DivergenciaDieta | null {
  const todosItens = refeicoes.flatMap((r) => r.itens);
  if (todosItens.length === 0 || meta.kcal_meta <= 0) return null;

  const totais = somarMacrosLivres(todosItens.map(macrosDoItemLivre));
  const kcalDieta = Math.round(totais.kcal);
  const diff = kcalDieta - meta.kcal_meta;
  const absDiff = Math.abs(diff);
  const pctDesvio = absDiff / meta.kcal_meta;

  const direcaoIncompativelComObjetivo =
    (perfil.objetivo === "emagrecer" && kcalDieta >= meta.get_kcal) ||
    (perfil.objetivo === "ganhar_massa" && kcalDieta <= meta.get_kcal);

  if (pctDesvio <= 0.12 && absDiff < 250 && !direcaoIncompativelComObjetivo) {
    return null;
  }

  const direcao: "acima" | "abaixo" = diff >= 0 ? "acima" : "abaixo";
  const objetivoNome = rotuloObjetivoNutri(perfil.objetivo);
  const tag = direcao === "acima" ? "DIETA ACIMA DO OBJETIVO" : "DIETA ABAIXO DO OBJETIVO";
  const titulo =
    direcao === "acima"
      ? `Dieta acima da meta para ${objetivoNome}`
      : `Dieta abaixo da meta para ${objetivoNome}`;
  const mensagem = `Seu plano alimentar atual soma ${kcalDieta} kcal — ${absDiff} kcal ${direcao} da meta de ${meta.kcal_meta} kcal para ${objetivoNome}. Atualize sua dieta para acompanhar o novo objetivo.`;

  return {
    direcao,
    kcal_dieta: kcalDieta,
    kcal_meta: meta.kcal_meta,
    diferenca_kcal: absDiff,
    tag,
    titulo,
    mensagem,
  };
}
