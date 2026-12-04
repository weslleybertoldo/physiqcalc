import { useEffect, useState } from "react";
import { lerMeuAcessoTreino } from "@/acessos/api";
import { useSessao } from "@/nucleo/sessao";
import { ehProfissional, matriculaDoApp } from "@/nucleo/situacao";

const chaveCache = (uid: string) => `physiq_acesso_add_ex_${uid}`;

function lerCache(uid: string | null): boolean {
  if (!uid || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(chaveCache(uid)) === "1";
  } catch {
    return false;
  }
}

function gravarCache(uid: string, valor: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(chaveCache(uid), valor ? "1" : "0");
  } catch {
    /* noop */
  }
}

/**
 * Informa se o usuário logado pode usar "Adicionar novo exercício" no menu do treino:
 * - Profissional/master ou aluno sem personal (conta do app): sempre liberado.
 * - Aluno de personal: liberado apenas quando o personal marcou "Liberado" em Painel › Aluno › Acessos › "Treino — adicionar exercício".
 */
export function usePodeAdicionarExercicio(): boolean {
  const { usuario, situacao } = useSessao();
  const uid = usuario?.id ?? null;
  const sempreLiberado = ehProfissional(situacao) || Boolean(matriculaDoApp(situacao));
  const [liberadoPersonal, setLiberadoPersonal] = useState<boolean>(() => lerCache(uid));

  useEffect(() => {
    if (!uid || sempreLiberado) return;
    setLiberadoPersonal(lerCache(uid));
    let ativo = true;
    lerMeuAcessoTreino()
      .then((r) => {
        if (!ativo) return;
        const ok = r.adicionar_exercicio === true;
        setLiberadoPersonal(ok);
        gravarCache(uid, ok);
      })
      .catch(() => {
        /* offline: mantém cache local */
      });
    return () => {
      ativo = false;
    };
  }, [uid, sempreLiberado]);

  return sempreLiberado || liberadoPersonal;
}
