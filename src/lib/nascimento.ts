// Physiq — Helpers leves de data de nascimento e cálculo exato de idade (fuso America/Sao_Paulo).

const PREFIXO_LS = "physiq_nascimento_v1_";

function hojeSP(agora: Date = new Date()): string {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Valida e normaliza uma data de nascimento para "YYYY-MM-DD" (ou null). */
export function normalizarNascimentoISO(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const limpo = valor.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(limpo)) return null;
  const [ano, mes, dia] = limpo.split("-").map(Number);
  if (ano < 1900 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return limpo;
}

/** Formata "YYYY-MM-DD" em "DD/MM/YYYY" (ou null se inválido). */
export function formatarNascimentoBR(valor: string | null | undefined): string | null {
  const iso = normalizarNascimentoISO(valor);
  if (!iso) return null;
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

/** Calcula a idade completa em anos na data de hoje (fuso São Paulo). */
export function calcularIdadeNascimento(
  nascimento: string | null | undefined,
  hoje: string = hojeSP(),
): number | null {
  const iso = normalizarNascimentoISO(nascimento);
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(hoje.slice(0, 10))) return null;
  const [a, m, d] = iso.split("-").map(Number);
  const [ha, hm, hd] = hoje.slice(0, 10).split("-").map(Number);
  let idade = ha - a;
  if (hm < m || (hm === m && hd < d)) idade -= 1;
  return idade >= 0 && idade < 130 ? idade : null;
}

/** Guarda em cache local por usuário a data já informada no onboarding/aceite (fallback imediato antes da próxima leitura). */
export function salvarNascimentoLocal(userId: string | null | undefined, nascimento: string | null | undefined): void {
  const iso = normalizarNascimentoISO(nascimento);
  if (!userId || !iso) return;
  try {
    localStorage.setItem(`${PREFIXO_LS}${userId}`, iso);
  } catch {
    /* modo privado / quota */
  }
}

export function lerNascimentoLocal(userId: string | null | undefined): string | null {
  if (!userId) return null;
  try {
    return normalizarNascimentoISO(localStorage.getItem(`${PREFIXO_LS}${userId}`));
  } catch {
    return null;
  }
}
