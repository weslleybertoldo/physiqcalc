import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlarmClock, Ban, BellRing, CalendarDays, Download, MessageSquarePlus, Moon, Receipt, Settings, Sun, Trash2, Volume2, Watch } from "lucide-react";
import { useResumoFinanceiro } from "@/financeiro/useResumoFinanceiro";
import { lerSomDescanso, nomeDoSom, type SomDescanso } from "@/lib/somDescanso";
import { useSessao } from "@/nucleo/sessao";
import { usePerfilReduzido } from "@/app-aluno/gates/pecas/modoReduzido";
import { meuPerfilAluno, minhaAgenda } from "@/app-aluno/perfil/pecas/api";
import { CartaoAluno } from "@/app-aluno/perfil/pecas/CartaoAluno";
import { aplicarLembreteNoAparelho, lerLembrete } from "@/app-aluno/perfil/pecas/lembrete";
import { AvisoPerfilErro, MeusProfissionais } from "@/app-aluno/perfil/pecas/MeusProfissionais";
import { chipDePagamentos, diaCurto, inicioDaAgenda, linhaDoAluno, proximosAgendamentos, valorDoLembrete } from "@/app-aluno/perfil/pecas/regras";
import { RodapePerfil } from "@/app-aluno/perfil/pecas/RodapePerfil";
import { SheetExcluir } from "@/app-aluno/perfil/pecas/SheetExcluir";
import { SheetExportar } from "@/app-aluno/perfil/pecas/SheetExportar";
import { SheetFeedback } from "@/app-aluno/perfil/pecas/SheetFeedback";
import { SheetLembrete } from "@/app-aluno/perfil/pecas/SheetLembrete";
import { SheetSom } from "@/app-aluno/perfil/pecas/SheetSom";
import { CLASSE_PAGINA_APP, TituloApp } from "@/app-aluno/perfil/pecas/TopoItem";
import { GrupoDoApp } from "@/app-aluno/sozinho/pecas/GrupoDoApp";
import { BotaoIcone } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import { GrupoLista, ItemLista } from "@/ui/premium/Lista";
import { useTema } from "@/ui/tema/useTema";

type Folha = "lembrete" | "som" | "feedback" | "exportar" | "excluir" | null;

/**
 * Aba Perfil do app do aluno (W7 — spec 4.3, tela 5): engrenagem (Conta), card do aluno, Meus profissionais (WhatsApp — P24;
 * sem profissional, o código dele), Agenda, Pagamentos, Lembrete de treino, Som do descanso, Aparência, Exportar meus dados,
 * Excluir minha conta (falha F4 — C88, R11, P19; W2 da loja: /perfil?excluir=1 abre direto), Sair e a versão e, embaixo, a política
 * de privacidade e os termos (W3 da loja). Aluno bloqueado (spec 9): só Sair, Exportar e Excluir (e os links da política).
 * Lembrete, som e aparência ficam no aparelho, com as chaves de hoje; o resto vem do banco principal (online — 9A).
 */
