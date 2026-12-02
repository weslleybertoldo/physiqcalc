// Physiq — Fase 1: catálogo base nutricional (valores reais da tabela TACO por 100 g) com categorias rápidas e trocas inteligentes.
import type { AlimentoBase, CategoriaAlimento, ItemRefeicaoLivre, MacrosResumo } from "./tipos";

export const CATEGORIAS_ALIMENTO: ReadonlyArray<{ id: CategoriaAlimento; rotulo: string }> = [
  { id: "proteina", rotulo: "Proteínas" },
  { id: "carboidrato", rotulo: "Carboidratos" },
  { id: "laticinio", rotulo: "Laticínios" },
  { id: "fruta", rotulo: "Frutas" },
  { id: "gordura", rotulo: "Gorduras boas" },
  { id: "vegetal", rotulo: "Saladas e extras" },
];

export const ALIMENTOS_BASE: readonly AlimentoBase[] = [
  // ── Proteínas ──
  {
    id: "peito-frango",
    nome: "Peito de frango grelhado",
    categoria: "proteina",
    kcal_100g: 159, proteina_100g: 32.0, carboidrato_100g: 0, gordura_100g: 2.5, fibra_100g: 0,
    porcao_g: 150, medida_caseira: "1 filé médio (150 g)",
  },
  {
    id: "patinho",
    nome: "Patinho bovino grelhado",
    categoria: "proteina",
    kcal_100g: 198, proteina_100g: 32.4, carboidrato_100g: 0, gordura_100g: 7.3, fibra_100g: 0,
    porcao_g: 140, medida_caseira: "1 bife médio (140 g)",
  },
  {
    id: "contrafile-gordo",
    nome: "Contra-filé com gordura grelhado",
    categoria: "proteina",
    kcal_100g: 278, proteina_100g: 28.5, carboidrato_100g: 0, gordura_100g: 17.6, fibra_100g: 0,
    porcao_g: 150, medida_caseira: "1 bife médio (150 g)",
    alto_em_gordura: true, trocas_leves: ["patinho", "peito-frango", "tilapia"],
  },
  {
    id: "tilapia",
    nome: "Filé de tilápia grelhado",
    categoria: "proteina",
    kcal_100g: 128, proteina_100g: 26.2, carboidrato_100g: 0, gordura_100g: 2.6, fibra_100g: 0,
    porcao_g: 150, medida_caseira: "1 filé médio (150 g)",
  },
  {
    id: "salmao",
    nome: "Salmão grelhado",
    categoria: "proteina",
    kcal_100g: 211, proteina_100g: 23.8, carboidrato_100g: 0, gordura_100g: 12.1, fibra_100g: 0,
    porcao_g: 130, medida_caseira: "1 posta média (130 g)",
  },
  {
    id: "ovo-inteiro",
    nome: "Ovo de galinha cozido/mexido",
    categoria: "proteina",
    kcal_100g: 146, proteina_100g: 13.3, carboidrato_100g: 0.6, gordura_100g: 9.5, fibra_100g: 0,
    porcao_g: 100, medida_caseira: "2 unidades (100 g)",
  },
  {
    id: "clara-ovo",
    nome: "Clara de ovo cozida",
    categoria: "proteina",
    kcal_100g: 52, proteina_100g: 11.0, carboidrato_100g: 0.7, gordura_100g: 0.2, fibra_100g: 0,
    porcao_g: 90, medida_caseira: "3 claras (90 g)",
  },
  {
    id: "atum-agua",
    nome: "Atum em conserva na água",
    categoria: "proteina",
    kcal_100g: 116, proteina_100g: 25.5, carboidrato_100g: 0, gordura_100g: 0.9, fibra_100g: 0,
    porcao_g: 100, medida_caseira: "1 lata drenada (100 g)",
  },
  {
    id: "carne-moida-acem",
    nome: "Carne moída (acém) refogada",
    categoria: "proteina",
    kcal_100g: 212, proteina_100g: 26.7, carboidrato_100g: 0, gordura_100g: 10.9, fibra_100g: 0,
    porcao_g: 130, medida_caseira: "4 col. sopa (130 g)",
    trocas_leves: ["patinho", "peito-frango"],
  },
  {
    id: "whey-protein",
    nome: "Whey protein concentrado",
    categoria: "proteina",
    kcal_100g: 390, proteina_100g: 76.0, carboidrato_100g: 10.0, gordura_100g: 5.0, fibra_100g: 0,
    porcao_g: 30, medida_caseira: "1 scoop (30 g)",
  },
  {
    id: "bacon",
    nome: "Bacon frito",
    categoria: "proteina",
    kcal_100g: 541, proteina_100g: 37.0, carboidrato_100g: 1.4, gordura_100g: 41.8, fibra_100g: 0,
    porcao_g: 30, medida_caseira: "3 fatias (30 g)",
    alto_em_gordura: true, trocas_leves: ["peito-frango", "ovo-inteiro"],
  },
  {
    id: "linguica-toscana",
    nome: "Linguiça toscana assada",
    categoria: "proteina",
    kcal_100g: 296, proteina_100g: 20.4, carboidrato_100g: 1.2, gordura_100g: 23.1, fibra_100g: 0,
    porcao_g: 100, medida_caseira: "1 gomo (100 g)",
    alto_em_gordura: true, trocas_leves: ["peito-frango", "patinho"],
  },

  // ── Carboidratos ──
  {
    id: "arroz-branco",
    nome: "Arroz branco cozido",
    categoria: "carboidrato",
    kcal_100g: 128, proteina_100g: 2.5, carboidrato_100g: 28.1, gordura_100g: 0.2, fibra_100g: 1.6,
    porcao_g: 150, medida_caseira: "5 col. sopa (150 g)",
  },
  {
    id: "arroz-integral",
    nome: "Arroz integral cozido",
    categoria: "carboidrato",
    kcal_100g: 124, proteina_100g: 2.6, carboidrato_100g: 25.8, gordura_100g: 1.0, fibra_100g: 2.7,
    porcao_g: 150, medida_caseira: "5 col. sopa (150 g)",
  },
  {
    id: "feijao-carioca",
    nome: "Feijão carioca cozido",
    categoria: "carboidrato",
    kcal_100g: 76, proteina_100g: 4.8, carboidrato_100g: 13.6, gordura_100g: 0.5, fibra_100g: 8.5,
    porcao_g: 100, medida_caseira: "1 concha média (100 g)",
  },
  {
    id: "batata-inglesa",
    nome: "Batata inglesa cozida",
    categoria: "carboidrato",
    kcal_100g: 52, proteina_100g: 1.2, carboidrato_100g: 11.9, gordura_100g: 0.1, fibra_100g: 1.3,
    porcao_g: 180, medida_caseira: "1 unidade grande (180 g)",
  },
  {
    id: "batata-doce",
    nome: "Batata-doce cozida",
    categoria: "carboidrato",
    kcal_100g: 77, proteina_100g: 0.6, carboidrato_100g: 18.4, gordura_100g: 0.1, fibra_100g: 2.2,
    porcao_g: 160, medida_caseira: "2 fatias médias (160 g)",
  },
  {
    id: "mandioca",
    nome: "Mandioca (macaxeira) cozida",
    categoria: "carboidrato",
    kcal_100g: 125, proteina_100g: 0.6, carboidrato_100g: 30.1, gordura_100g: 0.3, fibra_100g: 1.6,
    porcao_g: 120, medida_caseira: "2 pedaços médios (120 g)",
  },
  {
    id: "cuscuz",
    nome: "Cuscuz de milho cozido",
    categoria: "carboidrato",
    kcal_100g: 113, proteina_100g: 2.2, carboidrato_100g: 25.3, gordura_100g: 0.7, fibra_100g: 2.1,
    porcao_g: 130, medida_caseira: "1 fatia média (130 g)",
  },
  {
    id: "pao-frances",
    nome: "Pão francês",
    categoria: "carboidrato",
    kcal_100g: 300, proteina_100g: 8.0, carboidrato_100g: 58.6, gordura_100g: 3.1, fibra_100g: 2.3,
    porcao_g: 50, medida_caseira: "1 unidade (50 g)",
    trocas_leves: ["pao-integral", "tapioca"],
  },
  {
    id: "pao-integral",
    nome: "Pão de forma integral",
    categoria: "carboidrato",
    kcal_100g: 253, proteina_100g: 9.4, carboidrato_100g: 49.9, gordura_100g: 3.7, fibra_100g: 6.9,
    porcao_g: 50, medida_caseira: "2 fatias (50 g)",
  },
  {
    id: "tapioca",
    nome: "Goma de tapioca hidratada",
    categoria: "carboidrato",
    kcal_100g: 240, proteina_100g: 0.2, carboidrato_100g: 59.0, gordura_100g: 0.1, fibra_100g: 0.5,
    porcao_g: 60, medida_caseira: "3 col. sopa (60 g)",
  },
  {
    id: "aveia",
    nome: "Aveia em flocos",
    categoria: "carboidrato",
    kcal_100g: 394, proteina_100g: 13.9, carboidrato_100g: 66.6, gordura_100g: 8.5, fibra_100g: 9.1,
    porcao_g: 40, medida_caseira: "3 col. sopa (40 g)",
  },
  {
    id: "granola",
    nome: "Granola tradicional",
    categoria: "carboidrato",
    kcal_100g: 421, proteina_100g: 9.5, carboidrato_100g: 68.0, gordura_100g: 12.2, fibra_100g: 7.0,
    porcao_g: 35, medida_caseira: "3 col. sopa (35 g)",
    trocas_leves: ["aveia"],
  },
  {
    id: "macarrao-cozido",
    nome: "Macarrão cozido",
    categoria: "carboidrato",
    kcal_100g: 158, proteina_100g: 5.8, carboidrato_100g: 30.9, gordura_100g: 0.9, fibra_100g: 1.8,
    porcao_g: 150, medida_caseira: "1 escumadeira cheia (150 g)",
  },
  {
    id: "quinoa-cozida",
    nome: "Quinoa cozida",
    categoria: "carboidrato",
    kcal_100g: 120, proteina_100g: 4.4, carboidrato_100g: 21.3, gordura_100g: 1.9, fibra_100g: 2.8,
    porcao_g: 120, medida_caseira: "4 col. sopa (120 g)",
  },
  {
    id: "biscoito-recheado",
    nome: "Biscoito recheado",
    categoria: "carboidrato",
    kcal_100g: 472, proteina_100g: 5.4, carboidrato_100g: 68.0, gordura_100g: 19.6, fibra_100g: 2.0,
    porcao_g: 45, medida_caseira: "3 unidades (45 g)",
    alto_em_gordura: true, trocas_leves: ["banana", "pao-integral", "iogurte-natural"],
  },

  // ── Laticínios ──
  {
    id: "queijo-minas",
    nome: "Queijo minas frescal",
    categoria: "laticinio",
    kcal_100g: 264, proteina_100g: 17.4, carboidrato_100g: 3.2, gordura_100g: 20.2, fibra_100g: 0,
    porcao_g: 40, medida_caseira: "1 fatia média (40 g)",
  },
  {
    id: "queijo-cottage",
    nome: "Queijo cottage",
    categoria: "laticinio",
    kcal_100g: 98, proteina_100g: 11.1, carboidrato_100g: 3.4, gordura_100g: 4.3, fibra_100g: 0,
    porcao_g: 60, medida_caseira: "2 col. sopa (60 g)",
  },
  {
    id: "queijo-prato",
    nome: "Queijo prato",
    categoria: "laticinio",
    kcal_100g: 360, proteina_100g: 22.7, carboidrato_100g: 1.9, gordura_100g: 29.1, fibra_100g: 0,
    porcao_g: 40, medida_caseira: "2 fatias (40 g)",
    alto_em_gordura: true, trocas_leves: ["queijo-cottage", "queijo-minas"],
  },
  {
    id: "requeijao-light",
    nome: "Requeijão cremoso light",
    categoria: "laticinio",
    kcal_100g: 180, proteina_100g: 9.0, carboidrato_100g: 3.5, gordura_100g: 14.0, fibra_100g: 0,
    porcao_g: 30, medida_caseira: "1 col. sopa (30 g)",
  },
  {
    id: "iogurte-natural",
    nome: "Iogurte natural desnatado",
    categoria: "laticinio",
    kcal_100g: 45, proteina_100g: 4.1, carboidrato_100g: 5.8, gordura_100g: 0.3, fibra_100g: 0,
    porcao_g: 170, medida_caseira: "1 pote (170 g)",
  },
  {
    id: "iogurte-proteico",
    nome: "Iogurte proteico (tipo YoPRO/Skyr)",
    categoria: "laticinio",
    kcal_100g: 68, proteina_100g: 9.5, carboidrato_100g: 5.2, gordura_100g: 0.8, fibra_100g: 0,
    porcao_g: 160, medida_caseira: "1 unidade (160 g)",
  },
  {
    id: "leite-desnatado",
    nome: "Leite desnatado",
    categoria: "laticinio",
    kcal_100g: 35, proteina_100g: 3.4, carboidrato_100g: 4.9, gordura_100g: 0.2, fibra_100g: 0,
    porcao_g: 200, medida_caseira: "1 copo (200 ml)",
  },

  // ── Frutas ──
  {
    id: "banana",
    nome: "Banana prata",
    categoria: "fruta",
    kcal_100g: 98, proteina_100g: 1.3, carboidrato_100g: 26.0, gordura_100g: 0.1, fibra_100g: 2.0,
    porcao_g: 90, medida_caseira: "1 unidade média (90 g)",
  },
  {
    id: "maca",
    nome: "Maçã com casca",
    categoria: "fruta",
    kcal_100g: 56, proteina_100g: 0.3, carboidrato_100g: 15.2, gordura_100g: 0.1, fibra_100g: 1.3,
    porcao_g: 130, medida_caseira: "1 unidade média (130 g)",
  },
  {
    id: "mamao",
    nome: "Mamão papaia",
    categoria: "fruta",
    kcal_100g: 40, proteina_100g: 0.5, carboidrato_100g: 10.4, gordura_100g: 0.1, fibra_100g: 1.0,
    porcao_g: 150, medida_caseira: "1/2 unidade (150 g)",
  },
  {
    id: "morango",
    nome: "Morango / frutas vermelhas",
    categoria: "fruta",
    kcal_100g: 30, proteina_100g: 0.9, carboidrato_100g: 6.8, gordura_100g: 0.3, fibra_100g: 1.7,
    porcao_g: 120, medida_caseira: "1 xícara (120 g)",
  },
  {
    id: "abacate",
    nome: "Abacate",
    categoria: "fruta",
    kcal_100g: 96, proteina_100g: 1.2, carboidrato_100g: 6.0, gordura_100g: 8.4, fibra_100g: 6.3,
    porcao_g: 80, medida_caseira: "2 col. sopa cheias (80 g)",
  },

  // ── Gorduras boas / densas ──
  {
    id: "pasta-amendoim",
    nome: "Pasta de amendoim integral",
    categoria: "gordura",
    kcal_100g: 588, proteina_100g: 25.0, carboidrato_100g: 20.0, gordura_100g: 50.0, fibra_100g: 6.0,
    porcao_g: 20, medida_caseira: "1 col. sopa rasa (20 g)",
    alto_em_gordura: true, trocas_leves: ["iogurte-proteico", "queijo-cottage", "morango"],
  },
  {
    id: "azeite",
    nome: "Azeite de oliva extravirgem",
    categoria: "gordura",
    kcal_100g: 884, proteina_100g: 0, carboidrato_100g: 0, gordura_100g: 100.0, fibra_100g: 0,
    porcao_g: 8, medida_caseira: "1 col. sobremesa (8 ml)",
    alto_em_gordura: true,
  },
  {
    id: "castanha-para",
    nome: "Castanha-do-pará / mix de castanhas",
    categoria: "gordura",
    kcal_100g: 643, proteina_100g: 14.5, carboidrato_100g: 15.1, gordura_100g: 63.5, fibra_100g: 7.9,
    porcao_g: 15, medida_caseira: "3 unidades (15 g)",
    alto_em_gordura: true, trocas_leves: ["morango", "iogurte-natural"],
  },
  {
    id: "manteiga",
    nome: "Manteiga com sal",
    categoria: "gordura",
    kcal_100g: 726, proteina_100g: 0.4, carboidrato_100g: 0.1, gordura_100g: 82.4, fibra_100g: 0,
    porcao_g: 15, medida_caseira: "1 col. sopa (15 g)",
    alto_em_gordura: true, trocas_leves: ["requeijao-light", "queijo-cottage"],
  },

  // ── Saladas / Vegetais ──
  {
    id: "salada-mista",
    nome: "Salada verde com tomate",
    categoria: "vegetal",
    kcal_100g: 18, proteina_100g: 1.1, carboidrato_100g: 3.5, gordura_100g: 0.2, fibra_100g: 1.8,
    porcao_g: 100, medida_caseira: "1 prato raso (100 g)",
  },
  {
    id: "brocolis",
    nome: "Brócolis cozido no vapor",
    categoria: "vegetal",
    kcal_100g: 25, proteina_100g: 2.1, carboidrato_100g: 4.4, gordura_100g: 0.5, fibra_100g: 3.4,
    porcao_g: 100, medida_caseira: "1 xícara (100 g)",
  },
  {
    id: "legumes-salteados",
    nome: "Legumes cozidos (abobrinha e cenoura)",
    categoria: "vegetal",
    kcal_100g: 30, proteina_100g: 1.0, carboidrato_100g: 6.7, gordura_100g: 0.2, fibra_100g: 2.4,
    porcao_g: 120, medida_caseira: "4 col. sopa (120 g)",
  },
];

