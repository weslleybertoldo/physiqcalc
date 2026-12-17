// Physiq — Fase 2: Personalizador Científico de Treino (Passo 1: dias + duração/nível/local + 4 níveis por região + Alongamento;
// Passo 2: Volume semanal científico + grade dos dias com troca via equivalencia.ts + Aplicar na minha semana via PowerSync).
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePowerSync } from "@powersync/react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Clock,
  Dumbbell,
  PersonStanding,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { DiaSemana } from "@/app-aluno/sozinho/regras";
import { aplicarTreinoPronto, semanaDoAluno } from "@/app-aluno/sozinho/aplicarTreino";
import { CLASSE_PAGINA_APP } from "@/app-aluno/perfil/pecas/TopoItem";
import { useAuth } from "@/hooks/useAuth";
import { entrada3d, fotoDoExercicio } from "@/lib/exercicios3d";
import { cn } from "@/lib/utils";
import { useSessao } from "@/nucleo/sessao";
import { matriculaDoApp } from "@/nucleo/situacao";
import { montarGruposTroca } from "@/treino/equivalencia";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip, type TomChip } from "@/ui/premium/Chip";
import { PainelDeslizante } from "@/ui/premium/Sheet";
import { CATALOGO_FALLBACK } from "../catalogoFallback";
import {
  CONFIG_PADRAO_PERSONALIZADOR,
  DESCRICAO_NIVEL_REGIAO,
  DIAS_SEMANA_UI,
  REGIOES_CORPO,
  ROTULO_DIA_CURTO,
  ROTULO_NIVEL_REGIAO,
  configAlongamento,
  converterParaTreinoPronto,
  descreverDivisaoCalculada,
  gerarTreinoPersonalizado,
  ordenarDiasSemana,
  proximoNivelRegiao,
  regiaoDoExercicio,
  rotuloDiaCompleto,
  seriesAlvoRegiao,
} from "../motorCientifico";
import type {
  ConfigPersonalizador,
  DuracaoTreino,
  ExercicioCatalogo,
  ExercicioGerado,
  LocalTreino,
  NivelExperiencia,
  NivelRegiao,
  RegiaoId,
  TreinoPersonalizadoGerado,
} from "../tipos";

const DURACOES: readonly DuracaoTreino[] = [45, 60, 75] as const;
const EXPERIENCIAS: ReadonlyArray<{ id: NivelExperiencia; rotulo: string }> = [
  { id: "iniciante", rotulo: "Iniciante" },
  { id: "intermediario", rotulo: "Intermediário" },
  { id: "avancado", rotulo: "Avançado" },
];
const LOCAIS: ReadonlyArray<{ id: LocalTreino; rotulo: string }> = [
  { id: "academia", rotulo: "Academia" },
  { id: "halteres", rotulo: "Casa + Halteres" },
  { id: "casa", rotulo: "Peso corporal" },
];
const NIVEIS_ALONGAMENTO: ReadonlyArray<{ id: NivelRegiao; rotulo: string }> = [
  { id: "remover", rotulo: "Remover" },
  { id: "leve", rotulo: "Leve" },
  { id: "normal", rotulo: "Normal" },
  { id: "enfase", rotulo: "Ênfase" },
];

const TOM_NIVEL: Record<NivelRegiao, TomChip> = {
  remover: "r",
  leve: "g",
  normal: "n",
  enfase: "t",
};

function rolarParaOTopo() {
  try {
    const scroller = document.querySelector<HTMLElement>("[data-tutorial-scroll]");
    if (scroller) scroller.scrollTop = 0;
    window.scrollTo({ top: 0 });
  } catch {
    // jsdom nos testes unitários não implementa window.scrollTo
  }
}

