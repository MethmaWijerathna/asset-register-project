import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStore, transition, warrantyState, counts, validDate } from './lifecycle.js';
import { loadStore, saveStore } from '../hooks/useAssetStore.js';
const fixture = () => ({ assets: [{ id: 'a', tag: 'TAG-1', name: 'Laptop', category: 'Laptop', serial: 'S1', condition: 'Good', department: 'IT', location: 'HQ', status: 'available' }], employees: [{ id: 'e', employeeId: 'EMP-1', name: 'Alex', email: 'alex@example.com', title: 'Engineer', status: 'Active' }], suppliers: [], assignments: [], maintenance: [], warranties: [], logs: [], requests: [{ id: 'keep' }] });
const assign = db => transition(db, { type: 'assign', record: { assetId: 'a', employeeId: 'e', date: '2026-09-01' } });
test('assignment, service, return during service and completion update atomically', () => {
  const original = fixture(); let db = assign(original); assert.equal(original.assignments.length, 0); assert.equal(db.assets[0].status, 'assigned');
  assert.deepEqual(counts(db), { available: 0, assigned: 1, under: 0, empWith: 1, empWithout: 0 });
  assert.throws(() => assign(db), /unavailable/);
  db = transition(db, { type: 'service', record: { assetId: 'a', issue: 'Screen', vendor: 'Fix', opened: '2026-09-02' } });
  assert.equal(db.assets[0].status, 'under_maintenance'); assert.equal(db.assignments[0].status, 'active');
  assert.throws(() => transition(db, { type: 'service', record: { assetId: 'a', issue: 'Screen', vendor: 'Fix', opened: '2026-09-02' } }), /already/);
  db = transition(db, { type: 'return', id: db.assignments[0].id, record: { returnDate: '2026-09-03' } }); assert.equal(db.assets[0].status, 'under_maintenance');
  assert.equal(transition(db, { type: 'return', id: db.assignments[0].id }), db);
  db = transition(db, { type: 'complete', id: db.maintenance[0].id, record: { completed: '2026-09-04' } }); assert.equal(db.assets[0].status, 'available'); assert.equal(db.assignments[0].returnDate, '2026-09-03'); assert.deepEqual(db.requests, original.requests);
});
test('completion preserves active custody; editing cannot bypass it', () => {
  let db = assign(fixture()); assert.throws(() => transition(db, { type: 'saveAsset', record: { ...db.assets[0], status: 'retired' } }), /custody/);
  assert.throws(() => transition(db, { type: 'saveEmployee', record: { ...db.employees[0], status: 'Offboarded' } }), /Return all/);
  db = transition(db, { type: 'service', record: { assetId: 'a', issue: 'Screen', vendor: 'Fix', opened: '2026-09-02' } });
  db = transition(db, { type: 'complete', id: db.maintenance[0].id, record: { completed: '2026-09-04' } }); assert.equal(db.assets[0].status, 'assigned');
  db = transition(db, { type: 'saveEmployee', record: { ...db.employees[0], name: 'Renamed' } }); assert.equal(db.assignments[0].employeeId, 'e'); assert.equal(db.employees[0].id, 'e');
});
test('required fields, identifier uniqueness, status, email and dates validate', () => {
  const db = fixture();
  assert.throws(() => transition(db, { type: 'saveAsset', record: { ...db.assets[0], id: undefined, tag: 'tag-1' } }), /already exists/);
  assert.throws(() => transition(db, { type: 'saveAsset', record: { ...db.assets[0], name: '  ' } }), /required/);
  assert.throws(() => transition(db, { type: 'saveEmployee', record: { ...db.employees[0], email: 'bad' } }), /email/);
  assert.throws(() => transition(db, { type: 'saveEmployee', record: { ...db.employees[0], id: undefined } }), /already exists/);
  assert.throws(() => transition(db, { type: 'assign', record: { assetId: 'a', employeeId: 'e', date: '2026-02-30' } }), /calendar/);
  db.employees[0].status = 'Offboarded'; assert.throws(() => assign(db), /active employee/);
  for (const status of ['retired', 'lost_stolen']) { db.assets[0].status = status; assert.throws(() => transition(db, { type: 'service', record: { assetId: 'a', issue: 'x', vendor: 'x', opened: '2026-09-01' } }), /cannot enter/); }
});
test('calendar expiry yesterday, today, +30 and +31 boundaries', () => {
  assert.deepEqual(['2026-08-31', '2026-09-01', '2026-10-01', '2026-10-02'].map(end => warrantyState(end, '2026-09-01').status), ['expired', 'expiring', 'expiring', 'active']);
  assert.equal(warrantyState('bad').days, null); assert.equal(validDate('2025-02-29'), false); assert.equal(validDate('2024-02-29'), true);
  assert.throws(() => transition(fixture(), { type: 'warranty', record: { assetId: 'a', provider: 'Cover', start: '2026-09-02', end: '2026-09-01' } }), /precede/);
});
test('legacy unique names resolve, ambiguity is preserved without guessing', () => {
  const db = fixture(); db.assignments.push({ id: 'old', asset: 'Laptop', employee: 'Alex', status: 'active' }); db.warranties.push({ id: 'w', asset: 'Unknown' });
  let result = normalizeStore(db); assert.equal(result.db.assignments[0].assetId, 'a'); assert.equal(result.db.assignments[0].employeeId, 'e'); assert.equal(result.db.assignments[0].asset, 'Laptop'); assert.equal(result.issues.length, 2); assert.equal(db.assignments[0].assetId, undefined);
  db.employees.push({ ...db.employees[0], id: 'e2' }); result = normalizeStore(db); assert.equal(result.db.assignments[0].employeeId, undefined); assert.match(result.issues.join(' '), /unique match/);
});
test('history blocks deletion, unreferenced asset can be deleted', () => {
  assert.equal(transition(fixture(), { type: 'deleteAsset', id: 'a' }).assets.length, 0);
  assert.throws(() => transition(assign(fixture()), { type: 'deleteAsset', id: 'a' }), /history/);
  const db = fixture(); db.warranties.push({ id: 'legacy', asset: 'Laptop' }); assert.throws(() => transition(db, { type: 'deleteAsset', id: 'a' }), /history/);
});
test('legacy backup precedes conversion and corrupt or failed storage is preserved', () => {
  const raw = JSON.stringify(fixture()); const data = new Map([['assetflow', raw]]); const storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  assert.equal(loadStore(storage, fixture()).blocked, false); assert.equal([...data.values()].includes(raw), true); assert.equal(JSON.parse(data.get('assetflow')).schemaVersion, 2);
  data.set('assetflow', '{broken'); assert.equal(loadStore(storage, fixture()).blocked, true); assert.equal(data.get('assetflow'), '{broken');
  data.set('assetflow', raw); storage.setItem = () => { throw new Error('Quota exceeded'); }; assert.equal(loadStore(storage, fixture()).blocked, true); assert.equal(data.get('assetflow'), raw);
});
test('warranty creation and editing retain one stable record and validate before writes', () => {
  let db = transition(fixture(), { type: 'warranty', record: { assetId: 'a', provider: 'Cover', start: '2026-01-01', end: '2026-12-31' } });
  const id = db.warranties[0].id;
  db = transition(db, { type: 'warranty', record: { ...db.warranties[0], provider: 'Updated cover', end: '2027-12-31' } });
  assert.equal(db.warranties.length, 1); assert.equal(db.warranties[0].id, id); assert.equal(db.warranties[0].provider, 'Updated cover');
  assert.throws(() => transition(db, { type: 'warranty', record: { ...db.warranties[0], end: '2025-01-01' } }), /precede/);
});
test('completed service is idempotent and explicit supplier clearing survives normalization', () => {
  let db = fixture(); db.suppliers.push({ id: 's', name: 'Supplier' }); db.assets[0].supplierId = 's'; db.assets[0].supplier = 'Supplier';
  db = transition(db, { type: 'saveAsset', record: { ...db.assets[0], supplierId: '' } });
  assert.equal(normalizeStore(db).db.assets[0].supplierId, ''); assert.equal(db.assets[0].supplier, '');
  db = transition(db, { type: 'service', record: { assetId: 'a', vendor: 'Fix', issue: 'Screen', opened: '2026-01-01' } });
  db = transition(db, { type: 'complete', id: db.maintenance[0].id, record: { completed: '2026-01-02' } });
  assert.equal(transition(db, { type: 'complete', id: db.maintenance[0].id, record: { completed: '2026-01-03' } }), db);
});
test('explicit repair preserves legacy values, recomputes issues, and rejects custody conflicts', () => {
  let db = fixture(); db.assignments.push({ id: 'legacy', asset: 'Unknown asset', employee: 'Unknown employee', date: '2026-01-01', status: 'active' });
  let state = { ...normalizeStore(db), blocked: false }; assert.equal(state.issues.length, 2);
  const storage = { getItem() { return null; }, setItem() {} };
  state = saveStore(storage, state, x => transition(x, { type: 'repair', dataset: 'assignments', id: 'legacy', record: { assetId: 'a', employeeId: 'e' } }));
  assert.equal(state.issues.length, 0); assert.equal(state.db.assignments[0].asset, 'Unknown asset'); assert.equal(state.db.assets[0].status, 'assigned');
  db = state.db; db.assignments.push({ id: 'second', status: 'active', asset: 'Unknown', employee: 'Unknown' });
  assert.throws(() => transition(db, { type: 'repair', dataset: 'assignments', id: 'second', record: { assetId: 'a', employeeId: 'e' } }), /another active assignment/);
  db.maintenance.push({ id: 'm', asset: 'Unknown', status: 'In service' });
  db = transition(db, { type: 'repair', dataset: 'maintenance', id: 'm', record: { assetId: 'a' } }); assert.equal(db.assets[0].status, 'under_maintenance');
  db.maintenance.push({ id: 'm2', status: 'In service' }); assert.throws(() => transition(db, { type: 'repair', dataset: 'maintenance', id: 'm2', record: { assetId: 'a' } }), /another open service/);
  db.warranties.push({ id: 'w', asset: 'Unknown' }); db = transition(db, { type: 'repair', dataset: 'warranties', id: 'w', record: { assetId: 'a' } }); assert.equal(db.warranties[0].assetId, 'a'); assert.equal(db.warranties[0].asset, 'Unknown');
});
test('save-time quota failure leaves committed data and state untouched', () => {
  const state = { ...normalizeStore(fixture()), blocked: false }; const raw = JSON.stringify(state.db);
  const storage = { value: raw, getItem() { return raw; }, setItem() { throw new Error('Quota exceeded'); } };
  assert.throws(() => saveStore(storage, state, assign), /Quota exceeded/);
  assert.equal(storage.value, raw); assert.equal(state.db.assignments.length, 0); assert.equal(state.db.assets[0].status, 'available');
});
test('a stale tab cannot overwrite a newer saved register', () => {
  const original = { ...normalizeStore(fixture()), raw: 'snapshot', blocked: false };
  const storage = { getItem: () => 'newer data', setItem() { throw new Error('should not write'); } };
  assert.throws(() => saveStore(storage, original, assign), /another tab/);
});
test('invalid datasets and duplicate IDs are blocked before loading', () => {
  const bad = fixture(); bad.requests = null;
  assert.throws(() => normalizeStore(bad), /Invalid requests/);
  const duplicate = fixture(); duplicate.assets.push({ ...duplicate.assets[0] });
  assert.throws(() => normalizeStore(duplicate), /duplicate IDs/);
});
test('legacy terminal conflicts remain visible and missing dates can be repaired', () => {
  const db = fixture(); db.assets[0].status = 'retired';
  db.assignments.push({ id: 'legacy', assetId: 'a', employeeId: 'e', status: 'active' });
  const result = normalizeStore(db);
  assert.equal(result.db.assets[0].status, 'retired');
  assert.match(result.issues.join(' '), /terminal status conflicts/);
  assert.match(result.issues.join(' '), /assignment date needs repair/);
  db.assets[0].status = 'assigned';
  const repaired = transition(db, { type: 'repair', dataset: 'assignments', id: 'legacy', record: { assetId: 'a', employeeId: 'e', date: '2026-01-01' } });
  assert.equal(repaired.assignments[0].date, '2026-01-01');
});
