export const statuses = { available: 'Available', assigned: 'Assigned', under_maintenance: 'Under maintenance', damaged: 'Damaged', lost_stolen: 'Lost / stolen', retired: 'Retired / disposed' };
export const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function validDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value; }
export function warrantyState(end, today = localDate()) { if (!validDate(end)) return { days: null, status: 'needs_repair' }; const days = Math.round((Date.parse(end) - Date.parse(today)) / 86400000); return { days, status: days < 0 ? 'expired' : days <= 30 ? 'expiring' : 'active' }; }
const active = x => x.status === 'active';
export const openService = x => !['Complete', 'completed', 'complete'].includes(x.status);
const uid = () => globalThis.crypto.randomUUID();
function ensure(ok, message) { if (!ok) throw new Error(message); }
function requireFields(record, keys) { keys.forEach(key => ensure(String(record[key] ?? '').trim(), `${key} is required.`)); }
function dateCheck(value, name) { ensure(validDate(value), `${name} must be a valid calendar date.`); }
export function normalizeStore(input) {
  const db = structuredClone(input); const issues = [];
  for (const key of ['assets', 'employees', 'suppliers', 'requests', 'assignments', 'maintenance', 'warranties', 'purchaseOrders', 'departments', 'locations', 'logs']) {
    ensure(db[key] === undefined || Array.isArray(db[key]), `Invalid ${key} dataset.`);
    db[key] ||= [];
    if (db[key].some(row => row && typeof row === 'object')) {
      const ids = db[key].map(row => row?.id);
      ensure(ids.every(Boolean) && new Set(ids).size === ids.length, `Invalid or duplicate IDs in ${key}; repair saved data before editing.`);
    }
  }
  const resolve = (record, field, legacy, candidates, required = false) => {
    if (record[field]) { if (!candidates.some(x => x.id === record[field])) issues.push(`${record.id}: missing ${field} ${record[field]}`); return; }
    if (!record[legacy]) { if (required) issues.push(`${record.id}: missing ${field} needs repair.`); return; }
    const matches = candidates.filter(x => x.name === record[legacy]);
    if (matches.length === 1) record[field] = matches[0].id;
    else issues.push(`${record.id}: ${legacy} “${record[legacy]}” needs repair (no unique match).`);
  };
  for (const a of db.assets) { resolve(a, 'supplierId', 'supplier', db.suppliers); resolve(a, 'employeeId', 'employee', db.employees); }
  for (const key of ['assignments', 'maintenance', 'warranties']) for (const row of db[key]) {
    resolve(row, 'assetId', 'asset', db.assets, true);
    if (key === 'assignments') { resolve(row, 'employeeId', 'employee', db.employees, true); if (!validDate(row.date)) issues.push(`${row.id}: assignment date needs repair.`); if (active(row) && db.employees.find(e => e.id === row.employeeId)?.status === 'Offboarded') issues.push(`${row.id}: active custody belongs to an offboarded employee.`); }
    if (key === 'maintenance' && !validDate(row.opened)) issues.push(`${row.id}: maintenance opening date needs repair.`);
  }
  for (const asset of db.assets) {
    const custody = db.assignments.filter(x => x.assetId === asset.id && active(x));
    if (custody.length > 1) issues.push(`${asset.tag}: multiple active assignments need repair.`);
    const services = db.maintenance.filter(x => x.assetId === asset.id && openService(x));
    if (services.length > 1) issues.push(`${asset.tag}: multiple open service records need repair.`);
    if (['retired', 'lost_stolen'].includes(asset.status) && (services.length || custody.length)) issues.push(`${asset.tag}: terminal status conflicts with active custody or service.`);
    else if (services.length) asset.status = 'under_maintenance';
    else if (custody.length) asset.status = 'assigned';
  }
  db.schemaVersion = 2; return { db, issues };
}
export function counts(db) { const assignments = db.assignments.filter(x => active(x) && db.assets.some(a => a.id === x.assetId) && db.employees.some(e => e.id === x.employeeId)); const withAssets = new Set(assignments.map(x => x.employeeId)).size; return { available: db.assets.filter(x => x.status === 'available').length, assigned: assignments.length, under: db.assets.filter(x => x.status === 'under_maintenance').length, empWith: withAssets, empWithout: db.employees.length - withAssets }; }
export function transition(db, action) {
  const next = structuredClone(db); const r = Object.fromEntries(Object.entries(action.record || {}).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
  const assetById = id => { const a = next.assets.find(x => x.id === id); ensure(a, 'Select a valid asset.'); return a; };
  const custody = id => next.assignments.filter(x => x.assetId === id && active(x));
  const servicing = id => next.maintenance.some(x => x.assetId === id && openService(x));
  const setStatus = a => { a.status = servicing(a.id) ? 'under_maintenance' : custody(a.id).length ? 'assigned' : 'available'; a.employeeId = custody(a.id)[0]?.employeeId || ''; a.employee = next.employees.find(e => e.id === a.employeeId)?.name || ''; };
  if (action.type === 'saveAsset' || action.type === 'saveEmployee') {
    const asset = action.type === 'saveAsset'; const key = asset ? 'assets' : 'employees'; const unique = asset ? 'tag' : 'employeeId'; const old = next[key].find(x => x.id === r.id);
    requireFields(r, asset ? ['tag', 'name', 'category', 'serial', 'status', 'condition', 'department', 'location'] : ['employeeId', 'name', 'email', 'title', 'status']);
    ensure(!next[key].some(x => x.id !== r.id && String(x[unique]).toLowerCase() === r[unique].toLowerCase()), `That ${unique} already exists.`);
    if (asset) {
      ensure(statuses[r.status], 'Select a valid asset status.');
      const required = servicing(r.id) ? 'under_maintenance' : custody(r.id).length ? 'assigned' : null;
      ensure(!required || required === r.status, `Active custody/service requires status ${statuses[required]}. Use return or complete service first.`);
      ensure(required || !['assigned', 'under_maintenance'].includes(r.status) || old?.status === r.status, 'Use assignment or maintenance actions to set this status.');
      ensure(r.cost === '' || r.cost === undefined || Number.isFinite(Number(r.cost)) && Number(r.cost) >= 0, 'Cost must be a non-negative number.');
      if (r.purchaseDate) dateCheck(r.purchaseDate, 'Purchase date');
      if (r.supplierId) ensure(next.suppliers.some(s => s.id === r.supplierId), 'Select a valid supplier.');
      r.supplier = r.supplierId === '' ? '' : next.suppliers.find(s => s.id === r.supplierId)?.name || old?.supplier || ''; r.cost = r.cost === '' ? '' : Number(r.cost || 0);
    } else { ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email), 'Enter a valid email address.'); ensure(['Active', 'On Leave', 'Offboarded'].includes(r.status), 'Select an employment status.'); ensure(r.status !== 'Offboarded' || !next.assignments.some(x => x.employeeId === r.id && active(x)), 'Return all assigned assets before offboarding this employee.'); }
    const saved = { ...old, ...r, id: old?.id || uid() }; next[key] = old ? next[key].map(x => x.id === old.id ? saved : x) : [...next[key], saved];
  } else if (action.type === 'assign') {
    requireFields(r, ['assetId', 'employeeId', 'date']); dateCheck(r.date, 'Assignment date'); const a = assetById(r.assetId); const e = next.employees.find(x => x.id === r.employeeId);
    ensure(e?.status === 'Active', 'Select an active employee.'); ensure(a.status === 'available' && !custody(a.id).length && !servicing(a.id), 'Asset is unavailable or already has active custody.');
    next.assignments.push({ ...r, id: uid(), status: 'active' }); setStatus(a);
  } else if (action.type === 'return') {
    const row = next.assignments.find(x => x.id === action.id); ensure(row, 'Assignment not found.'); if (!active(row)) return db;
    dateCheck(r.returnDate, 'Return date'); ensure(r.returnDate >= row.date, 'Return date cannot precede assignment.'); const a = assetById(row.assetId); row.status = 'returned'; row.returnDate = r.returnDate; setStatus(a);
  } else if (action.type === 'service') {
    requireFields(r, ['assetId', 'issue', 'vendor', 'opened']); dateCheck(r.opened, 'Opened date'); const a = assetById(r.assetId);
    ensure(!['retired', 'lost_stolen'].includes(a.status), 'Retired or lost assets cannot enter maintenance.'); ensure(!servicing(a.id), 'Asset already has open service.'); next.maintenance.push({ ...r, id: uid(), status: 'In service' }); setStatus(a);
  } else if (action.type === 'complete') {
    const row = next.maintenance.find(x => x.id === action.id); ensure(row, 'Service not found.'); if (!openService(row)) return db; dateCheck(r.completed, 'Completion date'); ensure(r.completed >= row.opened, 'Completion cannot precede opening.'); const a = assetById(row.assetId); row.status = 'Complete'; row.completed = r.completed; setStatus(a);
  } else if (action.type === 'warranty') {
    requireFields(r, ['assetId', 'provider', 'start', 'end']); assetById(r.assetId); dateCheck(r.start, 'Start date'); dateCheck(r.end, 'End date'); ensure(r.end >= r.start, 'Warranty end cannot precede start.');
    const old = next.warranties.find(w => w.id === r.id); ensure(!r.id || old, 'Warranty no longer exists.');
    if (old) next.warranties = next.warranties.map(w => w.id === old.id ? { ...old, ...r, id: old.id } : w); else next.warranties.push({ ...r, id: uid() });
  } else if (action.type === 'repair') {
    ensure(['assignments', 'maintenance', 'warranties'].includes(action.dataset), 'Select a repairable dataset.');
    const row = next[action.dataset].find(x => x.id === action.id); ensure(row, 'Record no longer exists.');
    const a = assetById(r.assetId); const oldAsset = next.assets.find(x => x.id === row.assetId);
    ensure(!oldAsset || oldAsset.id === a.id, 'An existing asset link cannot be changed by relationship repair.');
    if (action.dataset === 'assignments') {
      const e = next.employees.find(x => x.id === r.employeeId); ensure(e, 'Select a valid employee.');
      const oldEmployee = next.employees.find(x => x.id === row.employeeId); ensure(!oldEmployee || oldEmployee.id === e.id, 'An existing employee link cannot be changed by relationship repair.');
      if (active(row)) { ensure(e.status === 'Active' || oldEmployee?.id === e.id, 'Active custody requires an active employee.'); ensure(['available', 'assigned', 'under_maintenance'].includes(a.status), 'This asset status cannot hold active custody.'); ensure(!custody(a.id).some(x => x.id !== row.id), 'Asset already has another active assignment.'); }
      if (r.date) { dateCheck(r.date, 'Assignment date'); row.date = r.date; }
      row.employeeId = e.id;
    }
    if (action.dataset === 'maintenance') {
      if (r.opened) { dateCheck(r.opened, 'Opening date'); row.opened = r.opened; }
      if (openService(row)) { ensure(!['retired', 'lost_stolen'].includes(a.status), 'Retired or lost assets cannot enter maintenance.'); ensure(!next.maintenance.some(x => x.id !== row.id && x.assetId === a.id && openService(x)), 'Asset already has another open service.'); }
    }
    row.assetId = a.id;
    if (action.dataset === 'assignments' && active(row) || action.dataset === 'maintenance' && openService(row)) setStatus(a);
  } else if (action.type === 'repairAssetCustody') {
    const a = assetById(action.id);
    ensure(!custody(a.id).length, 'Active assignment history controls custody; repair that assignment instead.');
    a.employeeId = ''; a.employee = '';
  } else if (action.type === 'deleteAsset') {
    const a = assetById(action.id); const linked = ['assignments', 'maintenance', 'warranties'].some(k => next[k].some(x => x.assetId === a.id || !x.assetId && x.asset === a.name));
    ensure(!linked, 'This asset has linked history and cannot be deleted. Edit its status to Retired / disposed after closing custody and service.'); next.assets = next.assets.filter(x => x.id !== a.id);
  } else throw new Error('Unknown lifecycle action.');
  const changedAsset = next.assets.find(a => a.id === (r.assetId || action.id));
  const changedEmployee = next.employees.find(e => e.id === r.employeeId);
  const descriptions = { saveAsset: 'Asset saved', saveEmployee: 'Employee saved', assign: 'Asset assigned', return: 'Asset returned', service: 'Maintenance opened', complete: 'Maintenance completed', warranty: 'Warranty saved', repair: 'Relationship repaired', repairAssetCustody: 'Legacy custody cleared', deleteAsset: 'Asset deleted' };
  const entity = changedAsset?.tag || r.tag || changedEmployee?.employeeId || r.employeeId || r.name || action.id || '';
  next.logs = [{ id: uid(), action: descriptions[action.type], entity, description: `${descriptions[action.type]}${changedEmployee ? ` for ${changedEmployee.name}` : ''}: ${entity}`, timestamp: new Date().toISOString(), time: new Date().toLocaleString() }, ...next.logs]; return next;
}
