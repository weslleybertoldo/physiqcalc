// Physiq — Fase 1: motor de dicas instantâneas e trocas inteligentes (roda local em tempo real, zero custo de IA).
import { macrosDoItemLivre, MAPA_ALIMENTOS } from "./alimentosBase";
import type {
  AdicaoSugerida,
  AvaliacaoDia,
  DicaNutricional,
  ItemRefeicaoLivre,
  MetaCientifica,
  RefeicaoInterativa,
  TrocaSugerida,
} from "./tipos";

function acharMelhorTrocaLeve(refeicoes: readonly RefeicaoInterativa[]): TrocaSugerida | null {
  let melhor: TrocaSugerida | null = null;
  for (const r of refeicoes) {
    for (const it of r.itens) {
      const base = MAPA_ALIMENTOS.get(it.alimento_id);
      const candidatos = base?.trocas_leves ?? [];
      const atualM = macrosDoItemLivre(it);

      for (const cid of candidatos) {
        const alvo = MAPA_ALIMENTOS.get(cid);
        if (!alvo) continue;
        // Mantém porção parecida (ou porção padrão se muito distante)
        const gramasAlvo = Math.max(20, Math.round(it.gramas / 5) * 5);
        const novoM = macrosDoItemLivre({
          gramas: gramasAlvo,
          kcal_100g: alvo.kcal_100g,
          proteina_100g: alvo.proteina_100g,
          carboidrato_100g: alvo.carboidrato_100g,
          gordura_100g: alvo.gordura_100g,
          fibra_100g: alvo.fibra_100g,
        });
        const economiaKcal = Math.round(atualM.kcal - novoM.kcal);
        const economiaGord = Number((atualM.gordura_g - novoM.gordura_g).toFixed(1));
        if (economiaKcal >= 45 || economiaGord >= 5) {
          const ganhoProt = Number((novoM.proteina_g - atualM.proteina_g).toFixed(1));
          if (!melhor || economiaKcal > melhor.economia_kcal) {
            melhor = {
              refeicao_id: r.id,
              refeicao_nome: r.nome,
              item_id: it.id,
              de_nome: it.nome,
              de_gramas: it.gramas,
              para_alimento: alvo,
              para_gramas: gramasAlvo,
              economia_kcal: economiaKcal,
              economia_gordura_g: economiaGord,
              ganho_proteina_g: ganhoProt,
            };
          }
        }
      }
    }
  }
  return melhor;
}

function itemMaisGorduroso(refeicoes: readonly RefeicaoInterativa[]): { refeicao: RefeicaoInterativa; item: ItemRefeicaoLivre; gord: number; kcal: number } | null {
  let top: { refeicao: RefeicaoInterativa; item: ItemRefeicaoLivre; gord: number; kcal: number } | null = null;
  for (const r of refeicoes) {
    for (const item of r.itens) {
      const m = macrosDoItemLivre(item);
      if (m.gordura_g >= 8 && (!top || m.gordura_g > top.gord)) {
        top = { refeicao: r, item, gord: m.gordura_g, kcal: m.kcal };
      }
    }
  }
  return top;
}

function sugerirAdicaoProteina(refeicoes: readonly RefeicaoInterativa[], faltaProtG: number): AdicaoSugerida | null {
  const alvoRef = refeicoes.find((r) => r.itens.length === 0) ?? refeicoes[refeicoes.length - 1];
  if (!alvoRef) return null;
  const alimento =
    faltaProtG >= 26
      ? MAPA_ALIMENTOS.get("peito-frango")
      : faltaProtG >= 14
        ? MAPA_ALIMENTOS.get("iogurte-proteico")
        : MAPA_ALIMENTOS.get("ovo-inteiro");
  if (!alimento) return null;
  const gramas =
    alimento.id === "peito-frango"
      ? Math.min(180, Math.max(80, Math.round((faltaProtG / 32) * 100 / 10) * 10))
      : alimento.porcao_g;
  const m = macrosDoItemLivre({
    gramas,
    kcal_100g: alimento.kcal_100g,
    proteina_100g: alimento.proteina_100g,
    carboidrato_100g: alimento.carboidrato_100g,
    gordura_100g: alimento.gordura_100g,
    fibra_100g: alimento.fibra_100g,
  });
  return {
    refeicao_id: alvoRef.id,
    refeicao_nome: alvoRef.nome,
    alimento,
    gramas,
    ganho_proteina_g: Math.round(m.proteina_g),
    ganho_kcal: m.kcal,
  };
}

