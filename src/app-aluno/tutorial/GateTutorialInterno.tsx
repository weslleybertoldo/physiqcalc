// Physiq — Corpo sob demanda (lazy) do GateTutorialPrimeiroLogin.
// Fica fora da entrada principal para não puxar @powersync/react nem PersonalizadorTreino no bundle inicial (guarda checar-chunks).
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { usePowerSync } from "@powersync/react";
import { meuPerfilAluno } from "@/app-aluno/perfil/pecas/api";
import { semanaDoAluno, treinoEscolhido } from "@/app-aluno/sozinho/aplicarTreino";
import { lerDietaInterativaNuvem } from "@/dieta-interativa/nuvem";
import { lerEstadoDieta, mesclarEstadosDieta, salvarEstadoDieta } from "@/dieta-interativa/persistencia";
import type { EstadoDietaInterativa } from "@/dieta-interativa/tipos";
import { useAuth } from "@/hooks/useAuth";
import { lerNascimentoLocal, normalizarNascimentoISO, salvarNascimentoLocal } from "@/lib/nascimento";
import { useSessao } from "@/nucleo/sessao";
import { matriculaDoApp } from "@/nucleo/situacao";
import { EstadoCarregando } from "@/ui/premium/Estados";
import {
  decidirEtapaInicial,
  lerModulosConcluidos,
  marcarModulosConcluidos,
  objetivoDoAppParaNutri,
  type DecisaoTutorial,
} from "./regras";
import { TutorialPrimeiroLogin } from "./TutorialPrimeiroLogin";

interface EstadoResolvido {
  decisao: DecisaoTutorial;
  estadoDieta: EstadoDietaInterativa;
  temTreino: boolean;
  temDieta: boolean;
  modoUpgrade: boolean;
}

