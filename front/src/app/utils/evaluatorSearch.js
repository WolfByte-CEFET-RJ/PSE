// ============================================================================
// evaluatorSearch.js
// Utilitário compartilhado de busca inteligente (fuzzy + fonética + equipe)
// para localizar membros/avaliadores mesmo com erros leves de digitação,
// variação de grafia (ph/f, y/i, k/c, th/t, letras dobradas) ou sem acentos.
// ============================================================================

/**
 * Remove acentos, espaços extras e deixa tudo em minúsculo.
 * @param {string} text
 * @returns {string}
 */
export function normalizeSearchText(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Simplifica variações comuns de grafia em nomes brasileiros.
 * @param {string} word
 * @returns {string}
 */
export function toPhoneticKey(word) {
  return String(word || "")
    .replace(/ph/g, "f")
    .replace(/th/g, "t")
    .replace(/y/g, "i")
    .replace(/k/g, "c")
    .replace(/(.)\1+/g, "$1");
}

/**
 * Mede quantas edições (trocar/apagar/inserir letra) separam duas palavras.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function levenshteinDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[a.length][b.length];
}

/**
 * Pontua o quão bem um avaliador combina com a busca
 * (menor nota = mais relevante; null = sem match).
 * @param {{ name?: string, nome?: string, team?: string }} evaluator
 * @param {string} rawQuery
 * @returns {number|null}
 */
export function getEvaluatorMatchScore(evaluator, rawQuery) {
  const queryText = normalizeSearchText(rawQuery);
  if (!queryText) return null;

  const displayName = evaluator?.name ?? evaluator?.nome ?? "";
  const normName = normalizeSearchText(displayName);
  const nameWords = normName.split(" ");

  if (normName.startsWith(queryText)) return 1;

  const tokens = queryText.split(" ");
  let nameScore = 0;
  let allTokensMatchedInName = true;

  for (const token of tokens) {
    const phoneticToken = toPhoneticKey(token);

    if (nameWords.some((w) => w.startsWith(token))) {
      nameScore += 2;
      continue;
    }

    if (token.length >= 2 && nameWords.some((w) => toPhoneticKey(w).startsWith(phoneticToken))) {
      nameScore += 5;
      continue;
    }

    if (token.length >= 2 && normName.includes(token)) {
      nameScore += 10;
      continue;
    }

    if (token.length >= 3) {
      const maxErrors = token.length >= 5 ? 2 : 1;
      let bestDist = Infinity;

      for (const word of nameWords) {
        const dist = levenshteinDistance(phoneticToken, toPhoneticKey(word));
        if (dist < bestDist) bestDist = dist;
      }

      if (bestDist <= maxErrors) {
        nameScore += 20 + bestDist;
        continue;
      }
    }

    allTokensMatchedInName = false;
    break;
  }

  if (allTokensMatchedInName) {
    return nameScore;
  }

  const normTeam = normalizeSearchText(evaluator?.team);
  if (queryText.length >= 3 && normTeam.includes(queryText)) {
    return 100;
  }

  return null;
}

/**
 * Filtra e ordena uma lista de avaliadores pela relevância do termo digitado.
 * @param {Array} evaluators
 * @param {string} rawQuery
 * @param {number} limit
 * @returns {Array}
 */
export function filterEvaluatorsBySearch(evaluators, rawQuery, limit = 8) {
  const normalizedQuery = normalizeSearchText(rawQuery);
  if (!normalizedQuery) return [];

  return (evaluators || [])
    .map((evaluator) => ({
      evaluator,
      score: getEvaluatorMatchScore(evaluator, normalizedQuery),
    }))
    .filter((item) => item.score !== null)
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      const nameA = String(a.evaluator?.name ?? a.evaluator?.nome ?? "");
      const nameB = String(b.evaluator?.name ?? b.evaluator?.nome ?? "");
      return nameA.localeCompare(nameB);
    })
    .slice(0, limit)
    .map((item) => item.evaluator);
}
