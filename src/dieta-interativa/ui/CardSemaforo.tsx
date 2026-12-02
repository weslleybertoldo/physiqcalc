// Physiq — Fase 1: cartão principal com anel de calorias + barras de macros com semáforo (Verde/Amarelo/Vermelho) + dicas com ação 1-toque.
import { ArrowRightLeft, PlusCircle, Sparkles } from "lucide-react";
import { Anel } from "@/ui/premium/Anel";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip, type TomChip } from "@/ui/premium/Chip";
import type { AdicaoSugerida, AvaliacaoDia, CorSemaforo, DicaNutricional, MetaCientifica, TrocaSugerida } from "../tipos";

const TOM_SEMAFORO: Record<CorSemaforo, TomChip> = {
  verde: "n",
  amarelo: "a",
  vermelho: "r",
  neutro: "g",
};

const GRADIENTE_ANEL: Record<CorSemaforo, [string, string]> = {
  verde: ["#a3e635", "#10b981"],
  amarelo: ["#fcd34d", "#f59e0b"],
  vermelho: ["#fb7185", "#f43f5e"],
  neutro: ["#a1a1aa", "#71717a"],
};

const COR_BARRA: Record<CorSemaforo, string> = {
  verde: "linear-gradient(90deg, #10b981, #34d399)",
  amarelo: "linear-gradient(90deg, #f59e0b, #fbbf24)",
  vermelho: "linear-gradient(90deg, #f43f5e, #fb7185)",
  neutro: "linear-gradient(90deg, #52525b, #71717a)",
};

const PONTO_CLASSE: Record<CorSemaforo, string> = {
  verde: "bg-verde-2",
  amarelo: "bg-ambar-2",
  vermelho: "bg-rosa",
  neutro: "bg-texto-3",
};

const TEXTO_CLASSE: Record<CorSemaforo, string> = {
  verde: "text-verde-3",
  amarelo: "text-ambar-3",
  vermelho: "text-rosa-3",
  neutro: "text-texto-2",
};

const CAIXA_DICA: Record<CorSemaforo, string> = {
  verde: "border-verde/30 bg-verde/10 text-verde-3",
  amarelo: "border-ambar/35 bg-ambar/10 text-ambar-3",
  vermelho: "border-rosa/35 bg-rosa/10 text-rosa-3",
  neutro: "border-linha bg-superficie text-texto-2",
};

