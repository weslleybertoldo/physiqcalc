import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BASE_CIENTIFICA_CURADA,
  buscarPubMed,
  montarQueryPubMed,
  selecionarBaseCurada,
  validarReferenciasEscolhidas,
} from "../../api/_ciencia";
import {
  extrairJsonDaResposta,
  processarPedidoIa,
  sanitizarSnapshot,
  situacaoElegivelParaIa,
} from "../../api/_ia-nucleo";
import {
  calcularAdesaoRotinas,
  calcularDetalhesRotinas,
  calcularEvolucaoCargas,
  calcularVolumeSemanalMusculos,
  montarSnapshotAnonimizado,
  podeUsarPhysiqIa,
  resumirEvolucaoCorporal,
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

  it("inclui grade semanal, treinos pulados, catálogo de exercícios, rotinas detalhadas e refeições prescritas no snapshot", () => {
    const hoje = new Date().toISOString().slice(0, 10);
    const rotinasDet = calcularDetalhesRotinas(
      [
        { id: "r1", nome: "Creatina 5g", tipo: "suplemento", horario: "08:00", dias_semana: [1, 2, 3, 4, 5, 6, 7], arquivada_em: null },
        { id: "r2", nome: "Arquivada", tipo: "habito", horario: null, dias_semana: [1, 2, 3], arquivada_em: "2026-10-01" },
      ],
      [{ rotina_id: "r1", dia: hoje }],
      hoje,
      14,
    );
    expect(rotinasDet).toHaveLength(1);
    expect(rotinasDet[0].rotina).toBe("Creatina 5g");
    expect(rotinasDet[0].feitas_14d).toBe(1);
    expect(rotinasDet[0].esperado_14d).toBe(14);

    const snap = montarSnapshotAnonimizado("u-completo", null, null, {
      datasTreinosConcluidos: [hoje],
      diasSemanaPlanejados: [1, 5],
      gradeSemanal: [
        { diaIdx: 1, treinos: ["Peito e Tríceps"], exercicios: ["Supino Reto", "Crucifixo"] },
        { diaIdx: 5, treinos: ["Perna"], exercicios: ["Agachamento Livre", "Mesa Flexora", "Stiff"] },
      ],
      catalogoExercicios: {
        "Posterior de Coxa": ["Flexão Nórdica", "Cadeira Flexora", "Mesa Flexora", "Stiff"],
      },
      rotinasDetalhes: rotinasDet,
      refeicoesPrescritasHoje: [
        {
          refeicao: "Almoço",
          horario: "12:30",
          kcal: 620,
          proteina_g: 48,
          itens: ["Frango grelhado (150g)", "Arroz integral (150g)"],
          origem: "prescrita",
        },
      ],
    });

    expect(snap.grade_semanal?.map((g) => g.dia)).toEqual(["Segunda", "Sexta"]);
    expect(snap.grade_semanal?.[1].treinos).toEqual(["Perna"]);
    expect(snap.treinos_pulados_30d?.some((t) => t.treino === "Perna" && t.dia === "Sexta" && t.faltas > 0)).toBe(true);
    expect(snap.catalogo_exercicios?.["Posterior de Coxa"]).toContain("Flexão Nórdica");
    expect(snap.rotinas_detalhes?.[0].rotina).toBe("Creatina 5g");
    expect(snap.refeicoes_hoje?.[0].refeicao).toBe("Almoço");

    const limpo = sanitizarSnapshot(snap) as Record<string, unknown>;
    expect(Array.isArray(limpo.grade_semanal)).toBe(true);
    expect(Array.isArray(limpo.treinos_pulados_30d)).toBe(true);
    expect(limpo.catalogo_exercicios).toEqual({
      "Posterior de Coxa": ["Flexão Nórdica", "Cadeira Flexora", "Mesa Flexora", "Stiff"],
    });
    expect(Array.isArray(limpo.rotinas_detalhes)).toBe(true);
    expect(Array.isArray(limpo.refeicoes_hoje)).toBe(true);
  });
});

