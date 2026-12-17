import { BarChart3, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import { PainelDeslizante } from "@/ui/premium/Sheet";
import type { ResumoVolumeSemanaAtiva, SeloVolumeSemana } from "../volumeSemanaAtiva";

function tomDoSelo(selo: SeloVolumeSemana): "n" | "a" | "g" {
  if (selo === "EQUILIBRADO") return "n";
  if (selo === "VOLUME ALTO") return "a";
  return "g";
}

/**
 * Folha "Volume semanal científico" aberta pelo botão ao lado da IA no topo da aba Treino.
 * Mostra o volume real de séries por grupo muscular programado na semana exibida.
 */
export function SheetVolumeSemanal({
  aberto,
  aoMudar,
  volume,
  aoPersonalizar,
}: {
  aberto: boolean;
  aoMudar: (v: boolean) => void;
  volume: ResumoVolumeSemanaAtiva;
  aoPersonalizar?: () => void;
}) {
  const temDados = volume.regioes.length > 0 || volume.alongamentoExercicios > 0;

  return (
    <PainelDeslizante
      aberto={aberto}
      aoMudar={aoMudar}
      titulo="Volume semanal científico"
      descricao="Séries programadas por grupo muscular nos treinos desta semana."
    >
      <div className="flex flex-col gap-3 pt-1" data-sheet-volume-semanal>
        {!temDados ? (
          <Cartao className="flex flex-col items-center gap-2.5 px-4 py-6 text-center" data-volume-vazio>
            <span className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-linha bg-superficie text-violeta-3">
              <BarChart3 aria-hidden className="h-5 w-5" />
            </span>
            <b className="text-[14.5px] font-semibold text-texto">Nenhum treino programado nesta semana</b>
            <p className="max-w-[280px] text-[12.5px] leading-relaxed text-texto-2">
              Assim que você tiver treinos na semana, o volume semanal por grupo muscular aparece aqui automaticamente.
            </p>
            {aoPersonalizar && (
              <Botao variante="w" tamanho="sm" icone={SlidersHorizontal} onClick={aoPersonalizar} data-volume-personalizar>
                Personalizar meu treino
              </Botao>
            )}
          </Cartao>
        ) : (
          <>
            <Cartao brilho className="flex flex-col gap-3 px-4 py-4" data-volume-semanal-card>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[13px] font-semibold text-texto">Volume semanal científico</span>
                  <span className="block text-[11.5px] text-texto-3">
                    {volume.diasComTreino} {volume.diasComTreino === 1 ? "dia" : "dias"} de treino · {volume.totalSeries} sér. no total
                  </span>
                </div>
                <Chip tom={tomDoSelo(volume.selo)} data-volume-selo>
                  {volume.selo}
                </Chip>
              </div>

              <div className="flex flex-col gap-2">
                {volume.regioes.map((v) => {
                  const pct = Math.min(100, Math.round((v.seriesSemana / volume.maxSeries) * 100));
                  const corBarra =
                    v.nivel === "enfase"
                      ? "linear-gradient(90deg, #8b5cf6, #a78bfa)"
                      : v.nivel === "normal"
                        ? "linear-gradient(90deg, #10b981, #34d399)"
                        : "linear-gradient(90deg, #71717a, #a1a1aa)";
                  return (
                    <div
                      key={v.id}
                      className="grid grid-cols-[118px_1fr_50px] items-center gap-2 text-[12px]"
                      data-volume-regiao={v.id}
                    >
                      <span className={cn("truncate font-medium", v.nivel === "enfase" ? "text-texto" : "text-texto-2")}>
                        {v.nivel === "enfase" ? `★ ${v.nome}` : v.nome}
                      </span>
                      <span className="block h-[7px] overflow-hidden rounded-full bg-superficie-2">
                        <i className="block h-full rounded-full" style={{ width: `${pct}%`, background: corBarra }} />
                      </span>
                      <span className="text-right font-semibold tabular-nums text-forte">{v.seriesSemana} sér.</span>
                    </div>
                  );
                })}
              </div>

              {volume.alongamentoExercicios > 0 && (
                <p className="border-t border-linha pt-2 text-[11.5px] text-texto-2" data-volume-alongamento>
                  + Alongamento e mobilidade ({volume.alongamentoExercicios}{" "}
                  {volume.alongamentoExercicios === 1 ? "exercício" : "exercícios"} · {volume.alongamentoSeries} sér./sem)
                </p>
              )}
            </Cartao>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-texto-3">
              <span className="inline-flex items-center gap-1.5">
                <i aria-hidden className="h-2 w-2 rounded-full bg-[#8b5cf6]" /> Ênfase (14+ sér.)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i aria-hidden className="h-2 w-2 rounded-full bg-[#10b981]" /> Equilibrado (6–13 sér.)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i aria-hidden className="h-2 w-2 rounded-full bg-[#71717a]" /> Leve (até 5 sér.)
              </span>
            </div>

            {aoPersonalizar && (
              <Botao variante="g" tamanho="sm" icone={SlidersHorizontal} onClick={aoPersonalizar} className="w-full" data-volume-personalizar>
                Ajustar volume no personalizador
              </Botao>
            )}
          </>
        )}
      </div>
    </PainelDeslizante>
  );
}
