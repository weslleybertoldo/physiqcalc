import { principal } from "@/integrations/principal/client";
import {
  AVISO_SEM_REEMBOLSO,
  DURACAO_CONSULTORIA_MIN,
  MAX_CREDITOS_POR_COMPRA,
  VALOR_CONSULTORIA_REAIS,
  formatarDataHoraSP,
} from "../../supabase-principal/functions/_shared/consultoria-regras";

export {
  AVISO_SEM_REEMBOLSO,
  DURACAO_CONSULTORIA_MIN,
  MAX_CREDITOS_POR_COMPRA,
  VALOR_CONSULTORIA_REAIS,
  formatarDataHoraSP,
};

export class ErroConsultoria extends Error {
  constructor(public codigo: string) {
    super(codigo);
  }
}

export interface CompraConsultoriaPendente {
  id: string;
  quantidade_total: number;
  valor_total_centavos: number;
  mp_payment_id: string | null;
  pix_qr_base64: string | null;
  pix_copia_cola: string | null;
  pix_expira_em: string | null;
  status: string;
}

export interface ConsultoriaAgendada {
  id: string;
  agendamento_id: string;
  inicio: string;
  fim: string;
  status: string;
  reagendamentos: number;
  meet_link: string | null;
  pode_reagendar: boolean;
  pode_cancelar: boolean;
}

export interface StatusConsultoria {
  tem_profissional: boolean;
  agenda_ativa: boolean;
  google_agenda_ativo: boolean;
  valor_reais: number;
  duracao_minutos: number;
  primeiro_dia_disponivel: string;
  aviso_sem_reembolso: string;
  creditos_disponiveis: number;
  compras_pendentes: CompraConsultoriaPendente[];
  agendamentos: ConsultoriaAgendada[];
  regras: {
    reagendamentos_max?: number;
    janela_reagendamento?: "mes" | "mes_seguinte" | "livre";
    desistencia?: boolean;
    slot_minutos?: number;
  };
}

export interface SlotConsultoria {
  inicio: string;
  fim: string;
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

async function chamarConsultoria<T>(corpo: Record<string, unknown>): Promise<T> {
  if (semInternet()) throw new ErroConsultoria("sem_internet");
  const { data, error } = await principal.functions.invoke("consultoria-online", { body: corpo });
  if (error) {
    const c = await corpoDoErro(error);
    throw new ErroConsultoria(String(c?.erro ?? "erro_interno"));
  }
  const d = (data ?? {}) as Record<string, unknown>;
  if (d.ok === false) throw new ErroConsultoria(String(d.erro ?? "erro_interno"));
  return d as T;
}

export const statusConsultoria = () => chamarConsultoria<StatusConsultoria>({ acao: "status" });

export const comprarConsultoria = (quantidade: number) =>
  chamarConsultoria<{ compra: CompraConsultoriaPendente }>({ acao: "comprar", quantidade });

export const conferirCompraConsultoria = (compraId: string) =>
  chamarConsultoria<{ pago: boolean; status: string }>({ acao: "conferir_compra", compra_id: compraId });

export const horariosConsultoria = (ignorarAgendamentoId?: string | null) =>
  chamarConsultoria<{ primeiro_dia_disponivel: string; horarios: SlotConsultoria[] }>({
    acao: "horarios",
    ignorar_agendamento_id: ignorarAgendamentoId ?? undefined,
  });

export const agendarConsultoria = (inicio: string) =>
  chamarConsultoria<{
    consultoria: { id: string; inicio: string; fim: string; meet_link: string | null; email_enviado: boolean };
  }>({ acao: "agendar", inicio, aceitou_sem_reembolso: true });

export const reagendarConsultoria = (consultoriaId: string, novoInicio: string) =>
  chamarConsultoria<{ inicio: string; fim: string; reagendamentos: number; meet_link: string | null }>({
    acao: "reagendar",
    consultoria_id: consultoriaId,
    novo_inicio: novoInicio,
  });

export const cancelarConsultoria = (consultoriaId: string) =>
  chamarConsultoria<{ reembolso: false }>({ acao: "cancelar", consultoria_id: consultoriaId });

export function mensagemErroConsultoria(erro: unknown): string {
  const c = erro instanceof ErroConsultoria ? erro.codigo : "erro_interno";
  if (c === "sem_internet") return "Você está sem internet. Tente novamente quando reconectar.";
  if (c === "sem_creditos") return "Você ainda não tem créditos disponíveis. Compre uma consultoria para agendar.";
  if (c === "somente_proximo_dia_util") return "O agendamento só é permitido a partir do próximo dia útil (nunca no mesmo dia).";
  if (c === "horario_ocupado") return "Esse horário acabou de ser ocupado. Escolha outro horário livre.";
  if (c === "limite_reagendamentos") return "Você já atingiu o limite de reagendamentos permitido pelo personal.";
  if (c === "fora_da_janela") return "A nova data está fora do prazo de reagendamento configurado pelo personal.";
  if (c === "precisa_aceitar_sem_reembolso") return "Confirme ciência da política de não reembolso antes de agendar.";
  if (c === "mp_indisponivel") return "Não foi possível gerar o Pix no Mercado Pago agora. Tente novamente em instantes.";
  if (c === "muitas_tentativas") return "Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.";
  if (c === "agenda_indisponivel") return "A agenda do personal está temporariamente indisponível.";
  return "Não foi possível concluir agora. Tente novamente em instantes.";
}
