import { binding } from '../platform/catalog.js';
import { bestEffortAudit as audit } from '../platform/audit.js';
import { instanceContext } from './instance-context.js';
import { ApiError } from './errors.js';

export const DESTINATIONS = Object.freeze([
  Object.freeze({key:'overview',label:'Overview',path:'/workspace/overview',permission:'workspace:view'}),
  Object.freeze({key:'my-requests',label:'My Requests',path:'/workspace/my-requests',permission:'requests:own'}),
  Object.freeze({key:'administration',label:'Administration',path:'/workspace/administration',permission:'company:admin'}),
  Object.freeze({key:'audit-logs',label:'Audit Logs',path:'/workspace/audit-logs',permission:'audit:view'})
]);

const LEGACY_ROLE_GRANTS = Object.freeze({
  company_admin:Object.freeze(['workspace:view','requests:own','company:admin']),
  employee:Object.freeze(['requests:own'])
});

export function registeredDestination(path) {
  return typeof path==='string'&&DESTINATIONS.some(destination=>destination.path===path);
}

export function grantsFor(member) {
  if(member?.active===false)return new Set();
  if(Array.isArray(member?.grants))return new Set(member.grants);
  return new Set(LEGACY_ROLE_GRANTS[member?.role]||[]);
}

export function requirePermission(member,permission) {
 if(!grantsFor(member).has(permission))throw new ApiError('ACCESS_DENIED',403);
 return true;
}

export function requireOwnedOrAssigned(member,subject,{ownerKey='owner_id',assigneeKey='assignee_id'}={}) {
 if(!member?.id)throw new ApiError('ACCESS_DENIED',403);
 if(!subject||(!subject[ownerKey]&&!subject[assigneeKey]))throw new ApiError('ACCESS_DENIED',403);
 if(subject[ownerKey]!==member.id&&subject[assigneeKey]!==member.id)throw new ApiError('ACCESS_DENIED',403);
 return true;
}

export function permittedDestinations(member) {
  const grants=grantsFor(member);
  return DESTINATIONS.filter(destination=>grants.has(destination.permission)).map(({permission,...destination})=>destination);
}

export function safeLanding(member) {
  const destinations=permittedDestinations(member);
  return destinations.find(destination=>destination.key==='overview')||destinations.find(destination=>destination.key==='my-requests')||destinations.find(destination=>destination.key==='administration')||destinations[0]||null;
}

export function authorizeDestination(member, requestedPath) {
  const destinations=permittedDestinations(member), landing=safeLanding(member);
  if(!landing) throw new ApiError('ACCESS_DENIED',403);
  const requested=requestedPath&&DESTINATIONS.find(destination=>destination.path===requestedPath);
  if(requestedPath&&(!requested||!destinations.some(destination=>destination.path===requestedPath))) {
    throw new ApiError('ACCESS_DENIED',403,{safeLanding:landing.path});
  }
  return {destinations,current:requested?destinations.find(destination=>destination.path===requestedPath):landing};
}

export async function resolveSignInDestination(pool,databases,identity,continuationPath,providerType='local') {
  const instance=await binding(pool,identity);
  if(!instance||instance.state!=='active') {
    if(providerType==='local') return continuationPath;
    await audit(pool,identity,instance?.id,'sign_in.membership','denied',{reason:'ACCESS_DENIED'});
    throw new ApiError('ACCESS_DENIED',403);
  }
  const context=await instanceContext(pool,databases,identity);
  try {
    const {current}=authorizeDestination(context.member,continuationPath==='/'?undefined:continuationPath);
    return current.path;
  } catch(error) {
    if(error instanceof ApiError&&error.code==='ACCESS_DENIED') {
      await audit(pool,identity,instance.id,'destination.resume','denied',{reason:'ACCESS_DENIED'});
      const landing=safeLanding(context.member);
      if(landing) return `${landing.path}?access=denied`;
    }
    throw error;
  }
}