export function CardSemaforo({
  meta,
  diasTreino,
  avaliacao,
  dicas,
  aoAplicarTroca,
  aoAplicarAdicao,
}: {
  meta: MetaCientifica;
  diasTreino: number;
  avaliacao: AvaliacaoDia;
  dicas: DicaNutricional[];
  aoAplicarTroca: (t: TrocaSugerida) => void;
  aoAplicarAdicao: (a: AdicaoSugerida) => void;
}) {
  const pctAnel = meta.kcal_meta > 0 ? Math.min(1, avaliacao.totais.kcal / meta.kcal_meta) : 0;
  const diffKcal = avaliacao.calorias.diferenca;
  const subDiff = !avaliacao.tem_alimentos
    ? `Meta ${meta.kcal_meta}`
    : diffKcal === 0
      ? "Exato na meta"
      : `${diffKcal > 0 ? "+" : ""}${diffKcal} kcal`;

  const barras = [
    { chave: "proteina", rotulo: "Proteína", dado: avaliacao.proteina },
    { chave: "carboidrato", rotulo: "Carboidrato", dado: avaliacao.carboidrato },
    { chave: "gordura", rotulo: "Gordura", dado: avaliacao.gordura },
  ];

  return (
    <Cartao brilho className="flex flex-col gap-3 px-4 py-4" data-card-semaforo={avaliacao.geral}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-texto-2">
          Meta científica · {diasTreino}× treino/sem
        </span>
        <Chip tom={TOM_SEMAFORO[avaliacao.geral]} data-semaforo-geral={avaliacao.geral}>
          ● {avaliacao.rotulo_geral.toUpperCase()}
        </Chip>
      </div>

      <div className="flex items-center gap-4">
        <Anel
          pct={pctAnel}
          tamanho={106}
          espessura={10}
          gradiente={GRADIENTE_ANEL[avaliacao.calorias.cor]}
          rotulo={`${avaliacao.totais.kcal} de ${meta.kcal_meta} kcal`}
        >
          <span className="text-[20px] font-bold leading-none tracking-[-0.02em] text-texto tabular-nums" data-semaforo-kcal={avaliacao.totais.kcal}>
            {avaliacao.totais.kcal}
          </span>
          <span className="mt-1 text-[10px] text-texto-3">de {meta.kcal_meta} kcal</span>
          <span className={`mt-0.5 text-[9.5px] font-bold tabular-nums ${TEXTO_CLASSE[avaliacao.calorias.cor]}`}>
            {subDiff}
          </span>
        </Anel>

        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          {barras.map((b) => (
            <div key={b.chave} data-semaforo-macro={b.chave} data-semaforo-cor={b.dado.cor}>
              <div className="flex items-baseline justify-between gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-texto-2">
                  <i aria-hidden className={`h-2 w-2 rounded-full ${PONTO_CLASSE[b.dado.cor]}`} />
                  {b.rotulo}
                </span>
                <span className="tabular-nums text-texto-2">
                  <b className={`font-semibold ${TEXTO_CLASSE[b.dado.cor]}`}>{Math.round(b.dado.atual)}</b> / {Math.round(b.dado.meta)} g
                </span>
              </div>
              <span className="mt-1 block h-[6px] overflow-hidden rounded-full bg-superficie-2">
                <i
                  className="block h-full rounded-full transition-[width] duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, b.dado.pct))}%`, background: COR_BARRA[b.dado.cor] }}
                />
              </span>
            </div>
          ))}
        </div>
      </div>

      {dicas.map((d) => (
        <div key={d.id} className={`flex flex-col gap-2 rounded-2xl border px-3 py-2.5 ${CAIXA_DICA[d.cor]}`} data-dica-id={d.id}>
          <div className="flex items-start gap-2">
            <Sparkles aria-hidden className="mt-0.5 h-3.5 w-3.5 flex-none" />
            <div className="min-w-0 flex-1">
              <b className="block text-[12px] font-bold text-texto">{d.titulo}</b>
              <p className="mt-0.5 text-[11.5px] leading-snug text-forte">{d.texto}</p>
            </div>
          </div>
          {d.troca && (
            <Botao
              variante="w"
              tamanho="sm"
              icone={ArrowRightLeft}
              className="h-auto w-full whitespace-normal py-2 text-center leading-snug"
              onClick={() => aoAplicarTroca(d.troca!)}
              data-dica-aplicar-troca
            >
              Trocar por {d.troca.para_alimento.nome.split(" ").slice(0, 3).join(" ")} (−{d.troca.economia_kcal} kcal)
            </Botao>
          )}
          {d.adicao && (
            <Botao
              variante="g"
              tamanho="sm"
              icone={PlusCircle}
              className="h-auto w-full whitespace-normal py-2 text-center leading-snug"
              onClick={() => aoAplicarAdicao(d.adicao!)}
              data-dica-aplicar-adicao
            >
              Adicionar {d.adicao.gramas}g de {d.adicao.alimento.nome.split(" ").slice(0, 3).join(" ")} (+{d.adicao.ganho_proteina_g}g P)
            </Botao>
          )}
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-linha bg-superficie-3 px-2.5 py-1.5 text-[10.5px] text-texto-2">
        <span className="inline-flex items-center gap-1"><i aria-hidden className="h-2 w-2 rounded-full bg-verde-2" /> Dentro (±5%)</span>
        <span className="inline-flex items-center gap-1"><i aria-hidden className="h-2 w-2 rounded-full bg-ambar-2" /> Saindo (5–15%)</span>
        <span className="inline-flex items-center gap-1"><i aria-hidden className="h-2 w-2 rounded-full bg-rosa" /> Fora (&gt;15%)</span>
      </div>
    </Cartao>
  );
}
