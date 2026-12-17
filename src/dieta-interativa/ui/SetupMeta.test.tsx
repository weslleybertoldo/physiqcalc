import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { calcularIdadeNascimento } from "@/lib/nascimento";
import { SetupMeta } from "./SetupMeta";

describe("SetupMeta — reaproveita data de nascimento bloqueada", () => {
  it("exibe campo bloqueado com a data de nascimento e usa a idade calculada em vez de 28", () => {
    const aoContinuar = vi.fn();
    const idadeEsperada = calcularIdadeNascimento("1997-05-18");
    const { container } = render(
      <SetupMeta
        inicial={null}
        objetivoSugerido="recomposicao"
        dataNascimento="1997-05-18"
        aoContinuar={aoContinuar}
      />,
    );

    expect(container.querySelector("[data-campo='setup-idade']")).toBeNull();
    const bloqueado = container.querySelector("[data-campo='setup-idade-bloqueada']");
    expect(bloqueado).toBeTruthy();
    expect(bloqueado?.textContent).toContain("18/05/1997");
    expect(bloqueado?.textContent).toContain(`${idadeEsperada} anos`);

    fireEvent.click(container.querySelector("[data-setup-avancar]")!);
    expect(aoContinuar).toHaveBeenCalledWith(
      expect.objectContaining({
        idade: idadeEsperada,
        objetivo: "recomposicao",
      }),
    );
  });

  it("mantém o campo editável de idade quando não há data de nascimento prévia", () => {
    const { container } = render(<SetupMeta inicial={null} aoContinuar={vi.fn()} />);
    expect(container.querySelector("[data-campo='setup-idade']")).toBeTruthy();
    expect(container.querySelector("[data-campo='setup-idade-bloqueada']")).toBeNull();
    expect(screen.getByText("Idade (anos)")).toBeInTheDocument();
  });
});
