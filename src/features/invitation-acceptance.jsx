import React,{useEffect,useState} from 'react';
import {Box} from 'lucide-react';
import {api} from '../lib/api';

const denied='This invitation is invalid, expired, already used, or does not match your verified identity.';
export default function InvitationAcceptance({apiClient=api}) {
 const [continuation,setContinuation]=useState(()=>new URLSearchParams(location.search).get('continuation')),[state,setState]=useState('checking'),[error,setError]=useState(''),[companyName,setCompanyName]=useState(''),[attempt,setAttempt]=useState(0),[canRetry,setCanRetry]=useState(false);
 useEffect(()=>{let cancelled=false;const run=async()=>{let value=continuation;try{
  const token=new URLSearchParams(location.search).get('token');
  if(token){const prepared=await apiClient('/invitations/prepare',{method:'POST',body:{token}});value=prepared.continuation;if(cancelled)return;setContinuation(value);setCompanyName(prepared.companyName||'');history.replaceState(null,'',prepared.continueTo);}
  if(!value)throw Object.assign(new Error(),{code:'INVITATION_INVALID'});
  try{await apiClient('/session');}catch(e){if(['SIGN_IN_REQUIRED','SESSION_EXPIRED'].includes(e.code)){if(!cancelled)setState('signin');return;}throw e;}
  if(!cancelled)setState('accepting');const accepted=await apiClient('/invitations/accept',{method:'POST',body:{continuation:value}});if(!cancelled){setCompanyName(accepted.companyName||'your Company');setState('complete');history.replaceState(null,'','/accept');}
 }catch(e){if(!cancelled){const invalid=e.code==='INVITATION_INVALID';setError(invalid?denied:e.fields?.repair||'The invitation could not be completed. Check your connection and retry.');setCanRetry(!invalid);setState('error');}}};run();return()=>{cancelled=true;};},[attempt]);
 const returnTo='/accept?continuation='+encodeURIComponent(continuation||'');
 return <div className="auth company-setup invitation-acceptance"><section aria-labelledby="accept-heading"><div className="brand"><span><Box/></span><b>assetflow</b></div><h1 id="accept-heading">{companyName?`Join ${companyName}`:'Join your Company'}</h1>
  {state==='checking'||state==='accepting'?<p role="status">{state==='checking'?'Checking the invitation…':'Creating your membership…'}</p>:state==='signin'?<><p>Sign in with the verified work email named by this invitation{companyName?` to join ${companyName}`:''}.</p><a className="primary setup-signin" href={'/api/v1/identity/start?returnTo='+encodeURIComponent(returnTo)}>Sign in to accept</a></>:state==='complete'?<><p role="status">Your Employee membership for {companyName} is active.</p><a className="primary setup-signin" href="/workspace/my-requests">Open Company workspace</a></>:<><div className="setup-error" role="alert">{error||denied}</div>{canRetry&&<button className="primary" onClick={()=>{setState('checking');setError('');setCanRetry(false);setAttempt(value=>value+1);}}>Retry invitation</button>}<a className="link recovery-back" href="/">Return to sign in</a></>}
 </section></div>;
}
