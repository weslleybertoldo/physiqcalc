import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Scale, Sparkles } from "lucide-react";
import { Botao } from "@/ui/premium/Botao";
import { PainelDeslizante } from "@/ui/premium/Sheet";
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

  const aberto = Boolean(elegivelPlano && estado?.mostrar_popup_peso && !fechadoSessao);
  const ultimoPeso = estado?.ciclo.ultimo_peso_kg ?? null;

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
    <PainelDeslizante
      aberto={aberto}
      aoMudar={(v) => {
        if (!v) void adiar();
      }}
      titulo={
        <span className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-violeta-3" aria-hidden />
          Hora de atualizar seu peso
        </span>
      }
      descricao="Ciclo mensal fechado — libera sua Avaliação Mensal com a Physiq IA"
    >
      <div className="flex flex-col gap-3" data-popup-peso-mensal>
        <p className="text-[13px] leading-relaxed text-texto-2">
          Já se passou <strong>1 mês</strong> desde o seu último ciclo. Atualize seu peso de hoje para liberar sua{" "}
          <strong className="text-texto">Avaliação Mensal com a Physiq IA</strong> (dieta, treinos, sono e plano pro próximo mês).
        </p>

        {!modoFormulario ? (
          <div className="mt-1 flex flex-col gap-2">
            <Botao variante="w" className="w-full" onClick={abrirFormulario} data-popup-peso-agora>
              <Sparkles className="h-4 w-4" aria-hidden />
              Preencher agora
            </Botao>
            <Botao variante="g" className="w-full" onClick={() => void adiar()} data-popup-peso-depois>
              Preencher depois
            </Botao>
          </div>
        ) : (
          <div className="mt-1 flex flex-col gap-3">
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
      </div>
    </PainelDeslizante>
  );
}
