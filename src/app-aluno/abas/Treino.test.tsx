import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProvedorConfirmar } from "@/ui/premium/Confirmar";

// A aba Treino nova (W8) sobre um SQLite falso do PowerSync: a mesma leitura que a tela faz, sem rede.
const h = vi.hoisted(() => {
  const cache = new Map<string, unknown[]>();
  const estado = {
    dados: {} as Record<string, unknown[]>,
    situacao: null as null | Record<string, unknown>,
    isStaff: false,
  };
  const chave = (sql: string) => {
    const s = sql.replace(/\s+/g, " ");
    if (s.includes("FROM physiq_profiles")) return "perfil";
    if (s.includes("FROM tb_grupos_treino ORDER")) return "grupos";
    if (s.includes("FROM tb_grupos_treino_usuario")) return "gruposPessoais";
    if (s.includes("FROM tb_semana_treinos s")) return "semana";
    if (s.includes("FROM tb_semana_dia_config")) return "diaConfig";
    if (s.includes("FROM tb_treino_dia_override")) return "overrides";
    if (s.includes("SELECT DISTINCT data_treino FROM tb_treino_concluido")) return "concluidosMes";
    if (s.includes("FROM tb_treino_concluido")) return "concluidos";
    if (s.includes("FROM tb_grupos_exercicios ge")) return "gruposEx";
    if (s.includes("FROM tb_grupos_exercicios_usuario geu")) return "gruposExUsuario";
    if (s.includes("FROM tb_exercicios_usuario")) return "exUsuario";
    if (s.includes("FROM tb_exercicios")) return "catalogo";
    if (s.includes("FROM exercicio_substituicao_usuario")) return "subst";
    if (s.includes("FROM tb_series_padrao_usuario")) return "seriesPadrao";
    if (s.includes("FROM tb_academias")) return "academias";
    if (s.includes("FROM tb_treino_series")) return "series";
    if (s.includes("FROM treino_historico")) return "historico";
    return "outro";
  };
  const db = {
    getAll: vi.fn(async (sql: string) => (sql.includes("SELECT 1 FROM tb_exercicios") ? [{ 1: 1 }] : [])),
    execute: vi.fn(async () => {}),
    getUploadQueueStats: vi.fn(async () => ({ count: 0 })),
  };
  return { cache, estado, chave, db };
});

vi.mock("@powersync/react", () => ({
  usePowerSync: () => h.db,
  // referência estável por consulta (como o watch do PowerSync): senão cada render re-dispara os efeitos
  useQuery: (sql: string) => {
    const k = h.chave(sql);
    if (!h.cache.has(k)) h.cache.set(k, h.estado.dados[k] ?? []);
    return { data: h.cache.get(k), isLoading: false, isFetching: false, error: undefined };
  },
  useStatus: () => ({ connected: true, hasSynced: true, dataFlowStatus: {} }),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", user_metadata: {} }, isStaff: h.estado.isStaff }) }));
vi.mock("@/nucleo/sessao", () => ({ useSessao: () => ({ situacao: h.estado.situacao }) }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false }, registerPlugin: () => ({}) }));
vi.mock("@/app-aluno/perfil/pecas/SheetSom", () => ({ SheetSom: () => null }));
vi.mock("@/lib/nativeNotifications", () => ({
  MARCOS_TREINO_LONGO_MIN: [90, 120, 180],
  formatMarcoTreinoLongo: (m: number) => `${m}min`,
  agendarAvisosTreinoLongo: vi.fn(async () => {}),
  cancelarAvisosTreinoLongo: vi.fn(async () => {}),
  avisarTreinoLongoWeb: vi.fn(),
  requestNotificationPermission: vi.fn(async () => {}),
  startTimerNotifications: vi.fn(async () => {}),
  showTimerFinishedNotification: vi.fn(async () => {}),
  cancelTimerNotification: vi.fn(async () => {}),
}));
vi.mock("@/treino/ui/TrocarExercicio", () => ({ TrocarExercicio: ({ alvo }: { alvo: unknown }) => (alvo ? <div data-testid="modal-trocar">trocar</div> : null) }));
vi.mock("@/components/treinos/SeletorAcademia", () => ({ default: () => <div>seletor</div> }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }));

import Treino from "./Treino";

