import { useEffect, useMemo, useState } from "react";
import { lerMinhasRotinas } from "@/aluno-dia/api";
import { useAuth } from "@/hooks/useAuth";
import { DIAS_SEMANA } from "@/treino/datas";
import { calcularAdesaoRotinas, montarSnapshotAnonimizado } from "./regras";
import type { AvaliacaoMensalSalva, CicloIa, ExtrasSnapshotIa, SerieResumoIa, SnapshotAnonimizado } from "./tipos";

function hojeYmdSP(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function deslocarYmd(ymd: string, delta: number): string {
  const [a, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

/**
 * Coleta os dados REAIS do aluno no aparelho (PowerSync: treinos concluídos, histórico, séries/cargas e dias planejados)
 * e na nuvem (rotinas dos últimos 14 dias via aluno-dia) para enriquecer o snapshot anonimizado enviado à Physiq IA.
 * Carrega o PowerSync sob demanda (import dinâmico) para não aumentar o bundle inicial.
 */
export function useSnapshotIa(
  uid: string | null,
  ciclo: CicloIa | null,
  avaliacaoAnterior: AvaliacaoMensalSalva | null = null,
): SnapshotAnonimizado | null {
  const { user: treinoUser } = useAuth();
  const treinoUid = treinoUser?.id ?? null;
  const [extras, setExtras] = useState<ExtrasSnapshotIa>({});

  useEffect(() => {
    if (!uid) {
      setExtras({});
      return;
    }
    let cancelado = false;
    const hoje = hojeYmdSP();
    const desde30d = deslocarYmd(hoje, -29);
    const desde14d = deslocarYmd(hoje, -13);

    const carregar = async () => {
      const datasTreinos = new Set<string>();
      const diasPlanejados = new Set<number>();
      const seriesUltimos30d: SerieResumoIa[] = [];
      let rotinasAdesaoPct: number | null = null;

      // 1. Dados reais de Treino e Cargas no PowerSync (SQLite local offline-first)
      if (treinoUid) {
        try {
          const { powerSyncDb } = await import("@/lib/powersync/PowerSyncProvider");
          const [concluidos, historico, series, semana] = await Promise.all([
            powerSyncDb.getAll<{ data_treino: string }>(
              "SELECT DISTINCT data_treino FROM tb_treino_concluido WHERE user_id = ? AND data_treino >= ? AND (concluido IS NULL OR concluido != 0)",
              [treinoUid, desde30d],
            ),
            powerSyncDb.getAll<{ iniciado_em: string }>(
              "SELECT iniciado_em FROM treino_historico WHERE user_id = ? AND iniciado_em >= ?",
              [treinoUid, desde30d],
            ),
            powerSyncDb.getAll<{ data_treino: string; peso: number | null; exercicio: string | null }>(
              `SELECT s.data_treino, s.peso, COALESCE(e.nome, eu.nome) AS exercicio
               FROM tb_treino_series s
               LEFT JOIN tb_exercicios e ON e.id = s.exercicio_id
               LEFT JOIN tb_exercicios_usuario eu ON eu.id = s.exercicio_usuario_id
               WHERE s.user_id = ? AND s.data_treino >= ? AND s.concluida = 1`,
              [treinoUid, desde30d],
            ),
            powerSyncDb.getAll<{ dia_semana: string }>(
              "SELECT DISTINCT dia_semana FROM tb_semana_treinos WHERE user_id = ?",
              [treinoUid],
            ),
          ]);

          for (const r of concluidos ?? []) {
            if (r?.data_treino) datasTreinos.add(String(r.data_treino).slice(0, 10));
          }
          for (const h of historico ?? []) {
            if (h?.iniciado_em) datasTreinos.add(String(h.iniciado_em).slice(0, 10));
          }
          for (const s of series ?? []) {
            const dt = s?.data_treino ? String(s.data_treino).slice(0, 10) : "";
            if (dt) datasTreinos.add(dt);
            const peso = Number(s?.peso);
            const ex = typeof s?.exercicio === "string" ? s.exercicio.trim() : "";
            if (dt && ex && Number.isFinite(peso) && peso > 0) {
              seriesUltimos30d.push({ exercicio: ex, data_treino: dt, peso });
            }
          }
          for (const d of semana ?? []) {
            const chave = String(d?.dia_semana ?? "").toUpperCase();
            const idx = (DIAS_SEMANA as readonly string[]).indexOf(chave);
            if (idx >= 0) diasPlanejados.add(idx);
          }
        } catch {
          // PowerSync ainda não conectado ou indisponível no ambiente — segue sem travar
        }
      }

      // 2. Adesão real às rotinas diárias (últimos 14 dias via aluno-dia)
      try {
        const rot = await lerMinhasRotinas(desde14d, hoje);
        const ativas = (rot.rotinas ?? []).filter((r) => !r.arquivada_em).length;
        const feitas = (rot.feitas ?? []).length;
        rotinasAdesaoPct = calcularAdesaoRotinas(ativas, feitas, 14);
      } catch {
        // Offline ou sem rotinas — mantém null
      }

      if (!cancelado) {
        setExtras({
          datasTreinosConcluidos: [...datasTreinos],
          diasSemanaPlanejados: [...diasPlanejados],
          seriesUltimos30d,
          rotinasAdesaoPct,
        });
      }
    };

    void carregar();
    return () => {
      cancelado = true;
    };
  }, [uid, treinoUid]);

  return useMemo(
    () => (uid ? montarSnapshotAnonimizado(uid, ciclo, avaliacaoAnterior, extras) : null),
    [uid, ciclo, avaliacaoAnterior, extras],
  );
}