export const MAPA_ALIMENTOS: ReadonlyMap<string, AlimentoBase> = new Map(ALIMENTOS_BASE.map((a) => [a.id, a]));

export function criarItemDeAlimento(alimento: AlimentoBase, gramas: number, id: string): ItemRefeicaoLivre {
  return {
    id,
    alimento_id: alimento.id,
    nome: alimento.nome,
    gramas: Math.max(1, Math.round(gramas)),
    kcal_100g: alimento.kcal_100g,
    proteina_100g: alimento.proteina_100g,
    carboidrato_100g: alimento.carboidrato_100g,
    gordura_100g: alimento.gordura_100g,
    fibra_100g: alimento.fibra_100g,
    categoria: alimento.categoria,
    alto_em_gordura: alimento.alto_em_gordura,
  };
}

export function macrosDoItemLivre(it: Pick<ItemRefeicaoLivre, "gramas" | "kcal_100g" | "proteina_100g" | "carboidrato_100g" | "gordura_100g" | "fibra_100g">): MacrosResumo {
  const f = Math.max(0, it.gramas) / 100;
  return {
    kcal: Math.round(it.kcal_100g * f),
    proteina_g: Number((it.proteina_100g * f).toFixed(1)),
    carboidrato_g: Number((it.carboidrato_100g * f).toFixed(1)),
    gordura_g: Number((it.gordura_100g * f).toFixed(1)),
    fibra_g: Number((it.fibra_100g * f).toFixed(1)),
  };
}

