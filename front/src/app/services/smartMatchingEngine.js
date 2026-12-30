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

import { PCH_DAYS, PCH_HOURS, PCH_MODES, buildSlotId, hasOnlineMode, hasPresencialMode } from './pchService';
import {
  DEFAULT_INTERVIEW_ROOM,
  MAX_INTERVIEWS_PER_ROOM_SLOT,
  MAX_SLOTS_PER_EVALUATOR,
  getEvaluatorSlotCount,
  getRoomSlotOverlapCount,
  hasEvaluatorTimeConflict,
} from './interviewService';

// Proporção padrão: 1 avaliador consegue acompanhar até 4 candidatos
export const DEFAULT_CANDIDATES_PER_EVALUATOR = 4;

// Mapeia o id do dia para o número usado pelo Date do JavaScript (0 = domingo)
const DAY_TO_JS_WEEKDAY = { seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };

/**
 * Calcula o Mapa de Calor de 1 em 1 hora (84 blocos: seg_08 ... sab_21).
 *
 * @param {Array} candidates           [{ id, name, team, slots: [], slotModes?: {} }]
 * @param {Array} evaluators           [{ id, name, cargo, slots: [], slotModes?: {} }]
 * @param {number} ratio               candidatos por avaliador (padrão 4)
 * @param {Object} candidateModesById  opcional: { [id]: { [slotId]: 'presencial' | 'online' } }
 * @param {Object} evaluatorModesById  opcional: { [id]: { [slotId]: 'presencial' | 'online' } }
 * @param {boolean} allowOnline        quando true (Entrevista), calcula compatibilidade e sugere modo
 * @returns {{ cells: Object, top: Array, maxAttendable: number }}
 */
