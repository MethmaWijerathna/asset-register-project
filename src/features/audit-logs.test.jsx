import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import AuditLogs from './audit-logs';
import CompanySetup from './company-setup';

afterEach(()=>{cleanup();vi.restoreAllMocks();history.replaceState(null,'','/');});
const entry={id:'opaque-entry',description:'administration role created',action:'administration.role-created',outcome:'committed',actor:{name:'Historical actor'},entity:{type:'role',name:'Historical role'},createdAt:'2026-09-29T12:00:00.123456Z',before:{grants:['audit:view']},after:{grants:[]}};
const page=(entries=[entry],nextCursor=null)=>({entries,nextCursor});
const apply=()=>fireEvent.click(screen.getByRole('button',{name:'Apply filters'}));

it('renders UTC, safe actor/entity and recorded changes with an announced completion',async()=>{
 render(<AuditLogs apiClient={vi.fn().mockResolvedValue(page())}/>);
 expect(screen.getByRole('status').textContent).toMatch(/Loading/);
 expect(await screen.findByText('Historical actor')).toBeTruthy();
 expect(screen.getByText('role: Historical role')).toBeTruthy();expect(screen.getByText(/123456Z \(UTC\)/)).toBeTruthy();
 fireEvent.click(screen.getByText('Recorded change context'));expect(screen.getByText('None')).toBeTruthy();expect(screen.getByRole('status').textContent).toBe('1 activity entry loaded.');
});
it('shows affected member grants without exposing unrelated saved fields',async()=>{
 render(<AuditLogs apiClient={vi.fn().mockResolvedValue(page([{...entry,before:{effectiveGrants:[{memberId:'member-one',effectiveGrants:['audit:view']}]},after:null}]))}/>);
 expect(await screen.findByText('Historical actor')).toBeTruthy();fireEvent.click(screen.getByText('Recorded change context'));
 expect(screen.getByText('member-one: audit:view')).toBeTruthy();
});
it('does not claim a failed step rolled back a related committed change',async()=>{
 render(<AuditLogs apiClient={vi.fn().mockResolvedValue(page([{...entry,outcome:'failed'}]))}/>);
 expect((await screen.findByText(/Attempt failed/)).textContent).toMatch(/may already have committed/);
});
it('distinguishes no records, no matches, cursor completion and follows returned opaque cursors',async()=>{
 const apiClient=vi.fn().mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([entry],'opaque-cursor')).mockResolvedValueOnce(page([]));
 render(<AuditLogs apiClient={apiClient}/>);await screen.findByText('No Company activity has been recorded yet.');
 fireEvent.change(screen.getByLabelText('Search activity'),{target:{value:'missing'}});apply();await screen.findByText('No activity matches these filters.');
 fireEvent.click(screen.getByRole('button',{name:'Clear'}));await screen.findByText('Historical actor');
 fireEvent.click(screen.getByRole('button',{name:'Load older activity'}));await screen.findByText('You have reached the end of Company activity.');
 expect(apiClient.mock.calls.at(-1)[0]).toBe('/audit-logs?cursor=opaque-cursor');
});
it.each([['ACCESS_DENIED',/current permissions/],['SESSION_EXPIRED',/session ended/],['SIGN_IN_REQUIRED',/session ended/],['NETWORK_ERROR',/could not be loaded/]])('provides actionable %s state',async(code,message)=>{
 render(<AuditLogs apiClient={vi.fn().mockRejectedValue({code})}/>);expect((await screen.findByRole('alert')).textContent).toMatch(message);
 if(code==='SESSION_EXPIRED'||code==='SIGN_IN_REQUIRED')expect(screen.getByRole('link',{name:'Sign in'}).getAttribute('href')).toContain('returnTo=%2Fworkspace%2Faudit-logs');
 if(code==='NETWORK_ERROR')expect(screen.getByRole('button',{name:'Retry'})).toBeTruthy();
 expect(screen.queryByText('Historical actor')).toBeNull();
});
it('validates code points and C1 controls without UTF-16 maxLength and clears invalid unapplied filters',async()=>{
 const apiClient=vi.fn().mockResolvedValue(page([]));render(<AuditLogs apiClient={apiClient}/>);await screen.findByText(/No Company activity/);
 const search=screen.getByLabelText('Search activity');expect(search.hasAttribute('maxLength')).toBe(false);
 fireEvent.change(search,{target:{value:'😀'.repeat(200)}});apply();await waitFor(()=>expect(apiClient).toHaveBeenCalledTimes(2));
 fireEvent.change(search,{target:{value:'bad\u0085control'}});apply();await screen.findByRole('alert');expect(apiClient).toHaveBeenCalledTimes(2);expect(search.getAttribute('aria-invalid')).toBe('true');
 fireEvent.click(screen.getByRole('button',{name:'Clear'}));await waitFor(()=>expect(apiClient).toHaveBeenCalledTimes(3));expect(apiClient.mock.calls.at(-1)[0]).toBe('/audit-logs');expect(screen.queryByRole('alert')).toBeNull();
 fireEvent.change(screen.getByLabelText('To date (UTC)'),{target:{value:'9999-12-31'}});apply();await screen.findByRole('alert');expect(apiClient).toHaveBeenCalledTimes(3);
});
it('late responses cannot overwrite invalid filter state or newer filter results',async()=>{
 let resolveFirst,resolveSecond;const apiClient=vi.fn().mockImplementationOnce(()=>new Promise(resolve=>{resolveFirst=resolve;})).mockImplementationOnce(()=>new Promise(resolve=>{resolveSecond=resolve;})).mockResolvedValue(page([{...entry,id:'new',entity:{type:'role',name:'New result'}}]));
 render(<AuditLogs apiClient={apiClient}/>);await waitFor(()=>expect(apiClient).toHaveBeenCalledTimes(1));
 fireEvent.change(screen.getByLabelText('Search activity'),{target:{value:'x'.repeat(201)}});apply();await screen.findByRole('alert');
 await act(async()=>resolveFirst(page()));expect(screen.queryByText('Historical actor')).toBeNull();expect(screen.getByRole('alert')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('Search activity'),{target:{value:'older'}});apply();await waitFor(()=>expect(apiClient).toHaveBeenCalledTimes(2));
 fireEvent.change(screen.getByLabelText('Search activity'),{target:{value:'newer'}});apply();await screen.findByText('role: New result');
 await act(async()=>resolveSecond(page()));expect(screen.getByText('role: New result')).toBeTruthy();expect(screen.queryByText('role: Historical role')).toBeNull();
});
it('registered Audit Logs deep link reaches the injected API and signed-out link retains its destination',async()=>{
 history.replaceState(null,'','/workspace/audit-logs');
 const destination={key:'audit-logs',label:'Audit Logs',path:'/workspace/audit-logs'};
 const apiClient=vi.fn(async path=>path==='/session'?{instance:{state:'active'},setupDraftScope:'test'}:path.startsWith('/workspace')?{companyName:'Example',draftScope:'test',currentSection:destination,destinations:[destination]}:page([]));
 render(<CompanySetup apiClient={apiClient}/>);await screen.findByRole('heading',{name:'Audit Logs'});await screen.findByText(/No Company activity/);expect(apiClient).toHaveBeenCalledWith('/workspace?destination=%2Fworkspace%2Faudit-logs');
 cleanup();render(<CompanySetup apiClient={vi.fn().mockRejectedValue({code:'SIGN_IN_REQUIRED'})}/>);expect((await screen.findByRole('link',{name:'Sign in'})).getAttribute('href')).toContain('returnTo=%2Fworkspace%2Faudit-logs');
});
