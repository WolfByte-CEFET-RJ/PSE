import {
  collection,
  doc,
  addDoc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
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
  await updateDoc(ref, { status, observacaoGestor });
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

    // Marca a inscrição para deletar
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

  // 4. Limpar Slots de Entrevista
  const intSessQ = query(collection(db, 'interview_slots'), where('edition', '==', edition));
  const intSessSnap = await getDocs(intSessQ);
  // (Nota: as interview_evaluations precisariam ser apagadas. 
  // No modelo não tem edition nela explicitamente, então buscaríamos por slotId.
  // Fica como tarefa avançada caso existam muitos dados).
  intSessSnap.forEach(d => batch.delete(d.ref));

  // 5. Commit de todas as exclusões e atualizações
  await batch.commit();
}
