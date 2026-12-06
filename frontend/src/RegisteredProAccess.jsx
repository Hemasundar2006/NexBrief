import {useEffect,useState} from 'react';
import {api} from './api';
import './registeredProAccess.css';

export default function RegisteredProAccess({preview=false}){
  const [rows,setRows]=useState([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState('');
  async function load(){
    if(preview){setRows([{id:'sample',name:'Sample member',email:'member@example.com',workspace:{plan:'free'}}]);return;}
    try{const result=await api('/platform/members');setRows(result.data||[]);setError('');}
    catch(problem){setError(problem.message);}
  }
  useEffect(()=>{void load();},[preview]);
  async function grant(row){
    setBusy(row.id);setError('');
    try{await api(`/platform/members/${row.id}/pro`,{method:'PATCH',body:JSON.stringify({days:14})});await load();}
    catch(problem){setError(problem.message);}
    finally{setBusy('');}
  }
  async function revoke(row){
    if(!window.confirm(`Revoke admin-granted Pro access for ${row.name}?`))return;
    setBusy(row.id);setError('');
    try{await api(`/platform/members/${row.id}/pro`,{method:'DELETE'});await load();}
    catch(problem){setError(problem.message);}
    finally{setBusy('');}
  }
  return <section className="main-admin-page registered-pro-access"><span className="platform-detail-kicker">REGISTERED ACCOUNTS</span><h1>Registered Pro access</h1><p>Grant 14 days of Pro to a registered member, see when it ends, or revoke an admin grant. Paid plans are managed through billing.</p>{error&&<p className="platform-error" role="alert">{error}</p>}<div className="admin-table"><div className="admin-table-head"><span>Member</span><span>Email</span><span>Plan</span><span>Access ends</span><span>Action</span></div>{rows.map(row=>{const workspace=row.workspace||{};const active=workspace.plan==='pro'&&workspace.subscriptionStatus==='ADMIN_GRANT'&&workspace.expiresAt&&new Date(workspace.expiresAt)>new Date();const paid=['pro','plus'].includes(workspace.plan)&&workspace.subscriptionStatus!=='ADMIN_GRANT'&&(!workspace.expiresAt||new Date(workspace.expiresAt)>new Date());return <div className="admin-table-row" key={row.id}><strong>{row.name}</strong><span>{row.email}</span><span className={`ws-plan-badge ws-plan-${workspace.plan||'free'}`}>{workspace.plan||'free'}{active?' · Admin grant':''}</span><span>{workspace.subscriptionStatus==='ADMIN_GRANT'&&workspace.expiresAt?<>{new Date(workspace.expiresAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}{!active?' · Ended':''}</>:'—'}</span><span className="registered-pro-action">{active?<button type="button" disabled={preview||busy===row.id} onClick={()=>revoke(row)}>{busy===row.id?'Working…':'Revoke Pro access'}</button>:paid?<small>Managed in billing</small>:<button type="button" disabled={preview||busy===row.id} onClick={()=>grant(row)}>{busy===row.id?'Granting…':'Give 14 days Pro'}</button>}</span></div>})}{!rows.length&&<p>No registered accounts found.</p>}</div></section>;
}
