import { Capacitor } from "@capacitor/core";
import type {
  EstadoPhysiqIa,
  MensagemChatIa,
  ReferenciaCientificaIa,
  ResumoAvaliacaoMensal,
  SnapshotAnonimizado,
  TrocaSugerida,
} from "./tipos";

export class ErroPhysiqIa extends Error {
  readonly codigo: string;
  constructor(codigo: string, mensagem?: string) {
    super(mensagem || mensagemErroIa(codigo));
    this.name = "ErroPhysiqIa";
    this.codigo = codigo;
  }
}

export function mensagemErroIa(codigo: string): string {
  switch (codigo) {
    case "sem_internet":
      return "Sem internet. Confira a conexão e tente de novo.";
    case "sem_login":
      return "Sua sessão expirou. Entre de novo para usar a Physiq IA.";
    case "plano_necessario":
      return "A Physiq IA faz parte do plano Treino + Alimentação.";
    case "muitas_acoes":
    case "limite_diario":
      return "Você atingiu o limite de 20 mensagens de hoje. Amanhã sua cota renova automaticamente.";
    case "ciclo_incompleto":
      return "A Avaliação Mensal libera assim que fechar 1 mês (30 dias) do seu ciclo.";
    case "peso_pendente":
      return "Atualize seu peso do mês primeiro para liberar a Avaliação Mensal.";
    case "ia_indisponivel":
      return "A Physiq IA está instável no momento. Tente de novo em alguns instantes.";
    default:
      return "Não foi possível falar com a Physiq IA agora. Tente de novo.";
  }
}

function urlApiIa(): string {
  const envUrl = import.meta.env.VITE_API_IA_URL as string | undefined;
  if (envUrl && envUrl.trim()) return envUrl.trim();
  if (Capacitor.isNativePlatform()) {
    const schema = import.meta.env.VITE_PRINCIPAL_SCHEMA || import.meta.env.VITE_PRINCIPAL_DB_SCHEMA;
    return schema === "staging" ? "https://physiqcalc-staging.vercel.app/api/ia" : "https://physiqcalc.com.br/api/ia";
  }
  return "/api/ia";
}

function schemaAtual(): "staging" | "public" {
  const s = import.meta.env.VITE_PRINCIPAL_SCHEMA || import.meta.env.VITE_PRINCIPAL_DB_SCHEMA;
  return s === "staging" ? "staging" : "public";
}

function lerJwtPrincipal(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const bruto = window.localStorage.getItem("physiq-principal-auth");
    if (!bruto) return null;
    const s = JSON.parse(bruto) as { access_token?: string; currentSession?: { access_token?: string } };
    return s?.access_token ?? s?.currentSession?.access_token ?? null;
  } catch {
    return null;
  }
}

async function chamarApiIa<T>(corpo: Record<string, unknown>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ErroPhysiqIa("sem_internet");
  }
  const jwt = lerJwtPrincipal();
  if (!jwt) throw new ErroPhysiqIa("sem_login");

  let res: Response;
  try {
    res = await fetch(urlApiIa(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${jwt}`,
        "X-Physiq-Schema": schemaAtual(),
      },
      body: JSON.stringify(corpo),
    });
  } catch {
    throw new ErroPhysiqIa("ia_indisponivel");
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new ErroPhysiqIa("erro_interno");
  }

  if (!res.ok || data.ok !== true) {
    const code = typeof data.erro === "string" ? data.erro : res.status === 429 ? "muitas_acoes" : "erro_interno";
    throw new ErroPhysiqIa(code);
  }
  return data as T;
}

export const lerEstadoIa = () => chamarApiIa<EstadoPhysiqIa & { ok: true }>({ acao: "estado" });

export const salvarPesoMensalIa = (peso_kg: number) =>
  chamarApiIa<EstadoPhysiqIa & { ok: true }>({ acao: "peso_salvar", peso_kg });

export const adiarPesoMensalHoje = () =>
  chamarApiIa<{ ok: true; adiado_em: string }>({ acao: "peso_adiar" });

export const aceitarOptInIa = () =>
  chamarApiIa<{ ok: true; opt_in_ia_em: string }>({ acao: "opt_in" });

export const perguntarPhysiqIa = (
  pergunta: string,
  snapshot: SnapshotAnonimizado,
  historico: Pick<MensagemChatIa, "papel" | "texto">[],
) =>
  chamarApiIa<{
    ok: true;
    titulo: string;
    resposta: string;
    troca_sugerida?: TrocaSugerida | null;
    referencias?: ReferenciaCientificaIa[];
    provedor: string;
    uso_hoje: number;
    limite_diario: number;
  }>({
    acao: "chat",
    pergunta,
    snapshot,
    historico: historico.slice(-4),
  });

export const gerarAvaliacaoMensalIa = (snapshot: SnapshotAnonimizado) =>
  chamarApiIa<{
    ok: true;
    id: string;
    avaliacao: ResumoAvaliacaoMensal;
    estado: EstadoPhysiqIa;
  }>({
    acao: "avaliacao_mensal",
    snapshot,
  });
