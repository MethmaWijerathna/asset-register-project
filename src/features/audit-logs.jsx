import React,{useEffect,useRef,useState} from 'react';
import {api} from '../lib/api';
import {auditFilterErrors,auditOutcomes} from '../lib/audit-contract';

const emptyFilters={search:'',action:'',outcome:'',from:'',to:''};
const outcomeCopy={committed:'Change committed',denied:'Attempt denied — no change committed',failed:'Attempt failed; another related step may already have committed',claimed:'Recovery proof claimed',pending:'Completion pending',unknown:'Outcome unknown'};
function StateDetails({label,value}) {
 if(!value)return null;
 return <div><h3>{label}</h3><dl>{Object.entries(value).map(([key,item])=><React.Fragment key={key}><dt>{key}</dt><dd>{Array.isArray(item)?item.length?item.map(entry=>typeof entry==='string'?entry:`${entry.memberId}: ${entry.effectiveGrants.length?entry.effectiveGrants.join(', '):'None'}`).join('; '):'None':String(item)}</dd></React.Fragment>)}</dl></div>;
}
export default function AuditLogs({apiClient=api}) {
 const [form,setForm]=useState(emptyFilters),[request,setRequest]=useState({filters:emptyFilters,cursor:null,revision:0}),[state,setState]=useState({kind:'loading',entries:[]}),[errors,setErrors]=useState({});
 const sequence=useRef(0),errorRef=useRef(null);
 useEffect(()=>{
  const current=++sequence.current;setState({kind:'loading',entries:[]});
  const params=new URLSearchParams(Object.entries(request.filters).filter(([,value])=>value));if(request.cursor)params.set('cursor',request.cursor);
  Promise.resolve().then(()=>apiClient('/audit-logs'+(params.size?'?'+params.toString():''))).then(result=>{
   if(current!==sequence.current)return;
   setState({kind:'ready',entries:result.entries,nextCursor:result.nextCursor});
  }).catch(error=>{
   if(current!==sequence.current)return;
   const kind=error.code==='ACCESS_DENIED'?'denied':['SIGN_IN_REQUIRED','SESSION_EXPIRED'].includes(error.code)?'authentication':['INVALID_FILTER','INVALID_CURSOR'].includes(error.code)?'invalid':'error';
   if(kind==='invalid')setErrors(error.fields||{filters:'Correct the filters or clear them to reload.'});
   setState({kind,entries:[]});
  });
  return()=>{sequence.current++;};
 },[apiClient,request]);
 const apply=event=>{
  event.preventDefault();sequence.current++;
  const nextErrors=auditFilterErrors(form);setErrors(nextErrors);
  if(Object.keys(nextErrors).length){setState({kind:'invalid',entries:[]});setTimeout(()=>errorRef.current?.focus(),0);return;}
  setRequest(value=>({filters:{...form},cursor:null,revision:value.revision+1}));
 };
 const clear=()=>{sequence.current++;setErrors({});setForm({...emptyFilters});setRequest(value=>({filters:{...emptyFilters},cursor:null,revision:value.revision+1}));};
 const filtered=Object.values(request.filters).some(Boolean);
 const field=(key,label,type='text')=><div className="audit-field"><label htmlFor={'audit-'+key}>{label}</label><input id={'audit-'+key} type={type} value={form[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key]?'audit-'+key+'-error':undefined} onChange={event=>setForm(value=>({...value,[key]:event.target.value}))}/>{errors[key]&&<small id={'audit-'+key+'-error'}>{errors[key]}</small>}</div>;
 return <section className="audit-page" aria-label="Company activity">
  <p>Inspect recorded Company activity. Times and date filters use UTC. Older entries may have unknown context; names marked current were not saved with the event.</p>
  <form className="audit-filters" onSubmit={apply} noValidate>
   {field('search','Search activity')}{field('action','Action identifier')}
   <div className="audit-field"><label htmlFor="audit-outcome">Outcome</label><select id="audit-outcome" value={form.outcome} onChange={event=>setForm(value=>({...value,outcome:event.target.value}))}><option value="">All outcomes</option>{auditOutcomes.map(value=><option key={value} value={value}>{value}</option>)}</select></div>
   {field('from','From date (UTC)','date')}{field('to','To date (UTC)','date')}
   <div className="audit-filter-actions"><button className="primary" type="submit">Apply filters</button><button type="button" onClick={clear}>Clear</button></div>
  </form>
  {state.kind==='invalid'&&<div ref={errorRef} role="alert" tabIndex={-1} className="setup-error">Correct the highlighted filters and apply again, or clear them to start over.{Object.entries(errors).filter(([key])=>!Object.hasOwn(emptyFilters,key)).map(([key,value])=><p key={key}>{value}</p>)}</div>}
  {state.kind==='loading'&&<p role="status">Loading Company activity…</p>}
  {state.kind==='denied'&&<p role="alert">Audit Logs are not available with your current permissions. Choose another permitted section.</p>}
  {state.kind==='authentication'&&<div role="alert"><p>Your session ended. Sign in again to inspect Company activity.</p><a href="/api/v1/identity/start?returnTo=%2Fworkspace%2Faudit-logs">Sign in</a></div>}
  {state.kind==='error'&&<div role="alert"><p>Company activity could not be loaded. Check your connection and retry.</p><button onClick={()=>setRequest(value=>({...value,revision:value.revision+1}))}>Retry</button></div>}
  {state.kind==='ready'&&<>
   <p role="status" aria-live="polite">{state.entries.length?`${state.entries.length} activity ${state.entries.length===1?'entry':'entries'} loaded.`:request.cursor?'You have reached the end of Company activity.':filtered?'No activity matches these filters.':'No Company activity has been recorded yet.'}</p>
   <ol className="audit-entries">{state.entries.map(entry=><li key={entry.id} className="audit-entry">
    <div className="audit-entry-heading"><h2>{entry.description}</h2><time dateTime={entry.createdAt}>{entry.createdAt} (UTC)</time></div>
    <p>{outcomeCopy[entry.outcome]||outcomeCopy.unknown}</p>
    <dl><dt>Actor</dt><dd>{entry.actor.name}</dd><dt>Entity</dt><dd>{entry.entity.type}: {entry.entity.name}</dd>{entry.reason&&<><dt>Reason</dt><dd>{entry.reason}</dd></>}</dl>
    {entry.before||entry.after?<details><summary>Recorded change context</summary><div className="audit-change"><StateDetails label="Before" value={entry.before}/><StateDetails label="After committed change" value={entry.after}/></div></details>:<small>No before/after context was recorded.</small>}
   </li>)}</ol>
   {state.nextCursor?<button type="button" onClick={()=>setRequest(value=>({...value,cursor:state.nextCursor}))}>Load older activity</button>:state.entries.length>0&&<p>End of recorded activity{filtered?' matching these filters':''}.</p>}
  </>}
 </section>;
}
