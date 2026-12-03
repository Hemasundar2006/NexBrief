import {useState} from 'react';
import {Film,Plus,Search,Eye,Copy,Archive,ArrowLeft} from 'lucide-react';
import {api} from './api';
import './video-packages.css';
import './video-form.css';

const packagePresets = [
 {
  name: 'Instagram Reel Starter',
  description: 'One vertical reel for a creator or a new Instagram page.',
  deliverables: ['One 9:16 reel up to 30 seconds', 'Captions and a cover frame'],
  questions: ['What is your Instagram handle?', 'Can you share your footage and a reference reel?'],
  includedFeatures: ['Basic color correction', 'Audio cleanup'],
  amount: 999, depositPercent: 30, revisions: 1, billingType: 'one-time',
  timeline: '2 business days after footage arrives',
  availability: 'Weekday editing slots by request',
  terms: 'A 30% deposit reserves the slot. The balance is due before final delivery.',
 },
 {
  name: 'Weekly Short Video Pack',
  description: 'Four short edits for a week of Instagram Reels or YouTube Shorts.',
  deliverables: ['Four vertical videos up to 60 seconds each', 'Captions and cover frames for all four'],
  questions: ['What is your posting schedule?', 'Can you share brand assets and references?'],
  includedFeatures: ['Consistent caption styling', 'Exports ready for Instagram or YouTube'],
  amount: 3499, depositPercent: 40, revisions: 2, billingType: 'one-time',
  timeline: '5 business days after all footage arrives',
  availability: 'Weekly batches start on Mondays, subject to availability',
  terms: 'Price covers one batch. A 40% deposit reserves the slot. The balance is due before final delivery.',
 },
 {
  name: 'Wedding Reception Highlights',
  description: 'A reception highlight edit from footage supplied by the client.',
  deliverables: ['One 2–3 minute highlight video', 'One vertical Instagram teaser up to 30 seconds'],
  questions: ['When is the reception and when do you need the edit?', 'Which moments and people should the edit highlight?'],
  includedFeatures: ['Color correction', 'Audio cleanup', 'Music from an approved library'],
  amount: 7999, depositPercent: 50, revisions: 2, billingType: 'one-time',
  timeline: '7 business days after all footage arrives',
  availability: 'Reception edits by advance booking',
  terms: 'A 50% deposit reserves the edit. Please provide footage before the agreed start date. The balance is due before final delivery.',
 },
];

export default function VideoPackageLibrary({items=[],Editor,onRefresh,loading}) {
 const [draft,setDraft]=useState(null),[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[preview,setPreview]=useState(null);
 const packages=items.filter(p=>p.profession==='video-editor');
 const state=p=>p.active===false?'archived':p.publicVisible?'published':'draft';
 async function save(value){setBusy(true);setError('');try{const {_id,createdAt,updatedAt,workspaceId,...body}=value;await api('/workflow/templates'+(_id?'/'+_id:''),{method:_id?'PATCH':'POST',body:JSON.stringify({...body,profession:'video-editor',deliverables:body.deliverables.map(v=>v.trim()).filter(Boolean),questions:(body.questions||[]).filter(Boolean)})});setDraft(null);await onRefresh();}catch(e){setError(e.message);}finally{setBusy(false);}}
 const create=(preset={})=>setDraft({name:'',profession:'video-editor',description:'',deliverables:[],questions:[],amount:1000,currency:'INR',depositPercent:30,timeline:'7 days',revisions:2,terms:'',publicVisible:false,active:true,...preset});
 return <section className="video-library"><header><div><span>YOUR EDITING BUSINESS</span><h2>{draft?'Build your package':'Services & packages'}</h2><p>Define your editing services, deliverables, price and revision limits. Publish when you are ready.</p></div><button disabled={busy} onClick={draft?()=>setDraft(null):()=>create()}>{draft?<ArrowLeft size={16}/>:<Plus size={16}/>} {draft?'Back to packages':'Create package'}</button></header>{error&&<p role="alert">{error}</p>}{draft?<div className="video-editor-card"><Editor initial={draft} onSave={save} busy={busy} leads={[]} serviceRole="video-editor"/></div>:<><div className="video-toolbar" aria-label="Start from an editable package"><strong>Start from a preset</strong>{packagePresets.map(preset=><button key={preset.name} onClick={()=>create(preset)}>{preset.name}</button>)}</div><div className="video-stats">{[['All packages',packages.length],['Published',packages.filter(p=>state(p)==='published').length],['Drafts',packages.filter(p=>state(p)==='draft').length]].map(([label,n])=><div key={label}><span>{label}</span><strong>{n}</strong></div>)}</div><div className="video-toolbar"><label><Search size={16}/><input aria-label="Search packages" placeholder="Search your packages" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Package status" value={filter} onChange={e=>setFilter(e.target.value)}>{['all','published','draft','archived'].map(v=><option key={v} value={v}>{v}</option>)}</select></div>{loading?<p role="status">Loading packages…</p>:<div className="video-package-grid">{packages.filter(p=>(filter==='all'||state(p)===filter)&&p.name.toLowerCase().includes(query.toLowerCase())).map(p=><article key={p._id}><div className="video-package-cover"><Film size={32}/><span>{state(p)}{p.featured?' · Featured':''}</span></div><h3>{p.name}</h3><p>{p.description}</p><strong>{p.currency} {p.amount}{p.billingType==='recurring'?' / '+p.billingInterval:''}</strong><small>{p.timeline} · {p.revisions} revisions · {p.depositPercent}% deposit</small><ul>{p.deliverables.slice(0,3).map((d,i)=><li key={i}>{d}</li>)}</ul><footer><button onClick={()=>setDraft(p)}>Edit</button><button aria-label={'Preview '+p.name} onClick={()=>setPreview(p)}><Eye size={16}/></button><button aria-label={'Duplicate '+p.name} onClick={()=>{const {_id,...copy}=p;setDraft({...copy,name:p.name+' copy',publicVisible:false});}}><Copy size={16}/></button><button disabled={busy} aria-label={'Archive '+p.name} onClick={()=>save({...p,active:p.active===false,publicVisible:false})}><Archive size={16}/></button></footer></article>)}</div>}{!packages.length&&!loading&&<div className="video-empty"><Film size={38}/><h3>Your first package starts here</h3><p>Choose your own service name, pricing and what the client receives.</p><button onClick={()=>create()}>Create a package</button></div>}</>}{preview&&<div className="video-preview" role="dialog" aria-modal="true" aria-label="Package preview"><article><button autoFocus onClick={()=>setPreview(null)}>Close preview</button><h2>{preview.name}</h2><p>{preview.description}</p><strong>{preview.currency} {preview.amount}</strong><p>{preview.timeline} · {preview.revisions} revisions</p><ul>{[...preview.deliverables,...(preview.includedFeatures||[])].map((v,i)=><li key={i}>{v}</li>)}</ul>{preview.availability&&<p>Booking availability · {preview.availability}</p>}<p>{preview.terms}</p></article></div>}</section>;
}
