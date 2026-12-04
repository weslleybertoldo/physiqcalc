import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Dumbbell,
  FileText,
  Footprints,
  Lock,
  Scale,
  Sparkles,
  TrendingUp,
  Watch,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { CLASSE_PAGINA_APP } from "@/app-aluno/perfil/pecas/TopoItem";
import { gerarAvaliacaoMensalIa } from "@/ia/api";
import { baixarPdfAvaliacaoMensal } from "@/ia/pdfAvaliacao";
import { formatarMinutosSono, montarSnapshotAnonimizado } from "@/ia/regras";
import type { ResumoAvaliacaoMensal } from "@/ia/tipos";
import { atualizarCacheEstadoIa, usePhysiqIa } from "@/ia/usePhysiqIa";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";

/**
 * Avaliação Mensal IA (/perfil/avaliacao-mensal — Fase 4, fiel ao mockup 05-avaliacao-mensal-ia.png + todos os 5 extras):
 * - Trava dupla no servidor e na tela: 1 mês completo (>= 30 dias) E peso mensal atualizado
 * - Diagnóstico + 3 ajustes numerados + 5 extras (Acertos, Força/cargas, Mapa 30 dias, Comparativo/projeção, Passos/sono)
 * - Exportação real em PDF (jsPDF) + botão "Conversar com a IA"
 */
