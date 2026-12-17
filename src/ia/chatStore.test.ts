import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SnapshotAnonimizado } from "./tipos";

const h = vi.hoisted(() => ({
  perguntar: vi.fn(),
  lerEstado: vi.fn(async () => ({ uso_hoje: 1, limite_diario: 20, ciclo: {}, avaliacoes: [] })),
}));

vi.mock("./api", () => ({
  perguntarPhysiqIa: (...a: unknown[]) => h.perguntar(...a),
  lerEstadoIa: () => h.lerEstado(),
}));

import { _resetarChatIaMemoria, enviarPerguntaChatIa, limparChatIa, obterEstadoChatIa } from "./chatStore";

const snapshotFake = { periodo_dias: 14 } as unknown as SnapshotAnonimizado;

describe("chatStore da Physiq IA — sobrevive à troca de aba e reabertura", () => {
  beforeEach(() => {
    localStorage.clear();
    _resetarChatIaMemoria();
    h.perguntar.mockReset();
  });

  it("persiste a pergunta e a resposta mesmo se o componente desmontar no meio da requisição", async () => {
    let resolver!: (v: unknown) => void;
    h.perguntar.mockReturnValue(new Promise((r) => { resolver = r; }));

    const promessa = enviarPerguntaChatIa("u-ia-1", "Posso trocar pão por tapioca?", snapshotFake);

    // Logo após enviar, pergunta já está salva e estado está enviando
    expect(obterEstadoChatIa("u-ia-1").enviando).toBe(true);
    expect(obterEstadoChatIa("u-ia-1").mensagens).toHaveLength(1);

    // Simula resposta chegando depois de o usuário sair da aba
    resolver({
      ok: true,
      titulo: "Troca equivalente",
      resposta: "Sim! 50g de pão equivalem a ~65g de tapioca.",
      troca_sugerida: null,
      referencias: [],
      provedor: "nvidia",
      uso_hoje: 1,
      limite_diario: 20,
    });
    await promessa;

    expect(obterEstadoChatIa("u-ia-1").enviando).toBe(false);
    expect(obterEstadoChatIa("u-ia-1").mensagens).toHaveLength(2);

    // Simula recarregamento completo (limpa memória; deve restaurar do localStorage)
    _resetarChatIaMemoria();
    const restaurado = obterEstadoChatIa("u-ia-1");
    expect(restaurado.mensagens).toHaveLength(2);
    expect(restaurado.mensagens[0].texto).toBe("Posso trocar pão por tapioca?");
    expect(restaurado.mensagens[1].texto).toContain("65g de tapioca");

    // Mantém antes de 24h de inatividade
    const quase24h = Date.now() + 23 * 60 * 60 * 1000;
    expect(obterEstadoChatIa("u-ia-1", quase24h).mensagens).toHaveLength(2);

    // Expira automaticamente após 24h de inatividade
    const depois24h = Date.now() + 24 * 60 * 60 * 1000 + 1000;
    expect(obterEstadoChatIa("u-ia-1", depois24h).mensagens).toEqual([]);

    // Limpar explicitamente (Encerrar conversa) apaga da memória e do localStorage
    limparChatIa("u-ia-1");
    _resetarChatIaMemoria();
    expect(obterEstadoChatIa("u-ia-1").mensagens).toEqual([]);
  });
});
