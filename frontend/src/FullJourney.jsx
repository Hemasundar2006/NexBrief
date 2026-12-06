import {useState} from 'react';
import {ArrowLeft,ArrowRight,Check} from 'lucide-react';

const stages=[
 {label:'Find a lead',title:'Find someone who needs your work.',web:'Search businesses by service and location, or receive an inquiry through your form.',video:'Find creators and businesses that need editing, or receive an inquiry through your form.',record:'A prospect with contact details and a source',status:'New lead'},
 {label:'Qualify',title:'Check if the project fits.',web:'Review their website needs, budget, and timing before you reach out.',video:'Review their content needs, footage, budget, and deadline before you reach out.',record:'Fit, budget, and next action',status:'Qualified'},
 {label:'Follow up',title:'Start a useful conversation.',web:'Write a personal reply and follow up when the time is right.',video:'Write a personal reply about their video goals and follow up when it matters.',record:'Conversation and follow-up history',status:'In conversation'},
 {label:'Proposal',title:'Make the offer clear.',web:'Share the pages, scope, timeline, price, and deposit terms.',video:'Share the deliverables, edit rounds, timeline, price, and deposit terms.',record:'Proposal and client response',status:'Proposal sent'},
 {label:'Approval & deposit',title:'Get approval and the deposit.',web:'Let the client review the offer, then record the approved scope and deposit.',video:'Let the client review the offer, then record the approved edit scope and deposit.',record:'Approval and deposit status',status:'Approved'},
 {label:'Client',title:'Turn the lead into a client.',web:'Keep their contact, proposal, files, and payment details in one profile.',video:'Keep their brief, proposal, files, and payment details in one profile.',record:'Client profile',status:'Client'},
 {label:'Project',title:'Start the project.',web:'Set up the website project with stages, a start date, and a deadline.',video:'Set up the edit project with deliverables, a start date, and a deadline.',record:'Project plan and dates',status:'Project active'},
 {label:'Tasks & revisions',title:'Keep the work moving.',web:'Track design, development, reviews, tasks, and requested changes.',video:'Track the first cut, client review, tasks, and revision rounds.',record:'Tasks and revision requests',status:'In progress'},
 {label:'Delivery',title:'Deliver the finished work.',web:'Share final files and mark the website ready for handoff.',video:'Share the final cut and approved files with the client.',record:'Files and delivery status',status:'Delivered'},
 {label:'Final payment',title:'Close out the balance.',web:'Record the final payment against the project so the balance is clear.',video:'Record the final payment against the edit so the balance is clear.',record:'Final payment status',status:'Paid'},
 {label:'Review',title:'Ask for a review.',web:'Send a review request after delivery and keep the response with the client.',video:'Send a review request after delivery and keep the response with the client.',record:'Review request and response',status:'Completed'}
];

export default function FullJourney({video}){
 const [active,setActive]=useState(0);
 const stage=stages[active];
 return <section className="rd-full-journey" id="how" aria-labelledby="rd-full-journey-title">
  <div className="rd-full-journey-heading"><small>HOW NEXBRIEF WORKS</small><h2>From first lead <span>to paid project.</span></h2><p>Follow one client through the whole process. Move one step at a time.</p></div>
  <div className="rd-full-journey-shell">
   <div className="rd-full-journey-top"><span>THE CLIENT JOURNEY</span><strong>{String(active+1).padStart(2,'0')} <i>/ {String(stages.length).padStart(2,'0')}</i></strong></div>
   <div className="rd-full-journey-track" aria-label="Journey progress">{stages.map((item,index)=><button key={item.label} type="button" aria-label={`Step ${index+1}: ${item.label}`} aria-current={index===active?'step':undefined} className={index===active?'active':index<active?'complete':''} onClick={()=>setActive(index)}><span/></button>)}</div>
   <div className="rd-full-journey-body" key={`${video}-${active}`}>
    <div className="rd-full-journey-story"><small>STEP {String(active+1).padStart(2,'0')} · {stage.label.toUpperCase()}</small><h3>{stage.title}</h3><p>{video?stage.video:stage.web}</p><div className="rd-full-journey-keeps"><Check size={16}/><span><small>KEPT IN NEXBRIEF</small><b>{stage.record}</b></span></div></div>
    <div className="rd-full-journey-preview"><div className="rd-full-journey-preview-head"><span>CLIENT RECORD</span><span className="rd-full-journey-pill">{stage.status}</span></div><div className="rd-full-journey-client"><i>{video?'SN':'BD'}</i><span><b>{video?'Studio North':'Bright Dental'}</b><small>{video?'Video editing':'Website redesign'}</small></span></div><div className="rd-full-journey-preview-line"><span>NOW</span><b>{stage.label}</b></div><div className="rd-full-journey-preview-line"><span>KEPT TOGETHER</span><b>{stage.record}</b></div><div className="rd-full-journey-preview-next"><span>{active===stages.length-1?'JOURNEY COMPLETE':'UP NEXT'}</span><b>{active===stages.length-1?'Ready for the next client':stages[active+1].label}</b></div></div>
   </div>
   <div className="rd-full-journey-actions"><button type="button" disabled={active===0} onClick={()=>setActive(active-1)}><ArrowLeft size={15}/> Back</button><span aria-live="polite">{stage.label} · {active+1} of {stages.length}</span><button type="button" onClick={()=>setActive(active===stages.length-1?0:active+1)}>{active===stages.length-1?'Start again':'Next step'} <ArrowRight size={15}/></button></div>
  </div>
  <p className="rd-full-journey-note">Illustrative walkthrough. No messages or payments are sent here.</p>
 </section>;
}
