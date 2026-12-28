import {useEffect,useState} from 'react';
import {Activity,Bell,Check,ClipboardList,Construction,CreditCard,ImagePlus,LogOut,Mail,MessageSquare,RefreshCw,ShieldCheck,TrendingUp,UserPlus,Users} from 'lucide-react';
import MainAdminPanel from './MainAdminPanel';
import AdminInternships from './AdminInternships';
import { AdminBilling, AdminTransactionLedger } from './AdminBillingPages';
import AccountSecurityForm from './AccountSecurityForm';
import WaitlistAdmin from './WaitlistAdmin';
import RegisteredProAccess from './RegisteredProAccess';
import AccessCodeAdmin from './AccessCodeAdmin';
import AdminAnnouncements from './AdminAnnouncements';
import {api,authToken} from './api';
import './mainAdminShell.css';
import './admin-polish.css';
import './admin-ledger.css';
import './adminResponsive.css';
import './accessCodeAdmin.css';
import AdminCertificateGenerator from './AdminCertificateGenerator';

function Maintenance({preview}){
  const [settings,setSettings]=useState({
    maintenanceMode:false,
    pauseRegistrations:false,
    maintenanceNotice:'NexBrief is currently undergoing scheduled maintenance. Please check back shortly.'
  });
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [toast,setToast]=useState('');

  useEffect(()=>{
    if(preview)return;
    api('/platform/settings')
      .then(res=>{
        if(res.data){
          setSettings(res.data);
          setNotice(res.data.maintenanceNotice||'');
        }
      })
      .catch(()=>{});
  },[preview]);

  const toggle = async (key) => {
    const nextVal = !settings[key];
    if(preview){
      setSettings(s => ({...s, [key]: nextVal}));
      return;
    }
    setBusy(true);
    try{
      const res = await api('/platform/settings',{
        method:'PATCH',
        body: JSON.stringify({[key]: nextVal})
      });
      if(res.data){
        setSettings(res.data);
      }
      setToast(key==='maintenanceMode'
        ? (nextVal ? 'Platform maintenance is now ENABLED.' : 'Platform maintenance is now DISABLED.')
        : (nextVal ? 'New member registrations are now PAUSED.' : 'New member registrations are now ACTIVE.'));
      setTimeout(()=>setToast(''), 4500);
    }catch(err){
      setToast(err.message||'Could not update setting.');
    }finally{
      setBusy(false);
    }
  };

  const saveNotice = async (e) => {
    e.preventDefault();
    if(preview) return;
    setBusy(true);
    try{
      const res = await api('/platform/settings',{
        method:'PATCH',
        body: JSON.stringify({maintenanceNotice: notice})
      });
      if(res.data) setSettings(res.data);
      setToast('Maintenance notice updated.');
      setTimeout(()=>setToast(''), 4500);
    }catch(err){
      setToast(err.message||'Could not save notice.');
    }finally{
      setBusy(false);
    }
  };

  return <section className="main-admin-page">
    <span className="platform-detail-kicker">PLATFORM SETTINGS</span>
    <h1>Temporarily limit access</h1>
    <p>Show a maintenance message or pause new sign-ups. These controls do not open any member’s private client work.</p>
    {toast && <div className="main-admin-toast" role="status"><Check size={16}/> {toast}</div>}
    
    <div className="main-admin-setting">
      <span>
        <strong>Platform maintenance</strong>
        <small>Temporarily stop members from opening their workspace while NexBrief is being updated. Main Admin stays available.</small>
      </span>
      <button
        type="button"
        className={`main-admin-toggle ${settings.maintenanceMode ? 'is-on' : ''}`}
        aria-pressed={settings.maintenanceMode}
        disabled={busy}
        onClick={()=>toggle('maintenanceMode')}
      >
        <i/>{settings.maintenanceMode ? 'Enabled' : 'Disabled'}
      </button>
    </div>

    <div className="main-admin-setting">
      <span>
        <strong>New registrations</strong>
        <small>Stop people from creating new accounts. Existing members can still sign in unless maintenance mode is also on.</small>
      </span>
      <button
        type="button"
        className={`main-admin-toggle ${settings.pauseRegistrations ? 'is-on' : ''}`}
        aria-pressed={settings.pauseRegistrations}
        disabled={busy}
        onClick={()=>toggle('pauseRegistrations')}
      >
        <i/>{settings.pauseRegistrations ? 'Paused' : 'Active'}
      </button>
    </div>

    <form className="main-admin-setting-notice" onSubmit={saveNotice}>
      <label>
        <strong>Custom maintenance notice</strong>
        <small>This message appears when maintenance mode is on.</small>
        <textarea
          rows={3}
          value={notice}
          maxLength={500}
          disabled={busy}
          onChange={e=>setNotice(e.target.value)}
          placeholder="NexBrief is currently undergoing scheduled maintenance. Please check back shortly."
        />
      </label>
      <button type="submit" className="main-admin-btn" disabled={busy || notice === settings.maintenanceNotice}>
        Save notice
      </button>
    </form>

    <div className="main-admin-note">
      <ShieldCheck size={18}/>
      <span>These controls affect platform availability only. They do not grant access to member leads, proposals, drafts, or payments.</span>
    </div>
  </section>;
}

