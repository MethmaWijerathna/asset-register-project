import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import AdministrationMembers from './administration-members';
import InvitationAcceptance from './invitation-acceptance';
import ProductEntry from '../App';

const members={members:[
 {id:'admin',display_name:'Asha Admin',email:'asha@example.test',role:'company_admin',role_names:['Company admin','Finance'],active:true,verified:true,recovery_enabled:true,version:2},
 {id:'employee',display_name:'Eli Employee',email:'eli@example.test',role:'employee',role_names:['Employee','Asset steward'],active:true,verified:true,recovery_enabled:false,version:4}
],invitations:[]};

beforeEach(()=>{history.replaceState({},'', '/');sessionStorage.clear();localStorage.clear();Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:vi.fn(()=>({matches:false,addEventListener:vi.fn(),removeEventListener:vi.fn()}))});});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});

describe('AdministrationMembers',()=>{
 it('lists Company members and hands an expiring acceptance link off exactly once without browser persistence',async()=>{
  const clipboard=vi.fn();Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:clipboard}});
  let reads=0;const apiClient=vi.fn(async(path,options)=>{if(path==='/administration/members'){reads++;return members;}if(path==='/administration/invitations')return {companyName:'Example Company',displayName:options.body.displayName,email:options.body.email,expiresAt:'2026-09-30T00:00:00Z',acceptanceLink:'https://app.test/accept?token=once'};throw new Error(path);});
  render(<AdministrationMembers apiClient={apiClient}/>);expect(await screen.findByText('Eli Employee')).toBeTruthy();
  expect(screen.getByText(/Employee, Asset steward/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Name'),{target:{value:'New Colleague'}});fireEvent.change(screen.getByLabelText('Verified work email'),{target:{value:'new@example.test'}});fireEvent.click(screen.getByRole('button',{name:'Create invitation'}));
  const link=await screen.findByLabelText('Acceptance link');expect(link.value).toContain('token=once');expect(screen.getByRole('status').textContent).toMatch(/will not be shown again/i);
 fireEvent.click(screen.getByRole('button',{name:'Copy link'}));await waitFor(()=>expect(clipboard).toHaveBeenCalledWith(link.value));
  const issue=apiClient.mock.calls.find(([path])=>path==='/administration/invitations');expect(issue[1].body.operationId).toMatch(/^[0-9a-f-]{36}$/i);expect(reads).toBe(2);expect(sessionStorage.length).toBe(0);expect(localStorage.length).toBe(0);
 });

 it('keeps the link visible and explains manual copy when clipboard access fails',async()=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:vi.fn(async()=>{throw new Error('denied');})}});const apiClient=vi.fn(async(path)=>path==='/administration/members'?members:{acceptanceLink:'https://app.test/accept?token=once'});
  render(<AdministrationMembers apiClient={apiClient}/>);await screen.findByText('Eli Employee');fireEvent.change(screen.getByLabelText('Name'),{target:{value:'New Colleague'}});fireEvent.change(screen.getByLabelText('Verified work email'),{target:{value:'new@example.test'}});fireEvent.click(screen.getByRole('button',{name:'Create invitation'}));
  const link=await screen.findByLabelText('Acceptance link');fireEvent.click(screen.getByRole('button',{name:'Copy link'}));expect((await screen.findByRole('alert')).textContent).toMatch(/copy it manually/i);expect(link.value).toContain('token=once');
 });

 it('confirms deactivation, traps and restores focus, and submits the current version',async()=>{
  let reads=0;const apiClient=vi.fn(async(path)=>{if(path==='/administration/members'){reads++;return members;}if(path.includes('/deactivate'))return {committed:true,version:5};throw new Error(path);});
  render(<AdministrationMembers apiClient={apiClient}/>);const buttons=await screen.findAllByRole('button',{name:'Deactivate'});const opener=buttons.at(-1);fireEvent.click(opener);
  const dialog=screen.getByRole('dialog'),cancel=screen.getByRole('button',{name:'Cancel'}),confirm=screen.getByRole('button',{name:'Deactivate member'});await waitFor(()=>expect(document.activeElement).toBe(dialog));
  confirm.focus();fireEvent.keyDown(window,{key:'Tab'});expect(document.activeElement).toBe(cancel);cancel.focus();fireEvent.keyDown(window,{key:'Tab',shiftKey:true});expect(document.activeElement).toBe(confirm);
  fireEvent.click(confirm);expect(await screen.findByText(/was deactivated and signed out/i)).toBeTruthy();expect(apiClient).toHaveBeenCalledWith('/administration/members/employee/deactivate',{method:'POST',body:{version:4}});expect(reads).toBe(2);expect(document.activeElement).toBe(opener);
 });

 it('reloads a stale row and gives explicit retry guidance',async()=>{
  let reads=0;const apiClient=vi.fn(async(path)=>{if(path==='/administration/members'){reads++;return members;}throw Object.assign(new Error(),{code:'STALE_WRITE',fields:{repair:'Reload the member list and review the latest state before retrying.'}});});
  render(<AdministrationMembers apiClient={apiClient}/>);fireEvent.click((await screen.findAllByRole('button',{name:'Deactivate'})).at(-1));fireEvent.click(screen.getByRole('button',{name:'Deactivate member'}));
  expect((await screen.findByRole('alert')).textContent).toMatch(/reload the member list/i);expect(screen.getByRole('status').textContent).toMatch(/latest list has been loaded/i);expect(reads).toBe(2);
 });
});

