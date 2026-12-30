// ============================================================
// authService.js
// Funções de autenticação que conversam com o Firebase.
//
// Por que ter esse arquivo separado?
//   Para deixar as telas (Login.jsx, Signup.jsx) limpas e simples.
//   As telas chamam as funções daqui, sem precisar saber os
//   detalhes de como o Firebase funciona por baixo dos panos.
//
// Funções disponíveis:
//   - cadastrarUsuario(dados) → cria conta e salva perfil
//   - fazerLogin(email, senha) → autentica o usuário
//   - fazerLogout() → encerra a sessão
// ============================================================

import {
  createUserWithEmailAndPassword,   // Criar conta nova no Firebase Auth
  signInWithEmailAndPassword,       // Fazer login com e-mail e senha
  signOut,                          // Fazer logout (encerrar sessão)
} from 'firebase/auth';

import {
  doc,          // Referência para um documento específico no Firestore
  setDoc,       // Salvar/criar um documento no Firestore
  getDoc,       // Buscar um documento específico
  getDocs,      // Buscar vários documentos de uma query
  query,        // Criar uma consulta filtrada
  collection,   // Referência para uma coleção inteira
  where,        // Filtro de igualdade para queries
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';

import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';

// Importa os 2 serviços que configuramos no firebase.js
import { auth, db, storage } from './firebase';
import { resolveInitialTraineeCargo } from '../config/pseTeams';
import { normalizarMatricula } from '../config/cursosCefet';

// ─────────────────────────────────────────────────────────────
// FUNÇÃO 1: cadastrarUsuario
// Recebe todos os dados do formulário do Signup.jsx
//
// O que ela faz (em ordem):
//   1. Cria a conta de autenticação no Firebase Auth (e-mail + senha)
//   2. Pega o UID único gerado para esse usuário
//   3. Monta automaticamente o vínculo de Trainee da equipe/subequipe escolhida
//   4. Salva o perfil completo no banco de dados Firestore
//   5. Retorna o usuário criado (ou lança um erro se falhar)
// ─────────────────────────────────────────────────────────────
export async function cadastrarUsuario(dados) {
  // DIDÁTICO [ETAPA 3.1]: Resolve a equipe-mãe ('CS' ou 'RAS'), a subequipe ('IA', 'Combate', etc.)
  // e o cargo inicial de Trainee ('CS-TEC-GER-TRA' ou 'RAS-TEC-GER-TRA') a partir da opção escolhida.
  const vinculoTrainee = resolveInitialTraineeCargo(dados.team);
  const matriculaNormalizada = normalizarMatricula(dados.matricula);

  // Passo 1: Verifica se a matrícula já está em uso na Tabela Espelho.
  const matriculaRef = doc(db, 'public_matriculas', matriculaNormalizada);
  const matriculaSnap = await getDoc(matriculaRef);

  let isReenrollment = false;
  let uid = null;

  if (matriculaSnap.exists()) {
    // Passo 2: Matrícula existe. Faz login para confirmar identidade e ganhar permissão de leitura.
    // A flag 'isReenrolling' avisa ao AuthContext para não expulsar o usuário bloqueado
    // enquanto o cadastro ainda está em andamento (evita race condition).
    try {
      sessionStorage.setItem('isReenrolling', 'true');

      const credencial = await signInWithEmailAndPassword(auth, dados.email, dados.password);
      uid = credencial.user.uid;

      const existingUserSnap = await getDoc(doc(db, 'users', uid));
      const existingStatus = existingUserSnap.data()?.pseStatus;

      if (existingStatus === 'bloqueado') {
        // Re-inscrição detectada: limpa o bloqueio, atualiza dados pessoais e vínculo de Trainee da nova equipe
        isReenrollment = true;
        await updateDoc(doc(db, 'users', uid), {
          nome: dados.name,
          telefone: dados.telefone,
          genero: dados.genero,
          dataNascimento: dados.dataNascimento,
          pcd: dados.pcd === 'sim',
          neurodivergente: dados.neurodivergente,
          equipes: [vinculoTrainee.equipe],
          cargosAtivos: [vinculoTrainee.cargoItem],
          pseStatus: null
        });
      } else {
        const erro = new Error('Matrícula já cadastrada e em uso ativo.');
        erro.code = 'auth/matricula-duplicada';
        throw erro;
      }
    } catch (err) {
      sessionStorage.removeItem('isReenrolling');
      if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        err.code = 'auth/wrong-password';
      }
      throw err;
    }
  }

  if (!isReenrollment) {
    // Passo 3: Matrícula nova — cria conta no Firebase Auth e perfil no Firestore já vinculado como Trainee da subequipe.
    const credencial = await createUserWithEmailAndPassword(auth, dados.email, dados.password);
    uid = credencial.user.uid;

    await setDoc(doc(db, 'users', uid), {
      nome: dados.name,
      email: dados.email,
      matricula: matriculaNormalizada,
      telefone: dados.telefone,
      equipes: [vinculoTrainee.equipe],
      cargosAtivos: [vinculoTrainee.cargoItem],
      genero: dados.genero,
      dataNascimento: dados.dataNascimento,
      pcd: dados.pcd === 'sim',
      neurodivergente: dados.neurodivergente,
      cargo: 'trainee',
      pseHistory: [],
      criadoEm: serverTimestamp(),
    });
  }

  // Passo 4: Cria a inscrição (application) para o PSE atual.
  // DIDÁTICO: Na etapa de inscrição, todo candidato nasce com status 'aprovado'
  // para estar confirmado e apto a avançar automaticamente para a Dinâmica de Grupo.
  const appRef = doc(collection(db, 'applications'));
  await setDoc(appRef, {
    userId: uid,
    edition: dados.edition,
    curso: dados.curso,
    periodo: dados.periodo,
    equipeDesejada: dados.team,
    status: "aprovado",
    etapaAtual: "inscricao",
    inscritoEm: serverTimestamp()
  });

  // Passo 5: Notificação de boas-vindas (opcional, mas orienta o candidato).
  await setDoc(doc(db, 'users', uid, 'notifications', 'profile-photo-recommendation'), {
    title: 'Complete seu perfil',
    description: 'É recomendável adicionar uma foto de perfil para as próximas etapas do processo seletivo, mas isso não é obrigatório.',
    statusBadgeText: 'Recomendação',
    statusBadgeVariant: 'info',
    avatarInitials: '📷',
    isRead: false,
    createdAt: serverTimestamp(),
  });

  // Passo 6: Registra a matrícula na tabela espelho para evitar cadastros duplicados.
  // DIDÁTICO [OPÇÃO A]: Registra apenas a flag de ocupação, eliminando o vazamento do UID
  await setDoc(doc(db, 'public_matriculas', matriculaNormalizada), {
    emUso: true,
    criadoEm: serverTimestamp()
  });

  sessionStorage.removeItem('isReenrolling');
}