function OwnerActivity({preview}){
  const [activities,setActivities]=useState([]);
  const [loading,setLoading]=useState(!preview);

  useEffect(()=>{
    if(preview){
      setActivities([]);
      return;
    }
    api('/platform/activity')
      .then(res=>{
        setActivities(res.data||[]);
      })
      .catch(()=>{})
      .finally(()=>setLoading(false));
  },[preview]);

  return <><AdminCertificateGenerator preview={preview}/><section className="main-admin-page">
    <span className="platform-detail-kicker">OWNER ACTIVITY</span>
    <h1>Admin changes</h1>
    <p>See changes made to member access, maintenance settings, and platform availability.</p>
    {activities.length > 0 ? (
      <div className="admin-table">
        <div className="admin-table-head">
          <span>Action</span>
          <span>Target</span>
          <span>Details</span>
          <span>Date</span>
        </div>
        {activities.map(item => (
          <div className="admin-table-row" key={item._id||item.id}>
            <strong>{item.action}</strong>
            <span>{item.entityType}: {item.entityId}</span>
            <span>{item.metadata ? Object.entries(item.metadata).map(([k,v])=>`${k}=${v}`).join(', ') : '—'}</span>
            <small>{new Date(item.createdAt).toLocaleString()}</small>
          </div>
        ))}
      </div>
    ) : (
      <div className="main-admin-empty">
        <Activity size={22}/>
        <strong>{loading ? 'Loading platform activity…' : 'No platform events recorded yet'}</strong>
        <span>Member CRM activity stays inside each member workspace. Platform maintenance toggles and member status updates appear here.</span>
      </div>
    )}
  </section></>;
}

function OutboundOnboardingCampaign({preview}){
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState(null);
  const [error,setError]=useState('');
  async function sendCampaign(){
    if(preview||busy)return;
    if(!window.confirm('Send the one-time Outbound onboarding email to active members who have not used a discovery today?'))return;
    setBusy(true);setError('');setResult(null);
    try{const response=await api('/platform/campaigns/outbound-onboarding',{method:'POST'});setResult(response.data||{});}catch(problem){setError(problem.message||'Could not send the campaign.');}finally{setBusy(false);}
  }
  return <section className="main-admin-campaign" aria-labelledby="outbound-campaign-title">
    <div><span className="platform-detail-kicker">ONE-TIME MEMBER EMAIL</span><h2 id="outbound-campaign-title">Introduce Outbound discovery</h2><p>Send one helpful email to active members who have not used an Outbound discovery today. It explains the workflow and when Pro or Plus is useful.</p></div>
    <button type="button" className="main-admin-btn" disabled={preview||busy} onClick={sendCampaign}><Mail size={15}/>{busy?'Sending…':'Send once today'}</button>
    {error&&<p className="platform-error" role="alert">{error}</p>}
    {result&&<p className="platform-notice" role="status">Sent {result.sent||0}. Skipped {result.skippedUsedOutbound||0} already-used members; {result.failed||0} failed. Eligible: {result.eligible||0}.</p>}
  </section>;
}

