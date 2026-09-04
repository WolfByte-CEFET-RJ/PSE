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

// ─────────────────────────────────────────────────────────────
// FUNÇÃO 1: cadastrarUsuario
// Recebe todos os dados do formulário do Signup.jsx
//
// O que ela faz (em ordem):
//   1. Cria a conta de autenticação no Firebase Auth (e-mail + senha)
//   2. Pega o UID único gerado para esse usuário
//   3. Salva o perfil completo no banco de dados Firestore
//   4. Retorna o usuário criado (ou lança um erro se falhar)
// ─────────────────────────────────────────────────────────────
export async function cadastrarUsuario(dados) {
  // Passo 0: Verifica se a matrícula já está em uso na Tabela Espelho.
  // Faz a leitura direta do documento da matrícula. Muito mais rápido e seguro!
  const matriculaRef = doc(db, 'public_matriculas', dados.matricula);
  const matriculaSnap = await getDoc(matriculaRef);

  if (matriculaSnap.exists()) {
    // Lança erro com código customizado (tratado no ERROS_FIREBASE abaixo)
    const erro = new Error('Matrícula já cadastrada.');
    erro.code = 'auth/matricula-duplicada';
    throw erro;
  }

  // Passo 1: Cria a conta com e-mail e senha.
  // O Firebase criptografa a senha automaticamente — você NUNCA vê ela salva!
  const credencial = await createUserWithEmailAndPassword(
    auth,
    dados.email,
    dados.password
  );

  // Passo 2: Pega o UID único gerado pelo Firebase para esse usuário.
  // Exemplo de UID: "k8J9a2m1xyzABCDEF123"
  const uid = credencial.user.uid;

  // Passo 3: Salva o perfil completo na coleção "users" do Firestore.
  // doc(db, 'users', uid) → "na coleção 'users', documento com ID = uid"
  await setDoc(doc(db, 'users', uid), {
    nome:             dados.name,
    email:            dados.email,
    matricula:        dados.matricula,
    telefone:         dados.telefone,
    equipes:          [],
    genero:           dados.genero,
    dataNascimento:   dados.dataNascimento,
    pcd:              dados.pcd === 'sim',
    neurodivergente:  dados.neurodivergente,
    cargo:            'trainee',
    pseHistory:       [],
    criadoEm:         serverTimestamp(),
  });

  const appRef = doc(collection(db, 'applications'));
  await setDoc(appRef, {
    userId: uid,
    edition: dados.edition || "26.1",
    curso: dados.curso,
    periodo: dados.periodo,
    equipeDesejada: dados.team,
    status: "pendente",
    etapaAtual: "inscricao",
    inscritoEm: serverTimestamp()
  });

  // A foto é opcional, mas esta notificação orienta o novo participante.
  await setDoc(doc(db, 'users', uid, 'notifications', 'profile-photo-recommendation'), {
    title: 'Complete seu perfil',
    description: 'É recomendável adicionar uma foto de perfil para as próximas etapas do processo seletivo, mas isso não é obrigatório.',
    statusBadgeText: 'Recomendação',
    statusBadgeVariant: 'info',
    avatarInitials: '📷',
    isRead: false,
    createdAt: serverTimestamp(),
  });

  // Salva a matrícula na tabela espelho para "trancar" essa matrícula
  await setDoc(doc(db, 'public_matriculas', dados.matricula), {
    userId: uid,
    criadoEm: serverTimestamp()
  });

  // Passo 4: Retorna os dados do usuário recém-criado
  return credencial.user;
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
  'auth/email-already-in-use':   'Este e-mail já está cadastrado.',
  'auth/invalid-email':          'E-mail inválido. Verifique o formato.',
  'auth/user-not-found':         'E-mail não encontrado. Verifique ou cadastre-se.',
  'auth/wrong-password':         'Senha incorreta. Tente novamente.',
  'auth/invalid-credential':     'E-mail ou senha incorretos.',
  'auth/weak-password':          'A senha deve ter pelo menos 6 caracteres.',
  'auth/too-many-requests':      'Muitas tentativas. Aguarde alguns minutos.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/matricula-duplicada':    'Esta matrícula já está cadastrada.',
};
