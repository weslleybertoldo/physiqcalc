// Physiq — Trava obrigatória do tutorial de 1º login (e de upgrade de plano) para alunos sem profissional.
// Leve na entrada (carregada eager pelo registro de gates): o corpo com PowerSync/Personalizador só baixa sob demanda via lazy().
import { lazy, Suspense, useCallback, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ehRotaDeExclusao } from "@/lib/pedidoExclusao";
import { useSessao } from "@/nucleo/sessao";
import { EstadoCarregando } from "@/ui/premium/Estados";
import {
  devePassarPeloTutorial,
  jaConcluiuModulosAtuais,
  lerModulosConcluidos,
  modulosDoTutorial,
} from "../tutorial/regras";

const GateTutorialInterno = lazy(() => import("../tutorial/GateTutorialInterno"));

function CarregandoTutorial() {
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

export default function GateTutorialPrimeiroLogin({ children }: { children: ReactNode }) {
  const { situacao, usuario } = useSessao();
  const location = useLocation();

  const principalUserId = usuario?.id ?? situacao?.user_id ?? null;
  const elegivel = devePassarPeloTutorial(situacao);
  const { comTreino, comAlimentacao } = modulosDoTutorial(situacao);
  const chaveContexto = `${principalUserId ?? ""}|${comTreino ? 1 : 0}|${comAlimentacao ? 1 : 0}`;

  const rotaExclusao =
    ehRotaDeExclusao(location.pathname + location.search) ||
    (location.pathname === "/perfil" && location.search.includes("excluir=1"));

  const [concluidoSessao, setConcluidoSessao] = useState(false);
  const [contextoVerificado, setContextoVerificado] = useState(chaveContexto);

  if (chaveContexto !== contextoVerificado) {
    setContextoVerificado(chaveContexto);
    setConcluidoSessao(false);
  }

  const liberar = useCallback(() => setConcluidoSessao(true), []);

  const concluidoLocal = lerModulosConcluidos(principalUserId);
  const jaConcluiuPlanoAtual = jaConcluiuModulosAtuais({ comTreino, comAlimentacao }, concluidoLocal);

  if (!elegivel || rotaExclusao || concluidoSessao || jaConcluiuPlanoAtual || !principalUserId) {
    return <>{children}</>;
  }

  return (
    <Suspense fallback={<CarregandoTutorial />}>
      <GateTutorialInterno
        principalUserId={principalUserId}
        comTreino={comTreino}
        comAlimentacao={comAlimentacao}
        aoLiberar={liberar}
      >
        {children}
      </GateTutorialInterno>
    </Suspense>
  );
}
