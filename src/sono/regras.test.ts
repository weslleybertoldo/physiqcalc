import { describe, expect, it } from "vitest";
import {
  calcularResumoSono,
  classificarSono,
  deslocarData,
  formatarDuracaoSono,
  mesclarRegistrosSono,
  rotuloOrigem,
  serieUltimosDias,
} from "./regras";
import type { RegistroSono } from "./tipos";

const reg = (data_noite: string, minutos_dormidos: number, extra: Partial<RegistroSono> = {}): RegistroSono => ({
  data_noite,
  minutos_dormidos,
  qualidade: null,
  origem: "manual",
  dispositivo: null,
  passos_dia: null,
  atualizado_em: "2026-12-02T10:00:00.000Z",
  ...extra,
});

describe("src/sono/regras.ts", () => {
  it("formata durações de sono em horas e minutos legíveis", () => {
    expect(formatarDuracaoSono(450)).toBe("7h30");
    expect(formatarDuracaoSono(420)).toBe("7h");
    expect(formatarDuracaoSono(305)).toBe("5h05");
    expect(formatarDuracaoSono(45)).toBe("45 min");
  });

  it("classifica recuperação com semáforo científico (>=7h ótimo, 6h-6h59 atenção, <6h baixo)", () => {
    expect(classificarSono(480)).toBe("otimo");
    expect(classificarSono(420)).toBe("otimo");
    expect(classificarSono(419)).toBe("atencao");
    expect(classificarSono(360)).toBe("atencao");
    expect(classificarSono(359)).toBe("baixo");
  });

  it("calcula resumo (média de sono, noites na meta e média de passos)", () => {
    const r = calcularResumoSono([
      reg("2026-12-02", 480, { passos_dia: 9000 }),
      reg("2026-12-01", 420, { passos_dia: 7000 }),
      reg("2026-11-30", 360),
    ]);
    expect(r.noites).toBe(3);
    expect(r.media_minutos).toBe(420);
    expect(r.noites_na_meta).toBe(2);
    expect(r.media_passos).toBe(8000);
    expect(r.nivel).toBe("otimo");
  });

  it("gera série de 14 dias em ordem cronológica preenchendo dias vazios", () => {
    const s = serieUltimosDias([reg("2026-12-02", 450), reg("2026-11-30", 390)], 14, "2026-12-02");
    expect(s).toHaveLength(14);
    expect(s[0].data).toBe(deslocarData("2026-12-02", -13));
    expect(s[13].data).toBe("2026-12-02");
    expect(s[13].registro?.minutos_dormidos).toBe(450);
    expect(s[12].registro).toBeNull();
  });

  it("mescla registros locais e da nuvem mantendo a versão mais recente por data", () => {
    const merged = mesclarRegistrosSono(
      [reg("2026-12-02", 480, { atualizado_em: "2026-12-02T12:00:00.000Z" })],
      [
        reg("2026-12-02", 420, { atualizado_em: "2026-12-02T09:00:00.000Z" }),
        reg("2026-12-01", 450, { origem: "health_connect", dispositivo: "Samsung Health" }),
      ],
    );
    expect(merged).toHaveLength(2);
    expect(merged[0].data_noite).toBe("2026-12-02");
    expect(merged[0].minutos_dormidos).toBe(480);
    expect(rotuloOrigem(merged[1].origem, merged[1].dispositivo)).toBe("Samsung Health");
  });
});
