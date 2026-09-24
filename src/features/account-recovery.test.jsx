import React from 'react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import AccountRecovery from './account-recovery';
import ProductEntry from '../App';

afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();history.replaceState({},'', '/');});

describe('AccountRecovery',()=>{
 it('submits a local code and password only in memory, then offers sign-in',async()=>{
  const apiClient=vi.fn(async(path,options)=>path==='/recovery/config'?{providerType:'local',recoveryMode:'installer-assisted'}:options?.body?.proof==='one-time-code'?{committed:true}:null);
  render(<AccountRecovery apiClient={apiClient}/>);
  fireEvent.change(await screen.findByLabelText('Recovery code'),{target:{value:'one-time-code'}});
  fireEvent.change(screen.getByLabelText('New password'),{target:{value:'a-secure-password-42'}});
  fireEvent.change(screen.getByLabelText('Confirm new password'),{target:{value:'a-secure-password-42'}});
  fireEvent.click(screen.getByRole('button',{name:'Change credential'}));
  expect(await screen.findByText(/prior sessions were revoked/i)).toBeTruthy();
  expect(apiClient).toHaveBeenCalledWith('/recovery/complete',{method:'POST',body:{proof:'one-time-code',password:'a-secure-password-42'}});
  expect(sessionStorage.length).toBe(0);expect(localStorage.length).toBe(0);
 });

 it('uses the same generic response for expired or replayed proof and keeps the form usable',async()=>{
  const apiClient=vi.fn(async path=>{if(path==='/recovery/config')return {providerType:'local',recoveryMode:'installer-assisted'};throw Object.assign(new Error(),{code:'INVALID_RECOVERY_PROOF'});});
  render(<AccountRecovery apiClient={apiClient}/>);const code=await screen.findByLabelText('Recovery code');fireEvent.change(code,{target:{value:'expired'}});fireEvent.change(screen.getByLabelText('New password'),{target:{value:'a-secure-password-42'}});fireEvent.change(screen.getByLabelText('Confirm new password'),{target:{value:'a-secure-password-42'}});fireEvent.click(screen.getByRole('button',{name:'Change credential'}));
  expect((await screen.findByRole('alert')).textContent).toMatch(/invalid, expired, or already used/i);expect(code).toHaveProperty('value','expired');
 });

 it('directs hosted identities to configured provider-owned recovery',async()=>{
  render(<AccountRecovery apiClient={vi.fn(async()=>({providerType:'hosted',recoveryMode:'provider-owned',recoveryUrl:'https://identity.example/recover'}))}/>);
  const link=await screen.findByRole('link',{name:/identity provider/i});expect(link.getAttribute('href')).toBe('https://identity.example/recover');expect(screen.queryByLabelText('New password')).toBeNull();
 });

 it('reports a consumed partial failure and requires a fresh installer code',async()=>{
  const apiClient=vi.fn(async path=>{if(path==='/recovery/config')return {providerType:'local',recoveryMode:'installer-assisted'};throw Object.assign(new Error(),{code:'RECOVERY_FAILED',committed:true});});
  render(<AccountRecovery apiClient={apiClient}/>);fireEvent.change(await screen.findByLabelText('Recovery code'),{target:{value:'claimed'}});fireEvent.change(screen.getByLabelText('New password'),{target:{value:'a-secure-password-42'}});fireEvent.change(screen.getByLabelText('Confirm new password'),{target:{value:'a-secure-password-42'}});fireEvent.click(screen.getByRole('button',{name:'Change credential'}));
  expect((await screen.findByRole('alert')).textContent).toMatch(/new code before retrying/i);
 });

 it('treats any committed provider response as consumed and clears the stale code',async()=>{
  const apiClient=vi.fn(async path=>{if(path==='/recovery/config')return {providerType:'local',recoveryMode:'installer-assisted'};throw Object.assign(new Error(),{code:'PASSWORD_POLICY_REJECTED',committed:true});});
  render(<AccountRecovery apiClient={apiClient}/>);const code=await screen.findByLabelText('Recovery code');fireEvent.change(code,{target:{value:'claimed'}});fireEvent.change(screen.getByLabelText('New password'),{target:{value:'a-secure-password-42'}});fireEvent.change(screen.getByLabelText('Confirm new password'),{target:{value:'a-secure-password-42'}});fireEvent.click(screen.getByRole('button',{name:'Change credential'}));
  expect((await screen.findByRole('alert')).textContent).toMatch(/new code before retrying/i);expect(code).toHaveProperty('value','');
 });

 it('submits only once when the form is dispatched twice before the request settles',async()=>{
  let resolveCompletion;const pending=new Promise(resolve=>{resolveCompletion=resolve;});
  const apiClient=vi.fn(async path=>path==='/recovery/config'?{providerType:'local',recoveryMode:'installer-assisted'}:pending);
  render(<AccountRecovery apiClient={apiClient}/>);fireEvent.change(await screen.findByLabelText('Recovery code'),{target:{value:'one-time-code'}});fireEvent.change(screen.getByLabelText('New password'),{target:{value:'a-secure-password-42'}});fireEvent.change(screen.getByLabelText('Confirm new password'),{target:{value:'a-secure-password-42'}});
  const form=screen.getByRole('button',{name:'Change credential'}).closest('form');fireEvent.submit(form);fireEvent.submit(form);
  expect(apiClient.mock.calls.filter(([path])=>path==='/recovery/complete')).toHaveLength(1);resolveCompletion({committed:true});expect(await screen.findByText(/prior sessions were revoked/i)).toBeTruthy();
 });

 it('routes the delivered /recover application entrypoint to the recovery screen',async()=>{
  history.replaceState({},'', '/recover');vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,status:200,text:async()=>JSON.stringify({providerType:'local',recoveryMode:'installer-assisted'})})));
  render(<ProductEntry/>);expect(await screen.findByRole('heading',{name:'Recover access'})).toBeTruthy();
 });
});