// ─────────────────────────────────────────────────────────────
// FUNÇÃO 2: fazerLogin
// Autentica o usuário com e-mail e senha.
//
// O que ela faz:
//   1. Envia o e-mail e senha para o Firebase
//   2. O Firebase compara a senha criptografada no banco dele
//   3. Se correto: retorna os dados do usuário + cria a sessão
//   4. Se errado: lança um erro com um código (ex: 'auth/wrong-password')
//
// ATENÇÃO: O Login.jsx usa MATRÍCULA como campo visível, mas o
// Firebase Auth trabalha com E-MAIL internamente. Veja o comentário
// no Login.jsx sobre isso.
// ─────────────────────────────────────────────────────────────
export async function fazerLogin(email, senha) {
  const credencial = await signInWithEmailAndPassword(auth, email, senha);
  return credencial.user;
}

// ─────────────────────────────────────────────────────────────
// FUNÇÃO 3: fazerLogout
// Encerra a sessão do usuário.
//
// O que ela faz:
//   - Apaga a sessão ativa do Firebase no navegador
//   - O onAuthStateChanged no AuthContext.jsx detecta isso
//     e limpa o estado global automaticamente
// ─────────────────────────────────────────────────────────────
export async function fazerLogout() {
  await signOut(auth);
}

// Envia a foto escolhida ao Storage e guarda sua URL no perfil do usuário.
export async function atualizarFotoPerfil(userId, file) {
  const photoRef = ref(storage, `profile-photos/${userId}/${Date.now()}-${file.name}`);
  await uploadBytes(photoRef, file, { contentType: file.type });
  const photoURL = await getDownloadURL(photoRef);
  await updateDoc(doc(db, 'users', userId), { photoURL });
  return photoURL;
}

// ─────────────────────────────────────────────────────────────
// DICIONÁRIO DE ERROS DO FIREBASE (traduzidos para português)
// Use isso para mostrar mensagens amigáveis ao usuário.
//
// Exemplo de uso:
//   catch (erro) {
//     const msg = ERROS_FIREBASE[erro.code] || 'Erro inesperado.';
//     setError(msg);
//   }
// ─────────────────────────────────────────────────────────────
export const ERROS_FIREBASE = {
  'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
  'auth/invalid-email': 'E-mail inválido. Verifique o formato.',
  'auth/user-not-found': 'E-mail não encontrado. Verifique ou cadastre-se.',
  'auth/wrong-password': 'Senha incorreta. Tente novamente.',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/weak-password': 'A senha deve ter pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/matricula-duplicada': 'Esta matrícula já está cadastrada.',
};
