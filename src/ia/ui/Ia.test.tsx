import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PopupPesoMensal } from "./PopupPesoMensal";
import FaixaAvaliacaoMensal from "@/app-aluno/avisos/FaixaAvaliacaoMensal";
import type { EstadoPhysiqIa } from "../tipos";

const estadoMock: EstadoPhysiqIa = {
  hoje: "2026-12-02",
  ciclo: {
    inicio_ciclo: "2026-11-01",
    dias_no_ciclo: 31,
    dias_restantes: 0,
    ultimo_peso_kg: 84.2,
    peso_anterior_kg: 85.0,
    peso_atualizado_em: null,
    peso_mes_preenchido_em: null,
    adiado_em: null,
    opt_in_ia_em: "2026-11-01T10:00:00Z",
    historico_pesos: [],
  },
  ciclo_completo: true,
  peso_preenchido: false,
  precisa_peso_mensal: true,
  mostrar_popup_peso: true,
  elegivel_avaliacao: false,
  avaliacao_aguardando: false,
  uso_hoje: 2,
  limite_diario: 20,
  avaliacoes: [],
};

const registrarPesoMock = vi.fn();
const adiarPesoMock = vi.fn();
let estadoAtual: EstadoPhysiqIa = estadoMock;

vi.mock("../usePhysiqIa", () => ({
  usePhysiqIa: () => ({
    uid: "user-teste-ia",
    elegivelPlano: true,
    estado: estadoAtual,
    carregando: false,
    erro: null,
    recarregar: vi.fn(),
    registrarPeso: registrarPesoMock,
    adiarPesoHoje: adiarPesoMock,
    confirmarOptIn: vi.fn(),
  }),
  atualizarCacheEstadoIa: vi.fn(),
}));

describe("Physiq IA — Popup mensal de peso e Banner de avaliação aguardando", () => {
  beforeEach(() => {
    registrarPesoMock.mockReset();
    adiarPesoMock.mockReset();
    estadoAtual = { ...estadoMock };
  });

  it("exibe popup mensal de peso com Preencher agora / Preencher depois e salva o novo peso", async () => {
    registrarPesoMock.mockResolvedValue({ ...estadoMock, mostrar_popup_peso: false, avaliacao_aguardando: true });
    render(
      <MemoryRouter>
        <PopupPesoMensal />
      </MemoryRouter>,
    );

    expect(screen.getByText("Hora de atualizar seu peso")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Preencher agora/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Preencher depois/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Preencher agora/i }));
    const input = screen.getByPlaceholderText("Ex.: 79,5");
    fireEvent.change(input, { target: { value: "83,9" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar e liberar avaliação/i }));

    await waitFor(() => {
      expect(registrarPesoMock).toHaveBeenCalledWith(83.9);
    });
  });

  it("exibe banner no topo quando fechou 1 mês e peso já foi atualizado", () => {
    estadoAtual = { ...estadoMock, mostrar_popup_peso: false, peso_preenchido: true, elegivel_avaliacao: true, avaliacao_aguardando: true };
    render(
      <MemoryRouter>
        <FaixaAvaliacaoMensal />
      </MemoryRouter>,
    );
    expect(screen.getByText("Você tem 1 Avaliação Mensal aguardando")).toBeInTheDocument();
  });
});
