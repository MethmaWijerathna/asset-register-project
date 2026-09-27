import React from 'react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import AdministrationRoles from './administration-roles';

const adminId='10000000-0000-4000-8000-000000000005';
const employeeId='10000000-0000-4000-8000-000000000001';
const managerId='10000000-0000-4000-8000-000000000002',financeId='10000000-0000-4000-8000-000000000003',stewardId='10000000-0000-4000-8000-000000000004';
const data={
 permissions:[{key:'workspace:view',kind:'data_access',description:'View workspace information.'},{key:'requests:own',kind:'data_access',description:'View and manage requests you own.'},{key:'audit:view',kind:'data_access',description:'Inspect activity.'},{key:'requests:approve',kind:'action',description:'Approve assigned requests.'},{key:'finance:approve',kind:'action',description:'Approve assigned finance steps.'},{key:'assets:manage',kind:'action',description:'Manage inventory.'},{key:'company:admin',kind:'action',description:'Manage Company members and roles.'}],
 roles:[
  {id:employeeId,key:'employee',name:'Employee',built_in:true,version:1,grants:['requests:own']},
  {id:managerId,key:'manager',name:'Manager',built_in:true,version:1,grants:['workspace:view','requests:own','requests:approve']},
  {id:financeId,key:'finance',name:'Finance',built_in:true,version:1,grants:['workspace:view','finance:approve']},
  {id:stewardId,key:'asset_steward',name:'Asset steward',built_in:true,version:1,grants:['workspace:view','assets:manage']},
  {id:adminId,key:'company_admin',name:'Company admin',built_in:true,version:3,grants:['workspace:view','requests:own','company:admin','audit:view']}
 ],
 currentMemberId:'20000000-0000-4000-8000-000000000001',members:[{id:'20000000-0000-4000-8000-000000000001',display_name:'Asha Admin',email:'asha@example.test',active:true,version:4,role_ids:[adminId],effective_grants:['company:admin']}]
};

afterEach(()=>{cleanup();vi.restoreAllMocks();});

