import {useEffect,useState} from 'react';
import {api} from './api';
import AccessCodeAdmin from './AccessCodeAdmin';
import './registeredProAccess.css';
export default function RegisteredProAccess({preview=false}){
 const [rows,setRows]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState('');
 async function load(){if(preview){setRows([{id:'sample',name:'Sample member',email:'member@example.com',workspace:{plan:'free'}}]);return;}try{const result=await api('/platform/members');setRows(result.data||[]);setError('')}catch(e){setError(e.message)}}
 useEffect(()=>{load()},[preview]);
 async function action(row,method){setBusy(row.id);try{await api(`/platform/members/${row.id}/pro`,{method,body:method==='PATCH'?JSON.stringify({days:14}):undefined});load()}catch(e){setError(e.message)}finally{setBusy('')}}
 return <><AccessCodeAdmin preview={preview}/><section className="main-admin-page registered-pro-access"><span className="platform-detail-kicker">REGISTERED ACCOUNTS</span><h1>Registered Pro access</h1><p>Grant or revoke admin access for registered accounts. Paid code usage is tracked separately above.</p>{error&&<p className="platform-error" role="alert">{error}</p>}<div className="admin-table"><div className="admin-table-head"><span>Member</span><span>Email</span><span>Plan</span><span>Access ends</span><span>Action</span></div>{rows.map(row=>{const workspace=row.workspace||{};const active=workspace.subscriptionStatus==='ADMIN_GRANT'&&workspace.expiresAt&&new Date(workspace.expiresAt)>new Date();return <div className="admin-table-row" key={row.id}><strong>{row.name}</strong><span>{row.email}</span><span>{workspace.plan||'free'}{active?' · Admin grant':''}</span><span>{workspace.expiresAt?new Date(workspace.expiresAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}):'—'}</span><span>{active?<button disabled={busy===row.id} onClick={()=>action(row,'DELETE')}>{busy===row.id?'Working…':'Revoke Pro access'}</button>:<button disabled={preview||busy===row.id} onClick={()=>action(row,'PATCH')}>{busy===row.id?'Granting…':'Give 14 days Pro'}</button>}</span></div>})}{!rows.length&&<p>No registered accounts found.</p>}</div></section></>;
}
