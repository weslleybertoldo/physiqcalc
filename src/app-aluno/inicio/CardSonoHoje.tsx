import { useSessao } from "@/nucleo/sessao";
import { ehAlunoDasRotinas } from "@/rotinas/regras";
import { CardSonoRapido } from "@/sono/ui/CardSonoRapido";

/**
 * Início › "Sono" (Fase 3): card rápido de 1 toque + status do Google Health Connect.
 * Visível para todo aluno (com profissional ou no plano do app); oculto para quem não tem matrícula.
 */
export default function CardSonoHoje() {
  const { situacao } = useSessao();
  if (!ehAlunoDasRotinas(situacao)) return null;
  return <CardSonoRapido />;
}
