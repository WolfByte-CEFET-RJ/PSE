import {
  collection,
  doc,
  addDoc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';

const SLOTS_COL = 'interview_slots';
const EVALUATIONS_COL = 'interview_evaluations';
const TEMPLATES_COL = 'interview_templates';
const ROOMS_COL = 'interview_rooms';
const INTENTIONS_COL = 'interview_intentions';

export const DEFAULT_INTERVIEW_ROOM = 'Sala do Ramo / Sala do IEEE';
export const MAX_INTERVIEWS_PER_ROOM_SLOT = 3;
export const MAX_SLOTS_PER_EVALUATOR = 3;
export const INTERVIEW_HOURS = ['08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21'];

export function isDefaultInterviewRoom(roomName) {
  const clean = String(roomName ?? '').trim().toLowerCase();
  if (!clean) return true;
  return (
    clean.includes('sala do ramo') ||
    clean.includes('sala do ieee') ||
    clean === 'ieee'
  );
}

/** Verifica se uma data (YYYY-MM-DD ou DD/MM/YYYY) cai em um sábado (getDay() === 6). */
export function isSaturdayDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const trimmed = dateStr.trim();
  let dt = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    dt = new Date(y, m - 1, d);
  } else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) {
    const [d, m, y] = trimmed.split('/').map(Number);
    dt = new Date(y, m - 1, d);
  }
  return Boolean(dt && !Number.isNaN(dt.getTime()) && dt.getDay() === 6);
}

export function normalizeDateKey(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const br = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) {
    return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  }
  return trimmed;
}

function parseMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function extractSlotTimes(slot) {
  let start = slot?.horaInicio;
  let end = slot?.horaFim;
  if ((!start || !end) && typeof slot?.time === 'string') {
    const parts = slot.time.split(/\s*-\s*/);
    start = start || parts[0];
    end = end || parts[1];
  }
  return { startMin: parseMinutes(start), endMin: parseMinutes(end) };
}

export function timesOverlap(startA, endA, startB, endB) {
  const sA = typeof startA === 'number' ? startA : parseMinutes(startA);
  const eA = typeof endA === 'number' ? endA : parseMinutes(endA);
  const sB = typeof startB === 'number' ? startB : parseMinutes(startB);
  const eB = typeof endB === 'number' ? endB : parseMinutes(endB);
  if (sA === null || eA === null || sB === null || eB === null) return false;
  return sA < eB && eA > sB;
}

export function getSlotAssignedEvaluatorIds(slot) {
  const ids = new Set();
  if (Array.isArray(slot?.interviewerIds)) {
    slot.interviewerIds.filter(Boolean).forEach((id) => ids.add(id));
  }
  if (slot?.interviewerId) ids.add(slot.interviewerId);
  if (slot?.interviewer2Id) ids.add(slot.interviewer2Id);
  if (slot?.entrevistadorId) ids.add(slot.entrevistadorId);
  return Array.from(ids);
}

/** Conta quantos horários de entrevista um avaliador já possui na edição. */
export function getEvaluatorSlotCount(slots = [], evaluatorId, excludeSlotId = null) {
  if (!evaluatorId) return 0;
  return slots.filter(
    (s) => s.id !== excludeSlotId && getSlotAssignedEvaluatorIds(s).includes(evaluatorId)
  ).length;
}

/** Verifica se o avaliador já tem outra entrevista sobreposta na mesma data. */
export function hasEvaluatorTimeConflict(
  slots = [],
  dateStr,
  horaInicio,
  horaFim,
  evaluatorId,
  excludeSlotId = null
) {
  if (!evaluatorId || !dateStr || !horaInicio || !horaFim) return false;
  const targetDate = normalizeDateKey(dateStr);
  return slots.some((s) => {
    if (s.id === excludeSlotId) return false;
    if (!getSlotAssignedEvaluatorIds(s).includes(evaluatorId)) return false;
    if (normalizeDateKey(s.dateIso || s.data || s.date) !== targetDate) return false;
    const { startMin, endMin } = extractSlotTimes(s);
    return timesOverlap(horaInicio, horaFim, startMin, endMin);
  });
}

