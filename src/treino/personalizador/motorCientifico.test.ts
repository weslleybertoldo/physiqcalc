import { describe, expect, it } from "vitest";
import { planoDeEscrita } from "@/app-aluno/sozinho/regras";
import { mapaSeriesPadrao } from "@/lib/seriesPadrao";
import { calcularVolumeSemanaAtiva } from "../volumeSemanaAtiva";
import { CATALOGO_FALLBACK } from "./catalogoFallback";
import {
  CONFIG_PADRAO_PERSONALIZADOR,
  converterParaTreinoPronto,
  descreverDivisaoCalculada,
  gerarTreinoPersonalizado,
  proximoNivelRegiao,
  seriesAlvoRegiao,
} from "./motorCientifico";
import type { ConfigPersonalizador, DiaSemana } from "./tipos";

describe("Personalizador científico de treino (Fase 2)", () => {
  it("alterna os 4 níveis na ordem normal → enfase → leve → remover → normal", () => {
    expect(proximoNivelRegiao("normal")).toBe("enfase");
    expect(proximoNivelRegiao("enfase")).toBe("leve");
    expect(proximoNivelRegiao("leve")).toBe("remover");
    expect(proximoNivelRegiao("remover")).toBe("normal");
  });

  it("respeita 0 exercícios quando região está em Remover e prioriza Ênfase acima de Normal e Leve", () => {
    const cfg: ConfigPersonalizador = {
      ...CONFIG_PADRAO_PERSONALIZADOR,
      dias: ["SEG", "QUA", "SEX", "SAB"],
      regioes: {
        ...CONFIG_PADRAO_PERSONALIZADOR.regioes,
        peitoral: "enfase",
        ombros: "enfase",
        panturrilha: "leve",
        abdomen: "remover",
      },
      alongamento: "normal",
    };

    const gerado = gerarTreinoPersonalizado(cfg, CATALOGO_FALLBACK);
    expect(gerado.dias).toHaveLength(4);
    expect(gerado.dias.map((d) => d.dia)).toEqual(["SEG", "QUA", "SEX", "SAB"]);

    const todosEx = gerado.dias.flatMap((d) => d.exercicios);
    // Abdômen removido → 0 exercícios de abdômen
    expect(todosEx.filter((e) => e.regiao === "abdomen")).toHaveLength(0);
    // Peitoral em Ênfase tem mais séries que Panturrilha em Leve
    const volPeito = gerado.volumes.find((v) => v.id === "peitoral")!;
    const volPant = gerado.volumes.find((v) => v.id === "panturrilha")!;
    const volAbd = gerado.volumes.find((v) => v.id === "abdomen")!;
    expect(volAbd.seriesSemana).toBe(0);
    expect(volPeito.seriesSemana).toBeGreaterThan(volPant.seriesSemana);
    expect(volPeito.seriesSemana).toBeGreaterThanOrEqual(12);
    // Alongamento Normal → 2 exercícios por dia
    for (const d of gerado.dias) {
      expect(d.exercicios.filter((e) => e.regiao === "alongamento")).toHaveLength(2);
    }
  });

  it("Alongamento e mobilidade respeita os 4 níveis (remover=0, leve=1, normal=2, enfase=3 por sessão)", () => {
    const esperado = [
      ["remover", 0],
      ["leve", 1],
      ["normal", 2],
      ["enfase", 3],
    ] as const;
    for (const [nivel, qtd] of esperado) {
      const g = gerarTreinoPersonalizado({ ...CONFIG_PADRAO_PERSONALIZADOR, alongamento: nivel }, CATALOGO_FALLBACK);
      expect(g.alongamento.exerciciosPorSessao).toBe(qtd);
      for (const d of g.dias) {
        expect(d.exercicios.filter((e) => e.regiao === "alongamento")).toHaveLength(qtd);
      }
    }
  });

  it("gera divisão coerente de 1 a 7 dias e se adapta quando só superiores ficam ativos", () => {
    const combinacoes: DiaSemana[][] = [
      ["SEG"],
      ["SEG", "QUI"],
      ["SEG", "QUA", "SEX"],
      ["SEG", "TER", "QUA"],
      ["SEG", "TER", "QUI", "SEX"],
      ["SEG", "TER", "QUA", "QUI", "SEX"],
      ["SEG", "TER", "QUA", "QUI", "SEX", "SAB"],
      ["SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM"],
    ];
    for (const dias of combinacoes) {
      const g = gerarTreinoPersonalizado({ ...CONFIG_PADRAO_PERSONALIZADOR, dias }, CATALOGO_FALLBACK);
      expect(g.dias).toHaveLength(dias.length);
      for (const d of g.dias) {
        expect(d.exercicios.length).toBeGreaterThan(0);
        // Sem exercícios duplicados no mesmo dia
        const ids = d.exercicios.map((e) => e.exercicio_id);
        expect(new Set(ids).size).toBe(ids.length);
      }
    }

    // Só superiores (pernas removidas) → nenhum dia vazio e zero exercícios de perna
    const soSup: ConfigPersonalizador = {
      ...CONFIG_PADRAO_PERSONALIZADOR,
      dias: ["SEG", "QUA", "SEX"],
      regioes: {
        peitoral: "enfase",
        ombros: "normal",
        costas: "normal",
        biceps_triceps: "normal",
        quadriceps: "remover",
        gluteo_posterior: "remover",
        panturrilha: "remover",
        abdomen: "remover",
      },
    };
    const gSup = gerarTreinoPersonalizado(soSup, CATALOGO_FALLBACK);
    expect(gSup.dias.every((d) => d.exercicios.length >= 4)).toBe(true);
    expect(gSup.dias.flatMap((d) => d.exercicios).filter((e) => e.regiao === "quadriceps" || e.regiao === "gluteo_posterior")).toHaveLength(0);
  });

  it("bloqueia geração quando nenhum dia está marcado ou tudo está removido", () => {
    expect(descreverDivisaoCalculada({ ...CONFIG_PADRAO_PERSONALIZADOR, dias: [] }).podeGerar).toBe(false);
    expect(
      descreverDivisaoCalculada({
        ...CONFIG_PADRAO_PERSONALIZADOR,
        regioes: {
          peitoral: "remover",
          ombros: "remover",
          costas: "remover",
          quadriceps: "remover",
          gluteo_posterior: "remover",
          biceps_triceps: "remover",
          panturrilha: "remover",
          abdomen: "remover",
        },
        alongamento: "remover",
      }).podeGerar,
    ).toBe(false);
  });

  it("converte para TreinoPronto e gera operações válidas para PowerSync via planoDeEscrita", () => {
    const gerado = gerarTreinoPersonalizado(CONFIG_PADRAO_PERSONALIZADOR, CATALOGO_FALLBACK);
    const pronto = converterParaTreinoPronto(gerado);
    expect(pronto.grupos).toHaveLength(4);
    let seq = 0;
    const { operacoes, grupos } = planoDeEscrita(pronto, "u-1", [{ id: "sem-antiga" }], {
      novoId: () => `id-${++seq}`,
      agora: "2026-12-02T14:00:00Z",
    });
    expect(grupos).toHaveLength(4);
    expect(operacoes.some((op) => op.sql.includes("DELETE FROM tb_semana_treinos"))).toBe(true);
    expect(operacoes.filter((op) => op.sql.includes("INSERT INTO tb_grupos_treino_usuario"))).toHaveLength(4);
    expect(operacoes.filter((op) => op.sql.includes("INSERT INTO tb_semana_treinos"))).toHaveLength(4);
    expect(seriesAlvoRegiao("peitoral", "enfase", "avancado")).toBeGreaterThan(seriesAlvoRegiao("peitoral", "enfase", "iniciante"));
  });

  it("preserva TODAS as ênfases em superiores (peitoral, costas, ombros e braços) >= 14 sér./sem e casa com o Volume semanal científico", () => {
    for (const duracao of [45, 60, 75] as const) {
      for (const experiencia of ["iniciante", "intermediario", "avancado"] as const) {
        const cfg: ConfigPersonalizador = {
          ...CONFIG_PADRAO_PERSONALIZADOR,
          dias: ["SEG", "TER", "QUI", "SEX"],
          duracao,
          experiencia,
          regioes: {
            ...CONFIG_PADRAO_PERSONALIZADOR.regioes,
            peitoral: "enfase",
            costas: "enfase",
            ombros: "enfase",
            biceps_triceps: "enfase",
          },
        };
        const gerado = gerarTreinoPersonalizado(cfg, CATALOGO_FALLBACK);
        for (const id of ["peitoral", "costas", "ombros", "biceps_triceps"] as const) {
          const vol = gerado.volumes.find((v) => v.id === id)!;
          expect(vol.seriesSemana, `${id} (dur=${duracao}, exp=${experiencia})`).toBeGreaterThanOrEqual(14);
        }
        // Regiões normais nunca caem para faixa leve (< 6 séries)
        for (const id of ["quadriceps", "gluteo_posterior"] as const) {
          const vol = gerado.volumes.find((v) => v.id === id)!;
          expect(vol.seriesSemana, `${id} (dur=${duracao}, exp=${experiencia})`).toBeGreaterThanOrEqual(6);
        }
      }
    }

    // Validação ponta a ponta: volume gerado bate 100% com calcularVolumeSemanaAtiva (folha da aba Treino)
    const gerado = gerarTreinoPersonalizado(
      {
        ...CONFIG_PADRAO_PERSONALIZADOR,
        dias: ["SEG", "TER", "QUI", "SEX"],
        duracao: 60,
        experiencia: "intermediario",
        regioes: {
          ...CONFIG_PADRAO_PERSONALIZADOR.regioes,
          peitoral: "enfase",
          costas: "enfase",
          ombros: "enfase",
          biceps_triceps: "enfase",
        },
      },
      CATALOGO_FALLBACK,
    );
    const padroes: Array<{ grupo_id: string | null; grupo_usuario_id: string | null; exercicio_id: string | null; exercicio_usuario_id: string | null; num_series: number }> = [];
    const diasSlots = gerado.dias.map((d, idx) => {
      const gid = `g-${idx}`;
      for (const e of d.exercicios) {
        padroes.push({ grupo_id: null, grupo_usuario_id: gid, exercicio_id: e.exercicio_id, exercicio_usuario_id: null, num_series: e.series });
      }
      return [
        {
          slot_idx: 0,
          grupo: { id: gid, nome: d.nome },
          grupoPessoal: true,
          overrideVazio: false,
          source: "semana" as const,
          exercicios: d.exercicios.map((e, ordem) => ({
            exercicio_id: e.exercicio_id,
            ordem,
            tb_exercicios: {
              id: e.exercicio_id,
              nome: e.nome,
              grupo_muscular: e.grupo_muscular,
              emoji: "",
              tipo: e.tipo ?? "musculacao",
              imagem_url: e.imagem_url ?? null,
              subgrupo: e.subgrupo ?? null,
              dica: null,
            },
          })),
        },
      ];
    });
    const resumoAtivo = calcularVolumeSemanaAtiva(diasSlots, mapaSeriesPadrao(padroes), 3);
    for (const id of ["peitoral", "costas", "ombros", "biceps_triceps"] as const) {
      const r = resumoAtivo.regioes.find((x) => x.id === id)!;
      expect(r.nivel, `${id} na folha Volume semanal`).toBe("enfase");
      expect(r.seriesSemana).toBeGreaterThanOrEqual(14);
    }
  });

  it("nunca esmaga região Normal (ex.: ombros) para 4 séries quando outras regiões do mesmo dia estão em Ênfase", () => {
    const cfg: ConfigPersonalizador = {
      ...CONFIG_PADRAO_PERSONALIZADOR,
      dias: ["SEG", "TER", "QUI", "SEX"],
      duracao: 60,
      experiencia: "intermediario",
      regioes: {
        ...CONFIG_PADRAO_PERSONALIZADOR.regioes,
        peitoral: "enfase",
        costas: "enfase",
        biceps_triceps: "enfase",
        ombros: "normal",
      },
    };
    const gerado = gerarTreinoPersonalizado(cfg, CATALOGO_FALLBACK);
    expect(gerado.volumes.find((v) => v.id === "peitoral")!.seriesSemana).toBeGreaterThanOrEqual(14);
    expect(gerado.volumes.find((v) => v.id === "costas")!.seriesSemana).toBeGreaterThanOrEqual(14);
    expect(gerado.volumes.find((v) => v.id === "biceps_triceps")!.seriesSemana).toBeGreaterThanOrEqual(14);
    expect(gerado.volumes.find((v) => v.id === "ombros")!.seriesSemana).toBeGreaterThanOrEqual(6);
  });
});
