// Physiq IA — Base científica curada (meta-análises e diretrizes reais) + busca opcional ao vivo na API gratuita do PubMed (NCBI E-utilities).
// Regra de ouro: NUNCA inventar estudos, autores ou URLs. Toda referência devolvida ao aluno precisa existir
// ou na base curada abaixo (verificada) ou no retorno real do PubMed nesta chamada.

export interface ReferenciaCientifica {
  id: string;
  citacao: string;
  resumo: string;
  url: string;
  fonte: "base" | "pubmed";
  temas: string[];
}

export const BASE_CIENTIFICA_CURADA: ReferenciaCientifica[] = [
  {
    id: "maeo-2021-isquiotibiais",
    citacao: "Maeo S et al. (2021) · Med Sci Sports Exerc",
    resumo: "Treinar isquiotibiais em maior comprimento muscular (cadeira flexora sentado) gera significativamente mais hipertrofia do que em menor comprimento (mesa flexora deitado).",
    url: "https://pubmed.ncbi.nlm.nih.gov/33009197/",
    fonte: "base",
    temas: ["perna", "posterior", "isquiotibiais", "biceps femoral", "femoral", "flexora", "nordica", "stiff", "coxa"],
  },
  {
    id: "vandyk-2019-nordica",
    citacao: "van Dyk N et al. (2019) · Br J Sports Med",
    resumo: "Revisão sistemática e meta-análise: a flexão nórdica gera altíssima ativação excêntrica dos isquiotibiais e reduz em cerca de 51% o risco de lesão de posterior de coxa.",
    url: "https://pubmed.ncbi.nlm.nih.gov/30808663/",
    fonte: "base",
    temas: ["posterior", "isquiotibiais", "nordica", "flexao nordica", "biceps femoral", "lesao", "perna", "corrida"],
  },
  {
    id: "plotkin-2023-gluteo-quadriceps",
    citacao: "Plotkin DL et al. (2023) · Front Physiol",
    resumo: "Elevação pélvica (hip thrust) e agachamento produzem hipertrofia semelhante no glúteo máximo; o agachamento é superior para quadríceps e adutores.",
    url: "https://pubmed.ncbi.nlm.nih.gov/37497434/",
    fonte: "base",
    temas: ["gluteo", "quadriceps", "agachamento", "hip thrust", "elevacao pelvica", "perna", "coxa", "leg press"],
  },
  {
    id: "chaves-2020-peitoral",
    citacao: "Chaves SFN et al. (2020) · Int J Exerc Sci",
    resumo: "Supino inclinado (~30°) promove maior hipertrofia da porção clavicular (superior) do peitoral maior em comparação ao supino reto isolado.",
    url: "https://pubmed.ncbi.nlm.nih.gov/33042384/",
    fonte: "base",
    temas: ["peito", "peitoral", "supino", "inclinado", "crucifixo", "paralela", "superior"],
  },
  {
    id: "schoenfeld-2017-volume",
    citacao: "Schoenfeld BJ et al. (2017) · J Sports Sci",
    resumo: "Meta-análise dose-resposta: volumes semanais a partir de 10+ séries válidas por grupo muscular produzem maior hipertrofia do que volumes baixos (<5 séries/semana).",
    url: "https://pubmed.ncbi.nlm.nih.gov/27433992/",
    fonte: "base",
    temas: ["hipertrofia", "volume", "series", "treino", "musculo", "estagnado", "carga", "progredir", "pular", "falta"],
  },
  {
    id: "schoenfeld-2019-frequencia",
    citacao: "Schoenfeld BJ et al. (2019) · J Sports Sci",
    resumo: "Com volume semanal equalizado, a frequência tem efeito pequeno isoladamente, mas treinar cada músculo 2x/semana facilita acumular mais séries de qualidade sem fadiga excessiva.",
    url: "https://pubmed.ncbi.nlm.nih.gov/30558493/",
    fonte: "base",
    temas: ["frequencia", "divisao", "semana", "treino", "pular", "falta", "hipertrofia", "substituir"],
  },
  {
    id: "grgic-2018-descanso",
    citacao: "Grgic J et al. (2018) · Sports Med",
    resumo: "Intervalos de descanso maiores (>2 min) em exercícios multiarticulares permitem manter mais repetições e carga, favorecendo ganhos de força e hipertrofia.",
    url: "https://pubmed.ncbi.nlm.nih.gov/28641044/",
    fonte: "base",
    temas: ["descanso", "intervalo", "carga", "forca", "estagnado", "progressao", "series"],
  },
  {
    id: "wolf-2023-amplitude",
    citacao: "Wolf M et al. (2023) · Int J Strength Cond",
    resumo: "Meta-análise sobre amplitude de movimento: amplitude completa e ênfase na porção alongada do músculo favorecem hipertrofia muscular na maioria dos grupos musculares.",
    url: "https://pubmed.ncbi.nlm.nih.gov/36718193/",
    fonte: "base",
    temas: ["amplitude", "execucao", "hipertrofia", "melhor exercicio", "ativacao", "substituir", "costas", "ombro", "biceps", "triceps"],
  },
  {
    id: "morton-2018-proteina",
    citacao: "Morton RW et al. (2018) · Br J Sports Med",
    resumo: "Meta-análise com 49 estudos: ingestão de ~1,6 g/kg/dia de proteína (incluindo whey ou alimentos) maximiza ganhos de massa magra e força no treino resistido.",
    url: "https://pubmed.ncbi.nlm.nih.gov/28698222/",
    fonte: "base",
    temas: ["proteina", "whey", "dieta", "alimentacao", "massa", "hipertrofia", "emagrecer", "refeicao", "jantar"],
  },
  {
    id: "helms-2014-deficit",
    citacao: "Helms ER et al. (2014) · J Int Soc Sports Nutr",
    resumo: "Em déficit calórico, ritmo moderado (0,5–1% do peso corporal/semana) aliado a ingestão proteica elevada preserva melhor a massa muscular e o desempenho no treino.",
    url: "https://pubmed.ncbi.nlm.nih.gov/24864135/",
    fonte: "base",
    temas: ["emagrecer", "deficit", "caloria", "kcal", "gordura", "dieta", "alimentacao", "fome", "jantar", "troca"],
  },
  {
    id: "kreider-2017-creatina",
    citacao: "Kreider RB et al. (2017) · J Int Soc Sports Nutr (ISSN)",
    resumo: "Posicionamento oficial da ISSN: 3–5 g/dia de creatina monohidratada é segura a longo prazo, aumenta força, massa magra e recuperação entre séries de alta intensidade.",
    url: "https://pubmed.ncbi.nlm.nih.gov/28615996/",
    fonte: "base",
    temas: ["creatina", "suplemento", "forca", "rotina", "massa", "recuperacao", "whey"],
  },
  {
    id: "guest-2021-cafeina",
    citacao: "Guest NS et al. (2021) · J Int Soc Sports Nutr (ISSN)",
    resumo: "Posicionamento oficial da ISSN: 3–6 mg/kg de cafeína 45–60 min antes do exercício melhora desempenho aeróbico, força e reduz percepção de esforço; evitar perto do sono.",
    url: "https://pubmed.ncbi.nlm.nih.gov/33388079/",
    fonte: "base",
    temas: ["cafeina", "pre-treino", "pre treino", "energia", "corrida", "suplemento", "sono"],
  },
  {
    id: "leproult-2011-sono-testosterona",
    citacao: "Leproult R & Van Cauter E (2011) · JAMA",
    resumo: "Restringir o sono para 5 horas por noite durante apenas 1 semana reduz os níveis diurnos de testosterona em 10% a 15% em homens jovens saudáveis.",
    url: "https://pubmed.ncbi.nlm.nih.gov/21632481/",
    fonte: "base",
    temas: ["testosterona", "hormonio", "sono", "dormir", "recuperacao", "fadiga"],
  },
  {
    id: "nedeltcheva-2010-sono-gordura",
    citacao: "Nedeltcheva AV et al. (2010) · Ann Intern Med",
    resumo: "Em déficit calórico, dormir 5,5h vs 8,5h por noite reduziu em 55% a perda de gordura e aumentou em 60% a perda de massa magra, além de elevar a fome.",
    url: "https://pubmed.ncbi.nlm.nih.gov/20921542/",
    fonte: "base",
    temas: ["sono", "dormir", "emagrecer", "gordura", "fome", "recuperacao", "dieta"],
  },
  {
    id: "seiler-2010-corrida-polarizada",
    citacao: "Seiler S (2010) · Int J Sports Physiol Perform",
    resumo: "Distribuição polarizada (~80% do volume em baixa intensidade/Zona 2 e ~20% em alta intensidade) maximiza adaptações aeróbicas na corrida com menor risco de overtraining.",
    url: "https://pubmed.ncbi.nlm.nih.gov/20861519/",
    fonte: "base",
    temas: ["corrida", "correr", "aerobico", "cardio", "zona 2", "pace", "resistencia", "vo2"],
  },
  {
    id: "schumann-2022-concorrente",
    citacao: "Schumann M et al. (2022) · Sports Med",
    resumo: "Meta-análise sobre treino concorrente: combinar aeróbico com musculação não compromete a hipertrofia nem a força máxima quando o volume é bem dosado (evitar exaustão imediata antes da força).",
    url: "https://pubmed.ncbi.nlm.nih.gov/34757594/",
    fonte: "base",
    temas: ["corrida", "cardio", "aerobico", "musculacao", "hipertrofia", "concorrente", "perna"],
  },
  {
    id: "acsm-2009-resistido",
    citacao: "ACSM Position Stand (2009) · Med Sci Sports Exerc",
    resumo: "Diretriz de progressão no treinamento resistido: combinar exercícios multiarticulares e isolados, 8–12 repetições para hipertrofia e sobrecarga progressiva gradual (2–10% ao dominar a faixa).",
    url: "https://pubmed.ncbi.nlm.nih.gov/19204579/",
    fonte: "base",
    temas: ["treino", "progressao", "carga", "hipertrofia", "repeticoes", "substituir", "exercicio"],
  },
];

