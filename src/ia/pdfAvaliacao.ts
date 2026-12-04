import type { ResumoAvaliacaoMensal } from "./tipos";
import { formatarMinutosSono } from "./regras";

/**
 * Gera e baixa o relatório da Avaliação Mensal em PDF real (import dinâmico do jsPDF para não pesar no bundle inicial).
 */
export async function baixarPdfAvaliacaoMensal(av: ResumoAvaliacaoMensal): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margem = 16;
  const largura = 210 - margem * 2;
  let y = 18;

  const pularSePrecisar = (alt: number) => {
    if (y + alt > 280) {
      doc.addPage();
      y = 18;
    }
  };

  // Cabeçalho
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Physiq — Avaliação Mensal IA", margem, y);
  y += 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const dataFmt = new Date(av.gerado_em).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  doc.text(`Referência: ${dataFmt}  |  Nota: ${av.nota.toFixed(1)}/10 (${av.status_ritmo})`, margem, y);
  y += 9;

  // Resumo numérico
  const s = av.snapshot;
  const pesoTxt =
    s.peso_anterior_kg && s.peso_atual_kg
      ? `${s.peso_anterior_kg} kg -> ${s.peso_atual_kg} kg (${(s.peso_atual_kg - s.peso_anterior_kg).toFixed(1)} kg)`
      : s.peso_atual_kg
        ? `${s.peso_atual_kg} kg`
        : "Não informado";

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Indicadores do mês", margem, y);
  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const linhasResumo = [
    `Objetivo: ${s.objetivo}  |  Peso: ${pesoTxt}`,
    `Alimentação: ${s.dias_verdes_dieta}/${s.dias_registrados_dieta} dias verdes  |  Média: ${s.media_kcal_14d ?? "—"} kcal (meta ${s.meta_kcal ?? "—"} kcal)`,
    `Treinos: ${s.treinos_feitos_mes} de ${s.treinos_meta_mes} sessões  |  Sono médio: ${formatarMinutosSono(s.media_sono_min)} (${s.origem_sono ?? "Sem registro"})`,
    s.media_passos ? `Passos médios: ${s.media_passos.toLocaleString("pt-BR")} passos/dia` : "",
  ].filter(Boolean);

  for (const l of linhasResumo) {
    const quebras = doc.splitTextToSize(l, largura);
    pularSePrecisar(quebras.length * 5 + 2);
    doc.text(quebras, margem, y);
    y += quebras.length * 5 + 1;
  }
  y += 4;

  // Diagnóstico
  pularSePrecisar(20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(av.diagnostico_titulo || "Diagnóstico do mês", margem, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  for (const pt of av.pontos_diagnostico) {
    const linhas = doc.splitTextToSize(`• ${pt.area}: ${pt.texto}`, largura);
    pularSePrecisar(linhas.length * 5 + 2);
    doc.text(linhas, margem, y);
    y += linhas.length * 5 + 1.5;
  }
  y += 4;

  // Extra 1: Acertos do mês
  if (av.acertos_do_mes.length > 0) {
    pularSePrecisar(18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Acertos do mês", margem, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    for (const a of av.acertos_do_mes) {
      const linhas = doc.splitTextToSize(`✓ ${a}`, largura);
      pularSePrecisar(linhas.length * 5 + 2);
      doc.text(linhas, margem, y);
      y += linhas.length * 5 + 1.5;
    }
    y += 4;
  }

  // Plano de melhoria
  if (av.plano_melhoria.length > 0) {
    pularSePrecisar(20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Plano de melhoria para o próximo mês", margem, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    av.plano_melhoria.forEach((p, idx) => {
      const linhas = doc.splitTextToSize(`${idx + 1}. ${p.titulo} — ${p.detalhe}`, largura);
      pularSePrecisar(linhas.length * 5 + 2);
      doc.text(linhas, margem, y);
      y += linhas.length * 5 + 2;
    });
    y += 4;
  }

  // Projeção
  if (av.projecao_texto) {
    pularSePrecisar(16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Projeção e comparativo", margem, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const linhas = doc.splitTextToSize(av.projecao_texto, largura);
    doc.text(linhas, margem, y);
    y += linhas.length * 5 + 4;
  }

  // Rodapé legal
  pularSePrecisar(12);
  doc.setFontSize(8.5);
  doc.setTextColor(110);
  doc.text(
    "Relatório gerado pela Physiq IA a partir de dados anonimizados. Apoio informativo; não substitui orientação médica ou nutricional.",
    margem,
    286,
  );

  const arquivo = `physiq-avaliacao-mensal-${av.gerado_em.slice(0, 10)}.pdf`;
  doc.save(arquivo);
}
