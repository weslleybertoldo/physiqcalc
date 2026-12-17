import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Footprints,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Watch,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CLASSE_PAGINA_APP, TopoItem } from "@/app-aluno/perfil/pecas/TopoItem";
import {
  classificarSono,
  deslocarData,
  formatarDataCurta,
  formatarDuracaoSono,
  PRESETS_SONO_COMPLETO,
  ROTULOS_QUALIDADE,
  rotuloOrigem,
  rotuloRecuperacao,
  tomDoNivel,
} from "@/sono/regras";
import { useSono } from "@/sono/useSono";
import { Botao } from "@/ui/premium/Botao";
import { Cartao } from "@/ui/premium/Cartao";
import { Chip } from "@/ui/premium/Chip";
import { useConfirmar } from "@/ui/premium/useConfirmar";

const QUALIDADES: readonly (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];

/**
 * Perfil › Sono e relógio (/perfil/sono — Fase 3):
 * - Registro rápido de 1 toque (5h a 9h) + ajuste fino (-15m / +15m) + qualidade + passos opcionais
 * - Conexão com Google Health Connect (Samsung Health, Wear OS, Garmin, Fitbit, Mi Band/Zepp, Google Fit)
 * - Histórico das últimas 14 noites com semáforo de recuperação e remoção individual
 */
