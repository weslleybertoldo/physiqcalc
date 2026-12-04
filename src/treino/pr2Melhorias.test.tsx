import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { aplicarSubstituicoes, type ExercicioAlvo, type ItemTreino, type Substituicao } from "@/lib/substituicaoExercicio";
import { adicionarExercicioNoDia, JaEstaNoTreino, removerExercicioAdicionadoNoDia } from "./troca";
import { SheetOpcoesTreino } from "./ui/SheetOpcoesTreino";
import { cancelarDescansoSalvo, LS_DESCANSO } from "./useDescanso";

const cancelNotifMock = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/nativeNotifications", () => ({
  cancelTimerNotification: (...a: unknown[]) => cancelNotifMock(...a),
  requestNotificationPermission: vi.fn().mockResolvedValue(undefined),
  showTimerFinishedNotification: vi.fn().mockResolvedValue(undefined),
  startTimerNotifications: vi.fn().mockResolvedValue(undefined),
}));

describe("PR 2 — Adicionar novo exercício só hoje, aba Acessos e Descanso", () => {
  beforeEach(() => {
    cancelNotifMock.mockClear();
    localStorage.clear();
  });

  it("aplicarSubstituicoes anexa exercício extra só no dia e não altera outros dias", () => {
    const baseEx: ExercicioAlvo = { id: "ex-1", nome: "Supino Reto", grupo_muscular: "Peitoral", emoji: "🏋️" };
    const extraEx: ExercicioAlvo = { id: "ex-extra", nome: "Crucifixo Máquina", grupo_muscular: "Peitoral", emoji: "💪" };
    const mapa = new Map<string, ExercicioAlvo>([
      [baseEx.id, baseEx],
      [extraEx.id, extraEx],
    ]);
    const itens: ItemTreino[] = [{ exercicio_id: baseEx.id, ordem: 1, tb_exercicios: baseEx }];
    const subs: Substituicao[] = [
      {
        grupo_id: "g-1",
        slot_idx: 0,
        exercicio_origem_id: "extra:ex-extra",
        exercicio_novo_id: "ex-extra",
        exercicio_novo_usuario_id: null,
        data_treino: "2026-12-04",
        created_at: "2026-12-04T10:00:00Z",
      },
    ];

    const hoje = aplicarSubstituicoes(itens, subs, { grupoId: "g-1", slotIdx: 0, dateKey: "2026-12-04" }, mapa);
    expect(hoje).toHaveLength(2);
    expect(hoje[1].exercicio_id).toBe("ex-extra");
    expect(hoje[1].adicionadoNoDia).toBe(true);

    const amanha = aplicarSubstituicoes(itens, subs, { grupoId: "g-1", slotIdx: 0, dateKey: "2026-12-05" }, mapa);
    expect(amanha).toHaveLength(1);
    expect(amanha[0].exercicio_id).toBe("ex-1");
  });

  it("adicionarExercicioNoDia grava com prefixo extra:, bloqueia duplicata e remove só do dia", async () => {
    const linhas: Array<{ id: string; origem: string }> = [];
    const db = {
      getAll: vi.fn(async (_sql: string, params?: unknown[]) => {
        const origem = String(params?.[3] ?? "");
        return linhas.filter((l) => l.origem === origem);
      }),
      execute: vi.fn(async (sql: string, params?: unknown[]) => {
        if (sql.includes("INSERT INTO exercicio_substituicao_usuario")) {
          linhas.push({ id: "row-1", origem: String(params?.[3] ?? "") });
        } else if (sql.includes("DELETE FROM exercicio_substituicao_usuario")) {
          const origem = String(params?.[3] ?? "");
          const idx = linhas.findIndex((l) => l.origem === origem);
          if (idx >= 0) linhas.splice(idx, 1);
        }
      }),
    };
    const alvo = { userId: "u-1", grupoId: "g-1", slotIdx: 0, dateKey: "2026-12-04" };

    await adicionarExercicioNoDia(db as never, alvo, { id: "ex-extra" });
    expect(linhas).toHaveLength(1);
    expect(linhas[0].origem).toBe("extra:ex-extra");

    await expect(adicionarExercicioNoDia(db as never, alvo, { id: "ex-extra" })).rejects.toBeInstanceOf(JaEstaNoTreino);

    await removerExercicioAdicionadoNoDia(db as never, alvo, "ex-extra");
    expect(linhas).toHaveLength(0);
  });

  it("SheetOpcoesTreino exibe 'Adicionar novo exercício' quando liberado e oculta quando bloqueado pelo personal", () => {
    const props = {
      aberto: true,
      aoMudar: vi.fn(),
      nome: "Costa + bíceps",
      concluido: false,
      aoTrocar: vi.fn(),
      aoAdicionarExercicio: vi.fn(),
      aoAlternarConcluido: vi.fn(),
      aoReordenar: vi.fn(),
      aoOrdemPadrao: vi.fn(),
      aoAcademia: vi.fn(),
      aoTirarDoDia: vi.fn(),
    };

    const { rerender } = render(<SheetOpcoesTreino {...props} podeAdicionarExercicio={true} />);
    expect(screen.getByText("Adicionar novo exercício")).toBeInTheDocument();
    expect(screen.queryByText("Adicionar outro treino neste dia")).toBeNull();

    rerender(<SheetOpcoesTreino {...props} podeAdicionarExercicio={false} />);
    expect(screen.queryByText("Adicionar novo exercício")).toBeNull();
  });

  it("cancelarDescansoSalvo limpa o estado salvo e cancela a notificação nativa", () => {
    localStorage.setItem(LS_DESCANSO, JSON.stringify({ ativo: true }));
    cancelarDescansoSalvo();
    expect(localStorage.getItem(LS_DESCANSO)).toBeNull();
    expect(cancelNotifMock).toHaveBeenCalledTimes(1);
  });
});
