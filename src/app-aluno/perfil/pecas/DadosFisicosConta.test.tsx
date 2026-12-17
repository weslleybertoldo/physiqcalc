import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { calcularIdadeNascimento } from "@/lib/nascimento";

const h = vi.hoisted(() => ({
  salvarNuvem: vi.fn(async () => ({ ok: true as const, atualizado_em: "2026-12-16T22:30:00Z" })),
  lerNuvem: vi.fn(async () => ({ ok: false as const, motivo: "erro" as const })),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/dieta-interativa/nuvem", () => ({
  lerDietaInterativaNuvem: () => h.lerNuvem(),
  salvarDietaInterativaNuvem: (...a: unknown[]) => h.salvarNuvem(...(a as [])),
}));
vi.mock("@/nucleo/sessao", () => ({
  useSessao: () => ({
    situacao: { matriculas: [{ tipo: "app", objetivo_app: "emagrecer", ativo: true, planos: [] }] },
  }),
}));
vi.mock("sonner", () => ({ toast: h.toast }));

import { DadosFisicosConta } from "./DadosFisicosConta";

describe("DadosFisicosConta", () => {
  beforeEach(() => {
    localStorage.clear();
    h.salvarNuvem.mockClear();
    h.toast.success.mockClear();
  });

  it("permite editar Data de nascimento, Altura e Peso atual e salva atualizando a idade na nuvem", async () => {
    const idadeInicial = calcularIdadeNascimento("1997-05-18");
    const idadeEditada = calcularIdadeNascimento("1995-03-10");

    const { container } = render(
      <DadosFisicosConta uid="u-conta-1" nascimentoServidor="1997-05-18" objetivoPerfil="emagrecer" />,
    );

    const inputNasc = container.querySelector("input[data-conta-nascimento]") as HTMLInputElement;
    expect(inputNasc).toBeTruthy();
    expect(inputNasc.disabled).toBe(false);
    expect(inputNasc.value).toBe("1997-05-18");
    expect(container.querySelector("[data-conta-idade-calculada]")?.textContent).toBe(`${idadeInicial} anos`);

    // Edita data de nascimento, altura e peso
    fireEvent.change(inputNasc, { target: { value: "1995-03-10" } });
    expect(container.querySelector("[data-conta-idade-calculada]")?.textContent).toBe(`${idadeEditada} anos`);

    const altura = container.querySelector("[data-conta-altura]") as HTMLInputElement;
    const peso = container.querySelector("[data-conta-peso]") as HTMLInputElement;
    fireEvent.change(altura, { target: { value: "178" } });
    fireEvent.change(peso, { target: { value: "82" } });

    fireEvent.click(container.querySelector("[data-conta-salvar-dados]")!);

    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Dados salvos."));
    expect(h.salvarNuvem).toHaveBeenCalledWith(
      expect.objectContaining({
        perfil: expect.objectContaining({
          data_nascimento: "1995-03-10",
          idade: idadeEditada,
          altura_cm: 178,
          peso_atual_kg: 82,
        }),
      }),
    );
    expect(screen.getByText("Dados pessoais")).toBeInTheDocument();
  });
});
