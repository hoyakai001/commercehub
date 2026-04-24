import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import DevControlPanel from './components/DevControlPanel';
import { getDocFromServer, doc } from 'firebase/firestore';
import { db } from './firebase';
import { ToastProvider } from './hooks/useToast';
import { syncServerOffset } from './lib/serverTime';
import { DevControlProvider } from './lib/devControl';

// Sync server time offset before rendering (non-blocking; falls back to client time on failure)
syncServerOffset().then(() => {
  console.log('✅ Server time offset synced');
}).catch(() => {});

// 測試 Firestore 連線
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log('✅ Firestore connection test successful');
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('❌ Firestore is offline. Please check your Firebase configuration or network.');
    } else {
      console.warn('⚠️ Firestore connection test warning:', error);
    }
  }
}
testConnection();

createRoot(document.getElementById('root')!).render(
  <DevControlProvider>
    <ToastProvider>
      <App />
      {import.meta.env.DEV && <DevControlPanel />}
    </ToastProvider>
  </DevControlProvider>,
);
