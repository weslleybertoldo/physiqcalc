import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Scale, Sparkles, X } from "lucide-react";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { usePhysiqIa } from "../usePhysiqIa";

/**
 * Popup mensal de peso (decisão do Weslley 02/12/2026):
 * - Abre automaticamente todo dia após completar 1 mês de ciclo até o aluno preencher o peso atualizado
 * - Botões "Preencher agora" e "Preencher depois"
 * - Ao salvar o peso, fecha o popup e libera o banner "Você tem 1 Avaliação Mensal aguardando"
 */
export function PopupPesoMensal() {
  const navigate = useNavigate();
  const { elegivelPlano, estado, registrarPeso, adiarPesoHoje } = usePhysiqIa();
  const [modoFormulario, setModoFormulario] = useState(false);
  const [pesoTexto, setPesoTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [fechadoSessao, setFechadoSessao] = useState(false);

  if (!elegivelPlano || !estado?.mostrar_popup_peso || fechadoSessao) return null;

  const ultimoPeso = estado.ciclo.ultimo_peso_kg;

  const abrirFormulario = () => {
    setPesoTexto(ultimoPeso ? String(ultimoPeso).replace(".", ",") : "");
    setModoFormulario(true);
    setErro(null);
  };

  const adiar = async () => {
    setFechadoSessao(true);
    try {
      await adiarPesoHoje();
    } catch {
      // mantém fechado nesta sessão mesmo sem rede
    }
  };

  const salvar = async () => {
    const num = Number(pesoTexto.replace(",", "."));
    if (!Number.isFinite(num) || num < 25 || num > 350) {
      setErro("Informe um peso válido entre 25 kg e 350 kg.");
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const novo = await registrarPeso(num);
      setSalvando(false);
      setFechadoSessao(true);
      if (novo?.avaliacao_aguardando) {
        navigate("/perfil/avaliacao-mensal");
      }
    } catch (e) {
      setSalvando(false);
      setErro(e instanceof Error ? e.message : "Não foi possível salvar seu peso agora.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-popup-peso-mensal"
      data-popup-peso-mensal
    >
      <Cartao className="w-full max-w-[390px] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[14px] bg-violeta/20 text-violeta-3">
              <Scale className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-violeta-3">Ciclo mensal fechado</div>
              <h2 id="titulo-popup-peso-mensal" className="text-[16px] font-bold leading-snug text-texto">
                Hora de atualizar seu peso
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void adiar()}
            aria-label="Fechar por hoje"
            className="flex h-8 w-8 items-center justify-center rounded-[10px] text-texto-3 hover:bg-superficie hover:text-texto"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <p className="mt-3 text-[13px] leading-relaxed text-texto-2">
          Já se passou <strong>1 mês</strong> desde o seu último ciclo. Atualize seu peso de hoje para liberar sua{" "}
          <strong className="text-texto">Avaliação Mensal com a Physiq IA</strong> (dieta, treinos, sono e plano pro próximo mês).
        </p>

        {!modoFormulario ? (
          <div className="mt-4 flex flex-col gap-2">
            <Botao variante="w" className="w-full" onClick={abrirFormulario} data-popup-peso-agora>
              <Sparkles className="h-4 w-4" aria-hidden />
              Preencher agora
            </Botao>
            <Botao variante="g" className="w-full" onClick={() => void adiar()} data-popup-peso-depois>
              Preencher depois
            </Botao>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-texto-2">
                Seu peso atual (kg){ultimoPeso ? ` · anterior: ${ultimoPeso} kg` : ""}
              </span>
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                placeholder="Ex.: 79,5"
                value={pesoTexto}
                onChange={(e) => setPesoTexto(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 6))}
                data-popup-peso-input
                className="h-12 rounded-[14px] border border-linha bg-superficie px-3.5 text-[18px] font-bold text-texto placeholder:text-texto-3 focus:border-violeta-2 focus:outline-none"
              />
            </label>
            {erro && <p className="text-[12px] font-medium text-rosa-3">{erro}</p>}
            <div className="flex gap-2">
              <Botao variante="g" onClick={() => void adiar()} disabled={salvando}>
                Depois
              </Botao>
              <Botao variante="w" className="flex-1" onClick={() => void salvar()} disabled={salvando} data-popup-peso-salvar>
                {salvando ? "Salvando…" : "Salvar e liberar avaliação"}
              </Botao>
            </div>
          </div>
        )}
      </Cartao>
    </div>
  );
}