/** Conta quantas entrevistas presenciais já estão na mesma sala no mesmo dia e intervalo. */
export function getRoomSlotOverlapCount(
  slots = [],
  dateStr,
  horaInicio,
  horaFim,
  roomName,
  excludeSlotId = null
) {
  if (!dateStr || !horaInicio || !horaFim || !roomName) return 0;
  const targetDate = normalizeDateKey(dateStr);
  const targetRoom = String(roomName).trim().toLowerCase();
  return slots.filter((s) => {
    if (s.id === excludeSlotId) return false;
    if (isOnlineInterviewSlot(s.local || s.location, s.mode)) return false;
    if (normalizeDateKey(s.dateIso || s.data || s.date) !== targetDate) return false;
    const slotRoom = String(s.roomName || s.local || s.location || '').trim().toLowerCase();
    if (slotRoom !== targetRoom) return false;
    const { startMin, endMin } = extractSlotTimes(s);
    return timesOverlap(horaInicio, horaFim, startMin, endMin);
  }).length;
}

// --- Slots de Entrevista ---

// DIDÁTICO: Identifica se o horário de entrevista é online ou contém link de videochamada,
// evitando que URLs de reunião fiquem expostas publicamente para candidatos não agendados.
export function isOnlineInterviewSlot(slotOrLocation, mode) {
  const loc = String(slotOrLocation || '').trim();
  return (
    mode === 'Online (Remoto)' ||
    /^https?:\/\//i.test(loc) ||
    /meet\.google\.com|zoom\.us|teams\.microsoft\.com/i.test(loc)
  );
}

// DIDÁTICO: Busca o link privado da videochamada na subcoleção protegida (/private/access).
// Pelo Firestore Rules, somente a Banca ou o candidato dono do agendamento consegue ler este documento.
export async function getSlotPrivateAccess(slotId) {
  if (!slotId) return null;
  try {
    const snap = await getDoc(doc(db, SLOTS_COL, slotId, 'private', 'access'));
    return snap.exists() ? snap.data()?.meetingLink || null : null;
  } catch (_err) {
    return null;
  }
}

export async function createInterviewSlot(data, uid) {
  const sanitized = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v === undefined ? null : v])
  );

  const rawLocation = sanitized.location ?? sanitized.local ?? '';
  const isOnline = isOnlineInterviewSlot(rawLocation, sanitized.mode);
  const publicLocation = isOnline ? PUBLIC_ONLINE_LABEL : rawLocation;

  // DIDÁTICO: Nunca gravamos nome, e-mail, matrícula ou link de videochamada no documento público do slot.
  const docRef = await addDoc(collection(db, SLOTS_COL), {
    ...sanitized,
    candidateName: null,
    candidateEmail: null,
    candidateMatricula: null,
    location: publicLocation,
    local: publicLocation,
    hasPrivateLink: isOnline,
    status: sanitized.status || 'agendada',
    criadoPor: uid || null,
    criadoEm: serverTimestamp(),
  });

  if (isOnline && rawLocation) {
    await setDoc(doc(db, SLOTS_COL, docRef.id, 'private', 'access'), {
      meetingLink: rawLocation,
      criadoPor: uid || null,
      criadoEm: serverTimestamp(),
    });
  }

  return docRef;
}

export async function getInterviewSlotsByEdition(edition) {
  const editionStr = String(edition);
  const editionNum = Number(edition);
  const searchValues = Array.from(new Set([edition, editionStr, !isNaN(editionNum) ? editionNum : null].filter(Boolean)));
  const q = query(collection(db, SLOTS_COL), where('edition', 'in', searchValues));
  const snap = await getDocs(q);
  const rawSlots = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  // DIDÁTICO: Para a Banca (Gestores e Avaliadores), enriquecemos os slots online com o link real
  return await Promise.all(
    rawSlots.map(async (slot) => {
      if (slot.hasPrivateLink || isOnlineInterviewSlot(slot.location || slot.local, slot.mode)) {
        const meetingLink = await getSlotPrivateAccess(slot.id);
        if (meetingLink) {
          return { ...slot, meetingLink };
        }
      }
      return slot;
    })
  );
}

// DIDÁTICO: Texto exibido publicamente no lugar do link real da videochamada
export const PUBLIC_ONLINE_LABEL = 'Sala Virtual (Link liberado ao agendar)';

