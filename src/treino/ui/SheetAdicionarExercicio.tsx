import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import { usePowerSync } from "@powersync/react";
import { toast } from "sonner";
import { agruparPorBloco, combinaBusca, nomeDoBloco } from "@/lib/gruposMusculares";
import { cn } from "@/lib/utils";
import { Botao } from "@/ui/premium/Botao";
import { PainelDeslizante } from "@/ui/premium/Sheet";
import { useUltimoValor } from "@/ui/premium/useUltimoValor";
import { adicionarExercicioNoDia, JaEstaNoTreino } from "../troca";
import { MiniaturaGif } from "./MiniaturaGif";

interface ItemCatalogoSimples {
  id: string;
  nome: string;
  grupo_muscular: string;
  subgrupo?: string | null;
  imagem_url?: string | null;
  isPessoal?: boolean;
}

export interface AlvoAdicionarExercicio {
  userId: string;
  grupoId: string;
  grupoNome: string;
  slotIdx: number;
  dateKey: string;
  dateLabel: string;
  idsNoTreino: string[];
}

const chave = (e: { id: string; isPessoal?: boolean }) => `${e.isPessoal ? "p" : "g"}:${e.id}`;

/**
 * Folha "Adicionar novo exercício" (só no treino de hoje — não altera a ficha fixa do profissional).
 * Lê o catálogo 3D (`tb_exercicios`) e os exercícios próprios (`tb_exercicios_usuario`) direto do PowerSync (funciona offline).
 */
