import { useCallback, useEffect, useMemo, useState } from "react";
import { useSessao } from "@/nucleo/sessao";
import {
  abrirConfiguracoesHealthConnect,
  conectarHealthConnect,
  consultarEstadoHealthConnect,
  lerSonoDoHealthConnect,
} from "./healthConnect";
import {
  carregarSonoNuvem,
  gravarLoteHealthConnect,
  gravarSonoNuvem,
  lerSonoLocal,
  podeSincronizarHealthConnectAgora,
  removerSonoNuvem,
} from "./persistencia";
import { calcularResumoSono, dataHojeSP, serieUltimosDias } from "./regras";
import type { EstadoHealthConnect, RegistroSono } from "./tipos";

const EVENTO_SONO = "physiq:sono-atualizado";

function notificarAtualizacao(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENTO_SONO));
  }
}

const HC_INICIAL: EstadoHealthConnect = {
  suportado: false,
  disponivel: false,
  precisaInstalar: false,
  conectado: false,
};

export function useSono(diasHistorico = 30) {
  const { usuario } = useSessao();
  const uid = usuario?.id ?? null;
  const hoje = useMemo(() => dataHojeSP(), []);

  const [registros, setRegistros] = useState<RegistroSono[]>(() => lerSonoLocal(uid));
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [sincronizandoHC, setSincronizandoHC] = useState(false);
  const [healthConnect, setHealthConnect] = useState<EstadoHealthConnect>(HC_INICIAL);
  const [aviso, setAviso] = useState<string | null>(null);

  // Recarrega cache local se o usuário mudar ou outra tela salvar sono
  useEffect(() => {
    setRegistros(lerSonoLocal(uid));
    const aoAtualizar = () => setRegistros(lerSonoLocal(uid));
    window.addEventListener(EVENTO_SONO, aoAtualizar);
    return () => window.removeEventListener(EVENTO_SONO, aoAtualizar);
  }, [uid]);

  // Carrega da nuvem e, se Health Connect conectado no Android, sincroniza automaticamente (throttle 15 min)
  useEffect(() => {
    let ativo = true;
    const iniciar = async () => {
      if (uid) {
        setCarregando(true);
        const daNuvem = await carregarSonoNuvem(uid, diasHistorico);
        if (ativo && daNuvem) setRegistros(daNuvem);
        if (ativo) setCarregando(false);
      }
      const estadoHC = await consultarEstadoHealthConnect();
      if (!ativo) return;
      setHealthConnect(estadoHC);
      if (estadoHC.conectado && podeSincronizarHealthConnectAgora(uid)) {
        setSincronizandoHC(true);
        const itens = await lerSonoDoHealthConnect(14);
        if (ativo && itens.length > 0) {
          const res = await gravarLoteHealthConnect(uid, itens);
          if (ativo) {
            setRegistros(res.registros);
            notificarAtualizacao();
          }
        }
        if (ativo) setSincronizandoHC(false);
      }
    };
    void iniciar();
    return () => {
      ativo = false;
    };
  }, [uid, diasHistorico]);

  const salvarRegistro = useCallback(
    async (entrada: {
      data_noite?: string;
      minutos_dormidos: number;
      qualidade?: 1 | 2 | 3 | 4 | 5 | null;
      passos_dia?: number | null;
    }) => {
      setSalvando(true);
      setAviso(null);
      const dataNoite = entrada.data_noite ?? dataHojeSP();
      // Otimista na tela
      const res = await gravarSonoNuvem(uid, {
        data_noite: dataNoite,
        minutos_dormidos: entrada.minutos_dormidos,
        qualidade: entrada.qualidade ?? null,
        origem: "manual",
        passos_dia: entrada.passos_dia ?? null,
      });
      setRegistros(lerSonoLocal(uid));
      notificarAtualizacao();
      setSalvando(false);
      if (!res.sincronizado && uid) {
        setAviso("Salvo neste aparelho — sincroniza assim que a internet voltar.");
      }
      return res;
    },
    [uid],
  );

  const excluirRegistro = useCallback(
    async (data_noite: string) => {
      await removerSonoNuvem(uid, data_noite);
      setRegistros(lerSonoLocal(uid));
      notificarAtualizacao();
    },
    [uid],
  );

  const sincronizarRelogioAgora = useCallback(async () => {
    setSincronizandoHC(true);
    setAviso(null);
    const itens = await lerSonoDoHealthConnect(14);
    if (itens.length === 0) {
      setSincronizandoHC(false);
      setAviso("Nenhum registro novo de sono encontrado no Health Connect nos últimos 14 dias.");
      return 0;
    }
    const res = await gravarLoteHealthConnect(uid, itens);
    setRegistros(res.registros);
    notificarAtualizacao();
    setSincronizandoHC(false);
    setAviso(`${itens.length} noite(s) sincronizada(s) do Health Connect.`);
    return itens.length;
  }, [uid]);

  const conectarRelogio = useCallback(async () => {
    setAviso(null);
    const r = await conectarHealthConnect();
    const novoEstado = await consultarEstadoHealthConnect();
    setHealthConnect(novoEstado);
    if (r.conectado) {
      await sincronizarRelogioAgora();
    } else if (r.erro) {
      setAviso(r.erro);
    }
    return r.conectado;
  }, [sincronizarRelogioAgora]);

  const registroHoje = useMemo(
    () => registros.find((r) => r.data_noite === hoje) ?? null,
    [registros, hoje],
  );

  const ultimos14 = useMemo(() => serieUltimosDias(registros, 14, hoje), [registros, hoje]);
  const registros14 = useMemo(
    () => ultimos14.map((d) => d.registro).filter((r): r is RegistroSono => r !== null),
    [ultimos14],
  );
  const resumo14 = useMemo(() => calcularResumoSono(registros14), [registros14]);

  return {
    hoje,
    registros,
    registroHoje,
    ultimos14,
    resumo14,
    carregando,
    salvando,
    sincronizandoHC,
    healthConnect,
    aviso,
    salvarRegistro,
    excluirRegistro,
    conectarRelogio,
    sincronizarRelogioAgora,
    abrirConfiguracoesRelogio: abrirConfiguracoesHealthConnect,
  };
}
