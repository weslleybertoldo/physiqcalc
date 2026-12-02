import { useNavigate } from "react-router-dom";
import { ChevronRight, Sparkles } from "lucide-react";
import { usePhysiqIa } from "@/ia/usePhysiqIa";

/**
 * Faixa do topo (AvisosDoTopo — Fase 4):
 * Aparece automaticamente quando fechou 1 mês E o aluno já atualizou o peso mensal,
 * avisando que há 1 Avaliação Mensal aguardando ele.
 */
export default function FaixaAvaliacaoMensal() {
  const navigate = useNavigate();
  const { elegivelPlano, estado } = usePhysiqIa();

  if (!elegivelPlano || !estado?.avaliacao_aguardando) return null;

  return (
    <button
      type="button"
      onClick={() => navigate("/perfil/avaliacao-mensal")}
      data-faixa-avaliacao-mensal
      className="flex w-full items-center gap-3 rounded-[20px] border border-violeta-2/45 bg-violeta/15 px-3.5 py-3 text-left transition-all hover:bg-violeta/20 active:scale-[0.99]"
    >
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-[12px] bg-violeta/25 text-violeta-3">
        <Sparkles className="h-[18px] w-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block text-[13px] font-bold leading-snug text-texto">
          Você tem 1 Avaliação Mensal aguardando
        </strong>
        <span className="block text-[11.5px] text-texto-2">
          Peso atualizado! Toque para gerar seu relatório completo com a Physiq IA.
        </span>
      </span>
      <ChevronRight className="h-4 w-4 flex-none text-violeta-3" aria-hidden />
    </button>
  );
}