export function PersonalizadorTreino({
  catalogoExterno,
  diasIniciais,
  modoTutorial = false,
  textoBotaoAplicar,
  dicaPasso1,
  dicaPasso2,
  aoVoltar,
  aoConcluir,
}: {
  /** Permite injetar catálogo em testes unitários sem precisar de PowerSync real. */
  catalogoExterno?: readonly ExercicioCatalogo[];
  /** Pré-preenche os dias da semana (ex.: a partir da frequência informada na Etapa 1 do tutorial). */
  diasIniciais?: readonly DiaSemana[];
  /** Ajusta layout/textos para rodar embutido no tutorial de primeiro login. */
  modoTutorial?: boolean;
  /** Rótulo customizado do botão principal de aplicação na semana. */
  textoBotaoAplicar?: string;
  /** Dica curta exibida no passo 1 quando em modo tutorial. */
  dicaPasso1?: string;
  /** Dica curta exibida no passo 2 quando em modo tutorial. */
  dicaPasso2?: string;
  /** Ação do botão voltar no passo 1 (no tutorial, volta para editar os dados). */
  aoVoltar?: () => void;
  /** Chamado depois que o treino é aplicado na semana (substitui o navigate('/treino') padrão). */
  aoConcluir?: () => void;
} = {}) {
  const navigate = useNavigate();
  const db = usePowerSync();
  const { user } = useAuth();
  const { situacao } = useSessao();
  const doApp = matriculaDoApp(situacao);
  const podeAplicar = !!doApp || !!situacao?.master;
  const userId = user?.id ?? null;

  const [catalogo, setCatalogo] = useState<readonly ExercicioCatalogo[]>(catalogoExterno ?? CATALOGO_FALLBACK);
  const [config, setConfig] = useState<ConfigPersonalizador>(() => ({
    ...CONFIG_PADRAO_PERSONALIZADOR,
    dias: diasIniciais && diasIniciais.length > 0 ? ordenarDiasSemana([...diasIniciais]) : CONFIG_PADRAO_PERSONALIZADOR.dias,
  }));
  const [passo, setPasso] = useState<1 | 2>(1);
  const [gerado, setGerado] = useState<TreinoPersonalizadoGerado | null>(null);
  const [diaAtivoIdx, setDiaAtivoIdx] = useState(0);
  const [trocando, setTrocando] = useState<{ diaIdx: number; exIdx: number; ex: ExercicioGerado } | null>(null);
  const [confirmarSemana, setConfirmarSemana] = useState<{ diasAtuais: number } | null>(null);
  const [aplicando, setAplicando] = useState(false);

  // Carrega a biblioteca completa do SQLite do PowerSync (158 exercícios 3D + 9 alongamentos); mantém fallback real se ainda não sincronizou.
  useEffect(() => {
    if (catalogoExterno) {
      setCatalogo(catalogoExterno);
      return;
    }
    let cancelado = false;
    void (async () => {
      try {
        const rows = await db.getAll<ExercicioCatalogo>(
          "SELECT id, nome, grupo_muscular, subgrupo, imagem_url, tipo, padrao_movimento, equipamento, variacao FROM tb_exercicios ORDER BY nome",
        );
        if (!cancelado && rows.length >= 20) setCatalogo(rows);
      } catch {
        // Sem PowerSync local (ex.: preview sem sync) usa CATALOGO_FALLBACK com os IDs reais do catálogo.
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [db, catalogoExterno]);

  const resumoDivisao = useMemo(() => descreverDivisaoCalculada(config), [config]);
  const infoAlong = useMemo(() => configAlongamento(config.alongamento), [config.alongamento]);

  const alternarDia = (dia: DiaSemana) => {
    setConfig((atual) => {
      const existe = atual.dias.includes(dia);
      const prox = existe ? atual.dias.filter((d) => d !== dia) : ordenarDiasSemana([...atual.dias, dia]);
      return { ...atual, dias: prox };
    });
  };

  const alternarRegiao = (id: RegiaoId) => {
    setConfig((atual) => ({
      ...atual,
      regioes: { ...atual.regioes, [id]: proximoNivelRegiao(atual.regioes[id]) },
    }));
  };

  const ciclarDuracao = () => {
    setConfig((atual) => {
      const idx = DURACOES.indexOf(atual.duracao);
      return { ...atual, duracao: DURACOES[(idx + 1) % DURACOES.length] };
    });
  };

  const ciclarExperiencia = () => {
    setConfig((atual) => {
      const idx = EXPERIENCIAS.findIndex((x) => x.id === atual.experiencia);
      return { ...atual, experiencia: EXPERIENCIAS[(idx + 1) % EXPERIENCIAS.length].id };
    });
  };

  const ciclarLocal = () => {
    setConfig((atual) => {
      const idx = LOCAIS.findIndex((x) => x.id === atual.local);
      return { ...atual, local: LOCAIS[(idx + 1) % LOCAIS.length].id };
    });
  };

  const gerar = () => {
    if (!resumoDivisao.podeGerar) {
      toast.error(resumoDivisao.texto);
      return;
    }
    const plano = gerarTreinoPersonalizado(config, catalogo);
    setGerado(plano);
    setDiaAtivoIdx(0);
    setPasso(2);
    rolarParaOTopo();
  };

  const opcoesTroca = useMemo(() => {
    if (!trocando || !gerado) return null;
    const dia = gerado.dias[trocando.diaIdx];
    const usados = new Set(dia.exercicios.map((e) => e.exercicio_id));
    const atualCat: ExercicioCatalogo = {
      id: trocando.ex.exercicio_id,
      nome: trocando.ex.nome,
      grupo_muscular: trocando.ex.grupo_muscular,
      subgrupo: trocando.ex.subgrupo ?? null,
      padrao_movimento: trocando.ex.padrao_movimento ?? null,
      equipamento: trocando.ex.equipamento ?? null,
    };
    const disponiveis = catalogo.filter((c) => c.id === trocando.ex.exercicio_id || !usados.has(c.id));
    return montarGruposTroca(atualCat, disponiveis);
  }, [trocando, gerado, catalogo]);

  const confirmarTroca = (novo: ExercicioCatalogo) => {
    if (!trocando || !gerado) return;
    setGerado((atual) => {
      if (!atual) return atual;
      const novaRegiao = regiaoDoExercicio(novo);
      const dias = atual.dias.map((d, di) => {
        if (di !== trocando.diaIdx) return d;
        const exercicios = d.exercicios.map((ex, ei) =>
          ei !== trocando.exIdx
            ? ex
            : {
                ...ex,
                exercicio_id: novo.id,
                nome: novo.nome,
                grupo_muscular: novo.grupo_muscular,
                regiao: novaRegiao ?? ex.regiao,
                imagem_url: novo.imagem_url ?? null,
                padrao_movimento: novo.padrao_movimento ?? null,
                equipamento: novo.equipamento ?? null,
                subgrupo: novo.subgrupo ?? null,
                tipo: novo.tipo ?? null,
              },
        );
        return { ...d, exercicios };
      });
      const contagem = new Map<RegiaoId, number>();
      for (const d of dias) {
        for (const ex of d.exercicios) {
          if (ex.regiao !== "alongamento") {
            contagem.set(ex.regiao, (contagem.get(ex.regiao) ?? 0) + ex.series);
          }
        }
      }
      const volumes = atual.volumes.map((v) => ({ ...v, seriesSemana: contagem.get(v.id) ?? 0 }));
      return { ...atual, dias, volumes };
    });
    setTrocando(null);
    toast.success(`Trocado para ${novo.nome}`);
  };

  const aplicarNaSemana = async () => {
    if (!gerado) return;
    if (!userId) {
      toast.error("O seu treino ainda está sendo preparado. Tente de novo em instantes.");
      return;
    }
    setAplicando(true);
    try {
      const pronto = converterParaTreinoPronto(gerado);
      await aplicarTreinoPronto(db, pronto, userId);
      setConfirmarSemana(null);
      if (aoConcluir) {
        aoConcluir();
      } else {
        toast.success("Treino personalizado aplicado na sua semana!");
        navigate("/treino", { replace: true });
      }
    } catch (e) {
      console.error("[PersonalizarTreino] aplicar", e);
      toast.error("Não deu para aplicar o treino agora. Tente de novo.");
    } finally {
      setAplicando(false);
    }
  };

  const pedirAplicacao = async () => {
    if (!userId) {
      toast.error("O seu treino ainda está sendo preparado. Tente de novo em instantes.");
      return;
    }
    const s = await semanaDoAluno(db, userId).catch(() => ({ dias: 0, proprios: 0 }));
    if (s.dias > 0) setConfirmarSemana({ diasAtuais: s.dias });
    else void aplicarNaSemana();
  };

  // ───────────────────────── PASSO 2: SEU TREINO MONTADO ─────────────────────────
  if (passo === 2 && gerado) {
    const diaSelecionado = gerado.dias[diaAtivoIdx] ?? gerado.dias[0];
    const volumesAtivos = gerado.volumes.filter((v) => v.nivel !== "remover" && v.seriesSemana > 0);
    const maxSeries = Math.max(16, ...volumesAtivos.map((v) => v.seriesSemana));
    const enfases = volumesAtivos.filter((v) => v.nivel === "enfase");

    return (
      <div className={modoTutorial ? "flex flex-col gap-3.5" : CLASSE_PAGINA_APP} data-personalizador-passo="2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPasso(1);
                rolarParaOTopo();
              }}
              aria-label="Voltar para ajustar"
              data-personalizador-voltar
              className="flex h-9 w-9 flex-none items-center justify-center rounded-xl border border-linha bg-superficie text-texto"
            >
              <ArrowLeft aria-hidden className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[18px] font-bold tracking-[-0.02em] text-texto">Seu treino montado</h1>
              <p className="truncate text-[11.5px] text-texto-3">Pronto para aplicar no seu app</p>
            </div>
          </div>
          {enfases.length > 0 ? (
            <Chip tom="t" icone={Star} className="flex-none">
              {enfases.length === 1 ? enfases[0].nome.toUpperCase() : `${enfases.length} ÊNFASES`}
            </Chip>
          ) : (
            <Chip tom="n" className="flex-none">PASSO 2/2</Chip>
          )}
        </div>

        {dicaPasso2 && (
          <div className="flex items-start gap-2 rounded-2xl border border-violeta/30 bg-violeta/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-forte" data-tutorial-dica-treino-2>
            <Sparkles aria-hidden className="mt-0.5 h-4 w-4 flex-none text-violeta-3" />
            <span>{dicaPasso2}</span>
          </div>
        )}

        {/* Cartão Volume semanal científico */}
        <Cartao brilho className="flex flex-col gap-3 px-4 py-4" data-volume-semanal>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-texto">Volume semanal científico</span>
            <Chip tom="n">EQUILIBRADO</Chip>
          </div>
          <div className="flex flex-col gap-2">
            {volumesAtivos.map((v) => {
              const pct = Math.min(100, Math.round((v.seriesSemana / maxSeries) * 100));
              const corBarra =
                v.nivel === "enfase"
                  ? "linear-gradient(90deg, #8b5cf6, #a78bfa)"
                  : v.nivel === "normal"
                    ? "linear-gradient(90deg, #10b981, #34d399)"
                    : "linear-gradient(90deg, #71717a, #a1a1aa)";
              return (
                <div key={v.id} className="grid grid-cols-[112px_1fr_48px] items-center gap-2 text-[12px]" data-volume-regiao={v.id}>
                  <span className={cn("truncate font-medium", v.nivel === "enfase" ? "text-texto" : "text-texto-2")}>
                    {v.nivel === "enfase" ? `★ ${v.nome}` : v.nome}
                  </span>
                  <span className="block h-[7px] overflow-hidden rounded-full bg-superficie-2">
                    <i className="block h-full rounded-full" style={{ width: `${pct}%`, background: corBarra }} />
                  </span>
                  <span className="text-right font-semibold tabular-nums text-forte">{v.seriesSemana} sér.</span>
                </div>
              );
            })}
          </div>
          {gerado.alongamento.exerciciosPorSessao > 0 && (
            <p className="border-t border-linha pt-2 text-[11.5px] text-texto-2">
              + Alongamento e mobilidade ({ROTULO_NIVEL_REGIAO[gerado.alongamento.nivel]} · ~{gerado.alongamento.minutosPorSessao} min/treino)
            </p>
          )}
        </Cartao>

        {/* Seletor dos dias da semana gerados */}
        <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Dias do treino montado" data-dias-gerados>
          {gerado.dias.map((d, idx) => {
            const ativo = idx === diaAtivoIdx;
            return (
              <button
                key={d.dia}
                type="button"
                role="tab"
                aria-selected={ativo}
                onClick={() => setDiaAtivoIdx(idx)}
                data-dia-gerado={d.dia}
                className={cn(
                  "flex flex-col items-center rounded-2xl border px-2 py-2 text-center transition-colors",
                  ativo ? "border-violeta-2/70 bg-violeta/20 text-texto" : "border-linha bg-superficie text-texto-2",
                )}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-texto-3">
                  {ROTULO_DIA_CURTO[d.dia]} · {d.letra}
                </span>
                <span className="mt-0.5 w-full truncate text-[11.5px] font-semibold">{d.nomeCurto}</span>
              </button>
            );
          })}
        </div>

        {/* Lista de exercícios do dia escolhido */}
        {diaSelecionado && (
          <div className="flex flex-col gap-2" data-exercicios-do-dia={diaSelecionado.dia}>
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="truncate text-[13.5px] font-semibold text-texto">
                {rotuloDiaCompleto(diaSelecionado.dia)} · Treino {diaSelecionado.letra} ({diaSelecionado.nome})
              </span>
              <span className="inline-flex flex-none items-center gap-1 text-[11.5px] text-texto-3 tabular-nums">
                <Clock aria-hidden className="h-3.5 w-3.5" /> ~{diaSelecionado.minutosEstimados} min
              </span>
            </div>

            {diaSelecionado.exercicios.map((ex, eIdx) => {
              const foto = fotoDoExercicio(ex.exercicio_id, ex.imagem_url);
              const tem3d = !!entrada3d(ex.exercicio_id);
              return (
                <Cartao key={`${ex.exercicio_id}-${eIdx}`} className="flex items-center gap-3 px-3 py-3" data-exercicio-gerado={ex.exercicio_id}>
                  {foto ? (
                    <img src={foto} alt="" aria-hidden className="h-12 w-12 flex-none rounded-[12px] bg-superficie-2 object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 flex-none items-center justify-center rounded-[12px] border border-linha bg-superficie-2 text-[11px] font-bold text-texto-2">
                      {tem3d ? "3D" : <Dumbbell aria-hidden className="h-4 w-4" />}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-[13.5px] font-semibold text-texto">{ex.nome}</b>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] text-texto-2 tabular-nums">
                      <span>
                        {ex.series}× {ex.reps} · {ex.descanso_segundos}s
                      </span>
                      {ex.regiao === "alongamento" ? (
                        <Chip tom="c">MOBILIDADE</Chip>
                      ) : ex.nivel === "enfase" ? (
                        <Chip tom="t" icone={Star}>
                          ÊNFASE
                        </Chip>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTrocando({ diaIdx: diaAtivoIdx, exIdx: eIdx, ex })}
                    data-trocar-exercicio={eIdx}
                    className="inline-flex h-8 flex-none items-center gap-1 rounded-xl border border-linha-2 bg-superficie px-2.5 text-[11.5px] font-semibold text-texto-2 hover:text-texto"
                  >
                    <ArrowLeftRight aria-hidden className="h-3.5 w-3.5" /> Trocar
                  </button>
                </Cartao>
              );
            })}
          </div>
        )}

        {/* Rodapé de ação (com fundo sólido sutil para não misturar com os cards) */}
        <div className="sticky bottom-[calc(var(--casca-reserva-baixo,0px)+8px)] z-10 mt-1 flex gap-2 rounded-2xl border border-linha bg-fundo/95 p-2 shadow-lg backdrop-blur">
          <Botao
            className="h-11 flex-none px-4"
            onClick={() => {
              setPasso(1);
              rolarParaOTopo();
            }}
            data-personalizador-ajustar
          >
            Ajustar
          </Botao>
          <Botao
            variante="w"
            icone={Check}
            className="h-11 flex-1 rounded-xl"
            disabled={aplicando || !podeAplicar}
            onClick={() => void pedirAplicacao()}
            data-personalizador-aplicar
          >
            {aplicando ? "Aplicando…" : (textoBotaoAplicar ?? "Aplicar na semana")}
          </Botao>
        </div>

        {/* Sheet de troca de exercício por equivalente */}
        <PainelDeslizante
          aberto={!!trocando}
          aoMudar={(v) => !v && setTrocando(null)}
          titulo="Trocar exercício"
          descricao={trocando ? `Substituir ${trocando.ex.nome}` : undefined}
          lado="baixo"
        >
          {opcoesTroca && (
            <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto pr-1" data-sheet-troca-opcoes>
              {[
                { titulo: "Equivalentes (mesmo movimento)", itens: opcoesTroca.equivalentes.map((o) => o.exercicio) },
                { titulo: "Mesmo músculo", itens: opcoesTroca.mesmoMusculo.map((o) => o.exercicio) },
                { titulo: "Outros do catálogo", itens: opcoesTroca.todos.slice(0, 12) },
              ]
                .filter((g) => g.itens.length > 0)
                .map((grupo) => (
                  <div key={grupo.titulo} className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-texto-3">{grupo.titulo}</span>
                    {grupo.itens.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => confirmarTroca(item)}
                        data-opcao-troca={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-linha bg-superficie px-3 py-2.5 text-left hover:border-violeta-2/60"
                      >
                        <span className="min-w-0 flex-1">
                          <b className="block truncate text-[13px] font-semibold text-texto">{item.nome}</b>
                          <span className="block truncate text-[11px] text-texto-3">{item.grupo_muscular}</span>
                        </span>
                        <span className="text-[11.5px] font-semibold text-violeta-3">Usar</span>
                      </button>
                    ))}
                  </div>
                ))}
            </div>
          )}
        </PainelDeslizante>

        {/* Confirmação de troca da semana */}
        <PainelDeslizante
          aberto={!!confirmarSemana}
          aoMudar={(v) => !v && !aplicando && setConfirmarSemana(null)}
          titulo="Aplicar na sua semana?"
          descricao="Seu treino atual do treinador (se houver) não é apagado."
          lado="baixo"
          rodape={
            <div className="flex gap-2">
              <Botao className="flex-1" disabled={aplicando} onClick={() => setConfirmarSemana(null)}>
                Cancelar
              </Botao>
              <Botao variante="w" className="flex-1" disabled={aplicando} onClick={() => void aplicarNaSemana()} data-confirmar-aplicar>
                {aplicando ? "Aplicando…" : "Aplicar agora"}
              </Botao>
            </div>
          }
        >
          <p className="text-[13.5px] leading-relaxed text-texto">
            Sua agenda atual ({confirmarSemana?.diasAtuais} {confirmarSemana?.diasAtuais === 1 ? "dia" : "dias"}) vai ser atualizada com os{" "}
            <b>{gerado.dias.length} treinos</b> personalizados. Seus treinos anteriores continuam salvos em &ldquo;Trocar o treino do dia&rdquo;.
          </p>
        </PainelDeslizante>
      </div>
    );
  }

  // ───────────────────────── PASSO 1: PERSONALIZAR TREINO ─────────────────────────
  const expAtual = EXPERIENCIAS.find((e) => e.id === config.experiencia)?.rotulo ?? "Intermediário";
  const localAtual = LOCAIS.find((l) => l.id === config.local)?.rotulo ?? "Academia";

  return (
    <div className={modoTutorial ? "flex flex-col gap-3.5" : CLASSE_PAGINA_APP} data-personalizador-passo="1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => (aoVoltar ? aoVoltar() : navigate(-1))}
            aria-label={aoVoltar ? "Voltar para meus dados" : "Voltar"}
            data-personalizador-voltar-passo1
            className="flex h-9 w-9 flex-none items-center justify-center rounded-xl border border-linha bg-superficie text-texto"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[19px] font-bold tracking-[-0.02em] text-texto">Personalizar treino</h1>
            <p className="truncate text-[11.5px] text-texto-3">Corpo inteiro + ênfase · base científica</p>
          </div>
        </div>
        <Chip tom="t" className="flex-none">PASSO 1/2</Chip>
      </div>

      {dicaPasso1 && (
        <div className="flex items-start gap-2 rounded-2xl border border-violeta/30 bg-violeta/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-forte" data-tutorial-dica-treino-1>
          <Sparkles aria-hidden className="mt-0.5 h-4 w-4 flex-none text-violeta-3" />
          <span>{dicaPasso1}</span>
        </div>
      )}

      {/* Card 1: Dias da semana + Duração / Nível / Local */}
      <Cartao brilho className="flex flex-col gap-3 px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13.5px] font-semibold text-texto">Quais dias você pode treinar?</span>
          <Chip tom="n" data-dias-contador>
            {config.dias.length} {config.dias.length === 1 ? "DIA/SEM" : "DIAS/SEM"}
          </Chip>
        </div>

        <div className="grid grid-cols-7 gap-1.5" data-seletor-dias>
          {DIAS_SEMANA_UI.map((dia) => {
            const ativo = config.dias.includes(dia);
            return (
              <button
                key={dia}
                type="button"
                aria-pressed={ativo}
                onClick={() => alternarDia(dia)}
                data-dia-semana={dia}
                className={cn(
                  "flex h-12 flex-col items-center justify-center rounded-2xl border text-[12px] font-semibold transition-colors",
                  ativo
                    ? "border-violeta-2/70 bg-violeta/25 text-texto"
                    : "border-linha bg-superficie text-texto-3 hover:text-texto-2",
                )}
              >
                <span>{ROTULO_DIA_CURTO[dia]}</span>
                <i aria-hidden className={cn("mt-1 h-1.5 w-1.5 rounded-full", ativo ? "bg-verde-2" : "bg-transparent")} />
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={ciclarDuracao}
            data-seletor-duracao
            className="flex flex-col items-center rounded-2xl border border-linha bg-superficie px-2 py-2.5 text-center hover:border-linha-2"
          >
            <span className="text-[10.5px] text-texto-3">Duração</span>
            <b className="mt-0.5 text-[12.5px] font-semibold text-texto">{config.duracao} min</b>
          </button>
          <button
            type="button"
            onClick={ciclarExperiencia}
            data-seletor-nivel
            className="flex flex-col items-center rounded-2xl border border-linha bg-superficie px-2 py-2.5 text-center hover:border-linha-2"
          >
            <span className="text-[10.5px] text-texto-3">Nível</span>
            <b className="mt-0.5 text-[12.5px] font-semibold text-texto">{expAtual}</b>
          </button>
          <button
            type="button"
            onClick={ciclarLocal}
            data-seletor-local
            className="flex flex-col items-center rounded-2xl border border-linha bg-superficie px-2 py-2.5 text-center hover:border-linha-2"
          >
            <span className="text-[10.5px] text-texto-3">Local</span>
            <b className="mt-0.5 truncate text-[12.5px] font-semibold text-texto">{localAtual}</b>
          </button>
        </div>
      </Cartao>

      {/* Seção Regiões do corpo (4 níveis) */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-[13.5px] font-semibold text-texto">Regiões do corpo</span>
        <span className="text-[11.5px] font-medium text-violeta-3">Toque para alternar nível</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-linha bg-superficie px-3 py-2 text-[11px] font-medium">
        <span className="inline-flex items-center gap-1 text-rosa-3">
          <X aria-hidden className="h-3 w-3" /> Remover
        </span>
        <span className="text-texto-3">● Leve</span>
        <span className="text-verde-3">● Normal</span>
        <span className="inline-flex items-center gap-1 text-violeta-3">
          <Star aria-hidden className="h-3 w-3" /> Ênfase
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2" data-grid-regioes>
        {REGIOES_CORPO.map((reg) => {
          const nivel = config.regioes[reg.id];
          const series = seriesAlvoRegiao(reg.id, nivel, config.experiencia);
          const removido = nivel === "remover";
          return (
            <button
              key={reg.id}
              type="button"
              onClick={() => alternarRegiao(reg.id)}
              data-regiao-card={reg.id}
              data-regiao-nivel={nivel}
              className={cn(
                "flex flex-col gap-2 rounded-2xl border px-3 py-3 text-left transition-colors",
                nivel === "enfase"
                  ? "border-violeta-2/70 bg-violeta/15"
                  : removido
                    ? "border-dashed border-rosa/40 bg-rosa/5 opacity-80"
                    : "border-linha bg-superficie hover:border-linha-2",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <b className={cn("truncate text-[12.5px] font-semibold", removido ? "text-texto-3 line-through" : "text-texto")}>
                  {reg.nome}
                </b>
                <Chip tom={TOM_NIVEL[nivel]} className="flex-none">
                  {nivel === "enfase" ? "★ Ênfase" : nivel === "remover" ? "✕ Fora" : ROTULO_NIVEL_REGIAO[nivel]}
                </Chip>
              </div>
              <span className="text-[11px] text-texto-3 tabular-nums">
                {removido ? DESCRICAO_NIVEL_REGIAO.remover : `${series} séries/sem · ${DESCRICAO_NIVEL_REGIAO[nivel]}`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Bloco Alongamento e mobilidade nos mesmos 4 níveis */}
      <Cartao className="flex flex-col gap-2.5 border-ciano/30 bg-ciano/5 px-3.5 py-3.5" data-bloco-alongamento={config.alongamento}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-texto">
            <PersonStanding aria-hidden className="h-4 w-4 text-ciano-3" /> Alongamento e mobilidade
          </span>
          <Chip tom={config.alongamento === "remover" ? "r" : "c"}>
            {config.alongamento === "remover"
              ? "REMOVIDO"
              : `${ROTULO_NIVEL_REGIAO[config.alongamento].toUpperCase()} · ~${infoAlong.minutosPorSessao} MIN`}
          </Chip>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {NIVEIS_ALONGAMENTO.map((op) => {
            const ativo = config.alongamento === op.id;
            return (
              <button
                key={op.id}
                type="button"
                aria-pressed={ativo}
                onClick={() => setConfig((atual) => ({ ...atual, alongamento: op.id }))}
                data-alongamento-nivel={op.id}
                className={cn(
                  "h-9 rounded-xl border text-[11.5px] font-semibold transition-colors",
                  ativo
                    ? op.id === "remover"
                      ? "border-rosa/60 bg-rosa/15 text-rosa-3"
                      : "border-ciano/60 bg-ciano/20 text-texto"
                    : "border-linha bg-superficie text-texto-3",
                )}
              >
                {op.rotulo}
              </button>
            );
          })}
        </div>
      </Cartao>

      {/* Resumo da divisão científica calculada */}
      <div className="flex items-start gap-2 rounded-2xl border border-verde/25 bg-verde/10 px-3.5 py-3 text-[12px] leading-relaxed text-forte" data-resumo-divisao>
        <SlidersHorizontal aria-hidden className="mt-0.5 h-4 w-4 flex-none text-verde-3" />
        <span>
          <b className="text-verde-3">Divisão calculada:</b> {resumoDivisao.texto}
        </span>
      </div>

      {/* CTA principal */}
      <div className="flex flex-col gap-1.5 pt-1">
        <Botao
          variante="w"
          icone={Sparkles}
          className="h-12 w-full rounded-2xl"
          disabled={!resumoDivisao.podeGerar}
          onClick={gerar}
          data-personalizador-gerar
        >
          Gerar meu treino personalizado <ArrowRight aria-hidden className="h-4 w-4" />
        </Botao>
        <p className="text-center text-[11px] text-texto-3">Seu treino atual do treinador (se houver) não é apagado</p>
      </div>
    </div>
  );
}
