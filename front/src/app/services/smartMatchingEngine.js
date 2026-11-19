// ============================================================================
// smartMatchingEngine.js — ETAPA 06 (Sub-Fase 6A)
// Motor do "Mapa de Calor" de horários do PSE.
//
// IMPORTANTE (regra de ouro):
//   Este motor NÃO agenda ninguém. Ele apenas SUGERE ao Gestor os melhores
//   horários para abrir uma sessão. Os Trainees continuam escolhendo livremente.
//
// ONDE RODA?
//   Em memória, no navegador do Gestor (custo R$ 0,00 e < 5ms para 200 pessoas).
// ============================================================================

import { PCH_DAYS, PCH_HOURS, buildSlotId } from './pchService';

// Proporção padrão: 1 avaliador consegue acompanhar até 4 candidatos
export const DEFAULT_CANDIDATES_PER_EVALUATOR = 4;

// Mapeia o id do dia para o número usado pelo Date do JavaScript (0 = domingo)
const DAY_TO_JS_WEEKDAY = { seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };

/**
 * Calcula o Mapa de Calor de 1 em 1 hora (84 blocos: seg_08 ... sab_21).
 *
 * @param {Array} candidates  [{ id, name, team, slots: [] }]
 * @param {Array} evaluators  [{ id, name, cargo, slots: [] }]
 * @param {number} ratio      candidatos por avaliador (padrão 4)
 * @returns {{ cells: Object, top: Array, maxAttendable: number }}
 */
export function calculateScheduleHeatmap({
  candidates = [],
  evaluators = [],
  ratio = DEFAULT_CANDIDATES_PER_EVALUATOR,
}) {
  // Passo 1: transforma os slots de cada pessoa em Set (consulta O(1))
  const candSets = candidates.map((c) => ({ ...c, set: new Set(c.slots ?? []) }));
  const evalSets = evaluators.map((e) => ({ ...e, set: new Set(e.slots ?? []) }));

  const cells = {};
  let maxAttendable = 0;

  // Passo 2: varre os 84 blocos de 1 hora
  for (const day of PCH_DAYS) {
    for (const hour of PCH_HOURS) {
      const slotId = buildSlotId(day.id, hour);
      const freeCandidates = candSets.filter((c) => c.set.has(slotId));
      const freeEvaluators = evalSets.filter((e) => e.set.has(slotId));

      // Passo 3: quantos candidatos a banca livre consegue atender (proporção 1:ratio)
      const attendable = Math.min(freeCandidates.length, freeEvaluators.length * ratio);

      let status = 'vazio';
      if (freeCandidates.length > 0) {
        if (freeEvaluators.length === 0) status = 'sem_banca';
        else if (attendable < freeCandidates.length) status = 'parcial';
        else status = 'ideal';
      }

      maxAttendable = Math.max(maxAttendable, attendable);
      cells[slotId] = {
        slotId,
        dayId: day.id,
        dayLabel: day.label,
        hour,
        candidates: freeCandidates.map(({ set, ...rest }) => rest),
        evaluators: freeEvaluators.map(({ set, ...rest }) => rest),
        attendable,
        status,
      };
    }
  }

  // Passo 5: Ranking Top 5 (mais atendíveis > mais banca > mais candidatos)
  const top = Object.values(cells)
    .filter((c) => c.attendable > 0)
    .sort(
      (a, b) =>
        b.attendable - a.attendable ||
        b.evaluators.length - a.evaluators.length ||
        b.candidates.length - a.candidates.length
    )
    .slice(0, 5);

  return { cells, top, maxAttendable };
}

/**
 * Próxima data real (YYYY-MM-DD) de um dia da semana a partir de hoje.
 * Ex: hoje é segunda e dayId = 'qua' -> retorna a data da quarta desta semana.
 */
export function getNextDateForWeekday(dayId, fromDate = new Date()) {
  const target = DAY_TO_JS_WEEKDAY[dayId];
  if (target === undefined) return '';
  const d = new Date(fromDate);
  const diff = (target - d.getDay() + 7) % 7 || 7; // sempre no futuro
  d.setDate(d.getDate() + diff);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
