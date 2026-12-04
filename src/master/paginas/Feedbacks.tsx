import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bug, CheckCircle2, ExternalLink, Image as ImageIcon, Lightbulb, MessageCircle, MessageSquareWarning, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  ROTULO_STATUS_FEEDBACK,
  ROTULO_TIPO_FEEDBACK,
  atualizarFeedbackMaster,
  listarFeedbacksMaster,
  mensagemErroFeedback,
  type FeedbackItemMaster,
  type StatusFeedback,
  type TipoFeedback,
} from "@/feedback/api";
import { TopoPagina } from "@/ui/casca/topo";
import { Botao, BotaoIcone } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import { EstadoCarregando, EstadoErro, EstadoVazio } from "@/ui/premium/Estados";
import { Paginacao } from "@/ui/premium/Paginacao";
import { CampoBusca } from "../pecas/ui";
import { useAtrasado } from "../pecas/lista";

function formatarDataHora(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function tomDoStatus(s: StatusFeedback): "r" | "a" | "n" {
  if (s === "aberto") return "r";
  if (s === "em_analise") return "a";
  return "n";
}

function IconeTipo({ tipo }: { tipo: TipoFeedback }) {
  if (tipo === "erro") return <Bug aria-hidden className="h-4 w-4 text-rosa-3" />;
  if (tipo === "melhoria") return <Lightbulb aria-hidden className="h-4 w-4 text-ambar-3" />;
  return <MessageCircle aria-hidden className="h-4 w-4 text-violeta-3" />;
}

function CardFeedback({
  item,
  aoSalvar,
  salvando,
}: {
  item: FeedbackItemMaster;
  aoSalvar: (dados: { id: string; status?: StatusFeedback; nota_master?: string | null }) => void;
  salvando: boolean;
}) {
  const [nota, setNota] = useState(item.nota_master ?? "");
  const notaMudou = nota.trim() !== (item.nota_master ?? "").trim();

  return (
    <Cartao className="flex flex-col gap-3 px-4 py-3.5" data-feedback-card={item.id} data-feedback-status={item.status}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 flex-none items-center justify-center rounded-[10px] border border-linha bg-superficie">
            <IconeTipo tipo={item.tipo} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <b className="truncate text-[14px] text-texto">{item.nome_usuario || item.email_usuario}</b>
              <Chip tom={tomDoStatus(item.status)}>{ROTULO_STATUS_FEEDBACK[item.status]}</Chip>
              <Chip tom="g">{ROTULO_TIPO_FEEDBACK[item.tipo]}</Chip>
            </div>
            <p className="truncate text-[12px] text-texto-3">
              {item.email_usuario} · {formatarDataHora(item.created_at)}
              {item.versao_app ? ` · v${item.versao_app}` : ""}
              {item.plataforma ? ` · ${item.plataforma}` : ""}
              {item.tela ? ` · ${item.tela}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["aberto", "em_analise", "resolvido"] as StatusFeedback[]).map((st) => (
            <button
              key={st}
              type="button"
              disabled={salvando || item.status === st}
              onClick={() => aoSalvar({ id: item.id, status: st })}
              data-feedback-set-status={`${item.id}:${st}`}
              className={
                item.status === st
                  ? "rounded-[9px] border border-violeta-2 bg-violeta/20 px-2.5 py-1 text-[11.5px] font-semibold text-texto"
                  : "rounded-[9px] border border-linha bg-superficie px-2.5 py-1 text-[11.5px] font-medium text-texto-2 hover:border-linha-2 hover:text-texto disabled:opacity-50"
              }
            >
              {ROTULO_STATUS_FEEDBACK[st]}
            </button>
          ))}
        </div>
      </div>

      <p className="whitespace-pre-wrap rounded-[11px] border border-linha/70 bg-superficie/60 px-3 py-2.5 text-[13.5px] leading-relaxed text-texto">
        {item.mensagem}
      </p>

      {item.foto_url && (
        <div className="flex items-center gap-3">
          <a
            href={item.foto_url}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2.5 rounded-[11px] border border-linha bg-superficie p-2 text-[12.5px] font-medium text-violeta-3 hover:border-violeta-2"
            data-feedback-foto-link={item.id}
          >
            <img
              src={item.foto_url}
              alt="Foto enviada no feedback"
              className="h-16 w-16 rounded-[8px] border border-linha object-cover"
            />
            <span className="flex items-center gap-1.5 pr-1">
              <ImageIcon aria-hidden className="h-4 w-4" />
              Abrir imagem anexada
              <ExternalLink aria-hidden className="h-3.5 w-3.5" />
            </span>
          </a>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <input
          type="text"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Nota interna do master (opcional)…"
          maxLength={2000}
          className="min-w-[220px] flex-1 rounded-[10px] border border-linha bg-superficie px-3 py-1.5 text-[12.5px] text-texto placeholder:text-texto-3 focus:border-violeta-2 focus:outline-none"
        />
        {notaMudou && (
          <Botao
            variante="g"
            tamanho="sm"
            icone={CheckCircle2}
            disabled={salvando}
            onClick={() => aoSalvar({ id: item.id, nota_master: nota.trim() || null })}
          >
            Salvar nota
          </Botao>
        )}
      </div>
    </Cartao>
  );
}

export default function Feedbacks() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<StatusFeedback | "todos">("aberto");
  const [tipo, setTipo] = useState<TipoFeedback | "todos">("todos");
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(1);
  const termo = useAtrasado(busca.trim());

  const q = useQuery({
    queryKey: ["master", "feedbacks", status, tipo, termo, pagina],
    queryFn: () => listarFeedbacksMaster({ status, tipo, busca: termo, pagina }),
    staleTime: 30_000,
    retry: 1,
  });

  const mut = useMutation({
    mutationFn: atualizarFeedbackMaster,
    onSuccess: () => {
      toast.success("Feedback atualizado.");
      void qc.invalidateQueries({ queryKey: ["master", "feedbacks"] });
    },
    onError: (e) => toast.error(mensagemErroFeedback(e)),
  });

  const cont = q.data?.contagens ?? { aberto: 0, em_analise: 0, resolvido: 0, todos: 0 };
  const itens = q.data?.itens ?? [];

  return (
    <div className="flex flex-col gap-4" data-pagina-master="feedbacks">
      <TopoPagina
        titulo="Feedbacks do app"
        subtitulo="Erros, sugestões de melhoria e prints enviados pelos usuários (também chegam em bertoldo.code@gmail.com)"
        acoes={
          <BotaoIcone
            icone={RefreshCw}
            rotulo="Atualizar lista"
            onClick={() => void q.refetch()}
            className={q.isFetching ? "[&>svg]:animate-spin" : undefined}
          />
        }
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {(
          [
            { id: "aberto", rotulo: "Abertos", valor: cont.aberto },
            { id: "em_analise", rotulo: "Em análise", valor: cont.em_analise },
            { id: "resolvido", rotulo: "Resolvidos", valor: cont.resolvido },
            { id: "todos", rotulo: "Todos", valor: cont.todos },
          ] as const
        ).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setStatus(c.id);
              setPagina(1);
            }}
            data-filtro-status={c.id}
            className={
              status === c.id
                ? "rounded-[14px] border border-violeta-2 bg-violeta/15 px-3.5 py-2.5 text-left"
                : "rounded-[14px] border border-linha bg-superficie px-3.5 py-2.5 text-left hover:border-linha-2"
            }
          >
            <span className="block text-[11.5px] text-texto-2">{c.rotulo}</span>
            <b className="mt-0.5 block text-[20px] font-semibold text-texto">{c.valor}</b>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <CampoBusca
          valor={busca}
          aoMudar={(v) => {
            setBusca(v);
            setPagina(1);
          }}
          placeholder="Buscar por texto, usuário, e-mail ou tela…"
          data-busca-feedbacks
        />
        <div className="flex flex-wrap gap-1.5">
          {(["todos", "erro", "melhoria", "outro"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTipo(t);
                setPagina(1);
              }}
              className={
                tipo === t
                  ? "rounded-full border border-violeta-2 bg-violeta/15 px-3 py-1 text-[12px] font-semibold text-texto"
                  : "rounded-full border border-linha bg-superficie px-3 py-1 text-[12px] text-texto-2 hover:border-linha-2"
              }
            >
              {t === "todos" ? "Todas categorias" : ROTULO_TIPO_FEEDBACK[t]}
            </button>
          ))}
        </div>
      </div>

      {q.isLoading ? (
        <EstadoCarregando linhas={5} />
      ) : q.isError ? (
        <EstadoErro texto={mensagemErroFeedback(q.error)} aoTentar={() => void q.refetch()} />
      ) : itens.length === 0 ? (
        <EstadoVazio
          icone={MessageSquareWarning}
          titulo="Nenhum feedback encontrado"
          texto="Quando um usuário enviar um erro ou sugestão pelo app, ele aparecerá aqui."
        />
      ) : (
        <div className="flex flex-col gap-3" data-lista="master-feedbacks">
          {itens.map((item) => (
            <CardFeedback
              key={item.id}
              item={item}
              salvando={mut.isPending}
              aoSalvar={(d) => mut.mutate(d)}
            />
          ))}
          {q.data && (
            <Paginacao
              nome="master-feedbacks"
              pagina={pagina}
              total={q.data.total}
              aoMudar={setPagina}
              carregando={q.isFetching}
            />
          )}
        </div>
      )}
    </div>
  );
}
