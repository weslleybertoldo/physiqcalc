// Physiq — Fase 1: Passo 2 — 3 modelos prontos ajustados à meta do objetivo (Simples, Normal, Completa) + "Montar do zero".
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarClock, CheckCircle2, PencilLine, Sparkles } from "lucide-react";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import { calcularProjecaoPeso, rotuloObjetivoNutri } from "../metaCientifica";
import { criarRefeicoesVazias, gerarModelosParaObjetivo } from "../modelosProntos";
import type { MetaCientifica, ModeloProntoResumo, NivelModelo, PerfilNutri, RefeicaoInterativa } from "../tipos";

export function EscolherModelo({
  perfil,
  meta,
  modeloAtual,
  aoVoltar,
  aoEscolher,
  textoVoltar = "Ajustar dados",
  textoConfirmar,
  salvando = false,
}: {
  perfil: PerfilNutri;
  meta: MetaCientifica;
  modeloAtual: NivelModelo | null;
  aoVoltar: () => void;
  aoEscolher: (nivel: NivelModelo, refeicoes: RefeicaoInterativa[]) => void;
  textoVoltar?: string;
  textoConfirmar?: (selecionado: NivelModelo, tituloModelo: string | null) => string;
  salvando?: boolean;
}) {
  const modelos = useMemo(() => gerarModelosParaObjetivo(perfil.objetivo, meta), [perfil.objetivo, meta]);
  const projecao = useMemo(() => calcularProjecaoPeso(perfil, meta), [perfil, meta]);
  const [selecionado, setSelecionado] = useState<NivelModelo>(modeloAtual ?? "normal");

  const modeloAtivo: ModeloProntoResumo | null =
    selecionado === "personalizado" ? null : modelos.find((m) => m.nivel === selecionado) ?? modelos[1] ?? modelos[0];

  const confirmar = () => {
    if (selecionado === "personalizado" || !modeloAtivo) {
      aoEscolher("personalizado", criarRefeicoesVazias());
      return;
    }
    aoEscolher(modeloAtivo.nivel, modeloAtivo.refeicoes);
  };

  return (
    <div className="flex flex-col gap-3" data-dieta-escolher-modelo>
      <Cartao brilho className="flex flex-col gap-2 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <b className="text-[14.5px] font-bold text-texto">
            {rotuloObjetivoNutri(perfil.objetivo)}
            {perfil.peso_alvo_kg !== perfil.peso_atual_kg ? ` · ${perfil.peso_atual_kg} → ${perfil.peso_alvo_kg} kg` : ""}
          </b>
          <Chip tom="n">{meta.kcal_meta} kcal/dia</Chip>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-texto-2">
          <span>Proteína <b className="text-ciano-3">{meta.proteina_g} g</b></span>
          <span>Carbo <b className="text-verde-3">{meta.carboidrato_g} g</b></span>
          <span>Gordura <b className="text-ambar-3">{meta.gordura_g} g</b></span>
        </div>
        {projecao && (
          <p className="flex items-start gap-1.5 border-t border-linha pt-2 text-[11.5px] leading-relaxed text-forte" data-modelo-projecao>
            <CalendarClock aria-hidden className="mt-0.5 h-3.5 w-3.5 flex-none text-verde-3" />
            <span>{projecao.frase}</span>
          </p>
        )}
      </Cartao>

      <div className="flex items-center justify-between px-1">
        <span className="text-[12.5px] font-semibold text-texto-2">Escolha uma base pronta (100% editável)</span>
        <Chip tom="g">3 NÍVEIS</Chip>
      </div>

      <div className="flex flex-col gap-2.5">
        {modelos.map((m, idx) => {
          const ativo = selecionado === m.nivel;
          return (
            <button
              key={m.nivel}
              type="button"
              onClick={() => setSelecionado(m.nivel)}
              data-modelo-opcao={m.nivel}
              aria-pressed={ativo}
              className={`pq-cartao flex flex-col gap-2 px-3.5 py-3 text-left transition-colors ${
                ativo ? "border-verde/70 bg-verde/10" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 flex-1">
                  <b className="block text-[14.5px] font-bold text-texto">
                    {idx + 1}. {m.titulo}
                  </b>
                  <span className="block text-[11.5px] text-texto-2">{m.subtitulo}</span>
                </span>
                <Chip tom={ativo ? "n" : m.nivel === "completa" ? "c" : "g"} icone={ativo ? CheckCircle2 : Sparkles}>
                  {ativo ? "ESCOLHIDA" : m.destaque.toUpperCase()}
                </Chip>
              </div>
              <span className="block rounded-xl border border-linha bg-superficie px-3 py-2 text-[11.5px] leading-relaxed text-forte">
                {m.resumo_alimentos}
              </span>
              <div className="flex items-center justify-between text-[11px] text-texto-3">
                <span>{m.refeicoes.length} refeições · gramas já ajustadas</span>
                <b className="tabular-nums text-verde-3">
                  {m.totais.kcal} kcal · {Math.round(m.totais.proteina_g)}g P
                </b>
              </div>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setSelecionado("personalizado")}
          data-modelo-opcao="personalizado"
          aria-pressed={selecionado === "personalizado"}
          className={`flex items-center gap-3 rounded-[20px] border border-dashed px-3.5 py-3 text-left transition-colors ${
            selecionado === "personalizado"
              ? "border-violeta-2 bg-violeta/15"
              : "border-violeta/45 bg-violeta/5"
          }`}
        >
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-violeta/35 bg-violeta/20 text-violeta-3">
            <PencilLine aria-hidden className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[13.5px] font-bold text-violeta-3">Ou montar do zero (avulso)</b>
            <span className="block text-[11.5px] leading-snug text-texto-2">
              Você escolhe cada alimento e o semáforo + dicas aparecem enquanto preenche.
            </span>
          </span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Botao variante="g" icone={ArrowLeft} disabled={salvando} onClick={aoVoltar} data-modelo-voltar>
          {textoVoltar}
        </Botao>
        <Botao variante="w" icone={ArrowRight} className="flex-1" disabled={salvando} onClick={confirmar} data-modelo-confirmar>
          {salvando
            ? "Salvando…"
            : textoConfirmar
              ? textoConfirmar(selecionado, modeloAtivo?.titulo ?? null)
              : selecionado === "personalizado"
                ? "Começar do zero"
                : `Usar ${modeloAtivo?.titulo ?? "base"} e editar`}
        </Botao>
      </div>
      <p className="px-1 text-center text-[11px] text-texto-3">
        Você pode trocar, remover ou adicionar qualquer alimento depois.
      </p>
    </div>
  );
}
