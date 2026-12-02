import { fireEvent, render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CATALOGO_FALLBACK } from "../catalogoFallback";
import { PersonalizadorTreino } from "./PersonalizadorTreino";

const mockNavigate = vi.fn();
const mockGetAll = vi.fn(async () => []);
const mockWriteTx = vi.fn(async (cb: (tx: { execute: ReturnType<typeof vi.fn> }) => Promise<void>) => {
  await cb({ execute: vi.fn(async () => {}) });
});

vi.mock("react-router-dom", async () => {
  const real = await vi.importActual<typeof import("react-router-dom")>("react-router-dom");
  return { ...real, useNavigate: () => mockNavigate };
});
vi.mock("@powersync/react", () => ({
  usePowerSync: () => ({ getAll: mockGetAll, writeTransaction: mockWriteTx }),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u-treino-teste" } }),
}));
vi.mock("@/nucleo/sessao", () => ({
  useSessao: () => ({
    situacao: { master: true, matriculas: [] },
  }),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

beforeEach(() => {
  mockNavigate.mockReset();
  mockGetAll.mockClear();
  mockWriteTx.mockClear();
});

describe("PersonalizadorTreino — fluxo completo 2 passos (Fase 2)", () => {
  it("alterna dias, 4 níveis das regiões, alongamento, gera prévia, troca exercício e aplica na semana", async () => {
    render(
      <MemoryRouter>
        <PersonalizadorTreino catalogoExterno={CATALOGO_FALLBACK} />
      </MemoryRouter>,
    );

    // Passo 1 visível com 4 dias padrão
    expect(document.querySelector('[data-personalizador-passo="1"]')).not.toBeNull();
    expect(document.querySelector("[data-dias-contador]")?.textContent).toContain("4 DIAS/SEM");

    // Coloca Peitoral em Ênfase (1 toque: normal → enfase)
    fireEvent.click(document.querySelector('[data-regiao-card="peitoral"]')!);
    expect(document.querySelector('[data-regiao-card="peitoral"]')?.getAttribute("data-regiao-nivel")).toBe("enfase");

    // Coloca Abdômen em Remover (3 toques: normal → enfase → leve → remover)
    const abd = document.querySelector('[data-regiao-card="abdomen"]')!;
    fireEvent.click(abd);
    fireEvent.click(abd);
    fireEvent.click(abd);
    expect(abd.getAttribute("data-regiao-nivel")).toBe("remover");

    // Coloca Alongamento em Ênfase
    fireEvent.click(document.querySelector('[data-alongamento-nivel="enfase"]')!);
    expect(document.querySelector("[data-bloco-alongamento]")?.getAttribute("data-bloco-alongamento")).toBe("enfase");

    // Gera treino → Passo 2
    fireEvent.click(document.querySelector("[data-personalizador-gerar]")!);
    await waitFor(() => expect(document.querySelector('[data-personalizador-passo="2"]')).not.toBeNull());
    expect(document.querySelector("[data-volume-semanal]")).not.toBeNull();
    expect(document.querySelector('[data-volume-regiao="peitoral"]')).not.toBeNull();
    expect(document.querySelector('[data-volume-regiao="abdomen"]')).toBeNull();

    // Abre Trocar no 1º exercício e escolhe a 1ª opção equivalente
    fireEvent.click(document.querySelector('[data-trocar-exercicio="0"]')!);
    await waitFor(() => expect(document.querySelector("[data-sheet-troca-opcoes]")).not.toBeNull());
    const primeiraOpcao = document.querySelector("[data-opcao-troca]")!;
    fireEvent.click(primeiraOpcao);
    await waitFor(() => expect(document.querySelector("[data-sheet-troca-opcoes]")).toBeNull());

    // Aplica na semana → grava no PowerSync e navega para /treino
    fireEvent.click(document.querySelector("[data-personalizador-aplicar]")!);
    await waitFor(() => expect(mockWriteTx).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/treino", { replace: true }));
  });
});