const limits={free:[20,6,5,10,20],pro:[100,50,100,200,1000],plus:[250,150,500,1000,5000]};
function AdminUsage({preview}){const [members,setMembers]=useState(preview?[{name:'Alex Morgan',workspace:{plan:'free'}},{name:'Casey Rivera',workspace:{plan:'pro'}},{name:'Jordan Lee',workspace:{plan:'plus'}}]:[]);useEffect(()=>{if(!preview)api('/platform/overview').then(result=>setMembers(result.data||[])).catch(()=>{})},[preview]);return <section className="main-admin-page"><span className="platform-detail-kicker">PLAN LIMITS</span><h1>Member usage</h1><p>See current monthly usage totals. Private CRM records remain hidden from the platform admin.</p><div className="admin-usage-summary"><article><TrendingUp size={18}/><span>Accounts shown</span><strong>{members.length||'—'}</strong></article><article><span>Plus plan accounts</span><strong>{members.filter(item=>(item.workspace?.plan||'free')==='plus').length||'0'}</strong></article><article><span>Limits measured</span><strong>5</strong><small>tracked limits</small></article></div><div className="admin-table admin-usage-table"><div className="admin-table-head"><span>Member</span><span>Plan</span><span>Businesses found</span><span>Website checks</span><span>AI message drafts</span><span>AI qualifications</span><span>Saved leads · includes inbound</span></div>{members.map(member=>{const plan=member.workspace?.plan||'free';const caps=limits[plan]||limits.free;const usage=member.usage||{};const used=(key,fallback=0)=>Number(usage.data?.[key]?.used??fallback);return <div className="admin-table-row" key={member.id||member.name}><strong>{member.name}</strong><span className={`ws-plan-badge ws-plan-${plan}`}>{plan}</span><span>{used('discoveries')} / {caps[0].toLocaleString()}</span><span>{used('audits')} / {caps[1].toLocaleString()}</span><span>{used('outreach')} / {caps[2].toLocaleString()}</span><span>{used('aiQualifications')} / {caps[2].toLocaleString()}</span><span>{Number(usage.storedLeads??used('leads'))} / {caps[3].toLocaleString()}</span></div>})}</div><div className="main-admin-note"><ShieldCheck size={18}/><span>Usage totals are visible; client names, messages, proposals, and payments remain private.</span></div></section>}

export default function MainAdminShell({preview=false}){
  const [view,setView]=useState('members');
  async function adminSignOut(){if(!preview){try{await api('/auth/logout',{method:'POST'});}catch{}}authToken.clear();window.location.assign('/sign-in');}
  const nav=(key,label,Icon)=><button className={view===key?'is-active':''} onClick={()=>setView(key)}><Icon size={17}/>{label}</button>;
  return <div className="main-admin-shell"><aside className="main-admin-nav"><div className="main-admin-nav-brand"><img className="nexbrief-logo-mark" src="/images/nexbrief-logo.png" alt="" aria-hidden="true"/><b>nexbrief.</b></div><span className="main-admin-nav-label">MAIN ADMIN</span>{nav('members','Member accounts',Users)}{nav('usage','Usage & limits',TrendingUp)}{nav('billing','Billing & transactions',CreditCard)}{nav('notifications','Notifications',Bell)}{nav('updates','Product updates',ImagePlus)}{nav('maintenance','Maintenance modes',Construction)}{nav('activity','Owner activity',Activity)}{nav('security','Account security',ShieldCheck)}<span className="main-admin-nav-label">INTERNSHIPS</span>{nav('applications','Applications',ClipboardList)}{nav('shortlist','Shortlisted',Users)}<span className="main-admin-nav-label main-admin-beta-label">FOUNDING BETA</span>{nav('waitlist','Waitlist applicants',UserPlus)}{nav('feedback','Feedback inbox',MessageSquare)}{nav('pro-access','Waitlist Pro access',ClipboardList)}{nav('registered-pro','Registered Pro access',UserPlus)}<div className="main-admin-nav-actions"><button type="button" className="main-admin-signout-btn" onClick={adminSignOut} title="Sign out of Main Admin"><LogOut size={16}/><span>Sign out</span></button></div><div className="main-admin-nav-footer"><ShieldCheck size={15}/>Account-level access only</div></aside><div className="main-admin-view">{['applications','shortlist'].includes(view)?<AdminInternships key={view} shortlist={view==='shortlist'} preview={preview}/>:view==='members'?<MainAdminPanel preview={preview}/>:view==='usage'?<AdminUsage preview={preview}/>:view==='billing'?<><AdminBilling preview={preview}/><AdminTransactionLedger preview={preview}/></>:view==='notifications'?<><OutboundOnboardingCampaign preview={preview}/><AdminAnnouncements preview={preview} mode="notifications"/></>:view==='updates'?<AdminAnnouncements preview={preview} mode="updates"/>:view==='maintenance'?<Maintenance preview={preview}/>:view==='security'?<section className="main-admin-page"><AccountSecurityForm preview={preview}/></section>:view==='waitlist'?<WaitlistAdmin preview={preview} mode="waitlist"/>:view==='feedback'?<WaitlistAdmin preview={preview} mode="feedback"/>:view==='pro-access'?<WaitlistAdmin preview={preview} mode="pro"/>:view==='registered-pro'?<RegisteredProAccess preview={preview}/>:<OwnerActivity preview={preview}/>}</div></div>}