/**
 * DIDÁTICO: "Saneamento" de slots antigos (criados antes da blindagem).
 * Slots legados podem conter nome/e-mail do candidato e o link do Meet/Zoom no documento público.
 * Quando um Gestor abre a tela de entrevistas, movemos o link para /private/access e apagamos
 * os dados pessoais do documento público. Retorna o slot já limpo (com os dados legados apenas em memória).
 */
export async function sanitizeLegacySlot(slot) {
  const rawLoc = String(slot.location ?? slot.local ?? '').trim();
  const hasPII = Boolean(slot.candidateName || slot.candidateEmail || slot.candidateMatricula);
  const leaksLink = Boolean(rawLoc) && rawLoc !== PUBLIC_ONLINE_LABEL && isOnlineInterviewSlot(rawLoc, slot.mode);

  if (!hasPII && !leaksLink) return slot;

  const updates = { candidateName: null, candidateEmail: null, candidateMatricula: null };
  let meetingLink = slot.meetingLink || null;

  if (leaksLink) {
    await setDoc(
      doc(db, SLOTS_COL, slot.id, 'private', 'access'),
      { meetingLink: rawLoc, migradoEm: serverTimestamp() },
      { merge: true }
    );
    updates.location = PUBLIC_ONLINE_LABEL;
    updates.local = PUBLIC_ONLINE_LABEL;
    updates.hasPrivateLink = true;
    meetingLink = rawLoc;
  }

  await updateDoc(doc(db, SLOTS_COL, slot.id), updates);

  return {
    ...slot,
    ...updates,
    meetingLink,
    // Mantidos só em memória (tela do gestor) como fallback de exibição
    legacyCandidateName: slot.candidateName || null,
    legacyCandidateEmail: slot.candidateEmail || null,
  };
}

export async function updateInterviewSlot(slotId, data) {
  const ref = doc(db, SLOTS_COL, slotId);
  await updateDoc(ref, data);
}

export async function deleteInterviewSlot(slotId) {
  try {
    await deleteDoc(doc(db, SLOTS_COL, slotId, 'private', 'access'));
  } catch (_err) {
    // Ignora caso o slot seja presencial e não tenha subdocumento privado
  }
  const ref = doc(db, SLOTS_COL, slotId);
  await deleteDoc(ref);
}

// --- Avaliações ---

export async function createInterviewEvaluation(data) {
  const sanitized = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v === undefined ? null : v])
  );
  return await addDoc(collection(db, EVALUATIONS_COL), {
    ...sanitized,
    avaliadoEm: serverTimestamp()
  });
}

export async function getEvaluationsByCandidate(candidateId) {
  const q = query(collection(db, EVALUATIONS_COL), where('candidateId', '==', candidateId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// --- Templates / Perguntas da Entrevista ---

export async function getTemplates(edition) {
  try {
    const snap = await getDocs(collection(db, TEMPLATES_COL));
    const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (edition) {
      const filtered = all.filter(d => !d.edition || String(d.edition) === String(edition));
      return filtered.length > 0 ? filtered : all;
    }
    return all;
  } catch (err) {
    console.warn('[interviewService] Erro ao carregar templates:', err);
    return [];
  }
}

export async function createTemplateQuestion(data) {
  const sanitized = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v === undefined ? null : v])
  );
  return await addDoc(collection(db, TEMPLATES_COL), {
    ...sanitized,
    criadoEm: serverTimestamp()
  });
}

export async function updateTemplateQuestion(questionId, data) {
  const sanitized = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v === undefined ? null : v])
  );
  const ref = doc(db, TEMPLATES_COL, questionId);
  await updateDoc(ref, {
    ...sanitized,
    atualizadoEm: serverTimestamp()
  });
}

export async function deleteTemplateQuestion(questionId) {
  const ref = doc(db, TEMPLATES_COL, questionId);
  await deleteDoc(ref);
}

// --- CRUD de Salas de Entrevista ---

export async function getInterviewRooms() {
  try {
    const snap = await getDocs(collection(db, ROOMS_COL));
    const rooms = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        if (Boolean(a.isDefault) !== Boolean(b.isDefault)) return a.isDefault ? -1 : 1;
        return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
      });
    return rooms;
  } catch (err) {
    console.warn('[interviewService] Erro ao carregar salas:', err);
    return [];
  }
}

