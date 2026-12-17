import { Capacitor, registerPlugin } from "@capacitor/core";
import type { EstadoHealthConnect, ItemSyncHealthConnect } from "./tipos";

interface HealthConnectPluginInterface {
  disponivel(): Promise<{
    disponivel: boolean;
    precisaInstalar?: boolean;
    motivo?: string;
  }>;
  temPermissao(): Promise<{ concedida: boolean; sono: boolean; passos: boolean }>;
  pedirPermissao(): Promise<{ concedida: boolean; sono: boolean; passos: boolean }>;
  lerUltimosDias(opcoes: { dias?: number }): Promise<{
    itens: Array<{
      data_noite: string;
      minutos_dormidos: number;
      dispositivo?: string | null;
      passos_dia?: number | null;
    }>;
  }>;
  abrirConfiguracoes(): Promise<{ ok: boolean }>;
}

const HealthConnectNativo = registerPlugin<HealthConnectPluginInterface>("HealthConnect");

const TIMEOUT_NATIVO_MS = 8000;

function comTimeout<T>(promessa: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    let finalizado = false;
    const timer = setTimeout(() => {
      if (!finalizado) {
        finalizado = true;
        resolve(fallback);
      }
    }, ms);
    promessa
      .then((valor) => {
        if (!finalizado) {
          finalizado = true;
          clearTimeout(timer);
          resolve(valor);
        }
      })
      .catch(() => {
        if (!finalizado) {
          finalizado = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      });
  });
}

export function ehAndroidNativo(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

export async function consultarEstadoHealthConnect(timeoutMs = TIMEOUT_NATIVO_MS): Promise<EstadoHealthConnect> {
  if (!ehAndroidNativo()) {
    return {
      suportado: false,
      disponivel: false,
      precisaInstalar: false,
      conectado: false,
      motivo: "somente_android",
    };
  }
  try {
    const d = await comTimeout(HealthConnectNativo.disponivel(), timeoutMs, {
      disponivel: false,
      precisaInstalar: false,
      motivo: "timeout",
    });
    if (!d.disponivel) {
      return {
        suportado: true,
        disponivel: false,
        precisaInstalar: Boolean(d.precisaInstalar),
        conectado: false,
        motivo: d.motivo ?? "indisponivel",
      };
    }
    const perm = await comTimeout(HealthConnectNativo.temPermissao(), timeoutMs, {
      concedida: false,
      sono: false,
      passos: false,
    });
    return {
      suportado: true,
      disponivel: true,
      precisaInstalar: false,
      conectado: Boolean(perm.concedida || perm.sono),
    };
  } catch {
    return {
      suportado: true,
      disponivel: false,
      precisaInstalar: false,
      conectado: false,
      motivo: "erro_plugin",
    };
  }
}

export async function conectarHealthConnect(): Promise<{ conectado: boolean; erro?: string }> {
  if (!ehAndroidNativo()) return { conectado: false, erro: "Disponível apenas no app Android." };
  try {
    const d = await HealthConnectNativo.disponivel();
    if (!d.disponivel) {
      if (d.precisaInstalar) {
        await HealthConnectNativo.abrirConfiguracoes();
        return { conectado: false, erro: "Instale ou atualize o Google Health Connect e volte aqui." };
      }
      return { conectado: false, erro: "Health Connect indisponível neste aparelho (requer Android 8 ou superior)." };
    }
    const r = await HealthConnectNativo.pedirPermissao();
    return { conectado: Boolean(r.concedida || r.sono) };
  } catch {
    return { conectado: false, erro: "Não foi possível abrir o Google Health Connect agora." };
  }
}

export async function lerSonoDoHealthConnect(dias = 14): Promise<ItemSyncHealthConnect[]> {
  if (!ehAndroidNativo()) return [];
  try {
    const r = await HealthConnectNativo.lerUltimosDias({ dias: Math.min(31, Math.max(1, dias)) });
    if (!Array.isArray(r?.itens)) return [];
    return r.itens
      .filter((it) => typeof it.data_noite === "string" && typeof it.minutos_dormidos === "number" && it.minutos_dormidos >= 30 && it.minutos_dormidos <= 1440)
      .map((it) => ({
        data_noite: it.data_noite,
        minutos_dormidos: Math.round(it.minutos_dormidos),
        origem: "health_connect" as const,
        dispositivo: it.dispositivo ?? null,
        passos_dia: typeof it.passos_dia === "number" && it.passos_dia >= 0 ? Math.round(it.passos_dia) : null,
      }));
  } catch {
    return [];
  }
}

export async function abrirConfiguracoesHealthConnect(): Promise<boolean> {
  if (!ehAndroidNativo()) return false;
  try {
    const r = await HealthConnectNativo.abrirConfiguracoes();
    return Boolean(r?.ok);
  } catch {
    return false;
  }
}
