import {useEffect,useState} from 'react';
import {LoaderCircle} from 'lucide-react';
import {api} from './api';
import './journey-controls.css';

const copy={
  Leads:['Inquiry link','Share this link to receive new project requests.'],
  Qualification:['Project fit','Review whether each request fits your services.'],
  'Follow-ups':['Follow-up reminders','Plan your next message and mark it when sent.'],
  Proposals:['Proposal links','Create a private link for a client to review.']
};

export default function JourneyControls({page,leads=[],proposals=[]}){
  const [form,setForm]=useState(null);
  const [sequences,setSequences]=useState([]);
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [link,setLink]=useState('');
  async function run(fn){setBusy(true);setNotice('');try{await fn();}catch(error){setNotice(error.message);}finally{setBusy(false);}}
  useEffect(()=>{
    let active=true;
    if(page==='Leads')api('/journey/form').then(result=>{if(active)setForm(result.data);}).catch(error=>{if(active)setNotice(error.message);});
    if(page==='Follow-ups')api('/journey/sequences').then(result=>{if(active)setSequences(result.data);}).catch(error=>{if(active)setNotice(error.message);});
    return ()=>{active=false;};
  },[page]);
  async function change(sequence,body){await api(`/journey/sequences/${sequence._id}`,{method:'PATCH',body:JSON.stringify(body)});setSequences((await api('/journey/sequences')).data);}
  if(!copy[page])return null;
  return <section className="ws-card ws-journey-controls">
    <header className="ws-journey-header"><div><span className="ws-eyebrow">NEXT STEP</span><h2>{copy[page][0]}</h2><p>{copy[page][1]}</p></div></header>
    {notice&&<p className="ws-journey-notice" role="status">{notice}</p>}
    {busy&&<div className="ws-journey-loading" role="status"><LoaderCircle size={16} className="ws-journey-spin"/>Updating…</div>}
    {page==='Leads'&&form&&<div className="ws-journey-link-row"><label>Public inquiry link<input readOnly value={`${location.origin}/inquiry/${form.token}`}/></label><button className="ws-button ws-secondary" disabled={busy} onClick={()=>run(async()=>{const result=await api('/journey/form',{method:'PATCH',body:JSON.stringify({enabled:!form.enabled})});setForm(result.data);})}>{form.enabled?'Pause inquiries':'Enable inquiries'}</button></div>}
    {page==='Qualification'&&<div className="ws-journey-rows">{leads.length?leads.map(lead=><div className="ws-journey-row" key={lead.id}><strong>{lead.company}</strong><button className="ws-button ws-secondary" disabled={busy} onClick={()=>run(async()=>{const result=await api(`/journey/qualify/${lead.id}`,{method:'POST'});setNotice(`${lead.company}: ${result.data.score}/100 — ${result.data.reasons.join(', ')}. The result was saved. Refresh to update the list.`);})}>Check fit</button></div>):<p className="ws-journey-empty">Add a client request to check project fit.</p>}</div>}
    {page==='Follow-ups'&&<><select className="ws-journey-select" aria-label="Start a follow-up sequence" defaultValue="" disabled={busy} onChange={event=>{const id=event.target.value;if(id)run(async()=>{await api(`/journey/sequences/${id}`,{method:'POST'});setSequences((await api('/journey/sequences')).data);});event.target.value='';}}><option value="">Choose a client to start reminders</option>{leads.filter(lead=>!['Won','Lost'].includes(lead.stage)).map(lead=><option key={lead.id} value={lead.id}>{lead.company}</option>)}</select><div className="ws-journey-rows">{sequences.map(sequence=><article className="ws-journey-sequence" key={sequence._id}><div className="ws-journey-row"><strong>{leads.find(lead=>lead.id===sequence.leadId)?.company||'Client follow-up'}</strong><button className="ws-button ws-secondary" disabled={busy} onClick={()=>run(()=>change(sequence,{paused:!sequence.paused}))}>{sequence.paused?'Resume':'Pause'}</button></div>{!sequence.paused&&sequence.steps.map((step,index)=><div className="ws-journey-step" key={step._id}><label>{new Date(step.dueAt).toLocaleDateString()} · {step.done?'Completed':new Date(step.dueAt)<new Date()?'Due now':'Scheduled'}<textarea aria-label="Follow-up message" defaultValue={step.content} onBlur={event=>{if(event.target.value!==step.content)run(()=>change(sequence,{step:index,content:event.target.value}));}}/></label><button className="ws-button ws-secondary" disabled={busy||step.done} onClick={()=>run(()=>change(sequence,{step:index,done:true}))}>Mark sent</button></div>)}</article>)}</div></>}
    {page==='Proposals'&&<><div className="ws-journey-rows">{proposals.length?proposals.map(proposal=><div className="ws-journey-row" key={proposal.id}><strong>{proposal.title}</strong><button className="ws-button ws-secondary" disabled={busy} onClick={()=>run(async()=>{const result=await api(`/journey/proposals/${proposal.id}/share`,{method:'POST'});setLink(`${location.origin}/proposal/${result.data.token}`);})}>Create link</button></div>):<p className="ws-journey-empty">Create a proposal to share it with a client.</p>}</div>{link&&<label className="ws-journey-result">Private proposal link<input readOnly value={link}/></label>}</>}
  </section>;
}
