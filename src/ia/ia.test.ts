import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extrairJsonDaResposta,
  processarPedidoIa,
  sanitizarSnapshot,
  situacaoElegivelParaIa,
} from "../../api/_ia-nucleo";
import {
  calcularAdesaoRotinas,
  calcularEvolucaoCargas,
  montarSnapshotAnonimizado,
  podeUsarPhysiqIa,
} from "./regras";

describe("Physiq IA — sanitização LGPD, dados reais, parser JSON e guardas de plano", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("remove todos os campos PII, oculta e-mails/CPFs e preserva o nome dos alimentos (chave alimento)", () => {
    const bruto = {
      nome: "João Silva",
      email: "joao@teste.com",
      cpf: "123.456.789-00",
      user_id: "uuid-secreto",
      objetivo: "Perder peso",
      peso_atual_kg: 84.2,
      nota_livre: "meu email e fulano@gmail.com e cpf 123.456.789-00",
      top_alimentos_caloricos: [{ alimento: "Queijo prato", kcal: 360, gordura_g: 29, refeicao: "Café da manhã" }],
    };
    const limpo = sanitizarSnapshot(bruto) as Record<string, unknown>;
    expect(limpo).not.toHaveProperty("nome");
    expect(limpo).not.toHaveProperty("email");
    expect(limpo).not.toHaveProperty("cpf");
    expect(limpo).not.toHaveProperty("user_id");
    expect(limpo.objetivo).toBe("Perder peso");
    expect(limpo.peso_atual_kg).toBe(84.2);
    expect(limpo.nota_livre).toBe("[ocultado]");
    expect(limpo.top_alimentos_caloricos).toEqual([
      { alimento: "Queijo prato", kcal: 360, gordura_g: 29, refeicao: "Café da manhã" },
    ]);
  });

  it("extrai JSON estruturado mesmo quando o modelo envolve em bloco markdown", () => {
    const raw = '```json\n{"titulo":"Análise","resposta":"Tudo certo","troca_sugerida":null}\n```';
    const parsed = extrairJsonDaResposta(raw);
    expect(parsed).toEqual({ titulo: "Análise", resposta: "Tudo certo", troca_sugerida: null });
  });

  it("libera Physiq IA apenas para Treino + Alimentação, alunos com 2 módulos ou master (front e servidor)", () => {
    expect(podeUsarPhysiqIa(null)).toBe(false);
    expect(situacaoElegivelParaIa(null)).toBe(false);

    const master = { master: true, modulos_aluno: [], matriculas: [] };
    expect(podeUsarPhysiqIa(master as never)).toBe(true);
    expect(situacaoElegivelParaIa(master)).toBe(true);

    const soTreino = {
      master: false,
      modulos_aluno: ["treino"],
      matriculas: [{ app: true, ativo: true, app_plano: "app_treino", modulos: ["treino"] }],
    };
    expect(podeUsarPhysiqIa(soTreino as never)).toBe(false);
    expect(situacaoElegivelParaIa(soTreino)).toBe(false);

    const completo = {
      master: false,
      modulos_aluno: ["treino", "nutricao"],
      matriculas: [{ app: true, ativo: true, app_plano: "app_treino_alimentacao", modulos: ["treino", "nutricao"] }],
    };
    expect(podeUsarPhysiqIa(completo as never)).toBe(true);
    expect(situacaoElegivelParaIa(completo)).toBe(true);
  });

  it("rejeita com HTTP 403 plano_necessario no servidor quando conta não tem plano Treino + Alimentação", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const s = String(url);
      if (s.includes("/auth/v1/user")) {
        return new Response(JSON.stringify({ id: "uid-so-treino" }), { status: 200 });
      }
      if (s.includes("/rest/v1/rpc/minha_situacao")) {
        return new Response(
          JSON.stringify({
            master: false,
            modulos_aluno: ["treino"],
            matriculas: [{ app: true, ativo: true, modulos: ["treino"] }],
          }),
          { status: 200 },
        );
      }
      throw new Error(`Fetch inesperado: ${s}`);
    });

    const out = await processarPedidoIa({
      jwt: "jwt-valido-com-mais-de-vinte-caracteres",
      schema: "public",
      corpo: { acao: "chat", pergunta: "Como melhorar meu treino?" },
      cfg: {
        supabaseUrl: "https://teste.supabase.co",
        supabaseAnonKey: "anon-key-teste",
        nvidiaKeys: ["nvapi-chave-teste-123456"],
        nvidiaModel: "nvidia/nemotron-3-ultra-550b-a55b",
      },
    });

    expect(out.status).toBe(403);
    expect(out.body).toEqual({ ok: false, erro: "plano_necessario" });
  });

  it("calcula evolução real de cargas (subiu, estagnado e caiu) e adesão às rotinas", () => {
    const cargas = calcularEvolucaoCargas([
      { exercicio: "Supino Reto", data_treino: "2026-11-10", peso: 60 },
      { exercicio: "Supino Reto", data_treino: "2026-11-24", peso: 66 },
      { exercicio: "Agachamento Livre", data_treino: "2026-11-11", peso: 80 },
      { exercicio: "Agachamento Livre", data_treino: "2026-11-25", peso: 80 },
      { exercicio: "Remada Curvada", data_treino: "2026-11-12", peso: 50 },
      { exercicio: "Remada Curvada", data_treino: "2026-11-26", peso: 45 },
      { exercicio: "Só 1 dia", data_treino: "2026-11-26", peso: 30 },
    ]);
    expect(cargas).toEqual(
      expect.arrayContaining([
        { exercicio: "Supino Reto", carga_anterior_kg: 60, carga_atual_kg: 66, status: "subiu" },
        { exercicio: "Agachamento Livre", carga_anterior_kg: 80, carga_atual_kg: 80, status: "estagnado" },
        { exercicio: "Remada Curvada", carga_anterior_kg: 50, carga_atual_kg: 45, status: "caiu" },
      ]),
    );
    expect(cargas).toHaveLength(3);

    expect(calcularAdesaoRotinas(2, 21, 14)).toBe(75);
    expect(calcularAdesaoRotinas(0, 0, 14)).toBeNull();
  });

  it("monta snapshot com treinos concluídos, mapa 30 dias, faltas, cargas e rotinas reais", () => {
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const snap = montarSnapshotAnonimizado("uid-snap-teste", null, null, {
      datasTreinosConcluidos: [hoje],
      diasSemanaPlanejados: [1, 3, 5],
      seriesUltimos30d: [
        { exercicio: "Supino Inclinado", data_treino: "2026-11-15", peso: 22 },
        { exercicio: "Supino Inclinado", data_treino: hoje, peso: 26 },
      ],
      rotinasAdesaoPct: 86,
    });
    expect(snap.treinos_feitos_mes).toBe(1);
    expect(snap.treinos_meta_mes).toBe(12);
    expect(snap.rotinas_adesao_pct).toBe(86);
    expect(snap.evolucao_cargas).toEqual([
      { exercicio: "Supino Inclinado", carga_anterior_kg: 22, carga_atual_kg: 26, status: "subiu" },
    ]);
    expect(snap.mapa_30_dias.find((d) => d.dia === hoje)?.treino).toBe(true);
    expect(Object.keys(snap.faltas_por_dia_semana).length).toBeGreaterThan(0);
  });
});
