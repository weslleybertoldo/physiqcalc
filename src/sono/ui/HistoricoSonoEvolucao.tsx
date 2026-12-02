import { useNavigate } from "react-router-dom";
import { ChevronRight, Footprints, Moon, Watch } from "lucide-react";
import { cn } from "@/lib/utils";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import {
  classificarSono,
  diaDaSemanaCurto,
  formatarDuracaoSono,
  LIMITE_SONO_OTIMO_MIN,
  rotuloRecuperacao,
  tomDoNivel,
} from "../regras";
import { useSono } from "../useSono";

const TETO_GRAFICO_MIN = 600; // 10h = 100% da barra

/**
 * Card de Histórico de Sono (14 dias) para a aba Evolução:
 * - mostra média de sono, noites na meta (>= 7h), gráfico de barras dos últimos 14 dias com linha da meta
 * - mostra média de passos se vier do Google Health Connect
 * - atalho para /perfil/sono (registrar ou conectar relógio)
 */
export function HistoricoSonoEvolucao() {
  const navigate = useNavigate();
  const { ultimos14, resumo14, healthConnect } = useSono(30);

  const linhaMetaPct = Math.round((LIMITE_SONO_OTIMO_MIN / TETO_GRAFICO_MIN) * 100);

  return (
    <Cartao className="flex flex-col gap-3 p-3.5" data-evolucao-sono>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-9 w-9 flex-none items-center justify-center rounded-[13px] bg-superficie text-violeta-3"
            aria-hidden
          >
            <Moon className="h-[18px] w-[18px]" strokeWidth={1.85} />
          </span>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold leading-tight text-texto">Sono e recuperação</div>
            <div className="mt-0.5 text-[12px] text-texto-2">
              {resumo14.noites > 0 && resumo14.media_minutos
                ? `Média de ${formatarDuracaoSono(resumo14.media_minutos)} · ${resumo14.noites_na_meta}/${resumo14.noites} noites ≥ 7h`
                : "Últimos 14 dias · Meta recomendada: 7h a 9h"}
            </div>
          </div>
        </div>

        {resumo14.nivel ? (
          <Chip tom={tomDoNivel(resumo14.nivel)}>{rotuloRecuperacao(resumo14.nivel)}</Chip>
        ) : (
          <Chip tom="g">Sem registros</Chip>
        )}
      </div>

      {resumo14.noites > 0 ? (
        <>
          {/* Gráfico de barras dos últimos 14 dias com linha da meta (7h) */}
          <div className="relative pt-2">
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-verde-2/50"
              style={{ bottom: `${20 + Math.round((linhaMetaPct / 100) * 76)}px` }}
              aria-hidden
            >
              <span className="absolute -top-3.5 right-0 text-[10px] font-medium text-verde-3">7h</span>
            </div>

            <div className="grid grid-cols-14 items-end gap-1" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
              {ultimos14.map(({ data, registro }) => {
                const pct = registro ? Math.min(100, Math.max(14, Math.round((registro.minutos_dormidos / TETO_GRAFICO_MIN) * 100))) : 0;
                const nivel = registro ? classificarSono(registro.minutos_dormidos) : null;
                const corBarra =
                  nivel === "otimo"
                    ? "bg-verde-2"
                    : nivel === "atencao"
                      ? "bg-ambar-3"
                      : nivel === "baixo"
                        ? "bg-rosa-3"
                        : "bg-superficie";
                return (
                  <div key={data} className="flex flex-col items-center gap-1" title={registro ? `${data}: ${formatarDuracaoSono(registro.minutos_dormidos)}` : `${data}: sem registro`}>
                    <div className="flex h-[76px] w-full items-end justify-center">
                      <div
                        className={cn("w-full max-w-[14px] rounded-t-[5px] transition-all", corBarra)}
                        style={{ height: registro ? `${pct}%` : "6px", opacity: registro ? 1 : 0.35 }}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-texto-3">{diaDaSemanaCurto(data)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rodapé: média de passos (se disponível) + botão de detalhes/relógio */}
          <div className="flex items-center justify-between gap-2 border-t border-linha pt-2.5">
            <div className="flex min-w-0 items-center gap-2 text-[12px] text-texto-2">
              {resumo14.media_passos ? (
                <span className="inline-flex items-center gap-1 font-medium text-texto">
                  <Footprints className="h-3.5 w-3.5 text-violeta-3" aria-hidden />
                  {resumo14.media_passos.toLocaleString("pt-BR")} passos/dia
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Watch className="h-3.5 w-3.5 text-texto-3" aria-hidden />
                  {healthConnect.conectado ? "Health Connect ativo" : "Conectar relógio ou editar"}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate("/perfil/sono")}
              className="inline-flex flex-none items-center gap-0.5 text-[12.5px] font-semibold text-violeta-3"
              data-evolucao-sono-abrir
            >
              Ver detalhes
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-2.5 rounded-[16px] bg-superficie/70 p-3">
          <p className="text-[12.5px] leading-relaxed text-texto-2">
            Registre suas horas de sono em 1 toque ou conecte seu relógio pelo Google Health Connect para acompanhar sua recuperação e usar nos relatórios mensais.
          </p>
          <Botao
            variante="g"
            tamanho="sm"
            onClick={() => navigate("/perfil/sono")}
            data-evolucao-sono-registrar
          >
            Registrar sono ou conectar relógio
          </Botao>
        </div>
      )}
    </Cartao>
  );
}
