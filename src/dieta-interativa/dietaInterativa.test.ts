import { describe, expect, it } from "vitest";
import { ALIMENTOS_BASE, buscarAlimentosBase, criarItemDeAlimento, MAPA_ALIMENTOS } from "./alimentosBase";
import { gerarDicasDoDia } from "./dicas";
import { calcularMetaCientifica, calcularTMB } from "./metaCientifica";
import { criarRefeicoesVazias, gerarModelosParaObjetivo } from "./modelosProntos";
import { estadoInicialDieta, mesclarEstadosDieta } from "./persistencia";
import { avaliarDiaInterativo } from "./semaforo";
import type { ObjetivoNutri, PerfilNutri } from "./tipos";

const PERFIL_BASE: PerfilNutri = {
  objetivo: "emagrecer",
  sexo: "masculino",
  idade: 30,
  altura_cm: 178,
  peso_atual_kg: 84,
  peso_alvo_kg: 76,
  dias_treino_semana: 4,
  ritmo: "moderado",
  ciclo_peso_em: "2026-12-02",
  atualizado_em: "2026-12-02T10:00:00Z",
};

describe("Fase 1 — motor científico da Dieta Interativa", () => {
  it("calcula TMB por Mifflin-St Jeor e meta coerente com déficit, macros e prazo estimado", () => {
    expect(calcularTMB(PERFIL_BASE)).toBe(1808);
    const meta = calcularMetaCientifica(PERFIL_BASE);
    expect(meta.get_kcal).toBeGreaterThan(2400);
    expect(meta.kcal_meta).toBeLessThan(meta.get_kcal);
    expect(meta.proteina_g).toBeGreaterThanOrEqual(140);
    expect(meta.gordura_g).toBeGreaterThanOrEqual(45);
    expect(meta.carboidrato_g).toBeGreaterThanOrEqual(100);
    expect(meta.semanas_estimadas).toBeGreaterThanOrEqual(10);
    expect(meta.semanas_estimadas).toBeLessThanOrEqual(30);
    expect(meta.aviso_piso).toBeNull();
  });

  it("respeita piso seguro de calorias (nunca sugere dieta extrema abaixo de 1.200 kcal para mulher)", () => {
    const meta = calcularMetaCientifica({
      ...PERFIL_BASE,
      sexo: "feminino",
      idade: 45,
      altura_cm: 152,
      peso_atual_kg: 52,
      peso_alvo_kg: 47,
      dias_treino_semana: 1,
      ritmo: "intenso",
    });
    expect(meta.kcal_meta).toBeGreaterThanOrEqual(1200);
    expect(meta.aviso_piso).not.toBeNull();
  });

  it("gera 3 modelos prontos (Simples, Normal, Completa) para cada um dos 4 objetivos dentro da meta", () => {
    const objetivos: ObjetivoNutri[] = ["emagrecer", "ganhar_massa", "recomposicao", "manter"];
    for (const objetivo of objetivos) {
      const perfil: PerfilNutri = {
        ...PERFIL_BASE,
        objetivo,
        peso_alvo_kg: objetivo === "ganhar_massa" ? 90 : objetivo === "emagrecer" ? 76 : 84,
      };
      const meta = calcularMetaCientifica(perfil);
      const modelos = gerarModelosParaObjetivo(objetivo, meta);
      expect(modelos.map((m) => m.nivel)).toEqual(["simples", "normal", "completa"]);
      for (const m of modelos) {
        const av = avaliarDiaInterativo(m.refeicoes, meta);
        // Cada modelo pronto já nasce próximo/dentro da meta (nunca vermelho!)
        expect(av.calorias.cor).not.toBe("vermelho");
        expect(Math.abs(av.calorias.diferenca)).toBeLessThanOrEqual(meta.kcal_meta * 0.12);
        expect(av.proteina.cor).not.toBe("vermelho");
      }
    }
  });

  it("semáforo reage a verde, amarelo e vermelho e gera dica com troca 1-toque quando gordura estoura", () => {
    const meta = calcularMetaCientifica(PERFIL_BASE);
    const modelo = gerarModelosParaObjetivo("emagrecer", meta)[1]; // Normal

    // Adiciona itens gordurosos no lanche (queijo prato 100g + bacon 60g) → estoura gordura e calorias
    const queijoPrato = MAPA_ALIMENTOS.get("queijo-prato")!;
    const bacon = MAPA_ALIMENTOS.get("bacon")!;
    const refeicoesEstouradas = modelo.refeicoes.map((r) =>
      r.id === "lanche"
        ? {
            ...r,
            itens: [
              ...r.itens,
              criarItemDeAlimento(queijoPrato, 100, "extra-qp"),
              criarItemDeAlimento(bacon, 60, "extra-bc"),
            ],
          }
        : r,
    );

    const av = avaliarDiaInterativo(refeicoesEstouradas, meta);
    expect(av.gordura.cor).toBe("vermelho");
    expect(av.geral).toBe("vermelho");
    expect(av.por_refeicao.lanche.cor).toBe("vermelho");

    const dicas = gerarDicasDoDia(refeicoesEstouradas, meta, av);
    expect(dicas.length).toBeGreaterThan(0);
    expect(dicas[0].troca).toBeDefined();
    expect(dicas[0].troca!.economia_kcal).toBeGreaterThan(100);
  });

  it("semáforo neutro no dia vazio e sugere proteína quando falta proteína", () => {
    const meta = calcularMetaCientifica(PERFIL_BASE);
    const vazias = criarRefeicoesVazias();
    const avVazio = avaliarDiaInterativo(vazias, meta);
    expect(avVazio.geral).toBe("neutro");
    expect(avVazio.tem_alimentos).toBe(false);

    // Só carboidrato (arroz 400g) → falta proteína
    const arroz = MAPA_ALIMENTOS.get("arroz-branco")!;
    const soCarbo = vazias.map((r) => (r.id === "almoco" ? { ...r, itens: [criarItemDeAlimento(arroz, 400, "c1")] } : r));
    const avSoCarbo = avaliarDiaInterativo(soCarbo, meta);
    expect(avSoCarbo.proteina.cor).toBe("vermelho");
    const dicas = gerarDicasDoDia(soCarbo, meta, avSoCarbo);
    expect(dicas.some((d) => d.id === "falta-proteina" && !!d.adicao)).toBe(true);
  });

  it("busca de alimentos ignora acentos e filtra por categoria", () => {
    expect(ALIMENTOS_BASE.length).toBeGreaterThanOrEqual(40);
    expect(buscarAlimentosBase("pao", "carboidrato").some((a) => a.id === "pao-frances")).toBe(true);
    expect(buscarAlimentosBase("feijao", "todos").some((a) => a.id === "feijao-carioca")).toBe(true);
    expect(buscarAlimentosBase("", "fruta").every((a) => a.categoria === "fruta")).toBe(true);
  });

  it("mesclarEstadosDieta: sincroniza aparelho novo, sobe dados locais antigos e preserva dias históricos", () => {
    const vazio = estadoInicialDieta();
    const meta = calcularMetaCientifica(PERFIL_BASE);
    const modelo = gerarModelosParaObjetivo("emagrecer", meta)[1];
    const nuvemAntiga = {
      ...vazio,
      perfil: PERFIL_BASE,
      modelo_escolhido: "normal" as const,
      cardapio_padrao: modelo.refeicoes,
      dias: { "2026-12-01": modelo.refeicoes },
      atualizado_em: "2026-12-02T10:00:00.000Z",
    };

    const r1 = mesclarEstadosDieta(vazio, nuvemAntiga);
    expect(r1.mudouLocal).toBe(true);
    expect(r1.precisaSubirNuvem).toBe(false);
    expect(r1.estado.perfil?.peso_atual_kg).toBe(84);

    const r2 = mesclarEstadosDieta(nuvemAntiga, null);
    expect(r2.mudouLocal).toBe(false);
    expect(r2.precisaSubirNuvem).toBe(true);

    const localMaisNovo = {
      ...nuvemAntiga,
      perfil: { ...PERFIL_BASE, peso_atual_kg: 80 },
      dias: { "2026-12-02": modelo.refeicoes },
      atualizado_em: "2026-12-02T12:00:00.000Z",
    };
    const r3 = mesclarEstadosDieta(localMaisNovo, nuvemAntiga);
    expect(r3.estado.perfil?.peso_atual_kg).toBe(80);
    expect(Object.keys(r3.estado.dias).sort()).toEqual(["2026-12-01", "2026-12-02"]);
    expect(r3.precisaSubirNuvem).toBe(true);
  });
});
