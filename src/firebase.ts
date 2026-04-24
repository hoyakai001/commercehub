import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { ENV } from './config/env';

const app = initializeApp(ENV.firebase);

export const db = getFirestore(app, ENV.firebase.databaseId || undefined);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
