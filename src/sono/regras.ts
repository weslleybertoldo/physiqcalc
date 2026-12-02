import type { NivelRecuperacao, RegistroSono, ResumoSono } from "./tipos";

/** Meta científica padrão para adultos ativos: 7h30 (450 min); faixa verde >= 7h (420 min). */
export const META_SONO_MINUTOS = 450;
export const LIMITE_SONO_OTIMO_MIN = 420; // 7h00+
export const LIMITE_SONO_ATENCAO_MIN = 360; // 6h00–6h59 (< 6h = baixo)

export const PRESETS_SONO_RAPIDO: readonly { minutos: number; rotulo: string }[] = [
  { minutos: 360, rotulo: "6h" },
  { minutos: 420, rotulo: "7h" },
  { minutos: 450, rotulo: "7h30" },
  { minutos: 480, rotulo: "8h" },
];

export const PRESETS_SONO_COMPLETO: readonly { minutos: number; rotulo: string }[] = [
  { minutos: 300, rotulo: "5h" },
  { minutos: 360, rotulo: "6h" },
  { minutos: 420, rotulo: "7h" },
  { minutos: 450, rotulo: "7h30" },
  { minutos: 480, rotulo: "8h" },
  { minutos: 540, rotulo: "9h" },
];

export const ROTULOS_QUALIDADE: Readonly<Record<1 | 2 | 3 | 4 | 5, string>> = {
  1: "Péssimo",
  2: "Ruim",
  3: "Regular",
  4: "Bom",
  5: "Ótimo",
};

/** Data de hoje no fuso de São Paulo (YYYY-MM-DD), igual ao restante do app. */
export function dataHojeSP(agora = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(agora);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

/** Soma ou subtrai dias de uma data YYYY-MM-DD em UTC seguro. */
export function deslocarData(ymd: string, deltaDias: number): string {
  const [a, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d + deltaDias));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Formata minutos em "7h30", "7h" ou "45 min". */
export function formatarDuracaoSono(minutos: number): string {
  const clamp = Math.max(0, Math.round(minutos));
  const h = Math.floor(clamp / 60);
  const m = clamp % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, "0")}`;
}

/** Classificação científica de recuperação (semáforo 🟢/🟡/🔴). */
export function classificarSono(minutos: number): NivelRecuperacao {
  if (minutos >= LIMITE_SONO_OTIMO_MIN) return "otimo";
  if (minutos >= LIMITE_SONO_ATENCAO_MIN) return "atencao";
  return "baixo";
}

export function rotuloRecuperacao(nivel: NivelRecuperacao): string {
  if (nivel === "otimo") return "Recuperação ótima";
  if (nivel === "atencao") return "Abaixo do ideal";
  return "Sono curto";
}

export function tomDoNivel(nivel: NivelRecuperacao): "n" | "a" | "r" {
  if (nivel === "otimo") return "n";
  if (nivel === "atencao") return "a";
  return "r";
}

export function formatarDataCurta(ymd: string, hoje = dataHojeSP()): string {
  if (ymd === hoje) return "Última noite";
  if (ymd === deslocarData(hoje, -1)) return "Ontem";
  const [a, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d, 12, 0, 0));
  const sem = dt.toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
  return `${sem.charAt(0).toUpperCase() + sem.slice(1)}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

export function diaDaSemanaCurto(ymd: string): string {
  const [a, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d, 12, 0, 0));
  return dt.toLocaleDateString("pt-BR", { weekday: "narrow", timeZone: "UTC" }).toUpperCase();
}

export function rotuloOrigem(origem: RegistroSono["origem"], dispositivo?: string | null): string {
  if (origem === "health_connect") return dispositivo || "Health Connect";
  if (origem === "healthkit") return dispositivo || "Apple Saúde";
  return "Manual";
}

export function calcularResumoSono(registros: readonly RegistroSono[]): ResumoSono {
  if (registros.length === 0) {
    return {
      noites: 0,
      media_minutos: null,
      media_passos: null,
      meta_minutos: META_SONO_MINUTOS,
      noites_na_meta: 0,
      nivel: null,
    };
  }
  const somaMin = registros.reduce((acc, r) => acc + r.minutos_dormidos, 0);
  const mediaMin = Math.round(somaMin / registros.length);
  const comPassos = registros.filter((r) => typeof r.passos_dia === "number" && r.passos_dia > 0);
  const mediaPassos = comPassos.length > 0
    ? Math.round(comPassos.reduce((acc, r) => acc + (r.passos_dia ?? 0), 0) / comPassos.length)
    : null;
  const noitesNaMeta = registros.filter((r) => r.minutos_dormidos >= LIMITE_SONO_OTIMO_MIN).length;
  return {
    noites: registros.length,
    media_minutos: mediaMin,
    media_passos: mediaPassos,
    meta_minutos: META_SONO_MINUTOS,
    noites_na_meta: noitesNaMeta,
    nivel: classificarSono(mediaMin),
  };
}

/** Gera série fixa dos últimos N dias (do mais antigo para o mais recente) para o gráfico de barras. */
export function serieUltimosDias(
  registros: readonly RegistroSono[],
  dias = 14,
  hoje = dataHojeSP(),
): Array<{ data: string; registro: RegistroSono | null }> {
  const mapa = new Map(registros.map((r) => [r.data_noite, r]));
  const out: Array<{ data: string; registro: RegistroSono | null }> = [];
  for (let i = dias - 1; i >= 0; i--) {
    const d = deslocarData(hoje, -i);
    out.push({ data: d, registro: mapa.get(d) ?? null });
  }
  return out;
}

/** Mescla registros locais e da nuvem, preservando o mais recente por data_noite (e manual sobre auto). */
export function mesclarRegistrosSono(locais: readonly RegistroSono[], nuvem: readonly RegistroSono[]): RegistroSono[] {
  const mapa = new Map<string, RegistroSono>();
  for (const r of nuvem) mapa.set(r.data_noite, r);
  for (const r of locais) {
    const atual = mapa.get(r.data_noite);
    if (!atual) {
      mapa.set(r.data_noite, r);
      continue;
    }
    if (r.atualizado_em > atual.atualizado_em) {
      mapa.set(r.data_noite, r);
    }
  }
  return [...mapa.values()].sort((a, b) => b.data_noite.localeCompare(a.data_noite));
}
