import { describe, expect, it } from "vitest";
import { extrairJsonDaResposta, sanitizarSnapshot } from "../../api/_ia-nucleo";
import { podeUsarPhysiqIa } from "./regras";

describe("Physiq IA — sanitização LGPD, parser JSON e elegibilidade do plano", () => {
  it("remove todos os campos PII e oculta e-mails/CPFs antes de enviar à IA", () => {
    const bruto = {
      nome: "João Silva",
      email: "joao@teste.com",
      cpf: "123.456.789-00",
      user_id: "uuid-secreto",
      objetivo: "Perder peso",
      peso_atual_kg: 84.2,
      nota_livre: "meu email e fulano@gmail.com e cpf 123.456.789-00",
      top_alimentos_caloricos: [{ nome: "Queijo prato", kcal: 360, gordura_g: 29 }],
    };
    const limpo = sanitizarSnapshot(bruto) as Record<string, unknown>;
    expect(limpo).not.toHaveProperty("nome");
    expect(limpo).not.toHaveProperty("email");
    expect(limpo).not.toHaveProperty("cpf");
    expect(limpo).not.toHaveProperty("user_id");
    expect(limpo.objetivo).toBe("Perder peso");
    expect(limpo.peso_atual_kg).toBe(84.2);
    expect(limpo.nota_livre).toBe("[ocultado]");
  });

  it("extrai JSON estruturado mesmo quando o modelo envolve em bloco markdown", () => {
    const raw = '```json\n{"titulo":"Análise","resposta":"Tudo certo","troca_sugerida":null}\n```';
    const parsed = extrairJsonDaResposta(raw);
    expect(parsed).toEqual({ titulo: "Análise", resposta: "Tudo certo", troca_sugerida: null });
  });

  it("libera Physiq IA apenas para Treino + Alimentação, alunos com 2 módulos ou master", () => {
    expect(podeUsarPhysiqIa(null)).toBe(false);
    expect(podeUsarPhysiqIa({ master: true, modulos_aluno: [], matriculas: [] } as never)).toBe(true);
    expect(
      podeUsarPhysiqIa({
        master: false,
        modulos_aluno: ["treino"],
        matriculas: [{ app: true, app_plano: "app_treino", modulos: ["treino"] }],
      } as never),
    ).toBe(false);
    expect(
      podeUsarPhysiqIa({
        master: false,
        modulos_aluno: ["treino", "nutricao"],
        matriculas: [{ app: true, app_plano: "app_treino_alimentacao", modulos: ["treino", "nutricao"] }],
      } as never),
    ).toBe(true);
  });
});
