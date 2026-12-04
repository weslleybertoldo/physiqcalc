import { describe, expect, it } from "vitest";
import {
  AVISO_SEM_REEMBOLSO,
  htmlEmailConsultoria,
  inicioRespeitaProximoDiaUtil,
  lerReferenciaConsultoria,
  primeiroDiaUtilApos,
  reagendamentoDentroDaJanela,
  referenciaConsultoria,
  textoEmailConsultoria,
  validarQuantidadeCreditos,
} from "../../supabase-principal/functions/_shared/consultoria-regras";

describe("consultoria-regras (Bloco 3)", () => {
  it("calcula corretamente o próximo dia útil (sexta/sábado/domingo → segunda)", () => {
    // 2026-12-07 é segunda-feira
    expect(primeiroDiaUtilApos("2026-12-07")).toBe("2026-12-08"); // seg → ter
    expect(primeiroDiaUtilApos("2026-12-08")).toBe("2026-12-09"); // ter → qua
    expect(primeiroDiaUtilApos("2026-12-09")).toBe("2026-12-10"); // qua → qui
    expect(primeiroDiaUtilApos("2026-12-10")).toBe("2026-12-11"); // qui → sex
    expect(primeiroDiaUtilApos("2026-12-11")).toBe("2026-12-14"); // sex → seg
    expect(primeiroDiaUtilApos("2026-12-12")).toBe("2026-12-14"); // sáb → seg
    expect(primeiroDiaUtilApos("2026-12-13")).toBe("2026-12-14"); // dom → seg
  });

  it("bloqueia agendamento no mesmo dia ou no fim de semana quando hoje é sexta", () => {
    const sexta = new Date("2026-12-11T15:00:00-03:00");
    expect(inicioRespeitaProximoDiaUtil("2026-12-11T17:00:00-03:00", sexta)).toBe(false);
    expect(inicioRespeitaProximoDiaUtil("2026-12-12T10:00:00-03:00", sexta)).toBe(false);
    expect(inicioRespeitaProximoDiaUtil("2026-12-13T10:00:00-03:00", sexta)).toBe(false);
    expect(inicioRespeitaProximoDiaUtil("2026-12-14T09:00:00-03:00", sexta)).toBe(true);
  });

  it("valida janela de reagendamento conforme regra do personal", () => {
    expect(reagendamentoDentroDaJanela("2026-12-14T10:00:00-03:00", "2026-12-20T10:00:00-03:00", "mes")).toBe(true);
    expect(reagendamentoDentroDaJanela("2026-12-14T10:00:00-03:00", "2027-01-05T10:00:00-03:00", "mes")).toBe(false);
    expect(reagendamentoDentroDaJanela("2026-12-14T10:00:00-03:00", "2027-01-05T10:00:00-03:00", "mes_seguinte")).toBe(true);
    expect(reagendamentoDentroDaJanela("2026-12-14T10:00:00-03:00", "2027-03-05T10:00:00-03:00", "livre")).toBe(true);
  });

  it("monta e lê referência externa de consultoria no Mercado Pago", () => {
    const id = "11111111-2222-3333-4444-555555555555";
    const ref = referenciaConsultoria("public", id);
    expect(ref).toBe(`physiq:public:consultoria:${id}`);
    expect(lerReferenciaConsultoria(ref)).toEqual({ schema: "public", compraId: id });
    expect(lerReferenciaConsultoria("physiq:public:aluno:" + id + ":mensalidade")).toBeNull();
  });

  it("valida quantidade de créditos e monta e-mail com link do Meet e política sem reembolso", () => {
    expect(validarQuantidadeCreditos(1)).toBe(1);
    expect(validarQuantidadeCreditos(4)).toBe(4);
    expect(validarQuantidadeCreditos(0)).toBeNull();
    expect(validarQuantidadeCreditos(11)).toBeNull();
    expect(validarQuantidadeCreditos(1.5)).toBeNull();

    const dados = {
      schema: "public" as const,
      siteUrl: "https://physiqcalc.com.br",
      tipo: "agendada" as const,
      inicioIso: "2026-12-14T14:00:00-03:00",
      nomeAluno: "Carlos Lima",
      emailAluno: "carlos@gmail.com",
      meetLink: "https://meet.google.com/abc-defg-hij",
    };
    const html = htmlEmailConsultoria(dados);
    expect(html).toContain("Entrar no Google Meet");
    expect(html).toContain("https://meet.google.com/abc-defg-hij");
    expect(html).toContain(AVISO_SEM_REEMBOLSO);
    const txt = textoEmailConsultoria(dados);
    expect(txt).toContain("https://meet.google.com/abc-defg-hij");
    expect(txt).toContain("não haverá reembolso");
  });
});
