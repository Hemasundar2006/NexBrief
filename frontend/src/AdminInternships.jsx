import {useEffect,useState} from 'react';
import {api} from './api';
import {BriefcaseBusiness, ChevronDown, Download, Inbox, Mail, Plus, RefreshCw, X} from 'lucide-react';
import './internships.css';
import './internship-admin.css';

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
  return <section className="intern-row">
    <strong>Add applicant</strong>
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
  </section>;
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
  return <details className="intern-row"><summary><Mail size={15}/> Write email <ChevronDown size={14}/></summary>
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

function pdfUrl(pdf){
  const bytes=Uint8Array.from(atob(pdf),ch=>ch.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
}

function SentOfferDownload({person}){
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function download(){
    setBusy(true);
    setMessage('');
    try{
      const {pdf,regenerated}=await api(path+'/'+person._id+'/offer-pdf');
      const link=document.createElement('a');
      link.download='NexBrief-Offer-'+person.name.replace(/[^\p{L}\p{N}-]+/gu,'-')+'-'+person._id.slice(-6)+'.pdf';
      const url=pdfUrl(pdf);
      link.href=url;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      if(regenerated)setMessage('Recreated from the saved offer details.');
    }catch(e){setMessage(e.message);}
    finally{setBusy(false);}
  }
  return <div className="intern-fields">
    <button type="button" disabled={busy} onClick={download}><Download size={16}/>{busy?'Preparing PDF…':'Download offer letter (PDF)'}</button>
    {message&&<small role="status">{message}</small>}
  </div>;
}

function Candidate({person:p,onChange,expanded}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [preview,setPreview]=useState(null);
  const [reject,setReject]=useState(false);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url);},[preview]);
  const action={Applied:'invite',Invited:'shortlist',Shortlisted:'offer'}[p.status];
  async function submit(e){
    e.preventDefault();
    const body=Object.fromEntries(new FormData(e.currentTarget));
    const step=reject?'reject':action==='offer'&&!preview?'preview':action;
    if(step==='shortlist')body.completed=body.completed==='on';
    if(step==='offer')body.issued=preview.issued;
    const label={invite:'interview invite',reject:'rejection email',offer:'signed PDF offer letter'}[step];
    if(label&&!window.confirm('Send this '+label+' to '+p.name+' ('+p.email+') for '+p.role+'?'))return;
    setBusy(true);
    setError('');
    try{
      const result=await api(path+'/'+p._id+'/'+step,{method:'POST',body:JSON.stringify(body)});
      if(step==='preview'){
        setPreview({issued:result.issued,url:pdfUrl(result.pdf)});
        return;
      }
      setPreview(null);
      setReject(false);
      onChange(result.data);
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  return <details className="hire-person" open={expanded}>
    <summary className="hire-grid">
      <span className="hire-identity">
        <span aria-hidden="true">{p.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()}</span>
        <span><strong>{p.name}</strong><small>{p.email}</small></span>
      </span>
      <span className="hire-role">{p.role}</span>
      <time dateTime={p.createdAt}>{new Date(p.createdAt).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</time>
      <span className="hire-status" data-stage={p.status}>{p.status}</span>
      <ChevronDown size={16} aria-hidden="true"/>
    </summary>
    <div className="hire-body">
    <div className="hire-profile">
    <strong>Applicant details</strong>
    <p>{p.source==='email'?'Added from email':'Website application'}</p>
    {p.phone&&<a href={'tel:'+p.phone}>{p.phone}</a>}
    <p>{[p.college,p.course].filter(Boolean).join(' · ')}</p>
    {p.portfolio&&<a href={p.portfolio} target="_blank" rel="noreferrer">Open portfolio or résumé ↗</a>}
    {p.motivation&&<p>{p.motivation}</p>}
    {p.lastMessage?.sentAt&&<p>Last manual email · {p.lastMessage.subject} · {new Date(p.lastMessage.sentAt).toLocaleString('en-IN')}</p>}
    <ManualEmail person={p} onChange={onChange}/>
    </div>
    <div className="hire-next">
    <strong>{{invite:'Schedule interview',shortlist:'Interview decision',offer:'Prepare offer'}[action]||'Decision sent'}</strong>
    {p.invite&&<p>Interview · {p.invite.day} at {p.invite.time} IST · <a href={p.invite.link} target="_blank" rel="noreferrer">Join Meet ↗</a></p>}
    {p.offer&&<p>Offer sent to {p.email} on {new Date(p.offeredAt).toLocaleDateString('en-IN')}<br/>{p.offer.start} – {p.offer.end} · {p.offer.mode} · {p.offer.stipend}<br/>{p.offer.note}<br/>{p.offer.signatory}</p>}
    {p.status==='Offer sent'&&<SentOfferDownload person={p}/>}
    {p.rejectedAt&&<p>Rejection emailed on {new Date(p.rejectedAt).toLocaleString('en-IN')}<br/>{p.rejection?.note}</p>}
    {action&&<form hidden={reject} style={reject?{display:'none'}:undefined} className="intern-fields" key={action} onSubmit={submit} onChange={()=>setPreview(null)}>
      {action==='invite'&&<>
        <label>Google Meet link<input type="url" required name="link" placeholder="https://meet.google.com/abc-defg-hij"/></label>
        <label>Interview date<input type="date" required name="day"/></label>
        <label>Start time (India, IST)<input type="time" required name="time"/></label>
      </>}
      {action==='shortlist'&&<label className="intern-check"><input type="checkbox" required name="completed"/>I confirm the interview is complete.</label>}
      {action==='offer'&&<>
        <small>To {p.email} · Signed by Hemasundar Maroti, Founder</small>
        <label>Team<input name="team" required minLength={2} maxLength={100} placeholder="Engineering"/></label>
        <label>Project or feature<input name="project" required minLength={2} maxLength={100} placeholder="the Outbound discovery dashboard"/></label>
        <label>Start date<input required type="date" name="start"/></label>
        <label>End date<input required type="date" name="end"/></label>
        <label>Work arrangement<input required name="mode" maxLength={100} placeholder="Remote or office location"/></label>
        <label>Stipend and frequency<input required name="stipend" maxLength={100} placeholder="Amount per month or unpaid"/></label>
        <label>Schedule and time zone<input required name="schedule" maxLength={100} placeholder="Working days and hours per week (IST)"/></label>
        <label>Reporting to<input required name="supervisor" maxLength={100} defaultValue="Hemasundar Maroti, Founder"/></label>
        <label>Responsibilities<textarea name="responsibilities" required minLength={5} maxLength={650} rows={4} placeholder="You will…"/></label>
        <label>Accept by (IST)<input required type="date" name="deadline"/></label>
        {preview&&<div><a href={preview.url} target="_blank" rel="noopener noreferrer">Open signed PDF preview ↗</a> · <a download="NexBrief-Internship-Offer.pdf" href={preview.url}>Download PDF</a></div>}
      </>}
      {action==='invite'&&<label>Message for the applicant (optional)<textarea name="note" rows={3} maxLength={2000}/></label>}
      {error&&<span role="alert">{error}</span>}
      <button disabled={busy}>{busy?'Processing…':{invite:'Email interview invite',shortlist:'Add to shortlist',offer:preview?'Send offer letter':'Generate PDF preview'}[action]}</button>
    </form>}
    {action&&<div className="intern-fields">
      <button type="button" className="intern-decline" disabled={busy} onClick={()=>{setReject(!reject);setError('');}}>{reject?'Cancel rejection':'Prepare rejection email'}</button>
      {reject&&<form className="intern-fields" onSubmit={submit}>
        <strong>To {p.email}</strong>
        <span>Dear {p.name}, thank you for the time you put into your application for the {p.role} position at NexBrief. We have decided not to move forward with your application for this role.</span>
        <label>Personal message (optional)<textarea name="note" maxLength={2000} rows={3}/></label>
        <span>We appreciate your interest and wish you the best in your search.</span>
        {error&&<span role="alert">{error}</span>}
        <button disabled={busy}>{busy?'Sending…':'Send rejection email'}</button>
      </form>}
    </div>}
    </div></div>
  </details>;
}

export default function AdminInternships({shortlist,preview}){
  const [page,setPage]=useState(1);
  const [status,setStatus]=useState('');
  const [role,setRole]=useState('');
  const [filterRoles,setFilterRoles]=useState([]);
  const statuses=shortlist?['Shortlisted','Offer sent']:['Applied','Invited','Shortlisted','Offer sent','Rejected'];
  function resetFilters(){
    setPage(1);
    setStatus('');
    setRole('');
  }
  const [revision,setRevision]=useState(0);
  const [added,setAdded]=useState('');
  const [panel,setPanel]=useState('');
  const [result,setResult]=useState(null);
  const [message,setMessage]=useState('');
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    if(preview)return;
    let active=true;
    setResult(null);
    setMessage('');
    const query=new URLSearchParams({shortlist,page});
    if(status)query.set('status',status);
    if(role)query.set('role',role);
    api(path+'?'+query).then(res=>{
      if(!active)return;
      if(page>1&&!res.data.length){setPage(1);return;}
      setResult(res);
      setFilterRoles(res.filterRoles||res.roles);
    }).catch(e=>{if(active)setMessage(e.message);});
    return ()=>{active=false;};
  },[page,shortlist,preview,revision,status,role]);
  async function saveRoles(e){
    e.preventDefault();
    const titles=e.currentTarget.elements.titles.value.split('\n').map(v=>v.trim()).filter(Boolean);
    if(!titles.length&&!window.confirm('Close all internship applications?'))return;
    setSaving(true);
    try{
      await api(path+'/roles',{method:'PUT',body:JSON.stringify({titles})});
      setResult(old=>old&&({...old,roles:titles}));
      setFilterRoles(old=>[...new Set([...old,...titles])].sort());
      setMessage('Open roles updated.');
      setPanel('');
    }catch(e){setMessage(e.message);}
    finally{setSaving(false);}
  }
  return <section className="main-admin-page intern-admin">
    <header className="hire-head">
      <div><small>INTERNSHIPS</small><h1>{shortlist?'Shortlisted applicants':'Applications'}</h1>
      <p>{shortlist?'Review candidates and send signed offers.':'Select an applicant to review their details or schedule an interview.'}</p></div>
      {!preview&&!shortlist&&<div className="hire-actions">
        <button disabled={!result} aria-expanded={panel==='roles'} onClick={()=>setPanel(panel==='roles'?'':'roles')}><BriefcaseBusiness size={15}/>Manage roles</button>
        <button disabled={!result} aria-expanded={panel==='add'} onClick={()=>setPanel(panel==='add'?'':'add')}>{panel==='add'?<X size={16}/>:<Plus size={16}/>} {panel==='add'?'Close':'Add applicant'}</button>
      </div>}
    </header>
    {preview?<p>Applicant records are private in preview mode.</p>:<>
      {result&&panel==='add'&&<AddApplicant roles={result.roles} onAdded={person=>{
        setAdded(person._id);
        setPanel('');
        resetFilters();
        setRevision(n=>n+1);
      }}/>}
      {result&&panel==='roles'&&<section className="intern-row"><strong>Manage open roles</strong>
        <form className="intern-fields" onSubmit={saveRoles}><label>One role per line. Remove a line to close that role without deleting applications.<textarea rows={8} name="titles" defaultValue={result.roles.join('\n')}/></label><button disabled={saving}>Save open roles</button></form>
      </section>}
      {result&&message&&<p role="status">{message}</p>}
      <div className="hire-list">
      <div className="intern-fields intern-filters" role="group" aria-label="Filter applications">
        <label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}>
          <option value="">All statuses</option>
          {statuses.map(item=><option key={item}>{item}</option>)}
        </select></label>
        <label>Internship role<select value={role} onChange={e=>{setRole(e.target.value);setPage(1);}}>
          <option value="">All roles</option>
          {filterRoles.map(item=><option key={item}>{item}</option>)}
        </select></label>
        <button disabled={!status&&!role} onClick={resetFilters}>Clear filters</button>
        <button title="Refresh list" aria-label="Refresh list" onClick={()=>setRevision(n=>n+1)}><RefreshCw size={16}/></button>
      </div>
      {result?.total>0?<div className="hire-grid hire-labels"><span>Applicant ({result.total})</span><span>Role</span><span>Added</span><span>Status</span></div>:
        <div className="hire-empty" role="status"><Inbox size={24}/>{!result?message||'Loading applications…':role||status?'No matches. Try a different role or status.':shortlist?'Shortlisted candidates will appear here.':'No applications yet.'}</div>}
      {result?.data.map(p=><Candidate key={p._id} person={p} expanded={added===p._id} onChange={updated=>{
        if((status&&updated.status!==status)||(shortlist&&updated.status==='Rejected')){
          setRevision(n=>n+1);
          return;
        }
        setResult(old=>{
          if(!old)return old;
          return {...old,data:old.data.map(row=>row._id===updated._id?updated:row)};
        });
        setMessage(updated.name+' · '+updated.status);
      }}/>)}
      {result?.total>30&&<div className="hire-pages">
        <button disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button>
        Page {page} of {Math.ceil(result.total/30)}
        <button disabled={result.total<=page*30} onClick={()=>setPage(page+1)}>Next</button>
      </div>}
      </div>
    </>}
  </section>;
}
