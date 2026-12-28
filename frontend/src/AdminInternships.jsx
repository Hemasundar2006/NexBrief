import {useEffect,useState} from 'react';
import {api} from './api';
import './internships.css';

const path='/platform/internships';
function Candidate({person:p,onChange}){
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
  return <details className="intern-row">
    <summary><strong>{p.name}</strong><span>{p.role}</span><b>{p.status}</b></summary>
    <p>{p.email} · {p.phone}<br/>{p.college} · {p.course}<br/>Applied {new Date(p.createdAt).toLocaleDateString('en-IN')}</p>
    {p.portfolio&&<a href={p.portfolio} target="_blank" rel="noreferrer">Open portfolio or résumé ↗</a>}
    <p>{p.motivation}</p>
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
      {result&&!shortlist&&<details className="intern-row"><summary>Manage open roles</summary>
        <form className="intern-fields" onSubmit={saveRoles}><label>One role per line. Remove a line to close that role without deleting applications.<textarea rows={8} name="titles" defaultValue={result.roles.join('\n')}/></label><button disabled={saving}>Save open roles</button></form>
      </details>}
      {result?.data.map(p=><Candidate key={p._id} person={p} onChange={updated=>{
        setResult(old=>({...old,data:old.data.map(row=>row._id===updated._id?updated:row)}));
        setMessage(updated.name+' · '+updated.status);
      }}/>)}
      {page>1&&<button onClick={()=>setPage(page-1)}>Previous</button>}
      {result?.total>page*30&&<button onClick={()=>setPage(page+1)}>Next</button>}
    </>}
  </section>;
}
