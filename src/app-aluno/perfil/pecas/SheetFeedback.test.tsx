import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const enviarMock = vi.fn();

vi.mock("@/feedback/api", async (orig) => {
  const real = await orig<typeof import("@/feedback/api")>();
  return {
    ...real,
    enviarFeedbackComFoto: (...args: unknown[]) => enviarMock(...args),
  };
});

import { SheetFeedback } from "./SheetFeedback";

describe("SheetFeedback (Bloco 2)", () => {
  beforeEach(() => {
    enviarMock.mockReset().mockResolvedValue({ id: "fb-1" });
    URL.createObjectURL = vi.fn(() => "blob:mock-preview");
    URL.revokeObjectURL = vi.fn();
  });

  it("permite escolher categoria, anexar foto e enviar feedback", async () => {
    render(<SheetFeedback aberto aoMudar={() => {}} />);

    fireEvent.click(document.querySelector('[data-feedback-tipo="melhoria"]')!);
    fireEvent.change(document.querySelector("[data-feedback-mensagem]")!, {
      target: { value: "Adicionar filtro por músculo na biblioteca" },
    });

    const arquivo = new File(["fake-png"], "print.png", { type: "image/png" });
    fireEvent.change(document.querySelector("[data-feedback-input-foto]")!, {
      target: { files: [arquivo] },
    });

    expect(await screen.findByText("print.png")).toBeInTheDocument();

    fireEvent.click(document.querySelector("[data-feedback-enviar]")!);

    await waitFor(() => expect(enviarMock).toHaveBeenCalledTimes(1));
    expect(enviarMock.mock.calls[0][0]).toMatchObject({
      tipo: "melhoria",
      mensagem: "Adicionar filtro por músculo na biblioteca",
      arquivo,
    });
    expect(await screen.findByText(/Recebemos seu feedback/)).toBeInTheDocument();
  });
});
