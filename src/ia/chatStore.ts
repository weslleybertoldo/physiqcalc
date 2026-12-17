// Physiq IA — Store persistente do chat por usuário (memória + localStorage).
// Garante que:
//   1. Sair da aba /perfil/ia NÃO apaga a conversa nem descarta uma resposta em voo;
//   2. A requisição continua concluindo em background e salva a resposta assim que chega;
//   3. Ao voltar para /perfil/ia (ou reabrir o app), a pergunta e a resposta estão lá.
import { lerEstadoIa, perguntarPhysiqIa } from "./api";
import type { MensagemChatIa, SnapshotAnonimizado } from "./tipos";
import { atualizarCacheEstadoIa } from "./usePhysiqIa";

const PREFIXO_LS = "physiq_ia_chat_v1_";
const MAX_MENSAGENS = 40;
const TTL_INATIVIDADE_MS = 24 * 60 * 60 * 1000;
const EVENTO_CHAT = "physiq:ia-chat-atualizado";

export interface EstadoChatIa {
  mensagens: MensagemChatIa[];
  enviando: boolean;
  erro: string | null;
  ultimaAtividadeEm: number | null;
}

interface PacoteLocalChat {
  mensagens: MensagemChatIa[];
  ultima_atividade_em: number;
}

const estadosPorUsuario = new Map<string, EstadoChatIa>();

function notificar(uid: string): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENTO_CHAT, { detail: { uid } }));
  }
}

function filtrarMensagensValidas(lista: unknown): MensagemChatIa[] {
  if (!Array.isArray(lista)) return [];
  return lista.filter(
    (m): m is MensagemChatIa =>
      Boolean(m) &&
      typeof m.id === "string" &&
      (m.papel === "aluno" || m.papel === "ia") &&
      typeof m.texto === "string",
  );
}

function lerLocal(uid: string, agora = Date.now()): { mensagens: MensagemChatIa[]; ultimaAtividadeEm: number | null } {
  if (!uid || typeof window === "undefined") return { mensagens: [], ultimaAtividadeEm: null };
  try {
    const bruto = window.localStorage.getItem(`${PREFIXO_LS}${uid}`);
    if (!bruto) return { mensagens: [], ultimaAtividadeEm: null };
    const parsed = JSON.parse(bruto) as PacoteLocalChat | MensagemChatIa[];
    if (Array.isArray(parsed)) {
      const msgs = filtrarMensagensValidas(parsed);
      return { mensagens: msgs, ultimaAtividadeEm: msgs.length ? agora : null };
    }
    const ultima = typeof parsed?.ultima_atividade_em === "number" ? parsed.ultima_atividade_em : 0;
    if (!ultima || agora - ultima > TTL_INATIVIDADE_MS) {
      window.localStorage.removeItem(`${PREFIXO_LS}${uid}`);
      return { mensagens: [], ultimaAtividadeEm: null };
    }
    const msgs = filtrarMensagensValidas(parsed.mensagens);
    if (msgs.length === 0) {
      window.localStorage.removeItem(`${PREFIXO_LS}${uid}`);
      return { mensagens: [], ultimaAtividadeEm: null };
    }
    return { mensagens: msgs, ultimaAtividadeEm: ultima };
  } catch {
    return { mensagens: [], ultimaAtividadeEm: null };
  }
}

function salvarLocal(uid: string, mensagens: MensagemChatIa[], ultimaAtividadeEm: number): void {
  if (!uid || typeof window === "undefined") return;
  try {
    const recortado = mensagens.slice(-MAX_MENSAGENS);
    if (recortado.length === 0) {
      window.localStorage.removeItem(`${PREFIXO_LS}${uid}`);
    } else {
      const pacote: PacoteLocalChat = { mensagens: recortado, ultima_atividade_em: ultimaAtividadeEm };
      window.localStorage.setItem(`${PREFIXO_LS}${uid}`, JSON.stringify(pacote));
    }
  } catch {
    /* modo privado / quota */
  }
}

