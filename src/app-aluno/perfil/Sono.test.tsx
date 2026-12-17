import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ProvedorConfirmar } from "@/ui/premium/Confirmar";

const h = vi.hoisted(() => ({
  excluirRegistro: vi.fn(async () => {}),
  abrirConfiguracoesRelogio: vi.fn(async () => false),
  sincronizarRelogioAgora: vi.fn(async () => 0),
}));

vi.mock("@/sono/useSono", () => ({
  useSono: () => ({
    hoje: "2026-12-16",
    registros: [
      {
        data_noite: "2026-12-16",
        minutos_dormidos: 260,
        qualidade: null,
        passos_dia: null,
        origem: "health_connect",
        dispositivo: "Zepp",
        atualizado_em: "2026-12-16T10:00:00Z",
      },
    ],
    resumo14: { noites: 1, media_minutos: 260, noites_na_meta: 0 },
    salvando: false,
    sincronizandoHC: false,
    healthConnect: { suportado: true, disponivel: true, precisaInstalar: false, conectado: true },
    aviso: null,
    avisoHC: null,
    salvarRegistro: vi.fn(async () => {}),
    excluirRegistro: h.excluirRegistro,
    conectarRelogio: vi.fn(async () => true),
    sincronizarRelogioAgora: h.sincronizarRelogioAgora,
    abrirConfiguracoesRelogio: h.abrirConfiguracoesRelogio,
  }),
}));

import Sono from "./Sono";

describe("Sono — dupla confirmação ao excluir registro e passo a passo do Health Connect", () => {
  it("pede confirmação antes de excluir registro de sono e só exclui ao confirmar", async () => {
    h.excluirRegistro.mockClear();
    const { container } = render(
      <MemoryRouter>
        <ProvedorConfirmar>
          <Sono />
        </ProvedorConfirmar>
      </MemoryRouter>,
    );

    // Exibe o passo a passo de como ligar o relógio ao Health Connect
    expect(container.querySelector("[data-hc-passos]")).toBeTruthy();

    // Tocar na lixeira NÃO exclui na hora — abre o diálogo de confirmação
    const btnExcluir = container.querySelector("[data-sono-excluir='2026-12-16']") as HTMLButtonElement;
    expect(btnExcluir).toBeTruthy();
    fireEvent.click(btnExcluir);

    expect(await screen.findByText("Excluir registro de sono?")).toBeInTheDocument();
    expect(h.excluirRegistro).not.toHaveBeenCalled();

    // Cancelar não exclui
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByText("Excluir registro de sono?")).not.toBeInTheDocument());
    expect(h.excluirRegistro).not.toHaveBeenCalled();

    // Abrir de novo e confirmar exclui o registro
    fireEvent.click(btnExcluir);
    expect(await screen.findByText("Excluir registro de sono?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));

    await waitFor(() => expect(h.excluirRegistro).toHaveBeenCalledWith("2026-12-16"));
  });
});
