import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import CompanySetup from './company-setup';
import WorkspaceShell from './workspace-shell';

const scopes={admin:'a'.repeat(64),employee:'b'.repeat(64)};
const destinations=[
 {key:'overview',label:'Overview',path:'/workspace/overview'},
 {key:'my-requests',label:'My Requests',path:'/workspace/my-requests'},
 {key:'administration',label:'Administration',path:'/workspace/administration'}
];
const workspace=(path='/workspace/overview',draftScope=scopes.admin)=>({companyName:'Example Company',role:'company_admin',draftScope,currentSection:destinations.find(item=>item.path===path),destinations});

beforeEach(()=>{
 sessionStorage.clear();
 history.replaceState(null,'','/');
 Object.defineProperty(globalThis,'matchMedia',{configurable:true,writable:true,value:vi.fn().mockImplementation(query=>({matches:query==='(max-width: 650px)',media:query,addEventListener:vi.fn(),removeEventListener:vi.fn()}))});
});
afterEach(()=>{cleanup();vi.restoreAllMocks();});

describe('WorkspaceShell',()=>{
 it('restores ordinary text only for the server-derived member and Company scope',()=>{
  const props={workspace:workspace(),busy:false,onNavigate:vi.fn(),onLogout:vi.fn()};
  const view=render(<WorkspaceShell {...props}/>);
  fireEvent.change(screen.getByLabelText('Unsent note'),{target:{value:'resume this request'}});
  view.unmount();
  render(<WorkspaceShell {...props}/>);
  expect(screen.getByLabelText('Unsent note')).toHaveProperty('value','resume this request');
  cleanup();
  render(<WorkspaceShell {...props} workspace={workspace('/workspace/overview',scopes.employee)}/>);
  expect(screen.getByLabelText('Unsent note')).toHaveProperty('value','');
 });

 it('uses mobile drawer semantics, contains focus, and restores focus for every close path',async()=>{
  render(<WorkspaceShell workspace={workspace()} busy={false} onNavigate={vi.fn()} onLogout={vi.fn()}/>);
  const menu=screen.getByRole('button',{name:/menu/i}),navigation=screen.getByRole('navigation',{hidden:true});
  expect(navigation.getAttribute('aria-hidden')).toBe('true');
  fireEvent.click(menu);
  const first=screen.getByRole('button',{name:'Overview'}),last=screen.getByRole('button',{name:/sign out/i});
  await waitFor(()=>expect(document.activeElement).toBe(first));
  last.focus();fireEvent.keyDown(window,{key:'Tab'});expect(document.activeElement).toBe(first);
  first.focus();fireEvent.keyDown(window,{key:'Tab',shiftKey:true});expect(document.activeElement).toBe(last);
  fireEvent.keyDown(window,{key:'Escape'});expect(document.activeElement).toBe(menu);
  fireEvent.click(menu);await waitFor(()=>expect(document.activeElement).toBe(first));
  expect(document.querySelector('main').getAttribute('aria-hidden')).toBe('true');
  fireEvent.click(screen.getByRole('button',{name:'Close navigation'}));expect(document.activeElement).toBe(menu);
  expect(document.querySelector('main').getAttribute('aria-hidden')).toBe(null);
 });

 it('closes the mobile drawer before selecting even the current destination',async()=>{
  const onNavigate=vi.fn();render(<WorkspaceShell workspace={workspace()} busy={false} onNavigate={onNavigate} onLogout={vi.fn()}/>);
  fireEvent.click(screen.getByRole('button',{name:/menu/i}));await waitFor(()=>expect(screen.getByRole('button',{name:'Overview'})).toBe(document.activeElement));
  fireEvent.click(screen.getByRole('button',{name:'Overview'}));
  expect(onNavigate).toHaveBeenCalledWith('/workspace/overview');expect(screen.getByRole('navigation',{hidden:true}).getAttribute('aria-hidden')).toBe('true');expect(document.activeElement).toBe(screen.getByRole('button',{name:/menu/i}));
 });

 it('reports blocked draft persistence instead of announcing a false save',()=>{
  vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('blocked');});
  render(<WorkspaceShell workspace={workspace()} busy={false} onNavigate={vi.fn()} onLogout={vi.fn()}/>);
  fireEvent.change(screen.getByLabelText('Unsent note'),{target:{value:'still visible'}});
  expect(screen.getByRole('status').textContent).toMatch(/could not be saved/i);
 });

 it('updates navigation semantics across desktop, tablet, and phone transitions',async()=>{
  let listener;const media={matches:false,addEventListener:(_name,next)=>{listener=next;},removeEventListener:vi.fn()};
  globalThis.matchMedia=vi.fn(()=>media);
  render(<WorkspaceShell workspace={workspace()} busy={false} onNavigate={vi.fn()} onLogout={vi.fn()}/>);
  const navigation=screen.getByRole('navigation');expect(navigation.getAttribute('aria-hidden')).toBe(null);
  await act(async()=>{media.matches=true;listener();});expect(screen.getByRole('navigation',{hidden:true}).getAttribute('aria-hidden')).toBe('true');
  await act(async()=>{media.matches=false;listener();});expect(screen.getByRole('navigation').getAttribute('aria-hidden')).toBe(null);
 });

 it('suppresses destination actions while navigation is busy',()=>{
  const onNavigate=vi.fn();
  render(<WorkspaceShell workspace={workspace()} busy onNavigate={onNavigate} onLogout={vi.fn()}/>);
  const administration=screen.getByRole('button',{name:'Administration',hidden:true});
  expect(administration.disabled).toBe(true);
  fireEvent.click(administration);
  expect(onNavigate).not.toHaveBeenCalled();
  expect(screen.getByRole('navigation',{hidden:true}).getAttribute('aria-busy')).toBe('true');
 });
});