export default function Sono() {
  const {
    hoje,
    registros,
    resumo14,
    salvando,
    sincronizandoHC,
    healthConnect,
    aviso,
    avisoHC,
    salvarRegistro,
    excluirRegistro,
    conectarRelogio,
    sincronizarRelogioAgora,
    abrirConfiguracoesRelogio,
  } = useSono(30);

  const confirmar = useConfirmar();
  const ultimas7Datas = useMemo(() => {
    const arr: string[] = [];
    for (let i = 0; i < 7; i++) arr.push(deslocarData(hoje, -i));
    return arr;
  }, [hoje]);

  const [dataSel, setDataSel] = useState(hoje);
  const registroSel = useMemo(
    () => registros.find((r) => r.data_noite === dataSel) ?? null,
    [registros, dataSel],
  );

  const [minutos, setMinutos] = useState<number>(registroSel?.minutos_dormidos ?? 450);
  const [qualidade, setQualidade] = useState<1 | 2 | 3 | 4 | 5 | null>(registroSel?.qualidade ?? null);
  const [passosTexto, setPassosTexto] = useState<string>(registroSel?.passos_dia ? String(registroSel.passos_dia) : "");
  const [salvoMsg, setSalvoMsg] = useState<string | null>(null);

  useEffect(() => {
    setMinutos(registroSel?.minutos_dormidos ?? 450);
    setQualidade(registroSel?.qualidade ?? null);
    setPassosTexto(registroSel?.passos_dia ? String(registroSel.passos_dia) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só sincroniza ao trocar o dia selecionado ou carregar pela 1ª vez
  }, [dataSel, registroSel?.atualizado_em]);

  const nivelAtual = classificarSono(minutos);

  const ajustarMinutos = (delta: number) => {
    setMinutos((m) => Math.max(60, Math.min(960, m + delta)));
    setSalvoMsg(null);
  };

  const salvar = async (minOverride?: number) => {
    const valorMin = minOverride ?? minutos;
    const passosNum = passosTexto.trim() ? Number(passosTexto.replace(/\D/g, "")) : null;
    const passosValidos = passosNum !== null && Number.isFinite(passosNum) && passosNum >= 0 && passosNum <= 200000 ? passosNum : null;
    setMinutos(valorMin);
    await salvarRegistro({
      data_noite: dataSel,
      minutos_dormidos: valorMin,
      qualidade,
      passos_dia: passosValidos,
    });
    setSalvoMsg(`Sono de ${formatarDataCurta(dataSel).toLowerCase()} salvo (${formatarDuracaoSono(valorMin)}).`);
  };

  return (
    <div className={cn(CLASSE_PAGINA_APP, "gap-3 pb-24")} data-pagina-sono>
      <TopoItem titulo="Sono e relógio" />

      {/* 1. Card de registro 1-toque */}
      <Cartao className="flex flex-col gap-3.5 p-4" data-sono-editor>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-texto-3">Registro rápido</div>
            <div className="mt-0.5 text-[15px] font-bold text-texto">Quantas horas você dormiu?</div>
          </div>
          <Chip tom={tomDoNivel(nivelAtual)} data-sono-editor-chip>
            {rotuloRecuperacao(nivelAtual)}
          </Chip>
        </div>

        {/* Seletor das últimas 7 noites */}
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Escolher noite">
          {ultimas7Datas.map((d) => {
            const ativo = d === dataSel;
            const tem = registros.some((r) => r.data_noite === d);
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={ativo}
                onClick={() => {
                  setDataSel(d);
                  setSalvoMsg(null);
                }}
                data-sono-dia={d}
                className={cn(
                  "flex min-h-[38px] flex-none items-center gap-1.5 rounded-[12px] border px-3 text-[12px] font-semibold transition-all",
                  ativo
                    ? "border-violeta-2/70 bg-violeta/20 text-texto"
                    : "border-linha bg-superficie/60 text-texto-2 hover:text-texto",
                )}
              >
                <span>{formatarDataCurta(d, hoje)}</span>
                {tem && <span className="h-1.5 w-1.5 rounded-full bg-verde-2" aria-hidden />}
              </button>
            );
          })}
        </div>

        {/* Display grande + ajuste -15m / +15m */}
        <div className="flex items-center justify-between gap-3 rounded-[18px] bg-superficie/80 px-3.5 py-3">
          <button
            type="button"
            onClick={() => ajustarMinutos(-15)}
            aria-label="Diminuir 15 minutos"
            data-sono-menos
            className="flex h-11 w-11 items-center justify-center rounded-[13px] border border-linha bg-cartao text-texto transition-transform active:scale-95"
          >
            <Minus className="h-4 w-4" aria-hidden />
          </button>

          <div className="text-center">
            <div className="text-[30px] font-extrabold leading-none tracking-[-0.03em] text-texto" data-sono-display>
              {formatarDuracaoSono(minutos)}
            </div>
            <div className="mt-1 text-[11.5px] text-texto-3">Meta científica: 7h a 9h por noite</div>
          </div>

          <button
            type="button"
            onClick={() => ajustarMinutos(15)}
            aria-label="Aumentar 15 minutos"
            data-sono-mais
            className="flex h-11 w-11 items-center justify-center rounded-[13px] border border-linha bg-cartao text-texto transition-transform active:scale-95"
          >
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {/* Presets de 1 toque */}
        <div className="grid grid-cols-6 gap-1.5">
          {PRESETS_SONO_COMPLETO.map((p) => {
            const ativo = minutos === p.minutos;
            return (
              <button
                key={p.minutos}
                type="button"
                disabled={salvando}
                onClick={() => {
                  setMinutos(p.minutos);
                  setSalvoMsg(null);
                }}
                data-sono-preset-pagina={p.minutos}
                className={cn(
                  "flex min-h-[40px] items-center justify-center rounded-[11px] border text-[12px] font-semibold transition-all active:scale-95",
                  ativo
                    ? "border-violeta-2/70 bg-violeta/20 text-texto"
                    : "border-linha bg-superficie/50 text-texto-2 hover:text-texto",
                )}
              >
                {p.rotulo}
              </button>
            );
          })}
        </div>

        {/* Qualidade subjetiva opcional */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-texto-2">Como você acordou? (opcional)</span>
            {qualidade && <span className="font-semibold text-texto">{ROTULOS_QUALIDADE[qualidade]}</span>}
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {QUALIDADES.map((q) => {
              const ativo = qualidade === q;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQualidade(ativo ? null : q)}
                  data-sono-qualidade={q}
                  className={cn(
                    "flex min-h-[38px] items-center justify-center rounded-[11px] border text-[11.5px] font-semibold transition-all",
                    ativo
                      ? "border-violeta-2/70 bg-violeta/20 text-texto"
                      : "border-linha bg-superficie/50 text-texto-2 hover:text-texto",
                  )}
                >
                  {ROTULOS_QUALIDADE[q]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Passos opcionais */}
        <label className="flex items-center justify-between gap-3 rounded-[14px] border border-linha bg-superficie/45 px-3 py-2.5">
          <span className="flex items-center gap-2 text-[12.5px] font-medium text-texto-2">
            <Footprints className="h-4 w-4 text-violeta-3" aria-hidden />
            Passos no dia (opcional)
          </span>
          <input
            type="text"
            inputMode="numeric"
            placeholder="Ex.: 8000"
            value={passosTexto}
            onChange={(e) => setPassosTexto(e.target.value.replace(/\D/g, "").slice(0, 6))}
            data-sono-passos
            className="w-24 bg-transparent text-right text-[13.5px] font-semibold text-texto placeholder:text-texto-3 focus:outline-none"
          />
        </label>

        <Botao variante="w" className="w-full" disabled={salvando} onClick={() => void salvar()} data-sono-salvar>
          {salvando ? "Salvando…" : "Salvar registro de sono"}
        </Botao>

        {(salvoMsg || aviso) && (
          <div
            className="flex items-center gap-2 rounded-[12px] bg-superficie px-3 py-2 text-[12px] font-medium text-texto"
            role="status"
            data-sono-status
          >
            <CheckCircle2 className="h-4 w-4 flex-none text-verde-2" aria-hidden />
            <span>{salvoMsg || aviso}</span>
          </div>
        )}
      </Cartao>

      {/* 2. Card Google Health Connect (relógio / celular) */}
      <Cartao className="flex flex-col gap-3 p-4" data-sono-health-connect>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[14px] bg-superficie text-violeta-3">
              <Watch className="h-5 w-5" strokeWidth={1.8} aria-hidden />
            </span>
            <div>
              <div className="text-[14px] font-bold text-texto">Conectar relógio (Health Connect)</div>
              <div className="text-[12px] text-texto-2">Puxa sono e passos automaticamente do Android</div>
            </div>
          </div>
          {healthConnect.conectado ? (
            <Chip tom="n">Conectado</Chip>
          ) : healthConnect.suportado ? (
            <Chip tom="g">Desconectado</Chip>
          ) : (
            <Chip tom="g">App Android</Chip>
          )}
        </div>

        <p className="text-[12.5px] leading-relaxed text-texto-2">
          Compatível com <strong>Samsung Health, Wear OS, Garmin, Fitbit, Mi Fitness / Zepp e Google Fit</strong>.
        </p>

        <ol className="flex flex-col gap-1 rounded-[13px] border border-linha bg-superficie/45 px-3 py-2.5 text-[11.5px] leading-relaxed text-texto-2" data-hc-passos>
          <li><strong className="text-texto">1.</strong> Conecte seu relógio no app dele (ex.: Zepp, Samsung Health, Mi Fitness).</li>
          <li><strong className="text-texto">2.</strong> Dentro desse app, ative o envio para o <strong>Health Connect / Conexão Saúde</strong>.</li>
          <li><strong className="text-texto">3.</strong> Volte aqui e toque em <strong>Sincronizar agora</strong>.</li>
        </ol>

        <div className="flex items-start gap-2 rounded-[13px] bg-superficie/65 p-2.5 text-[11.5px] leading-relaxed text-texto-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-verde-2" aria-hidden />
          <span>
            Lemos <strong>somente horas de sono e passos</strong>, apenas com sua autorização. Os dados ficam na sua conta do Physiq e nunca são vendidos nem usados para anúncios.
          </span>
        </div>

        {healthConnect.suportado ? (
          healthConnect.conectado ? (
            <div className="flex gap-2">
              <Botao
                variante="w"
                tamanho="sm"
                className="flex-1"
                disabled={sincronizandoHC}
                onClick={() => void sincronizarRelogioAgora()}
                data-hc-sincronizar
              >
                <RefreshCw className={cn("h-3.5 w-3.5", sincronizandoHC && "animate-spin")} aria-hidden />
                {sincronizandoHC ? "Sincronizando…" : "Sincronizar agora"}
              </Botao>
              <Botao variante="g" tamanho="sm" onClick={() => void abrirConfiguracoesRelogio()} data-hc-permissoes>
                Permissões
              </Botao>
            </div>
          ) : (
            <Botao variante="w" className="w-full" onClick={() => void conectarRelogio()} data-hc-conectar>
              {healthConnect.precisaInstalar ? "Instalar Google Health Connect" : "Conectar Google Health Connect"}
            </Botao>
          )
        ) : (
          <div className="flex items-center gap-2 rounded-[12px] border border-linha px-3 py-2.5 text-[12px] text-texto-2">
            <Smartphone className="h-4 w-4 flex-none text-violeta-3" aria-hidden />
            <span>
              A leitura automática do relógio funciona no <strong>app Physiq para Android</strong>. Aqui no navegador você pode registrar em 1 toque e tudo sincroniza com o celular.
            </span>
          </div>
        )}

        {avisoHC && (
          <div
            className="flex items-center gap-2 rounded-[12px] bg-superficie px-3 py-2 text-[12px] font-medium text-texto"
            role="status"
            data-hc-status
          >
            <CheckCircle2 className="h-4 w-4 flex-none text-verde-2" aria-hidden />
            <span>{avisoHC}</span>
          </div>
        )}
      </Cartao>

      {/* 3. Resumo e histórico das últimas 14 noites */}
      <Cartao className="flex flex-col gap-3 p-4" data-sono-historico>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[14px] font-bold text-texto">Últimas noites</div>
            <div className="text-[12px] text-texto-2">
              {resumo14.noites > 0 && resumo14.media_minutos
                ? `Média de 14 dias: ${formatarDuracaoSono(resumo14.media_minutos)} (${resumo14.noites_na_meta}/${resumo14.noites} ≥ 7h)`
                : "Seus registros aparecem aqui e na aba Evolução"}
            </div>
          </div>
          <Moon className="h-4 w-4 text-texto-3" aria-hidden />
        </div>

        {registros.length === 0 ? (
          <p className="rounded-[14px] bg-superficie/60 p-3 text-[12.5px] text-texto-2">
            Nenhuma noite registrada ainda. Toque em um horário acima (ex.: 7h30) para começar.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-linha">
            {registros.slice(0, 14).map((r) => {
              const nv = classificarSono(r.minutos_dormidos);
              return (
                <div key={r.data_noite} className="flex items-center justify-between gap-2 py-2.5" data-sono-item={r.data_noite}>
                  <button
                    type="button"
                    onClick={() => setDataSel(r.data_noite)}
                    className="flex min-w-0 flex-1 flex-col text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-texto">{formatarDuracaoSono(r.minutos_dormidos)}</span>
                      <Chip tom={tomDoNivel(nv)}>{rotuloRecuperacao(nv)}</Chip>
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-texto-3">
                      {formatarDataCurta(r.data_noite, hoje)} · {rotuloOrigem(r.origem, r.dispositivo)}
                      {r.qualidade ? ` · ${ROTULOS_QUALIDADE[r.qualidade]}` : ""}
                      {r.passos_dia ? ` · ${r.passos_dia.toLocaleString("pt-BR")} passos` : ""}
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Apagar registro de ${formatarDataCurta(r.data_noite, hoje)}`}
                    onClick={() => {
                      void confirmar({
                        titulo: "Excluir registro de sono?",
                        descricao: `Tem certeza que deseja excluir o registro de ${formatarDataCurta(r.data_noite, hoje).toLowerCase()} (${formatarDuracaoSono(r.minutos_dormidos)})?`,
                        rotuloConfirmar: "Excluir",
                        perigo: true,
                      }).then((sim) => {
                        if (sim) void excluirRegistro(r.data_noite);
                      });
                    }}
                    data-sono-excluir={r.data_noite}
                    className="flex h-9 w-9 flex-none items-center justify-center rounded-[10px] text-texto-3 transition-colors hover:bg-superficie hover:text-rosa-3"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Cartao>
    </div>
  );
}
