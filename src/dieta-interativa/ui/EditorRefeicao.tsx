// Physiq — Fase 1: editor interativo da refeição (ajustar gramas, remover, troca rápida, busca TACO por categoria e alimento próprio).
import { useMemo, useState } from "react";
import { ArrowRightLeft, Minus, Plus, Search, Trash2 } from "lucide-react";
import { Botao } from "@/ui/premium/Botao";
import { Chip, type TomChip } from "@/ui/premium/Chip";
import { PainelDeslizante } from "@/ui/premium/Sheet";
import { useConfirmar } from "@/ui/premium/useConfirmar";
import {
  buscarAlimentosBase,
  CATEGORIAS_ALIMENTO,
  macrosDoItemLivre,
  MAPA_ALIMENTOS,
} from "../alimentosBase";
import type {
  AlimentoBase,
  AvaliacaoRefeicao,
  CategoriaAlimento,
  CorSemaforo,
  ItemRefeicaoLivre,
  RefeicaoInterativa,
} from "../tipos";

const TOM_REF: Record<CorSemaforo, TomChip> = { verde: "n", amarelo: "a", vermelho: "r", neutro: "g" };

export function EditorRefeicao({
  refeicao,
  avaliacao,
  meusAlimentos,
  aoFechar,
  aoMudarGramas,
  aoRemoverItem,
  aoAdicionarAlimento,
  aoTrocarItem,
  aoCriarAlimentoProprio,
  aoExcluirRefeicao,
}: {
  refeicao: RefeicaoInterativa | null;
  avaliacao: AvaliacaoRefeicao | null;
  meusAlimentos: readonly AlimentoBase[];
  aoFechar: () => void;
  aoMudarGramas: (refId: string, itemId: string, gramas: number) => void;
  aoRemoverItem: (refId: string, itemId: string) => void;
  aoAdicionarAlimento: (refId: string, alimento: AlimentoBase, gramas?: number) => void;
  aoTrocarItem: (refId: string, itemId: string, para: AlimentoBase, gramas?: number) => void;
  aoCriarAlimentoProprio: (alimento: Omit<AlimentoBase, "id" | "proprio">) => AlimentoBase;
  aoExcluirRefeicao?: (refId: string) => void;
}) {
  const confirmar = useConfirmar();
  const [termo, setTermo] = useState("");
  const [categoria, setCategoria] = useState<CategoriaAlimento | "todos">("todos");
  const [criando, setCriando] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novoKcal, setNovoKcal] = useState("150");
  const [novoProt, setNovoProt] = useState("10");
  const [novoCarb, setNovoCarb] = useState("15");
  const [novoGord, setNovoGord] = useState("5");

  const resultados = useMemo(
    () => buscarAlimentosBase(termo, categoria, meusAlimentos).slice(0, 24),
    [termo, categoria, meusAlimentos],
  );

  const salvarProprio = () => {
    if (!refeicao || !novoNome.trim()) return;
    const criado = aoCriarAlimentoProprio({
      nome: novoNome.trim().slice(0, 80),
      categoria: "proteina",
      kcal_100g: Math.max(0, Math.min(900, Number(novoKcal) || 0)),
      proteina_100g: Math.max(0, Math.min(100, Number(novoProt) || 0)),
      carboidrato_100g: Math.max(0, Math.min(100, Number(novoCarb) || 0)),
      gordura_100g: Math.max(0, Math.min(100, Number(novoGord) || 0)),
      fibra_100g: 0,
      porcao_g: 100,
      medida_caseira: "100 g",
    });
    aoAdicionarAlimento(refeicao.id, criado, 100);
    setNovoNome("");
    setCriando(false);
  };

  return (
    <PainelDeslizante
      aberto={!!refeicao}
      aoMudar={(v) => !v && aoFechar()}
      titulo={refeicao?.nome ?? "Refeição"}
      descricao={
        avaliacao
          ? `${avaliacao.totais.kcal} kcal (meta ~${avaliacao.meta_kcal}) · ${Math.round(avaliacao.totais.proteina_g)}g P · ${Math.round(avaliacao.totais.carboidrato_g)}g C · ${Math.round(avaliacao.totais.gordura_g)}g G`
          : undefined
      }
      lado="baixo"
    >
      {refeicao && avaliacao && (
        <div className="flex flex-col gap-4 pb-2" data-editor-refeicao={refeicao.id}>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-linha bg-superficie px-3 py-2">
            <span className="text-[12px] text-texto-2">Semáforo desta refeição</span>
            <Chip tom={TOM_REF[avaliacao.cor]} data-editor-semaforo={avaliacao.cor}>
              ● {avaliacao.rotulo.toUpperCase()}
            </Chip>
          </div>

          <section className="flex flex-col gap-2">
            <span className="text-[12px] font-semibold text-texto-2">
              Alimentos nesta refeição ({refeicao.itens.length})
            </span>
            {refeicao.itens.length === 0 ? (
              <p className="rounded-xl border border-dashed border-linha-2 px-3 py-3 text-[12px] text-texto-3">
                Nenhum alimento ainda. Escolha na lista abaixo para montar esta refeição.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {refeicao.itens.map((it) => (
                  <LinhaItemEditavel
                    key={it.id}
                    item={it}
                    aoMudarGramas={(g) => aoMudarGramas(refeicao.id, it.id, g)}
                    aoRemover={() => {
                      void confirmar({
                        titulo: "Remover alimento?",
                        descricao: `Tem certeza que deseja remover "${it.nome}" (${it.gramas}g) de ${refeicao.nome}?`,
                        rotuloConfirmar: "Remover",
                        perigo: true,
                      }).then((sim) => {
                        if (sim) aoRemoverItem(refeicao.id, it.id);
                      });
                    }}
                    aoTrocar={(alvo) => aoTrocarItem(refeicao.id, it.id, alvo, it.gramas)}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-texto-2">Adicionar alimento (TACO)</span>
              <button
                type="button"
                onClick={() => setCriando((v) => !v)}
                className="text-[11.5px] font-semibold text-verde-3"
                data-editor-criar-proprio
              >
                {criando ? "Cancelar" : "+ Criar alimento próprio"}
              </button>
            </div>

            {criando && (
              <div className="flex flex-col gap-2 rounded-2xl border border-verde/35 bg-verde/5 p-3" data-form-alimento-proprio>
                <input
                  type="text"
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  placeholder="Nome do alimento (valores por 100g)"
                  maxLength={80}
                  className="h-9 w-full rounded-xl border border-linha-2 bg-superficie px-3 text-[13px] text-texto outline-none"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  <MiniNum rotulo="kcal" valor={novoKcal} aoMudar={setNovoKcal} />
                  <MiniNum rotulo="Prot (g)" valor={novoProt} aoMudar={setNovoProt} />
                  <MiniNum rotulo="Carb (g)" valor={novoCarb} aoMudar={setNovoCarb} />
                  <MiniNum rotulo="Gord (g)" valor={novoGord} aoMudar={setNovoGord} />
                </div>
                <Botao variante="w" tamanho="sm" onClick={salvarProprio} disabled={!novoNome.trim()}>
                  Salvar e adicionar (100g)
                </Botao>
              </div>
            )}

            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-texto-3" />
              <input
                type="text"
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                placeholder="Buscar frango, arroz, ovo, queijo, fruta..."
                data-editor-busca
                className="h-10 w-full rounded-xl border border-linha-2 bg-superficie pl-9 pr-3 text-[13px] text-texto outline-none focus:border-verde/60"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoria("todos")}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  categoria === "todos" ? "border-verde/60 bg-verde/15 text-verde-3" : "border-linha bg-superficie text-texto-3"
                }`}
              >
                Todos
              </button>
              {CATEGORIAS_ALIMENTO.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoria(c.id)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                    categoria === c.id ? "border-verde/60 bg-verde/15 text-verde-3" : "border-linha bg-superficie text-texto-3"
                  }`}
                >
                  {c.rotulo}
                </button>
              ))}
            </div>

            <ul className="flex max-h-[250px] flex-col gap-1.5 overflow-y-auto pr-0.5">
              {resultados.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => aoAdicionarAlimento(refeicao.id, a)}
                    data-adicionar-alimento={a.id}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-linha bg-superficie px-3 py-2 text-left transition-colors hover:border-verde/50"
                  >
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-[13px] font-semibold text-texto">{a.nome}</b>
                      <span className="block truncate text-[11px] text-texto-3">
                        {a.medida_caseira} · {Math.round((a.kcal_100g * a.porcao_g) / 100)} kcal · {Math.round((a.proteina_100g * a.porcao_g) / 100)}g P
                      </span>
                    </span>
                    <span className="flex h-7 w-7 flex-none items-center justify-center rounded-lg border border-verde/40 bg-verde/15 text-verde-3">
                      <Plus aria-hidden className="h-4 w-4" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {aoExcluirRefeicao && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  void confirmar({
                    titulo: "Apagar refeição?",
                    descricao: `Tem certeza que deseja apagar "${refeicao.nome}" de hoje?`,
                    rotuloConfirmar: "Apagar",
                    perigo: true,
                  }).then((sim) => {
                    if (sim) {
                      aoExcluirRefeicao(refeicao.id);
                      aoFechar();
                    }
                  });
                }}
                data-editor-apagar-refeicao
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-rosa-3"
              >
                <Trash2 aria-hidden className="h-3.5 w-3.5" /> Apagar esta refeição
              </button>
            </div>
          )}
        </div>
      )}
    </PainelDeslizante>
  );
}