const EX = (id: string, nome: string, grupo = "Peitoral") => ({ id, nome, grupo_muscular: grupo, emoji: "", tipo: null, imagem_url: null, subgrupo: null, dica: "Desça devagar" });
const serie = (exercicio_id: string, numero_serie: number, concluida: boolean, peso = 60, reps = 10) => ({
  id: `${exercicio_id}-${numero_serie}`, exercicio_id, exercicio_usuario_id: null, slot_idx: 0, numero_serie, peso, reps, concluida: concluida ? 1 : 0,
  data_treino: "2026-10-01", academia_nome: null, tempo_segundos: null, distancia_km: null, pace_segundos_km: null,
});

function comTreino() {
  h.estado.dados = {
    perfil: [{ nome: "Rafa", foto_url: null, tempo_descanso_segundos: 45, series_padrao_qtd: 3, series_travadas: 0 }],
    grupos: [{ id: "g1", nome: "Peito e Tríceps" }],
    semana: [
      { dia_semana: "QUI", slot_idx: 0, grupo_id: "g1", grupo_usuario_id: null, extra: 0, grupo_treino_id: "g1", grupo_treino_nome: "Peito e Tríceps" },
      { dia_semana: "SEX", slot_idx: 0, grupo_id: "g1", grupo_usuario_id: null, extra: 0, grupo_treino_id: "g1", grupo_treino_nome: "Peito e Tríceps" },
    ],
    concluidos: [{ data_treino: "2026-09-28", slot_idx: 0 }],
    gruposEx: [
      { grupo_id: "g1", exercicio_id: "e1", ordem: 0, ex_id: "e1", ex_nome: "Supino reto com barra", ex_grupo_muscular: "Peitoral", ex_emoji: "", ex_tipo: null, ex_imagem_url: null, ex_subgrupo: null, ex_dica: null },
      { grupo_id: "g1", exercicio_id: "e2", ordem: 1, ex_id: "e2", ex_nome: "Crucifixo com halteres", ex_grupo_muscular: "Peitoral", ex_emoji: "", ex_tipo: null, ex_imagem_url: null, ex_subgrupo: null, ex_dica: null },
    ],
    catalogo: [EX("e1", "Supino reto com barra"), EX("e2", "Crucifixo com halteres")],
    seriesPadrao: [{ grupo_id: "g1", grupo_usuario_id: null, exercicio_id: "e1", exercicio_usuario_id: null, num_series: 4, reps_alvo: "10", descanso_segundos: 60, carga_sugerida_kg: 60, observacao: null }],
    series: [serie("e1", 1, true), serie("e1", 2, true), serie("e1", 3, true), serie("e1", 4, true), serie("e2", 1, true, 14, 12), serie("e2", 2, false, 14, 12), serie("e2", 3, false, 14, 12)],
  };
}

