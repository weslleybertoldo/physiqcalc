import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { objetivoDoAppParaNutri } from "@/app-aluno/tutorial/regras";
import { lerDietaInterativaNuvem, salvarDietaInterativaNuvem } from "@/dieta-interativa/nuvem";
import { hojeLocalISO, lerEstadoDieta, mesclarEstadosDieta, salvarEstadoDieta } from "@/dieta-interativa/persistencia";
import type { EstadoDietaInterativa, PerfilNutri, SexoBiologico } from "@/dieta-interativa/tipos";
import {
  calcularIdadeNascimento,
  lerNascimentoLocal,
  normalizarNascimentoISO,
  salvarNascimentoLocal,
} from "@/lib/nascimento";
import { useSessao } from "@/nucleo/sessao";
import { matriculaDoApp } from "@/nucleo/situacao";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Segmentado } from "@/ui/premium/Segmentado";

function numSeguro(valor: string, padrao: number): number {
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

/**
 * Seção enxuta "Dados pessoais" dentro de Perfil › Conta:
 * apenas Sexo, Data de nascimento (editável, com idade calculada ao lado), Altura e Peso atual —
 * preservando Objetivo, Peso meta e Frequência nos fluxos próprios de Dieta e Treino (sem redundância).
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
  const { situacao } = useSessao();
  const doApp = matriculaDoApp(situacao);

  const [estadoDieta, setEstadoDieta] = useState<EstadoDietaInterativa>(() => lerEstadoDieta(uid));
  const perfilBase = estadoDieta.perfil;

  const nascimentoInicial =
    normalizarNascimentoISO(perfilBase?.data_nascimento) ??
    normalizarNascimentoISO(nascimentoServidor) ??
    lerNascimentoLocal(uid) ??
    "";

  const [sexo, setSexo] = useState<SexoBiologico>(perfilBase?.sexo ?? "masculino");
  const [nascimento, setNascimento] = useState<string>(nascimentoInicial);
  const [erroNascimento, setErroNascimento] = useState<string>("");
  const [altura, setAltura] = useState<string>(String(perfilBase?.altura_cm ?? 175));
  const [pesoAtual, setPesoAtual] = useState<string>(String(perfilBase?.peso_atual_kg ?? 80));
  const [salvando, setSalvando] = useState(false);
  const [editou, setEditou] = useState(false);

  // Quando o nascimento do servidor chega após a montagem, preenche se ainda estiver vazio e sem edição
  useEffect(() => {
    const srv = normalizarNascimentoISO(nascimentoServidor);
    if (!srv) return;
    if (uid && !lerNascimentoLocal(uid)) salvarNascimentoLocal(uid, srv);
    if (!editou && !nascimento) {
      setNascimento(srv);
    }
  }, [nascimentoServidor, uid, editou, nascimento]);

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
          setSexo(p.sexo);
          const nascPerfil = normalizarNascimentoISO(p.data_nascimento);
          if (nascPerfil) setNascimento(nascPerfil);
          setAltura(String(p.altura_cm));
          setPesoAtual(String(p.peso_atual_kg));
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

  const idadeCalculada = calcularIdadeNascimento(nascimento);

  const salvarDados = async (e: FormEvent) => {
    e.preventDefault();
    setErroNascimento("");

    const nascLimpo = nascimento.trim();
    let nascValido: string | null = null;
    let idadeEfetiva = perfilBase?.idade ?? 28;

    if (nascLimpo) {
      nascValido = normalizarNascimentoISO(nascLimpo);
      const calc = calcularIdadeNascimento(nascValido);
      if (!nascValido || calc === null) {
        setErroNascimento("Informe uma data de nascimento válida.");
        return;
      }
      if (calc < 16) {
        setErroNascimento("O Physiq é indicado para maiores de 16 anos.");
        return;
      }
      idadeEfetiva = calc;
    }

    setSalvando(true);
    try {
      const agora = new Date().toISOString();
      const pAtual = Number(Math.max(35, Math.min(250, numSeguro(pesoAtual, 80))).toFixed(1));
      const objetivoPreservado = perfilBase?.objetivo ?? objetivoDoAppParaNutri(doApp?.objetivo_app ?? objetivoPerfil) ?? "manter";
      const pesoAlvoPreservado =
        objetivoPreservado === "manter" || objetivoPreservado === "recomposicao"
          ? pAtual
          : (perfilBase?.peso_alvo_kg ?? (objetivoPreservado === "ganhar_massa" ? Math.min(250, pAtual + 5) : Math.max(35, pAtual - 5)));

      const perfilAtualizado: PerfilNutri = {
        objetivo: objetivoPreservado,
        sexo,
        idade: Math.max(16, Math.min(90, idadeEfetiva)),
        ...(nascValido ? { data_nascimento: nascValido } : {}),
        altura_cm: Math.max(125, Math.min(225, Math.round(numSeguro(altura, 175)))),
        peso_atual_kg: pAtual,
        peso_alvo_kg: Number(pesoAlvoPreservado.toFixed(1)),
        dias_treino_semana: perfilBase?.dias_treino_semana ?? 4,
        ritmo: perfilBase?.ritmo ?? "moderado",
        ciclo_peso_em: perfilBase?.ciclo_peso_em ?? hojeLocalISO(),
        atualizado_em: agora,
        ...(perfilBase?.tutorial_treino_ok ? { tutorial_treino_ok: true } : {}),
        ...(perfilBase?.tutorial_dieta_ok ? { tutorial_dieta_ok: true } : {}),
      };

      const proximo: EstadoDietaInterativa = {
        ...estadoDieta,
        perfil: perfilAtualizado,
        atualizado_em: agora,
      };
      const salvoLocal = salvarEstadoDieta(uid, proximo);
      setEstadoDieta(salvoLocal);
      if (nascValido) salvarNascimentoLocal(uid, nascValido);

      const resNuvem = await salvarDietaInterativaNuvem(salvoLocal).catch(() => ({ ok: false as const }));
      if (resNuvem.ok && "atualizado_em" in resNuvem && resNuvem.atualizado_em) {
        const comTs = salvarEstadoDieta(uid, { ...salvoLocal, atualizado_em: resNuvem.atualizado_em });
        setEstadoDieta(comTs);
      }

      setEditou(false);
      toast.success(resNuvem.ok ? "Dados salvos." : "Dados salvos neste aparelho.");
    } catch {
      toast.error("Não foi possível salvar seus dados agora.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Cartao className="flex flex-col gap-3.5 px-4 py-4" data-secao="conta-dados-fisicos">
      <div>
        <h2 className="font-body text-[15px] font-semibold normal-case tracking-[-0.01em] text-texto">
          Dados pessoais
        </h2>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-texto-2">
          Usados nos cálculos do seu treino e das suas metas.
        </p>
      </div>

      <form onSubmit={salvarDados} className="flex flex-col gap-3" data-form-dados-fisicos>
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
          <label className="col-span-2 flex flex-col gap-1">
            <span className="flex items-center justify-between text-[11px] font-medium text-texto-3">
              <span>Data de nascimento</span>
              {idadeCalculada !== null && (
                <span className="font-semibold text-texto-2" data-conta-idade-calculada>
                  {idadeCalculada} anos
                </span>
              )}
            </span>
            <input
              type="date"
              value={nascimento}
              onChange={(e) => {
                setEditou(true);
                setErroNascimento("");
                setNascimento(e.target.value);
              }}
              data-conta-nascimento
              className="h-10 w-full rounded-xl border border-linha-2 bg-superficie px-3 text-[14px] font-semibold tabular-nums text-texto outline-none focus:border-verde/60"
            />
            {erroNascimento && (
              <span className="text-[11.5px] text-rosa-3" data-conta-nascimento-erro>
                {erroNascimento}
              </span>
            )}
          </label>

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
        </div>

        <Botao type="submit" variante="w" disabled={salvando} data-conta-salvar-dados>
          {salvando ? "Salvando…" : "Salvar dados"}
        </Botao>
      </form>
    </Cartao>
  );
}