describe("Base científica curada + PubMed anti-alucinação", () => {
  it("seleciona estudos reais pertinentes para posterior de coxa, creatina, sono/testosterona e corrida", () => {
    const post = selecionarBaseCurada("Qual melhor exercício para posterior de coxa? Flexão nórdica ativa mais bíceps femoral?");
    expect(post.some((r) => r.id === "maeo-2021-isquiotibiais" || r.id === "vandyk-2019-nordica")).toBe(true);

    const testo = selecionarBaseCurada("Dormir pouco derruba minha testosterona?");
    expect(testo.some((r) => r.id === "leproult-2011-sono-testosterona")).toBe(true);

    const corrida = selecionarBaseCurada("Como melhorar minha corrida usando zona 2?");
    expect(corrida.some((r) => r.id === "seiler-2010-corrida-polarizada")).toBe(true);

    expect(BASE_CIENTIFICA_CURADA.every((r) => r.url.startsWith("https://pubmed.ncbi.nlm.nih.gov/"))).toBe(true);
  });

  it("monta query do PubMed somente para perguntas técnicas e parseia retorno oficial", async () => {
    expect(montarQueryPubMed("Qual melhor exercício para posterior de coxa?")).toContain("hamstrings");
    expect(montarQueryPubMed("Qual meu treino de segunda?")).toBeNull();

    const fetchMock = (async (url: string) => {
      if (url.includes("esearch.fcgi")) {
        return new Response(JSON.stringify({ esearchresult: { idlist: ["33009197"] } }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          result: {
            "33009197": {
              uid: "33009197",
              title: "Greater Hamstrings Muscle Hypertrophy but Similar Damage Protection after Training at Long versus Short Muscle Lengths.",
              pubdate: "2021 Apr 1",
              source: "Med Sci Sports Exerc",
              authors: [{ name: "Maeo S" }, { name: "Huang M" }],
            },
          },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const artigos = await buscarPubMed("Qual melhor exercício para posterior de coxa?", fetchMock);
    expect(artigos).toHaveLength(1);
    expect(artigos[0].url).toBe("https://pubmed.ncbi.nlm.nih.gov/33009197/");
    expect(artigos[0].citacao).toContain("Maeo S et al. (2021)");
    expect(artigos[0].fonte).toBe("pubmed");
  });

  it("rejeita citações inventadas que não estejam nas referências candidatas reais", () => {
    const candidatas = selecionarBaseCurada("Qual melhor exercício para posterior de coxa?");
    const validas = validarReferenciasEscolhidas(
      [candidatas[0].id, "estudo-inventado-2099", { citacao: "Autor Falso (2025)", url: "https://fake.example" }],
      candidatas,
    );
    expect(validas).toHaveLength(1);
    expect(validas[0].url).toBe(candidatas[0].url);
  });

  it("calcula volume semanal por grupo muscular e resume evolução corporal/medidas sem PII", () => {
    const hoje = "2026-12-04";
    const series = [
      ...Array.from({ length: 12 }, () => ({ exercicio: "Supino Reto", data_treino: "2026-12-02", peso: 60, grupo_muscular: "Peito" })),
      ...Array.from({ length: 4 }, () => ({ exercicio: "Mesa Flexora", data_treino: "2026-12-03", peso: 40, grupo_muscular: "Posterior de Coxa" })),
    ];
    const vol = calcularVolumeSemanalMusculos(series, hoje);
    expect(vol.find((v) => v.musculo === "Peito")).toMatchObject({ series_7d: 12, status: "ideal" });
    expect(vol.find((v) => v.musculo === "Posterior de Coxa")).toMatchObject({ series_7d: 4, status: "baixo" });

    const av1 = {
      id: "t:1", idOriginal: "1", origem: "treino" as const, data: "2026-11-01", criadoEm: null, metodo: "bioimpedancia" as const,
      titulo: "Bioimpedância", tipo: "Bioimpedância", autor: { id: null, nome: "Personal", papel: "personal" as const },
      sexo: "M" as const, idade: 30, peso: 84, altura: 178, gordura: 19.5, massaGorda: 16.4, massaMagra: 67.6,
      massaMuscular: null, agua: null, visceral: null, imc: 26.5, classificacaoImc: null, tmb: null, dobras: [],
      medidas: { medida_cintura: 88, medida_braco_d: 37 }, observacao: null,
    };
    const av2 = {
      ...av1, id: "t:2", idOriginal: "2", data: "2026-12-01", peso: 83.2, gordura: 17.8, massaGorda: 14.8, massaMagra: 68.4,
      medidas: { medida_cintura: 85.5, medida_braco_d: 37.8 },
    };
    const evo = resumirEvolucaoCorporal([av1, av2], null);
    expect(evo?.peso_kg).toBe(83.2);
    expect(evo?.gordura_pct).toBe(17.8);
    expect(evo?.medidas_atuais?.["Cintura"]).toBe(85.5);
    expect(evo?.variacao?.cintura_cm).toBe(-2.5);
    expect(evo?.variacao?.massa_magra_kg).toBe(0.8);

    const snap = montarSnapshotAnonimizado("u-personal", null, null, {
      seriesUltimos30d: series,
      equipamentosAcademia: ["Halteres", "Barra", "Polia"],
      evolucaoCorporal: evo,
    });
    const limpo = sanitizarSnapshot(snap) as Record<string, unknown>;
    expect(limpo.equipamentos_academia).toEqual(["Halteres", "Barra", "Polia"]);
    expect(Array.isArray(limpo.volume_semanal_musculos)).toBe(true);
    expect((limpo.evolucao_corporal as Record<string, unknown>)?.peso_kg).toBe(83.2);
  });
});