export default function GateTutorialInterno({
  principalUserId,
  comTreino,
  comAlimentacao,
  aoLiberar,
  children,
}: {
  principalUserId: string;
  comTreino: boolean;
  comAlimentacao: boolean;
  aoLiberar: () => void;
  children: ReactNode;
}) {
  const { situacao, usuario, treino } = useSessao();
  const { user: treinoUser } = useAuth();
  const db = usePowerSync();
  const navigate = useNavigate();

  const treinoUserId = treinoUser?.id ?? null;
  const chaveContexto = `${principalUserId}|${comTreino ? 1 : 0}|${comAlimentacao ? 1 : 0}`;
  const [contextoVerificado, setContextoVerificado] = useState(chaveContexto);
  const [resolvido, setResolvido] = useState<EstadoResolvido | null>(null);
  const [dataNascimento, setDataNascimento] = useState<string | null>(() => lerNascimentoLocal(principalUserId));

  if (chaveContexto !== contextoVerificado) {
    setContextoVerificado(chaveContexto);
    setResolvido(null);
  }

  // Busca data de nascimento já cadastrada em paralelo, sem bloquear a abertura do tutorial
  useEffect(() => {
    let cancelado = false;
    setDataNascimento(lerNascimentoLocal(principalUserId));
    void meuPerfilAluno()
      .then((perfilAluno) => {
        if (cancelado) return;
        const nascSrv = normalizarNascimentoISO(perfilAluno?.nascimento);
        if (nascSrv) {
          salvarNascimentoLocal(principalUserId, nascSrv);
          setDataNascimento(nascSrv);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelado = true;
    };
  }, [principalUserId]);

  const concluidoLocal = lerModulosConcluidos(principalUserId);
  const concluidoTreino = concluidoLocal.treino;
  const concluidoNutricao = concluidoLocal.nutricao;
  const aguardandoSessaoTreino =
    comTreino && !!situacao?.precisa_treino && treino.estado === "trocando" && !treinoUserId;

  useEffect(() => {
    if (aguardandoSessaoTreino) return;
    let cancelado = false;

    void (async () => {
      const local = lerEstadoDieta(principalUserId);
      const [resNuvem, semana] = await Promise.all([
        lerDietaInterativaNuvem().catch(() => ({ ok: false as const, motivo: "erro" as const })),
        comTreino && treinoUserId
          ? semanaDoAluno(db, treinoUserId).catch(() => ({ dias: 0, proprios: 0 }))
          : Promise.resolve({ dias: 0, proprios: 0 }),
      ]);
      if (cancelado) return;

      let dietaFinal = local;
      if (resNuvem.ok) {
        const mescla = mesclarEstadosDieta(local, resNuvem.estado);
        dietaFinal = mescla.estado;
        if (mescla.mudouLocal) salvarEstadoDieta(principalUserId, mescla.estado);
      }

      const temPerfil = Boolean(dietaFinal.perfil);
      const temDieta = Boolean(
        dietaFinal.perfil?.tutorial_dieta_ok ||
          dietaFinal.modelo_escolhido ||
          dietaFinal.cardapio_padrao ||
          Object.keys(dietaFinal.dias).length > 0,
      );
      const temTreino = Boolean(
        dietaFinal.perfil?.tutorial_treino_ok ||
          semana.dias > 0 ||
          semana.proprios > 0 ||
          treinoEscolhido(treinoUserId) !== null,
      );

      const proxima = decidirEtapaInicial({
        comTreino,
        comAlimentacao,
        concluidoLocal: { treino: concluidoTreino, nutricao: concluidoNutricao },
        temPerfil,
        temTreino,
        temDieta,
      });

      if (proxima === "concluido") {
        marcarModulosConcluidos(principalUserId, { treino: comTreino, nutricao: comAlimentacao });
        aoLiberar();
      }

      const modoUpgrade =
        proxima !== "concluido" &&
        proxima !== "dados" &&
        temPerfil &&
        ((proxima === "dieta" && temTreino) || (proxima === "treino" && temDieta));

      setResolvido({
        decisao: proxima,
        estadoDieta: dietaFinal,
        temTreino,
        temDieta,
        modoUpgrade,
      });
    })();

    return () => {
      cancelado = true;
    };
  }, [principalUserId, aguardandoSessaoTreino, treinoUserId, db, comTreino, comAlimentacao, concluidoTreino, concluidoNutricao, aoLiberar]);

  if (!resolvido) {
    return (
      <div
        data-tutorial-carregando
        className="fixed inset-0 z-[45] flex flex-col justify-center bg-fundo px-4 sm:px-8"
      >
        <div className="mx-auto w-full max-w-3xl">
          <EstadoCarregando linhas={4} rotulo="Preparando seus primeiros passos" />
        </div>
      </div>
    );
  }

  if (resolvido.decisao === "concluido") {
    return <>{children}</>;
  }

  const doApp = matriculaDoApp(situacao);
  const objetivoInicial = objetivoDoAppParaNutri(doApp?.objetivo_app);
  const primeiroNome = (situacao?.nome || usuario?.email?.split("@")[0] || "").trim().split(/\s+/)[0] ?? "";

  return (
    <TutorialPrimeiroLogin
      userId={principalUserId}
      primeiroNome={primeiroNome}
      comTreino={comTreino}
      comAlimentacao={comAlimentacao}
      modoUpgrade={resolvido.modoUpgrade}
      jaTemTreino={resolvido.temTreino}
      jaTemDieta={resolvido.temDieta}
      objetivoInicial={objetivoInicial}
      dataNascimento={resolvido.estadoDieta.perfil?.data_nascimento ?? dataNascimento}
      etapaInicial={resolvido.decisao}
      estadoDietaInicial={resolvido.estadoDieta}
      aoFinalizar={(destino) => {
        aoLiberar();
        setResolvido((r) => (r ? { ...r, decisao: "concluido" } : r));
        navigate(destino, { replace: true });
      }}
    />
  );
}
