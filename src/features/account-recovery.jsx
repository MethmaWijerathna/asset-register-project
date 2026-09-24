import React,{useEffect,useRef,useState} from 'react';
import {Box} from 'lucide-react';
import {api} from '../lib/api';

const messages={
 INVALID_RECOVERY_PROOF:'That recovery code is invalid, expired, or already used. Ask your installer for a new code.',
 PASSWORD_POLICY_REJECTED:'Choose a password that satisfies the local identity policy.',
 RECOVERY_FAILED:'Recovery did not complete. Ask your installer for a new code before retrying.',
 LOCAL_RECOVERY_UNAVAILABLE:'Local recovery is not available for this identity provider.',
 RECOVERY_ORIGIN_REJECTED:'Recovery must be completed from this AssetFlow installation.'
};

export default function AccountRecovery({apiClient=api}) {
 const [config,setConfig]=useState(null),[proof,setProof]=useState(''),[password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[complete,setComplete]=useState(false);
 const alertRef=useRef(null),submittingRef=useRef(false);
 useEffect(()=>{apiClient('/recovery/config').then(setConfig).catch(()=>setError('Recovery configuration could not be loaded. Contact your administrator.'));},[apiClient]);
 useEffect(()=>{if(error)alertRef.current?.focus();},[error]);
 const submit=async event=>{event.preventDefault();if(submittingRef.current)return;setError('');if(password!==confirmation){setError('The password confirmation does not match.');return;}submittingRef.current=true;setBusy(true);try{await apiClient('/recovery/complete',{method:'POST',body:{proof,password}});setProof('');setPassword('');setConfirmation('');setComplete(true);}catch(e){if(e.committed){setProof('');setError(messages.RECOVERY_FAILED);}else setError(messages[e.code]||'Recovery could not be completed. Ask your installer for a new code.');}finally{submittingRef.current=false;setBusy(false);}};
 return <div className="auth company-setup account-recovery"><section aria-labelledby="recovery-heading"><div className="brand"><span><Box/></span><b>assetflow</b></div>
  <h1 id="recovery-heading">Recover access</h1>
  {error&&<div className="setup-error" role="alert" tabIndex={-1} ref={alertRef}>{error}</div>}
  {!config&&!error?<p role="status">Checking the configured recovery method…</p>:complete?<><p role="status" className="recovery-success">Your credential was changed and prior sessions were revoked.</p><a className="primary setup-signin" href="/">Return to sign in</a></>:config?.providerType==='hosted'?<><p>Your sign-in provider owns credential recovery. AssetFlow does not collect or reset that credential.</p>{config.recoveryUrl?<a className="primary setup-signin" href={config.recoveryUrl}>Continue to your identity provider</a>:<p role="status">Contact your identity provider administrator for recovery.</p>}<a className="link recovery-back" href="/">Back to AssetFlow</a></>:config?.recoveryMode==='installer-assisted'?<><p>Ask your local installer to verify you and issue a short-lived recovery code. The code works once and expires after 15 minutes.</p><form onSubmit={submit}>
   <label htmlFor="recovery-code">Recovery code<input id="recovery-code" required autoComplete="one-time-code" value={proof} onChange={event=>setProof(event.target.value)} /></label>
   <label htmlFor="new-password">New password<input id="new-password" type="password" required minLength={14} maxLength={256} autoComplete="new-password" value={password} onChange={event=>setPassword(event.target.value)} /></label>
   <label htmlFor="confirm-password">Confirm new password<input id="confirm-password" type="password" required minLength={14} maxLength={256} autoComplete="new-password" value={confirmation} onChange={event=>setConfirmation(event.target.value)} /></label>
   <button className="primary" disabled={busy}>{busy?'Changing credential…':'Change credential'}</button>
  </form><a className="link recovery-back" href="/">Back to sign in</a></>:config&&<p role="status">Local recovery is unavailable. Contact your administrator.</p>}
 </section></div>;
}
