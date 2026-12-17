// Physiq — Fase 1 / 1B: experiência completa de Minha Dieta Interativa (meta científica + 3 modelos prontos + montar do zero + semáforo + dicas + sincronização em nuvem).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, BookmarkCheck, CalendarClock, Check, ChefHat, Cloud, CloudOff, Layers, Plus, RefreshCw, Settings2, Utensils } from "lucide-react";
import { toast } from "sonner";
import { meuPerfilAluno } from "@/app-aluno/perfil/pecas/api";
import { mudarObjetivo } from "@/app-aluno/sozinho/api";
import { lerNascimentoLocal, normalizarNascimentoISO, salvarNascimentoLocal } from "@/lib/nascimento";
import { novoId } from "@/lib/novoId";
import { PratosProntos } from "@/nutricao/app/ui/PratosProntos";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip, type TomChip } from "@/ui/premium/Chip";
import { Segmentado } from "@/ui/premium/Segmentado";
import { criarItemDeAlimento } from "../alimentosBase";
import { gerarDicasDoDia } from "../dicas";
import { calcularMetaCientifica, calcularProjecaoPeso, rotuloObjetivoNutri } from "../metaCientifica";
import { criarRefeicoesVazias } from "../modelosProntos";
import { lerDietaInterativaNuvem, salvarDietaInterativaNuvem } from "../nuvem";
import { clonarRefeicoes, hojeLocalISO, lerEstadoDieta, mesclarEstadosDieta, salvarEstadoDieta } from "../persistencia";
import { avaliarDiaInterativo, avaliarDivergenciaDieta } from "../semaforo";
import type {
  AdicaoSugerida,
  AlimentoBase,
  CorSemaforo,
  EstadoDietaInterativa,
  NivelModelo,
  ObjetivoNutri,
  PerfilNutri,
  RefeicaoInterativa,
  TrocaSugerida,
} from "../tipos";
import { CardSemaforo } from "./CardSemaforo";
import { EditorRefeicao } from "./EditorRefeicao";
import { EscolherModelo } from "./EscolherModelo";
import { SetupMeta } from "./SetupMeta";

type Visao = "minha" | "pratos";
type TelaSetup = "nenhum" | "meta" | "modelo";
type StatusNuvem = "carregando" | "sincronizado" | "salvando" | "offline";

const TOM_REF: Record<CorSemaforo, TomChip> = { verde: "n", amarelo: "a", vermelho: "r", neutro: "g" };

