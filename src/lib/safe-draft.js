const KEY_PREFIX='assetflowSafeWorkspaceDraft:';
const SETUP_KEY_PREFIX='assetflowSafeSetupDraft:';
const ALLOWED=new Set(['workspaceNote']);
const SETUP_ALLOWED=new Set(['companyName','operationId']);

export function filterSafeDraft(value) {
  if(!value||typeof value!=='object'||Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([key,item])=>ALLOWED.has(key)&&typeof item==='string').map(([key,item])=>[key,item.slice(0,5000)]));
}

function draftStorage(storage) {
  if(storage!==undefined)return storage;
  return globalThis.sessionStorage;
}

function draftKey(scope,prefix=KEY_PREFIX) {
  return typeof scope==='string'&&/^[a-f0-9]{64}$/.test(scope)?prefix+scope:null;
}

export function readSafeDraft(scope,storage) {
  try { const key=draftKey(scope);return key?filterSafeDraft(JSON.parse(draftStorage(storage).getItem(key)||'{}')):{}; } catch { return {}; }
}

export function writeSafeDraft(scope,value,storage) {
  const safe=filterSafeDraft(value);
  try { const key=draftKey(scope);if(!key)return {};draftStorage(storage).setItem(key,JSON.stringify(safe));return safe; } catch { return {}; }
}

export function persistSafeDraft(scope,value,storage) {
  const safe=filterSafeDraft(value);
  try { const key=draftKey(scope);if(!key)return false;draftStorage(storage).setItem(key,JSON.stringify(safe));return true; } catch { return false; }
}

export function filterSetupDraft(value) {
  if(!value||typeof value!=='object'||Array.isArray(value))return {};
  return Object.fromEntries(Object.entries(value).filter(([key,item])=>SETUP_ALLOWED.has(key)&&typeof item==='string').map(([key,item])=>[key,key==='companyName'?item.slice(0,120):item.slice(0,64)]));
}

export function readSetupDraft(scope,storage) {
  try { const key=draftKey(scope,SETUP_KEY_PREFIX);return key?filterSetupDraft(JSON.parse(draftStorage(storage).getItem(key)||'{}')):{}; } catch { return {}; }
}

export function writeSetupDraft(scope,value,storage) {
  const safe=filterSetupDraft(value);
  try { const key=draftKey(scope,SETUP_KEY_PREFIX);if(!key)return {};draftStorage(storage).setItem(key,JSON.stringify(safe));return safe; } catch { return {}; }
}

export function clearSetupDraft(scope,storage) {
  try { const key=draftKey(scope,SETUP_KEY_PREFIX);if(!key)return false;draftStorage(storage).removeItem(key);return true; } catch { return false; }
}