export function calculateScheduleHeatmap({
  candidates = [],
  evaluators = [],
  ratio = DEFAULT_CANDIDATES_PER_EVALUATOR,
  candidateModesById = {},
  evaluatorModesById = {},
  allowOnline = false,
  excludeDays = [],
}) {
  const excludedSet = new Set(excludeDays);
  const activeDays = PCH_DAYS.filter((d) => !excludedSet.has(d.id));

  // Passo 1: transforma os slots de cada pessoa em Set (consulta O(1))
  const candSets = candidates.map((c) => ({ ...c, set: new Set(c.slots ?? []) }));
  const evalSets = evaluators.map((e) => ({ ...e, set: new Set(e.slots ?? []) }));

  const normalizeSlotMode = (raw) => {
    if (raw === PCH_MODES.ONLINE || raw === PCH_MODES.AMBOS) return raw;
    return PCH_MODES.PRESENCIAL;
  };

  const getSlotMode = (person, modesMap, slotId) => {
    const raw = person.slotModes?.[slotId] ?? modesMap[person.id]?.[slotId];
    return normalizeSlotMode(raw);
  };

  const cells = {};
  let maxAttendable = 0;

  // Passo 2: varre os blocos ativos (ex: exclui sábado em dinâmica/entrevista)
  for (const day of activeDays) {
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

      const mappedCandidates = freeCandidates.map(({ set, ...rest }) =>
        allowOnline
          ? { ...rest, mode: getSlotMode(rest, candidateModesById, slotId) }
          : rest
      );
      const mappedEvaluators = freeEvaluators.map(({ set, ...rest }) =>
        allowOnline
          ? { ...rest, mode: getSlotMode(rest, evaluatorModesById, slotId) }
          : rest
      );

      let modeStats = null;
      let suggestedMode = 'Presencial';
      if (allowOnline) {
        const candPresencial = mappedCandidates.filter((c) => hasPresencialMode(c.mode)).length;
        const candOnline = mappedCandidates.filter((c) => hasOnlineMode(c.mode)).length;
        const evalPresencial = mappedEvaluators.filter((e) => hasPresencialMode(e.mode)).length;
        const evalOnline = mappedEvaluators.filter((e) => hasOnlineMode(e.mode)).length;

        // Sugere Online quando não há cobertura presencial ou quando a maioria prefere online com banca compatível
        if (evalPresencial === 0 && evalOnline > 0) {
          suggestedMode = 'Online (Remoto)';
        } else if (candPresencial === 0 && candOnline > 0) {
          suggestedMode = 'Online (Remoto)';
        } else if (candOnline > candPresencial && evalOnline > 0) {
          suggestedMode = 'Online (Remoto)';
        }

        modeStats = {
          candPresencial,
          candOnline,
          evalPresencial,
          evalOnline,
        };
      }

      maxAttendable = Math.max(maxAttendable, attendable);
      cells[slotId] = {
        slotId,
        dayId: day.id,
        dayLabel: day.label,
        hour,
        candidates: mappedCandidates,
        evaluators: mappedEvaluators,
        attendable,
        status,
        ...(allowOnline ? { modeStats, suggestedMode } : {}),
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
 * Calcula o Mapa de Calor exclusivamente pela PCH dos AVALIADORES (Entrevista).
 * Exclui sábado por padrão (Seg–Sex) e destaca onde há mais avaliadores livres.
 */
export function calculateEvaluatorHeatmap({
  evaluators = [],
  evaluatorModesById = {},
  excludeDays = ['sab'],
}) {
  const excludedSet = new Set(excludeDays);
  const activeDays = PCH_DAYS.filter((d) => !excludedSet.has(d.id));
  const evalSets = evaluators.map((e) => ({ ...e, set: new Set(e.slots ?? []) }));

  const cells = {};
  let maxEvaluators = 0;

  for (const day of activeDays) {
    for (const hour of PCH_HOURS) {
      const slotId = buildSlotId(day.id, hour);
      const freeEvaluators = evalSets
        .filter((e) => e.set.has(slotId))
        .map(({ set, ...rest }) => {
          const raw = rest.slotModes?.[slotId] ?? evaluatorModesById[rest.id]?.[slotId];
          const mode =
            raw === PCH_MODES.ONLINE || raw === PCH_MODES.AMBOS ? raw : PCH_MODES.PRESENCIAL;
          return {
            ...rest,
            mode,
          };
        });

      const evalPresencial = freeEvaluators.filter((e) => hasPresencialMode(e.mode)).length;
      const evalOnline = freeEvaluators.filter((e) => hasOnlineMode(e.mode)).length;
      const count = freeEvaluators.length;
      maxEvaluators = Math.max(maxEvaluators, count);

      let status = 'vazio';
      if (count >= 2) status = 'ideal';
      else if (count === 1) status = 'parcial';

      cells[slotId] = {
        slotId,
        dayId: day.id,
        dayLabel: day.label,
        hour,
        candidates: [],
        evaluators: freeEvaluators,
        attendable: count,
        status,
        modeStats: { evalPresencial, evalOnline, candPresencial: 0, candOnline: 0 },
        suggestedMode: evalPresencial > 0 ? 'Presencial' : evalOnline > 0 ? 'Online (Remoto)' : 'Presencial',
      };
    }
  }

  const top = Object.values(cells)
    .filter((c) => c.evaluators.length > 0)
    .sort((a, b) => {
      // Prioriza presenciais com 2+ avaliadores
      const aPres = a.modeStats.evalPresencial;
      const bPres = b.modeStats.evalPresencial;
      return bPres - aPres || b.evaluators.length - a.evaluators.length;
    })
    .slice(0, 5);

  return { cells, top, maxAttendable: maxEvaluators };
}

/**
 * Gera automaticamente horários PRESENCIAIS de entrevista a partir da PCH dos avaliadores
 * da equipe selecionada (Seg–Sex, nunca sábado).
 *
 * Regras aplicadas:
 *   - Apenas slots presenciais dos avaliadores (online é sempre manual com link).
 *   - Ideal: 2 avaliadores da equipe por entrevista; fallback: 1 avaliador da equipe.
 *   - Máximo 3 horários por avaliador (MAX_SLOTS_PER_EVALUATOR).
 *   - Um avaliador não faz 2 entrevistas simultâneas no mesmo dia/horário.
 *   - Máximo 3 entrevistas por sala no mesmo dia/horário (MAX_INTERVIEWS_PER_ROOM_SLOT).
 *   - Usa múltiplas salas no mesmo horário quando disponíveis.
 */
export function autoGenerateInterviewSlots({
  evaluators = [],
  rooms = [],
  existingSlots = [],
  neededCount = 1,
  teamDisplay = 'WolfByte',
  teamRoot = 'CS',
  maxPerEvaluator = MAX_SLOTS_PER_EVALUATOR,
  maxPerRoomSlot = MAX_INTERVIEWS_PER_ROOM_SLOT,
}) {
  const safeNeeded = Math.max(0, Number(neededCount) || 0);
  if (safeNeeded === 0 || evaluators.length === 0) {
    return { generated: [], warnings: [] };
  }

  const roomList =
    Array.isArray(rooms) && rooms.length > 0
      ? rooms.map((r) => (typeof r === 'string' ? r : r.name)).filter(Boolean)
      : [DEFAULT_INTERVIEW_ROOM];

  const { cells } = calculateEvaluatorHeatmap({
    evaluators,
    excludeDays: ['sab'],
  });

  // Ordena blocos com mais avaliadores presenciais livres primeiro
  const candidateCells = Object.values(cells)
    .filter((c) => c.modeStats.evalPresencial > 0)
    .sort((a, b) => b.modeStats.evalPresencial - a.modeStats.evalPresencial);

  const workingSlots = [...existingSlots];
  const generated = [];

  const formatBr = (iso) => {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  };

  // Passo 1: tenta preencher primeiro com DUPLAS (2 avaliadores), depois com 1 avaliador
  for (const preferredSize of [2, 1]) {
    if (generated.length >= safeNeeded) break;

    for (const cell of candidateCells) {
      if (generated.length >= safeNeeded) break;

      const dateIso = getNextDateForWeekday(cell.dayId);
      const horaInicio = `${cell.hour}:00`;
      const horaFim = `${String(Number(cell.hour) + 1).padStart(2, '0')}:00`;

      // Permite gerar múltiplas entrevistas neste mesmo horário enquanto houver sala + avaliadores livres
      let keptAdding = true;
      while (keptAdding && generated.length < safeNeeded) {
        keptAdding = false;

        // Acha avaliadores presenciais livres neste bloco (aceita 'presencial' ou 'ambos')
        const availableEvals = cell.evaluators
          .filter((e) => hasPresencialMode(e.mode))
          .filter((e) => getEvaluatorSlotCount(workingSlots, e.id) < maxPerEvaluator)
          .filter((e) => !hasEvaluatorTimeConflict(workingSlots, dateIso, horaInicio, horaFim, e.id))
          .sort(
            (a, b) =>
              getEvaluatorSlotCount(workingSlots, a.id) -
              getEvaluatorSlotCount(workingSlots, b.id)
          );

        if (availableEvals.length < preferredSize) break;

        // Escolhe a primeira sala com vaga (< maxPerRoomSlot neste horário)
        const roomName = roomList.find(
          (r) => getRoomSlotOverlapCount(workingSlots, dateIso, horaInicio, horaFim, r) < maxPerRoomSlot
        );
        if (!roomName) break;

        const chosen = availableEvals.slice(0, preferredSize);
        const primary = chosen[0];
        const secondary = chosen[1] || null;
        const formattedDate = formatBr(dateIso);

        const newSlot = {
          id: `auto_${generated.length}_${Date.now()}`,
          candidateId: null,
          candidateName: null,
          candidateEmail: null,
          candidateMatricula: null,
          team: teamDisplay,
          equipe: teamRoot,
          date: formattedDate,
          dateIso,
          data: formattedDate,
          time: `${horaInicio} - ${horaFim}`,
          horaInicio,
          horaFim,
          location: roomName,
          local: roomName,
          roomName,
          mode: 'Presencial',
          interviewer: secondary ? `${primary.name} & ${secondary.name}` : primary.name,
          interviewerId: primary.id,
          interviewer2Id: secondary?.id || null,
          interviewer2Name: secondary?.name || null,
          interviewerIds: chosen.map((c) => c.id),
          backupEvaluators: [],
          backupEvaluatorIds: [],
          status: 'disponivel',
          autoGenerated: true,
        };

        generated.push(newSlot);
        workingSlots.push(newSlot);
        keptAdding = true;
      }
    }
  }

  const warnings = [];
  if (generated.length < safeNeeded) {
    warnings.push(
      `Foram gerados ${generated.length} de ${safeNeeded} horário(s) necessários devido ao limite de 3 por avaliador, 3 por sala/horário ou falta de PCH presencial de segunda a sexta.`
    );
  }

  return { generated, warnings };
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
