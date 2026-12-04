import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  Repeat,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AVISO_SEM_REEMBOLSO,
  MAX_CREDITOS_POR_COMPRA,
  agendarConsultoria,
  cancelarConsultoria,
  comprarConsultoria,
  conferirCompraConsultoria,
  formatarDataHoraSP,
  horariosConsultoria,
  mensagemErroConsultoria,
  reagendarConsultoria,
  statusConsultoria,
  type CompraConsultoriaPendente,
  type ConsultoriaAgendada,
  type SlotConsultoria,
} from "@/consultoria/api";
import { cn } from "@/lib/utils";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import { EstadoCarregando } from "@/ui/premium/Estados";
import { PainelDeslizante } from "@/ui/premium/Sheet";

function formatarDiaGrupo(iso: string): { chave: string; rotulo: string } {
  const d = new Date(iso);
  const chave = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
  const rotulo = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
  }).format(d);
  return { chave, rotulo: rotulo.charAt(0).toUpperCase() + rotulo.slice(1) };
}

function formatarHoraSP(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatarMoeda(reais: number): string {
  return reais.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function SheetEscolherHorario({
  aberto,
  aoMudar,
  modo,
  consultoriaReagendar,
  aoConcluir,
}: {
  aberto: boolean;
  aoMudar: (v: boolean) => void;
  modo: "agendar" | "reagendar";
  consultoriaReagendar: ConsultoriaAgendada | null;
  aoConcluir: () => void;
}) {
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [aceitou, setAceitou] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const q = useQuery({
    queryKey: ["consultoria-horarios", modo, consultoriaReagendar?.agendamento_id ?? "novo"],
    queryFn: () => horariosConsultoria(modo === "reagendar" ? consultoriaReagendar?.agendamento_id : null),
    enabled: aberto,
    staleTime: 30_000,
    retry: 1,
  });

  useEffect(() => {
    if (!aberto) return;
    setSelecionado(null);
    setAceitou(modo === "reagendar");
    setSalvando(false);
  }, [aberto, modo]);

  const grupos = useMemo(() => {
    const mapa = new Map<string, { chave: string; rotulo: string; slots: SlotConsultoria[] }>();
    for (const s of q.data?.horarios ?? []) {
      const { chave, rotulo } = formatarDiaGrupo(s.inicio);
      const g = mapa.get(chave) ?? { chave, rotulo, slots: [] };
      g.slots.push(s);
      mapa.set(chave, g);
    }
    return [...mapa.values()];
  }, [q.data]);

  const confirmar = async () => {
    if (!selecionado) return;
    if (modo === "agendar" && !aceitou) {
      toast.error("Confirme ciência da política de não reembolso antes de agendar.");
      return;
    }
    setSalvando(true);
    try {
      if (modo === "agendar") {
        const res = await agendarConsultoria(selecionado);
        toast.success(
          res.consultoria.meet_link
            ? "Consultoria agendada! O link do Google Meet foi enviado para o seu e-mail."
            : "Consultoria agendada! Você receberá o link da consulta por e-mail.",
        );
      } else if (consultoriaReagendar) {
        await reagendarConsultoria(consultoriaReagendar.id, selecionado);
        toast.success("Consultoria reagendada e atualizada no Google Agenda!");
      }
      aoConcluir();
      aoMudar(false);
    } catch (e) {
      toast.error(mensagemErroConsultoria(e));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <PainelDeslizante
      aberto={aberto}
      aoMudar={aoMudar}
      titulo={modo === "agendar" ? "Agendar consultoria (30 min)" : "Reagendar consultoria"}
      descricao="Horários livres do personal a partir do próximo dia útil (Horário de Brasília)"
      lado="baixo"
    >
      <div className="flex flex-col gap-3.5 pt-1" data-sheet-consultoria-horarios>
        {q.isLoading ? (
          <EstadoCarregando linhas={4} rotulo="Buscando horários livres do personal" />
        ) : q.isError ? (
          <div className="rounded-[12px] border border-rosa/30 bg-rosa/10 p-3 text-[12.5px] text-rosa-3">
            {mensagemErroConsultoria(q.error)}
          </div>
        ) : grupos.length === 0 ? (
          <p className="py-4 text-[13px] text-texto-2">
            Nenhum horário livre nos próximos 30 dias. Tente novamente mais tarde.
          </p>
        ) : (
          <div className="flex max-h-[300px] flex-col gap-3 overflow-y-auto pr-1">
            {grupos.map((g) => (
              <div key={g.chave}>
                <p className="mb-1.5 text-[12px] font-semibold text-texto-2">{g.rotulo}</p>
                <div className="flex flex-wrap gap-1.5">
                  {g.slots.map((s) => {
                    const ativo = selecionado === s.inicio;
                    return (
                      <button
                        key={s.inicio}
                        type="button"
                        onClick={() => setSelecionado(s.inicio)}
                        data-slot-consultoria={s.inicio}
                        className={cn(
                          "rounded-[10px] border px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
                          ativo
                            ? "border-violeta-2 bg-violeta/20 text-texto"
                            : "border-linha bg-superficie text-texto-2 hover:border-linha-2 hover:text-texto",
                        )}
                      >
                        {formatarHoraSP(s.inicio)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-start gap-2 rounded-[12px] border border-ambar/30 bg-ambar/10 p-2.5 text-[12px] leading-relaxed text-ambar-3">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
          <span>{AVISO_SEM_REEMBOLSO}</span>
        </div>

        {modo === "agendar" && (
          <label className="flex cursor-pointer items-start gap-2 text-[12.5px] text-texto-2">
            <input
              type="checkbox"
              checked={aceitou}
              onChange={(e) => setAceitou(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-violeta"
              data-aceite-sem-reembolso
            />
            <span>Entendi que em caso de falta ou cancelamento não há reembolso.</span>
          </label>
        )}

        <Botao
          variante="w"
          icone={Check}
          disabled={!selecionado || (modo === "agendar" && !aceitou) || salvando}
          onClick={() => void confirmar()}
          data-confirmar-consultoria
        >
          {salvando
            ? "Confirmando…"
            : modo === "agendar"
              ? "Confirmar agendamento"
              : "Confirmar novo horário"}
        </Botao>
      </div>
    </PainelDeslizante>
  );
}

function SheetPixCompra({
  compra,
  aberto,
  aoMudar,
  aoConfirmarPago,
}: {
  compra: CompraConsultoriaPendente | null;
  aberto: boolean;
  aoMudar: (v: boolean) => void;
  aoConfirmarPago: () => void;
}) {
  const [conferindo, setConferindo] = useState(false);

  const conferir = async (silencioso = false) => {
    if (!compra) return;
    if (!silencioso) setConferindo(true);
    try {
      const r = await conferirCompraConsultoria(compra.id);
      if (r.pago) {
        toast.success("Pagamento confirmado! Seus créditos de consultoria já estão liberados.");
        aoConfirmarPago();
        aoMudar(false);
      } else if (!silencioso) {
        toast.info("Pagamento ainda não compensado. Assim que pagar o Pix, toque aqui novamente.");
      }
    } catch (e) {
      if (!silencioso) toast.error(mensagemErroConsultoria(e));
    } finally {
      if (!silencioso) setConferindo(false);
    }
  };

  useEffect(() => {
    if (!aberto || !compra) return;
    const id = window.setInterval(() => void conferir(true), 5000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- polling enquanto o QR está aberto
  }, [aberto, compra?.id]);

  const copiar = async () => {
    if (!compra?.pix_copia_cola) return;
    try {
      await navigator.clipboard.writeText(compra.pix_copia_cola);
      toast.success("Código Pix copiado!");
    } catch {
      toast.error("Não deu para copiar automaticamente. Selecione o código abaixo.");
    }
  };

  if (!compra) return null;

  return (
    <PainelDeslizante
      aberto={aberto}
      aoMudar={aoMudar}
      titulo={`Pagar Pix · ${formatarMoeda(compra.valor_total_centavos / 100)}`}
      descricao={`${compra.quantidade_total} ${compra.quantidade_total === 1 ? "consultoria ao vivo" : "consultorias ao vivo"} · Pagamento direto ao personal (Mercado Pago)`}
    >
      <div className="flex flex-col items-center gap-3.5 pt-1" data-sheet-consultoria-pix>
        {compra.pix_qr_base64 && (
          <div className="rounded-[16px] border border-linha bg-white p-3">
            <img
              src={`data:image/png;base64,${compra.pix_qr_base64}`}
              alt="QR Code Pix Mercado Pago"
              className="h-44 w-44 object-contain"
            />
          </div>
        )}
        {compra.pix_copia_cola && (
          <div className="w-full">
            <p className="mb-1 text-[11.5px] font-medium text-texto-2">Pix Copia e Cola</p>
            <div className="max-h-20 overflow-y-auto break-all rounded-[10px] border border-linha bg-superficie p-2 font-mono text-[11px] text-texto-2">
              {compra.pix_copia_cola}
            </div>
            <Botao variante="g" tamanho="sm" icone={Copy} className="mt-2 w-full" onClick={() => void copiar()}>
              Copiar código Pix
            </Botao>
          </div>
        )}
        <p className="text-center text-[12px] text-texto-3">
          A confirmação é automática assim que o Pix cair. Você também pode conferir manualmente abaixo.
        </p>
        <Botao variante="w" icone={RefreshCw} className="w-full" disabled={conferindo} onClick={() => void conferir(false)}>
          {conferindo ? "Verificando pagamento…" : "Já paguei · verificar agora"}
        </Botao>
      </div>
    </PainelDeslizante>
  );
}

/**
 * Bloco de Consultoria Online ao vivo (30 min · R$ 50 · Google Meet) na tela Perfil › Agenda.
 * Aparece quando o aluno não tem personal nem nutricionista, ou quando já possui créditos/consultorias compradas.
 */
export function ConsultoriaOnline({ visivel }: { visivel: boolean }) {
  const qc = useQueryClient();
  const [qtd, setQtd] = useState(1);
  const [gerandoPix, setGerandoPix] = useState(false);
  const [pixAberto, setPixAberto] = useState<CompraConsultoriaPendente | null>(null);
  const [folhaHorario, setFolhaHorario] = useState<{ modo: "agendar" | "reagendar"; item: ConsultoriaAgendada | null } | null>(null);
  const [confirmarCancelar, setConfirmarCancelar] = useState<ConsultoriaAgendada | null>(null);
  const [cancelandoId, setCancelandoId] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["consultoria-online-status"],
    queryFn: statusConsultoria,
    enabled: visivel,
    staleTime: 30_000,
    retry: 1,
    networkMode: "online",
  });

  if (!visivel) return null;
  if (q.isLoading) return <EstadoCarregando linhas={3} rotulo="Carregando consultoria ao vivo" />;
  if (q.isError || !q.data) return null;

  const d = q.data;
  // Se o aluno tem profissional e nunca comprou/agendou consultoria avulsa, não polui a tela
  if (d.tem_profissional && d.creditos_disponiveis === 0 && d.agendamentos.length === 0 && d.compras_pendentes.length === 0) {
    return null;
  }

  const atualizar = () => {
    void qc.invalidateQueries({ queryKey: ["consultoria-online-status"] });
    void qc.invalidateQueries({ queryKey: ["consultoria-horarios"] });
  };

  const iniciarCompra = async () => {
    setGerandoPix(true);
    try {
      const res = await comprarConsultoria(qtd);
      setPixAberto(res.compra);
      atualizar();
    } catch (e) {
      toast.error(mensagemErroConsultoria(e));
    } finally {
      setGerandoPix(false);
    }
  };

  const cancelar = async (c: ConsultoriaAgendada) => {
    setCancelandoId(c.id);
    try {
      await cancelarConsultoria(c.id);
      toast.success("Consultoria cancelada (sem reembolso conforme política).");
      setConfirmarCancelar(null);
      atualizar();
    } catch (e) {
      toast.error(mensagemErroConsultoria(e));
    } finally {
      setCancelandoId(null);
    }
  };

  const ativas = d.agendamentos.filter((a) => a.status !== "desmarcado" && a.status !== "paciente_desmarcou");

  return (
    <div className="flex flex-col gap-3" data-consultoria-online>
      <Cartao brilho className="flex flex-col gap-3.5 px-4 py-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[14px] border border-linha bg-superficie text-violeta-3">
            <Video aria-hidden className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div className="min-w-0 flex-1">
            <span className="pq-eyebrow">Avaliação ao vivo · Google Meet</span>
            <b className="mt-0.5 block text-[16px] font-semibold tracking-[-0.01em] text-texto">
              Consultoria com Personal de verdade
            </b>
            <p className="mt-1 text-[12.5px] leading-relaxed text-texto-2">
              Avalie seus treinos, medidas e evolução ao vivo em chamada de {d.duracao_minutos} min via Google Meet.
              Pagamento direto ao personal ({formatarMoeda(d.valor_reais)} por sessão, via Pix Mercado Pago).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-linha bg-superficie/70 px-3 py-2.5">
          <div>
            <span className="block text-[11.5px] text-texto-3">Seus créditos de consultoria</span>
            <b className="text-[15px] font-semibold text-texto" data-consultoria-creditos={d.creditos_disponiveis}>
              {d.creditos_disponiveis === 0
                ? "Nenhum crédito disponível"
                : d.creditos_disponiveis === 1
                  ? "1 consultoria disponível"
                  : `${d.creditos_disponiveis} consultorias disponíveis`}
            </b>
          </div>
          {d.creditos_disponiveis > 0 && (
            <Botao
              variante="w"
              tamanho="sm"
              icone={CalendarPlus}
              onClick={() => setFolhaHorario({ modo: "agendar", item: null })}
              data-btn-agendar-consultoria
            >
              Agendar agora
            </Botao>
          )}
        </div>

        <div className="flex flex-col gap-2.5 rounded-[12px] border border-linha bg-superficie/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-texto">Comprar créditos de consultoria</span>
            <Chip tom="c">{formatarMoeda(d.valor_reais)} cada</Chip>
          </div>
          <p className="text-[12px] text-texto-2">
            Compre quantas quiser e agende todas de uma vez ou uma por vez.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {[1, 2, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setQtd(n)}
                  className={cn(
                    "rounded-[9px] border px-2.5 py-1 text-[12px] font-semibold",
                    qtd === n
                      ? "border-violeta-2 bg-violeta/20 text-texto"
                      : "border-linha bg-superficie text-texto-2",
                  )}
                >
                  {n}x
                </button>
              ))}
              <div className="ml-1 flex items-center rounded-[9px] border border-linha bg-superficie">
                <button
                  type="button"
                  aria-label="Diminuir quantidade"
                  onClick={() => setQtd((v) => Math.max(1, v - 1))}
                  className="px-2 py-1 text-texto-2 hover:text-texto"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[24px] text-center text-[12.5px] font-semibold text-texto" data-consultoria-qtd>
                  {qtd}
                </span>
                <button
                  type="button"
                  aria-label="Aumentar quantidade"
                  onClick={() => setQtd((v) => Math.min(MAX_CREDITOS_POR_COMPRA, v + 1))}
                  className="px-2 py-1 text-texto-2 hover:text-texto"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <Botao
              variante="g"
              tamanho="sm"
              icone={QrCode}
              disabled={gerandoPix}
              onClick={() => void iniciarCompra()}
              data-btn-comprar-consultoria
            >
              {gerandoPix ? "Gerando Pix…" : `Pagar ${formatarMoeda(qtd * d.valor_reais)} no Pix`}
            </Botao>
          </div>
          <p className="text-[11px] leading-relaxed text-texto-3">
            Agendamentos sempre a partir do próximo dia útil (nunca no mesmo dia). {d.aviso_sem_reembolso}
          </p>
        </div>

        {d.compras_pendentes.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {d.compras_pendentes.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-[11px] border border-ambar/30 bg-ambar/10 px-3 py-2 text-[12px]"
              >
                <span className="text-ambar-3">
                  Pix pendente: {p.quantidade_total}x ({formatarMoeda(p.valor_total_centavos / 100)})
                </span>
                <button
                  type="button"
                  onClick={() => setPixAberto(p)}
                  className="font-semibold text-texto underline"
                >
                  Ver QR Code
                </button>
              </div>
            ))}
          </div>
        )}
      </Cartao>

      {ativas.length > 0 && (
        <Cartao className="flex flex-col gap-2 px-4 py-3.5" data-consultoria-agendadas>
          <span className="pq-eyebrow">Suas consultorias ao vivo</span>
          <ul className="divide-y divide-linha-3">
            {ativas.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 py-2.5" data-consultoria-item={c.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[13.5px] font-semibold text-texto">{formatarDataHoraSP(c.inicio)}</p>
                    <p className="text-[12px] text-texto-2">
                      Avaliação ao vivo · {d.duracao_minutos} min
                      {c.reagendamentos > 0 ? ` · reagendada ${c.reagendamentos}x` : ""}
                    </p>
                  </div>
                  <Chip tom="n">Confirmada</Chip>
                </div>

                {c.meet_link ? (
                  <a
                    href={c.meet_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-fit items-center gap-1.5 rounded-[10px] border border-violeta-2 bg-violeta/15 px-3 py-1.5 text-[12px] font-semibold text-violeta-3"
                    data-consultoria-meet-link
                  >
                    <Video aria-hidden className="h-3.5 w-3.5" />
                    Abrir Google Meet
                    <ExternalLink aria-hidden className="h-3 w-3" />
                  </a>
                ) : (
                  <p className="text-[11.5px] text-texto-3">
                    O link do Google Meet será enviado para o seu e-mail antes da consulta.
                  </p>
                )}

                {(c.pode_reagendar || c.pode_cancelar) && (
                  <div className="flex flex-wrap gap-1.5">
                    {c.pode_reagendar && (
                      <button
                        type="button"
                        onClick={() => setFolhaHorario({ modo: "reagendar", item: c })}
                        data-btn-reagendar-consultoria={c.id}
                        className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-linha-2 bg-superficie px-2.5 text-[11.5px] font-semibold text-texto"
                      >
                        <Repeat aria-hidden className="h-3.5 w-3.5" /> Reagendar
                      </button>
                    )}
                    {c.pode_cancelar && (
                      <button
                        type="button"
                        disabled={cancelandoId === c.id}
                        onClick={() => setConfirmarCancelar(c)}
                        data-btn-cancelar-consultoria={c.id}
                        className="inline-flex h-8 items-center gap-1 rounded-[10px] border border-[rgba(244,63,94,.3)] px-2.5 text-[11.5px] font-semibold text-rosa-3 disabled:opacity-50"
                      >
                        <X aria-hidden className="h-3.5 w-3.5" />
                        {cancelandoId === c.id ? "Cancelando…" : "Cancelar (sem reembolso)"}
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <SheetEscolherHorario
        aberto={Boolean(folhaHorario)}
        aoMudar={(v) => !v && setFolhaHorario(null)}
        modo={folhaHorario?.modo ?? "agendar"}
        consultoriaReagendar={folhaHorario?.item ?? null}
        aoConcluir={atualizar}
      />
      <SheetPixCompra
        compra={pixAberto}
        aberto={Boolean(pixAberto)}
        aoMudar={(v) => !v && setPixAberto(null)}
        aoConfirmarPago={atualizar}
      />
      <PainelDeslizante
        aberto={Boolean(confirmarCancelar)}
        aoMudar={(v) => !v && setConfirmarCancelar(null)}
        titulo="Cancelar consultoria?"
      >
        {confirmarCancelar && (
          <div className="flex flex-col gap-3.5 pt-1" data-sheet-consultoria-cancelar>
            <p className="text-[13px] leading-relaxed text-texto-2">
              Você está prestes a cancelar a consultoria marcada para{" "}
              <b className="text-texto">{formatarDataHoraSP(confirmarCancelar.inicio)}</b>.
            </p>
            <div className="flex items-start gap-2 rounded-[12px] border border-rosa/30 bg-rosa/10 p-3 text-[12.5px] leading-relaxed text-rosa-3">
              <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
              <span>{AVISO_SEM_REEMBOLSO}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Botao variante="g" onClick={() => setConfirmarCancelar(null)} disabled={cancelandoId !== null}>
                Manter
              </Botao>
              <Botao
                variante="w"
                icone={X}
                disabled={cancelandoId !== null}
                onClick={() => void cancelar(confirmarCancelar)}
                data-confirmar-cancelar-consultoria
              >
                {cancelandoId ? "Cancelando…" : "Sim, cancelar"}
              </Botao>
            </div>
          </div>
        )}
      </PainelDeslizante>
    </div>
  );
}
