// Physiq — Tutorial obrigatório no 1º login (e em upgrade de plano) do aluno sem profissional.
// Suporta: só Treino (Dados → Treino), só Alimentação (Dados → Dieta), Treino + Alimentação (Dados → Treino → Dieta)
// e upgrade de plano (mostra somente o módulo que ficou faltando).
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { CheckCircle2, Dumbbell, LogOut, RefreshCw, Sparkles, UserRound, Utensils } from "lucide-react";
import { toast } from "sonner";
import { mudarObjetivo } from "@/app-aluno/sozinho/api";
import { calcularMetaCientifica } from "@/dieta-interativa/metaCientifica";
import { salvarDietaInterativaNuvem } from "@/dieta-interativa/nuvem";
import { clonarRefeicoes, hojeLocalISO, salvarEstadoDieta } from "@/dieta-interativa/persistencia";
import type { EstadoDietaInterativa, NivelModelo, ObjetivoNutri, PerfilNutri, RefeicaoInterativa } from "@/dieta-interativa/tipos";
import { EscolherModelo } from "@/dieta-interativa/ui/EscolherModelo";
import { SetupMeta } from "@/dieta-interativa/ui/SetupMeta";
import { cn } from "@/lib/utils";
import { useSessao } from "@/nucleo/sessao";
import { PersonalizadorTreino } from "@/treino/personalizador/ui/PersonalizadorTreino";
import type { ExercicioCatalogo } from "@/treino/personalizador/tipos";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Marca } from "@/ui/premium/Marca";
import {
  diasSugeridosPorFrequencia,
  etapasDoTutorial,
  marcarModulosConcluidos,
  type EtapaTutorial,
} from "./regras";

const META_ETAPA: Record<EtapaTutorial, { curto: string; icone: typeof UserRound }> = {
  dados: { curto: "Dados", icone: UserRound },
  treino: { curto: "Treino", icone: Dumbbell },
  dieta: { curto: "Dieta", icone: Utensils },
};

export interface TutorialPrimeiroLoginProps {
  userId: string;
  primeiroNome: string;
  comTreino: boolean;
  comAlimentacao: boolean;
  /** True quando o aluno já tinha um módulo montado e fez upgrade de plano para adicionar o outro. */
  modoUpgrade?: boolean;
  /** True quando o aluno já tem treino montado (ex.: upgrade de só Treino → Treino + Alimentação). */
  jaTemTreino?: boolean;
  /** True quando o aluno já tem alimentação montada (ex.: upgrade de só Alimentação → Treino + Alimentação). */
  jaTemDieta?: boolean;
  objetivoInicial: ObjetivoNutri | null;
  dataNascimento?: string | null;
  etapaInicial: EtapaTutorial;
  estadoDietaInicial: EstadoDietaInterativa;
  aoFinalizar: (destino: string) => void;
  /** Permite injetar catálogo em testes unitários. */
  catalogoExterno?: readonly ExercicioCatalogo[];
}