export function MinhaDieta({
  userId,
  objetivoInicial,
}: {
  userId: string;
  objetivoInicial?: ObjetivoNutri | null;
}) {
  const hoje = hojeLocalISO();
  const [visao, setVisao] = useState<Visao>("minha");
  const [estado, setEstado] = useState<EstadoDietaInterativa>(() => lerEstadoDieta(userId));
  const [setup, setSetup] = useState<TelaSetup>(() => (estado.perfil ? "nenhum" : "meta"));
  const [perfilTemp, setPerfilTemp] = useState<PerfilNutri | null>(estado.perfil);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [statusNuvem, setStatusNuvem] = useState<StatusNuvem>("carregando");
  const [dataNascimento, setDataNascimento] = useState<string | null>(() => lerNascimentoLocal(userId));

  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const pendenteRef = useRef<EstadoDietaInterativa | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const montadoRef = useRef(true);

  const enviarParaNuvem = useCallback(
    async (alvo: EstadoDietaInterativa) => {
      pendenteRef.current = null;
      if (montadoRef.current) setStatusNuvem("salvando");
      const r = await salvarDietaInterativaNuvem(alvo);
      if (!montadoRef.current) return;
      if (r.ok) {
        if (r.atualizado_em && estadoRef.current.atualizado_em === alvo.atualizado_em) {
          const comTs = { ...estadoRef.current, atualizado_em: r.atualizado_em };
          salvarEstadoDieta(userId, comTs);
        }
        setStatusNuvem("sincronizado");
      } else {
        pendenteRef.current = alvo;
        setStatusNuvem("offline");
      }
    },
    [userId],
  );

  const agendarEnvioNuvem = useCallback(
    (alvo: EstadoDietaInterativa) => {
      pendenteRef.current = alvo;
      setStatusNuvem("salvando");
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (pendenteRef.current) void enviarParaNuvem(pendenteRef.current);
      }, 800);
    },
    [enviarParaNuvem],
  );

  // Sincronização inicial ao abrir a aba (ou trocar de usuário): instantâneo do cache local + mescla silenciosa com a nuvem.
  useEffect(() => {
    montadoRef.current = true;
    let cancelado = false;
    const localInicial = lerEstadoDieta(userId);
    setEstado(localInicial);
    setSetup(localInicial.perfil ? "nenhum" : "meta");
    setPerfilTemp(localInicial.perfil);
    setDataNascimento(lerNascimentoLocal(userId));

    // Busca data de nascimento em paralelo sem bloquear a sincronização da dieta
    void meuPerfilAluno()
      .then((perfilSrv) => {
        if (cancelado || !montadoRef.current) return;
        const nascSrv = normalizarNascimentoISO(perfilSrv?.nascimento);
        if (nascSrv) {
          salvarNascimentoLocal(userId, nascSrv);
          setDataNascimento(nascSrv);
        }
      })
      .catch(() => undefined);

    void (async () => {
      const r = await lerDietaInterativaNuvem();
      if (cancelado || !montadoRef.current) return;
      if (!r.ok) {
        setStatusNuvem("offline");
        return;
      }
      const mescla = mesclarEstadosDieta(estadoRef.current, r.estado);
      if (mescla.mudouLocal) {
        const salvo = salvarEstadoDieta(userId, mescla.estado);
        setEstado(salvo);
        if (salvo.perfil) {
          setPerfilTemp(salvo.perfil);
          setSetup((atual) => (atual === "meta" && !estadoRef.current.perfil ? "nenhum" : atual));
        }
      }
      if (mescla.precisaSubirNuvem) {
        void enviarParaNuvem(mescla.estado);
      } else {
        setStatusNuvem("sincronizado");
      }
    })();

    const aoOcultar = () => {
      if (document.visibilityState === "hidden" && pendenteRef.current) {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        void enviarParaNuvem(pendenteRef.current);
      }
    };
    const aoVoltarOnline = () => {
      if (pendenteRef.current) void enviarParaNuvem(pendenteRef.current);
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", aoOcultar);
    if (typeof window !== "undefined") window.addEventListener("online", aoVoltarOnline);

    return () => {
      cancelado = true;
      montadoRef.current = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendenteRef.current) {
        void salvarDietaInterativaNuvem(pendenteRef.current);
        pendenteRef.current = null;
      }
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", aoOcultar);
      if (typeof window !== "undefined") window.removeEventListener("online", aoVoltarOnline);
    };
  }, [userId, enviarParaNuvem]);

  const atualizarEstado = (proximo: EstadoDietaInterativa) => {
    const comTimestamp = salvarEstadoDieta(userId, { ...proximo, atualizado_em: new Date().toISOString() });
    setEstado(comTimestamp);
    agendarEnvioNuvem(comTimestamp);
  };

  const refeicoesHoje: RefeicaoInterativa[] = useMemo(() => {
    if (estado.dias[hoje]) return estado.dias[hoje];
    if (estado.cardapio_padrao) return clonarRefeicoes(estado.cardapio_padrao, true);
    return criarRefeicoesVazias();
  }, [estado.dias, estado.cardapio_padrao, hoje]);

  const gravarRefeicoesHoje = (lista: RefeicaoInterativa[], extras?: Partial<EstadoDietaInterativa>) => {
    atualizarEstado({
      ...estado,
      ...extras,
      dias: { ...estado.dias, [hoje]: lista },
    });
  };

  const perfilAtivo = estado.perfil;
  const meta = useMemo(() => (perfilAtivo ? calcularMetaCientifica(perfilAtivo) : null), [perfilAtivo]);
  const projecao = useMemo(() => (perfilAtivo && meta ? calcularProjecaoPeso(perfilAtivo, meta) : null), [perfilAtivo, meta]);
  const avaliacao = useMemo(
    () => (meta ? avaliarDiaInterativo(refeicoesHoje, meta) : null),
    [refeicoesHoje, meta],
  );
  const divergencia = useMemo(() => {
    if (!perfilAtivo || !meta) return null;
    const base = refeicoesHoje.some((r) => r.itens.length > 0) ? refeicoesHoje : (estado.cardapio_padrao ?? []);
    return avaliarDivergenciaDieta(base, perfilAtivo, meta);
  }, [perfilAtivo, meta, refeicoesHoje, estado.cardapio_padrao]);
  const dicas = useMemo(
    () => (meta && avaliacao ? gerarDicasDoDia(refeicoesHoje, meta, avaliacao) : []),
    [refeicoesHoje, meta, avaliacao],
  );

  const rolarParaOTopo = () => {
    try {
      window.scrollTo({ top: 0 });
    } catch {
      // jsdom nos testes unitarios nao implementa window.scrollTo
    }
  };

  const sincronizarObjetivoApp = (objetivo: PerfilNutri["objetivo"]) => {
    if (objetivo === "emagrecer" || objetivo === "manter" || objetivo === "ganhar_massa") {
      void mudarObjetivo(objetivo).catch(() => {
        /* silencioso: pode estar offline ou em ambiente sem matrícula do app */
      });
    }
  };

  const concluirPassoMeta = (perfil: PerfilNutri) => {
    setPerfilTemp(perfil);
    setSetup("modelo");
    rolarParaOTopo();
  };

  const salvarSoObjetivo = (perfil: PerfilNutri) => {
    const novoMeta = calcularMetaCientifica(perfil);
    atualizarEstado({
      ...estado,
      perfil,
    });
    sincronizarObjetivoApp(perfil.objetivo);
    setPerfilTemp(perfil);
    setSetup("nenhum");
    rolarParaOTopo();
    const base = refeicoesHoje.some((r) => r.itens.length > 0) ? refeicoesHoje : (estado.cardapio_padrao ?? []);
    const div = avaliarDivergenciaDieta(base, perfil, novoMeta);
    if (div) {
      toast.warning("Objetivo atualizado! Sua dieta atual ficou divergente da nova meta.");
    } else {
      toast.success("Objetivo e meta atualizados!");
    }
  };

  const concluirEscolhaModelo = (nivel: NivelModelo, refeicoes: RefeicaoInterativa[]) => {
    const perfilFinal = perfilTemp ?? perfilAtivo;
    if (!perfilFinal) return;
    const clonadas = clonarRefeicoes(refeicoes, true);
    atualizarEstado({
      ...estado,
      perfil: perfilFinal,
      modelo_escolhido: nivel,
      cardapio_padrao: nivel === "personalizado" ? estado.cardapio_padrao : clonarRefeicoes(clonadas, true),
      dias: { ...estado.dias, [hoje]: clonadas },
    });
    sincronizarObjetivoApp(perfilFinal.objetivo);
    setSetup("nenhum");
    rolarParaOTopo();
    toast.success(nivel === "personalizado" ? "Pronto! Monte suas refeições abaixo." : "Base aplicada! Toque em qualquer refeição para editar.");
  };

  const mudarGramas = (refId: string, itemId: string, gramas: number) => {
    const prox = refeicoesHoje.map((r) =>
      r.id === refId ? { ...r, itens: r.itens.map((it) => (it.id === itemId ? { ...it, gramas } : it)) } : r,
    );
    gravarRefeicoesHoje(prox);
  };

  const removerItem = (refId: string, itemId: string) => {
    const prox = refeicoesHoje.map((r) =>
      r.id === refId ? { ...r, itens: r.itens.filter((it) => it.id !== itemId) } : r,
    );
    gravarRefeicoesHoje(prox);
  };

  const adicionarAlimento = (refId: string, alimento: AlimentoBase, gramas?: number) => {
    const novo = criarItemDeAlimento(alimento, gramas ?? alimento.porcao_g, novoId());
    const prox = refeicoesHoje.map((r) => (r.id === refId ? { ...r, itens: [...r.itens, novo] } : r));
    gravarRefeicoesHoje(prox);
  };

  const trocarItem = (refId: string, itemId: string, para: AlimentoBase, gramas?: number) => {
    const prox = refeicoesHoje.map((r) =>
      r.id === refId
        ? {
            ...r,
            itens: r.itens.map((it) =>
              it.id === itemId ? criarItemDeAlimento(para, gramas ?? it.gramas, it.id) : it,
            ),
          }
        : r,
    );
    gravarRefeicoesHoje(prox);
    toast.success(`Trocado para ${para.nome}`);
  };

  const aplicarTrocaDica = (t: TrocaSugerida) => {
    trocarItem(t.refeicao_id, t.item_id, t.para_alimento, t.para_gramas);
  };

  const aplicarAdicaoDica = (a: AdicaoSugerida) => {
    adicionarAlimento(a.refeicao_id, a.alimento, a.gramas);
    toast.success(`Adicionado ${a.gramas}g de ${a.alimento.nome} no ${a.refeicao_nome}`);
  };

  const alternarConcluida = (refId: string) => {
    const prox = refeicoesHoje.map((r) => (r.id === refId ? { ...r, concluida: !r.concluida } : r));
    gravarRefeicoesHoje(prox);
  };

  const adicionarNovaRefeicao = () => {
    const num = refeicoesHoje.length + 1;
    const nova: RefeicaoInterativa = {
      id: novoId(),
      nome: `Refeição ${num}`,
      horario: "18:00",
      peso_meta: 0.15,
      itens: [],
      concluida: false,
    };
    gravarRefeicoesHoje([...refeicoesHoje, nova]);
    setEditandoId(nova.id);
  };

  const excluirRefeicao = (refId: string) => {
    if (refeicoesHoje.length <= 1) return;
    gravarRefeicoesHoje(refeicoesHoje.filter((r) => r.id !== refId));
    toast.success("Refeição removida.");
  };

  const salvarComoPadrao = () => {
    atualizarEstado({
      ...estado,
      cardapio_padrao: clonarRefeicoes(refeicoesHoje, true),
      dias: { ...estado.dias, [hoje]: refeicoesHoje },
    });
    toast.success("Salvo como seu cardápio padrão pros próximos dias!");
  };

  const criarAlimentoProprio = (dados: Omit<AlimentoBase, "id" | "proprio">): AlimentoBase => {
    const criado: AlimentoBase = { ...dados, id: `meu-${novoId()}`, proprio: true };
    atualizarEstado({ ...estado, meus_alimentos: [criado, ...estado.meus_alimentos] });
    return criado;
  };

  const refeicaoAberta = editandoId ? refeicoesHoje.find((r) => r.id === editandoId) ?? null : null;
  const avalRefeicaoAberta = refeicaoAberta && avaliacao ? avaliacao.por_refeicao[refeicaoAberta.id] ?? null : null;

  return (
    <div className="flex flex-col gap-3" data-dieta-interativa>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmentado<Visao>
          rotulo="Modo da alimentação"
          valor={visao}
          aoMudar={setVisao}
          opcoes={[
            { valor: "minha", rotulo: "Minha Dieta" },
            { valor: "pratos", rotulo: "Pratos prontos" },
          ]}
        />
        {visao === "minha" && setup === "nenhum" && perfilAtivo && (
          <div className="flex flex-wrap items-center gap-1.5">
            {statusNuvem === "offline" ? (
              <button
                type="button"
                onClick={() => void enviarParaNuvem(pendenteRef.current ?? estadoRef.current)}
                data-dieta-nuvem-status="offline"
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-ambar/40 bg-ambar/10 px-2.5 text-[11px] font-semibold text-ambar-3"
              >
                <CloudOff aria-hidden className="h-3.5 w-3.5" /> Tentar nuvem
              </button>
            ) : (
              <span
                data-dieta-nuvem-status={statusNuvem}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-linha bg-superficie px-2.5 text-[11px] font-medium text-texto-3"
              >
                <Cloud aria-hidden className={`h-3.5 w-3.5 ${statusNuvem === "sincronizado" ? "text-verde-3" : "text-texto-3"}`} />
                {statusNuvem === "salvando" ? "Salvando…" : statusNuvem === "sincronizado" ? "Na nuvem" : "Sincronizando…"}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setPerfilTemp(perfilAtivo);
                setSetup("modelo");
              }}
              data-dieta-trocar-modelo
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-linha-2 bg-superficie px-2.5 text-[11.5px] font-semibold text-texto-2 hover:text-texto"
            >
              <Layers aria-hidden className="h-3.5 w-3.5" /> Modelos
            </button>
            <button
              type="button"
              onClick={() => {
                setPerfilTemp(perfilAtivo);
                setSetup("meta");
              }}
              data-dieta-ajustar-meta
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-linha-2 bg-superficie px-2.5 text-[11.5px] font-semibold text-texto-2 hover:text-texto"
            >
              <Settings2 aria-hidden className="h-3.5 w-3.5" /> Meta
            </button>
          </div>
        )}
      </div>

      {visao === "pratos" ? (
        <PratosProntos />
      ) : setup === "meta" ? (
        <SetupMeta
          inicial={perfilTemp ?? perfilAtivo}
          objetivoSugerido={objetivoInicial}
          dataNascimento={perfilAtivo?.data_nascimento ?? dataNascimento}
          aoContinuar={concluirPassoMeta}
          aoSalvarSoObjetivo={perfilAtivo ? salvarSoObjetivo : undefined}
          textoBotao={perfilAtivo ? "Atualizar alimentação" : "Escolher alimentação"}
          textoBotaoSecundario="Salvar só objetivo"
          aoCancelar={perfilAtivo ? () => setSetup("nenhum") : undefined}
        />
      ) : setup === "modelo" && (perfilTemp ?? perfilAtivo) ? (
        <EscolherModelo
          perfil={(perfilTemp ?? perfilAtivo)!}
          meta={calcularMetaCientifica((perfilTemp ?? perfilAtivo)!)}
          modeloAtual={estado.modelo_escolhido}
          aoVoltar={() => setSetup("meta")}
          aoEscolher={concluirEscolhaModelo}
        />
      ) : perfilAtivo && meta && avaliacao ? (
        <>
          <div
            className={`flex flex-col gap-2 rounded-2xl border px-3.5 py-2.5 ${
              divergencia ? "border-rosa/50 bg-rosa/10" : "border-verde/25 bg-verde/10"
            }`}
            data-dieta-faixa-objetivo
            data-dieta-divergente={divergencia ? divergencia.direcao : "nao"}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-forte">
                <b className={divergencia ? "text-rosa-3" : "text-verde-3"}>{rotuloObjetivoNutri(perfilAtivo.objetivo)}</b>
                <span>
                  {perfilAtivo.peso_alvo_kg !== perfilAtivo.peso_atual_kg
                    ? `· ${perfilAtivo.peso_atual_kg} → ${perfilAtivo.peso_alvo_kg} kg`
                    : `· ${perfilAtivo.peso_atual_kg} kg`}
                </span>
                {divergencia && (
                  <Chip tom="r" icone={AlertTriangle} data-dieta-tag-divergente>
                    {divergencia.tag}
                  </Chip>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPerfilTemp(perfilAtivo);
                  setSetup("meta");
                }}
                data-dieta-editar-objetivo
                className={`text-[11px] font-semibold underline underline-offset-2 ${divergencia ? "text-rosa-3" : "text-verde-3"}`}
              >
                Editar objetivo
              </button>
            </div>
            {projecao && (
              <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-forte" data-dieta-projecao>
                <CalendarClock aria-hidden className="mt-0.5 h-3.5 w-3.5 flex-none text-verde-3" />
                <span>{projecao.frase}</span>
              </p>
            )}
          </div>

          {divergencia && (
            <Cartao className="flex flex-col gap-2.5 border-rosa/55 bg-rosa/10 px-4 py-3.5" data-dieta-alerta-divergencia={divergencia.direcao}>
              <div className="flex items-start gap-2.5">
                <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 flex-none text-rosa-3" />
                <div className="min-w-0 flex-1">
                  <b className="block text-[13px] font-bold text-texto">{divergencia.titulo}</b>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-forte">{divergencia.mensagem}</p>
                </div>
              </div>
              <Botao
                variante="w"
                tamanho="sm"
                icone={RefreshCw}
                className="w-full"
                onClick={() => {
                  setPerfilTemp(perfilAtivo);
                  setSetup("modelo");
                  rolarParaOTopo();
                }}
                data-dieta-atualizar-divergencia
              >
                Atualizar dieta para o novo objetivo
              </Botao>
            </Cartao>
          )}

          <CardSemaforo
            meta={meta}
            diasTreino={perfilAtivo.dias_treino_semana}
            avaliacao={avaliacao}
            dicas={dicas}
            aoAplicarTroca={aplicarTrocaDica}
            aoAplicarAdicao={aplicarAdicaoDica}
          />

          <div className="mt-1 flex items-center justify-between px-1">
            <span className="text-[13.5px] font-semibold text-texto">Refeições de hoje (toque para editar)</span>
            <button
              type="button"
              onClick={adicionarNovaRefeicao}
              data-dieta-nova-refeicao-livre
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-verde-3"
            >
              <Plus aria-hidden className="h-3.5 w-3.5" /> Nova
            </button>
          </div>

          <div className="flex flex-col gap-2" data-lista-refeicoes-interativas>
            {refeicoesHoje.map((r) => {
              const av = avaliacao.por_refeicao[r.id];
              const resumo =
                r.itens.length > 0
                  ? r.itens.map((i) => `${i.nome} (${i.gramas}g)`).join(" · ")
                  : "Toque para adicionar alimentos";
              const borda =
                av?.cor === "vermelho"
                  ? "border-rosa/40 bg-rosa/5"
                  : r.itens.length === 0
                    ? "border-dashed border-ambar/35"
                    : "";
              return (
                <Cartao
                  key={r.id}
                  className={`flex items-center gap-3 px-3 py-2.5 ${borda}`}
                  data-refeicao-interativa={r.id}
                  data-refeicao-cor={av?.cor ?? "neutro"}
                >
                  <button
                    type="button"
                    onClick={() => setEditandoId(r.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[14px] border border-linha bg-superficie text-verde-3">
                      {r.itens.length > 0 ? <Utensils aria-hidden className="h-4 w-4" /> : <ChefHat aria-hidden className="h-4 w-4 text-ambar-3" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center justify-between gap-1.5">
                        <b className="truncate text-[14px] font-semibold text-texto">{r.nome}</b>
                        {av && <Chip tom={TOM_REF[av.cor]}>● {av.rotulo.toUpperCase()}</Chip>}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-texto-2">{resumo}</span>
                      <span className="mt-0.5 block text-[11px] tabular-nums text-texto-3">
                        <b className={av?.cor === "vermelho" ? "text-rosa-3" : "text-forte"}>{av?.totais.kcal ?? 0} kcal</b>
                        {r.itens.length > 0 && av
                          ? ` · ${Math.round(av.totais.proteina_g)}g P · ${Math.round(av.totais.carboidrato_g)}g C · ${Math.round(av.totais.gordura_g)}g G`
                          : ` · meta ~${av?.meta_kcal ?? 0} kcal`}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={r.concluida ? `Desmarcar ${r.nome}` : `Marcar ${r.nome} como feita`}
                    aria-pressed={r.concluida}
                    disabled={r.itens.length === 0}
                    onClick={() => alternarConcluida(r.id)}
                    data-refeicao-marcar={r.id}
                    className={`flex h-8 w-8 flex-none items-center justify-center rounded-full border transition-colors ${
                      r.concluida
                        ? "border-verde bg-verde text-fundo"
                        : r.itens.length === 0
                          ? "border-linha bg-superficie text-texto-4 opacity-50"
                          : "border-linha-2 bg-superficie text-texto-2"
                    }`}
                  >
                    <Check aria-hidden className="h-4 w-4" strokeWidth={2.4} />
                  </button>
                </Cartao>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Botao
              variante="g"
              tamanho="sm"
              icone={BookmarkCheck}
              className="flex-1"
              onClick={salvarComoPadrao}
              disabled={!avaliacao.tem_alimentos}
              data-dieta-salvar-padrao
            >
              Salvar como meu cardápio padrão
            </Botao>
          </div>

          <p className="px-1 pt-0.5 text-[11px] leading-relaxed text-texto-3">
            Cálculo estimado com base na tabela TACO e Mifflin-St Jeor — não substitui o acompanhamento de um nutricionista.
          </p>

          <EditorRefeicao
            refeicao={refeicaoAberta}
            avaliacao={avalRefeicaoAberta}
            meusAlimentos={estado.meus_alimentos}
            aoFechar={() => setEditandoId(null)}
            aoMudarGramas={mudarGramas}
            aoRemoverItem={removerItem}
            aoAdicionarAlimento={adicionarAlimento}
            aoTrocarItem={trocarItem}
            aoCriarAlimentoProprio={criarAlimentoProprio}
            aoExcluirRefeicao={refeicoesHoje.length > 1 ? excluirRefeicao : undefined}
          />
        </>
      ) : null}
    </div>
  );
}
