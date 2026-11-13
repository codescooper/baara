import type { AppState } from './sync';

type Store = Pick<Storage, 'setItem' | 'getItem'>;
const keyFor = (identity: string) => `baara-restore-checkpoint:${identity}`;
export function saveRestoreCheckpoint(identity: string, state: AppState, store: Store = localStorage) {
  if (!identity) throw new Error('Connectez-vous avant une restauration.');
  const encoded = JSON.stringify({ version: 1, savedAt: new Date().toISOString(), state });
  store.setItem(keyFor(identity), encoded);
  if (store.getItem(keyFor(identity)) !== encoded) throw new Error('La copie de sécurité locale n’a pas pu être conservée.');
}
export function loadRestoreCheckpoint(identity: string, store: Store = localStorage): AppState | null {
  if (!identity) return null;
  const raw = store.getItem(keyFor(identity));
  if (!raw) return null;
  const record = JSON.parse(raw);
  if (record.version !== 1 || !record.state || !['products', 'sales', 'expenses', 'credits'].every(key => Array.isArray(record.state[key]))) throw new Error('Copie de sécurité locale invalide.');
  return record.state as AppState;
}

