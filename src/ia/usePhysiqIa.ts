import { useCallback, useEffect, useState } from "react";
import { useSessao } from "@/nucleo/sessao";
import { aceitarOptInIa, adiarPesoMensalHoje, lerEstadoIa, salvarPesoMensalIa } from "./api";
import { podeUsarPhysiqIa } from "./regras";
import type { EstadoPhysiqIa } from "./tipos";

const EVENTO_IA = "physiq:ia-estado-atualizado";
let cacheEstado: { uid: string; estado: EstadoPhysiqIa } | null = null;

export function atualizarCacheEstadoIa(uid: string, estado: EstadoPhysiqIa): void {
  cacheEstado = { uid, estado };
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENTO_IA));
  }
}

export function usePhysiqIa() {
  const { usuario, situacao } = useSessao();
  const uid = usuario?.id ?? null;
  const elegivelPlano = podeUsarPhysiqIa(situacao);

  const [estado, setEstado] = useState<EstadoPhysiqIa | null>(() =>
    uid && cacheEstado?.uid === uid ? cacheEstado.estado : null,
  );
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    if (!uid || !elegivelPlano) return null;
    setCarregando(true);
    setErro(null);
    try {
      const r = await lerEstadoIa();
      atualizarCacheEstadoIa(uid, r);
      setEstado(r);
      return r;
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar dados da Physiq IA.");
      return null;
    } finally {
      setCarregando(false);
    }
  }, [uid, elegivelPlano]);

  useEffect(() => {
    if (!uid || !elegivelPlano) {
      setEstado(null);
      return;
    }
    const ouvir = () => {
      if (cacheEstado?.uid === uid) setEstado(cacheEstado.estado);
    };
    window.addEventListener(EVENTO_IA, ouvir);
    if (!cacheEstado || cacheEstado.uid !== uid) {
      void recarregar();
    } else {
      setEstado(cacheEstado.estado);
    }
    return () => window.removeEventListener(EVENTO_IA, ouvir);
  }, [uid, elegivelPlano, recarregar]);

  const registrarPeso = useCallback(
    async (pesoKg: number) => {
      if (!uid) return null;
      const novo = await salvarPesoMensalIa(pesoKg);
      atualizarCacheEstadoIa(uid, novo);
      setEstado(novo);
      return novo;
    },
    [uid],
  );

  const adiarPesoHoje = useCallback(async () => {
    if (!uid) return;
    await adiarPesoMensalHoje();
    if (estado) {
      const atualizado: EstadoPhysiqIa = { ...estado, mostrar_popup_peso: false };
      atualizarCacheEstadoIa(uid, atualizado);
      setEstado(atualizado);
    }
  }, [uid, estado]);

  const confirmarOptIn = useCallback(async () => {
    if (!uid) return;
    const r = await aceitarOptInIa();
    if (estado) {
      const atualizado: EstadoPhysiqIa = {
        ...estado,
        ciclo: { ...estado.ciclo, opt_in_ia_em: r.opt_in_ia_em },
      };
      atualizarCacheEstadoIa(uid, atualizado);
      setEstado(atualizado);
    } else {
      await recarregar();
    }
  }, [uid, estado, recarregar]);

  return {
    uid,
    elegivelPlano,
    estado,
    carregando,
    erro,
    recarregar,
    registrarPeso,
    adiarPesoHoje,
    confirmarOptIn,
  };
}
