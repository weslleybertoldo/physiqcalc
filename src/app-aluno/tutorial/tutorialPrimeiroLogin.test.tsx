import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { conta, matricula, situacao } from "@/test/fixturesNucleo";
import { CATALOGO_FALLBACK } from "@/treino/personalizador/catalogoFallback";
import { calcularMetaCientifica, calcularProjecaoPeso, validarPesoMeta } from "@/dieta-interativa/metaCientifica";
import { gerarModelosParaObjetivo } from "@/dieta-interativa/modelosProntos";
import { estadoInicialDieta, salvarEstadoDieta } from "@/dieta-interativa/persistencia";
import { avaliarDivergenciaDieta } from "@/dieta-interativa/semaforo";
import type { EstadoDietaInterativa, PerfilNutri } from "@/dieta-interativa/tipos";
import { MinhaDieta } from "@/dieta-interativa/ui/MinhaDieta";
import {
  decidirEtapaInicial,
  devePassarPeloTutorial,
  diasSugeridosPorFrequencia,
  etapasDoTutorial,
  lerModulosConcluidos,
  marcarModulosConcluidos,
  modulosDoTutorial,
} from "./regras";
import { TutorialPrimeiroLogin } from "./TutorialPrimeiroLogin";
import GateTutorialPrimeiroLogin from "../gates/GateTutorialPrimeiroLogin";

