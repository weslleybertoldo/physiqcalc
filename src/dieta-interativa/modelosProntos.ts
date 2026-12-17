// Physiq — Fase 1: 3 modelos prontos (Simples, Normal e Completa) para cada objetivo, com escalonamento automático para bater 🟢 verde na meta do aluno.
import { criarItemDeAlimento, macrosDoItemLivre, MAPA_ALIMENTOS, somarMacrosLivres } from "./alimentosBase";
import type {
  ItemRefeicaoLivre,
  MetaCientifica,
  ModeloProntoResumo,
  NivelModelo,
  ObjetivoNutri,
  RefeicaoInterativa,
} from "./tipos";

interface SlotItem {
  alimento_id: string;
  gramas: number;
  /** Papel no escalonamento: 'proteina' escala com meta de proteína, 'carbo' com carbo, 'gordura' com gordura, 'fixo' não escala. */
  papel: "proteina" | "carbo" | "gordura" | "fixo";
}

interface SlotRefeicao {
  id: string;
  nome: string;
  horario: string;
  peso_meta: number;
  itens: SlotItem[];
}

interface DefinicaoModelo {
  nivel: Exclude<NivelModelo, "personalizado">;
  titulo: string;
  subtitulo: string;
  destaque: string;
  resumo_alimentos: string;
  refeicoes: SlotRefeicao[];
}

