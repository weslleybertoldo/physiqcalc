import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MinhaDieta } from "./MinhaDieta";

vi.mock("@/nutricao/app/ui/PratosProntos", () => ({
  PratosProntos: () => <div data-testid="pratos-prontos-mock">Pratos prontos</div>,
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

beforeEach(() => {
  localStorage.clear();
});

describe("MinhaDieta — fluxo completo da Fase 1", () => {
  it("percorre Passo 1 (Meta) → Passo 2 (3 modelos prontos + Montar do zero) → Tela principal com semáforo, edição e troca 1-toque", async () => {
    render(<MinhaDieta userId="u-teste-1" objetivoInicial="emagrecer" />);

    // Passo 1: Setup de Meta científica
    expect(document.querySelector("[data-dieta-setup-meta]")).not.toBeNull();
    expect(document.querySelector("[data-meta-kcal]")).not.toBeNull();
    fireEvent.click(document.querySelector("[data-setup-avancar]")!);

    // Passo 2: 3 opções prontas (Simples, Normal, Completa) + Montar do zero
    expect(document.querySelector("[data-dieta-escolher-modelo]")).not.toBeNull();
    expect(document.querySelector('[data-modelo-opcao="simples"]')).not.toBeNull();
    expect(document.querySelector('[data-modelo-opcao="normal"]')).not.toBeNull();
    expect(document.querySelector('[data-modelo-opcao="completa"]')).not.toBeNull();
    expect(document.querySelector('[data-modelo-opcao="personalizado"]')).not.toBeNull();

    // Escolhe Alimentação Normal e confirma
    fireEvent.click(document.querySelector('[data-modelo-opcao="normal"]')!);
    fireEvent.click(document.querySelector("[data-modelo-confirmar]")!);

    // Tela principal com semáforo e refeições montadas
    await waitFor(() => expect(document.querySelector("[data-card-semaforo]")).not.toBeNull());
    expect(document.querySelector('[data-refeicao-interativa="lanche"]')).not.toBeNull();

    // Abre o editor do Lanche da tarde e adiciona Queijo prato + Bacon → semáforo vai pro vermelho e sugere troca
    fireEvent.click(document.querySelector('[data-refeicao-interativa="lanche"] button')!);
    await waitFor(() => expect(document.querySelector('[data-editor-refeicao="lanche"]')).not.toBeNull());

    fireEvent.change(document.querySelector("[data-editor-busca]")!, { target: { value: "queijo prato" } });
    fireEvent.click(document.querySelector('[data-adicionar-alimento="queijo-prato"]')!);
    fireEvent.change(document.querySelector("[data-editor-busca]")!, { target: { value: "bacon" } });
    fireEvent.click(document.querySelector('[data-adicionar-alimento="bacon"]')!);
    fireEvent.click(document.querySelector('[data-adicionar-alimento="bacon"]')!);

    // Fecha o editor e confere que o semáforo ficou vermelho com botão de aplicar troca
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(document.querySelector("[data-dica-aplicar-troca]")).not.toBeNull());

    const kcalAntes = Number(document.querySelector("[data-semaforo-kcal]")!.getAttribute("data-semaforo-kcal"));
    fireEvent.click(document.querySelector("[data-dica-aplicar-troca]")!);
    await waitFor(() => {
      const kcalDepois = Number(document.querySelector("[data-semaforo-kcal]")!.getAttribute("data-semaforo-kcal"));
      expect(kcalDepois).toBeLessThan(kcalAntes);
    });
  });

  it("permite escolher Montar do zero (avulso) e ver as dicas aparecerem conforme preenche", async () => {
    render(<MinhaDieta userId="u-teste-2" />);
    fireEvent.click(document.querySelector("[data-setup-avancar]")!);
    fireEvent.click(document.querySelector('[data-modelo-opcao="personalizado"]')!);
    fireEvent.click(document.querySelector("[data-modelo-confirmar]")!);

    await waitFor(() => expect(document.querySelector('[data-card-semaforo="neutro"]')).not.toBeNull());
    expect(document.querySelector('[data-dica-id="vazio"]')).not.toBeNull();

    // Adiciona frango no almoço
    fireEvent.click(document.querySelector('[data-refeicao-interativa="almoco"] button')!);
    await waitFor(() => expect(document.querySelector('[data-editor-refeicao="almoco"]')).not.toBeNull());
    fireEvent.change(document.querySelector("[data-editor-busca]")!, { target: { value: "frango" } });
    fireEvent.click(await screen.findByText("Peito de frango grelhado"));
    expect(Number(document.querySelector("[data-semaforo-kcal]")!.getAttribute("data-semaforo-kcal"))).toBeGreaterThan(200);
  });
});