export async function createInterviewRoom({ name, notes = '', isDefault = false }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Informe o nome da sala.');
  return await addDoc(collection(db, ROOMS_COL), {
    name: cleanName,
    notes: String(notes || '').trim(),
    isDefault: Boolean(isDefault),
    criadoEm: serverTimestamp(),
  });
}

export async function updateInterviewRoom(roomId, data) {
  const payload = { ...data, atualizadoEm: serverTimestamp() };
  if (typeof payload.name === 'string') payload.name = payload.name.trim();
  await updateDoc(doc(db, ROOMS_COL, roomId), payload);
}

export async function deleteInterviewRoom(roomId) {
  await deleteDoc(doc(db, ROOMS_COL, roomId));
}

// --- Coleta de Intenções dos Avaliadores (Etapa 1 da Entrevista) ---

const JS_WEEKDAY_LABELS = {
  1: { short: 'Seg', full: 'Segunda', pch: 'seg' },
  2: { short: 'Ter', full: 'Terça', pch: 'ter' },
  3: { short: 'Qua', full: 'Quarta', pch: 'qua' },
  4: { short: 'Qui', full: 'Quinta', pch: 'qui' },
  5: { short: 'Sex', full: 'Sexta', pch: 'sex' },
};

function toIsoDate(dt) {
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toBrDate(iso) {
  const [y, m, d] = String(iso).split('-');
  return `${d}/${m}/${y}`;
}

/**
 * Monta o ID determinístico da intenção do avaliador para evitar duplicatas
 * e facilitar a validação nas Security Rules.
 */
export function buildIntentionDocId(edition, dateIso, horaInicio, evaluatorId) {
  return `${String(edition).trim()}_${dateIso}_${horaInicio}_${evaluatorId}`;
}

/**
 * DIDÁTICO: Calcula a segunda-feira (YYYY-MM-DD) da semana atual ou da próxima semana.
 * Se hoje já for sábado/domingo e nextWeek for false, aponta para a próxima segunda-feira.
 */
export function getMondayOfWeekIso(referenceDate = new Date(), nextWeek = false) {
  const dt = new Date(referenceDate);
  dt.setHours(0, 0, 0, 0);
  const day = dt.getDay(); // 0=Dom, 1=Seg ... 6=Sáb
  let diffToMonday;
  if (day === 0) {
    diffToMonday = 1;
  } else if (day === 6) {
    diffToMonday = 2;
  } else {
    diffToMonday = 1 - day;
  }
  if (nextWeek) {
    diffToMonday += 7;
  }
  dt.setDate(dt.getDate() + diffToMonday);
  return toIsoDate(dt);
}

/**
 * DIDÁTICO: Gera `count` dias úteis consecutivos (Seg–Sex, pulando sábado/domingo)
 * a partir de `startFromIso` (YYYY-MM-DD). Usado tanto pelo gestor ao escolher a semana
 * quanto como fallback padrão caso ainda não haja dias configurados.
 */
export function buildWeekdaysFromStartIso(startFromIso = null, count = 5) {
  let cursor = new Date();
  if (startFromIso && /^\d{4}-\d{2}-\d{2}$/.test(startFromIso)) {
    const [y, m, d] = startFromIso.split('-').map(Number);
    cursor = new Date(y, m - 1, d);
  }
  cursor.setHours(0, 0, 0, 0);

  const safeLimit = Math.max(1, Number(count) || 5);
  const days = [];
  let safetyCounter = 0;

  while (days.length < safeLimit && safetyCounter < 30) {
    const wd = cursor.getDay();
    if (wd >= 1 && wd <= 5) {
      const dateIso = toIsoDate(cursor);
      const dateBr = toBrDate(dateIso);
      const meta = JS_WEEKDAY_LABELS[wd];
      const ddMm = dateBr.slice(0, 5);
      days.push({
        dateIso,
        dateBr,
        shortLabel: `${meta.short} ${ddMm}`,
        weekdayLabel: meta.full,
        weekdayPch: meta.pch,
      });
    }
    cursor.setDate(cursor.getDate() + 1);
    safetyCounter += 1;
  }

  return days;
}

/**
 * DIDÁTICO: Retorna os dias úteis (Seg–Sex, nunca sábado/domingo) da entrevista.
 * Se o gestor já definiu `activePse.interviewAllowedDays`, retorna TODOS os dias configurados
 * (1, 2 ou quantas semanas o gestor tiver adicionado), paginados de 5 em 5 nas grades visuais.
 */
export function getInterviewWeekdaysWindow(activePse, maxBusinessDays = 5, startFromIso = null) {
  if (
    !startFromIso &&
    Array.isArray(activePse?.interviewAllowedDays) &&
    activePse.interviewAllowedDays.length > 0
  ) {
    const configuredDays = Array.from(new Set(activePse.interviewAllowedDays))
      .filter((iso) => typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso))
      .sort((a, b) => a.localeCompare(b))
      .map((dateIso) => {
        const [y, m, d] = dateIso.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        const wd = dt.getDay();
        if (Number.isNaN(dt.getTime()) || wd < 1 || wd > 5) return null;
        const dateBr = toBrDate(dateIso);
        const meta = JS_WEEKDAY_LABELS[wd];
        return {
          dateIso,
          dateBr,
          shortLabel: `${meta.short} ${dateBr.slice(0, 5)}`,
          weekdayLabel: meta.full,
          weekdayPch: meta.pch,
        };
      })
      .filter(Boolean);

    if (configuredDays.length > 0) {
      return configuredDays;
    }
  }

  return buildWeekdaysFromStartIso(startFromIso, maxBusinessDays);
}