describe('AdministrationRoles',()=>{
 it('shows all five built-in defaults and an explicit empty custom-role state',async()=>{
  render(<AdministrationRoles apiClient={vi.fn(async()=>data)}/>);await screen.findByRole('heading',{name:'Employee'});
  const expected={Employee:['requests:own'],Manager:['workspace:view','requests:own','requests:approve'],Finance:['workspace:view','finance:approve'],'Asset steward':['workspace:view','assets:manage'],'Company admin':['workspace:view','requests:own','company:admin','audit:view']};
  for(const [name,grants] of Object.entries(expected)){const card=screen.getByRole('heading',{name}).closest('article'),checked=[...card.querySelectorAll('label')].filter(label=>label.querySelector('input').checked).map(label=>label.querySelector('strong').textContent);expect(new Set(checked)).toEqual(new Set(grants));}
  expect(screen.getByText('No custom roles yet.')).toBeTruthy();
 });

 it('distinguishes data access from actions and saves explicit role grants',async()=>{
  const apiClient=vi.fn(async(path)=>path==='/administration/roles'?data:{committed:true,version:4});
  render(<AdministrationRoles apiClient={apiClient}/>);
  expect((await screen.findAllByRole('group',{name:'Data access'})).length).toBeGreaterThan(1);
  expect(screen.getAllByRole('group',{name:'Actions'}).length).toBeGreaterThan(1);
  const card=screen.getByRole('heading',{name:'Company admin'}).closest('article');
  const edited=[...card.querySelectorAll('input')].find(input=>!input.checked);fireEvent.click(edited);await waitFor(()=>expect(edited.checked).toBe(true));
  fireEvent.click(card.querySelector('button'));
  await waitFor(()=>expect(apiClient).toHaveBeenCalledWith(`/administration/roles/${adminId}/grants`,{method:'PUT',body:{version:3,grants:['workspace:view','requests:own','company:admin','audit:view','requests:approve']}}));
  expect((await screen.findByRole('status')).textContent).toContain('Company admin permissions saved.');
 });

 it('preserves dirty grant selections across reload and exposes an explicit latest-value repair',async()=>{
  let current=data;const apiClient=vi.fn(async()=>current);render(<AdministrationRoles apiClient={apiClient}/>);const card=(await screen.findByRole('heading',{name:'Manager'})).closest('article'),edited=[...card.querySelectorAll('input')].find(input=>!input.checked);fireEvent.click(edited);await waitFor(()=>expect(edited.checked).toBe(true));current={...data,roles:data.roles.map(role=>role.id===managerId?{...role,version:2}:role)};fireEvent.click(screen.getByRole('button',{name:'Reload'}));expect(await screen.findByText(/changed on the server/i)).toBeTruthy();expect(edited.checked).toBe(true);fireEvent.click(screen.getByRole('button',{name:'Use latest values'}));await waitFor(()=>expect(edited.checked).toBe(false));
 });

 it('navigates the current member immediately after self-revocation instead of reloading administration',async()=>{
  const onNavigate=vi.fn();let reads=0;const apiClient=vi.fn(async(path)=>{if(path==='/administration/roles'){reads++;return data;}return {committed:true,version:5,effectiveGrants:['requests:own']};});render(<AdministrationRoles apiClient={apiClient} onNavigate={onNavigate}/>);const assignments=await screen.findByRole('group',{name:'Assigned roles'}),labels=[...assignments.querySelectorAll('label')],employee=labels.find(label=>label.textContent==='Employee').querySelector('input'),admin=labels.find(label=>label.textContent==='Company admin').querySelector('input');fireEvent.click(employee);await waitFor(()=>expect(employee.checked).toBe(true));fireEvent.click(admin);await waitFor(()=>expect(employee.checked&&!admin.checked).toBe(true));fireEvent.click(screen.getByRole('button',{name:'Save roles'}));await waitFor(()=>expect(onNavigate).toHaveBeenCalledWith('/workspace/my-requests'));expect(reads).toBe(1);
 });

 it('routes a current administrator after their committed role-grant edit revokes administration',async()=>{
  const onNavigate=vi.fn();let reads=0;const apiClient=vi.fn(async(path)=>{if(path==='/administration/roles'){reads++;return data;}return {committed:true,version:4};});
  render(<AdministrationRoles apiClient={apiClient} onNavigate={onNavigate}/>);
  const card=(await screen.findByRole('heading',{name:'Company admin'})).closest('article');
  const adminGrant=[...card.querySelectorAll('label')].find(label=>label.querySelector('strong')?.textContent==='company:admin').querySelector('input');
  fireEvent.click(adminGrant);await waitFor(()=>expect(adminGrant.checked).toBe(false));
  fireEvent.click(card.querySelector('button'));
  await waitFor(()=>expect(apiClient).toHaveBeenCalledWith(`/administration/roles/${adminId}/grants`,{method:'PUT',body:{version:3,grants:['workspace:view','requests:own','audit:view']}}));
  await waitFor(()=>expect(onNavigate).toHaveBeenCalledWith('/workspace/overview'));
  expect(reads).toBe(1);
  expect(screen.queryByText('Company admin permissions saved.')).toBeNull();
 });

 it('associates role-name validation feedback and focuses the repair field',async()=>{
  const apiClient=vi.fn(async(path,options)=>{if(path==='/administration/roles'&&!options)return data;throw Object.assign(new Error(),{code:'INVALID_FIELDS',fields:{name:'Choose a unique role name.'}});});render(<AdministrationRoles apiClient={apiClient}/>);const name=await screen.findByLabelText('Role name');fireEvent.change(name,{target:{value:'Duplicate'}});fireEvent.click(screen.getByRole('button',{name:'Create role'}));await waitFor(()=>expect(document.activeElement).toBe(name));expect(name.getAttribute('aria-invalid')).toBe('true');expect(document.getElementById(name.getAttribute('aria-describedby')).textContent).toMatch(/unique role name/i);
 });

 it('creates a custom role and replaces a member role set with current versions',async()=>{
  const apiClient=vi.fn(async(path)=>path==='/administration/roles'?data:{committed:true});
  render(<AdministrationRoles apiClient={apiClient}/>);await screen.findByText('Asha Admin');
  fireEvent.change(screen.getByLabelText('Role name'),{target:{value:'Requester'}});
  fireEvent.click(screen.getByRole('button',{name:'Create role'}));
  await waitFor(()=>expect(apiClient).toHaveBeenCalledWith('/administration/roles',{method:'POST',body:{name:'Requester',grants:[]}}));
  const assignments=screen.getByRole('group',{name:'Assigned roles'});
  const employee=[...assignments.querySelectorAll('input')].find(input=>!input.checked);fireEvent.click(employee);await waitFor(()=>expect(employee.checked).toBe(true));
  fireEvent.click(screen.getByRole('button',{name:'Save roles'}));
  await waitFor(()=>expect(apiClient).toHaveBeenCalledWith(`/administration/members/${data.members[0].id}/roles`,{method:'PUT',body:{version:4,roleIds:[adminId,employeeId]}}));
 });

 it('reloads stale data and announces repair guidance',async()=>{
  let reads=0;const apiClient=vi.fn(async(path)=>{if(path==='/administration/roles'){reads++;return data;}throw Object.assign(new Error(),{code:'STALE_WRITE'});});
  render(<AdministrationRoles apiClient={apiClient}/>);const card=(await screen.findByRole('heading',{name:'Company admin'})).closest('article');fireEvent.click(card.querySelector('button'));
  expect((await screen.findByRole('alert')).textContent).toMatch(/latest values/i);await waitFor(()=>expect(reads).toBe(2));
 });
});
