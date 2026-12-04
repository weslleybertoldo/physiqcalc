import { Capacitor } from "@capacitor/core";
import { principal } from "@/integrations/principal/client";
import {
  FEEDBACK_MAX_BYTES,
  ROTULO_STATUS_FEEDBACK,
  ROTULO_TIPO_FEEDBACK,
  extensaoFotoFeedback,
  type StatusFeedback,
  type TipoFeedback,
} from "../../supabase-principal/functions/_shared/feedback-regras";

export {
  FEEDBACK_MAX_BYTES,
  ROTULO_STATUS_FEEDBACK,
  ROTULO_TIPO_FEEDBACK,
  extensaoFotoFeedback,
  type StatusFeedback,
  type TipoFeedback,
};

export class ErroFeedback extends Error {
  constructor(public codigo: string) {
    super(codigo);
  }
}

export interface FeedbackItemMaster {
  id: string;
  user_id: string;
  email_usuario: string;
  nome_usuario: string | null;
  tipo: TipoFeedback;
  mensagem: string;
  tela: string | null;
  versao_app: string | null;
  plataforma: string | null;
  foto_path: string | null;
  foto_url: string | null;
  status: StatusFeedback;
  nota_master: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaginaFeedbacksMaster {
  itens: FeedbackItemMaster[];
  total: number;
  pagina: number;
  por_pagina: number;
  contagens: {
    aberto: number;
    em_analise: number;
    resolvido: number;
    todos: number;
  };
}

const semInternet = () => typeof navigator !== "undefined" && navigator.onLine === false;

async function corpoDoErro(erro: unknown): Promise<Record<string, unknown> | null> {
  const ctx = (erro as { context?: Response })?.context;
  if (ctx && typeof ctx.json === "function") {
    try {
      return (await ctx.clone().json()) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

async function chamarFeedback<T>(corpo: Record<string, unknown>): Promise<T> {
  if (semInternet()) throw new ErroFeedback("sem_internet");
  const { data, error } = await principal.functions.invoke("feedback", { body: corpo });
  if (error) {
    const c = await corpoDoErro(error);
    throw new ErroFeedback(String(c?.erro ?? "erro_interno"));
  }
  const d = (data ?? {}) as Record<string, unknown>;
  if (d.ok === false) throw new ErroFeedback(String(d.erro ?? "erro_interno"));
  return d as T;
}

export function plataformaAtual(): string {
  try {
    if (Capacitor.isNativePlatform()) return Capacitor.getPlatform();
  } catch {
    // web fallback
  }
  return "web";
}

export async function enviarFeedbackComFoto(entrada: {
  tipo: TipoFeedback;
  mensagem: string;
  tela?: string | null;
  arquivo?: File | null;
}): Promise<{ id: string }> {
  let fotoPath: string | null = null;

  if (entrada.arquivo) {
    const arquivo = entrada.arquivo;
    if (!extensaoFotoFeedback(arquivo.type)) throw new ErroFeedback("formato_invalido");
    if (arquivo.size <= 0 || arquivo.size > FEEDBACK_MAX_BYTES) throw new ErroFeedback("arquivo_muito_grande");

    const up = await chamarFeedback<{ bucket: string; caminho: string; token: string }>({
      acao: "upload_url",
      content_type: arquivo.type,
      tamanho: arquivo.size,
    });

    const { error: eUpload } = await principal.storage
      .from(up.bucket)
      .uploadToSignedUrl(up.caminho, up.token, arquivo, { contentType: arquivo.type });
    if (eUpload) throw new ErroFeedback("erro_upload");
    fotoPath = up.caminho;
  }

  const versao = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : null;
  const r = await chamarFeedback<{ id: string }>({
    acao: "enviar",
    tipo: entrada.tipo,
    mensagem: entrada.mensagem.trim(),
    tela: entrada.tela ?? (typeof window !== "undefined" ? window.location.pathname : null),
    versao_app: versao,
    plataforma: plataformaAtual(),
    foto_path: fotoPath,
  });
  return { id: r.id };
}

export async function listarFeedbacksMaster(filtros: {
  status?: StatusFeedback | "todos";
  tipo?: TipoFeedback | "todos";
  busca?: string;
  pagina?: number;
}): Promise<PaginaFeedbacksMaster> {
  return await chamarFeedback<PaginaFeedbacksMaster>({
    acao: "master_listar",
    status: filtros.status && filtros.status !== "todos" ? filtros.status : undefined,
    tipo: filtros.tipo && filtros.tipo !== "todos" ? filtros.tipo : undefined,
    busca: filtros.busca?.trim() || undefined,
    pagina: filtros.pagina ?? 1,
  });
}

export async function atualizarFeedbackMaster(entrada: {
  id: string;
  status?: StatusFeedback;
  nota_master?: string | null;
}): Promise<void> {
  await chamarFeedback({
    acao: "master_atualizar",
    id: entrada.id,
    status: entrada.status,
    nota_master: entrada.nota_master,
  });
}

export function mensagemErroFeedback(erro: unknown): string {
  const c = erro instanceof ErroFeedback ? erro.codigo : "erro_interno";
  if (c === "sem_internet") return "Você está sem internet. Tente de novo quando reconectar.";
  if (c === "mensagem_curta") return "Escreva pelo menos 3 caracteres descrevendo o ocorrido.";
  if (c === "mensagem_longa") return "Texto muito longo (máximo de 4.000 caracteres).";
  if (c === "formato_invalido") return "Envie uma imagem JPG, PNG, WebP ou HEIC.";
  if (c === "arquivo_muito_grande") return "A imagem deve ter no máximo 5 MB.";
  if (c === "erro_upload") return "Não deu para enviar a imagem agora. Tente de novo.";
  if (c === "muitos_envios") return "Você já enviou vários feedbacks recentemente. Aguarde um pouco e tente de novo.";
  if (c === "sem_login") return "Entre novamente na sua conta para enviar feedback.";
  if (c === "precisa_2fa") return "Confirme o código de verificação em 2 etapas.";
  if (c === "so_master") return "Acesso restrito ao painel master.";
  return "Não deu para enviar agora. Tente de novo em instantes.";
}