export default function Perfil() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { usuario, situacao } = useSessao();
  const reduzido = usePerfilReduzido();
  const uid = usuario?.id ?? null;
  const modulos = situacao?.modulos_aluno ?? [];
  const temTreino = modulos.includes("treino");
  // W2 da loja: /perfil?excluir=1 (a página /excluir-conta → "Entrar para excluir") abre direto o "Excluir minha conta"
  const [busca, setBusca] = useSearchParams();
  const [folha, setFolha] = useState<Folha>(() => (busca.get("excluir") === "1" ? "excluir" : null));
  useEffect(() => {
    if (!busca.has("excluir")) return;
    const limpa = new URLSearchParams(busca);
    limpa.delete("excluir");
    setBusca(limpa, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na abertura da aba
  }, []);
  const [lembrete, setLembrete] = useState(lerLembrete);
  const [som, setSom] = useState<SomDescanso>(lerSomDescanso);
  const { tema } = useTema();

  const perfil = useQuery({ queryKey: ["perfil-aluno", uid], queryFn: meuPerfilAluno, enabled: Boolean(uid), staleTime: 60_000, retry: 1, networkMode: "online" });
  const agenda = useQuery({
    queryKey: ["agenda-aluno", uid], queryFn: () => minhaAgenda(inicioDaAgenda()), enabled: Boolean(uid) && !reduzido, staleTime: 60_000, retry: 1,
    networkMode: "online",
  });
  const { resumo } = useResumoFinanceiro({ ativo: !reduzido, atrasoMs: 200 });

  // o lembrete de hoje só fica agendado enquanto a TreinosPage está aberta (ela cancela ao sair): no APK, abrir o Perfil
  // reagenda na hora guardada — o aviso continua tocando mesmo se o app for fechado daqui
  useEffect(() => {
    if (temTreino && lembrete.enabled && !reduzido) void aplicarLembreteNoAparelho(lembrete);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na abertura da aba
  }, [temTreino]);

  // hml-17 (H-39): a leitura que falhou sem dado vira aviso com "Tentar de novo" (refaz as 2) — nunca "sem profissional" (o campo
  // do código) nem a Agenda "Nenhuma" (com a API caindo, a aluna com 2 profissionais e consulta marcada lia as 2 coisas, sem aviso)
  const erroPerfil = perfil.isError && !perfil.data;
  const erroAgenda = agenda.isError && !agenda.data;
  const tentarDeNovo = () => {
    void perfil.refetch();
    void agenda.refetch();
  };
  const nome = perfil.data?.nome || situacao?.nome || usuario?.email?.split("@")[0] || "Você";
  const foto = perfil.data?.foto_url ?? situacao?.foto_url ?? null;
  const linha = linhaDoAluno(perfil.data?.aluno_desde, perfil.data?.objetivo);
  const proxima = agenda.data ? proximosAgendamentos(agenda.data, new Date(), 1)[0] ?? null : null;
  const chipPag = chipDePagamentos(resumo);

  return (
    <div data-aba-perfil={reduzido ? "reduzido" : "completo"} className={CLASSE_PAGINA_APP}>
      <div className="mt-1 flex items-center justify-between">
        <TituloApp>Perfil</TituloApp>
        {!reduzido && <BotaoIcone icone={Settings} rotulo="Conta" onClick={() => navigate("/perfil/conta")} data-perfil-conta />}
      </div>

      <CartaoAluno nome={nome} foto={foto} linha={linha} modulos={modulos} carregando={perfil.isLoading} />

      {reduzido ? (
        <Cartao className="flex items-start gap-3 px-3.5 py-3.5" data-perfil-reduzido={reduzido.motivo}>
          <span className="flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[10px] bg-superficie text-rosa-3">
            <Ban aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span className="min-w-0 text-[12.5px] leading-relaxed text-texto-2">
            <b className="block text-[13.5px] font-semibold text-texto">{reduzido.titulo}</b>
            {reduzido.mensagem} Enquanto isso, você pode levar os seus dados ou excluir a conta.
          </span>
        </Cartao>
      ) : (
        <>
          <MeusProfissionais
            profissionais={perfil.data?.profissionais ?? null}
            carregando={perfil.isLoading}
            erro={erroPerfil ? { titulo: erroAgenda ? "Não deu para carregar os seus profissionais e a sua agenda" : "Não deu para carregar os seus profissionais", aoTentar: tentarDeNovo } : null}
            aoVincular={() => {
              void qc.invalidateQueries({ queryKey: ["perfil-aluno", uid] });
              void qc.invalidateQueries({ queryKey: ["agenda-aluno", uid] });
              void qc.invalidateQueries({ queryKey: ["plano-app"] });
            }}
          />
          {/* hml-17: só a agenda falhou (os profissionais vieram) — o mesmo aviso, só dela */}
          {!erroPerfil && erroAgenda && (
            <Cartao className="px-3.5 py-0.5">
              <AvisoPerfilErro titulo="Não deu para carregar a sua agenda" aoTentar={tentarDeNovo} />
            </Cartao>
          )}
          {/* W7b: aluno sem profissional — Meu plano, Treinos prontos e (Treino + Alimentação) os pratos prontos */}
          <GrupoDoApp />
          <GrupoLista>
            <ItemLista icone={CalendarDays} rotulo="Agenda" para="/perfil/agenda"
              valor={
                <span data-perfil-agenda-valor data-agenda-erro={erroAgenda || undefined}>
                  {agenda.isLoading ? "…" : erroAgenda ? "—" : proxima ? diaCurto(proxima.inicio) : "Nenhuma"}
                </span>
              } />
            <ItemLista icone={Receipt} rotulo="Pagamentos" para="/perfil/pagamentos"
              valor={chipPag ? <Chip tom={chipPag.tom} data-perfil-pagamentos-chip>{chipPag.texto}</Chip> : undefined} />
            {/* W-A P3 (spec §4.3, §2.2-15): as rotinas (creatina, remédio…) e os lembretes — todo aluno */}
            <ItemLista icone={AlarmClock} rotulo="Rotinas e lembretes" para="/perfil/rotinas" />
            <ItemLista icone={Watch} rotulo="Sono e relógio" para="/perfil/sono" />
            {temTreino && (
              <ItemLista icone={BellRing} rotulo="Lembrete de treino" aoTocar={() => setFolha("lembrete")}
                valor={<span data-perfil-lembrete-valor>{valorDoLembrete(lembrete)}</span>} />
            )}
            {temTreino && (
              <ItemLista icone={Volume2} rotulo="Som do descanso" aoTocar={() => setFolha("som")} valor={<span data-perfil-som-valor>{nomeDoSom(som)}</span>} />
            )}
            <ItemLista icone={tema === "claro" ? Sun : Moon} rotulo="Aparência" para="/perfil/aparencia"
              valor={<span data-perfil-tema-valor>{tema === "claro" ? "Claro" : "Escuro"}</span>} />
            <ItemLista icone={MessageSquarePlus} rotulo="Enviar feedback ou erro" aoTocar={() => setFolha("feedback")} />
          </GrupoLista>
        </>
      )}

      <GrupoLista>
        <ItemLista icone={Download} rotulo="Exportar meus dados" aoTocar={() => setFolha("exportar")} />
        <ItemLista icone={Trash2} rotulo="Excluir minha conta" aoTocar={() => setFolha("excluir")} perigo />
      </GrupoLista>

      <RodapePerfil />

      {temTreino && !reduzido && (
        <>
          <SheetLembrete aberto={folha === "lembrete"} aoMudar={(v) => setFolha(v ? "lembrete" : null)} valor={lembrete} aoSalvar={setLembrete} />
          <SheetSom aberto={folha === "som"} aoMudar={(v) => setFolha(v ? "som" : null)} valor={som} aoEscolher={setSom} />
        </>
      )}
      {!reduzido && (
        <SheetFeedback aberto={folha === "feedback"} aoMudar={(v) => setFolha(v ? "feedback" : null)} />
      )}
      <SheetExportar aberto={folha === "exportar"} aoMudar={(v) => setFolha(v ? "exportar" : null)} />
      <SheetExcluir aberto={folha === "excluir"} aoMudar={(v) => setFolha(v ? "excluir" : null)} />
    </div>
  );
}
