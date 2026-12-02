import { excluirSono, lerMeuSono, salvarSono, sincronizarSonoLote, type RegistroSonoApi } from "@/aluno-dia/api";
import { dataHojeSP, deslocarData, mesclarRegistrosSono } from "./regras";
import type { ItemSyncHealthConnect, RegistroSono } from "./tipos";

const PREFIXO = "physiq_sono_v1_";
const CHAVE_ULTIMO_HC = "physiq_sono_hc_sync_";

function chave(uid: string | null | undefined): string {
  return `${PREFIXO}${uid || "anon"}`;
}

function normalizarApi(r: RegistroSonoApi): RegistroSono {
  const q = r.qualidade !== null && r.qualidade >= 1 && r.qualidade <= 5 ? (r.qualidade as 1 | 2 | 3 | 4 | 5) : null;
  return {
    data_noite: r.data_noite,
    minutos_dormidos: r.minutos_dormidos,
    qualidade: q,
    origem: r.origem,
    dispositivo: r.dispositivo,
    passos_dia: r.passos_dia,
    atualizado_em: r.atualizado_em,
  };
}

export function lerSonoLocal(uid: string | null | undefined): RegistroSono[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(chave(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is RegistroSono =>
        !!r &&
        typeof r.data_noite === "string" &&
        typeof r.minutos_dormidos === "number" &&
        r.minutos_dormidos >= 30 &&
        r.minutos_dormidos <= 1440,
    );
  } catch {
    return [];
  }
}

export function salvarSonoLocal(uid: string | null | undefined, registros: readonly RegistroSono[]): void {
  if (typeof window === "undefined") return;
  try {
    const ordenado = [...registros]
      .sort((a, b) => b.data_noite.localeCompare(a.data_noite))
      .slice(0, 90);
    window.localStorage.setItem(chave(uid), JSON.stringify(ordenado));
  } catch {
    // quota cheia — ignora silenciosamente
  }
}

export function podeSincronizarHealthConnectAgora(uid: string | null | undefined, intervaloMs = 15 * 60_000): boolean {
  if (typeof window === "undefined") return false;
  try {
    const ultimo = Number(window.localStorage.getItem(`${CHAVE_ULTIMO_HC}${uid || "anon"}`) || "0");
    return Date.now() - ultimo >= intervaloMs;
  } catch {
    return true;
  }
}

export function marcarHealthConnectSincronizado(uid: string | null | undefined): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${CHAVE_ULTIMO_HC}${uid || "anon"}`, String(Date.now()));
  } catch {
    // ignora
  }
}

export async function carregarSonoNuvem(uid: string | null | undefined, dias = 30): Promise<RegistroSono[] | null> {
  if (!uid) return null;
  const ate = dataHojeSP();
  const de = deslocarData(ate, -(dias - 1));
  try {
    const res = await lerMeuSono(de, ate);
    const daNuvem = (res.registros ?? []).map(normalizarApi);
    const locais = lerSonoLocal(uid);
    const mesclado = mesclarRegistrosSono(locais, daNuvem);
    salvarSonoLocal(uid, mesclado);
    return mesclado;
  } catch {
    return null;
  }
}

export async function gravarSonoNuvem(
  uid: string | null | undefined,
  entrada: {
    data_noite: string;
    minutos_dormidos: number;
    qualidade?: 1 | 2 | 3 | 4 | 5 | null;
    origem?: "manual" | "health_connect" | "healthkit";
    dispositivo?: string | null;
    passos_dia?: number | null;
  },
): Promise<{ registro: RegistroSono; sincronizado: boolean }> {
  const otimista: RegistroSono = {
    data_noite: entrada.data_noite,
    minutos_dormidos: entrada.minutos_dormidos,
    qualidade: entrada.qualidade ?? null,
    origem: entrada.origem ?? "manual",
    dispositivo: entrada.dispositivo ?? null,
    passos_dia: entrada.passos_dia ?? null,
    atualizado_em: new Date().toISOString(),
  };
  const locais = lerSonoLocal(uid).filter((r) => r.data_noite !== otimista.data_noite);
  salvarSonoLocal(uid, [otimista, ...locais]);

  if (!uid) return { registro: otimista, sincronizado: false };

  try {
    const res = await salvarSono({
      data_noite: otimista.data_noite,
      minutos_dormidos: otimista.minutos_dormidos,
      qualidade: otimista.qualidade,
      origem: otimista.origem,
      dispositivo: otimista.dispositivo,
      passos_dia: otimista.passos_dia,
    });
    const salvo = normalizarApi(res.registro);
    const atual = lerSonoLocal(uid).filter((r) => r.data_noite !== salvo.data_noite);
    salvarSonoLocal(uid, [salvo, ...atual]);
    return { registro: salvo, sincronizado: true };
  } catch {
    return { registro: otimista, sincronizado: false };
  }
}

export async function gravarLoteHealthConnect(
  uid: string | null | undefined,
  itens: readonly ItemSyncHealthConnect[],
): Promise<{ registros: RegistroSono[]; sincronizados: number }> {
  if (itens.length === 0) return { registros: lerSonoLocal(uid), sincronizados: 0 };
  const agora = new Date().toISOString();
  const locais = lerSonoLocal(uid);
  const mapa = new Map(locais.map((r) => [r.data_noite, r]));
  for (const it of itens) {
    const existente = mapa.get(it.data_noite);
    if (existente && existente.origem === "manual") {
      mapa.set(it.data_noite, {
        ...existente,
        passos_dia: it.passos_dia ?? existente.passos_dia,
        atualizado_em: agora,
      });
    } else {
      mapa.set(it.data_noite, {
        data_noite: it.data_noite,
        minutos_dormidos: it.minutos_dormidos,
        qualidade: existente?.qualidade ?? null,
        origem: "health_connect",
        dispositivo: it.dispositivo,
        passos_dia: it.passos_dia,
        atualizado_em: agora,
      });
    }
  }
  const atualizado = [...mapa.values()].sort((a, b) => b.data_noite.localeCompare(a.data_noite));
  salvarSonoLocal(uid, atualizado);

  if (!uid) return { registros: atualizado, sincronizados: 0 };
  try {
    const r = await sincronizarSonoLote([...itens]);
    marcarHealthConnectSincronizado(uid);
    const nuvem = await carregarSonoNuvem(uid, 30);
    return { registros: nuvem ?? atualizado, sincronizados: r.sincronizados };
  } catch {
    return { registros: atualizado, sincronizados: 0 };
  }
}

export async function removerSonoNuvem(uid: string | null | undefined, data_noite: string): Promise<boolean> {
  const restante = lerSonoLocal(uid).filter((r) => r.data_noite !== data_noite);
  salvarSonoLocal(uid, restante);
  if (!uid) return false;
  try {
    await excluirSono(data_noite);
    return true;
  } catch {
    return false;
  }
}
