import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ClipboardCheck,
  ExternalLink,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { CLASSE_PAGINA_APP } from "@/app-aluno/perfil/pecas/TopoItem";
import {
  assinarChatIa,
  enviarPerguntaChatIa,
  limparChatIa,
  marcarTrocaAplicadaChatIa,
  obterEstadoChatIa,
} from "@/ia/chatStore";
import { aplicarTrocaNaDietaDeHoje, formatarMinutosSono } from "@/ia/regras";
import type { TrocaSugerida } from "@/ia/tipos";
import { usePhysiqIa } from "@/ia/usePhysiqIa";
import { useSnapshotIa } from "@/ia/useSnapshotIa";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import { PainelDeslizante } from "@/ui/premium/Sheet";
import { useConfirmar } from "@/ui/premium/useConfirmar";

const PERGUNTA_PERSONAL =
  "Faça uma análise completa de personal trainer com meus dados reais: 1) Onde estou acertando, 2) Onde estou errando (treinos pulados, volume semanal por músculo, cargas estagnadas, medidas/peso, dieta e sono) e 3) Os 2 ajustes mais importantes para esta semana.";

const ATALHOS = [
  { rotulo: "Feedback do Personal", pergunta: PERGUNTA_PERSONAL },
  { rotulo: "Ajustar jantar", pergunta: "O que posso melhorar na minha alimentação para bater minha meta de calorias sem passar fome?" },
  { rotulo: "Carga estagnada", pergunta: "Como evoluir minha progressão de cargas nos treinos desta semana?" },
  { rotulo: "Resumo semanal", pergunta: "Faça um resumo objetivo da minha semana cruzando dieta, treinos, medidas e sono." },
];

/**
 * Chat Physiq IA (/perfil/ia — Fase 4, fiel ao mockup 02-physiq-ia.png):
 * - Exclusivo do plano Treino + Alimentação (R$ 35) com cota de 20 msgs/dia
 * - Opt-in explícito de privacidade (só números anonimizados vão pra IA, sem nome/e-mail/CPF)
 * - Card Antes -> Depois com botão "✓ Aplicar troca hoje" (com confirmação) e "Outra opção"
 * - Atalho direto para a Avaliação Mensal
 */
