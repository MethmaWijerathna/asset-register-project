import React,{useEffect,useId,useRef,useState} from 'react';
import {Box,LogOut,Menu,X} from 'lucide-react';
import {persistSafeDraft,readSafeDraft} from '../lib/safe-draft';
import AdministrationMembers from './administration-members';
import AdministrationRoles from './administration-roles';
import AuditLogs from './audit-logs';

export default function WorkspaceShell({workspace,busy,onNavigate,onLogout,notice,error,apiClient}) {
 const [drawerOpen,setDrawerOpen]=useState(false),[mobile,setMobile]=useState(()=>globalThis.matchMedia?.('(max-width: 650px)').matches||false),[draft,setDraft]=useState(()=>readSafeDraft(workspace.draftScope).workspaceNote||''),[announcement,setAnnouncement]=useState('');
 const navigationId=useId(),mainRef=useRef(null),menuRef=useRef(null),navigationRef=useRef(null);
 useEffect(()=>{setDrawerOpen(false);mainRef.current?.focus();},[workspace.currentSection.path]);
 useEffect(()=>{setDraft(readSafeDraft(workspace.draftScope).workspaceNote||'');},[workspace.draftScope]);
 useEffect(()=>{const query=globalThis.matchMedia?.('(max-width: 650px)');if(!query)return;const update=()=>setMobile(query.matches);update();if(query.addEventListener)query.addEventListener('change',update);else query.addListener?.(update);return()=>{if(query.removeEventListener)query.removeEventListener('change',update);else query.removeListener?.(update);};},[]);
 useEffect(()=>{if(!mobile)setDrawerOpen(false);},[mobile]);
 const closeDrawer=()=>{setDrawerOpen(false);menuRef.current?.focus();};
 useEffect(()=>{if(!drawerOpen||!mobile)return;const navigation=navigationRef.current,focusable=()=>[...navigation.querySelectorAll('button:not(:disabled)')];focusable()[0]?.focus();const contain=event=>{if(event.key==='Escape'){event.preventDefault();closeDrawer();return;}if(event.key!=='Tab')return;const items=focusable();if(!items.length)return;const first=items[0],last=items.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}};addEventListener('keydown',contain);return()=>removeEventListener('keydown',contain);},[drawerOpen,mobile]);
 const saveDraft=value=>{setDraft(value);setAnnouncement(persistSafeDraft(workspace.draftScope,{workspaceNote:value})?'Draft saved on this device for this browser session.':'Draft could not be saved in this browser session.');};
 const chooseDestination=path=>{if(mobile)closeDrawer();onNavigate(path);};
 return <div className="workspace-shell">
  <header className="workspace-header">
   <div className="shell-brand"><span><Box size={19}/></span><b>assetflow</b></div>
   <div className="workspace-identity"><small>Company</small><strong>{workspace.companyName}</strong><span aria-hidden="true">/</span><b>{workspace.currentSection.label}</b></div>
   <button ref={menuRef} className="shell-menu" type="button" aria-controls={navigationId} aria-expanded={drawerOpen} onClick={()=>setDrawerOpen(value=>!value)}>{drawerOpen?<X/>:<Menu/>}<span>{drawerOpen?'Close':'Menu'}</span></button>
  </header>
  <div className="workspace-layout">
   <nav ref={navigationRef} id={navigationId} className={drawerOpen?'shell-navigation open':'shell-navigation'} aria-label="Company workspace" aria-hidden={mobile&&!drawerOpen?true:undefined} aria-busy={busy||undefined} inert={mobile&&!drawerOpen?'':undefined}>
    {workspace.destinations.map(destination=><button key={destination.key} type="button" disabled={busy} className={destination.path===workspace.currentSection.path?'active':''} aria-current={destination.path===workspace.currentSection.path?'page':undefined} onClick={()=>chooseDestination(destination.path)}>{destination.label}</button>)}
    <button type="button" className="shell-logout" disabled={busy} onClick={onLogout}><LogOut size={17}/> Sign out</button>
   </nav>
   {drawerOpen&&<button className="drawer-scrim" aria-label="Close navigation" onClick={closeDrawer}/>} 
   <main ref={mainRef} className="workspace-content" id="main-content" tabIndex={-1} aria-hidden={mobile&&drawerOpen?true:undefined} inert={mobile&&drawerOpen?'':undefined}>
    {error&&<div className="setup-error" role="alert">{error}</div>}
    {notice&&<div className="workspace-notice" role="status">{notice}</div>}
    <p className="section-eyebrow">{workspace.companyName}</p>
    <h1>{workspace.currentSection.label}</h1>
    <p className="section-intro">You are signed in to your permitted Company workspace.</p>
    {workspace.currentSection.key==='audit-logs'?<AuditLogs apiClient={apiClient}/>:workspace.currentSection.key==='administration'?<div className="administration-stack"><AdministrationMembers apiClient={apiClient}/><AdministrationRoles apiClient={apiClient} onNavigate={onNavigate}/></div>:<section className="workspace-empty" aria-labelledby="workspace-empty-title">
     <h2 id="workspace-empty-title">No records here yet</h2>
     <p>This section is ready for Company data in a later story.</p>
    </section>}
    <section className="safe-draft" aria-labelledby="safe-draft-heading">
     <h2 id="safe-draft-heading">Working note</h2>
     <p>Ordinary text is kept only for this browser session so it can be restored after sign-in. Do not enter passwords, tokens, or other secrets.</p>
     <label htmlFor="workspace-note">Unsent note</label>
     <textarea id="workspace-note" value={draft} maxLength={5000} onChange={event=>saveDraft(event.target.value)}/>
     <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
    </section>
   </main>
  </div>
 </div>;
}