function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Seleciona os estudos mais pertinentes da base curada para a pergunta do aluno. */
export function selecionarBaseCurada(pergunta: string, limite = 4): ReferenciaCientifica[] {
  const norm = normalizarTexto(pergunta);
  const pontuados = BASE_CIENTIFICA_CURADA.map((ref) => {
    let score = 0;
    for (const tema of ref.temas) {
      if (norm.includes(tema)) score += tema.includes(" ") ? 3 : 2;
    }
    return { ref, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return pontuados.slice(0, limite).map((x) => x.ref);
}

const MAPA_TERMOS_PUBMED: Array<[RegExp, string]> = [
  [/flexao nordica|nordic/, "(nordic hamstring[tiab])"],
  [/posterior|isquiotib|biceps femoral|femoral/, "((hamstrings[tiab] OR hamstring[tiab]) AND (hypertrophy[tiab] OR electromyography[tiab]))"],
  [/gluteo|hip thrust|elevacao pelvica/, "(gluteus maximus[tiab] AND (hypertrophy[tiab] OR electromyography[tiab]))"],
  [/quadriceps|agachamento|leg press/, "(quadriceps[tiab] AND (squat[tiab] OR hypertrophy[tiab]))"],
  [/peito|peitoral|supino|crucifixo/, "(pectoralis major[tiab] AND (bench press[tiab] OR hypertrophy[tiab]))"],
  [/costas|dorsal|puxada|remada|barra fixa/, "(latissimus dorsi[tiab] AND (hypertrophy[tiab] OR electromyography[tiab]))"],
  [/ombro|deltoide|elevacao lateral|desenvolvimento/, "(deltoid[tiab] AND (hypertrophy[tiab] OR electromyography[tiab]))"],
  [/biceps|rosca/, "(biceps brachii[tiab] AND hypertrophy[tiab])"],
  [/triceps|pulley|testa|paralela/, "(triceps brachii[tiab] AND hypertrophy[tiab])"],
  [/panturrilha|gemeos|soleo/, "(gastrocnemius[tiab] AND hypertrophy[tiab])"],
  [/abdomen|abdominal|core/, "(rectus abdominis[tiab] AND electromyography[tiab])"],
  [/whey|proteina/, "(whey protein[tiab] AND resistance training[tiab])"],
  [/creatina/, "(creatine supplementation[tiab] AND (strength[tiab] OR hypertrophy[tiab]))"],
  [/cafeina|pre[- ]?treino/, "(caffeine[tiab] AND exercise performance[tiab])"],
  [/testosterona/, "(testosterone[tiab] AND (sleep[tiab] OR resistance training[tiab]))"],
  [/corrida|correr|pace|vo2|zona 2|maratona/, "((running[tiab] OR runners[tiab]) AND (endurance training[tiab] OR polarized[tiab]))"],
  [/sono|dormir|insonia/, "(sleep restriction[tiab] AND (athletic performance[tiab] OR muscle[tiab]))"],
  [/jejum|intermitente/, "(intermittent fasting[tiab] AND resistance training[tiab])"],
  [/beta[- ]?alanina/, "(beta-alanine[tiab] AND exercise[tiab])"],
  [/omega[- ]?3/, "(omega-3[tiab] AND muscle recovery[tiab])"],
  [/vitamina d/, "(vitamin D[tiab] AND muscle strength[tiab])"],
  [/glutamina|bcaa/, "(branched-chain amino acids[tiab] AND muscle protein synthesis[tiab])"],
  [/descanso|intervalo/, "(rest interval[tiab] AND resistance training[tiab] AND hypertrophy[tiab])"],
  [/hipertrofia|volume|progressao|carga|estagnad/, "(resistance training volume[tiab] AND hypertrophy[tiab])"],
];

/** Constrói query em inglês pro PubMed se a pergunta tiver foco técnico/científico. */
export function montarQueryPubMed(pergunta: string): string | null {
  const norm = normalizarTexto(pergunta);
  const termos: string[] = [];
  for (const [rx, en] of MAPA_TERMOS_PUBMED) {
    if (rx.test(norm)) {
      termos.push(en);
      if (termos.length >= 2) break;
    }
  }
  if (termos.length === 0) return null;
  // Evita chamar PubMed para perguntas puramente pessoais de agenda/resumo sem foco técnico
  const ehTecnica =
    /melhor|qual|estudo|cientif|evidencia|ativacao|substitu|troca|como funciona|tomar|dose|serve|ajuda|aumenta|reduz|emg|whey|creatina|testosterona|cafeina|corrida|zona 2|jejum|bcaa|glutamina|omega|vitamina|beta|nordic|posterior|gluteo|peitoral|ombro|costas|biceps|triceps|quadriceps|panturrilha/.test(
      norm,
    );
  if (!ehTecnica) return null;
  return `(${termos.join(" OR ")}) AND (meta-analysis[pt] OR systematic review[pt] OR randomized controlled trial[pt] OR review[pt])`;
}

/**
 * Busca até 2 artigos reais na API gratuita do PubMed (NCBI E-utilities) com timeout rígido (~2.8 s).
 * Nunca lança erro — em caso de falha/timeout devolve [].
 */
export async function buscarPubMed(
  pergunta: string,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 2800,
): Promise<ReferenciaCientifica[]> {
  const query = montarQueryPubMed(pergunta);
  if (!query) return [];

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const searchUrl =
      "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi" +
      `?db=pubmed&retmode=json&retmax=3&sort=relevance&term=${encodeURIComponent(query)}`;
    const rSearch = await fetchFn(searchUrl, { signal: ctrl.signal });
    if (!rSearch.ok) return [];
    const dSearch = (await rSearch.json()) as { esearchresult?: { idlist?: string[] } };
    const ids = (dSearch?.esearchresult?.idlist ?? []).filter((id) => /^\d+$/.test(id)).slice(0, 2);
    if (ids.length === 0) return [];

    const sumUrl =
      "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi" +
      `?db=pubmed&retmode=json&id=${ids.join(",")}`;
    const rSum = await fetchFn(sumUrl, { signal: ctrl.signal });
    if (!rSum.ok) return [];
    const dSum = (await rSum.json()) as {
      result?: Record<
        string,
        {
          uid?: string;
          title?: string;
          pubdate?: string;
          source?: string;
          authors?: Array<{ name?: string }>;
        }
      >;
    };

    const out: ReferenciaCientifica[] = [];
    for (const pmid of ids) {
      const item = dSum?.result?.[pmid];
      if (!item || !item.title) continue;
      const primeiroAutor = item.authors?.[0]?.name || "Autor";
      const etAl = (item.authors?.length ?? 0) > 1 ? " et al." : "";
      const anoMatch = (item.pubdate || "").match(/\b(19|20)\d{2}\b/);
      const ano = anoMatch ? anoMatch[0] : "";
      const revista = (item.source || "PubMed").trim();
      const tituloLimpo = item.title.replace(/\.$/, "").trim().slice(0, 140);
      out.push({
        id: `pmid-${pmid}`,
        citacao: `${primeiroAutor}${etAl}${ano ? ` (${ano})` : ""} · ${revista}`,
        resumo: tituloLimpo,
        url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
        fonte: "pubmed",
        temas: [],
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Combina base curada + PubMed ao vivo (sem duplicar URL/PMID) e devolve os estudos candidatos reais
 * que o modelo pode citar no campo `referencias`.
 */
export async function obterReferenciasCandidatas(
  pergunta: string,
  fetchFn: typeof fetch = fetch,
): Promise<ReferenciaCientifica[]> {
  const curadas = selecionarBaseCurada(pergunta, 3);
  const pubmed = await buscarPubMed(pergunta, fetchFn);
  const urlsVistas = new Set<string>();
  const combinadas: ReferenciaCientifica[] = [];
  for (const r of [...curadas, ...pubmed]) {
    if (urlsVistas.has(r.url)) continue;
    urlsVistas.add(r.url);
    combinadas.push(r);
  }
  return combinadas.slice(0, 5);
}

/**
 * Valida as referências escolhidas pelo modelo contra os estudos reais candidatos — garante 0% de citação inventada.
 */
export function validarReferenciasEscolhidas(
  escolhidas: unknown,
  candidatas: ReferenciaCientifica[],
): Array<{ citacao: string; resumo: string; url: string; fonte: "base" | "pubmed" }> {
  if (!Array.isArray(escolhidas) || candidatas.length === 0) return [];
  const porId = new Map(candidatas.map((c) => [c.id, c]));
  const porUrl = new Map(candidatas.map((c) => [c.url, c]));
  const vistas = new Set<string>();
  const validas: Array<{ citacao: string; resumo: string; url: string; fonte: "base" | "pubmed" }> = [];

  for (const item of escolhidas) {
    let ref: ReferenciaCientifica | undefined;
    if (typeof item === "string") {
      ref = porId.get(item.trim()) ?? porUrl.get(item.trim());
    } else if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === "string" ? obj.id.trim() : "";
      const url = typeof obj.url === "string" ? obj.url.trim() : "";
      const cit = typeof obj.citacao === "string" ? obj.citacao.trim().toLowerCase() : "";
      ref =
        (id ? porId.get(id) : undefined) ??
        (url ? porUrl.get(url) : undefined) ??
        (cit ? candidatas.find((c) => c.citacao.toLowerCase().includes(cit.slice(0, 18))) : undefined);
    }
    if (ref && !vistas.has(ref.id)) {
      vistas.add(ref.id);
      validas.push({
        citacao: ref.citacao,
        resumo: ref.resumo,
        url: ref.url,
        fonte: ref.fonte,
      });
    }
    if (validas.length >= 3) break;
  }
  return validas;
}