/** Lista todas as intenções de avaliadores da edição atual. */
export async function getIntentionsByEdition(edition) {
  if (!edition) return [];
  const snap = await getDocs(
    query(collection(db, INTENTIONS_COL), where('edition', '==', String(edition)))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      if (a.dateIso !== b.dateIso) return String(a.dateIso || '').localeCompare(String(b.dateIso || ''));
      return String(a.horaInicio || '').localeCompare(String(b.horaInicio || ''));
    });
}

/**
 * DIDÁTICO: Calcula a ocupação física de todas as salas em um bloco (data + horário),
 * somando WolfByte + WolfBotz. Evita contagem dupla caso uma intenção já tenha virado slot.
 * Cada sala aceita no máximo 3 entrevistas simultâneas no mesmo dia e horário.
 */
export function getTimeBlockRoomCapacity({
  dateIso,
  horaInicio,
  horaFim,
  rooms = [],
  intentions = [],
  slots = [],
}) {
  const roomNames =
    Array.isArray(rooms) && rooms.length > 0
      ? rooms.map((r) => (typeof r === 'string' ? r : r.name)).filter(Boolean)
      : [DEFAULT_INTERVIEW_ROOM];
  const uniqueRooms = Array.from(new Set(roomNames));
  const maxCapacity = uniqueRooms.length * MAX_INTERVIEWS_PER_ROOM_SLOT;
  const targetDate = normalizeDateKey(dateIso);

  const existingSlotIds = new Set(slots.map((s) => s.id));

  // 1. Slots presenciais já criados nesse dia/intervalo
  const overlappingSlots = slots.filter((s) => {
    if (isOnlineInterviewSlot(s.local || s.location, s.mode)) return false;
    if (normalizeDateKey(s.dateIso || s.data || s.date) !== targetDate) return false;
    const { startMin, endMin } = extractSlotTimes(s);
    return timesOverlap(horaInicio, horaFim, startMin, endMin);
  });

  // 2. Intenções ainda não convertidas em slot nesse dia/intervalo
  const pendingIntentions = intentions.filter((int) => {
    if (int.slotId && existingSlotIds.has(int.slotId)) return false;
    if (normalizeDateKey(int.dateIso || int.date) !== targetDate) return false;
    return timesOverlap(horaInicio, horaFim, int.horaInicio, int.horaFim);
  });

  const occupied = overlappingSlots.length + pendingIntentions.length;
  return {
    occupied,
    maxCapacity,
    remaining: Math.max(0, maxCapacity - occupied),
    isFull: occupied >= maxCapacity,
    roomCount: uniqueRooms.length,
    roomNames: uniqueRooms,
  };
}

