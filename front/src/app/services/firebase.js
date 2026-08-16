// ============================================================
// firebase.js
// Arquivo de conexão central com o Firebase.
//
// O que ele faz:
//   - Lê as chaves secretas do arquivo .env.local
//   - Inicializa o Firebase com essas chaves
//   - Exporta os 2 serviços que usaremos no projeto:
//       auth → cuida de login, cadastro e sessão
//       db   → cuida do banco de dados (Firestore)
//
// Como usar em outros arquivos:
//   import { auth, db } from '../services/firebase';
//
// Este arquivo é criado UMA VEZ e nunca mais modificado.
// ============================================================

import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

// Configuração do projeto Firebase.
// Os valores vêm do arquivo .env.local (ficam ocultos no código).
// O prefixo VITE_ é obrigatório para o Vite conseguir ler as variáveis.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// 1. Inicializa o Firebase com as configurações acima.
//    Pense nisto como "ligar" a conexão com o Google.
const app = initializeApp(firebaseConfig);

// 2. Exporta o serviço de Autenticação.
//    Usado para: login, cadastro, logout e verificação de sessão.
export const auth = getAuth(app);

// 3. Exporta o serviço de Banco de Dados (Firestore).
//    Usado para: salvar perfis, salas, inscrições etc.
export const db = getFirestore(app);

// Armazenamento de arquivos, usado para as fotos de perfil.
export const storage = getStorage(app);
