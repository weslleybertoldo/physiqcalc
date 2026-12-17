import { describe, expect, it } from "vitest";
import { calcularIdadeNascimento, formatarNascimentoBR, normalizarNascimentoISO } from "./nascimento";

describe("nascimento", () => {
  it("normaliza e formata data de nascimento válida", () => {
    expect(normalizarNascimentoISO("1997-05-18")).toBe("1997-05-18");
    expect(normalizarNascimentoISO("1997-05-18T00:00:00Z")).toBe("1997-05-18");
    expect(normalizarNascimentoISO("2026-02-31")).toBeNull();
    expect(normalizarNascimentoISO("invalida")).toBeNull();
    expect(formatarNascimentoBR("1997-05-18")).toBe("18/05/1997");
  });

  it("calcula idade exata considerando aniversário antes e depois da data atual", () => {
    expect(calcularIdadeNascimento("1997-05-18", "2026-12-16")).toBe(29);
    expect(calcularIdadeNascimento("1997-05-18", "2026-05-17")).toBe(28);
    expect(calcularIdadeNascimento("1997-05-18", "2026-05-18")).toBe(29);
    expect(calcularIdadeNascimento(null, "2026-12-16")).toBeNull();
  });
});
