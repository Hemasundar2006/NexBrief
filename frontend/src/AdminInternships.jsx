import {useEffect,useState} from 'react';
import {api} from './api';
import './internships.css';

const path='/platform/internships';
function AddApplicant({roles,onAdded}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function save(event){
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    if(!fields.phone.trim())delete fields.phone;
    setBusy(true);
    setError('');
    try{
      const {data}=await api(path+'/manual',{method:'POST',body:JSON.stringify(fields)});
      onAdded(data);
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  return <details className="intern-row">
    <summary><strong>+ Add applicant</strong></summary>
    <p>For résumés received by email. Saving opens the applicant’s details without sending mail.</p>
    {roles.length?<form className="intern-fields" onSubmit={save}>
      <label>Full name<input name="name" required minLength={2} maxLength={100}/></label>
      <label>Email address<input name="email" type="email" required maxLength={254}/></label>
      <label>Internship role<select name="role" required defaultValue=""><option value="">Choose a role</option>{roles.map(role=><option key={role}>{role}</option>)}</select></label>
      <label>Phone (optional)<input name="phone" type="tel" maxLength={22}/></label>
      <label>Résumé or portfolio link (optional)<input name="portfolio" type="url" placeholder="https://…" maxLength={500}/></label>
      {error&&<span role="alert">{error}</span>}
      <button disabled={busy}>{busy?'Saving…':'Save applicant'}</button>
    </form>:<p>Open a role below to add an applicant.</p>}
  </details>;
}

function ManualEmail({person,onChange}){
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function send(event){
    event.preventDefault();
    const form=event.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    if(!window.confirm('Send “'+fields.subject+'” to '+person.name+' ('+person.email+')?'))return;
    setBusy(true);
    setMessage('');
    try{
      const {data}=await api(path+'/'+person._id+'/message',{method:'POST',body:JSON.stringify(fields)});
      form.reset();
      onChange(data);
      setMessage('Email sent to '+person.email);
    }catch(e){setMessage(e.message);}
    finally{setBusy(false);}
  }
  return <details className="intern-row"><summary>Write email</summary>
    <form className="intern-fields" onSubmit={send}>
      <strong>To {person.email}</strong>
      <label>Subject<input name="subject" required minLength={2} maxLength={100}/></label>
      <span>Dear {person.name},</span>
      <label>Message<textarea required name="body" rows={5} minLength={2} maxLength={3000}/></label>
      <span>NexBrief Hiring Team</span>
      <small>This email keeps the current application status.</small>
      <button disabled={busy}>{busy?'Sending…':'Send email'}</button>
      <span role="status">{message}</span>
    </form>
  </details>;
}

function Candidate({person:p,onChange,expanded}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const action={Applied:'invite',Invited:'shortlist',Shortlisted:'offer'}[p.status];
  async function submit(e){
    e.preventDefault();
    const body=Object.fromEntries(new FormData(e.currentTarget));
    if(action==='shortlist')body.completed=body.completed==='on';
    else if(!window.confirm('Send this '+(action==='invite'?'interview invite':'offer letter')+' to '+p.name+' ('+p.email+') for '+p.role+'?'))return;
    setBusy(true);
    setError('');
    try{
      const result=await api(path+'/'+p._id+'/'+action,{method:'POST',body:JSON.stringify(body)});
      onChange(result.data);
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  return <details className="intern-row" open={expanded}>
    <summary><strong>{p.name}{p.source==='email'&&<small> · Via email</small>}</strong><span>{p.role}</span><b>{p.status}</b></summary>
    <p>{[p.email,p.phone,p.college,p.course].filter(Boolean).join(' · ')}<br/>Added {new Date(p.createdAt).toLocaleDateString('en-IN')}</p>
    {p.portfolio&&<a href={p.portfolio} target="_blank" rel="noreferrer">Open portfolio or résumé ↗</a>}
    {p.motivation&&<p>{p.motivation}</p>}
    {p.lastMessage?.sentAt&&<p>Last manual email · {p.lastMessage.subject} · {new Date(p.lastMessage.sentAt).toLocaleString('en-IN')}</p>}
    <ManualEmail person={p} onChange={onChange}/>
    {p.invite&&<p>Interview · {p.invite.day} at {p.invite.time} IST · <a href={p.invite.link} target="_blank" rel="noreferrer">Join Meet ↗</a></p>}
    {p.offer&&<p>Offer sent to {p.email} on {new Date(p.offeredAt).toLocaleDateString('en-IN')}<br/>{p.offer.start} – {p.offer.end} · {p.offer.mode} · {p.offer.stipend}<br/>{p.offer.note}<br/>{p.offer.signatory}</p>}
    {action&&<form className="intern-fields" key={action} onSubmit={submit}>
      {action==='invite'&&<>
        <label>Google Meet link<input type="url" required name="link" placeholder="https://meet.google.com/abc-defg-hij"/></label>
        <label>Interview date<input type="date" required name="day"/></label>
        <label>Start time (India, IST)<input type="time" required name="time"/></label>
      </>}
      {action==='shortlist'&&<label className="intern-check"><input type="checkbox" required name="completed"/>I confirm the interview is complete.</label>}
      {action==='offer'&&<>
        <strong>Internship offer letter · {p.name} · {p.role}</strong>
        <label>Start date<input required type="date" name="start"/></label>
        <label>End date<input required type="date" name="end"/></label>
        <label>Work arrangement<input required name="mode" maxLength={100} placeholder="Remote or office location"/></label>
        <label>Stipend and frequency<input required name="stipend" maxLength={100} placeholder="Amount per month or unpaid"/></label>
        <label>Signed by<input required name="signatory" maxLength={100} defaultValue="Hemasundar Maroti, Founder"/></label>
      </>}
      {action!=='shortlist'&&<label>{action==='offer'?'Responsibilities and acceptance instructions':'Message for the applicant'} (optional)<textarea name="note" rows={3} maxLength={2000}/></label>}
      {error&&<span role="alert">{error}</span>}
      <button disabled={busy}>{busy?'Processing…':{invite:'Email interview invite',shortlist:'Add to shortlist',offer:'Email offer letter'}[action]}</button>
    </form>}
  </details>;
}

export default function AdminInternships({shortlist,preview}){
  const [page,setPage]=useState(1);
  const [revision,setRevision]=useState(0);
  const [added,setAdded]=useState('');
  const [result,setResult]=useState(null);
  const [message,setMessage]=useState('');
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    if(preview)return;
    let active=true;
    setResult(null);
    setMessage('');
    api(path+'?shortlist='+shortlist+'&page='+page).then(res=>{if(active)setResult(res);}).catch(e=>{if(active)setMessage(e.message);});
    return ()=>{active=false;};
  },[page,shortlist,preview,revision]);
  async function saveRoles(e){
    e.preventDefault();
    const titles=e.currentTarget.elements.titles.value.split('\n').map(v=>v.trim()).filter(Boolean);
    if(!titles.length&&!window.confirm('Close all internship applications?'))return;
    setSaving(true);
    try{
      await api(path+'/roles',{method:'PUT',body:JSON.stringify({titles})});
      setResult(old=>old&&({...old,roles:titles}));
      setMessage('Open roles updated.');
    }catch(e){setMessage(e.message);}
    finally{setSaving(false);}
  }
  return <section className="main-admin-page intern-admin">
    <small>NEXBRIEF · INTERNSHIPS</small><h1>{shortlist?'Shortlisted applicants':'Internship applications'}</h1>
    <p>{shortlist?'Open a candidate to prepare an individual offer letter.':'Open an application to invite the student to Google Meet. Shortlist after the interview.'}</p>
    {preview?<p>Applicant records are private in preview mode.</p>:<>
      <button onClick={()=>setRevision(n=>n+1)}>Refresh list</button>
      <p role="status">{message||(!result?'Loading applications…':result.total+' applicants')}</p>
      {result&&!shortlist&&<AddApplicant roles={result.roles} onAdded={person=>{
        setAdded(person._id);
        setPage(1);
        setRevision(n=>n+1);
      }}/>}
      {result&&!shortlist&&<details className="intern-row"><summary>Manage open roles</summary>
        <form className="intern-fields" onSubmit={saveRoles}><label>One role per line. Remove a line to close that role without deleting applications.<textarea rows={8} name="titles" defaultValue={result.roles.join('\n')}/></label><button disabled={saving}>Save open roles</button></form>
      </details>}
      {result?.data.map(p=><Candidate key={p._id} person={p} expanded={added===p._id} onChange={updated=>{
        setResult(old=>old&&({...old,data:old.data.map(row=>row._id===updated._id?updated:row)}));
        setMessage(updated.name+' · '+updated.status);
      }}/>)}
      {page>1&&<button onClick={()=>setPage(page-1)}>Previous</button>}
      {result?.total>page*30&&<button onClick={()=>setPage(page+1)}>Next</button>}
    </>}
  </section>;
}
