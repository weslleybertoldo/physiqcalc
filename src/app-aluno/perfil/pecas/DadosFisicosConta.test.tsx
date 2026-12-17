import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { calcularIdadeNascimento } from "@/lib/nascimento";

const h = vi.hoisted(() => ({
  salvarNuvem: vi.fn(async () => ({ ok: true as const, atualizado_em: "2026-12-16T21:00:00Z" })),
  lerNuvem: vi.fn(async () => ({ ok: false as const, motivo: "erro" as const })),
  mudarObjetivo: vi.fn(async () => ({ ok: true })),
  toast: { success: vi.fn(), error: vi.fn() },
  recarregar: vi.fn(async () => {}),
}));

vi.mock("@/dieta-interativa/nuvem", () => ({
  lerDietaInterativaNuvem: () => h.lerNuvem(),
  salvarDietaInterativaNuvem: (...a: unknown[]) => h.salvarNuvem(...(a as [])),
}));
vi.mock("@/app-aluno/sozinho/api", () => ({ mudarObjetivo: (...a: unknown[]) => h.mudarObjetivo(...(a as [])) }));
vi.mock("@/nucleo/sessao", () => ({
  useSessao: () => ({
    situacao: { matriculas: [{ tipo: "app", objetivo_app: "emagrecer", ativo: true, planos: [] }] },
    recarregarSituacao: h.recarregar,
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

  it("exibe data de nascimento bloqueada + altura/peso/objetivo e salva atualizando nuvem", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const idadeEsperada = calcularIdadeNascimento("1997-05-18");

    const { container } = render(
      <QueryClientProvider client={qc}>
        <DadosFisicosConta uid="u-conta-1" nascimentoServidor="1997-05-18" objetivoPerfil="emagrecer" />
      </QueryClientProvider>,
    );

    const nasc = container.querySelector("[data-conta-nascimento]");
    expect(nasc).toBeTruthy();
    expect(nasc?.textContent).toContain("18/05/1997");
    expect(nasc?.textContent).toContain(`${idadeEsperada} anos`);

    const altura = container.querySelector("[data-conta-altura]") as HTMLInputElement;
    const peso = container.querySelector("[data-conta-peso]") as HTMLInputElement;
    fireEvent.change(altura, { target: { value: "178" } });
    fireEvent.change(peso, { target: { value: "82" } });
    fireEvent.click(container.querySelector("[data-conta-objetivo='recomposicao']")!);

    fireEvent.click(container.querySelector("[data-conta-salvar-dados]")!);

    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith("Dados salvos e meta atualizada."));
    expect(h.salvarNuvem).toHaveBeenCalledWith(
      expect.objectContaining({
        perfil: expect.objectContaining({
          idade: idadeEsperada,
          altura_cm: 178,
          peso_atual_kg: 82,
          objetivo: "recomposicao",
        }),
      }),
    );
    expect(screen.getByText("Dados físicos e objetivo")).toBeInTheDocument();
  });
});
