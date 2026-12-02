import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { CardSonoRapido } from "./CardSonoRapido";
import Sono from "@/app-aluno/perfil/Sono";

vi.mock("@/nucleo/sessao", () => ({
  useSessao: () => ({
    usuario: { id: "user-teste-sono", email: "teste@physiqcalc.com.br" },
    situacao: { modulos_aluno: ["treino", "nutricao"] },
  }),
}));

const salvarSonoMock = vi.fn(async (dados: Record<string, unknown>) => ({
  ok: true as const,
  registro: {
    data_noite: String(dados.data_noite),
    minutos_dormidos: Number(dados.minutos_dormidos),
    qualidade: (dados.qualidade as number | null) ?? null,
    origem: "manual" as const,
    dispositivo: null,
    passos_dia: (dados.passos_dia as number | null) ?? null,
    atualizado_em: new Date().toISOString(),
  },
}));

vi.mock("@/aluno-dia/api", () => ({
  lerMeuSono: vi.fn(async () => ({
    ok: true,
    registros: [],
    resumo: { noites: 0, media_minutos: null, media_passos: null, meta_minutos: 450 },
  })),
  salvarSono: (...args: unknown[]) => salvarSonoMock(args[0] as Record<string, unknown>),
  sincronizarSonoLote: vi.fn(async () => ({ ok: true, sincronizados: 0 })),
  excluirSono: vi.fn(async () => ({ ok: true })),
}));

describe("Sono UI — registro 1-toque e página /perfil/sono", () => {
  beforeEach(() => {
    window.localStorage.clear();
    salvarSonoMock.mockClear();
  });

  it("CardSonoRapido registra 7h30 em 1 toque e mostra Recuperação ótima", async () => {
    render(
      <MemoryRouter>
        <CardSonoRapido />
      </MemoryRouter>,
    );

    const btn730 = screen.getByRole("button", { name: "7h30" });
    fireEvent.click(btn730);

    await waitFor(() => {
      expect(salvarSonoMock).toHaveBeenCalledWith(expect.objectContaining({ minutos_dormidos: 450, origem: "manual" }));
      expect(document.querySelector("[data-sono-valor-hoje]")).toHaveTextContent("7h30");
      expect(screen.getByText("Ótimo")).toBeInTheDocument();
    });
  });

  it("página /perfil/sono permite ajustar minutos, qualidade, passos, salvar e exibe bloco Health Connect", async () => {
    render(
      <MemoryRouter>
        <Sono />
      </MemoryRouter>,
    );

    expect(screen.getByText("Conectar relógio (Health Connect)")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Aumentar 15 minutos"));
    fireEvent.click(screen.getByRole("button", { name: "Ótimo" }));
    fireEvent.change(screen.getByPlaceholderText("Ex.: 8000"), { target: { value: "9200" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar registro de sono" }));

    await waitFor(() => {
      expect(salvarSonoMock).toHaveBeenCalledWith(
        expect.objectContaining({
          minutos_dormidos: 465,
          qualidade: 5,
          passos_dia: 9200,
        }),
      );
      expect(screen.getByRole("status")).toHaveTextContent("7h45");
    });
  });
});