function abrir() {
  return render(
    <ProvedorConfirmar>
      <MemoryRouter useTransitions={false} initialEntries={["/treino"]}>
        <Treino />
      </MemoryRouter>
    </ProvedorConfirmar>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 9, 1, 9, 0, 0)); // quinta 01/10/2026
  h.cache.clear();
  h.estado.dados = {};
  h.estado.isStaff = false;
  h.estado.situacao = { master: false, contas: [], matriculas: [{ id: "m1", app: false, ativo: true, modulos: ["treino"] }] };
  localStorage.clear();
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} unobserve() {} });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("aba Treino (tela 2)", () => {
  it("faixa Seg–Dom, card do treino e a lista com a prescrição (NF1) e o exercício atual", async () => {
    comTreino();
    abrir();
    expect(await screen.findByText("Treino")).toBeInTheDocument();
    const hoje = document.querySelector('[data-dia="2026-10-01"]')!;
    expect(hoje.getAttribute("aria-current")).toBe("date");
    expect(document.querySelector('[data-dia="2026-09-28"]')!.getAttribute("data-dia-estado")).toBe("feito");
    expect(document.querySelector('[data-dia="2026-10-02"]')!.getAttribute("data-dia-estado")).toBe("treino");
    expect(document.querySelector('[data-dia="2026-10-03"]')!.getAttribute("data-dia-estado")).toBe("livre");

    await waitFor(() => expect(document.querySelector("[data-treino-feitos]")?.textContent).toBe("1 de 2 exercícios feitos"));
    expect(document.querySelector("[data-treino-nome]")?.textContent).toBe("Peito e Tríceps");
    expect(document.querySelector("[data-treino-chip]")?.textContent).toBe("TREINO A");
    expect(document.querySelector("[data-treino-series]")?.textContent).toContain("7 séries");
    expect(document.querySelector("[data-treino-pct]")?.textContent).toBe("50%");

    const supino = document.querySelector('[data-exercicio-id="e1"]')!;
    expect(supino.getAttribute("data-exercicio-estado")).toBe("feito");
    expect(supino.querySelector("[data-exercicio-linha]")?.textContent).toBe("4 × 10 · 60 s · 60 kg");
    const cruc = document.querySelector('[data-exercicio-id="e2"]')!;
    expect(cruc.getAttribute("data-exercicio-estado")).toBe("atual");
    expect(cruc.querySelector("[data-exercicio-linha]")?.textContent).toBe("Série 2 de 3 · 3 × 12 · 45 s");
    expect(cruc.querySelector("[data-exercicio-carga]")?.textContent).toBe("14 kg");
  });

  it("tocar no exercício abre as séries e as ações (ficha, histórico, anotações, trocar, remover); Trocar abre o modal de hoje", async () => {
    comTreino();
    abrir();
    const abrirEx = await waitFor(() => {
      const b = document.querySelector('[data-exercicio-id="e2"] [data-exercicio-abrir]');
      expect(b).not.toBeNull();
      return b as HTMLElement;
    });
    fireEvent.click(abrirEx);
    const painel = document.querySelector('[data-exercicio-id="e2"] [data-exercicio-painel]')!;
    expect([...painel.querySelectorAll("[data-acao-exercicio]")].map((b) => b.getAttribute("data-acao-exercicio"))).toEqual(["ficha", "historico", "anotacoes", "trocar", "remover"]);
    expect(painel.querySelectorAll("[data-serie]")).toHaveLength(3);
    expect(painel.querySelectorAll("[data-serie-ok]")).toHaveLength(2); // S1 feita, S2 e S3 com OK
    fireEvent.click(painel.querySelector('[data-acao-exercicio="trocar"]')!);
    expect(await screen.findByTestId("modal-trocar")).toBeInTheDocument();
  });

  it("hml-18a: tirar o treino do dia pede a confirmação do app — Cancelar não apaga as séries; Tirar do dia apaga", async () => {
    comTreino();
    h.db.execute.mockClear();
    abrir();
    // as séries DESTE dia (a limpeza das antigas, "data_treino < ?", roda sozinha ao abrir)
    const apagou = () => h.db.execute.mock.calls.some((c: unknown[]) => String(c[0]).startsWith("DELETE FROM tb_treino_series WHERE user_id = ? AND data_treino = ? AND slot_idx = ?"));
    fireEvent.click(await screen.findByRole("button", { name: "Opções do treino" }));
    fireEvent.click(await screen.findByText("Tirar este treino do dia"));
    let dialogo = await screen.findByRole("alertdialog");
    expect(dialogo).toHaveTextContent('Tirar "Peito e Tríceps"');
    expect(dialogo.querySelector("[data-confirmar-ok]")).toHaveTextContent("Tirar do dia");
    fireEvent.click(dialogo.querySelector("[data-confirmar-cancelar]")!);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(apagou()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Opções do treino" }));
    fireEvent.click(await screen.findByText("Tirar este treino do dia"));
    dialogo = await screen.findByRole("alertdialog");
    fireEvent.click(dialogo.querySelector("[data-confirmar-ok]")!);
    await waitFor(() => expect(apagou()).toBe(true));
  });

  it("aluno sem profissional num dia sem treino: \"Montar o meu\" e \"Usar um treino pronto\"", async () => {
    h.estado.situacao = { master: false, contas: [], matriculas: [{ id: "m1", app: true, ativo: true, modulos: ["treino"] }] };
    h.estado.dados = { perfil: [{ nome: "Ana" }] };
    abrir();
    expect(await screen.findByText("Nenhum treino para este dia")).toBeInTheDocument();
    expect(screen.getByText("Montar o meu")).toBeInTheDocument();
    expect(screen.getByText("Usar um treino pronto")).toBeInTheDocument();
    expect(document.querySelector("[data-sem-treino-adicionar]")).toBeNull();
  });

  it("aluno com profissional num dia sem treino: \"Adicionar treino\" (sem o treino pronto)", async () => {
    h.estado.dados = { perfil: [{ nome: "Rafa" }] };
    abrir();
    expect(await screen.findByText("Adicionar treino")).toBeInTheDocument();
    expect(screen.queryByText("Usar um treino pronto")).toBeNull();
    fireEvent.click(screen.getByText("Adicionar treino"));
    expect(await screen.findByText("Sem treino neste dia (descanso)")).toBeInTheDocument();
    expect(screen.getByText("Montar o meu")).toBeInTheDocument();
  });

  it("o profissional no app de aluno tem o atalho para o Painel (o aluno comum não)", async () => {
    comTreino();
    const { unmount } = abrir();
    await screen.findByText("Treino");
    expect(document.querySelector("[data-treino-painel]")).toBeNull();
    unmount();
    h.cache.clear();
    h.estado.isStaff = true;
    abrir();
    await screen.findByText("Treino");
    expect(document.querySelector("[data-treino-painel]")).not.toBeNull();
  });

  it("exercício com todas as séries feitas: o nome e a linha de baixo ficam cinza e riscados; o atual não", async () => {
    comTreino();
    abrir();
    await waitFor(() => expect(document.querySelector('[data-exercicio-id="e1"]')?.getAttribute("data-exercicio-estado")).toBe("feito"));
    const feito = document.querySelector('[data-exercicio-id="e1"]')!;
    expect(feito.querySelector("[data-exercicio-nome]")!.className).toMatch(/\bline-through\b.*\btext-texto-3\b|\btext-texto-3\b.*\bline-through\b/);
    expect(feito.querySelector("[data-exercicio-linha]")!.className).toContain("line-through");
    expect(feito.querySelector("[data-exercicio-ficha]")!.className).toContain("grayscale");
    const atual = document.querySelector('[data-exercicio-id="e2"]')!;
    expect(atual.querySelector("[data-exercicio-nome]")!.className).not.toContain("line-through");
    expect(atual.querySelector("[data-exercicio-linha]")!.className).not.toContain("line-through");
  });

  it("cronômetro rodando: pílula vermelha com o tempo no cabeçalho", async () => {
    comTreino();
    localStorage.setItem("physiq_workout_timer", JSON.stringify({ ativo: true, startedAt: Date.now() - (32 * 60 + 10) * 1000, dateKey: "2026-10-01", grupoNome: "Peito e Tríceps", avisos: [] }));
    abrir();
    const pilula = await waitFor(() => {
      const p = document.querySelector("[data-pilula-tempo]");
      expect(p).not.toBeNull();
      return p!;
    });
    expect(pilula.textContent).toMatch(/32:1\d/);
    expect(pilula.className).toContain("pq-chip-r");
    expect(document.querySelector("[data-comecar-treino]")).toBeNull();
  });
});

// A aba abre SEMPRE com o treino minimizado — só o cartão-resumo — e finalizar o treino minimiza (pedido do Weslley, 26/10/2026);
// tocar no nome do treino mostra/esconde os exercícios (22/10/2026).
describe("aba Treino — o treino minimizado", () => {
  const lista = () => document.querySelector("[data-exercicios-minimizados]")!;
  const nome = () =>
    waitFor(() => {
      const b = document.querySelector("[data-treino-nome] [data-treino-minimizar]");
      expect(b).not.toBeNull();
      return b as HTMLElement;
    });
  const cronometro = (dateKey: string) =>
    localStorage.setItem("physiq_workout_timer", JSON.stringify({ ativo: true, startedAt: Date.now() - 10 * 60 * 1000, dateKey, grupoNome: "Peito e Tríceps", avisos: [] }));

  it("abre minimizado (o cartão-resumo à mostra; a lista escondida e sem toque); tocar no nome mostra e esconde; reabrir a aba volta minimizado", async () => {
    comTreino();
    const { unmount } = abrir();
    const botao = await nome();
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "1");
    expect(lista()).toHaveAttribute("inert");
    expect(lista().querySelector('[data-exercicio-id="e1"]')).not.toBeNull(); // escondida, não apagada
    await waitFor(() => expect(document.querySelector("[data-treino-feitos]")?.textContent).toBe("1 de 2 exercícios feitos"));
    expect(document.querySelector("[data-treino-pct]")?.textContent).toBe("50%");
    expect(document.querySelector("[data-comecar-treino]")).not.toBeNull();
    fireEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "0");
    expect(lista()).not.toHaveAttribute("inert");
    fireEvent.click(botao);
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "1");
    fireEvent.click(botao);
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "0");
    unmount();
    abrir();
    expect(await nome()).toHaveAttribute("aria-expanded", "false");
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "1");
    expect(localStorage.getItem("physiq_treino_minimizado")).toBeNull();
  });

  it("a lista já nasce fechada (não abre e fecha enquanto a ordem carrega)", async () => {
    comTreino();
    // cada troca do atributo, com o valor de antes: nascer "1" e não mudar = nenhum registro
    const antes: (string | null)[] = [];
    const obs = new MutationObserver((rs) => rs.forEach((r) => antes.push(r.oldValue)));
    obs.observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["data-exercicios-minimizados"] });
    abrir();
    expect(await nome()).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(lista().querySelector('[data-exercicio-id="e1"]')).not.toBeNull());
    obs.takeRecords().forEach((r) => antes.push(r.oldValue));
    obs.disconnect();
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "1");
    expect(antes).toEqual([]);
  });

  it("treino sem nenhum exercício (ainda carregando, ou todos removidos): minimizado, o nome continua tocável e mostra a lista", async () => {
    comTreino();
    h.estado.dados.gruposEx = [];
    abrir();
    const botao = await nome();
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "1");
    fireEvent.click(botao);
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "0");
    expect(lista()).toHaveTextContent("Nenhum exercício neste treino.");
    // aberta e sem exercício, o nome volta a ser só o nome (nada a minimizar)
    expect(document.querySelector("[data-treino-minimizar]")).toBeNull();
  });

  it("o cronômetro rodando NESTE treino: a aba abre com a lista à mostra (o treino não some no meio)", async () => {
    comTreino();
    cronometro("2026-10-01");
    abrir();
    expect(await nome()).toHaveAttribute("aria-expanded", "true");
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "0");
  });

  it("o cronômetro rodando em OUTRO dia: o treino de hoje abre minimizado", async () => {
    comTreino();
    cronometro("2026-09-30");
    abrir();
    expect(await nome()).toHaveAttribute("aria-expanded", "false");
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "1");
  });

  it("\"Começar treino\" mostra a lista", async () => {
    comTreino();
    abrir();
    expect(await nome()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(document.querySelector("[data-comecar-treino]")!);
    await waitFor(() => expect(lista()).toHaveAttribute("data-exercicios-minimizados", "0"));
  });

  it("\"Reordenar exercícios\" mostra a lista", async () => {
    comTreino();
    abrir();
    await nome();
    fireEvent.click(screen.getByRole("button", { name: "Opções do treino" }));
    fireEvent.click(await screen.findByText("Reordenar exercícios"));
    await waitFor(() => expect(lista()).toHaveAttribute("data-exercicios-minimizados", "0"));
  });

  it("\"Marcar como concluído\" minimiza o treino aberto (o cartão fica com TREINO CONCLUÍDO)", async () => {
    comTreino();
    abrir();
    fireEvent.click(await nome());
    expect(lista()).toHaveAttribute("data-exercicios-minimizados", "0");
    fireEvent.click(screen.getByRole("button", { name: "Opções do treino" }));
    fireEvent.click(await screen.findByText("Marcar como concluído"));
    await waitFor(() => expect(lista()).toHaveAttribute("data-exercicios-minimizados", "1"));
    expect(document.querySelector("[data-treino-feito]")).toHaveTextContent("TREINO CONCLUÍDO");
  });

  it("\"Sim, finalizar\" do cronômetro (todas as séries feitas) minimiza o treino", async () => {
    comTreino();
    h.estado.dados.series = h.estado.dados.series.map((s) => ({ ...(s as Record<string, unknown>), concluida: 1 }));
    cronometro("2026-10-01");
    abrir();
    expect(await nome()).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(await screen.findByRole("button", { name: /Sim, finalizar/ }));
    await waitFor(() => expect(lista()).toHaveAttribute("data-exercicios-minimizados", "1"));
    expect(await screen.findByText("Treino finalizado!")).toBeInTheDocument();
  });
});

