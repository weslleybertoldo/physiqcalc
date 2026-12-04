import { useEffect, useMemo, useState } from "react";
import { lerMinhasRotinas } from "@/aluno-dia/api";
import { carregarPrincipal, carregarTreino } from "@/evolucao/fontes";
import { montarSerie } from "@/evolucao/serie";
import { useAuth } from "@/hooks/useAuth";
import { planoAtivo, refeicoesDoDia } from "@/nutricao/app/dia";
import { totaisDosItens } from "@/nutricao/app/dietaUtil";
import { minhaDieta } from "@/nutricao/app/pacienteApp";
import { DIAS_SEMANA } from "@/treino/datas";
import {
  calcularAdesaoRotinas,
  calcularDetalhesRotinas,
  montarSnapshotAnonimizado,
  resumirEvolucaoCorporal,
} from "./regras";
import type {
  AvaliacaoMensalSalva,
  CicloIa,
  EvolucaoCorporalIa,
  ExtrasSnapshotIa,
  GradeDiaInputIa,
  RefeicaoSnapshotIa,
  RotinaDetalheIa,
  SerieResumoIa,
  SnapshotAnonimizado,
} from "./tipos";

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
 * Coleta os dados REAIS do aluno no aparelho (PowerSync: grade semanal completa com exercícios, treinos concluídos,
 * histórico, séries/cargas e catálogo de exercícios para substituições) e na nuvem (rotinas detalhadas dos últimos
 * 14 dias via aluno-dia + dieta prescrita pelo nutricionista, se houver) para enriquecer o snapshot anonimizado da Physiq IA.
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
      const gradeSemanal: GradeDiaInputIa[] = [];
      const catalogoExercicios: Record<string, string[]> = {};
      const equipamentosAcademia = new Set<string>();
      const seriesUltimos30d: SerieResumoIa[] = [];
      let evolucaoCorporal: EvolucaoCorporalIa | null = null;
      let rotinasAdesaoPct: number | null = null;
      let rotinasDetalhes: RotinaDetalheIa[] = [];
      const refeicoesPrescritasHoje: RefeicaoSnapshotIa[] = [];

      // 1. Dados reais de Treino, Grade Semanal, Cargas, Volume por músculo, Catálogo e Equipamentos no PowerSync
      if (treinoUid) {
        try {
          const { powerSyncDb } = await import("@/lib/powersync/PowerSyncProvider");
          const [concluidos, historico, series, semana, grpExGlobal, grpExUsr, catGlobal, catUsr, academias] = await Promise.all([
            powerSyncDb.getAll<{ data_treino: string }>(
              "SELECT DISTINCT data_treino FROM tb_treino_concluido WHERE user_id = ? AND data_treino >= ? AND (concluido IS NULL OR concluido != 0)",
              [treinoUid, desde30d],
            ),
            powerSyncDb.getAll<{ iniciado_em: string }>(
              "SELECT iniciado_em FROM treino_historico WHERE user_id = ? AND iniciado_em >= ?",
              [treinoUid, desde30d],
            ),
            powerSyncDb.getAll<{ data_treino: string; peso: number | null; exercicio: string | null; grupo_muscular: string | null }>(
              `SELECT s.data_treino, s.peso, COALESCE(e.nome, eu.nome) AS exercicio,
                      COALESCE(e.grupo_muscular, eu.grupo_muscular) AS grupo_muscular
               FROM tb_treino_series s
               LEFT JOIN tb_exercicios e ON e.id = s.exercicio_id
               LEFT JOIN tb_exercicios_usuario eu ON eu.id = s.exercicio_usuario_id
               WHERE s.user_id = ? AND s.data_treino >= ? AND s.concluida = 1`,
              [treinoUid, desde30d],
            ),
            powerSyncDb.getAll<{
              dia_semana: string;
              grupo_id: string | null;
              grupo_usuario_id: string | null;
              treino_nome: string | null;
            }>(
              `SELECT st.dia_semana, st.grupo_id, st.grupo_usuario_id,
                      COALESCE(gt.nome, gtu.nome) AS treino_nome
               FROM tb_semana_treinos st
               LEFT JOIN tb_grupos_treino gt ON gt.id = st.grupo_id
               LEFT JOIN tb_grupos_treino_usuario gtu ON gtu.id = st.grupo_usuario_id
               WHERE st.user_id = ?
               ORDER BY st.slot_idx ASC`,
              [treinoUid],
            ),
            powerSyncDb.getAll<{ grupo_id: string; exercicio: string | null }>(
              `SELECT ge.grupo_id, e.nome AS exercicio
               FROM tb_grupos_exercicios ge
               JOIN tb_exercicios e ON e.id = ge.exercicio_id
               ORDER BY ge.ordem ASC`,
              [],
            ),
            powerSyncDb.getAll<{ grupo_usuario_id: string; exercicio: string | null }>(
              `SELECT geu.grupo_usuario_id, COALESCE(e.nome, eu.nome) AS exercicio
               FROM tb_grupos_exercicios_usuario geu
               LEFT JOIN tb_exercicios e ON e.id = geu.exercicio_id
               LEFT JOIN tb_exercicios_usuario eu ON eu.id = geu.exercicio_usuario_id
               WHERE geu.user_id = ?
               ORDER BY geu.ordem ASC`,
              [treinoUid],
            ),
            powerSyncDb.getAll<{ grupo_muscular: string | null; nome: string | null }>(
              "SELECT grupo_muscular, nome FROM tb_exercicios WHERE nome IS NOT NULL ORDER BY grupo_muscular, nome",
              [],
            ),
            powerSyncDb.getAll<{ grupo_muscular: string | null; nome: string | null }>(
              "SELECT grupo_muscular, nome FROM tb_exercicios_usuario WHERE user_id = ? AND nome IS NOT NULL ORDER BY grupo_muscular, nome",
              [treinoUid],
            ),
            powerSyncDb.getAll<{ equipamentos: string | null }>(
              "SELECT equipamentos FROM tb_academias WHERE user_id = ? AND equipamentos IS NOT NULL",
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
            const gm = typeof s?.grupo_muscular === "string" ? s.grupo_muscular.trim() : null;
            if (dt && ex && (Number.isFinite(peso) && peso > 0 || gm)) {
              seriesUltimos30d.push({ exercicio: ex, data_treino: dt, peso: Number.isFinite(peso) && peso > 0 ? peso : 0, grupo_muscular: gm });
            }
          }

          for (const ac of academias ?? []) {
            if (!ac?.equipamentos) continue;
            try {
              const parsed = JSON.parse(ac.equipamentos);
              if (Array.isArray(parsed)) {
                for (const eq of parsed) {
                  if (typeof eq === "string" && eq.trim()) equipamentosAcademia.add(eq.trim());
                }
              }
            } catch {
              // JSON inválido em equipamentos — ignora
            }
          }

          // Mapeia exercícios por grupo (global e do usuário)
          const exPorGrupo = new Map<string, string[]>();
          for (const r of grpExGlobal ?? []) {
            if (!r?.grupo_id || !r?.exercicio) continue;
            const arr = exPorGrupo.get(`g:${r.grupo_id}`) ?? [];
            arr.push(r.exercicio.trim());
            exPorGrupo.set(`g:${r.grupo_id}`, arr);
          }
          for (const r of grpExUsr ?? []) {
            if (!r?.grupo_usuario_id || !r?.exercicio) continue;
            const arr = exPorGrupo.get(`u:${r.grupo_usuario_id}`) ?? [];
            arr.push(r.exercicio.trim());
            exPorGrupo.set(`u:${r.grupo_usuario_id}`, arr);
          }

          // Monta a grade semanal agrupada por dia da semana
          const mapaDias = new Map<number, { treinos: Set<string>; exercicios: Set<string> }>();
          for (const d of semana ?? []) {
            const chave = String(d?.dia_semana ?? "").toUpperCase();
            const idx = (DIAS_SEMANA as readonly string[]).indexOf(chave);
            if (idx < 0) continue;
            diasPlanejados.add(idx);
            let bucket = mapaDias.get(idx);
            if (!bucket) {
              bucket = { treinos: new Set<string>(), exercicios: new Set<string>() };
              mapaDias.set(idx, bucket);
            }
            const tNome = typeof d?.treino_nome === "string" ? d.treino_nome.trim() : "";
            if (tNome) bucket.treinos.add(tNome);
            const listaEx = d?.grupo_id
              ? exPorGrupo.get(`g:${d.grupo_id}`) ?? []
              : d?.grupo_usuario_id
                ? exPorGrupo.get(`u:${d.grupo_usuario_id}`) ?? []
                : [];
            for (const ex of listaEx) {
              if (ex) bucket.exercicios.add(ex);
            }
          }
          for (const [diaIdx, b] of mapaDias.entries()) {
            gradeSemanal.push({
              diaIdx,
              treinos: [...b.treinos],
              exercicios: [...b.exercicios],
            });
          }

          // Monta catálogo compacto de exercícios disponíveis no app agrupado por músculo (para substituições reais)
          const catTemp = new Map<string, Set<string>>();
          for (const item of [...(catGlobal ?? []), ...(catUsr ?? [])]) {
            const ex = typeof item?.nome === "string" ? item.nome.trim() : "";
            if (!ex) continue;
            const gm = (typeof item?.grupo_muscular === "string" && item.grupo_muscular.trim()) || "Outros";
            let set = catTemp.get(gm);
            if (!set) {
              set = new Set<string>();
              catTemp.set(gm, set);
            }
            if (set.size < 20) set.add(ex);
          }
          let gruposCount = 0;
          for (const [gm, set] of catTemp.entries()) {
            if (gruposCount >= 18) break;
            catalogoExercicios[gm] = [...set];
            gruposCount++;
          }
        } catch {
          // PowerSync ainda não conectado ou indisponível no ambiente — segue sem travar
        }
      }

      // 2. Rotinas detalhadas (últimos 14 dias via aluno-dia)
      try {
        const rot = await lerMinhasRotinas(desde14d, hoje);
        const ativas = (rot.rotinas ?? []).filter((r) => !r.arquivada_em).length;
        const feitas = (rot.feitas ?? []).length;
        rotinasAdesaoPct = calcularAdesaoRotinas(ativas, feitas, 14);
        rotinasDetalhes = calcularDetalhesRotinas(rot.rotinas ?? [], rot.feitas ?? [], hoje, 14);
      } catch {
        // Offline ou sem rotinas — mantém null
      }

      // 3. Dieta prescrita pelo nutricionista (best-effort; se não tiver nutri ou estiver offline, segue sem erro)
      try {
        const d = await minhaDieta(hoje);
        const plano = planoAtivo(d?.planos ?? []);
        if (plano) {
          const refs = refeicoesDoDia(plano, hoje);
          for (const r of refs.slice(0, 8)) {
            if (!r.itens || r.itens.length === 0) continue;
            const tot = totaisDosItens(r.itens);
            const itensTxt = r.itens
              .slice(0, 8)
              .map((it) => `${it.alimento?.nome ?? "Alimento"} (${Math.round(it.quantidade_g)}g)`);
            refeicoesPrescritasHoje.push({
              refeicao: r.nome,
              horario: r.horario ?? null,
              kcal: Math.round(tot.energia_kcal),
              proteina_g: Math.round(tot.proteina_g),
              itens: itensTxt,
              origem: "prescrita",
            });
          }
        }
      } catch {
        // Sem nutricionista ou offline — ignora silenciosamente
      }

      // 4. Evolução corporal e medidas reais (Treino + Nutricionista, sem assinar fotos)
      try {
        const [parteTreino, partePrincipal] = await Promise.all([
          treinoUid ? carregarTreino(treinoUid, async () => ({})).catch(() => null) : Promise.resolve(null),
          carregarPrincipal().catch(() => null),
        ]);
        if (parteTreino || partePrincipal) {
          const serie = montarSerie({
            treino: parteTreino ?? undefined,
            principal: partePrincipal ?? undefined,
            personal: null,
          });
          evolucaoCorporal = resumirEvolucaoCorporal(serie.avaliacoes, serie.composicaoAtual);
        }
      } catch {
        // Offline ou sem avaliações — ignora silenciosamente
      }

      if (!cancelado) {
        setExtras({
          datasTreinosConcluidos: [...datasTreinos],
          diasSemanaPlanejados: [...diasPlanejados],
          gradeSemanal,
          catalogoExercicios,
          equipamentosAcademia: [...equipamentosAcademia],
          evolucaoCorporal,
          seriesUltimos30d,
          rotinasAdesaoPct,
          rotinasDetalhes,
          refeicoesPrescritasHoje,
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