describe('CompanySetup workspace consumer',()=>{
 it('hands a signed-out deep link to sign-in as an exact registered continuation',async()=>{
  history.replaceState(null,'','/workspace/administration');
  const apiClient=vi.fn(async()=>{throw Object.assign(new Error('SIGN_IN_REQUIRED'),{code:'SIGN_IN_REQUIRED'});});
  render(<CompanySetup apiClient={apiClient}/>);
  const link=await screen.findByRole('link',{name:'Sign in'});expect(link.getAttribute('href')).toBe('/api/v1/identity/start?returnTo=%2Fworkspace%2Fadministration');
 });

 it('restores setup text only for the server-derived identity scope',async()=>{
  const scopeA='c'.repeat(64),scopeB='d'.repeat(64),sessionFor=scope=>({setupDraftScope:scope,instance:null});
  const view=render(<CompanySetup apiClient={vi.fn(async path=>{if(path==='/session')return sessionFor(scopeA);throw new Error('unexpected');})}/>);
  const input=await screen.findByLabelText('Company name (required)');fireEvent.change(input,{target:{value:'Scoped Company'}});view.unmount();
  const same=render(<CompanySetup apiClient={vi.fn(async()=>sessionFor(scopeA))}/>);expect(await screen.findByLabelText('Company name (required)')).toHaveProperty('value','Scoped Company');same.unmount();
  render(<CompanySetup apiClient={vi.fn(async()=>sessionFor(scopeB))}/>);expect(await screen.findByLabelText('Company name (required)')).toHaveProperty('value','');
 });

 it('recovers a forbidden deep link to the permitted landing without exposing record data',async()=>{
  history.replaceState(null,'','/workspace/administration');
  const employee={companyName:'Example Company',role:'employee',draftScope:scopes.employee,currentSection:{key:'my-requests',label:'My Requests',path:'/workspace/my-requests'},destinations:[destinations[1]]};
  const apiClient=vi.fn(async path=>{
   if(path==='/session')return {instance:{state:'active'}};
   if(path.includes(encodeURIComponent('/workspace/administration')))throw Object.assign(new Error('ACCESS_DENIED'),{code:'ACCESS_DENIED',fields:{safeLanding:'/workspace/my-requests'}});
   if(path.includes(encodeURIComponent('/workspace/my-requests')))return employee;
   throw new Error('unexpected '+path);
  });
  render(<CompanySetup apiClient={apiClient}/>);
  expect(await screen.findByRole('heading',{name:'My Requests'})).toBeTruthy();
  expect(screen.getByText(/destination is not available/i)).toBeTruthy();
  expect(location.pathname).toBe('/workspace/my-requests');
  expect(document.body.textContent).not.toMatch(/administration record/i);
 });

 it('pushes successful navigation and reloads the server-authorized section on history events',async()=>{
  history.replaceState(null,'','/workspace/overview');
  const apiClient=vi.fn(async path=>{
   if(path==='/session')return {instance:{state:'active'}};
   const requested=new URL('https://app.test/api/v1'+path).searchParams.get('destination')||'/workspace/overview';
   return workspace(requested);
  });
  render(<CompanySetup apiClient={apiClient}/>);
  await screen.findByRole('heading',{name:'Overview'});
  fireEvent.click(screen.getByRole('button',{name:'Administration',hidden:true}));
  expect(await screen.findByRole('heading',{name:'Administration'})).toBeTruthy();
  expect(location.pathname).toBe('/workspace/administration');
  history.replaceState(null,'','/workspace/my-requests');
  dispatchEvent(new PopStateEvent('popstate'));
  expect(await screen.findByRole('heading',{name:'My Requests'})).toBeTruthy();
  expect(apiClient).toHaveBeenCalledWith('/workspace?destination=%2Fworkspace%2Fmy-requests');
 });

 it('keeps the latest history destination when workspace responses finish out of order',async()=>{
  history.replaceState(null,'','/workspace/overview');let resolveAdministration,resolveRequests;
  const apiClient=vi.fn(async path=>{if(path==='/session')return {setupDraftScope:scopes.admin,instance:{state:'active'}};if(path.includes(encodeURIComponent('/workspace/overview')))return workspace();if(path.includes(encodeURIComponent('/workspace/administration')))return new Promise(resolve=>{resolveAdministration=resolve;});if(path.includes(encodeURIComponent('/workspace/my-requests')))return new Promise(resolve=>{resolveRequests=resolve;});throw new Error('unexpected '+path);});
  render(<CompanySetup apiClient={apiClient}/>);await screen.findByRole('heading',{name:'Overview'});
  history.replaceState(null,'','/workspace/administration');dispatchEvent(new PopStateEvent('popstate'));await waitFor(()=>expect(resolveAdministration).toBeTypeOf('function'));
  history.replaceState(null,'','/workspace/my-requests');dispatchEvent(new PopStateEvent('popstate'));await waitFor(()=>expect(resolveRequests).toBeTypeOf('function'));
  await act(async()=>resolveRequests(workspace('/workspace/my-requests')));expect(await screen.findByRole('heading',{name:'My Requests'})).toBeTruthy();
  await act(async()=>resolveAdministration(workspace('/workspace/administration')));expect(screen.getByRole('heading',{name:'My Requests'})).toBeTruthy();expect(location.pathname).toBe('/workspace/my-requests');
 });

 it('keeps the shell visible and surfaces navigation failures',async()=>{
  history.replaceState(null,'','/workspace/overview');
  const apiClient=vi.fn(async path=>{if(path==='/session')return {setupDraftScope:scopes.admin,instance:{state:'active'}};if(path.includes(encodeURIComponent('/workspace/overview')))return workspace();throw Object.assign(new Error('offline'),{code:'SERVICE_UNAVAILABLE'});});
  render(<CompanySetup apiClient={apiClient}/>);await screen.findByRole('heading',{name:'Overview'});fireEvent.click(screen.getByRole('button',{name:'Administration',hidden:true}));
  expect((await screen.findByRole('alert')).textContent).toMatch(/service is unavailable/i);expect(screen.getByRole('heading',{name:'Overview'})).toBeTruthy();
 });

 it('returns an expired active workspace to sign-in while retaining its scoped ordinary draft',async()=>{
  history.replaceState(null,'','/workspace/overview');
  const apiClient=vi.fn(async path=>{if(path==='/session')return {setupDraftScope:scopes.admin,instance:{state:'active'}};if(path.includes(encodeURIComponent('/workspace/overview')))return workspace();throw Object.assign(new Error('expired'),{code:'SESSION_EXPIRED'});});
  render(<CompanySetup apiClient={apiClient}/>);await screen.findByRole('heading',{name:'Overview'});fireEvent.change(screen.getByLabelText('Unsent note'),{target:{value:'resume after sign-in'}});fireEvent.click(screen.getByRole('button',{name:'Administration',hidden:true}));
  expect(await screen.findByRole('heading',{name:'Sign in to your Company'})).toBeTruthy();expect(screen.getByRole('alert').textContent).toMatch(/session expired/i);expect(sessionStorage.getItem('assetflowSafeWorkspaceDraft:'+scopes.admin)).toContain('resume after sign-in');
 });

 it('completes logout in the client and returns to the signed-out state',async()=>{
  history.replaceState(null,'','/workspace/overview');
  const apiClient=vi.fn(async(path,options)=>{if(path==='/session')return {setupDraftScope:scopes.admin,instance:{state:'active'}};if(path.startsWith('/workspace'))return workspace();if(path==='/identity/logout'&&options.method==='POST')return {committed:true};throw new Error('unexpected');});
  render(<CompanySetup apiClient={apiClient}/>);await screen.findByRole('heading',{name:'Overview'});fireEvent.click(screen.getByRole('button',{name:/sign out/i,hidden:true}));
  expect(await screen.findByRole('heading',{name:'Sign in to your Company'})).toBeTruthy();expect(apiClient).toHaveBeenCalledWith('/identity/logout',{method:'POST'});expect(location.pathname).toBe('/');
 });
});