/**
 * Registra uma intenção de entrevista do avaliador (sem limite de quantidade por avaliador).
 * Valida apenas sábado, conflito simultâneo do próprio avaliador e capacidade física (3/sala).
 */
export async function saveEvaluatorIntention({
  edition,
  dateIso,
  horaInicio,
  horaFim,
  evaluatorId,
  evaluatorName,
  teamRoot,
  teamLabel,
  rooms = [],
  existingIntentions = [],
  existingSlots = [],
  allowedDays = [],
}) {
  if (!edition || !dateIso || !horaInicio || !horaFim || !evaluatorId) {
    throw new Error('Dados incompletos para registrar intenção.');
  }
  if (isSaturdayDate(dateIso)) {
    throw new Error('Entrevistas não podem ser marcadas aos sábados (escolha de segunda a sexta).');
  }
  if (Array.isArray(allowedDays) && allowedDays.length > 0 && !allowedDays.includes(dateIso)) {
    throw new Error('Este dia não está entre os dias liberados pela gestão para entrevistas.');
  }

  // Bloqueia apenas conflito simultâneo do próprio avaliador no mesmo dia/horário
  const hasOwnIntentionConflict = existingIntentions.some(
    (int) =>
      int.evaluatorId === evaluatorId &&
      normalizeDateKey(int.dateIso || int.date) === normalizeDateKey(dateIso) &&
      timesOverlap(horaInicio, horaFim, int.horaInicio, int.horaFim)
  );
  const hasOwnSlotConflict = hasEvaluatorTimeConflict(
    existingSlots,
    dateIso,
    horaInicio,
    horaFim,
    evaluatorId
  );
  if (hasOwnIntentionConflict || hasOwnSlotConflict) {
    throw new Error('Você já possui uma intenção ou entrevista neste mesmo dia e horário.');
  }

  const capacity = getTimeBlockRoomCapacity({
    dateIso,
    horaInicio,
    horaFim,
    rooms,
    intentions: existingIntentions,
    slots: existingSlots,
  });
  if (capacity.isFull) {
    throw new Error(
      `Horário lotado: todas as ${capacity.roomCount} sala(s) já atingiram o limite de ${MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas neste horário.`
    );
  }

  const intentionId = buildIntentionDocId(edition, dateIso, horaInicio, evaluatorId);
  const payload = {
    edition: String(edition),
    dateIso,
    date: toBrDate(dateIso),
    horaInicio,
    horaFim,
    evaluatorId,
    evaluatorName: evaluatorName || 'Avaliador',
    teamRoot: teamRoot || 'CS',
    teamLabel: teamLabel || 'WolfByte',
    slotId: null,
    criadoEm: serverTimestamp(),
  };

  await setDoc(doc(db, INTENTIONS_COL, intentionId), payload);
  return { id: intentionId, ...payload };
}

/**
 * Remove uma intenção do avaliador.
 * Bloqueia caso já tenha virado slot e algum trainee já tenha agendado aquele horário.
 */
export async function removeEvaluatorIntention({
  intention,
  existingSlots = [],
  canDeleteSlot = false,
  onDeleteAgenda = null,
}) {
  if (!intention?.id) return { removedSlotId: null };

  const linkedSlot = intention.slotId
    ? existingSlots.find((s) => s.id === intention.slotId)
    : null;

  if (linkedSlot?.candidateId) {
    throw new Error('Um trainee já agendou este horário. Contate a gestão para remanejar.');
  }

  if (linkedSlot) {
    if (!canDeleteSlot) {
      throw new Error('Este horário já está aberto para trainees. Solicite à gestão para removê-lo.');
    }
    await deleteInterviewSlot(linkedSlot.id);
    if (linkedSlot.agendaEventId && onDeleteAgenda) {
      await onDeleteAgenda(linkedSlot.agendaEventId).catch(() => null);
    }
  }

  await deleteDoc(doc(db, INTENTIONS_COL, intention.id));
  return { removedSlotId: linkedSlot?.id || null };
}

/**
 * DIDÁTICO: Converte as intenções ainda não publicadas em slots reais em `interview_slots`,
 * preenchendo automaticamente até 3 entrevistas na Sala A, depois até 3 na Sala B, etc.
 * 1 intenção declarada = 1 vaga de entrevista disponível para trainees da equipe.
 */