export function somarMacrosLivres(lista: MacrosResumo[]): MacrosResumo {
  const acc = { kcal: 0, proteina_g: 0, carboidrato_g: 0, gordura_g: 0, fibra_g: 0 };
  for (const m of lista) {
    acc.kcal += m.kcal;
    acc.proteina_g += m.proteina_g;
    acc.carboidrato_g += m.carboidrato_g;
    acc.gordura_g += m.gordura_g;
    acc.fibra_g += m.fibra_g;
  }
  return {
    kcal: Math.round(acc.kcal),
    proteina_g: Number(acc.proteina_g.toFixed(1)),
    carboidrato_g: Number(acc.carboidrato_g.toFixed(1)),
    gordura_g: Number(acc.gordura_g.toFixed(1)),
    fibra_g: Number(acc.fibra_g.toFixed(1)),
  };
}

export function normalizarBusca(txt: string): string {
  return txt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function buscarAlimentosBase(
  termo: string,
  categoria: CategoriaAlimento | "todos",
  meus: readonly AlimentoBase[] = [],
): AlimentoBase[] {
  const todos = [...meus, ...ALIMENTOS_BASE];
  const q = normalizarBusca(termo);
  return todos.filter((a) => {
    if (categoria !== "todos" && a.categoria !== categoria) return false;
    if (!q) return true;
    return normalizarBusca(a.nome).includes(q);
  });
}
