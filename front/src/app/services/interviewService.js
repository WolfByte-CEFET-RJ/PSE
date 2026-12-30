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

export const DEFAULT_INTERVIEW_ROOM = 'Sala do Ramo / Sala do IEEE';
export const MAX_INTERVIEWS_PER_ROOM_SLOT = 3;
export const MAX_SLOTS_PER_EVALUATOR = 3;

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

function normalizeDateKey(dateStr) {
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

function extractSlotTimes(slot) {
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

