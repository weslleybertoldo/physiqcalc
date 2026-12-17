import { describe, expect, it } from "vitest";
import { mapaSeriesPadrao } from "@/lib/seriesPadrao";
import type { DiaSlot } from "./tipos";
import { calcularVolumeSemanaAtiva } from "./volumeSemanaAtiva";

function ex(id: string, nome: string, grupo_muscular: string) {
  return {
    exercicio_id: id,
    ordem: 0,
    tb_exercicios: { id, nome, grupo_muscular, emoji: "", tipo: "musculacao", imagem_url: null, subgrupo: null, dica: null },
  };
}

function slot(grupoId: string, nome: string, exercicios: ReturnType<typeof ex>[], grupoPessoal = false): DiaSlot {
  return {
    slot_idx: 0,
    grupo: { id: grupoId, nome },
    grupoPessoal,
    exercicios,
    overrideVazio: false,
    source: "semana",
  };
}

describe("calcularVolumeSemanaAtiva", () => {
  it("retorna SEM TREINO quando a semana não tem exercícios", () => {
    const r = calcularVolumeSemanaAtiva([[], [], [], [], [], [], []], new Map(), 3);
    expect(r.selo).toBe("SEM TREINO");
    expect(r.totalSeries).toBe(0);
    expect(r.regioes).toEqual([]);
    expect(r.diasComTreino).toBe(0);
  });

  it("soma séries por região respeitando seriesPadrao por exercício e alongamento separado", () => {
    const mapa = mapaSeriesPadrao([
      { grupo_id: "g1", grupo_usuario_id: null, exercicio_id: "e1", exercicio_usuario_id: null, num_series: 4 },
    ]);
    const diaA = [
      slot("g1", "Superior A", [
        ex("e1", "Supino reto", "Peitoral"), // 4 séries
        ex("e2", "Crucifixo", "Peitoral"), // 3 séries (padrão)
        ex("e3", "Elevação lateral", "Deltóide"), // 3 séries
        ex("e4", "Alongamento peitoral", "Alongamento"), // 3 séries alongamento
      ]),
    ];
    const diaB = [
      slot("g2", "Superior B", [
        ex("e5", "Supino inclinado", "Peitoral"), // 3 séries
        ex("e6", "Crossover", "Peitoral"), // 4? não, padrão 3 -> Peitoral total = 4+3+3+3 = 13 (normal)
        ex("e7", "Supino declinado", "Peitoral"), // +3 = 16 (ênfase!)
        ex("e8", "Remada curvada", "Dorsal / Rombóide"), // 3 séries (leve)
        ex("e9", "Agachamento", "Quadríceps / Glúteo"), // 3 séries
        ex("e10", "Leg press", "Quadríceps"), // 3 séries -> total 6 (normal)
      ]),
    ];

    const r = calcularVolumeSemanaAtiva([diaA, [], diaB, [], [], [], []], mapa, 3);
    expect(r.diasComTreino).toBe(2);
    expect(r.selo).toBe("EQUILIBRADO");
    expect(r.alongamentoExercicios).toBe(1);
    expect(r.alongamentoSeries).toBe(3);

    const peito = r.regioes.find((x) => x.id === "peitoral");
    expect(peito).toEqual({ id: "peitoral", nome: "Peitoral", seriesSemana: 16, nivel: "enfase" });

    const quad = r.regioes.find((x) => x.id === "quadriceps");
    expect(quad).toEqual({ id: "quadriceps", nome: "Quadríceps", seriesSemana: 6, nivel: "normal" });

    const costas = r.regioes.find((x) => x.id === "costas");
    expect(costas).toEqual({ id: "costas", nome: "Costas", seriesSemana: 3, nivel: "leve" });
  });

  it("marca VOLUME ALTO quando alguma região passa do limite recuperável", () => {
    const muitosPeito = Array.from({ length: 8 }, (_, i) => ex(`p${i}`, `Peito ${i}`, "Peitoral")); // 8 * 3 = 24 > 22
    const r = calcularVolumeSemanaAtiva([[slot("g1", "Peito", muitosPeito)], [], [], [], [], [], []], new Map(), 3);
    expect(r.selo).toBe("VOLUME ALTO");
    expect(r.regioes[0].seriesSemana).toBe(24);
  });
});