describe("botão + no topo da aba Treino (fora do menu do treino)", () => {
  it("com treino no dia: tocar no + ao lado do calendário abre a lista de treinos e adiciona outro slot sem precisar abrir Opções", async () => {
    comTreino();
    h.estado.dados.grupos = [
      { id: "g1", nome: "Peito e Tríceps" },
      { id: "g2", nome: "Costas e Bíceps" },
    ];
    h.db.execute.mockClear();
    abrir();
    const botaoMais = await screen.findByRole("button", { name: "Adicionar treino neste dia" });
    expect(botaoMais).toHaveAttribute("data-treino-adicionar");
    fireEvent.click(botaoMais);
    expect(await screen.findByText("Adicionar treino no dia")).toBeInTheDocument();
    expect(screen.queryByText("Sem treino neste dia (descanso)")).toBeNull();
    fireEvent.click(await screen.findByText("Costas e Bíceps"));
    await waitFor(() =>
      expect(h.db.execute).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO tb_treino_dia_override"),
        expect.arrayContaining(["u1", "2026-10-01", 1, "g2", null]),
      ),
    );
  });

  it("em dia sem treino: o botão + também aparece no topo e adiciona o treino no slot 0", async () => {
    h.estado.dados = {
      perfil: [{ nome: "Rafa" }],
      grupos: [{ id: "g2", nome: "Costas e Bíceps" }],
    };
    h.db.execute.mockClear();
    abrir();
    const botaoMais = await screen.findByRole("button", { name: "Adicionar treino neste dia" });
    fireEvent.click(botaoMais);
    expect(await screen.findByText("Adicionar treino no dia")).toBeInTheDocument();
    fireEvent.click(await screen.findByText("Costas e Bíceps"));
    await waitFor(() =>
      expect(h.db.execute).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO tb_treino_dia_override"),
        expect.arrayContaining(["u1", "2026-10-01", 0, "g2", null]),
      ),
    );
  });

  it("botão Volume semanal científico ao lado da IA abre a folha com as séries da semana", async () => {
    comTreino();
    abrir();
    const botaoVol = await screen.findByRole("button", { name: "Volume semanal científico" });
    fireEvent.click(botaoVol);
    const folha = await waitFor(() => {
      const el = document.querySelector("[data-sheet-volume-semanal]");
      expect(el).toBeTruthy();
      return el!;
    });
    // QUI + SEX têm g1 (4 + 3 = 7 séries de Peitoral por dia → 14 sér. na semana)
    expect(folha.textContent).toContain("Peitoral");
    expect(folha.textContent).toContain("14 sér.");
  });

  it("mostra o tempo médio estimado (~min) no card do treino ao lado da academia", async () => {
    comTreino();
    abrir();
    const duracao = await waitFor(() => {
      const el = document.querySelector("[data-treino-duracao]");
      expect(el).toBeTruthy();
      return el!;
    });
    // 4 séries (60s descanso) + 3 séries (45s descanso): 4*45 + 4*60 + 60 + 3*45 + 2*45 + 60 = 765s ≈ 12.75 min → arredonda para 15 min
    expect(duracao.getAttribute("data-treino-duracao")).toBe("15");
    expect(duracao.textContent).toContain("~15 min");
    expect(document.querySelector("[data-treino-academia]")?.nextElementSibling).toBe(duracao);
  });

  it("não vaza academia salva no localStorage de outro perfil quando o usuário não cadastrou academia", async () => {
    localStorage.setItem("physiq_academia_atual", JSON.stringify({ id: "ac-outro", nome: "Gaviões" }));
    localStorage.setItem("physiq_academia_atual:u1", JSON.stringify({ id: "ac-removida", nome: "Gaviões" }));
    comTreino();
    h.estado.dados.academias = [];
    abrir();
    await waitFor(() => expect(document.querySelector("[data-treino-academia]")?.textContent).toBe("Escolher academia"));
    expect(document.body.textContent).not.toContain("Gaviões");
    await waitFor(() => expect(localStorage.getItem("physiq_academia_atual:u1")).toBeNull());
  });

  it("mostra a academia do próprio usuário quando cadastrada em tb_academias e migra a chave legada", async () => {
    localStorage.setItem("physiq_academia_atual", JSON.stringify({ id: "a1", nome: "Gaviões" }));
    comTreino();
    h.estado.dados.academias = [{ id: "a1", nome: "Gaviões" }];
    abrir();
    await waitFor(() => expect(document.querySelector("[data-treino-academia]")?.textContent).toBe("Gaviões"));
    await waitFor(() => {
      expect(localStorage.getItem("physiq_academia_atual:u1")).toContain("Gaviões");
      expect(localStorage.getItem("physiq_academia_atual")).toBeNull();
    });
  });
});
