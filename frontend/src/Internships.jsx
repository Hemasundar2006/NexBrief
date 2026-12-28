import {useEffect,useState} from 'react';
import LandingNav from './LandingNav';
import LandingFooter from './LandingFooter';
import {api} from './api';
import './dub-theme.css';
import './dub-light.css';
import './reaidy.css';
import './dub-reference.css';
import './landing-experience.css';
import './internships.css';

export default function Internships(){
  const [listing,setListing]=useState(null);
  const [role,setRole]=useState('');
  const [error,setError]=useState('');
  const [sent,setSent]=useState('');
  const [busy,setBusy]=useState(false);
  const load=()=>{
    setError('');
    api('/internships',{skipAuth:true,skipAuthRefresh:true}).then(setListing).catch(e=>setError(e.message));
  };
  useEffect(load,[]);
  async function apply(event){
    event.preventDefault();
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try{
      const result=await api('/internships',{method:'POST',skipAuth:true,skipAuthRefresh:true,body:JSON.stringify({...fields,consent:fields.consent==='on'})});
      setSent(result.message);
      document.getElementById('application').scrollIntoView();
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  const roles=listing?.data||[];
  const groups=listing?.groups||{};
  const extra=roles.filter(title=>!Object.values(groups).flat().includes(title));
  return <div className="reaidy-page">
    <LandingNav active="internships"/>
    <main className="nb-intern">
      <header><small>NEXBRIEF · STUDENT INTERNSHIPS</small><h1>Join the team behind NexBrief.</h1>
        <p>Help freelancers find clients and manage projects. Choose a role, share what you’ve worked on and tell us what you want to learn.</p></header>
      {!listing && (error?<div role="alert">{error} <button onClick={load}>Retry</button></div>:<p>Loading open roles…</p>)}
      {listing && !roles.length && <p>Applications are currently closed.</p>}
      {!!roles.length && <div className="intern-layout">
        <section><h2>Open roles · {roles.length}</h2>
          {Object.entries({...groups,Other:extra}).map(([group,list])=>{
            const open=list.filter(title=>roles.includes(title));
            return open.length>0 && <div key={group}><h3>{group}</h3>{open.map(title=>
              <a href="#application" key={title} aria-current={role===title?'true':undefined} onClick={()=>{if(!busy){setRole(title);setSent('');setError('');}}}>{title}<span>Apply Now ↘</span></a>)}</div>;
          })}
        </section>
        <section id="application"><h2>{sent?'Application received':'Apply for an internship'}</h2>
          {sent?<p role="status">{sent}</p>:<form onSubmit={apply} className="intern-fields">
            <label>Role<select name="role" required value={role} onChange={e=>setRole(e.target.value)}><option value="">Choose a role</option>{roles.map(r=><option key={r}>{r}</option>)}</select></label>
            <label>Full name<input required name="name" minLength={2} maxLength={100} autoComplete="name"/></label>
            <label>Email address<input required name="email" type="email" maxLength={254} autoComplete="email"/></label>
            <label>Phone number<input required name="phone" type="tel" minLength={7} maxLength={22} autoComplete="tel"/></label>
            <label>College or university<input required name="college" minLength={2} maxLength={100}/></label>
            <label>Course and year<input required name="course" minLength={2} maxLength={100} placeholder="B.Tech, third year"/></label>
            <label>Portfolio or résumé link (optional)<input name="portfolio" type="url" pattern="https://.*" maxLength={500} placeholder="https://…"/></label>
            <label>Why this role? <textarea required minLength={10} maxLength={1500} name="motivation" rows={4} placeholder="Share a project, skill or interest."/></label>
            <label className="intern-check"><input type="checkbox" name="consent" required/>I agree to NexBrief using my details to review this application and contact me about this internship.</label>
            {error&&<p role="alert">{error}</p>}
            <button disabled={busy}>{busy?'Submitting…':'Submit application →'}</button>
            <small>Interview invitations arrive by email with a Google Meet link and time.</small>
          </form>}
        </section>
      </div>}
    </main><LandingFooter includeWaitlist={false}/>
  </div>;
}
