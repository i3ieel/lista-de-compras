// Lista de Compras (beta) — login oficial, mesmo projeto Firebase
// gratuito (Spark, sem cartão/Blaze) do Minha Escala e da i3-Store:
// calendario-de-escala-v1. A conta é a mesma dos outros aplicativos.
//
// PENDENTE (passo do Gabriel, antes do primeiro build publicado):
// registrar o aplicativo Android com.gabriel.listadecompras nesse
// projeto Firebase, adicionar o SHA-1 da chave de assinatura própria
// deste app e baixar o google-services.json final para a raiz do
// projeto (e o appId abaixo passa a ser o desse registro). Sem isso,
// e-mail/senha já funciona e o Google mostra erro amigável
// (DEVELOPER_ERROR) em vez de quebrar.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, User, createUserWithEmailAndPassword, deleteUser,
  getAuth, initializeAuth, onAuthStateChanged, sendPasswordResetEmail,
  signInWithCredential, signInWithEmailAndPassword, signOut, updateProfile,
  // @ts-ignore — exportado na build React Native do Firebase Auth
  getReactNativePersistence,
} from 'firebase/auth';
import { doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { AppData, emptyData, normalizeData } from './lib';

const firebaseConfig = {
  apiKey: 'AIzaSyAyDz3VXZYp-XfvHXMTAlwSfUD3PFOmqIc',
  authDomain: 'calendario-de-escala-v1.firebaseapp.com',
  projectId: 'calendario-de-escala-v1',
  storageBucket: 'calendario-de-escala-v1.firebasestorage.app',
  messagingSenderId: '610370187971',
  // appId do registro Android com.gabriel.listadecompras (a preencher
  // com o google-services.json final; vazio não impede e-mail/senha).
  appId: '',
};
export const GOOGLE_WEB_CLIENT_ID =
  '610370187971-9gnrfakdtht5017gogvg34aeai9kmtvk.apps.googleusercontent.com';

const app = initializeApp(firebaseConfig);
let auth: ReturnType<typeof getAuth>;
try {
  auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
} catch {
  auth = getAuth(app); // já inicializado (recarregamento)
}
export const firebaseAuth = auth;
export const db = getFirestore(app);

try {
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: false });
} catch {
  // módulo nativo ausente (Expo Go): o login mostra erro amigável
}

export type CloudUser = User;
export const watchAuth = (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb);

export async function signInWithGoogle(): Promise<User> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const res = await GoogleSignin.signIn();
  if (res.type === 'cancelled') throw new Error('cancelled');
  const idToken = res.data.idToken;
  if (!idToken) throw new Error('no-id-token');
  const cred = GoogleAuthProvider.credential(idToken);
  return (await signInWithCredential(auth, cred)).user;
}
export async function signInEmail(email: string, password: string): Promise<User> {
  return (await signInWithEmailAndPassword(auth, email, password)).user;
}
export async function createEmail(name: string, email: string, password: string): Promise<User> {
  const out = await createUserWithEmailAndPassword(auth, email, password);
  if (name.trim()) { try { await updateProfile(out.user, { displayName: name.trim() }); } catch {} }
  return out.user;
}
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export async function signOutAll() {
  try { await GoogleSignin.signOut(); } catch {}
  await signOut(auth);
}
export const deleteAuthUser = () =>
  auth.currentUser ? deleteUser(auth.currentUser) : Promise.resolve();

// Dados na nuvem em documento próprio deste app (não mistura com o
// documento do Minha Escala): users/{uid} ganha o campo listaCompras.
// As regras já publicadas (cada usuário só lê/escreve o próprio
// documento) cobrem este campo sem mudança.
export interface CloudDoc { data: AppData; savedAt: string }
export async function loadCloudData(uid: string): Promise<CloudDoc | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const v: any = snap.data();
  if (!v?.listaCompras) return null;
  return {
    data: normalizeData(v.listaCompras.data ?? emptyData()),
    savedAt: v.listaCompras.savedAt ?? '',
  };
}
export async function saveCloudData(
  uid: string, data: AppData, profile: { name: string; email: string },
) {
  await setDoc(doc(db, 'users', uid), {
    listaCompras: { data, savedAt: new Date().toISOString() },
    name: profile.name, email: profile.email,
  }, { merge: true });
}
export async function deleteCloudData(uid: string) {
  // Apaga só os dados deste app; o documento é compartilhado com o
  // Minha Escala, então nunca deleteDoc aqui.
  await setDoc(doc(db, 'users', uid), { listaCompras: null }, { merge: true });
}
export function friendlyAuthError(e: any): string {
  const code = String(e?.code ?? e?.message ?? '');
  if (code.includes('cancelled') || code.includes('SIGN_IN_CANCELLED')) return 'Login cancelado.';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found'))
    return 'E-mail ou senha incorretos. Confira e tente de novo.';
  if (code.includes('invalid-email')) return 'Digite um e-mail válido.';
  if (code.includes('email-already-in-use')) return 'Já existe uma conta com esse e-mail. Faça login ou recupere a senha.';
  if (code.includes('weak-password')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (code.includes('too-many-requests')) return 'Muitas tentativas. Espere um pouco e tente de novo.';
  if (code.includes('network-request-failed') || code.includes('unavailable'))
    return 'Sem conexão com a internet. Confira a rede e tente de novo.';
  if (code.includes('account-exists-with-different-credential'))
    return 'Esse e-mail já tem conta com senha. Entre com e-mail e senha.';
  if (code.includes('DEVELOPER_ERROR') || code.includes('10:') || code.includes('12500'))
    return 'O login com Google ainda precisa do cadastro da Lista de Compras no Firebase (pacote com.gabriel.listadecompras + SHA-1). Avise o Gabriel.';
  if (code.includes('permission-denied'))
    return 'A nuvem recusou o acesso. As regras do banco de dados ainda precisam ser publicadas no Firebase.';
  if (code.includes('requires-recent-login'))
    return 'Por segurança, saia e entre de novo antes de apagar a conta.';
  return 'Não consegui entrar agora. Tente de novo em instantes.';
}