export function obterEstadoChatIa(uid: string | null | undefined, agora = Date.now()): EstadoChatIa {
  if (!uid) return { mensagens: [], enviando: false, erro: null, ultimaAtividadeEm: null };
  let atual = estadosPorUsuario.get(uid);
  if (atual && !atual.enviando && atual.ultimaAtividadeEm && agora - atual.ultimaAtividadeEm > TTL_INATIVIDADE_MS) {
    atual = { mensagens: [], enviando: false, erro: null, ultimaAtividadeEm: null };
    estadosPorUsuario.set(uid, atual);
    salvarLocal(uid, [], agora);
  }
  if (!atual) {
    const salvo = lerLocal(uid, agora);
    atual = { mensagens: salvo.mensagens, enviando: false, erro: null, ultimaAtividadeEm: salvo.ultimaAtividadeEm };
    estadosPorUsuario.set(uid, atual);
  }
  return atual;
}

function atualizarEstado(uid: string, parcial: Partial<EstadoChatIa>): EstadoChatIa {
  const atual = obterEstadoChatIa(uid);
  const agora = Date.now();
  const proximo: EstadoChatIa = {
    ...atual,
    ...parcial,
    ultimaAtividadeEm:
      parcial.ultimaAtividadeEm !== undefined
        ? parcial.ultimaAtividadeEm
        : parcial.mensagens && parcial.mensagens.length > 0
          ? agora
          : parcial.mensagens && parcial.mensagens.length === 0
            ? null
            : atual.ultimaAtividadeEm,
  };
  estadosPorUsuario.set(uid, proximo);
  if (parcial.mensagens) salvarLocal(uid, proximo.mensagens, proximo.ultimaAtividadeEm ?? agora);
  notificar(uid);
  return proximo;
}

export function assinarChatIa(uid: string | null | undefined, ouvinte: (estado: EstadoChatIa) => void): () => void {
  if (!uid || typeof window === "undefined") return () => {};
  const handler = (ev: Event) => {
    const det = (ev as CustomEvent<{ uid?: string }>).detail;
    if (!det?.uid || det.uid === uid) {
      ouvinte(obterEstadoChatIa(uid));
    }
  };
  window.addEventListener(EVENTO_CHAT, handler);
  return () => window.removeEventListener(EVENTO_CHAT, handler);
}

/**
 * Envia a pergunta fora do ciclo de vida do componente React:
 * mesmo se o usuário trocar de aba antes da resposta chegar, ela é salva no store e no localStorage.
 */
export async function enviarPerguntaChatIa(
  uid: string,
  pergunta: string,
  snapshot: SnapshotAnonimizado,
): Promise<boolean> {
  const q = pergunta.trim();
  const atual = obterEstadoChatIa(uid);
  if (!uid || !q || atual.enviando) return false;

  const msgAluno: MensagemChatIa = {
    id: `a-${Date.now()}`,
    papel: "aluno",
    texto: q,
    criado_em: new Date().toISOString(),
  };
  const historico = [...atual.mensagens, msgAluno];
  atualizarEstado(uid, { mensagens: historico, enviando: true, erro: null });

  try {
    const r = await perguntarPhysiqIa(
      q,
      snapshot,
      historico.map((m) => ({ papel: m.papel, texto: m.texto })),
    );
    const msgIa: MensagemChatIa = {
      id: `i-${Date.now()}`,
      papel: "ia",
      titulo: r.titulo,
      texto: r.resposta,
      troca_sugerida: r.troca_sugerida ?? null,
      referencias: r.referencias ?? [],
      provedor: r.provedor,
      criado_em: new Date().toISOString(),
    };
    const depois = obterEstadoChatIa(uid);
    atualizarEstado(uid, {
      mensagens: [...depois.mensagens, msgIa],
      enviando: false,
      erro: null,
    });
    // Atualiza cota diária em background (mesmo se a tela já desmontou)
    void lerEstadoIa()
      .then((est) => atualizarCacheEstadoIa(uid, est))
      .catch(() => undefined);
    return true;
  } catch (e) {
    atualizarEstado(uid, {
      enviando: false,
      erro: e instanceof Error ? e.message : "Não foi possível responder agora.",
    });
    return false;
  }
}

export function marcarTrocaAplicadaChatIa(uid: string, msgId: string): void {
  const atual = obterEstadoChatIa(uid);
  atualizarEstado(uid, {
    mensagens: atual.mensagens.map((m) => (m.id === msgId ? { ...m, troca_aplicada: true } : m)),
  });
}

export function limparChatIa(uid: string): void {
  if (!uid) return;
  atualizarEstado(uid, { mensagens: [], enviando: false, erro: null });
}

/** Apenas para testes unitários limparem o cache em memória entre casos. */
export function _resetarChatIaMemoria(): void {
  estadosPorUsuario.clear();
}