export async function publishIntentionsToSlots({
  edition,
  intentions = [],
  existingSlots = [],
  rooms = [],
  createdByUid = null,
  onPublishAgenda = null,
}) {
  const roomNames =
    Array.isArray(rooms) && rooms.length > 0
      ? Array.from(new Set(rooms.map((r) => (typeof r === 'string' ? r : r.name)).filter(Boolean)))
      : [DEFAULT_INTERVIEW_ROOM];

  const existingSlotIds = new Set(existingSlots.map((s) => s.id));
  const pending = intentions
    .filter((int) => !(int.slotId && existingSlotIds.has(int.slotId)))
    .sort((a, b) => {
      if (a.dateIso !== b.dateIso) return String(a.dateIso).localeCompare(String(b.dateIso));
      return String(a.horaInicio).localeCompare(String(b.horaInicio));
    });

  const workingSlots = [...existingSlots];
  const createdSlots = [];
  const updatedIntentionMap = {};
  const skipped = [];

  for (const int of pending) {
    if (isSaturdayDate(int.dateIso)) {
      skipped.push({ id: int.id, reason: 'Sábado não permitido.' });
      continue;
    }

    if (hasEvaluatorTimeConflict(workingSlots, int.dateIso, int.horaInicio, int.horaFim, int.evaluatorId)) {
      skipped.push({ id: int.id, reason: `${int.evaluatorName} já tem entrevista nesse horário.` });
      continue;
    }

    // Preenche sequencialmente: até 3 na Sala 1, depois até 3 na Sala 2, etc.
    const assignedRoom = roomNames.find(
      (r) => getRoomSlotOverlapCount(workingSlots, int.dateIso, int.horaInicio, int.horaFim, r) < MAX_INTERVIEWS_PER_ROOM_SLOT
    );
    if (!assignedRoom) {
      skipped.push({
        id: int.id,
        reason: `Todas as salas atingiram ${MAX_INTERVIEWS_PER_ROOM_SLOT} entrevistas em ${int.date} às ${int.horaInicio}.`,
      });
      continue;
    }

    const slotPayload = {
      edition: String(edition),
      candidateId: null,
      candidateName: null,
      candidateEmail: null,
      candidateMatricula: null,
      team: int.teamLabel || 'WolfByte',
      equipe: int.teamRoot || 'CS',
      date: int.date || toBrDate(int.dateIso),
      dateIso: int.dateIso,
      data: int.date || toBrDate(int.dateIso),
      time: `${int.horaInicio} - ${int.horaFim}`,
      horaInicio: int.horaInicio,
      horaFim: int.horaFim,
      location: assignedRoom,
      local: assignedRoom,
      roomName: assignedRoom,
      mode: 'Presencial',
      interviewer: int.evaluatorName || 'Avaliador',
      interviewerId: int.evaluatorId,
      interviewer2Id: null,
      interviewer2Name: null,
      interviewerIds: [int.evaluatorId],
      backupEvaluators: [],
      backupEvaluatorIds: [],
      intentionId: int.id,
      status: 'disponivel',
    };

    const docRef = await addDoc(collection(db, SLOTS_COL), {
      ...slotPayload,
      hasPrivateLink: false,
      criadoPor: createdByUid || null,
      criadoEm: serverTimestamp(),
    });

    let agendaEventId = null;
    if (onPublishAgenda) {
      try {
        agendaEventId = await onPublishAgenda(docRef.id, slotPayload);
        if (agendaEventId) {
          await updateDoc(doc(db, SLOTS_COL, docRef.id), { agendaEventId }).catch(() => null);
        }
      } catch (_err) {
        // Não bloqueia publicação do slot se a agenda falhar
      }
    }

    await updateDoc(doc(db, INTENTIONS_COL, int.id), { slotId: docRef.id }).catch(() => null);

    const finalizedSlot = { id: docRef.id, ...slotPayload, agendaEventId };
    createdSlots.push(finalizedSlot);
    workingSlots.push(finalizedSlot);
    updatedIntentionMap[int.id] = docRef.id;
  }

  return { createdSlots, updatedIntentionMap, skipped };
}

