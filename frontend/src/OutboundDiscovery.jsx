import { useEffect, useState } from 'react';
import { ArrowRight, Download, Globe2, LoaderCircle, MapPinned, Save, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { api, clientFlowApi } from './api';

function downloadCsv(items) {
  const header = ['Name', 'Category', 'Location', 'Website', 'Email', 'Phone'];
  const rows = items.map(item => [item.name, item.category, item.location, item.websiteUrl, item.publicContact?.email, item.publicContact?.phone]);
  const csv = [header, ...rows].map(row => row.map(value => `"${String(value || '').replaceAll('"', '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = 'nexbrief-discovered-businesses.csv'; link.click(); URL.revokeObjectURL(url);
}

export default function OutboundDiscovery({ onToast, onError }) {
  const [form, setForm] = useState({ country: 'India', state: '', city: '', category: '', keywords: '', limit: 20 });
  const [items, setItems] = useState([]); const [busy, setBusy] = useState(false); const [job, setJob] = useState(null); const [saved, setSaved] = useState({}); const [checking, setChecking] = useState({});
  const [activeJobId, setActiveJobId] = useState(() => sessionStorage.getItem('nexbrief_discovery_job_id') || '');
  const update = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));
  const refresh = async jobId => { if (!jobId) { setItems([]); return; } const result = await clientFlowApi.discoveredBusinesses(jobId); setItems(result?.data || []); };
  useEffect(() => { if (activeJobId) refresh(activeJobId).catch(() => { sessionStorage.removeItem('nexbrief_discovery_job_id'); setActiveJobId(''); setItems([]); }); }, []);
  const run = async event => {
    event.preventDefault(); setBusy(true); setJob(null); setItems([]); setActiveJobId(''); sessionStorage.removeItem('nexbrief_discovery_job_id'); onError('');
    try {
      const result = await clientFlowApi.discover({ ...form, limit: Number(form.limit) }); const id = result.data.jobId;
      setActiveJobId(id); sessionStorage.setItem('nexbrief_discovery_job_id', id);
      let current; for (let attempt = 0; attempt < 90; attempt += 1) { await new Promise(resolve => setTimeout(resolve, 1000)); current = await clientFlowApi.discoveryJob(id); if (['completed', 'failed'].includes(current.data.status)) break; }
      setJob(current.data); if (current.data.status === 'completed') { await refresh(id); onToast(`${current.data.resultCount || 0} matching businesses found.`); } else if (current.data.status === 'failed') onError(current.data.errorMessage || 'Discovery could not complete.'); else onError('Search is still running. Check this page again shortly.');
    } catch (error) { onError(error.message); } finally { setBusy(false); }
  };
  const visible = items;
  const save = async item => { try { const result = await clientFlowApi.saveDiscovered(item._id); setSaved(current => ({ ...current, [item._id]: true })); onToast(result.data.alreadySaved ? 'Already in your leads.' : 'Saved to your leads.'); } catch (error) { onError(error.message); } };
  const checkContacts = async item => { setChecking(current => ({ ...current, [item._id]: true })); try { const result = await api(`/growth/businesses/${item._id}/contacts`, { method: 'POST' }); setItems(current => current.map(row => row._id === item._id ? { ...row, publicContact: result.data.publicContact } : row)); onToast(result.data.publicContact?.email || result.data.publicContact?.phone ? 'Public contact details updated.' : 'No public email or phone found on this website.'); } catch (error) { onError(error.message); } finally { setChecking(current => ({ ...current, [item._id]: false })); } };
  return <section className="ws-discovery ws-discovery-live">
    <div className="ws-discovery-live-head"><div><span className="ws-discovery-icon"><MapPinned size={23} /></span><span className="ws-eyebrow">OUTBOUND DISCOVERY · PUBLIC BUSINESS RESEARCH</span><h2>Find businesses worth your first message.</h2><p>Search a location and service, review public business details, then choose which opportunities belong in your CRM.</p></div><span className="ws-discovery-provider"><ShieldCheck size={15} />Server-side provider</span></div>
    <form className="ws-discovery-form" onSubmit={run}><label>Country<input name="country" value={form.country} onChange={update} required /></label><label>State <span>optional</span><input name="state" value={form.state} onChange={update} /></label><label>City or area<input name="city" value={form.city} onChange={update} placeholder="e.g. Hyderabad" required minLength={2} /></label><label>Service or category<input name="category" value={form.category} onChange={update} placeholder="e.g. dental clinic" required /></label><label>Keywords <span>optional</span><input name="keywords" value={form.keywords} onChange={update} placeholder="website redesign" /></label><label>Results<select name="limit" value={form.limit} onChange={update}><option value="10">10</option><option value="20">20</option><option value="50">50</option></select></label><button className="ws-button ws-primary" disabled={busy}>{busy ? <LoaderCircle className="ws-spin" size={16} /> : <Search size={16} />} {busy ? 'Finding businesses…' : 'Find prospects'}<ArrowRight size={15} /></button></form>
    {job && <div className={`ws-discovery-job ${job.status}`}><Sparkles size={16} />{job.status === 'completed' ? `${job.resultCount || 0} prospects are ready for review.` : `Discovery ${job.status}.`}</div>}
    <div className="ws-discovery-results-head"><div><span className="ws-eyebrow">RESULTS</span><h3>Review before you save</h3></div><button className="ws-button ws-secondary" disabled={!visible.length} onClick={() => downloadCsv(visible)}><Download size={15} />Download CSV</button></div>
    <div className="ws-discovery-results">{visible.map(item => <article className="ws-discovery-result" key={item._id}><div className="ws-discovery-result-icon"><Globe2 size={18} /></div><div className="ws-discovery-result-main"><strong>{item.name}</strong><small>{[item.category, item.location].filter(Boolean).join(' · ') || 'Public business record'}</small>{item.websiteUrl && <a href={item.websiteUrl} target="_blank" rel="noreferrer">{item.websiteUrl}</a>}<div className="ws-discovery-contacts"><span>Email: {item.publicContact?.email ? <a href={`mailto:${item.publicContact.email}`}>{item.publicContact.email}</a> : 'Not listed'}</span><span>Phone: {item.publicContact?.phone ? <a href={`tel:${item.publicContact.phone}`}>{item.publicContact.phone}</a> : 'Not listed'}</span></div></div><div className="ws-discovery-result-actions"><span>{item.opportunityScore ? `${item.opportunityScore}/100 fit` : 'Review'}</span>{(!item.publicContact?.email || !item.publicContact?.phone) && <button className="ws-button ws-secondary" onClick={() => checkContacts(item)} disabled={checking[item._id] || !item.websiteUrl}>{checking[item._id] ? 'Checking…' : 'Check contacts'}</button>}<button className="ws-button ws-secondary" onClick={() => save(item)} disabled={saved[item._id] || Boolean(item.crmLeadId)}><Save size={14} />{saved[item._id] || item.crmLeadId ? 'Saved' : 'Save lead'}</button></div></article>)}{!visible.length && <div className="ws-discovery-empty"><MapPinned size={22} /><strong>{job?.status === 'completed' ? 'No matching businesses found' : 'Your prospects will appear here'}</strong><p>{job?.status === 'completed' ? 'Try another service or nearby city. Unrelated directory results are hidden.' : 'Search by service and location to build a focused outbound list.'}</p></div>}</div>
    <small className="ws-discovery-note"><ShieldCheck size={14} />Email and phone are shown only when publicly listed on a business website. Review each result before contacting anyone.</small>
  </section>;
}