function LinhaItemEditavel({
  item,
  aoMudarGramas,
  aoRemover,
  aoTrocar,
}: {
  item: ItemRefeicaoLivre;
  aoMudarGramas: (g: number) => void;
  aoRemover: () => void;
  aoTrocar: (alvo: AlimentoBase) => void;
}) {
  const m = macrosDoItemLivre(item);
  const base = MAPA_ALIMENTOS.get(item.alimento_id);
  const trocaSug = base?.trocas_leves?.[0] ? MAPA_ALIMENTOS.get(base.trocas_leves[0]) ?? null : null;

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-linha bg-superficie px-3 py-2.5" data-item-editavel={item.alimento_id}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <b className="block truncate text-[13px] font-semibold text-texto">{item.nome}</b>
          <span className="block text-[11px] text-texto-3 tabular-nums">
            {m.kcal} kcal · {Math.round(m.proteina_g)}g P · {Math.round(m.carboidrato_g)}g C ·{" "}
            <b className={item.alto_em_gordura ? "text-rosa-3" : "font-normal"}>{Math.round(m.gordura_g)}g G</b>
          </span>
        </div>
        <div className="flex flex-none items-center gap-1">
          <button
            type="button"
            aria-label={`Diminuir gramas de ${item.nome}`}
            onClick={() => aoMudarGramas(Math.max(5, item.gramas - (item.gramas > 40 ? 20 : 5)))}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-linha-2 bg-superficie-2 text-texto"
          >
            <Minus aria-hidden className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[44px] text-center text-[12px] font-bold tabular-nums text-texto">{item.gramas}g</span>
          <button
            type="button"
            aria-label={`Aumentar gramas de ${item.nome}`}
            onClick={() => aoMudarGramas(Math.min(1500, item.gramas + (item.gramas >= 40 ? 20 : 5)))}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-linha-2 bg-superficie-2 text-texto"
          >
            <Plus aria-hidden className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={`Remover ${item.nome}`}
            onClick={aoRemover}
            className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg border border-rosa/30 bg-rosa/10 text-rosa-3"
          >
            <Trash2 aria-hidden className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {trocaSug && (
        <button
          type="button"
          onClick={() => aoTrocar(trocaSug)}
          className="flex items-center justify-between gap-2 rounded-xl border border-verde/30 bg-verde/10 px-2.5 py-1.5 text-left text-[11px] font-semibold text-verde-3"
        >
          <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
            <ArrowRightLeft aria-hidden className="h-3 w-3 flex-none" />
            Trocar por {trocaSug.nome} (mais leve)
          </span>
          <span className="flex-none">Trocar</span>
        </button>
      )}
    </div>
  );
}

function MiniNum({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-[10px] text-texto-3">{rotulo}</span>
      <input
        type="number"
        inputMode="decimal"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        className="h-8 w-full rounded-lg border border-linha-2 bg-superficie px-2 text-[12px] font-semibold tabular-nums text-texto outline-none"
      />
    </label>
  );
}
