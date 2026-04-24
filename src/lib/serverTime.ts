/**
 * Firebase Server Time Utility
 *
 * Writes a serverTimestamp() to Firestore once per session, reads it back,
 * then stores the offset (serverMs - clientMs). All subsequent calls to
 * getServerNow() apply that offset so comparisons use server-authoritative time.
 *
 * Security Rules requirement:
 *   match /_system/timesync {
 *     allow write: if request.auth != null;
 *     allow read:  if request.auth != null;
 *   }
 */

import { doc, setDoc, getDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { SERVER_TIME_CONFIG } from '../config/env';

let _offsetMs = 0;
let _synced = false;

export async function syncServerOffset(): Promise<void> {
  if (_synced) return;
  try {
    const ref = doc(db, SERVER_TIME_CONFIG.collection, SERVER_TIME_CONFIG.docId);
    const clientBefore = Date.now();
    await setDoc(ref, { [SERVER_TIME_CONFIG.field]: serverTimestamp() }, { merge: true });
    const snap = await getDoc(ref);
    const clientAfter = Date.now();
    const ts = snap.data()?.[SERVER_TIME_CONFIG.field] as Timestamp | undefined;
    if (ts) {
      // Use midpoint of round-trip as the client reference
      const clientMid = Math.floor((clientBefore + clientAfter) / 2);
      _offsetMs = ts.toMillis() - clientMid;
      _synced = true;
    }
  } catch {
    // Network failure or rules block — fall back to client time (offset stays 0)
    _synced = true;
  }
}

/** Returns current time adjusted by cached server offset. */
export function getServerNow(): Date {
  return new Date(Date.now() + _offsetMs);
}

/** Offset in ms (positive = server ahead of client). */
export function getServerOffsetMs(): number {
  return _offsetMs;
}

/** Whether the server offset has been resolved (success or fallback). */
export function isSynced(): boolean {
  return _synced;
}

export type SyncState = 'synced' | 'pending';

/** Current sync state — useful for diagnostics. */
export function getSyncState(): SyncState {
  return _synced ? 'synced' : 'pending';
}