const TEMPLATES: Record<ObjetivoNutri, DefinicaoModelo[]> = {
  emagrecer: [
    {
      nivel: "simples",
      titulo: "Alimentação Simples",
      subtitulo: "Básico, econômico e fácil de manter",
      destaque: "Básico",
      resumo_alimentos: "Ovos, pão integral/francês, arroz, feijão, peito de frango, banana e salada.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.22,
          itens: [
            { alimento_id: "ovo-inteiro", gramas: 150, papel: "gordura" },
            { alimento_id: "leite-desnatado", gramas: 200, papel: "proteina" },
            { alimento_id: "pao-frances", gramas: 50, papel: "carbo" },
            { alimento_id: "banana", gramas: 90, papel: "carbo" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.34,
          itens: [
            { alimento_id: "arroz-branco", gramas: 140, papel: "carbo" },
            { alimento_id: "feijao-carioca", gramas: 100, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 160, papel: "proteina" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 6, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.18,
          itens: [
            { alimento_id: "pao-frances", gramas: 50, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 90, papel: "proteina" },
            { alimento_id: "maca", gramas: 130, papel: "fixo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.26,
          itens: [
            { alimento_id: "batata-inglesa", gramas: 200, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 150, papel: "proteina" },
            { alimento_id: "ovo-inteiro", gramas: 50, papel: "gordura" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
          ],
        },
      ],
    },
    {
      nivel: "normal",
      titulo: "Alimentação Normal",
      subtitulo: "Mistura do básico com opções variadas",
      destaque: "Mais escolhida",
      resumo_alimentos: "Pão + queijo minas, iogurte com granola, pasta de amendoim, arroz, feijão, frango/patinho e frutas.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.23,
          itens: [
            { alimento_id: "pao-integral", gramas: 50, papel: "carbo" },
            { alimento_id: "queijo-minas", gramas: 35, papel: "gordura" },
            { alimento_id: "ovo-inteiro", gramas: 100, papel: "proteina" },
            { alimento_id: "mamao", gramas: 140, papel: "fixo" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.33,
          itens: [
            { alimento_id: "arroz-branco", gramas: 130, papel: "carbo" },
            { alimento_id: "feijao-carioca", gramas: 90, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 165, papel: "proteina" },
            { alimento_id: "brocolis", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 6, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.2,
          itens: [
            { alimento_id: "iogurte-natural", gramas: 170, papel: "proteina" },
            { alimento_id: "granola", gramas: 30, papel: "carbo" },
            { alimento_id: "pasta-amendoim", gramas: 15, papel: "gordura" },
            { alimento_id: "banana", gramas: 90, papel: "carbo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.24,
          itens: [
            { alimento_id: "patinho", gramas: 140, papel: "proteina" },
            { alimento_id: "batata-inglesa", gramas: 180, papel: "carbo" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
          ],
        },
      ],
    },
    {
      nivel: "completa",
      titulo: "Alimentação Completa",
      subtitulo: "Alimentos ideais · máxima saciedade",
      destaque: "Ideal",
      resumo_alimentos: "Iogurte proteico/whey, aveia, frutas vermelhas, tilápia/patinho, batata-doce, azeite e vegetais.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.21,
          itens: [
            { alimento_id: "iogurte-proteico", gramas: 160, papel: "proteina" },
            { alimento_id: "aveia", gramas: 35, papel: "carbo" },
            { alimento_id: "morango", gramas: 120, papel: "fixo" },
            { alimento_id: "castanha-para", gramas: 12, papel: "gordura" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.31,
          itens: [
            { alimento_id: "arroz-integral", gramas: 130, papel: "carbo" },
            { alimento_id: "patinho", gramas: 150, papel: "proteina" },
            { alimento_id: "brocolis", gramas: 100, papel: "fixo" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 8, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:00", peso_meta: 0.17,
          itens: [
            { alimento_id: "whey-protein", gramas: 30, papel: "proteina" },
            { alimento_id: "banana", gramas: 90, papel: "carbo" },
            { alimento_id: "aveia", gramas: 20, papel: "carbo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "19:30", peso_meta: 0.22,
          itens: [
            { alimento_id: "tilapia", gramas: 170, papel: "proteina" },
            { alimento_id: "batata-doce", gramas: 160, papel: "carbo" },
            { alimento_id: "legumes-salteados", gramas: 120, papel: "fixo" },
            { alimento_id: "azeite", gramas: 8, papel: "gordura" },
          ],
        },
        {
          id: "ceia", nome: "Ceia leve", horario: "22:00", peso_meta: 0.09,
          itens: [
            { alimento_id: "queijo-cottage", gramas: 90, papel: "proteina" },
            { alimento_id: "morango", gramas: 100, papel: "fixo" },
          ],
        },
      ],
    },
  ],

  ganhar_massa: [
    {
      nivel: "simples",
      titulo: "Alimentação Simples",
      subtitulo: "Básico e econômico para ganhar volume",
      destaque: "Básico",
      resumo_alimentos: "Ovos, cuscuz/pão, arroz, feijão, peito de frango, macarrão e banana.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.22,
          itens: [
            { alimento_id: "ovo-inteiro", gramas: 150, papel: "gordura" },
            { alimento_id: "cuscuz", gramas: 180, papel: "carbo" },
            { alimento_id: "banana", gramas: 120, papel: "carbo" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.33,
          itens: [
            { alimento_id: "arroz-branco", gramas: 240, papel: "carbo" },
            { alimento_id: "feijao-carioca", gramas: 130, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 170, papel: "proteina" },
            { alimento_id: "azeite", gramas: 10, papel: "gordura" },
            { alimento_id: "salada-mista", gramas: 80, papel: "fixo" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.2,
          itens: [
            { alimento_id: "pao-frances", gramas: 100, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 110, papel: "proteina" },
            { alimento_id: "banana", gramas: 100, papel: "carbo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.25,
          itens: [
            { alimento_id: "macarrao-cozido", gramas: 220, papel: "carbo" },
            { alimento_id: "carne-moida-acem", gramas: 150, papel: "proteina" },
            { alimento_id: "salada-mista", gramas: 80, papel: "fixo" },
          ],
        },
      ],
    },
    {
      nivel: "normal",
      titulo: "Alimentação Normal",
      subtitulo: "Mistura do básico com energia extra",
      destaque: "Mais escolhida",
      resumo_alimentos: "Pão + queijo + ovos, iogurte com granola e pasta de amendoim, arroz, feijão, frango e patinho.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.23,
          itens: [
            { alimento_id: "pao-integral", gramas: 75, papel: "carbo" },
            { alimento_id: "queijo-minas", gramas: 45, papel: "gordura" },
            { alimento_id: "ovo-inteiro", gramas: 100, papel: "proteina" },
            { alimento_id: "banana", gramas: 110, papel: "carbo" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.32,
          itens: [
            { alimento_id: "arroz-branco", gramas: 230, papel: "carbo" },
            { alimento_id: "feijao-carioca", gramas: 120, papel: "carbo" },
            { alimento_id: "patinho", gramas: 160, papel: "proteina" },
            { alimento_id: "azeite", gramas: 10, papel: "gordura" },
            { alimento_id: "brocolis", gramas: 90, papel: "fixo" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.21,
          itens: [
            { alimento_id: "iogurte-natural", gramas: 170, papel: "proteina" },
            { alimento_id: "granola", gramas: 55, papel: "carbo" },
            { alimento_id: "pasta-amendoim", gramas: 25, papel: "gordura" },
            { alimento_id: "banana", gramas: 100, papel: "carbo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.24,
          itens: [
            { alimento_id: "arroz-branco", gramas: 200, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 165, papel: "proteina" },
            { alimento_id: "mandioca", gramas: 100, papel: "carbo" },
            { alimento_id: "salada-mista", gramas: 80, papel: "fixo" },
          ],
        },
      ],
    },
    {
      nivel: "completa",
      titulo: "Alimentação Completa",
      subtitulo: "Alimentos ideais para hipertrofia limpa",
      destaque: "Ideal",
      resumo_alimentos: "Whey + aveia + frutas, arroz integral/batata-doce, salmão/patinho/frango, abacate e castanhas.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.22,
          itens: [
            { alimento_id: "aveia", gramas: 60, papel: "carbo" },
            { alimento_id: "whey-protein", gramas: 30, papel: "proteina" },
            { alimento_id: "banana", gramas: 110, papel: "carbo" },
            { alimento_id: "pasta-amendoim", gramas: 20, papel: "gordura" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.3,
          itens: [
            { alimento_id: "arroz-integral", gramas: 220, papel: "carbo" },
            { alimento_id: "patinho", gramas: 160, papel: "proteina" },
            { alimento_id: "feijao-carioca", gramas: 100, papel: "carbo" },
            { alimento_id: "brocolis", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 10, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Pré / Pós-treino", horario: "16:30", peso_meta: 0.18,
          itens: [
            { alimento_id: "iogurte-proteico", gramas: 160, papel: "proteina" },
            { alimento_id: "tapioca", gramas: 80, papel: "carbo" },
            { alimento_id: "morango", gramas: 100, papel: "fixo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.21,
          itens: [
            { alimento_id: "salmao", gramas: 150, papel: "proteina" },
            { alimento_id: "batata-doce", gramas: 230, papel: "carbo" },
            { alimento_id: "legumes-salteados", gramas: 120, papel: "fixo" },
          ],
        },
        {
          id: "ceia", nome: "Ceia proteica", horario: "22:15", peso_meta: 0.09,
          itens: [
            { alimento_id: "iogurte-proteico", gramas: 160, papel: "proteina" },
            { alimento_id: "castanha-para", gramas: 15, papel: "gordura" },
          ],
        },
      ],
    },
  ],

  recomposicao: [
    {
      nivel: "simples",
      titulo: "Alimentação Simples",
      subtitulo: "Básico do dia a dia com proteína alta e carbo equilibrado",
      destaque: "Básico",
      resumo_alimentos: "Ovos, leite, pão francês, arroz, feijão, peito de frango, batata, banana e salada.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.22,
          itens: [
            { alimento_id: "ovo-inteiro", gramas: 150, papel: "gordura" },
            { alimento_id: "leite-desnatado", gramas: 200, papel: "proteina" },
            { alimento_id: "pao-frances", gramas: 50, papel: "carbo" },
            { alimento_id: "banana", gramas: 90, papel: "carbo" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.34,
          itens: [
            { alimento_id: "arroz-branco", gramas: 160, papel: "carbo" },
            { alimento_id: "feijao-carioca", gramas: 100, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 175, papel: "proteina" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 8, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.18,
          itens: [
            { alimento_id: "pao-frances", gramas: 50, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 100, papel: "proteina" },
            { alimento_id: "maca", gramas: 130, papel: "fixo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.26,
          itens: [
            { alimento_id: "batata-inglesa", gramas: 200, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 165, papel: "proteina" },
            { alimento_id: "ovo-inteiro", gramas: 50, papel: "gordura" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
          ],
        },
      ],
    },
    {
      nivel: "normal",
      titulo: "Alimentação Normal",
      subtitulo: "Equilíbrio entre comida simples e variedade",
      destaque: "Mais escolhida",
      resumo_alimentos: "Pão + queijo minas + ovos, iogurte com granola e pasta de amendoim, arroz, feijão, frango e patinho.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.23,
          itens: [
            { alimento_id: "pao-integral", gramas: 50, papel: "carbo" },
            { alimento_id: "queijo-minas", gramas: 35, papel: "gordura" },
            { alimento_id: "ovo-inteiro", gramas: 100, papel: "proteina" },
            { alimento_id: "mamao", gramas: 140, papel: "fixo" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.33,
          itens: [
            { alimento_id: "arroz-branco", gramas: 155, papel: "carbo" },
            { alimento_id: "feijao-carioca", gramas: 100, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 175, papel: "proteina" },
            { alimento_id: "brocolis", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 7, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.19,
          itens: [
            { alimento_id: "iogurte-proteico", gramas: 160, papel: "proteina" },
            { alimento_id: "granola", gramas: 30, papel: "carbo" },
            { alimento_id: "pasta-amendoim", gramas: 15, papel: "gordura" },
            { alimento_id: "banana", gramas: 90, papel: "carbo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.25,
          itens: [
            { alimento_id: "patinho", gramas: 155, papel: "proteina" },
            { alimento_id: "batata-doce", gramas: 170, papel: "carbo" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
          ],
        },
      ],
    },
    {
      nivel: "completa",
      titulo: "Alimentação Completa",
      subtitulo: "Alta proteína e densidade nutricional",
      destaque: "Ideal",
      resumo_alimentos: "Whey, iogurte proteico, aveia, frutas vermelhas, quinoa, tilápia/patinho, batata-doce e abacate.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.21,
          itens: [
            { alimento_id: "iogurte-proteico", gramas: 160, papel: "proteina" },
            { alimento_id: "aveia", gramas: 40, papel: "carbo" },
            { alimento_id: "morango", gramas: 120, papel: "fixo" },
            { alimento_id: "castanha-para", gramas: 12, papel: "gordura" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.31,
          itens: [
            { alimento_id: "quinoa-cozida", gramas: 150, papel: "carbo" },
            { alimento_id: "patinho", gramas: 165, papel: "proteina" },
            { alimento_id: "brocolis", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 8, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.17,
          itens: [
            { alimento_id: "whey-protein", gramas: 30, papel: "proteina" },
            { alimento_id: "banana", gramas: 90, papel: "carbo" },
            { alimento_id: "aveia", gramas: 25, papel: "carbo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.22,
          itens: [
            { alimento_id: "tilapia", gramas: 185, papel: "proteina" },
            { alimento_id: "batata-doce", gramas: 170, papel: "carbo" },
            { alimento_id: "legumes-salteados", gramas: 120, papel: "fixo" },
            { alimento_id: "abacate", gramas: 60, papel: "gordura" },
          ],
        },
        {
          id: "ceia", nome: "Ceia leve", horario: "22:00", peso_meta: 0.09,
          itens: [
            { alimento_id: "queijo-cottage", gramas: 100, papel: "proteina" },
            { alimento_id: "morango", gramas: 100, papel: "fixo" },
          ],
        },
      ],
    },
  ],

  manter: [
    {
      nivel: "simples",
      titulo: "Alimentação Simples",
      subtitulo: "Comida de casa, equilibrada e prática",
      destaque: "Básico",
      resumo_alimentos: "Ovos, pão, arroz, feijão, peito de frango, batata, banana e salada.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.22,
          itens: [
            { alimento_id: "ovo-inteiro", gramas: 100, papel: "gordura" },
            { alimento_id: "pao-frances", gramas: 60, papel: "carbo" },
            { alimento_id: "banana", gramas: 90, papel: "carbo" },
            { alimento_id: "leite-desnatado", gramas: 200, papel: "proteina" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.34,
          itens: [
            { alimento_id: "arroz-branco", gramas: 170, papel: "carbo" },
            { alimento_id: "feijao-carioca", gramas: 110, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 155, papel: "proteina" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 8, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.19,
          itens: [
            { alimento_id: "pao-frances", gramas: 50, papel: "carbo" },
            { alimento_id: "queijo-minas", gramas: 40, papel: "gordura" },
            { alimento_id: "peito-frango", gramas: 80, papel: "proteina" },
            { alimento_id: "maca", gramas: 130, papel: "fixo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.25,
          itens: [
            { alimento_id: "batata-inglesa", gramas: 200, papel: "carbo" },
            { alimento_id: "patinho", gramas: 145, papel: "proteina" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
          ],
        },
      ],
    },
    {
      nivel: "normal",
      titulo: "Alimentação Normal",
      subtitulo: "Mistura do básico com lanches gostosos",
      destaque: "Mais escolhida",
      resumo_alimentos: "Pão + queijo minas, iogurte com granola e pasta de amendoim, arroz, feijão, frango e patinho.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.23,
          itens: [
            { alimento_id: "pao-integral", gramas: 55, papel: "carbo" },
            { alimento_id: "queijo-minas", gramas: 40, papel: "gordura" },
            { alimento_id: "ovo-inteiro", gramas: 100, papel: "proteina" },
            { alimento_id: "mamao", gramas: 150, papel: "fixo" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.33,
          itens: [
            { alimento_id: "arroz-branco", gramas: 170, papel: "carbo" },
            { alimento_id: "feijao-carioca", gramas: 100, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 160, papel: "proteina" },
            { alimento_id: "brocolis", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 8, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.2,
          itens: [
            { alimento_id: "iogurte-natural", gramas: 170, papel: "proteina" },
            { alimento_id: "granola", gramas: 40, papel: "carbo" },
            { alimento_id: "pasta-amendoim", gramas: 18, papel: "gordura" },
            { alimento_id: "banana", gramas: 90, papel: "carbo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.24,
          itens: [
            { alimento_id: "patinho", gramas: 145, papel: "proteina" },
            { alimento_id: "batata-doce", gramas: 170, papel: "carbo" },
            { alimento_id: "salada-mista", gramas: 100, papel: "fixo" },
          ],
        },
      ],
    },
    {
      nivel: "completa",
      titulo: "Alimentação Completa",
      subtitulo: "Alimentos ideais para energia e saúde",
      destaque: "Ideal",
      resumo_alimentos: "Iogurte proteico, aveia, frutas vermelhas, arroz integral, salmão/frango, batata-doce e abacate.",
      refeicoes: [
        {
          id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.22,
          itens: [
            { alimento_id: "iogurte-proteico", gramas: 160, papel: "proteina" },
            { alimento_id: "aveia", gramas: 45, papel: "carbo" },
            { alimento_id: "morango", gramas: 120, papel: "fixo" },
            { alimento_id: "castanha-para", gramas: 15, papel: "gordura" },
          ],
        },
        {
          id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.32,
          itens: [
            { alimento_id: "arroz-integral", gramas: 170, papel: "carbo" },
            { alimento_id: "peito-frango", gramas: 160, papel: "proteina" },
            { alimento_id: "feijao-carioca", gramas: 90, papel: "carbo" },
            { alimento_id: "brocolis", gramas: 100, papel: "fixo" },
            { alimento_id: "azeite", gramas: 9, papel: "gordura" },
          ],
        },
        {
          id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.18,
          itens: [
            { alimento_id: "whey-protein", gramas: 30, papel: "proteina" },
            { alimento_id: "banana", gramas: 90, papel: "carbo" },
            { alimento_id: "aveia", gramas: 25, papel: "carbo" },
          ],
        },
        {
          id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.28,
          itens: [
            { alimento_id: "salmao", gramas: 140, papel: "proteina" },
            { alimento_id: "batata-doce", gramas: 190, papel: "carbo" },
            { alimento_id: "legumes-salteados", gramas: 120, papel: "fixo" },
          ],
        },
      ],
    },
  ],
};

function arredondarPorcao(gramas: number, minG = 5): number {
  const g = Math.max(minG, gramas);
  if (g <= 25) return Math.max(minG, Math.round(g));
  return Math.round(g / 5) * 5;
}

/**
 * Escala as gramas de um modelo pronto em 2 passadas rápidas (proteína → carbo/gordura → ajuste fino de calorias)
 * para que o cardápio já comece batendo 🟢 verde na meta científica exata do aluno.
 */
function escalarModelo(def: DefinicaoModelo, meta: MetaCientifica): ModeloProntoResumo {
  type ItemTemp = { refIdx: number; slot: SlotItem; gramas: number };
  const planos: ItemTemp[] = [];
  def.refeicoes.forEach((r, refIdx) => {
    r.itens.forEach((slot) => planos.push({ refIdx, slot, gramas: slot.gramas }));
  });

  const calcularTotais = () =>
    somarMacrosLivres(
      planos.map((it) => {
        const a = MAPA_ALIMENTOS.get(it.slot.alimento_id)!;
        return macrosDoItemLivre({
          gramas: it.gramas,
          kcal_100g: a.kcal_100g,
          proteina_100g: a.proteina_100g,
          carboidrato_100g: a.carboidrato_100g,
          gordura_100g: a.gordura_100g,
          fibra_100g: a.fibra_100g,
        });
      }),
    );

  // Passada 1: ajusta proteínas à meta de proteína
  const t0 = calcularTotais();
  if (t0.proteina_g > 0) {
    const fatorP = Math.max(0.55, Math.min(1.9, meta.proteina_g / t0.proteina_g));
    for (const it of planos) {
      if (it.slot.papel === "proteina") it.gramas = arredondarPorcao(it.gramas * fatorP, 20);
    }
  }

  // Passada 2: ajusta gorduras e carboidratos às metas respectivas
  const t1 = calcularTotais();
  if (t1.gordura_g > 0) {
    const fatorG = Math.max(0.45, Math.min(1.8, meta.gordura_g / t1.gordura_g));
    for (const it of planos) {
      if (it.slot.papel === "gordura") it.gramas = arredondarPorcao(it.gramas * fatorG, 5);
    }
  }
  const t2 = calcularTotais();
  if (t2.carboidrato_g > 0) {
    const fatorC = Math.max(0.45, Math.min(2.1, meta.carboidrato_g / t2.carboidrato_g));
    for (const it of planos) {
      if (it.slot.papel === "carbo") it.gramas = arredondarPorcao(it.gramas * fatorC, 20);
    }
  }

  // Passada 3: ajuste fino de calorias nos carboidratos se ainda fora de ±4%
  const t3 = calcularTotais();
  const diffKcal = meta.kcal_meta - t3.kcal;
  if (Math.abs(diffKcal) > meta.kcal_meta * 0.04) {
    const carbos = planos.filter((p) => p.slot.papel === "carbo");
    const kcalCarbos = carbos.reduce((acc, it) => {
      const a = MAPA_ALIMENTOS.get(it.slot.alimento_id)!;
      return acc + (a.kcal_100g * it.gramas) / 100;
    }, 0);
    if (kcalCarbos > 80) {
      const fatorFino = Math.max(0.5, Math.min(1.8, (kcalCarbos + diffKcal) / kcalCarbos));
      for (const it of carbos) {
        it.gramas = arredondarPorcao(it.gramas * fatorFino, 20);
      }
    }
  }

  const refeicoes: RefeicaoInterativa[] = def.refeicoes.map((r, refIdx) => {
    const itens: ItemRefeicaoLivre[] = planos
      .filter((p) => p.refIdx === refIdx)
      .map((p, idx) => criarItemDeAlimento(MAPA_ALIMENTOS.get(p.slot.alimento_id)!, p.gramas, `${def.nivel}-${r.id}-${idx}`));
    return {
      id: r.id,
      nome: r.nome,
      horario: r.horario,
      peso_meta: r.peso_meta,
      itens,
      concluida: false,
    };
  });

  const totais = somarMacrosLivres(refeicoes.flatMap((r) => r.itens.map(macrosDoItemLivre)));
  return {
    nivel: def.nivel,
    titulo: def.titulo,
    subtitulo: def.subtitulo,
    destaque: def.destaque,
    resumo_alimentos: def.resumo_alimentos,
    refeicoes,
    totais,
  };
}

export function gerarModelosParaObjetivo(objetivo: ObjetivoNutri, meta: MetaCientifica): ModeloProntoResumo[] {
  const lista = TEMPLATES[objetivo] ?? TEMPLATES.manter;
  return lista.map((def) => escalarModelo(def, meta));
}

export function criarRefeicoesVazias(): RefeicaoInterativa[] {
  return [
    { id: "cafe", nome: "Café da manhã", horario: "07:30", peso_meta: 0.22, itens: [], concluida: false },
    { id: "almoco", nome: "Almoço", horario: "12:30", peso_meta: 0.34, itens: [], concluida: false },
    { id: "lanche", nome: "Lanche da tarde", horario: "16:30", peso_meta: 0.18, itens: [], concluida: false },
    { id: "jantar", nome: "Jantar", horario: "20:00", peso_meta: 0.26, itens: [], concluida: false },
  ];
}
