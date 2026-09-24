import { useRef, useState } from 'react';
import { normalizeStore, transition } from '../lib/lifecycle.js';
export function loadStore(storage, seed) {
  try {
    const raw = storage.getItem('assetflow'); if (!raw) return { ...normalizeStore(seed), raw: null, error: '', blocked: false };
    const parsed = JSON.parse(raw); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Stored data is not a database.');
    if (parsed.schemaVersion && parsed.schemaVersion !== 2) throw new Error('Unsupported schema version.');
    const result = normalizeStore({ ...seed, ...parsed });
    if (parsed.schemaVersion !== 2) { const backup = `assetflow.backup.${Date.now()}`; storage.setItem(backup, raw); storage.setItem('assetflow', JSON.stringify(result.db)); }
    return { ...result, raw: storage.getItem('assetflow'), error: '', blocked: false };
  } catch (e) { return { ...normalizeStore(seed), error: `Saved data could not be loaded or converted: ${e.message} Original content is preserved. Fix browser storage and reload. This preview is read-only.`, blocked: true }; }
}
export function useAssetStore(seed) {
  const [state, setState] = useState(() => loadStore(localStorage, seed)); const current = useRef(state); current.current = state;
  const commit = transform => {
    try { current.current = saveStore(localStorage, current.current, transform); setState(current.current); return true; }
    catch (e) { current.current = { ...current.current, error: e.message }; setState(current.current); throw e; }
  };
  return { ...state, commit, act: action => commit(db => transition(db, action)), update: (key, value) => commit(db => ({ ...db, [key]: typeof value === 'function' ? value(db[key]) : value })), addLog: (action, entity, description) => commit(db => ({ ...db, logs: [{ id: crypto.randomUUID(), action, entity, description, time: 'Just now' }, ...db.logs] })) };
}
export function saveStore(storage, state, transform) {
  if (state.blocked) throw new Error(state.error);
  const currentRaw = storage.getItem('assetflow');
  if (state.raw !== undefined && currentRaw !== state.raw) throw new Error('This register changed in another tab. Reload this page before saving.');
  const result = normalizeStore(transform(state.db));
  const raw = JSON.stringify(result.db);
  storage.setItem('assetflow', raw);
  return { ...state, ...result, raw, error: '' };
}