const h = vi.hoisted(() => ({
  sessao: {} as Record<string, unknown>,
  auth: { user: { id: "u-treino-1" } as null | { id: string }, isStaff: false },
  getAll: vi.fn(async () => [] as unknown[]),
  writeTx: vi.fn(async (cb: (tx: { execute: ReturnType<typeof vi.fn> }) => Promise<void>) => {
    await cb({ execute: vi.fn(async () => {}) });
  }),
  lerNuvem: vi.fn(async () => ({ ok: true as const, estado: null as EstadoDietaInterativa | null, atualizado_em: null as string | null })),
  salvarNuvem: vi.fn(async (_e?: EstadoDietaInterativa) => ({ ok: true as const, atualizado_em: "2026-12-16T04:00:00.000Z" })),
  mudarObjetivo: vi.fn(async (_o?: string) => {}),
  sair: vi.fn(async () => {}),
  tentarTreinoDeNovo: vi.fn(),
  toastSuccess: vi.fn(),
  toastWarning: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/nucleo/sessao", () => ({ useSessao: () => h.sessao }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => h.auth }));
vi.mock("@powersync/react", () => ({
  usePowerSync: () => ({ getAll: h.getAll, writeTransaction: h.writeTx }),
}));
vi.mock("@/dieta-interativa/nuvem", () => ({
  lerDietaInterativaNuvem: () => h.lerNuvem(),
  salvarDietaInterativaNuvem: (e: EstadoDietaInterativa) => h.salvarNuvem(e),
}));
vi.mock("@/app-aluno/sozinho/api", async (orig) => ({
  ...(await orig<typeof import("@/app-aluno/sozinho/api")>()),
  mudarObjetivo: (o: string) => h.mudarObjetivo(o),
}));
vi.mock("sonner", () => ({
  toast: {
    success: (...a: unknown[]) => h.toastSuccess(...a),
    warning: (...a: unknown[]) => h.toastWarning(...a),
    error: (...a: unknown[]) => h.toastError(...a),
    info: vi.fn(),
  },
}));

function situacaoAlunoApp(modulos: Array<"treino" | "nutricao">, objetivo: string | null = "emagrecer") {
  return situacao({
    user_id: "u-principal-1",
    nome: "Carlos Silva",
    modulos_aluno: [...modulos],
    precisa_treino: modulos.includes("treino"),
    matriculas: [
      matricula({
        app: true,
        ativo: true,
        app_plano: modulos.includes("nutricao") && modulos.includes("treino") ? "app_treino_alimentacao" : "app_treino",
        objetivo_app: objetivo,
        modulos: [...modulos],
      }),
    ],
  });
}

const PERFIL_BASE: PerfilNutri = {
  objetivo: "emagrecer",
  sexo: "masculino",
  idade: 29,
  altura_cm: 178,
  peso_atual_kg: 80,
  peso_alvo_kg: 75,
  dias_treino_semana: 4,
  ritmo: "moderado",
  ciclo_peso_em: "2026-12-16",
  atualizado_em: "2026-12-16T04:00:00.000Z",
};

beforeEach(() => {
  localStorage.clear();
  h.sair.mockClear();
  h.tentarTreinoDeNovo.mockClear();
  h.mudarObjetivo.mockClear();
  h.toastSuccess.mockClear();
  h.toastWarning.mockClear();
  h.toastError.mockClear();
  h.getAll.mockReset().mockResolvedValue([]);
  h.writeTx.mockClear();
  h.lerNuvem.mockReset().mockResolvedValue({ ok: true, estado: null, atualizado_em: null });
  h.salvarNuvem.mockReset().mockResolvedValue({ ok: true, atualizado_em: "2026-12-16T04:00:00.000Z" });
  h.auth = { user: { id: "u-treino-1" }, isStaff: false };
  h.sessao = {
    situacao: situacaoAlunoApp(["treino", "nutricao"]),
    usuario: { id: "u-principal-1", email: "carlos@teste.com" },
    treino: { estado: "pronto", erro: null },
    sair: h.sair,
    tentarTreinoDeNovo: h.tentarTreinoDeNovo,
  };
});

describe("regras puras do tutorial de 1º login e upgrades", () => {
  it("vale somente para aluno sem profissional e identifica os 3 formatos de plano", () => {
    expect(devePassarPeloTutorial(situacaoAlunoApp(["treino", "nutricao"]))).toBe(true);
    expect(devePassarPeloTutorial(situacaoAlunoApp(["treino"]))).toBe(true);
    expect(devePassarPeloTutorial(situacaoAlunoApp(["nutricao"]))).toBe(true);

    expect(modulosDoTutorial(situacaoAlunoApp(["treino"]))).toEqual({ comTreino: true, comAlimentacao: false });
    expect(modulosDoTutorial(situacaoAlunoApp(["nutricao"]))).toEqual({ comTreino: false, comAlimentacao: true });
    expect(modulosDoTutorial(situacaoAlunoApp(["treino", "nutricao"]))).toEqual({ comTreino: true, comAlimentacao: true });

    expect(etapasDoTutorial({ comTreino: true, comAlimentacao: false })).toEqual(["dados", "treino"]);
    expect(etapasDoTutorial({ comTreino: false, comAlimentacao: true })).toEqual(["dados", "dieta"]);
    expect(etapasDoTutorial({ comTreino: true, comAlimentacao: true })).toEqual(["dados", "treino", "dieta"]);

    // Aluno com profissional ou profissional/master não passa pelo tutorial
    expect(devePassarPeloTutorial(situacao({ matriculas: [matricula({ app: false, ativo: true })] }))).toBe(false);
    expect(devePassarPeloTutorial(situacao({ master: true, matriculas: [matricula({ app: true, ativo: true })] }))).toBe(false);
    expect(devePassarPeloTutorial(situacao({ contas: [conta()], matriculas: [matricula({ app: true, ativo: true })] }))).toBe(false);
  });

  it("sugere dias equilibrados pela frequência informada na etapa 1", () => {
    expect(diasSugeridosPorFrequencia(3)).toEqual(["SEG", "QUA", "SEX"]);
    expect(diasSugeridosPorFrequencia(4)).toEqual(["SEG", "TER", "QUI", "SEX"]);
    expect(diasSugeridosPorFrequencia(5)).toEqual(["SEG", "TER", "QUA", "QUI", "SEX"]);
    expect(diasSugeridosPorFrequencia(7)).toHaveLength(7);
  });

  it("decide etapa inicial, retomada e upgrade de plano (só o que ficou faltando)", () => {
    const vazio = { treino: false, nutricao: false };
    // Novo aluno
    expect(decidirEtapaInicial({ comTreino: true, comAlimentacao: true, concluidoLocal: vazio, temPerfil: false, temTreino: false, temDieta: false })).toBe("dados");
    // Só alimentação sem perfil → dados; com perfil → dieta
    expect(decidirEtapaInicial({ comTreino: false, comAlimentacao: true, concluidoLocal: vazio, temPerfil: true, temTreino: false, temDieta: false })).toBe("dieta");
    // Upgrade: tinha só Treino (já concluído) e agora liberou Alimentação → abre SÓ "dieta"
    expect(
      decidirEtapaInicial({
        comTreino: true,
        comAlimentacao: true,
        concluidoLocal: { treino: true, nutricao: false },
        temPerfil: true,
        temTreino: true,
        temDieta: false,
      }),
    ).toBe("dieta");
    // Upgrade: tinha só Alimentação (já concluída) e agora liberou Treino → abre SÓ "treino"
    expect(
      decidirEtapaInicial({
        comTreino: true,
        comAlimentacao: true,
        concluidoLocal: { treino: false, nutricao: true },
        temPerfil: true,
        temTreino: false,
        temDieta: true,
      }),
    ).toBe("treino");
    // Aluno antigo que já treinava antes do tutorial existir (sem perfil) → não trava
    expect(decidirEtapaInicial({ comTreino: true, comAlimentacao: true, concluidoLocal: vazio, temPerfil: false, temTreino: true, temDieta: false })).toBe("concluido");
  });
});

describe("projeção de peso meta (mês + kg/mês) e alerta de divergência da dieta", () => {
  it("calcula projeção de 80 kg → 85 kg com mês estimado e ganho em kg/mês", () => {
    const perfilGanho: PerfilNutri = { ...PERFIL_BASE, objetivo: "ganhar_massa", peso_atual_kg: 80, peso_alvo_kg: 85, ritmo: "moderado" };
    const meta = calcularMetaCientifica(perfilGanho);
    const proj = calcularProjecaoPeso(perfilGanho, meta, new Date("2026-12-16T12:00:00Z"));
    expect(proj).not.toBeNull();
    expect(proj!.direcao).toBe("ganho");
    expect(proj!.kg_por_mes).toBeGreaterThan(0.5);
    expect(proj!.frase).toContain("85 kg");
    expect(proj!.frase).toContain("ganho de ~");
    expect(proj!.frase).toContain("kg/mês");
    expect(proj!.mes_estimado).toMatch(/2027/);
  });

  it("valida peso meta incoerente com o objetivo", () => {
    expect(validarPesoMeta({ objetivo: "ganhar_massa", peso_atual_kg: 80, peso_alvo_kg: 75 })).toContain("acima de 80 kg");
    expect(validarPesoMeta({ objetivo: "emagrecer", peso_atual_kg: 80, peso_alvo_kg: 85 })).toContain("abaixo de 80 kg");
    expect(validarPesoMeta({ objetivo: "ganhar_massa", peso_atual_kg: 80, peso_alvo_kg: 85 })).toBeNull();
  });

  it("detecta divergência quando o aluno monta dieta para perder peso e muda objetivo para ganhar massa (e vice-versa)", () => {
    const metaPerder = calcularMetaCientifica(PERFIL_BASE);
    const modelosPerder = gerarModelosParaObjetivo("emagrecer", metaPerder);
    const dietaPerder = modelosPerder[1].refeicoes;

    // Alinhada ao objetivo original (Perder peso) → sem divergência
    expect(avaliarDivergenciaDieta(dietaPerder, PERFIL_BASE, metaPerder)).toBeNull();

    // Trocou objetivo para Ganhar massa mantendo a dieta de emagrecimento → divergente ABAIXO
    const perfilGanhar: PerfilNutri = { ...PERFIL_BASE, objetivo: "ganhar_massa", peso_alvo_kg: 85 };
    const metaGanhar = calcularMetaCientifica(perfilGanhar);
    const divAbaixo = avaliarDivergenciaDieta(dietaPerder, perfilGanhar, metaGanhar);
    expect(divAbaixo).not.toBeNull();
    expect(divAbaixo!.direcao).toBe("abaixo");
    expect(divAbaixo!.tag).toBe("DIETA ABAIXO DO OBJETIVO");
    expect(divAbaixo!.mensagem).toContain("abaixo");

    // Inverso: dieta de ganhar massa quando muda para Perder peso → divergente ACIMA
    const dietaGanhar = gerarModelosParaObjetivo("ganhar_massa", metaGanhar)[1].refeicoes;
    const divAcima = avaliarDivergenciaDieta(dietaGanhar, PERFIL_BASE, metaPerder);
    expect(divAcima).not.toBeNull();
    expect(divAcima!.direcao).toBe("acima");
    expect(divAcima!.tag).toBe("DIETA ACIMA DO OBJETIVO");
    expect(divAcima!.mensagem).toContain("acima");
  });
});

describe("TutorialPrimeiroLogin — fluxos completos dos 3 planos", () => {
  it("plano Treino + Alimentação: Dados (3 dias, 80→85 kg) → Treino (3 dias) → Alimentação (projeção) → conclui", async () => {
    const aoFinalizar = vi.fn();
    render(
      <MemoryRouter>
        <TutorialPrimeiroLogin
          userId="u-principal-1"
          primeiroNome="Carlos"
          comTreino
          comAlimentacao
          objetivoInicial="ganhar_massa"
          etapaInicial="dados"
          estadoDietaInicial={estadoInicialDieta()}
          aoFinalizar={aoFinalizar}
          catalogoExterno={CATALOGO_FALLBACK}
        />
      </MemoryRouter>,
    );

    expect(document.querySelector('[data-tutorial-primeiro-login="dados"]')).not.toBeNull();
    expect(document.querySelectorAll("[data-tutorial-passo-item]")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /pular/i })).toBeNull();
    expect(document.querySelector("[data-setup-projecao]")?.textContent).toContain("kg/mês");

    fireEvent.click(document.querySelector('[data-setup-dias="3"]')!);
    fireEvent.click(document.querySelector("[data-setup-avancar]")!);

    await waitFor(() => expect(document.querySelector('[data-tutorial-primeiro-login="treino"]')).not.toBeNull());
    expect(document.querySelector("[data-dias-contador]")?.textContent).toContain("3 DIAS/SEM");

    fireEvent.click(document.querySelector("[data-personalizador-gerar]")!);
    await waitFor(() => expect(document.querySelector('[data-personalizador-passo="2"]')).not.toBeNull());
    fireEvent.click(document.querySelector("[data-personalizador-aplicar]")!);

    await waitFor(() => expect(h.writeTx).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(document.querySelector('[data-tutorial-primeiro-login="dieta"]')).not.toBeNull());
    expect(document.querySelector("[data-modelo-projecao]")?.textContent).toContain("kg/mês");

    fireEvent.click(document.querySelector('[data-modelo-opcao="simples"]')!);
    fireEvent.click(document.querySelector("[data-modelo-confirmar]")!);

    await waitFor(() => expect(aoFinalizar).toHaveBeenCalledWith("/"));
    expect(lerModulosConcluidos("u-principal-1")).toEqual({ treino: true, nutricao: true });
  });

  it("plano só Treino: passa por Dados → Treino e finaliza sem Alimentação", async () => {
    const aoFinalizar = vi.fn();
    render(
      <MemoryRouter>
        <TutorialPrimeiroLogin
          userId="u-principal-1"
          primeiroNome="Carlos"
          comTreino
          comAlimentacao={false}
          objetivoInicial="emagrecer"
          etapaInicial="dados"
          estadoDietaInicial={estadoInicialDieta()}
          aoFinalizar={aoFinalizar}
          catalogoExterno={CATALOGO_FALLBACK}
        />
      </MemoryRouter>,
    );

    expect(document.querySelectorAll("[data-tutorial-passo-item]")).toHaveLength(2);
    fireEvent.click(document.querySelector("[data-setup-avancar]")!);
    await waitFor(() => expect(document.querySelector('[data-tutorial-primeiro-login="treino"]')).not.toBeNull());

    fireEvent.click(document.querySelector("[data-personalizador-gerar]")!);
    await waitFor(() => expect(document.querySelector('[data-personalizador-passo="2"]')).not.toBeNull());
    fireEvent.click(document.querySelector("[data-personalizador-aplicar]")!);

    await waitFor(() => expect(aoFinalizar).toHaveBeenCalledWith("/treino"));
    expect(lerModulosConcluidos("u-principal-1")).toEqual({ treino: true, nutricao: false });
  });

  it("plano só Alimentação: passa por Dados → Alimentação e finaliza sem Treino", async () => {
    const aoFinalizar = vi.fn();
    render(
      <MemoryRouter>
        <TutorialPrimeiroLogin
          userId="u-principal-1"
          primeiroNome="Carlos"
          comTreino={false}
          comAlimentacao
          objetivoInicial="emagrecer"
          etapaInicial="dados"
          estadoDietaInicial={estadoInicialDieta()}
          aoFinalizar={aoFinalizar}
          catalogoExterno={CATALOGO_FALLBACK}
        />
      </MemoryRouter>,
    );

    expect(document.querySelectorAll("[data-tutorial-passo-item]")).toHaveLength(2);
    fireEvent.click(document.querySelector("[data-setup-avancar]")!);
    await waitFor(() => expect(document.querySelector('[data-tutorial-primeiro-login="dieta"]')).not.toBeNull());
    expect(document.querySelector("[data-dieta-escolher-modelo]")).not.toBeNull();

    fireEvent.click(document.querySelector('[data-modelo-opcao="normal"]')!);
    fireEvent.click(document.querySelector("[data-modelo-confirmar]")!);

    await waitFor(() => expect(aoFinalizar).toHaveBeenCalledWith("/"));
    expect(lerModulosConcluidos("u-principal-1")).toEqual({ treino: false, nutricao: true });
  });
});

describe("GateTutorialPrimeiroLogin — upgrade de plano e proteção", () => {
  function montar(caminho = "/") {
    return render(
      <MemoryRouter useTransitions={false} initialEntries={[caminho]}>
        <Routes>
          <Route
            path="*"
            element={
              <GateTutorialPrimeiroLogin>
                <div data-testid="app-liberado">o app</div>
              </GateTutorialPrimeiroLogin>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("upgrade de só Treino → Treino + Alimentação abre SOMENTE a etapa de Alimentação", async () => {
    marcarModulosConcluidos("u-principal-1", { treino: true });
    salvarEstadoDieta("u-principal-1", {
      ...estadoInicialDieta(),
      perfil: { ...PERFIL_BASE, tutorial_treino_ok: true },
    });
    h.sessao = { ...h.sessao, situacao: situacaoAlunoApp(["treino", "nutricao"]) };

    montar("/");
    await waitFor(() => expect(document.querySelector('[data-tutorial-primeiro-login="dieta"]')).not.toBeNull());
    expect(document.querySelector('[data-tutorial-banner-upgrade="dieta"]')).not.toBeNull();
  });

  it("upgrade de só Alimentação → Treino + Alimentação abre SOMENTE a etapa de Treino", async () => {
    marcarModulosConcluidos("u-principal-1", { nutricao: true });
    salvarEstadoDieta("u-principal-1", {
      ...estadoInicialDieta(),
      perfil: { ...PERFIL_BASE, tutorial_dieta_ok: true },
      modelo_escolhido: "normal",
    });
    h.sessao = { ...h.sessao, situacao: situacaoAlunoApp(["treino", "nutricao"]) };

    montar("/");
    await waitFor(() => expect(document.querySelector('[data-tutorial-primeiro-login="treino"]')).not.toBeNull());
    expect(document.querySelector('[data-tutorial-banner-upgrade="treino"]')).not.toBeNull();
  });

  it("libera direto aluno com profissional e rota de exclusão LGPD", () => {
    h.sessao = { ...h.sessao, situacao: situacao({ matriculas: [matricula({ app: false, ativo: true })] }) };
    const r = montar("/");
    expect(screen.getByTestId("app-liberado")).toBeInTheDocument();
    r.unmount();

    h.sessao = { ...h.sessao, situacao: situacaoAlunoApp(["treino", "nutricao"]) };
    montar("/perfil?excluir=1");
    expect(screen.getByTestId("app-liberado")).toBeInTheDocument();
  });
});

describe("MinhaDieta — editar objetivo exibe tag vermelha e alerta de dieta divergente", () => {
  it("trocar de Perder peso para Ganhar massa sem refazer dieta mostra tag vermelha e botão Atualizar dieta", async () => {
    const metaPerder = calcularMetaCientifica(PERFIL_BASE);
    const refeicoesPerder = gerarModelosParaObjetivo("emagrecer", metaPerder)[1].refeicoes;
    salvarEstadoDieta("u-principal-1", {
      ...estadoInicialDieta(),
      perfil: PERFIL_BASE,
      modelo_escolhido: "normal",
      cardapio_padrao: refeicoesPerder,
      dias: { [new Date().toISOString().slice(0, 10)]: refeicoesPerder },
    });

    render(<MinhaDieta userId="u-principal-1" />);

    // Inicialmente alinhado: sem tag vermelha, projeção visível
    expect(document.querySelector("[data-dieta-tag-divergente]")).toBeNull();
    expect(document.querySelector("[data-dieta-projecao]")?.textContent).toContain("kg/mês");

    // Clica em Editar objetivo → muda para Ganhar massa → Salvar só objetivo
    fireEvent.click(document.querySelector("[data-dieta-editar-objetivo]")!);
    await waitFor(() => expect(document.querySelector("[data-dieta-setup-meta]")).not.toBeNull());
    fireEvent.click(document.querySelector('[data-setup-objetivo="ganhar_massa"]')!);
    fireEvent.click(document.querySelector("[data-setup-salvar-so-objetivo]")!);

    // Tag vermelha + alerta de divergência aparecem imediatamente
    await waitFor(() => expect(document.querySelector("[data-dieta-tag-divergente]")?.textContent).toContain("ABAIXO DO OBJETIVO"));
    expect(document.querySelector('[data-dieta-alerta-divergencia="abaixo"]')).not.toBeNull();

    // Clica em "Atualizar dieta para o novo objetivo" → aplica modelo novo → tag vermelha some!
    fireEvent.click(document.querySelector("[data-dieta-atualizar-divergencia]")!);
    await waitFor(() => expect(document.querySelector("[data-dieta-escolher-modelo]")).not.toBeNull());
    fireEvent.click(document.querySelector("[data-modelo-confirmar]")!);

    await waitFor(() => expect(document.querySelector("[data-dieta-tag-divergente]")).toBeNull());
  });
});