export function SheetAdicionarExercicio({
  alvo: alvoAberto,
  aoFechar,
}: {
  alvo: AlvoAdicionarExercicio | null;
  aoFechar: (adicionou: boolean) => void;
}) {
  const db = usePowerSync();
  const alvo = useUltimoValor(alvoAberto);
  const [catalogo, setCatalogo] = useState<ItemCatalogoSimples[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [busca, setBusca] = useState("");
  const [bloco, setBloco] = useState<string | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const idAberto = alvoAberto ? `${alvoAberto.grupoId}|${alvoAberto.slotIdx}|${alvoAberto.dateKey}` : null;

  useEffect(() => {
    if (!alvoAberto) return;
    let vivo = true;
    setCarregado(false);
    setBusca("");
    setBloco(null);
    setSelecionado(null);
    setSalvando(false);
    (async () => {
      try {
        const [globais, proprios] = await Promise.all([
          db.getAll<ItemCatalogoSimples>(
            "SELECT id, nome, grupo_muscular, subgrupo, imagem_url FROM tb_exercicios ORDER BY nome",
          ),
          db.getAll<ItemCatalogoSimples>(
            "SELECT id, nome, grupo_muscular FROM tb_exercicios_usuario WHERE user_id = ? ORDER BY nome",
            [alvoAberto.userId],
          ),
        ]);
        if (!vivo) return;
        setCatalogo([
          ...(globais || []),
          ...(proprios || []).map((e) => ({ ...e, subgrupo: null, imagem_url: null, isPessoal: true })),
        ]);
      } catch (e) {
        console.error("[Treino] adicionar exercício: catálogo", e);
      } finally {
        if (vivo) setCarregado(true);
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recarrega a cada abertura
  }, [idAberto, db]);

  const noTreino = useMemo(() => new Set(alvo?.idsNoTreino ?? []), [alvo?.idsNoTreino]);
  const escolhido = useMemo(() => catalogo.find((e) => chave(e) === selecionado) ?? null, [catalogo, selecionado]);
  const blocos = useMemo(() => agruparPorBloco(catalogo, (e) => e.grupo_muscular), [catalogo]);

  const filtrados = useMemo(() => {
    const q = busca.trim();
    if (q) {
      return catalogo.filter((e) => combinaBusca(e.nome, q) || combinaBusca(e.grupo_muscular, q));
    }
    if (bloco) {
      return blocos.find((b) => b.chave === bloco)?.itens ?? [];
    }
    return catalogo;
  }, [catalogo, busca, bloco, blocos]);

  if (!alvo) {
    return (
      <PainelDeslizante aberto={false} aoMudar={() => aoFechar(false)} titulo="Adicionar novo exercício">
        {null}
      </PainelDeslizante>
    );
  }

  const confirmar = async () => {
    if (!escolhido || salvando) return;
    setSalvando(true);
    try {
      await adicionarExercicioNoDia(
        db,
        { userId: alvo.userId, grupoId: alvo.grupoId, slotIdx: alvo.slotIdx, dateKey: alvo.dateKey },
        { id: escolhido.id, isPessoal: escolhido.isPessoal },
      );
      toast.success(`Adicionado só hoje: ${escolhido.nome}`);
      aoFechar(true);
    } catch (e) {
      if (e instanceof JaEstaNoTreino) toast.error(`"${escolhido.nome}" já está neste treino hoje.`);
      else {
        console.error("[Treino] adicionar exercício no dia:", e);
        toast.error("Não deu para adicionar o exercício. Tente de novo.");
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <PainelDeslizante
      aberto={!!alvoAberto}
      aoMudar={(v) => !v && aoFechar(false)}
      titulo="Adicionar novo exercício"
      descricao={`Vale só para ${alvo.dateLabel} — sua ficha fixa não muda`}
      rodape={
        <Botao
          variante="w"
          icone={Plus}
          className="w-full"
          disabled={!escolhido || salvando}
          onClick={() => void confirmar()}
          data-adicionar-exercicio-confirmar
        >
          {salvando ? "Adicionando…" : escolhido ? `Adicionar "${escolhido.nome}" só hoje` : "Escolha um exercício"}
        </Botao>
      }
    >
      <div className="flex flex-col gap-3" data-sheet-adicionar-exercicio>
        {/* Campo de busca */}
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-texto-3" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar exercício ou músculo…"
            data-adicionar-exercicio-busca
            className="h-11 w-full rounded-2xl border border-linha bg-superficie pl-10 pr-9 text-[14px] text-texto placeholder:text-texto-3 focus:border-violeta-2 focus:outline-none"
          />
          {busca && (
            <button
              type="button"
              onClick={() => setBusca("")}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-texto-3"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Filtro rápido por grupo muscular */}
        {!busca.trim() && blocos.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setBloco(null)}
              className={cn(
                "rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors",
                bloco === null ? "border-violeta-2 bg-violeta/20 text-texto" : "border-linha bg-superficie text-texto-2",
              )}
            >
              Todos
            </button>
            {blocos.map((b) => (
              <button
                key={b.chave}
                type="button"
                onClick={() => setBloco(b.chave)}
                className={cn(
                  "rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors",
                  bloco === b.chave ? "border-violeta-2 bg-violeta/20 text-texto" : "border-linha bg-superficie text-texto-2",
                )}
              >
                {nomeDoBloco(b.chave)}
              </button>
            ))}
          </div>
        )}

        {/* Lista de exercícios */}
        {!carregado ? (
          <p className="py-6 text-center text-[13px] text-texto-2">Carregando exercícios…</p>
        ) : filtrados.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-texto-2">Nenhum exercício encontrado.</p>
        ) : (
          <div className="flex flex-col gap-1.5" data-adicionar-exercicio-lista>
            {filtrados.slice(0, 80).map((ex) => {
              const k = chave(ex);
              const jaTem = noTreino.has(ex.id);
              const ativo = selecionado === k;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={jaTem}
                  onClick={() => setSelecionado(k)}
                  data-adicionar-opcao={ex.id}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors",
                    jaTem
                      ? "cursor-not-allowed border-linha/50 bg-superficie/40 opacity-50"
                      : ativo
                        ? "border-violeta-2 bg-violeta/15"
                        : "border-linha bg-superficie hover:border-linha-2",
                  )}
                >
                  <MiniaturaGif nome={ex.nome} imagemUrl={ex.imagem_url} tamanho={44} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-semibold text-texto">{ex.nome}</div>
                    <div className="truncate text-[11.5px] text-texto-2">
                      {ex.grupo_muscular}
                      {jaTem ? " · Já no treino" : ex.isPessoal ? " · Meu exercício" : ""}
                    </div>
                  </div>
                  {ativo && (
                    <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-violeta text-white">
                      <Check className="h-3.5 w-3.5" aria-hidden />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </PainelDeslizante>
  );
}
