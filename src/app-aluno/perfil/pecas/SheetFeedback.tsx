import { useEffect, useRef, useState } from "react";
import { Bug, CheckCircle2, ImagePlus, Lightbulb, MessageCircle, Send, X } from "lucide-react";
import { toast } from "sonner";
import { MensagemForm } from "@/entrada/pecas/Campo";
import {
  FEEDBACK_MAX_BYTES,
  enviarFeedbackComFoto,
  extensaoFotoFeedback,
  mensagemErroFeedback,
  type TipoFeedback,
} from "@/feedback/api";
import { cn } from "@/lib/utils";
import { Botao } from "@/ui/premium/Botao";
import { PainelDeslizante } from "@/ui/premium/Sheet";

const OPCOES: Array<{ id: TipoFeedback; rotulo: string; dica: string; icone: typeof Bug }> = [
  { id: "erro", rotulo: "Erro / Bug", dica: "Algo travou ou deu errado", icone: Bug },
  { id: "melhoria", rotulo: "Melhoria", dica: "Ideia para deixar melhor", icone: Lightbulb },
  { id: "outro", rotulo: "Outro", dica: "Dúvida ou sugestão geral", icone: MessageCircle },
];

function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function SheetFeedback({ aberto, aoMudar }: { aberto: boolean; aoMudar: (v: boolean) => void }) {
  const [tipo, setTipo] = useState<TipoFeedback>("erro");
  const [mensagem, setMensagem] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!aberto) return;
    setTipo("erro");
    setMensagem("");
    setArquivo(null);
    setEnviando(false);
    setEnviado(false);
    setErro("");
  }, [aberto]);

  useEffect(() => {
    if (!arquivo) {
      setPrevia(null);
      return;
    }
    const url = URL.createObjectURL(arquivo);
    setPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [arquivo]);

  const escolherArquivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErro("");
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!file) return;
    if (!extensaoFotoFeedback(file.type)) {
      setErro("Envie uma imagem JPG, PNG, WebP ou HEIC.");
      return;
    }
    if (file.size > FEEDBACK_MAX_BYTES) {
      setErro("A imagem deve ter no máximo 5 MB.");
      return;
    }
    setArquivo(file);
  };

  const enviar = async () => {
    setErro("");
    if (mensagem.trim().length < 3) {
      setErro("Escreva pelo menos 3 caracteres descrevendo o ocorrido.");
      return;
    }
    setEnviando(true);
    try {
      await enviarFeedbackComFoto({
        tipo,
        mensagem,
        tela: typeof window !== "undefined" ? window.location.pathname : null,
        arquivo,
      });
      setEnviado(true);
      setMensagem("");
      setArquivo(null);
      toast.success("Feedback enviado! Obrigado por ajudar a melhorar o Physiq.");
    } catch (e) {
      setErro(mensagemErroFeedback(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PainelDeslizante aberto={aberto} aoMudar={aoMudar} titulo="Enviar feedback ou erro">
      <div className="flex flex-col gap-3.5 pt-1" data-sheet-feedback>
        <p className="text-[13px] leading-relaxed text-texto-2">
          Encontrou algum erro, quer sugerir uma melhoria ou mandar um comentário? Se quiser, anexe um print da tela.
        </p>

        {enviado ? (
          <div className="flex flex-col gap-3">
            <MensagemForm tom="ok" data-feedback-ok>
              <CheckCircle2 aria-hidden className="mr-1.5 inline h-4 w-4 align-[-3px]" />
              Recebemos seu feedback! Nossa equipe já foi avisada.
            </MensagemForm>
            <div className="grid grid-cols-2 gap-2">
              <Botao variante="g" onClick={() => setEnviado(false)} data-feedback-novo>
                Enviar outro
              </Botao>
              <Botao variante="w" onClick={() => aoMudar(false)} data-feedback-fechar>
                Fechar
              </Botao>
            </div>
          </div>
        ) : (
          <>
            <div>
              <span className="mb-1.5 block text-[12px] font-medium text-texto-2">Categoria</span>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Categoria do feedback">
                {OPCOES.map((op) => {
                  const Icone = op.icone;
                  const ativo = tipo === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      role="radio"
                      aria-checked={ativo}
                      onClick={() => setTipo(op.id)}
                      data-feedback-tipo={op.id}
                      className={cn(
                        "flex flex-col items-center gap-1 rounded-[12px] border px-2 py-2.5 text-center transition-colors",
                        ativo
                          ? "border-violeta-2 bg-violeta/15 text-texto"
                          : "border-linha bg-superficie text-texto-2 hover:border-linha-2",
                      )}
                    >
                      <Icone aria-hidden className={cn("h-4 w-4", ativo ? "text-violeta-3" : "text-texto-3")} />
                      <span className="text-[12px] font-semibold leading-tight">{op.rotulo}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="feedback-mensagem" className="mb-1.5 block text-[12px] font-medium text-texto-2">
                Descreva o que aconteceu ou sua ideia
              </label>
              <textarea
                id="feedback-mensagem"
                rows={4}
                maxLength={4000}
                value={mensagem}
                onChange={(e) => setMensagem(e.target.value)}
                placeholder={
                  tipo === "erro"
                    ? "Ex.: Ao abrir o treino de perna, o cronômetro travou..."
                    : tipo === "melhoria"
                      ? "Ex.: Seria legal ter um filtro por grupo muscular..."
                      : "Escreva sua mensagem..."
                }
                className="w-full resize-none rounded-[12px] border border-linha bg-superficie px-3 py-2.5 text-[13.5px] text-texto placeholder:text-texto-3 focus:border-violeta-2 focus:outline-none"
                data-feedback-mensagem
              />
            </div>

            <div>
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                className="hidden"
                onChange={escolherArquivo}
                data-feedback-input-foto
              />
              {arquivo && previa ? (
                <div
                  className="flex items-center gap-3 rounded-[12px] border border-linha bg-superficie p-2.5"
                  data-feedback-foto-preview
                >
                  <img
                    src={previa}
                    alt="Prévia da foto anexada"
                    className="h-14 w-14 flex-none rounded-[8px] border border-linha object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-medium text-texto">{arquivo.name}</p>
                    <p className="text-[11.5px] text-texto-3">{tamanhoLegivel(arquivo.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setArquivo(null)}
                    aria-label="Remover foto"
                    className="flex h-8 w-8 flex-none items-center justify-center rounded-[10px] border border-linha text-texto-2 hover:text-rosa-3"
                    data-feedback-remover-foto
                  >
                    <X aria-hidden className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-[12px] border border-dashed border-linha-2 bg-superficie/60 px-3 py-3 text-[13px] font-medium text-texto-2 transition-colors hover:border-violeta-2 hover:text-texto"
                  data-feedback-anexar
                >
                  <ImagePlus aria-hidden className="h-4 w-4 text-violeta-3" />
                  Anexar foto ou print (opcional · até 5 MB)
                </button>
              )}
            </div>

            {erro && <MensagemForm data-feedback-erro>{erro}</MensagemForm>}

            <Botao
              variante="w"
              icone={Send}
              onClick={() => void enviar()}
              disabled={enviando || mensagem.trim().length < 3}
              data-feedback-enviar
            >
              {enviando ? "Enviando…" : "Enviar feedback"}
            </Botao>
          </>
        )}
      </div>
    </PainelDeslizante>
  );
}
