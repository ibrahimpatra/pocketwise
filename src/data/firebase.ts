// Only import this module dynamically (from effects) so it never runs during static prerendering.
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import {
  collection, doc, Firestore, getFirestore, initializeFirestore, memoryLocalCache, onSnapshot,
  persistentLocalCache, persistentMultipleTabManager, writeBatch,
} from 'firebase/firestore';
import { COLLECTIONS, Settings } from '@/lib/types';
import { Backend, CHUNK, clean, Entity, Op } from './backend';
import { firebaseConfig } from './config';

let app: FirebaseApp | null = null;
let firestore: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!app) app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return app;
}

export function getFirebaseAuth(): Auth {
  return getAuth(getFirebaseApp());
}

function getDb(): Firestore {
  if (firestore) return firestore;
  const a = getFirebaseApp();
  try {
    firestore = initializeFirestore(a, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      ignoreUndefinedProperties: true,
    });
  } catch {
    try {
      // e.g. IndexedDB unavailable (private mode) or Firestore already initialised
      firestore = initializeFirestore(a, { localCache: memoryLocalCache(), ignoreUndefinedProperties: true });
    } catch {
      firestore = getFirestore(a);
    }
  }
  return firestore;
}

export function createFirebaseBackend(uid: string): Backend {
  const db = getDb();
  const colRef = (c: string) => collection(db, 'users', uid, c);
  const settingsRef = doc(db, 'users', uid, 'meta', 'settings');

  return {
    kind: 'firebase',
    subscribe(onSnap, onError) {
      const unsubs: (() => void)[] = [];
      const fail = (e: Error) => onError(e);
      for (const col of COLLECTIONS) {
        unsubs.push(
          onSnapshot(colRef(col), (snap) => {
            onSnap({ col, items: snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Entity) });
          }, fail),
        );
      }
      unsubs.push(
        onSnapshot(settingsRef, { includeMetadataChanges: true }, (snap) => {
          // A missing doc served from the local cache may just mean "not downloaded yet" (new device):
          // wait for the server's answer before deciding this is a brand-new user.
          if (!snap.exists() && snap.metadata.fromCache) return;
          onSnap({ col: 'settings', settings: snap.exists() ? (snap.data() as Settings) : null });
        }, fail),
      );
      return () => unsubs.forEach((u) => u());
    },
    async commit(ops: Op[]) {
      for (let i = 0; i < ops.length; i += CHUNK) {
        const batch = writeBatch(db);
        for (const op of ops.slice(i, i + CHUNK)) {
          if (op.t === 'settings') batch.set(settingsRef, clean(op.value));
          else if (op.t === 'put') batch.set(doc(colRef(op.col), op.item.id), clean(op.item));
          else batch.delete(doc(colRef(op.col), op.id));
        }
        await batch.commit();
      }
    },
  };
}
