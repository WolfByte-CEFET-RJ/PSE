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

