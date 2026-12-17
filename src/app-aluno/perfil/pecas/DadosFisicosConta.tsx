import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Flame, Lock, Target } from "lucide-react";
import { mudarObjetivo } from "@/app-aluno/sozinho/api";
import { objetivoDoAppParaNutri } from "@/app-aluno/tutorial/regras";
import { calcularMetaCientifica, OBJETIVOS_NUTRI, validarPesoMeta } from "@/dieta-interativa/metaCientifica";
import { lerDietaInterativaNuvem, salvarDietaInterativaNuvem } from "@/dieta-interativa/nuvem";
import { hojeLocalISO, lerEstadoDieta, mesclarEstadosDieta, salvarEstadoDieta } from "@/dieta-interativa/persistencia";
import type { EstadoDietaInterativa, ObjetivoNutri, PerfilNutri, SexoBiologico } from "@/dieta-interativa/tipos";
import { calcularIdadeNascimento, formatarNascimentoBR, lerNascimentoLocal, normalizarNascimentoISO, salvarNascimentoLocal } from "@/lib/nascimento";
import { useSessao } from "@/nucleo/sessao";
import { matriculaDoApp } from "@/nucleo/situacao";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import { Segmentado } from "@/ui/premium/Segmentado";
import { toast } from "sonner";

function numSeguro(valor: string, padrao: number): number {
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

function objetivoParaApp(o: ObjetivoNutri): "emagrecer" | "manter" | "ganhar_massa" {
  if (o === "ganhar_massa") return "ganhar_massa";
  if (o === "emagrecer") return "emagrecer";
  return "manter";
}

/**
 * Seção "Dados físicos e objetivo" dentro de Perfil › Conta.
 * Mostra (e permite editar) data de nascimento/idade, sexo, altura, peso atual, peso meta, objetivo e frequência
 * de treino já informados no app, sincronizando com a nuvem (`aluno-dia`) e recalculando metas.
 */
export function DadosFisicosConta({
  uid,
  nascimentoServidor,
  objetivoPerfil,
}: {
  uid: string;
  nascimentoServidor: string | null;
  objetivoPerfil: string | null;
}) {
  const { situacao, recarregarSituacao } = useSessao();
  const qc = useQueryClient();
  const doApp = matriculaDoApp(situacao);

  const nascimentoISO = useMemo(() => {
    const srv = normalizarNascimentoISO(nascimentoServidor);
    if (srv) return srv;
    return lerNascimentoLocal(uid);
  }, [nascimentoServidor, uid]);

  useEffect(() => {
    const srv = normalizarNascimentoISO(nascimentoServidor);
    if (srv && uid) salvarNascimentoLocal(uid, srv);
  }, [nascimentoServidor, uid]);

  const nascimentoBR = formatarNascimentoBR(nascimentoISO);
  const idadeFixa = calcularIdadeNascimento(nascimentoISO);

  const [estadoDieta, setEstadoDieta] = useState<EstadoDietaInterativa>(() => lerEstadoDieta(uid));
  const perfilBase = estadoDieta.perfil;
  const objetivoSugerido = objetivoDoAppParaNutri(doApp?.objetivo_app ?? objetivoPerfil);

  const [objetivo, setObjetivo] = useState<ObjetivoNutri>(perfilBase?.objetivo ?? objetivoSugerido ?? "emagrecer");
  const [sexo, setSexo] = useState<SexoBiologico>(perfilBase?.sexo ?? "masculino");
  const [idade, setIdade] = useState<string>(String(idadeFixa ?? perfilBase?.idade ?? 28));
  const [altura, setAltura] = useState<string>(String(perfilBase?.altura_cm ?? 175));
  const [pesoAtual, setPesoAtual] = useState<string>(String(perfilBase?.peso_atual_kg ?? 80));
  const [pesoAlvo, setPesoAlvo] = useState<string>(
    String(
      perfilBase?.peso_alvo_kg ??
        ((perfilBase?.objetivo ?? objetivoSugerido) === "ganhar_massa"
          ? (perfilBase?.peso_atual_kg ?? 80) + 5
          : (perfilBase?.objetivo ?? objetivoSugerido) === "emagrecer"
            ? Math.max(35, (perfilBase?.peso_atual_kg ?? 80) - 5)
            : (perfilBase?.peso_atual_kg ?? 80)),
    ),
  );
  const [diasTreino, setDiasTreino] = useState<number>(perfilBase?.dias_treino_semana ?? 4);
  const [salvando, setSalvando] = useState(false);
  const [editou, setEditou] = useState(false);

  // Carrega o perfil da nuvem ao abrir a tela (sem sobrescrever caso o usuário já tenha começado a editar)
  useEffect(() => {
    if (!uid) return;
    let cancelado = false;
    void lerDietaInterativaNuvem()
      .then((res) => {
        if (cancelado || !res.ok) return;
        const local = lerEstadoDieta(uid);
        const mescla = mesclarEstadosDieta(local, res.estado);
        if (mescla.mudouLocal) salvarEstadoDieta(uid, mescla.estado);
        setEstadoDieta(mescla.estado);
        const p = mescla.estado.perfil;
        if (p && !editou) {
          setObjetivo(p.objetivo);
          setSexo(p.sexo);
          setIdade(String(idadeFixa ?? p.idade));
          setAltura(String(p.altura_cm));
          setPesoAtual(String(p.peso_atual_kg));
          setPesoAlvo(String(p.peso_alvo_kg));
          setDiasTreino(p.dias_treino_semana);
        }
      })
      .catch(() => {
        /* silencioso se offline ou em teste sem aluno-dia */
      });
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sincroniza uma vez ao abrir ou trocar de usuário
  }, [uid]);

  const trocarObjetivo = (novo: ObjetivoNutri) => {
    setEditou(true);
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
    const idadeEfetiva = idadeFixa !== null ? idadeFixa : Math.round(numSeguro(idade, 28));
    return {
      objetivo,
      sexo,
      idade: Math.max(16, Math.min(90, idadeEfetiva)),
      altura_cm: Math.max(125, Math.min(225, Math.round(numSeguro(altura, 175)))),
      peso_atual_kg: Number(pAtual.toFixed(1)),
      peso_alvo_kg: Number(pAlvo.toFixed(1)),
      dias_treino_semana: diasTreino,
      ritmo: perfilBase?.ritmo ?? "moderado",
      ciclo_peso_em: perfilBase?.ciclo_peso_em ?? hojeLocalISO(),
      atualizado_em: new Date().toISOString(),
      ...(perfilBase?.tutorial_treino_ok ? { tutorial_treino_ok: true } : {}),
      ...(perfilBase?.tutorial_dieta_ok ? { tutorial_dieta_ok: true } : {}),
    };
  }, [objetivo, sexo, idade, idadeFixa, altura, pesoAtual, pesoAlvo, diasTreino, perfilBase]);

  const meta = useMemo(() => calcularMetaCientifica(rascunho), [rascunho]);
  const erroPesoMeta = useMemo(() => validarPesoMeta(rascunho), [rascunho]);
  const pedePesoAlvo = objetivo === "emagrecer" || objetivo === "ganhar_massa";

  const salvarDadosFisicos = async (e: FormEvent) => {
    e.preventDefault();
    if (erroPesoMeta) return;
    setSalvando(true);
    try {
      const agora = new Date().toISOString();
      const proximo: EstadoDietaInterativa = {
        ...estadoDieta,
        perfil: { ...rascunho, atualizado_em: agora },
        atualizado_em: agora,
      };
      const salvoLocal = salvarEstadoDieta(uid, proximo);
      setEstadoDieta(salvoLocal);

      const resNuvem = await salvarDietaInterativaNuvem(salvoLocal).catch(() => ({ ok: false as const }));
      if (resNuvem.ok && "atualizado_em" in resNuvem && resNuvem.atualizado_em) {
        const comTs = salvarEstadoDieta(uid, { ...salvoLocal, atualizado_em: resNuvem.atualizado_em });
        setEstadoDieta(comTs);
      }

      if (doApp) {
        const objApp = objetivoParaApp(rascunho.objetivo);
        if (doApp.objetivo_app !== objApp) {
          await mudarObjetivo(objApp).catch(() => undefined);
          await qc.invalidateQueries({ queryKey: ["perfil-aluno", uid] });
          await recarregarSituacao();
        }
      }

      setEditou(false);
      toast.success(resNuvem.ok ? "Dados salvos e meta atualizada." : "Dados salvos neste aparelho.");
    } catch {
      toast.error("Não foi possível salvar seus dados agora.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Cartao className="flex flex-col gap-3.5 px-4 py-4" data-secao="conta-dados-fisicos">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-body text-[15px] font-semibold normal-case tracking-[-0.01em] text-texto">
            Dados físicos e objetivo
          </h2>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-texto-2">
            Usados nos cálculos do seu treino, calorias e metas diárias.
          </p>
        </div>
      </div>

      <form onSubmit={salvarDadosFisicos} className="flex flex-col gap-3" data-form-dados-fisicos>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-texto-2">Sexo</span>
          <Segmentado<SexoBiologico>
            rotulo="Sexo biológico"
            valor={sexo}
            aoMudar={(v) => {
              setEditou(true);
              setSexo(v);
            }}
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
              data-conta-nascimento
              aria-label={`Data de nascimento ${nascimentoBR}, ${idadeFixa} anos, campo bloqueado`}
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-texto-3">
                <Lock aria-hidden className="h-3 w-3" /> Nascimento
              </span>
              <b className="mt-0.5 text-[13.5px] font-semibold tabular-nums text-texto">{nascimentoBR}</b>
              <span className="text-[11px] font-medium text-texto-2">{idadeFixa} anos</span>
            </div>
          ) : (
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-texto-3">Idade (anos)</span>
              <input
                type="number"
                inputMode="numeric"
                min={16}
                max={90}
                value={idade}
                onChange={(e) => {
                  setEditou(true);
                  setIdade(e.target.value);
                }}
                data-conta-idade
                className="h-10 w-full rounded-xl border border-linha-2 bg-superficie px-3 text-[14px] font-semibold tabular-nums text-texto outline-none focus:border-verde/60"
              />
            </label>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-texto-3">Altura (cm)</span>
            <input
              type="number"
              inputMode="numeric"
              min={125}
              max={225}
              value={altura}
              onChange={(e) => {
                setEditou(true);
                setAltura(e.target.value);
              }}
              data-conta-altura
              className="h-10 w-full rounded-xl border border-linha-2 bg-superficie px-3 text-[14px] font-semibold tabular-nums text-texto outline-none focus:border-verde/60"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-texto-3">Peso atual (kg)</span>
            <input
              type="number"
              inputMode="decimal"
              min={35}
              max={250}
              step="0.1"
              value={pesoAtual}
              onChange={(e) => {
                setEditou(true);
                setPesoAtual(e.target.value);
              }}
              data-conta-peso
              className="h-10 w-full rounded-xl border border-linha-2 bg-superficie px-3 text-[14px] font-semibold tabular-nums text-texto outline-none focus:border-verde/60"
            />
          </label>

          {pedePesoAlvo ? (
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-texto-3">Peso meta (kg)</span>
              <input
                type="number"
                inputMode="decimal"
                min={35}
                max={250}
                step="0.1"
                value={pesoAlvo}
                onChange={(e) => {
                  setEditou(true);
                  setPesoAlvo(e.target.value);
                }}
                data-conta-peso-alvo
                className="h-10 w-full rounded-xl border border-linha-2 bg-superficie px-3 text-[14px] font-semibold tabular-nums text-texto outline-none focus:border-verde/60"
              />
            </label>
          ) : (
            <div className="flex flex-col justify-center rounded-xl border border-linha bg-superficie px-3 py-2">
              <span className="text-[11px] text-texto-3">Peso meta</span>
              <b className="text-[13.5px] font-semibold text-texto">Manter {rascunho.peso_atual_kg} kg</b>
            </div>
          )}
        </div>

        {erroPesoMeta && (
          <div className="flex items-start gap-2 rounded-xl border border-rosa/40 bg-rosa/10 px-3 py-2 text-[11.5px] text-rosa-3" data-conta-erro-peso-meta>
            <AlertTriangle aria-hidden className="mt-0.5 h-3.5 w-3.5 flex-none" />
            <span>{erroPesoMeta}</span>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-texto-2">Objetivo</span>
          <div className="grid grid-cols-2 gap-1.5">
            {OBJETIVOS_NUTRI.map((o) => {
              const ativo = objetivo === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => trocarObjetivo(o.id)}
                  data-conta-objetivo={o.id}
                  aria-pressed={ativo}
                  className={`flex items-center justify-between gap-1 rounded-xl border px-3 py-2 text-left text-[12.5px] font-semibold transition-colors ${
                    ativo ? "border-verde/60 bg-verde/12 text-texto" : "border-linha bg-superficie text-texto-2"
                  }`}
                >
                  <span className="truncate">{o.rotulo}</span>
                  {ativo && <Target aria-hidden className="h-3.5 w-3.5 flex-none text-verde-3" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-texto-2">Treinos por semana</span>
            <Chip tom="t">{diasTreino}×/SEM</Chip>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setEditou(true);
                  setDiasTreino(d);
                }}
                data-conta-dias={d}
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

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-linha bg-superficie/60 px-3 py-2 text-[11.5px]" data-conta-resumo-meta>
          <span className="inline-flex items-center gap-1.5 font-semibold text-texto-2">
            <Flame aria-hidden className="h-3.5 w-3.5 text-verde-3" /> Meta diária
          </span>
          <span className="font-semibold tabular-nums text-texto">
            <b className="text-verde-3">{meta.kcal_meta} kcal</b> · {meta.proteina_g}g P · {meta.carboidrato_g}g C · {meta.gordura_g}g G
          </span>
        </div>

        <Botao type="submit" variante="w" disabled={salvando || !!erroPesoMeta} data-conta-salvar-dados>
          {salvando ? "Salvando…" : "Salvar dados físicos"}
        </Botao>
      </form>
    </Cartao>
  );
}