/** Gera de 1 a 3 dicas práticas em tempo real com base no que o aluno montou hoje. */
export function gerarDicasDoDia(
  refeicoes: readonly RefeicaoInterativa[],
  meta: MetaCientifica,
  avaliacao: AvaliacaoDia,
): DicaNutricional[] {
  if (!avaliacao.tem_alimentos) {
    return [
      {
        id: "vazio",
        cor: "neutro",
        titulo: "Monte suas refeições",
        texto: `Toque em qualquer refeição abaixo para adicionar alimentos. Conforme você preenche, o semáforo mostra o que fica na meta de ${meta.kcal_meta} kcal.`,
      },
    ];
  }

  const dicas: DicaNutricional[] = [];
  const troca = acharMelhorTrocaLeve(refeicoes);

  // 1. Excesso de gordura
  if (avaliacao.gordura.cor === "vermelho" || (avaliacao.gordura.cor === "amarelo" && avaliacao.gordura.diferenca > 0)) {
    const excesso = Math.round(avaliacao.gordura.diferenca);
    const vilao = itemMaisGorduroso(refeicoes);
    if (troca && troca.economia_gordura_g >= 4) {
      const novoTotal = Math.max(0, avaliacao.totais.kcal - troca.economia_kcal);
      dicas.push({
        id: "excesso-gordura-troca",
        cor: avaliacao.gordura.cor,
        titulo: `Gordura +${excesso} g acima da meta`,
        texto: `Trocar ${troca.de_nome} (${troca.de_gramas}g) por ${troca.para_alimento.nome} no ${troca.refeicao_nome} corta ${troca.economia_gordura_g} g de gordura e reduz o dia de ${avaliacao.totais.kcal} para ${novoTotal} kcal.`,
        troca,
      });
    } else if (vilao) {
      dicas.push({
        id: "excesso-gordura-item",
        cor: avaliacao.gordura.cor,
        titulo: `Gordura +${excesso} g acima da meta`,
        texto: `${vilao.item.nome} (${vilao.item.gramas}g no ${vilao.refeicao.nome}) responde por ${Math.round(vilao.gord)} g de gordura. Reduzir a porção ajuda a voltar pro verde.`,
      });
    }
  }

  // 2. Excesso de calorias (mesmo se gordura não disparou)
  if (dicas.length === 0 && avaliacao.calorias.diferenca > meta.kcal_meta * 0.05) {
    const excesso = Math.round(avaliacao.calorias.diferenca);
    if (troca) {
      const novoTotal = Math.max(0, avaliacao.totais.kcal - troca.economia_kcal);
      dicas.push({
        id: "excesso-kcal-troca",
        cor: avaliacao.calorias.cor,
        titulo: `+${excesso} kcal acima da meta`,
        texto: `Trocar ${troca.de_nome} por ${troca.para_alimento.nome} no ${troca.refeicao_nome} economiza ${troca.economia_kcal} kcal (cai de ${avaliacao.totais.kcal} para ${novoTotal} kcal).`,
        troca,
      });
    } else {
      dicas.push({
        id: "excesso-kcal",
        cor: avaliacao.calorias.cor,
        titulo: `+${excesso} kcal acima da meta`,
        texto: "Ajuste um pouco as gramas de carboidrato ou gordura em uma das refeições para fechar o dia em verde.",
      });
    }
  }

  // 3. Falta de proteína
  if (avaliacao.proteina.diferenca <= -15) {
    const falta = Math.round(Math.abs(avaliacao.proteina.diferenca));
    const adicao = sugerirAdicaoProteina(refeicoes, falta);
    dicas.push({
      id: "falta-proteina",
      cor: avaliacao.proteina.cor === "vermelho" ? "vermelho" : "amarelo",
      titulo: `Faltam ${falta} g de proteína`,
      texto: adicao
        ? `Adicionar ${adicao.gramas}g de ${adicao.alimento.nome} no ${adicao.refeicao_nome} soma +${adicao.ganho_proteina_g} g de proteína (+${adicao.ganho_kcal} kcal).`
        : "Inclua uma fonte magra de proteína (frango, ovos, peixe ou iogurte proteico) para preservar massa muscular.",
      adicao: adicao ?? undefined,
    });
  }

  // 4. Tudo dentro da meta!
  if (dicas.length === 0 && avaliacao.geral === "verde") {
    dicas.push({
      id: "na-meta",
      cor: "verde",
      titulo: "Dia fechado dentro da meta",
      texto: `Excelente equilíbrio: ${avaliacao.totais.kcal} kcal, ${Math.round(avaliacao.totais.proteina_g)}g de proteína e gorduras controladas. Você pode salvar como seu cardápio padrão.`,
    });
  } else if (dicas.length === 0 && avaliacao.calorias.diferenca < -meta.kcal_meta * 0.05) {
    const faltaKcal = Math.round(Math.abs(avaliacao.calorias.diferenca));
    dicas.push({
      id: "faltam-calorias",
      cor: "amarelo",
      titulo: `Ainda faltam ${faltaKcal} kcal no dia`,
      texto: "Complete as refeições restantes para bater sua meta sem passar fome nem perder rendimento no treino.",
    });
  }

  return dicas.slice(0, 2);
}
