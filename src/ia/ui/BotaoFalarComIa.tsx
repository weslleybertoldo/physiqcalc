import { useNavigate } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePhysiqIa } from "../usePhysiqIa";

interface Props {
  origem?: "inicio" | "dieta" | "treino";
  className?: string;
}

/**
 * Botão compacto "IA" no topo de Início, Dieta e Treino (decisão P3 do Weslley — mantém as 5 abas limpas).
 * Mostra um ponto verde discreto quando há 1 Avaliação Mensal aguardando.
 */
export function BotaoFalarComIa({ origem = "inicio", className }: Props) {
  const navigate = useNavigate();
  const { estado } = usePhysiqIa();
  const aguardando = Boolean(estado?.avaliacao_aguardando);

  return (
    <button
      type="button"
      onClick={() => navigate(`/perfil/ia?origem=${origem}`)}
      aria-label={aguardando ? "Falar com Physiq IA — 1 avaliação mensal aguardando" : "Falar com Physiq IA"}
      data-botao-ia={origem}
      className={cn(
        "relative inline-flex h-[38px] flex-none items-center gap-1.5 rounded-[13px] border border-violeta-2/45 bg-violeta/15 px-3 text-[12.5px] font-semibold text-texto transition-all hover:bg-violeta/25 active:scale-95",
        className,
      )}
    >
      <Sparkles className="h-3.5 w-3.5 text-violeta-3" aria-hidden />
      <span>IA</span>
      {aguardando && (
        <span
          className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-fundo bg-verde-2"
          aria-hidden
          data-ia-badge-avaliacao
        />
      )}
    </button>
  );
}