describe('InvitationAcceptance',()=>{
 it('exchanges the raw secret, removes it from the URL, and offers verified sign-in without storing it',async()=>{
  history.replaceState({},'', '/accept?token=raw-secret-value-that-is-long-enough');const apiClient=vi.fn(async path=>{if(path==='/invitations/prepare')return {continuation:'opaque-continuation-value-long',continueTo:'/accept?continuation=opaque-continuation-value-long',companyName:'Example Company'};throw Object.assign(new Error(),{code:'SIGN_IN_REQUIRED'});});
  render(<InvitationAcceptance apiClient={apiClient}/>);const signIn=await screen.findByRole('link',{name:/sign in to accept/i});expect(screen.getByRole('heading',{name:'Join Example Company'})).toBeTruthy();expect(location.search).toBe('?continuation=opaque-continuation-value-long');expect(location.href).not.toContain('raw-secret');expect(decodeURIComponent(signIn.href)).toContain('/accept?continuation=opaque-continuation-value-long');expect(sessionStorage.length).toBe(0);expect(localStorage.length).toBe(0);
 });

 it('activates one Employee membership and names the Company after verified sign-in',async()=>{
  history.replaceState({},'', '/accept?continuation=opaque-continuation-value-long');const apiClient=vi.fn(async(path,options)=>path==='/session'?{authenticated:true}:path==='/invitations/accept'&&options.body.continuation?{committed:true,companyName:'Example Company',member:{role:'employee',active:true}}:null);
  render(<InvitationAcceptance apiClient={apiClient}/>);expect(await screen.findByText(/Employee membership for Example Company is active/i)).toBeTruthy();expect(location.search).toBe('');
 });

 it('routes the delivered /accept entrypoint to the invitation screen',async()=>{
  history.replaceState({},'', '/accept');vi.stubGlobal('fetch',vi.fn(async()=>({ok:false,status:403,text:async()=>JSON.stringify({code:'INVITATION_INVALID'})})));
  render(<ProductEntry/>);expect(await screen.findByRole('heading',{name:'Join your Company'})).toBeTruthy();expect(await screen.findByRole('alert')).toBeTruthy();
 });

 it('offers a retry for a recoverable binding failure and reserves neutral denial for invalid invitations',async()=>{
  history.replaceState({},'', '/accept?continuation=opaque-continuation-value-long');let accepts=0;const apiClient=vi.fn(async(path)=>{if(path==='/session')return {authenticated:true};if(path==='/invitations/accept'){accepts++;if(accepts===1)throw Object.assign(new Error(),{code:'INVITATION_BINDING_PENDING',retryable:true,committed:true,fields:{repair:'Retry to finish routing.'}});return {committed:true,companyName:'Example Company',member:{role:'employee',active:true}};}throw new Error(path);});
  render(<InvitationAcceptance apiClient={apiClient}/>);expect((await screen.findByRole('alert')).textContent).toMatch(/finish routing/i);fireEvent.click(screen.getByRole('button',{name:'Retry invitation'}));expect(await screen.findByText(/Employee membership for Example Company is active/i)).toBeTruthy();expect(accepts).toBe(2);
 });
});
