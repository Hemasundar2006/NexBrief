import { useEffect, useMemo, useState } from 'react';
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
  const [items, setItems] = useState([]); const [busy, setBusy] = useState(false); const [job, setJob] = useState(null); const [saved, setSaved] = useState({});
  const update = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));
  const refresh = async () => { const result = await clientFlowApi.discoveredBusinesses(); setItems(result?.data || []); };
  useEffect(() => { refresh().catch(() => {}); }, []);
  const run = async event => {
    event.preventDefault(); setBusy(true); setJob(null); onError('');
    try {
      const result = await clientFlowApi.discover({ ...form, limit: Number(form.limit) }); const id = result.data.jobId;
      let current; for (let attempt = 0; attempt < 20; attempt += 1) { await new Promise(resolve => setTimeout(resolve, 800)); current = await clientFlowApi.discoveryJob(id); if (['completed', 'failed'].includes(current.data.status)) break; }
      setJob(current.data); await refresh(); if (current.data.status === 'failed') onError(current.data.errorMessage || 'Discovery could not complete.'); else onToast(`${current.data.resultCount || 0} businesses found.`);
    } catch (error) { onError(error.message); } finally { setBusy(false); }
  };
  const visible = useMemo(() => items, [items]);
  const save = async item => { try { const result = await clientFlowApi.saveDiscovered(item._id); setSaved(current => ({ ...current, [item._id]: true })); onToast(result.data.alreadySaved ? 'Already in your leads.' : 'Saved to your leads.'); } catch (error) { onError(error.message); } };
  return <section className="ws-discovery ws-discovery-live">
    <div className="ws-discovery-live-head"><div><span className="ws-discovery-icon"><MapPinned size={23} /></span><span className="ws-eyebrow">OUTBOUND DISCOVERY · PUBLIC BUSINESS RESEARCH</span><h2>Find businesses worth your first message.</h2><p>Search a location and service, review public business details, then choose which opportunities belong in your CRM.</p></div><span className="ws-discovery-provider"><ShieldCheck size={15} />Server-side provider</span></div>
    <form className="ws-discovery-form" onSubmit={run}><label>Country<input name="country" value={form.country} onChange={update} required /></label><label>State <span>optional</span><input name="state" value={form.state} onChange={update} /></label><label>City or area <span>optional</span><input name="city" value={form.city} onChange={update} /></label><label>Service or category<input name="category" value={form.category} onChange={update} placeholder="e.g. dental clinic" required /></label><label>Keywords <span>optional</span><input name="keywords" value={form.keywords} onChange={update} placeholder="website redesign" /></label><label>Results<select name="limit" value={form.limit} onChange={update}><option value="10">10</option><option value="20">20</option><option value="50">50</option></select></label><button className="ws-button ws-primary" disabled={busy}>{busy ? <LoaderCircle className="ws-spin" size={16} /> : <Search size={16} />} {busy ? 'Finding businesses…' : 'Find prospects'}<ArrowRight size={15} /></button></form>
    {job && <div className={`ws-discovery-job ${job.status}`}><Sparkles size={16} />{job.status === 'completed' ? `${job.resultCount || 0} prospects are ready for review.` : `Discovery ${job.status}.`}</div>}
    <div className="ws-discovery-results-head"><div><span className="ws-eyebrow">RESULTS</span><h3>Review before you save</h3></div><button className="ws-button ws-secondary" disabled={!visible.length} onClick={() => downloadCsv(visible)}><Download size={15} />Download CSV</button></div>
    <div className="ws-discovery-results">{visible.map(item => <article className="ws-discovery-result" key={item._id}><div className="ws-discovery-result-icon"><Globe2 size={18} /></div><div className="ws-discovery-result-main"><strong>{item.name}</strong><small>{[item.category, item.location].filter(Boolean).join(' · ') || 'Public business record'}</small>{item.websiteUrl && <a href={item.websiteUrl} target="_blank" rel="noreferrer">{item.websiteUrl}</a>}</div><div className="ws-discovery-result-actions"><span>{item.opportunityScore ? `${item.opportunityScore}/100 fit` : 'Review'}</span><button className="ws-button ws-secondary" onClick={() => save(item)} disabled={saved[item._id] || Boolean(item.crmLeadId)}><Save size={14} />{saved[item._id] || item.crmLeadId ? 'Saved' : 'Save lead'}</button></div></article>)}{!visible.length && <div className="ws-discovery-empty"><MapPinned size={22} /><strong>Your prospects will appear here</strong><p>Search by service and location to build a focused outbound list.</p></div>}</div>
    <small className="ws-discovery-note"><ShieldCheck size={14} />Only public business information is used. Review results and follow applicable provider terms before contacting anyone.</small>
  </section>;
}