export default function AvaliacaoMensal() {
  const navigate = useNavigate();
  const { uid, elegivelPlano, estado, registrarPeso } = usePhysiqIa();

  const [gerando, setGerando] = useState(false);
  const [baixandoPdf, setBaixandoPdf] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pesoInput, setPesoInput] = useState("");
  const [salvandoPeso, setSalvandoPeso] = useState(false);
  const [ativaIdx, setAtivaIdx] = useState(0);
  const [avaliacaoRecente, setAvaliacaoRecente] = useState<ResumoAvaliacaoMensal | null>(null);

  const avaliacoes = useMemo(() => estado?.avaliacoes ?? [], [estado?.avaliacoes]);
  const avaliacaoExibida: ResumoAvaliacaoMensal | null =
    (ativaIdx === 0 && avaliacaoRecente) ? avaliacaoRecente : (avaliacoes[ativaIdx]?.resumo ?? null);
  const avaliacaoAnterior = avaliacoes[ativaIdx + 1] ?? null;

  const snapshotAtual = useMemo(
    () => (uid ? montarSnapshotAnonimizado(uid, estado?.ciclo ?? null, avaliacoes[0] ?? null) : null),
    [uid, estado?.ciclo, avaliacoes],
  );

  const salvarPesoRapido = async () => {
    const num = Number(pesoInput.replace(",", "."));
    if (!Number.isFinite(num) || num < 25 || num > 350) {
      setErro("Informe um peso válido entre 25 kg e 350 kg.");
      return;
    }
    setSalvandoPeso(true);
    setErro(null);
    try {
      await registrarPeso(num);
      toast.success("Peso atualizado! Sua Avaliação Mensal foi liberada.");
      setPesoInput("");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar peso.");
    } finally {
      setSalvandoPeso(false);
    }
  };

  const gerarAgora = async () => {
    if (!uid || !snapshotAtual || gerando) return;
    setGerando(true);
    setErro(null);
    try {
      const r = await gerarAvaliacaoMensalIa(snapshotAtual);
      if (r.avaliacao) setAvaliacaoRecente(r.avaliacao);
      if (r.estado) atualizarCacheEstadoIa(uid, r.estado);
      setAtivaIdx(0);
      toast.success("Avaliação Mensal gerada com sucesso!");
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar a avaliação agora.");
    } finally {
      setGerando(false);
    }
  };

  const exportarPdf = async () => {
    if (!avaliacaoExibida || baixandoPdf) return;
    setBaixandoPdf(true);
    try {
      await baixarPdfAvaliacaoMensal(avaliacaoExibida);
      toast.success("PDF da Avaliação Mensal baixado.");
    } catch {
      toast.error("Não foi possível gerar o PDF agora.");
    } finally {
      setBaixandoPdf(false);
    }
  };

  const s = avaliacaoExibida?.snapshot ?? null;
  const pesoDelta =
    s?.peso_atual_kg != null && s?.peso_anterior_kg != null
      ? Math.round((s.peso_atual_kg - s.peso_anterior_kg) * 10) / 10
      : null;

  return (
    <div className={cn(CLASSE_PAGINA_APP, "gap-3 pb-36")} data-pagina-avaliacao-mensal>
      {/* Cabeçalho */}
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
            <h1 className="truncate text-[18px] font-bold leading-tight text-texto">Avaliação Mensal</h1>
            <p className="truncate text-[11.5px] text-texto-2">
              {avaliacaoExibida
                ? `${new Date(avaliacaoExibida.gerado_em).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })} · Gerada pela Physiq IA`
                : "Fechamento completo de 30 dias pela Physiq IA"}
            </p>
          </div>
        </div>
        <Chip tom="c">MENSAL</Chip>
      </div>

      {!elegivelPlano ? (
        <Cartao className="flex flex-col gap-3 p-5">
          <div className="flex items-center gap-2 text-[15px] font-bold text-texto">
            <Lock className="h-4 w-4 text-violeta-3" aria-hidden />
            Inclusa no plano Treino + Alimentação
          </div>
          <p className="text-[13px] text-texto-2">
            A Avaliação Mensal com IA + relatório em PDF faz parte do plano Treino + Alimentação (R$ 35/mês).
          </p>
          <Botao variante="w" className="w-full" onClick={() => navigate("/perfil/meu-plano")}>
            Ver planos do app
          </Botao>
        </Cartao>
      ) : (
        <>
          {/* Bloco de elegibilidade / trava dupla */}
          {estado && (
            <Cartao className="flex flex-col gap-3 p-4" data-avaliacao-status-ciclo>
              {estado.avaliacao_aguardando ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[14px] font-bold text-texto">Sua Avaliação Mensal está liberada!</div>
                    <Chip tom="n">Pronta</Chip>
                  </div>
                  <p className="text-[12.5px] text-texto-2">
                    Ciclo de 30 dias concluído e peso atualizado ({estado.ciclo.ultimo_peso_kg} kg). Toque abaixo para a Physiq IA cruzar dieta, treinos, sono e peso do mês.
                  </p>
                  <Botao variante="w" className="w-full" disabled={gerando} onClick={() => void gerarAgora()} data-avaliacao-gerar>
                    <Sparkles className="h-4 w-4" aria-hidden />
                    {gerando ? "Gerando Avaliação Mensal…" : "Gerar Avaliação Mensal com IA"}
                  </Botao>
                </>
              ) : estado.precisa_peso_mensal ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[14px] font-bold text-texto">
                      <Scale className="h-4 w-4 text-violeta-3" aria-hidden />
                      Atualize seu peso para liberar
                    </div>
                    <Chip tom="a">Falta peso</Chip>
                  </div>
                  <p className="text-[12.5px] text-texto-2">
                    Seu mês fechou! Informe seu peso de hoje para destravar a Avaliação Mensal.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Peso atual (kg)"
                      value={pesoInput}
                      onChange={(e) => setPesoInput(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 6))}
                      data-avaliacao-peso-input
                      className="h-11 min-w-0 flex-1 rounded-[13px] border border-linha bg-superficie px-3 text-[15px] font-semibold text-texto focus:border-violeta-2 focus:outline-none"
                    />
                    <Botao variante="w" tamanho="sm" disabled={salvandoPeso} onClick={() => void salvarPesoRapido()} data-avaliacao-peso-salvar>
                      {salvandoPeso ? "Salvando…" : "Salvar"}
                    </Botao>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-bold text-texto">Próxima avaliação em {estado.ciclo.dias_restantes} dia(s)</div>
                    <div className="text-[12px] text-texto-2">
                      Ciclo atual: {estado.ciclo.dias_no_ciclo} de 30 dias · libera após 1 mês + atualização de peso.
                    </div>
                  </div>
                  <Chip tom="g">{estado.ciclo.dias_no_ciclo}/30d</Chip>
                </div>
              )}
              {erro && <p className="text-[12px] font-medium text-rosa-3">{erro}</p>}
            </Cartao>
          )}

          {/* Relatório da Avaliação Mensal */}
          {avaliacaoExibida && s && (
            <div className="flex flex-col gap-3" data-avaliacao-relatorio>
              {/* Seletor se tiver histórico de meses anteriores */}
              {avaliacoes.length > 1 && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {avaliacoes.map((a, idx) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAtivaIdx(idx)}
                      className={cn(
                        "flex-none rounded-full border px-3 py-1 text-[11.5px] font-semibold",
                        idx === ativaIdx
                          ? "border-violeta-2/70 bg-violeta/20 text-texto"
                          : "border-linha bg-superficie text-texto-2",
                      )}
                    >
                      {new Date(a.criado_em).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" })} · {Number(a.nota).toFixed(1)}
                    </button>
                  ))}
                </div>
              )}

              {/* Card Principal — fiel ao mockup 05-avaliacao-mensal-ia.png */}
              <Cartao className="flex flex-col gap-3.5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-texto-2">Resultado do mês · {s.objetivo}</div>
                    <div className="mt-1 text-[14.5px] font-bold text-texto">
                      Peso:{" "}
                      {s.peso_anterior_kg != null && s.peso_atual_kg != null
                        ? `${s.peso_anterior_kg} → ${s.peso_atual_kg} kg`
                        : s.peso_atual_kg != null
                          ? `${s.peso_atual_kg} kg`
                          : "—"}
                      {pesoDelta !== null && (
                        <span className={cn("ml-1.5", pesoDelta <= 0 ? "text-verde-3" : "text-ambar-3")}>
                          ({pesoDelta > 0 ? `+${pesoDelta}` : pesoDelta} kg)
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col items-end">
                    <div className="text-[28px] font-extrabold leading-none text-ambar-3" data-avaliacao-nota>
                      {Number(avaliacaoExibida.nota).toFixed(1).replace(".", ",")}
                      <span className="text-[13px] font-semibold text-texto-3">/10</span>
                    </div>
                    <Chip
                      tom={avaliacaoExibida.nota >= 8 ? "n" : avaliacaoExibida.nota >= 6.5 ? "a" : "r"}
                      className="mt-1"
                    >
                      {avaliacaoExibida.status_ritmo}
                    </Chip>
                  </div>
                </div>

                {/* 3 mini-cards: Dieta, Treinos, Sono */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-[14px] border border-linha bg-superficie/70 p-2.5">
                    <div className="text-[11px] font-medium text-texto-3">Dieta</div>
                    <div className="mt-1 text-[14px] font-bold text-texto">
                      {s.media_kcal_14d && s.meta_kcal
                        ? `${s.media_kcal_14d - s.meta_kcal >= 0 ? "+" : ""}${s.media_kcal_14d - s.meta_kcal} kcal`
                        : "—"}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-texto-3">
                      {s.dias_verdes_dieta}/{Math.max(s.dias_registrados_dieta, 1)} verdes
                    </div>
                  </div>

                  <div className="rounded-[14px] border border-linha bg-superficie/70 p-2.5">
                    <div className="text-[11px] font-medium text-texto-3">Treinos</div>
                    <div className="mt-1 text-[14px] font-bold text-texto">
                      {s.treinos_feitos_mes} de {s.treinos_meta_mes}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-texto-3">
                      {Math.max(0, s.treinos_meta_mes - s.treinos_feitos_mes)} faltas
                    </div>
                  </div>

                  <div className="rounded-[14px] border border-linha bg-superficie/70 p-2.5">
                    <div className="text-[11px] font-medium text-texto-3">Sono</div>
                    <div className="mt-1 text-[14px] font-bold text-texto">{formatarMinutosSono(s.media_sono_min)}</div>
                    <div className="mt-0.5 text-[10.5px] text-texto-3">Meta: 7h+</div>
                  </div>
                </div>

                {/* Faixa Sono sincronizado / Passos (Extra 5) */}
                <div className="flex items-center justify-between gap-2 rounded-[13px] border border-linha bg-superficie/50 px-3 py-2 text-[12px]">
                  <span className="flex min-w-0 items-center gap-1.5 text-texto-2">
                    <Watch className="h-3.5 w-3.5 flex-none text-violeta-3" aria-hidden />
                    <span className="truncate">
                      Sono: <strong className="text-texto">{s.origem_sono || "Sem registros"}</strong>
                      {s.media_passos ? ` · ${s.media_passos.toLocaleString("pt-BR")} passos/dia` : ""}
                    </span>
                  </span>
                  <Chip tom={s.origem_sono && s.origem_sono !== "Manual" ? "n" : "g"}>
                    {s.origem_sono && s.origem_sono !== "Manual" ? "AUTO" : "MANUAL"}
                  </Chip>
                </div>
              </Cartao>

              {/* Diagnóstico */}
              <Cartao className="flex flex-col gap-2.5 p-4">
                <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-violeta-3">
                  <Sparkles className="h-4 w-4" aria-hidden />
                  {avaliacaoExibida.diagnostico_titulo}
                </div>
                <ul className="flex flex-col gap-2 text-[13px] leading-relaxed text-texto-2">
                  {avaliacaoExibida.pontos_diagnostico.map((p, i) => (
                    <li key={i}>
                      <strong className="text-texto">• {p.area}:</strong> {p.texto}
                    </li>
                  ))}
                </ul>
              </Cartao>

              {/* Extra 1: Acertos do mês */}
              {avaliacaoExibida.acertos_do_mes.length > 0 && (
                <Cartao className="flex flex-col gap-2 p-4" data-extra-acertos>
                  <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-verde-3">
                    <CheckCircle2 className="h-4 w-4" aria-hidden />
                    Acertos do mês
                  </div>
                  <ul className="flex flex-col gap-1.5 text-[12.5px] leading-relaxed text-texto-2">
                    {avaliacaoExibida.acertos_do_mes.map((a, i) => (
                      <li key={i}>✓ {a}</li>
                    ))}
                  </ul>
                </Cartao>
              )}

              {/* Plano de melhoria (3 ajustes numerados) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[14px] font-bold text-texto">Plano de melhoria</h2>
                  <span className="text-[12px] font-semibold text-verde-3">{avaliacaoExibida.plano_melhoria.length} ajustes</span>
                </div>
                {avaliacaoExibida.plano_melhoria.map((item, i) => (
                  <Cartao key={i} className="flex items-start gap-3 p-3.5">
                    <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-violeta/25 text-[12.5px] font-bold text-violeta-3">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-texto">{item.titulo}</div>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-texto-2">{item.detalhe}</p>
                    </div>
                  </Cartao>
                ))}
              </div>

              {/* Extra 3: Mapa visual dos 30 dias */}
              <Cartao className="flex flex-col gap-2.5 p-4" data-extra-mapa-30d>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-texto">
                    <Calendar className="h-4 w-4 text-violeta-3" aria-hidden />
                    Mapa visual dos 30 dias
                  </div>
                  <span className="text-[11px] text-texto-3">🟢 Na meta · 🟡 Atenção · 🔴 Fora · ⬜ Sem registro</span>
                </div>
                <div className="grid grid-cols-10 gap-1.5">
                  {(s.mapa_30_dias ?? []).slice(-30).map((d) => {
                    const cor =
                      d.dieta === "verde"
                        ? "bg-verde-2"
                        : d.dieta === "amarelo"
                          ? "bg-ambar-3"
                          : d.dieta === "vermelho"
                            ? "bg-rosa-3"
                            : "bg-superficie";
                    return (
                      <div
                        key={d.dia}
                        title={`${d.dia} · dieta: ${d.dieta}${d.sono_ok ? " · sono OK" : ""}`}
                        className={cn("h-6 rounded-[6px] border border-linha/50", cor)}
                      />
                    );
                  })}
                </div>
              </Cartao>

              {/* Extra 2 (Força/Cargas) + Extra 4 (Comparativo & Projeção) + Extra 5 (Passos/Rotinas) */}
              <div className="grid grid-cols-1 gap-3">
                <Cartao className="flex flex-col gap-2 p-4" data-extra-cargas>
                  <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-texto">
                    <Dumbbell className="h-4 w-4 text-violeta-3" aria-hidden />
                    Evolução de força e cargas
                  </div>
                  {s.evolucao_cargas.length > 0 ? (
                    <div className="flex flex-col gap-1.5 text-[12.5px]">
                      {s.evolucao_cargas.map((c, i) => (
                        <div key={i} className="flex items-center justify-between text-texto-2">
                          <span>{c.exercicio}</span>
                          <span className="font-semibold text-texto">
                            {c.carga_anterior_kg} → {c.carga_atual_kg} kg
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12.5px] text-texto-2">
                      Continue registrando suas cargas na aba Treino para acompanhar aqui cada exercício que evoluiu ou estagnou.
                    </p>
                  )}
                </Cartao>

                <Cartao className="flex flex-col gap-2 p-4" data-extra-projecao>
                  <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-texto">
                    <TrendingUp className="h-4 w-4 text-verde-3" aria-hidden />
                    Comparativo e projeção
                  </div>
                  {avaliacaoAnterior && (
                    <div className="text-[12px] text-texto-2">
                      Mês anterior: nota <strong className="text-texto">{Number(avaliacaoAnterior.nota).toFixed(1)}/10</strong> → agora{" "}
                      <strong className="text-texto">{Number(avaliacaoExibida.nota).toFixed(1)}/10</strong>.
                    </div>
                  )}
                  <p className="text-[12.5px] leading-relaxed text-texto-2">
                    {avaliacaoExibida.projecao_texto || "Seguindo os 3 ajustes acima, você acelera a consistência já na primeira semana."}
                  </p>
                  {s.media_passos && (
                    <div className="mt-1 flex items-center gap-1.5 text-[12px] text-texto-2">
                      <Footprints className="h-3.5 w-3.5 text-violeta-3" aria-hidden />
                      Média de atividade: <strong className="text-texto">{s.media_passos.toLocaleString("pt-BR")} passos/dia</strong>
                    </div>
                  )}
                </Cartao>
              </div>
            </div>
          )}
        </>
      )}

      {/* Rodapé fixo: PDF + Conversar com a IA (fiel ao mockup 05-avaliacao-mensal-ia.png) */}
      {avaliacaoExibida && (
        <div className="fixed inset-x-0 bottom-[84px] z-20 mx-auto flex max-w-3xl gap-2 bg-fundo/95 px-4 py-2.5 backdrop-blur">
          <Botao variante="g" disabled={baixandoPdf} onClick={() => void exportarPdf()} data-avaliacao-pdf>
            <FileText className="h-4 w-4" aria-hidden />
            {baixandoPdf ? "PDF…" : "PDF"}
          </Botao>
          <Botao
            variante="v"
            className="flex-1"
            onClick={() => navigate("/perfil/ia?avaliacao=1")}
            data-avaliacao-conversar-ia
          >
            <Sparkles className="h-4 w-4" aria-hidden />
            Conversar com a IA
          </Botao>
        </div>
      )}
    </div>
  );
}
