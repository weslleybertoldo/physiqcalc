// Physiq — Fase 1: Passo 1 da Dieta Interativa — perfil pessoal + objetivo + cálculo científico em tempo real.
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Calculator, CalendarClock, Droplets, Flame, Lock, Target } from "lucide-react";
import { calcularIdadeNascimento, formatarNascimentoBR, normalizarNascimentoISO } from "@/lib/nascimento";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import { Segmentado } from "@/ui/premium/Segmentado";
import { calcularMetaCientifica, calcularProjecaoPeso, OBJETIVOS_NUTRI, RITMOS_META, validarPesoMeta } from "../metaCientifica";
import { hojeLocalISO } from "../persistencia";
import type { ObjetivoNutri, PerfilNutri, RitmoMeta, SexoBiologico } from "../tipos";

function numSeguro(valor: string, padrao: number): number {
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

export function SetupMeta({
  inicial,
  objetivoSugerido,
  dataNascimento,
  aoContinuar,
  aoSalvarSoObjetivo,
  aoCancelar,
  titulo = "Sua meta científica",
  subtitulo = "Preencha seus dados para calcular calorias e macros sob medida (Mifflin-St Jeor + dias de treino).",
  etiquetaPasso = "PASSO 1/2",
  textoBotao = "Escolher alimentação",
  textoBotaoSecundario = "Salvar só objetivo",
  salvando = false,
}: {
  inicial: PerfilNutri | null;
  objetivoSugerido?: ObjetivoNutri | null;
  dataNascimento?: string | null;
  aoContinuar: (perfil: PerfilNutri) => void;
  aoSalvarSoObjetivo?: (perfil: PerfilNutri) => void;
  aoCancelar?: () => void;
  titulo?: string;
  subtitulo?: string;
  etiquetaPasso?: string | null;
  textoBotao?: string;
  textoBotaoSecundario?: string;
  salvando?: boolean;
}) {
  const nascimentoISO = normalizarNascimentoISO(dataNascimento);
  const nascimentoBR = formatarNascimentoBR(nascimentoISO);
  const idadeFixa = calcularIdadeNascimento(nascimentoISO);
  const objetivoInicial = inicial?.objetivo ?? objetivoSugerido ?? "emagrecer";
  const pesoInicial = inicial?.peso_atual_kg ?? 80;
  const pesoAlvoPadrao =
    inicial?.peso_alvo_kg ??
    (objetivoInicial === "ganhar_massa" ? pesoInicial + 5 : objetivoInicial === "emagrecer" ? Math.max(35, pesoInicial - 5) : pesoInicial);

  const [objetivo, setObjetivo] = useState<ObjetivoNutri>(objetivoInicial);
  const [sexo, setSexo] = useState<SexoBiologico>(inicial?.sexo ?? "masculino");
  const [idade, setIdade] = useState(String(idadeFixa ?? inicial?.idade ?? 28));
  const [altura, setAltura] = useState(String(inicial?.altura_cm ?? 175));
  const [pesoAtual, setPesoAtual] = useState(String(pesoInicial));
  const [pesoAlvo, setPesoAlvo] = useState(String(pesoAlvoPadrao));
  const [diasTreino, setDiasTreino] = useState(inicial?.dias_treino_semana ?? 4);
  const [ritmo, setRitmo] = useState<RitmoMeta>(inicial?.ritmo ?? "moderado");

  const trocarObjetivo = (novo: ObjetivoNutri) => {
    setObjetivo(novo);
    const pAtual = Math.max(35, Math.min(250, numSeguro(pesoAtual, 80)));
    const pAlvo = numSeguro(pesoAlvo, pAtual);
    if (novo === "ganhar_massa" && pAlvo <= pAtual) {
      setPesoAlvo(String(Math.min(250, Number((pAtual + 5).toFixed(1)))));
    } else if (novo === "emagrecer" && pAlvo >= pAtual) {
      setPesoAlvo(String(Math.max(35, Number((pAtual - 5).toFixed(1)))));
    } else if (novo === "manter" || novo === "recomposicao") {
      setPesoAlvo(String(Number(pAtual.toFixed(1))));
    }
  };

  const rascunho: PerfilNutri = useMemo(() => {
    const pAtual = Math.max(35, Math.min(250, numSeguro(pesoAtual, 80)));
    const pAlvoBruto = numSeguro(pesoAlvo, pAtual);
    const pAlvo = objetivo === "manter" || objetivo === "recomposicao" ? pAtual : Math.max(35, Math.min(250, pAlvoBruto));
    const hoje = hojeLocalISO();
    const idadeEfetiva = idadeFixa !== null ? idadeFixa : Math.round(numSeguro(idade, 28));
    return {
      objetivo,
      sexo,
      idade: Math.max(16, Math.min(90, idadeEfetiva)),
      ...(nascimentoISO || inicial?.data_nascimento ? { data_nascimento: nascimentoISO ?? inicial?.data_nascimento ?? null } : {}),
      altura_cm: Math.max(125, Math.min(225, Math.round(numSeguro(altura, 175)))),
      peso_atual_kg: Number(pAtual.toFixed(1)),
      peso_alvo_kg: Number(pAlvo.toFixed(1)),
      dias_treino_semana: diasTreino,
      ritmo,
      ciclo_peso_em: inicial?.ciclo_peso_em ?? hoje,
      atualizado_em: new Date().toISOString(),
      ...(inicial?.tutorial_treino_ok ? { tutorial_treino_ok: true } : {}),
      ...(inicial?.tutorial_dieta_ok ? { tutorial_dieta_ok: true } : {}),
    };
  }, [objetivo, sexo, idade, idadeFixa, nascimentoISO, altura, pesoAtual, pesoAlvo, diasTreino, ritmo, inicial]);

  const meta = useMemo(() => calcularMetaCientifica(rascunho), [rascunho]);
  const erroPesoMeta = useMemo(() => validarPesoMeta(rascunho), [rascunho]);
  const projecao = useMemo(() => calcularProjecaoPeso(rascunho, meta), [rascunho, meta]);
  const pedePesoAlvo = objetivo === "emagrecer" || objetivo === "ganhar_massa";

  return (
    <div className="flex flex-col gap-3" data-dieta-setup-meta>
      <Cartao brilho className="flex flex-col gap-2 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-[14.5px] font-bold text-texto">
            <Calculator aria-hidden className="h-4 w-4 text-verde-3" />
            {titulo}
          </span>
          {etiquetaPasso && <Chip tom="n">{etiquetaPasso}</Chip>}
        </div>
        <p className="text-[12.5px] leading-relaxed text-texto-2">
          {subtitulo}
        </p>
      </Cartao>

      <section className="flex flex-col gap-2">
        <span className="px-1 text-[12.5px] font-semibold text-texto-2">Qual é o seu objetivo?</span>
        <div className="grid grid-cols-2 gap-2">
          {OBJETIVOS_NUTRI.map((o) => {
            const ativo = objetivo === o.id;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => trocarObjetivo(o.id)}
                data-setup-objetivo={o.id}
                aria-pressed={ativo}
                className={`pq-cartao flex flex-col gap-0.5 px-3 py-2.5 text-left transition-colors ${
                  ativo ? "border-verde/60 bg-verde/10" : ""
                }`}
              >
                <span className="flex items-center justify-between gap-1">
                  <b className="text-[13px] font-semibold text-texto">{o.rotulo}</b>
                  {ativo && <Target aria-hidden className="h-3.5 w-3.5 text-verde-3" />}
                </span>
                <span className="text-[11px] leading-snug text-texto-3">{o.dica}</span>
              </button>
            );
          })}
        </div>
      </section>

      <Cartao className="flex flex-col gap-3 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-texto-2">Dados pessoais</span>
          <Segmentado<SexoBiologico>
            rotulo="Sexo biológico"
            valor={sexo}
            aoMudar={setSexo}
            opcoes={[
              { valor: "masculino", rotulo: "Homem" },
              { valor: "feminino", rotulo: "Mulher" },
            ]}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {nascimentoBR && idadeFixa !== null ? (
            <div
              className="flex flex-col justify-center rounded-xl border border-linha bg-superficie/70 px-3 py-2 opacity-90"
              data-campo="setup-idade-bloqueada"
              aria-label={`Data de nascimento ${nascimentoBR}, ${idadeFixa} anos, campo bloqueado`}
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-texto-3">
                <Lock aria-hidden className="h-3 w-3" /> Nascimento
              </span>
              <b className="mt-0.5 text-[13.5px] font-semibold tabular-nums text-texto">{nascimentoBR}</b>
              <span className="text-[11px] font-medium text-texto-2">{idadeFixa} anos</span>
            </div>
          ) : (
            <CampoNumero rotulo="Idade (anos)" valor={idade} aoMudar={setIdade} min={16} max={90} dataTest="setup-idade" />
          )}
          <CampoNumero rotulo="Altura (cm)" valor={altura} aoMudar={setAltura} min={125} max={225} dataTest="setup-altura" />
          <CampoNumero rotulo="Peso atual (kg)" valor={pesoAtual} aoMudar={setPesoAtual} min={35} max={250} passo="0.1" dataTest="setup-peso-atual" />
          {pedePesoAlvo ? (
            <CampoNumero rotulo="Peso meta (kg)" valor={pesoAlvo} aoMudar={setPesoAlvo} min={35} max={250} passo="0.1" dataTest="setup-peso-alvo" />
          ) : (
            <div className="flex flex-col justify-center rounded-xl border border-linha bg-superficie px-3 py-2">
              <span className="text-[11px] text-texto-3">Peso meta</span>
              <b className="text-[13.5px] font-semibold text-texto">Manter {rascunho.peso_atual_kg} kg</b>
            </div>
          )}
        </div>

        {erroPesoMeta && (
          <div className="flex items-start gap-2 rounded-xl border border-rosa/40 bg-rosa/10 px-3 py-2 text-[11.5px] text-rosa-3" data-setup-erro-peso-meta>
            <AlertTriangle aria-hidden className="mt-0.5 h-3.5 w-3.5 flex-none" />
            <span>{erroPesoMeta}</span>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-texto-2">Quantos dias você treina por semana?</span>
            <Chip tom="t">{diasTreino}×/SEM</Chip>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDiasTreino(d)}
                data-setup-dias={d}
                aria-pressed={diasTreino === d}
                className={`h-9 rounded-xl border text-[12.5px] font-bold transition-colors ${
                  diasTreino === d
                    ? "border-violeta-2/70 bg-violeta/25 text-texto"
                    : "border-linha bg-superficie text-texto-3"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        {pedePesoAlvo && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-texto-2">Ritmo desejado</span>
            <div className="grid grid-cols-3 gap-1.5">
              {RITMOS_META.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRitmo(r.id)}
                  data-setup-ritmo={r.id}
                  aria-pressed={ritmo === r.id}
                  className={`rounded-xl border px-2 py-2 text-center transition-colors ${
                    ritmo === r.id
                      ? "border-verde/60 bg-verde/15 text-verde-3"
                      : "border-linha bg-superficie text-texto-2"
                  }`}
                >
                  <b className="block text-[12px] font-bold">{r.rotulo}</b>
                  <span className="block text-[10px] text-texto-3">{r.dica}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Cartao>

      <Cartao brilho className="flex flex-col gap-2.5 px-4 py-3.5" data-setup-previa-meta>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-texto-2">
            <Flame aria-hidden className="h-4 w-4 text-verde-3" /> Meta diária calculada
          </span>
          <b className="text-[19px] font-bold tabular-nums text-verde-3" data-meta-kcal={meta.kcal_meta}>
            {meta.kcal_meta} kcal
          </b>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-linha bg-superficie px-2 py-2">
            <span className="block text-[10.5px] text-texto-3">Proteína</span>
            <b className="text-[14px] font-bold tabular-nums text-ciano-3">{meta.proteina_g} g</b>
          </div>
          <div className="rounded-xl border border-linha bg-superficie px-2 py-2">
            <span className="block text-[10.5px] text-texto-3">Carboidrato</span>
            <b className="text-[14px] font-bold tabular-nums text-verde-3">{meta.carboidrato_g} g</b>
          </div>
          <div className="rounded-xl border border-linha bg-superficie px-2 py-2">
            <span className="block text-[10.5px] text-texto-3">Gordura</span>
            <b className="text-[14px] font-bold tabular-nums text-ambar-3">{meta.gordura_g} g</b>
          </div>
        </div>
        {projecao ? (
          <div className="flex items-start gap-2 rounded-xl border border-verde/25 bg-verde/10 px-3 py-2 text-[11.5px] leading-relaxed text-forte" data-setup-projecao>
            <CalendarClock aria-hidden className="mt-0.5 h-4 w-4 flex-none text-verde-3" />
            <span>{projecao.frase}</span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-texto-2">
          <span>
            {projecao
              ? `Meta: ${rascunho.peso_atual_kg} → ${rascunho.peso_alvo_kg} kg (~${projecao.semanas_estimadas} sem)`
              : `Gasto diário estimado: ${meta.get_kcal} kcal`}
          </span>
          <span className="inline-flex items-center gap-1 text-ciano-3">
            <Droplets aria-hidden className="h-3.5 w-3.5" /> {(meta.agua_ml / 1000).toFixed(1)} L água/dia
          </span>
        </div>
        {meta.aviso_piso && <p className="text-[11px] leading-relaxed text-ambar-3">{meta.aviso_piso}</p>}
      </Cartao>

      <div className="flex flex-wrap gap-2">
        {aoCancelar && (
          <Botao variante="g" disabled={salvando} onClick={aoCancelar}>
            Voltar
          </Botao>
        )}
        {aoSalvarSoObjetivo && (
          <Botao
            variante="g"
            disabled={salvando || !!erroPesoMeta}
            onClick={() => aoSalvarSoObjetivo(rascunho)}
            data-setup-salvar-so-objetivo
          >
            {textoBotaoSecundario}
          </Botao>
        )}
        <Botao
          variante="w"
          icone={ArrowRight}
          className="flex-1"
          disabled={salvando || !!erroPesoMeta}
          onClick={() => aoContinuar(rascunho)}
          data-setup-avancar
        >
          {salvando ? "Salvando…" : textoBotao}
        </Botao>
      </div>
    </div>
  );
}

function CampoNumero({
  rotulo,
  valor,
  aoMudar,
  min,
  max,
  passo = "1",
  dataTest,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  min: number;
  max: number;
  passo?: string;
  dataTest: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-texto-3">{rotulo}</span>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={passo}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        data-campo={dataTest}
        className="h-10 w-full rounded-xl border border-linha-2 bg-superficie px-3 text-[14px] font-semibold tabular-nums text-texto outline-none focus:border-verde/60"
      />
    </label>
  );
}