export function TutorialPrimeiroLogin({
  userId,
  primeiroNome,
  comTreino,
  comAlimentacao,
  modoUpgrade = false,
  jaTemTreino = false,
  jaTemDieta = false,
  objetivoInicial,
  dataNascimento,
  etapaInicial,
  estadoDietaInicial,
  aoFinalizar,
  catalogoExterno,
}: TutorialPrimeiroLoginProps) {
  const { sair, treino, tentarTreinoDeNovo } = useSessao();
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const etapas = useMemo(
    () => etapasDoTutorial({ comTreino, comAlimentacao }),
    [comTreino, comAlimentacao],
  );
  const [etapa, setEtapa] = useState<EtapaTutorial>(etapaInicial);
  const [estadoDieta, setEstadoDieta] = useState<EstadoDietaInterativa>(estadoDietaInicial);
  const [treinoMontado, setTreinoMontado] = useState(jaTemTreino);
  const [dietaMontada, setDietaMontada] = useState(jaTemDieta);
  const [salvandoDados, setSalvandoDados] = useState(false);
  const [salvandoDieta, setSalvandoDieta] = useState(false);

  const etapaConcluida = (id: EtapaTutorial): boolean => {
    if (id === "dados") return Boolean(estadoDieta.perfil) && etapa !== "dados";
    if (id === "treino") return treinoMontado && etapa !== "treino";
    if (id === "dieta") return dietaMontada && etapa !== "dieta";
    return false;
  };

  const concluidasCount = etapas.filter((id) => etapaConcluida(id)).length;
  const progressoPct = Math.min(100, Math.round(((concluidasCount + 1) / etapas.length) * 100));

  const irPara = (proxima: EtapaTutorial) => {
    setEtapa(proxima);
    try {
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      window.scrollTo({ top: 0 });
    } catch {
      /* jsdom */
    }
  };

  const persistirEstadoNuvem = async (proximo: EstadoDietaInterativa) => {
    try {
      const r = await salvarDietaInterativaNuvem(proximo);
      if (r.ok && r.atualizado_em) {
        const sincronizado = salvarEstadoDieta(userId, { ...proximo, atualizado_em: r.atualizado_em });
        setEstadoDieta(sincronizado);
      }
    } catch {
      // Já salvo localmente; sincroniza assim que reconectar.
    }
  };

  const salvarDados = async (perfil: PerfilNutri) => {
    setSalvandoDados(true);
    const agora = new Date().toISOString();
    const proximo = salvarEstadoDieta(userId, {
      ...estadoDieta,
      perfil: {
        ...perfil,
        ...(treinoMontado ? { tutorial_treino_ok: true } : {}),
        ...(dietaMontada ? { tutorial_dieta_ok: true } : {}),
        atualizado_em: agora,
      },
      atualizado_em: agora,
    });
    setEstadoDieta(proximo);
    if (perfil.objetivo === "emagrecer" || perfil.objetivo === "manter" || perfil.objetivo === "ganhar_massa") {
      void mudarObjetivo(perfil.objetivo).catch(() => {});
    }
    await persistirEstadoNuvem(proximo);
    setSalvandoDados(false);

    if (comTreino && !treinoMontado) {
      toast.success("Dados salvos! Agora vamos montar o seu treino.");
      irPara("treino");
      return;
    }
    if (comAlimentacao && !dietaMontada) {
      toast.success("Dados salvos! Agora vamos montar a sua alimentação.");
      irPara("dieta");
      return;
    }
    marcarModulosConcluidos(userId, { treino: comTreino, nutricao: comAlimentacao });
    aoFinalizar("/");
  };

  const concluirTreino = async () => {
    setTreinoMontado(true);
    marcarModulosConcluidos(userId, { treino: true });

    if (estadoDieta.perfil) {
      const agora = new Date().toISOString();
      const proximo = salvarEstadoDieta(userId, {
        ...estadoDieta,
        perfil: { ...estadoDieta.perfil, tutorial_treino_ok: true, atualizado_em: agora },
        atualizado_em: agora,
      });
      setEstadoDieta(proximo);
      void persistirEstadoNuvem(proximo);
    }

    if (comAlimentacao && !dietaMontada) {
      toast.success("Treino salvo na sua semana! Agora vamos montar sua alimentação.");
      irPara("dieta");
      return;
    }
    toast.success("Tudo pronto! Seu treino já está montado na sua semana.");
    aoFinalizar("/treino");
  };

  const escolherDieta = async (nivel: NivelModelo, refeicoes: RefeicaoInterativa[]) => {
    if (!estadoDieta.perfil) {
      irPara("dados");
      return;
    }
    setSalvandoDieta(true);
    const hoje = hojeLocalISO();
    const agora = new Date().toISOString();
    const proximo = salvarEstadoDieta(userId, {
      ...estadoDieta,
      perfil: {
        ...estadoDieta.perfil,
        ...(treinoMontado ? { tutorial_treino_ok: true } : {}),
        tutorial_dieta_ok: true,
        atualizado_em: agora,
      },
      modelo_escolhido: nivel,
      cardapio_padrao: clonarRefeicoes(refeicoes, true),
      dias: {
        ...estadoDieta.dias,
        [hoje]: clonarRefeicoes(refeicoes, true),
      },
      atualizado_em: agora,
    });
    setEstadoDieta(proximo);
    await persistirEstadoNuvem(proximo);
    setSalvandoDieta(false);
    setDietaMontada(true);
    marcarModulosConcluidos(userId, { treino: treinoMontado, nutricao: true });

    if (comTreino && !treinoMontado) {
      toast.success("Alimentação salva! Agora falta só montar o seu treino.");
      irPara("treino");
      return;
    }
    toast.success(
      comTreino
        ? "Tudo pronto! Seu treino e sua alimentação já estão configurados."
        : "Tudo pronto! Sua alimentação já está configurada.",
    );
    aoFinalizar(nivel === "personalizado" ? "/dieta" : "/");
  };

  const perfilAtual = estadoDieta.perfil;
  const metaCalculada = useMemo(() => (perfilAtual ? calcularMetaCientifica(perfilAtual) : null), [perfilAtual]);
  const diasFrequencia = perfilAtual?.dias_treino_semana ?? 4;
  const diasIniciais = useMemo(() => diasSugeridosPorFrequencia(diasFrequencia), [diasFrequencia]);
  const faltaDietaDepoisDoTreino = comAlimentacao && !dietaMontada;

  const textoBotaoDados = comTreino && !treinoMontado
    ? "Salvar e montar meu treino"
    : "Salvar e montar minha alimentação";

  const subtituloCabecalho = modoUpgrade
    ? "Novo módulo no seu plano"
    : "Primeiros passos";

  return (
    <div
      ref={scrollRef}
      data-tutorial-primeiro-login={etapa}
      data-tutorial-upgrade={modoUpgrade ? "1" : "0"}
      data-tutorial-scroll
      style={{ "--casca-reserva-baixo": "0px" } as CSSProperties}
      className="fixed inset-0 z-[45] overflow-y-auto bg-fundo text-texto"
    >
      <div aria-hidden className="pq-halo-app pointer-events-none fixed inset-0 -z-10" />

      <div className="mx-auto flex min-h-full max-w-3xl flex-col gap-4 px-4 pb-10 pt-[max(14px,env(safe-area-inset-top,0px))] sm:px-8">
        {/* Cabeçalho do tutorial */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Marca tamanho={30} soIcone />
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.06em] text-verde-3">
                {subtituloCabecalho}
              </p>
              <h1 className="truncate text-[17px] font-bold tracking-[-0.02em] text-texto">
                {primeiroNome ? `Olá, ${primeiroNome}` : "Bem-vindo ao Physiq"}
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void sair()}
            className="pq-botao pq-botao-g pq-botao-sm flex-none"
            data-tutorial-sair
          >
            <LogOut aria-hidden className="h-3.5 w-3.5" /> Sair
          </button>
        </header>

        {/* Stepper visual das etapas */}
        <section className="flex flex-col gap-2" aria-label="Progresso da configuração inicial" data-tutorial-stepper>
          <div className={cn("grid gap-1.5", etapas.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
            {etapas.map((id, idx) => {
              const info = META_ETAPA[id];
              const Icone = info.icone;
              const ativo = id === etapa;
              const concluida = etapaConcluida(id);
              return (
                <div
                  key={id}
                  data-tutorial-passo-item={id}
                  data-tutorial-passo-estado={ativo ? "ativo" : concluida ? "feito" : "pendente"}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-2xl border px-2.5 py-2 text-[12px] font-semibold transition-colors",
                    ativo
                      ? "border-verde/60 bg-verde/15 text-texto"
                      : concluida
                        ? "border-verde/30 bg-superficie text-verde-3"
                        : "border-linha bg-superficie text-texto-3",
                  )}
                >
                  {concluida ? (
                    <CheckCircle2 aria-hidden className="h-3.5 w-3.5 flex-none text-verde-3" />
                  ) : (
                    <Icone aria-hidden className={cn("h-3.5 w-3.5 flex-none", ativo ? "text-verde-3" : "text-texto-3")} />
                  )}
                  <span className="truncate">
                    {idx + 1}. {info.curto}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-superficie-2">
            <div
              className="h-full rounded-full bg-verde transition-[width] duration-300"
              style={{ width: `${progressoPct}%` }}
            />
          </div>
        </section>

        {/* ETAPA 1: DADOS DO USUÁRIO, OBJETIVO E PESO META */}
        {etapa === "dados" && (
          <div key="etapa-dados" className="flex flex-col gap-3 animate-in fade-in-0 duration-200" data-tutorial-etapa="dados">
            <div
              className="flex items-start gap-2 rounded-2xl border border-violeta/30 bg-violeta/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-forte"
              data-tutorial-dica="dados"
            >
              <Sparkles aria-hidden className="mt-0.5 h-4 w-4 flex-none text-violeta-3" />
              <span>
                {comTreino && comAlimentacao
                  ? "Primeiro, preencha seus dados, objetivo e peso meta. Assim que salvar, montamos o seu treino e depois a sua alimentação."
                  : comTreino
                    ? "Primeiro, preencha seus dados, objetivo e peso meta. Assim que salvar, já montamos o seu treino personalizado."
                    : "Primeiro, preencha seus dados, objetivo e peso meta. Assim que salvar, já montamos a sua alimentação com a projeção até o seu objetivo."}
              </span>
            </div>

            <SetupMeta
              inicial={perfilAtual}
              objetivoSugerido={objetivoInicial}
              dataNascimento={dataNascimento}
              titulo="Seus dados e objetivo"
              subtitulo={
                comAlimentacao
                  ? "Usamos essas informações para calcular suas calorias, macros e projeção mensal — e você pode editar o objetivo depois."
                  : "Usamos essas informações para montar sua rotina de treino na medida certa — e você pode editar o objetivo depois."
              }
              etiquetaPasso={`ETAPA 1/${etapas.length}`}
              textoBotao={textoBotaoDados}
              salvando={salvandoDados}
              aoContinuar={(p) => void salvarDados(p)}
            />
          </div>
        )}

        {/* ETAPA 2: TUTORIAL PARA CRIAR O TREINO */}
        {etapa === "treino" && (
          <div key="etapa-treino" className="flex flex-col gap-3 animate-in fade-in-0 duration-200" data-tutorial-etapa="treino">
            {modoUpgrade && (
              <div
                className="flex items-start gap-2 rounded-2xl border border-verde/30 bg-verde/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-forte"
                data-tutorial-banner-upgrade="treino"
              >
                <Sparkles aria-hidden className="mt-0.5 h-4 w-4 flex-none text-verde-3" />
                <span>Seu plano agora inclui Treino! Vamos montar sua semana de treinos aproveitando os dados que você já salvou.</span>
              </div>
            )}

            {treino.estado === "erro" && (
              <Cartao className="flex flex-wrap items-center justify-between gap-2 border-ambar/40 bg-ambar/10 px-3.5 py-3">
                <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-texto">
                  A conexão da área de treino falhou. Reconecte para salvar seu treino na semana.
                </p>
                <Botao variante="g" tamanho="sm" icone={RefreshCw} onClick={tentarTreinoDeNovo} data-tutorial-reconectar-treino>
                  Reconectar
                </Botao>
              </Cartao>
            )}

            <PersonalizadorTreino
              key={`treino-${diasFrequencia}`}
              catalogoExterno={catalogoExterno}
              modoTutorial
              diasIniciais={diasIniciais}
              dicaPasso1={`Já marcamos ${diasFrequencia} ${diasFrequencia === 1 ? "dia" : "dias"} pela sua resposta. Ajuste os dias, duração, nível, local e toque nos músculos que quer dar ênfase.`}
              dicaPasso2="Confira o volume semanal e os exercícios de cada dia. Toque em Trocar se quiser substituir algum exercício antes de aplicar."
              textoBotaoAplicar={faltaDietaDepoisDoTreino ? "Salvar treino e montar dieta" : "Salvar treino e entrar no app"}
              aoVoltar={() => irPara("dados")}
              aoConcluir={() => void concluirTreino()}
            />
          </div>
        )}

        {/* ETAPA 3: TUTORIAL PARA CRIAR A ALIMENTAÇÃO */}
        {etapa === "dieta" && perfilAtual && metaCalculada && (
          <div key="etapa-dieta" className="flex flex-col gap-3 animate-in fade-in-0 duration-200" data-tutorial-etapa="dieta">
            <div
              className="flex items-start gap-2 rounded-2xl border border-verde/30 bg-verde/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-forte"
              data-tutorial-dica="dieta"
              data-tutorial-banner-upgrade={modoUpgrade ? "dieta" : undefined}
            >
              <Sparkles aria-hidden className="mt-0.5 h-4 w-4 flex-none text-verde-3" />
              <span>
                {modoUpgrade
                  ? "Seu plano agora inclui Alimentação! Já calculamos sua meta e projeção pelos seus dados — escolha um cardápio pronto (editável depois) ou comece do zero."
                  : "Última etapa! Já calculamos sua meta diária e projeção pelos seus dados. Escolha um cardápio pronto (100% editável depois) ou comece do zero."}
              </span>
            </div>

            <EscolherModelo
              perfil={perfilAtual}
              meta={metaCalculada}
              modeloAtual={estadoDieta.modelo_escolhido}
              textoVoltar={comTreino && !modoUpgrade ? "Voltar para o treino" : "Ajustar meus dados"}
              salvando={salvandoDieta}
              textoConfirmar={(sel, titulo) =>
                sel === "personalizado"
                  ? "Montar do zero e entrar no app"
                  : `Usar ${titulo ?? "base"} e entrar no app`
              }
              aoVoltar={() => irPara(comTreino && !modoUpgrade ? "treino" : "dados")}
              aoEscolher={(nivel, refeicoes) => void escolherDieta(nivel, refeicoes)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
