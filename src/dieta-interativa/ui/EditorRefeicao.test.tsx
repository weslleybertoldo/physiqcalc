import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProvedorConfirmar } from "@/ui/premium/Confirmar";
import type { AvaliacaoRefeicao, RefeicaoInterativa } from "../tipos";
import { EditorRefeicao } from "./EditorRefeicao";

const avaliacaoExemplo: AvaliacaoRefeicao = {
  id: "cafe",
  nome: "Café da manhã",
  totais: { kcal: 219, proteina_g: 20, carboidrato_g: 1, gordura_g: 14, fibra_g: 0 },
  meta_kcal: 450,
  cor: "verde",
  rotulo: "NA META",
  motivo: "Dentro da meta",
};

const refeicaoExemplo: RefeicaoInterativa = {
  id: "cafe",
  nome: "Café da manhã",
  horario: "07:30",
  peso_meta: 0.22,
  concluida: false,
  itens: [
    {
      id: "i1",
      alimento_id: "ovo-inteiro",
      nome: "Ovo de galinha cozido/mexido",
      gramas: 150,
      kcal_100g: 146,
      proteina_100g: 13.3,
      carboidrato_100g: 0.6,
      gordura_100g: 9.5,
      fibra_100g: 0,
      alto_em_gordura: false,
    },
  ],
};

describe("EditorRefeicao — dupla confirmação ao remover alimento e apagar refeição", () => {
  it("pede confirmação antes de remover um alimento da refeição", async () => {
    const aoRemoverItem = vi.fn();
    render(
      <ProvedorConfirmar>
        <EditorRefeicao
          refeicao={refeicaoExemplo}
          avaliacao={avaliacaoExemplo}
          meusAlimentos={[]}
          aoFechar={vi.fn()}
          aoMudarGramas={vi.fn()}
          aoRemoverItem={aoRemoverItem}
          aoAdicionarAlimento={vi.fn()}
          aoTrocarItem={vi.fn()}
          aoCriarAlimentoProprio={vi.fn() as never}
        />
      </ProvedorConfirmar>,
    );

    const btnRemover = await screen.findByRole("button", { name: "Remover Ovo de galinha cozido/mexido" });
    fireEvent.click(btnRemover);

    expect(await screen.findByText("Remover alimento?")).toBeInTheDocument();
    expect(aoRemoverItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByText("Remover alimento?")).not.toBeInTheDocument());
    expect(aoRemoverItem).not.toHaveBeenCalled();

    fireEvent.click(btnRemover);
    expect(await screen.findByText("Remover alimento?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remover" }));
    await waitFor(() => expect(aoRemoverItem).toHaveBeenCalledWith("cafe", "i1"));
  });

  it("pede confirmação antes de apagar a refeição", async () => {
    const aoExcluirRefeicao = vi.fn();
    const aoFechar = vi.fn();
    render(
      <ProvedorConfirmar>
        <EditorRefeicao
          refeicao={refeicaoExemplo}
          avaliacao={avaliacaoExemplo}
          meusAlimentos={[]}
          aoFechar={aoFechar}
          aoMudarGramas={vi.fn()}
          aoRemoverItem={vi.fn()}
          aoAdicionarAlimento={vi.fn()}
          aoTrocarItem={vi.fn()}
          aoCriarAlimentoProprio={vi.fn() as never}
          aoExcluirRefeicao={aoExcluirRefeicao}
        />
      </ProvedorConfirmar>,
    );

    const btnApagar = await screen.findByText("Apagar esta refeição");
    fireEvent.click(btnApagar);

    expect(await screen.findByText("Apagar refeição?")).toBeInTheDocument();
    expect(aoExcluirRefeicao).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(aoExcluirRefeicao).toHaveBeenCalledWith("cafe"));
    expect(aoFechar).toHaveBeenCalled();
  });
});