export default function Ia() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const confirmar = useConfirmar();
  const { uid, elegivelPlano, estado, carregando, confirmarOptIn } = usePhysiqIa();

  const [chat, setChat] = useState(() => obterEstadoChatIa(uid));
  const [texto, setTexto] = useState("");
  const [aceitando, setAceitando] = useState(false);
  const [trocaConfirmar, setTrocaConfirmar] = useState<{ msgId: string; troca: TrocaSugerida } | null>(null);
  const fimRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setChat(obterEstadoChatIa(uid));
    return assinarChatIa(uid, (novo) => {
      setChat(novo);
      setTimeout(() => fimRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
    });
  }, [uid]);

  const mensagens = chat.mensagens;
  const enviando = chat.enviando;
  const erroEnvio = chat.erro;

  const avaliacaoAnterior = estado?.avaliacoes?.[0] ?? null;
  const snapshot = useSnapshotIa(uid, estado?.ciclo ?? null, avaliacaoAnterior);

  const usoHoje = estado?.uso_hoje ?? 0;
  const limiteDiario = estado?.limite_diario ?? 20;
  const aceitouOptIn = Boolean(estado?.ciclo.opt_in_ia_em);

  const enviar = async (perguntaForcada?: string) => {
    const q = (perguntaForcada ?? texto).trim();
    if (!q || enviando || !snapshot || !uid) return;
    if (!perguntaForcada) setTexto("");
    setTimeout(() => fimRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    await enviarPerguntaChatIa(uid, q, snapshot);
  };

  const encerrarConversa = async () => {
    if (!uid || mensagens.length === 0 || enviando) return;
    const sim = await confirmar({
      titulo: "Encerrar conversa?",
      descricao: "Tem certeza que deseja encerrar esta conversa da Physiq IA? Sem encerrar, ela fica salva por 24 horas de inatividade.",
      rotuloConfirmar: "Encerrar",
      perigo: true,
    });
    if (sim) limparChatIa(uid);
  };

  const confirmarTroca = () => {
    if (!trocaConfirmar || !uid) return;
    const res = aplicarTrocaNaDietaDeHoje(uid, trocaConfirmar.troca);
    if (res.ok) {
      marcarTrocaAplicadaChatIa(uid, trocaConfirmar.msgId);
      toast.success(res.mensagem);
    } else {
      toast.error(res.mensagem);
    }
    setTrocaConfirmar(null);
  };

  const darOptIn = async () => {
    setAceitando(true);
    try {
      await confirmarOptIn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível registrar o consentimento agora.");
    } finally {
      setAceitando(false);
    }
  };

  const contextoInicialAvaliacao = params.get("avaliacao") === "1";

  return (
    <div className={cn(CLASSE_PAGINA_APP, "flex min-h-[calc(100dvh-100px)] flex-col gap-3 pb-24")} data-pagina-ia>
      {/* Cabeçalho fiel ao mockup 02-physiq-ia.png */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Voltar"
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-linha bg-superficie text-texto"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[18px] font-bold leading-tight text-texto">Physiq IA</h1>
            <p className="truncate text-[11.5px] text-texto-2">Usa seus dados reais · últimos 14 dias</p>
          </div>
        </div>
        <div className="flex flex-none items-center gap-1.5">
          {mensagens.length > 0 && (
            <button
              type="button"
              onClick={() => void encerrarConversa()}
              disabled={enviando}
              aria-label="Encerrar conversa"
              data-ia-encerrar-conversa
              className="inline-flex h-8 items-center gap-1 rounded-full border border-rosa/35 bg-rosa/10 px-2.5 text-[11px] font-semibold text-rosa-3 transition-colors hover:bg-rosa/20 disabled:opacity-45"
            >
              <Trash2 className="h-3 w-3" aria-hidden />
              <span>Encerrar</span>
            </button>
          )}
          <Chip tom={elegivelPlano ? "n" : "g"} data-ia-plano-chip>
            {elegivelPlano ? "ATIVO" : "PLANO PRO"}
          </Chip>
        </div>
      </div>

      {/* Pílulas de contexto real */}
      {snapshot && elegivelPlano && (
        <div className="flex flex-wrap items-center gap-1.5" data-ia-contexto>
          {snapshot.peso_atual_kg && (
            <Chip tom="g">
              Peso {snapshot.peso_atual_kg}
              {snapshot.peso_meta_kg ? ` → ${snapshot.peso_meta_kg} kg` : " kg"}
            </Chip>
          )}
          {snapshot.meta_kcal && <Chip tom="n">Meta {snapshot.meta_kcal.toLocaleString("pt-BR")} kcal</Chip>}
          <Chip tom="t">{Math.max(1, Math.round(snapshot.treinos_meta_mes / 4))} treinos/sem</Chip>
          {snapshot.media_sono_min && <Chip tom="c">Sono {formatarMinutosSono(snapshot.media_sono_min)}</Chip>}
          <button
            type="button"
            onClick={() => navigate("/perfil/avaliacao-mensal")}
            data-ia-ir-avaliacao
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
              estado?.avaliacao_aguardando
                ? "border-verde-2/60 bg-verde/20 text-verde-3"
                : "border-linha bg-superficie text-texto-2 hover:text-texto",
            )}
          >
            <ClipboardCheck className="h-3 w-3" aria-hidden />
            {estado?.avaliacao_aguardando ? "1 Avaliação pronta" : "Avaliação Mensal"}
          </button>
        </div>
      )}

      {/* Gate de plano (somente Treino + Alimentação R$ 35) */}
      {!elegivelPlano ? (
        <Cartao className="mt-2 flex flex-col gap-3 p-5" data-ia-bloqueio-plano>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-violeta/20 text-violeta-3">
              <Lock className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <div className="text-[15px] font-bold text-texto">Disponível no plano Treino + Alimentação</div>
              <div className="text-[12px] text-texto-2">Incluso no plano de R$ 35/mês (20 msgs/dia + Avaliação Mensal)</div>
            </div>
          </div>
          <p className="text-[13px] leading-relaxed text-texto-2">
            A Physiq IA cruza sua dieta, seus treinos e suas noites de sono para sugerir trocas inteligentes e gerar sua Avaliação Mensal completa em PDF.
          </p>
          <Botao variante="w" className="w-full" onClick={() => navigate("/perfil/meu-plano")}>
            Ver planos do app
          </Botao>
        </Cartao>
      ) : !carregando && estado && !aceitouOptIn ? (
        /* Opt-in de privacidade antes do 1º uso */
        <Cartao className="mt-1 flex flex-col gap-3.5 p-5" data-ia-opt-in>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-verde/20 text-verde-3">
              <ShieldCheck className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <div className="text-[15px] font-bold text-texto">Privacidade antes de começar</div>
              <div className="text-[12px] text-texto-2">Seus dados pessoais ficam protegidos</div>
            </div>
          </div>
          <ul className="flex flex-col gap-2 text-[12.5px] leading-relaxed text-texto-2">
            <li>• Enviamos à IA <strong>apenas números anonimizados</strong> (calorias, macros, treinos, cargas e sono) — nunca seu nome, e-mail, telefone ou CPF.</li>
            <li>• As respostas são apoio educativo e não substituem médico ou nutricionista.</li>
            <li>• Seu plano inclui <strong>{limiteDiario} mensagens por dia</strong> e <strong>1 Avaliação Mensal completa</strong> a cada ciclo de 30 dias.</li>
          </ul>
          <Botao variante="w" className="w-full" disabled={aceitando} onClick={() => void darOptIn()} data-ia-aceitar-optin>
            <Sparkles className="h-4 w-4" aria-hidden />
            {aceitando ? "Ativando…" : "Concordo e quero usar a Physiq IA"}
          </Botao>
        </Cartao>
      ) : (
        <>
          {/* Área de mensagens */}
          <div className="flex flex-1 flex-col gap-3">
            {mensagens.length === 0 && (
              <Cartao className="flex flex-col gap-2.5 p-4" data-ia-boas-vindas>
                <div className="flex items-center gap-2 text-[13px] font-bold text-violeta-3">
                  <Sparkles className="h-4 w-4" aria-hidden />
                  {contextoInicialAvaliacao ? "Vamos aprofundar sua Avaliação Mensal" : "Pronta com seus dados reais"}
                </div>
                <p className="text-[13px] leading-relaxed text-texto-2">
                  Pergunte sobre sua ficha de treinos, substituições de exercícios, evolução de peso e medidas, dieta, rotinas ou sono — com base científica verificada.
                </p>
                <Botao
                  variante="w"
                  tamanho="sm"
                  className="mt-1 w-full"
                  disabled={enviando || !snapshot}
                  onClick={() => void enviar(PERGUNTA_PERSONAL)}
                  data-ia-feedback-personal
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                  Ver acertos e erros da minha semana
                </Botao>
              </Cartao>
            )}

            {mensagens.map((m) =>
              m.papel === "aluno" ? (
                <div key={m.id} className="flex justify-end" data-ia-msg="aluno">
                  <div className="max-w-[85%] rounded-[18px] rounded-tr-[6px] bg-violeta px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white">
                    {m.texto}
                  </div>
                </div>
              ) : (
                <Cartao key={m.id} className="flex flex-col gap-3 p-4" data-ia-msg="ia">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[13px] font-bold text-violeta-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violeta/20">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      <span>{m.titulo || "Análise Physiq IA"}</span>
                    </div>
                  </div>

                  <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-texto">{m.texto}</p>

                  {m.referencias && m.referencias.length > 0 && (
                    <div
                      className="flex flex-col gap-1.5 rounded-[14px] border border-linha/80 bg-superficie/60 px-3 py-2.5"
                      data-ia-referencias
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-texto-3">
                        <BookOpen className="h-3.5 w-3.5 text-violeta-3" aria-hidden />
                        <span>Referências científicas</span>
                      </div>
                      <ul className="flex flex-col gap-1">
                        {m.referencias.map((ref, idx) => (
                          <li key={`${ref.citacao}-${idx}`} className="flex items-start justify-between gap-2 text-[11.5px] leading-snug">
                            <span className="min-w-0 font-semibold text-texto">{ref.citacao}</span>
                            {ref.url && (
                              <a
                                href={ref.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex flex-none items-center gap-0.5 text-[11px] font-medium text-violeta-3 hover:underline"
                              >
                                <span>PubMed</span>
                                <ExternalLink className="h-3 w-3" aria-hidden />
                              </a>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {m.troca_sugerida && (
                    <div className="flex flex-col gap-2.5 rounded-[16px] border border-linha bg-superficie/75 p-3" data-ia-troca-card>
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="flex items-center gap-1.5 text-texto-2">
                          <span className="h-2 w-2 rounded-full bg-rosa-3" aria-hidden />
                          {m.troca_sugerida.antes}
                        </span>
                        <span className="flex-none font-bold text-rosa-3">{m.troca_sugerida.kcal_antes} kcal</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="flex items-center gap-1.5 text-texto">
                          <span className="h-2 w-2 rounded-full bg-verde-2" aria-hidden />
                          {m.troca_sugerida.depois}
                        </span>
                        <span className="flex-none font-bold text-verde-3">{m.troca_sugerida.kcal_depois} kcal</span>
                      </div>

                      {m.troca_sugerida.economia_kcal > 0 && (
                        <div className="flex items-center justify-between rounded-[11px] border border-verde-2/40 bg-verde/10 px-3 py-1.5 text-[12px]">
                          <span className="text-texto-2">
                            {m.troca_sugerida.dia_antes && m.troca_sugerida.dia_depois
                              ? `Dia: ${m.troca_sugerida.dia_antes} → ${m.troca_sugerida.dia_depois} kcal`
                              : "Economia estimada"}
                          </span>
                          <span className="font-bold text-verde-3">−{m.troca_sugerida.economia_kcal} kcal</span>
                        </div>
                      )}

                      {m.troca_sugerida.resumo_impacto && (
                        <p className="text-[12px] text-texto-2">{m.troca_sugerida.resumo_impacto}</p>
                      )}

                      <div className="flex gap-2 pt-0.5">
                        <Botao
                          variante="w"
                          tamanho="sm"
                          className="flex-1"
                          disabled={m.troca_aplicada}
                          onClick={() => setTrocaConfirmar({ msgId: m.id, troca: m.troca_sugerida! })}
                          data-ia-aplicar-troca
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden />
                          {m.troca_aplicada ? "Troca aplicada" : "Aplicar troca hoje"}
                        </Botao>
                        <Botao
                          variante="g"
                          tamanho="sm"
                          disabled={enviando}
                          onClick={() => void enviar("Me dê outra opção de troca diferente dessa, prática e econômica.")}
                        >
                          Outra opção
                        </Botao>
                      </div>
                    </div>
                  )}
                </Cartao>
              ),
            )}

            {enviando && (
              <Cartao className="flex items-center gap-2.5 p-3.5 text-[12.5px] text-texto-2" data-ia-pensando>
                <Sparkles className="h-4 w-4 animate-pulse text-violeta-3" aria-hidden />
                Analisando seus dados reais…
              </Cartao>
            )}

            {erroEnvio && (
              <div className="rounded-[14px] border border-rosa-3/40 bg-rosa-3/10 px-3.5 py-2.5 text-[12.5px] text-rosa-3" role="alert">
                {erroEnvio}
              </div>
            )}
            <div ref={fimRef} />
          </div>

          {/* Atalhos rápidos + barra de envio */}
          <div className="sticky bottom-[88px] z-20 flex flex-col gap-2 rounded-[20px] bg-fundo/95 pt-2 backdrop-blur">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[11px] font-medium text-texto-3">Sugestões rápidas</span>
              <span
                className="flex-none rounded-full border border-linha bg-superficie px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-texto-2"
                data-ia-cota
              >
                {usoHoje}/{limiteDiario} hoje
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ATALHOS.map((a) => (
                <button
                  key={a.rotulo}
                  type="button"
                  disabled={enviando}
                  onClick={() => void enviar(a.pergunta)}
                  data-ia-atalho={a.rotulo}
                  className="rounded-full border border-linha bg-superficie px-3 py-1.5 text-[11.5px] font-medium text-texto-2 transition-colors hover:border-violeta-2/50 hover:text-texto"
                >
                  {a.rotulo}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void enviar();
              }}
              className="flex items-center gap-2 rounded-[18px] border border-linha bg-cartao p-1.5 pl-3.5"
            >
              <input
                type="text"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Pergunte sobre seu treino, dieta ou sono…"
                maxLength={600}
                disabled={enviando}
                data-ia-input
                className="min-w-0 flex-1 bg-transparent text-[13.5px] text-texto placeholder:text-texto-3 focus:outline-none"
              />
              <button
                type="submit"
                disabled={enviando || texto.trim().length < 2}
                aria-label="Enviar pergunta"
                data-ia-enviar
                className="flex h-10 w-10 flex-none items-center justify-center rounded-[13px] bg-violeta text-white transition-opacity disabled:opacity-40"
              >
                <Send className="h-4 w-4" aria-hidden />
              </button>
            </form>
          </div>
        </>
      )}

      {/* Painel animado de confirmação antes de alterar a Dieta de hoje */}
      <PainelDeslizante
        aberto={Boolean(trocaConfirmar)}
        aoMudar={(v) => {
          if (!v) setTrocaConfirmar(null);
        }}
        titulo="Aplicar troca na dieta de hoje?"
        descricao="Você pode editar depois na aba Dieta quando quiser."
        rodape={
          <div className="flex gap-2">
            <Botao variante="g" onClick={() => setTrocaConfirmar(null)}>
              Cancelar
            </Botao>
            <Botao variante="w" className="flex-1" onClick={confirmarTroca} data-ia-confirmar-troca-ok>
              Sim, aplicar hoje
            </Botao>
          </div>
        }
      >
        {trocaConfirmar && (
          <p className="text-[13.5px] leading-relaxed text-texto-2" data-ia-confirmar-troca>
            Vamos substituir <strong className="text-texto">{trocaConfirmar.troca.antes}</strong> por{" "}
            <strong className="text-verde-3">{trocaConfirmar.troca.depois}</strong> no seu dia de hoje.
          </p>
        )}
      </PainelDeslizante>
    </div>
  );
}
