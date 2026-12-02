import { useNavigate } from "react-router-dom";
import { ChevronRight, Moon, RefreshCw, Watch } from "lucide-react";
import { cn } from "@/lib/utils";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import {
  classificarSono,
  formatarDuracaoSono,
  PRESETS_SONO_RAPIDO,
  rotuloOrigem,
  tomDoNivel,
} from "../regras";
import { useSono } from "../useSono";

/**
 * Card rápido de Sono para a aba Início:
 * - mostra a última noite (manual ou sincronizada do Google Health Connect)
 * - registro ou ajuste em 1 toque direto no card (6h · 7h · 7h30 · 8h)
 * - atalho limpo para /perfil/sono (detalhes, qualidade, histórico e conexão com relógio)
 */
export function CardSonoRapido() {
  const navigate = useNavigate();
  const { registroHoje, resumo14, salvando, sincronizandoHC, healthConnect, salvarRegistro } = useSono(14);

  const nivelHoje = registroHoje ? classificarSono(registroHoje.minutos_dormidos) : null;

  return (
    <Cartao className="flex flex-col gap-3 p-3.5" data-card-sono-hoje>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate("/perfil/sono")}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          data-sono-abrir-detalhes
        >
          <span
            className="flex h-9 w-9 flex-none items-center justify-center rounded-[13px] bg-superficie text-violeta-3"
            aria-hidden
          >
            <Moon className="h-[18px] w-[18px]" strokeWidth={1.85} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[13.5px] font-semibold leading-tight text-texto">Sono</span>
              {registroHoje && (
                <span className="truncate text-[11px] font-medium text-texto-3">
                  · {rotuloOrigem(registroHoje.origem, registroHoje.dispositivo)}
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate text-[12px] text-texto-2">
              {registroHoje ? (
                <>
                  Noite:{" "}
                  <strong className="font-semibold text-texto" data-sono-valor-hoje>
                    {formatarDuracaoSono(registroHoje.minutos_dormidos)}
                  </strong>
                  {resumo14.media_minutos && resumo14.noites >= 2 && (
                    <span className="text-texto-3"> · Média {formatarDuracaoSono(resumo14.media_minutos)}</span>
                  )}
                </>
              ) : (
                "Como você dormiu na última noite?"
              )}
            </div>
          </div>
        </button>

        <div className="flex flex-none items-center gap-1">
          {sincronizandoHC ? (
            <Chip tom="g">
              <RefreshCw className="mr-1 h-3 w-3 animate-spin" aria-hidden />
              Sync
            </Chip>
          ) : nivelHoje ? (
            <Chip tom={tomDoNivel(nivelHoje)} data-sono-semaforo={nivelHoje}>
              {nivelHoje === "otimo" ? "Ótimo" : nivelHoje === "atencao" ? "Regular" : "Curto"}
            </Chip>
          ) : healthConnect.conectado ? (
            <Chip tom="n">
              <Watch className="mr-1 h-3 w-3" aria-hidden />
              Relógio
            </Chip>
          ) : null}
          <button
            type="button"
            onClick={() => navigate("/perfil/sono")}
            aria-label="Abrir detalhes de sono e relógio"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-texto-3 transition-colors hover:bg-superficie hover:text-texto"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* Botões de 1 toque — alvo >= 40px para toque confortável no celular */}
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Registrar horas dormidas em 1 toque">
        {PRESETS_SONO_RAPIDO.map((p) => {
          const ativo = registroHoje?.minutos_dormidos === p.minutos;
          return (
            <button
              key={p.minutos}
              type="button"
              disabled={salvando}
              onClick={() => void salvarRegistro({ minutos_dormidos: p.minutos })}
              data-sono-preset={p.minutos}
              aria-pressed={ativo}
              className={cn(
                "flex min-h-[40px] items-center justify-center rounded-[12px] border text-[13px] font-semibold transition-all active:scale-[0.97]",
                ativo
                  ? "border-violeta-2/70 bg-violeta/20 text-texto"
                  : "border-linha bg-superficie/70 text-texto-2 hover:border-linha-2 hover:text-texto",
              )}
            >
              {p.rotulo}
            </button>
          );
        })}
      </div>
    </Cartao>
  );
}
