import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  query,
  where,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';

const APPS_COL = 'applications';
const USERS_COL = 'users';

// --- CRUD Básico de Inscrições ---

export async function getApplicationsByEdition(edition) {
  const q = query(collection(db, APPS_COL), where('edition', '==', edition));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function updateApplicationStatus(appId, status, observacaoGestor = '') {
  const ref = doc(db, APPS_COL, appId);
  // DIDÁTICO: Remove observacaoGestor do documento principal (visível ao próprio candidato)
  // e salva anotações internas exclusivamente na subcoleção privada da banca (/private/notes).
  await updateDoc(ref, { status, observacaoGestor: deleteField() });
  if (observacaoGestor) {
    await setDoc(
      doc(db, APPS_COL, appId, 'private', 'notes'),
      { geral: observacaoGestor, atualizadoEm: serverTimestamp() },
      { merge: true }
    );
  }
}

// --- Anotações Internas da Banca (privadas) ---
// DIDÁTICO: O candidato tem permissão de LER a própria inscrição (applications/{appId}).
// Por isso, anotações internas da gestão NÃO podem ficar no documento principal: qualquer
// candidato veria a observação pela aba Network (F12). Guardamos em applications/{appId}/private/notes,
// que pelas Security Rules só a Banca consegue ler.

/**
 * Busca as anotações privadas de uma inscrição. Retorna {} se não existir ou sem permissão.
 */
export async function getManagerNotes(appId) {
  if (!appId) return {};
  try {
    const snap = await getDoc(doc(db, APPS_COL, appId, 'private', 'notes'));
    return snap.exists() ? snap.data() : {};
  } catch (_err) {
    return {};
  }
}

/**
 * Salva a anotação de uma etapa ('dinamica' | 'entrevista' | 'case') e remove a versão
 * antiga (legada) que ficava exposta no documento principal da inscrição.
 */
export async function saveManagerNote(appId, stage, text) {
  await setDoc(
    doc(db, APPS_COL, appId, 'private', 'notes'),
    { [stage]: text, atualizadoEm: serverTimestamp() },
    { merge: true }
  );

  // DIDÁTICO: Migração automática — apaga o campo legado visível ao candidato
  try {
    await updateDoc(doc(db, APPS_COL, appId), { observacaoGestor: deleteField() });
  } catch (_err) { /* ignora se não existir */ }

  if (stage === 'dinamica') {
    try {
      await updateDoc(doc(db, APPS_COL, appId), { 'historicoEtapas.dinamica.observacaoGestor': deleteField() });
    } catch (_err) { /* ignora se não existir */ }
  }
}

// --- Funções Especiais ---

/**
 * Avança todos os candidatos com status 'aprovado' da etapa atual para a próxima.
 */
export async function avancarEtapa(edition, etapaAtual, proximaEtapa) {
  const q = query(
    collection(db, APPS_COL),
    where('edition', '==', edition),
    where('etapaAtual', '==', etapaAtual),
    where('status', '==', 'aprovado')
  );

  const snap = await getDocs(q);
  if (snap.empty) return 0;

  const batch = writeBatch(db);
  let count = 0;

  snap.forEach((document) => {
    batch.update(document.ref, {
      etapaAtual: proximaEtapa,
      status: 'pendente', // Reseta o status para a nova etapa
      [`historicoEtapas.${etapaAtual}`]: {
        status: 'aprovado',
        avancouEm: new Date(),
      }
    });
    count++;
  });

  await batch.commit();
  return count;
}

/**
 * Fecha o PSE, salva o histórico nos usuários e limpa as coleções de edição.
 */
export async function fecharPSE(edition) {
  const batch = writeBatch(db);

  // 1. Atualizar histórico nos usuários e marcar applications para deleção
  const appsQuery = query(collection(db, APPS_COL), where('edition', '==', edition));
  const appsSnap = await getDocs(appsQuery);

  for (const applicationDoc of appsSnap.docs) {
    const appData = applicationDoc.data();

    // Atualiza o histórico no usuário correspondente
    const userRef = doc(db, USERS_COL, appData.userId);
    const userSnap = await getDoc(userRef);


    if (userSnap.exists()) {
      const userData = userSnap.data();
      const currentHistory = userData.pseHistory || [];
      const newHistoryItem = {
        edition: appData.edition,
        status: appData.status,
        lastStage: appData.etapaAtual,
        team: appData.equipeDesejada
      };

      const updateData = {
        pseHistory: [...currentHistory, newHistoryItem]
      };

      // COMO VAI FICAR:
      // Se passou da última etapa com sucesso, vira membro automaticamente
      if (appData.status === 'aprovado' && appData.etapaAtual === 'case') {
        updateData.cargo = 'membro';
      } else {
        // Qualquer outro candidato não-aprovado será totalmente bloqueado da plataforma
        updateData.pseStatus = 'bloqueado';
      }
      batch.update(userRef, updateData);


    } else {
      // console.warn(`[fecharPSE] Usuário não encontrado para a inscrição ${applicationDoc.id}. Pulando.`);
    }

    // Marca a inscrição e suas anotações privadas da banca para deletar
    batch.delete(doc(db, APPS_COL, applicationDoc.id, 'private', 'notes'));
    batch.delete(applicationDoc.ref);
  }

  // 2. Limpar Avaliações Dinâmicas
  const dynEvalQ = query(collection(db, 'dynamic_evaluations'), where('edition', '==', edition));
  const dynEvalSnap = await getDocs(dynEvalQ);
  dynEvalSnap.forEach(d => batch.delete(d.ref));

  // 3. Limpar Sessões Dinâmicas e Subcoleções
  const dynSessQ = query(collection(db, 'dynamic_sessions'), where('edition', '==', edition));
  const dynSessSnap = await getDocs(dynSessQ);

  for (const sessionDoc of dynSessSnap.docs) {
    const sessionId = sessionDoc.id;

    // Deletar subcoleção groups
    const groupsSnap = await getDocs(collection(db, `dynamic_sessions/${sessionId}/groups`));
    groupsSnap.forEach(d => batch.delete(d.ref));

    // Deletar subcoleção attendance
    const attendanceSnap = await getDocs(collection(db, `dynamic_sessions/${sessionId}/attendance`));
    attendanceSnap.forEach(d => batch.delete(d.ref));

    // Deletar a sessão em si
    batch.delete(sessionDoc.ref);
  }

  // 4. Limpar Slots de Entrevista (incluindo links privados de videochamada)
  const intSessQ = query(collection(db, 'interview_slots'), where('edition', '==', edition));
  const intSessSnap = await getDocs(intSessQ);
  // (Nota: as interview_evaluations precisariam ser apagadas. 
  // No modelo não tem edition nela explicitamente, então buscaríamos por slotId.
  // Fica como tarefa avançada caso existam muitos dados).
  intSessSnap.forEach((d) => {
    batch.delete(doc(db, 'interview_slots', d.id, 'private', 'access'));
    batch.delete(d.ref);
  });

  // 5. Commit de todas as exclusões e atualizações
  await batch.commit();
}
