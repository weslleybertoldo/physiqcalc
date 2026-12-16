// Physiq — Trava obrigatória do tutorial de 1º login (e de upgrade de plano) para alunos sem profissional.
// - Só Treino → Dados → Treino
// - Só Alimentação → Dados → Alimentação
// - Treino + Alimentação → Dados → Treino → Alimentação
// - Upgrade de plano → abre somente o módulo que ficou faltando.
import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { usePowerSync } from "@powersync/react";
import { semanaDoAluno, treinoEscolhido } from "@/app-aluno/sozinho/aplicarTreino";
import { lerDietaInterativaNuvem } from "@/dieta-interativa/nuvem";
import { lerEstadoDieta, mesclarEstadosDieta, salvarEstadoDieta } from "@/dieta-interativa/persistencia";
import type { EstadoDietaInterativa } from "@/dieta-interativa/tipos";
import { useAuth } from "@/hooks/useAuth";
import { ehRotaDeExclusao } from "@/lib/pedidoExclusao";
import { useSessao } from "@/nucleo/sessao";
import { matriculaDoApp } from "@/nucleo/situacao";
import { EstadoCarregando } from "@/ui/premium/Estados";
import {
  decidirEtapaInicial,
  devePassarPeloTutorial,
  jaConcluiuModulosAtuais,
  lerModulosConcluidos,
  marcarModulosConcluidos,
  modulosDoTutorial,
  objetivoDoAppParaNutri,
  type DecisaoTutorial,
} from "../tutorial/regras";
import { TutorialPrimeiroLogin } from "../tutorial/TutorialPrimeiroLogin";

interface EstadoResolvido {
  decisao: DecisaoTutorial;
  estadoDieta: EstadoDietaInterativa;
  temTreino: boolean;
  temDieta: boolean;
  modoUpgrade: boolean;
}

export default function GateTutorialPrimeiroLogin({ children }: { children: ReactNode }) {
  const { situacao, usuario, treino } = useSessao();
  const { user: treinoUser } = useAuth();
  const db = usePowerSync();
  const location = useLocation();
  const navigate = useNavigate();

  const principalUserId = usuario?.id ?? situacao?.user_id ?? null;
  const treinoUserId = treinoUser?.id ?? null;
  const elegivel = devePassarPeloTutorial(situacao);
  const { comTreino, comAlimentacao } = modulosDoTutorial(situacao);
  const chaveContexto = `${principalUserId ?? ""}|${comTreino ? 1 : 0}|${comAlimentacao ? 1 : 0}`;

  const rotaExclusao =
    ehRotaDeExclusao(location.pathname + location.search) ||
    (location.pathname === "/perfil" && location.search.includes("excluir=1"));

  const [concluidoSessao, setConcluidoSessao] = useState(false);
  const [contextoVerificado, setContextoVerificado] = useState(chaveContexto);
  const [resolvido, setResolvido] = useState<EstadoResolvido | null>(null);

  // Troca de conta ou upgrade de plano (mudança nos módulos) reinicia a verificação.
  if (chaveContexto !== contextoVerificado) {
    setContextoVerificado(chaveContexto);
    setConcluidoSessao(false);
    setResolvido(null);
  }

  const concluidoLocal = lerModulosConcluidos(principalUserId);
  const concluidoTreino = concluidoLocal.treino;
  const concluidoNutricao = concluidoLocal.nutricao;
  const jaConcluiuPlanoAtual = jaConcluiuModulosAtuais({ comTreino, comAlimentacao }, concluidoLocal);
  const precisaVerificar = elegivel && !rotaExclusao && !concluidoSessao && !jaConcluiuPlanoAtual && !!principalUserId;
  const aguardandoSessaoTreino =
    precisaVerificar && comTreino && !!situacao?.precisa_treino && treino.estado === "trocando" && !treinoUserId;

  useEffect(() => {
    if (!precisaVerificar || !principalUserId || aguardandoSessaoTreino) return;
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
        setConcluidoSessao(true);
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
  }, [precisaVerificar, principalUserId, aguardandoSessaoTreino, treinoUserId, db, comTreino, comAlimentacao, concluidoTreino, concluidoNutricao]);

  if (!elegivel || rotaExclusao || concluidoSessao || jaConcluiuPlanoAtual || !principalUserId) {
    return <>{children}</>;
  }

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
      etapaInicial={resolvido.decisao}
      estadoDietaInicial={resolvido.estadoDieta}
      aoFinalizar={(destino) => {
        setConcluidoSessao(true);
        setResolvido((r) => (r ? { ...r, decisao: "concluido" } : r));
        navigate(destino, { replace: true });
      }}
    />
  );
}
