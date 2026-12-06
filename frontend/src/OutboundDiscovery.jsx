import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Globe2,
  LoaderCircle,
  MapPinned,
  MessageSquare,
  Save,
  ScanSearch,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { api, clientFlowApi } from './api';
import './outbound.css';

const initialSearch = {
  country: 'India',
  state: '',
  city: '',
  category: '',
  keywords: '',
  serviceNeed: '',
  limit: 20,
};

const prospectStatuses = [
  ['new', 'New'],
  ['reviewed', 'Reviewed'],
  ['contacted', 'Contacted'],
  ['replied', 'Replied'],
  ['qualified', 'Qualified'],
  ['not-fit', 'Not a fit'],
  ['saved', 'Saved to leads'],
];

function downloadCsv(items) {
  const columns = ['Business name', 'Maps link', 'Rating', 'Reviews', 'Category', 'Address', 'Phone', 'Website', 'Email', 'Suggested service', 'Match score'];
  const rows = items.map(item => [item.name, item.googleMapsUrl, item.rating, item.reviewCount, item.category, item.address || item.location, item.publicContact?.phone, item.websiteUrl, item.publicContact?.email, item.suggestedService, item.opportunityScore]);
  const cell = value => {
    const text = String(value ?? '');
    const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const csv = '\uFEFF' + [columns, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nexbrief-web-prospects.csv';
  link.click();
  URL.revokeObjectURL(url);
}

function toLocalDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export default function OutboundDiscovery({ onToast, onError, serviceRole = 'web-developer' }) {
  const isWebDeveloper = serviceRole === 'web-developer';
  const [form, setForm] = useState({ ...initialSearch, role: serviceRole });
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState(null);
  const [saved, setSaved] = useState({});
  const [checking, setChecking] = useState({});
  const [auditing, setAuditing] = useState({});
  const [activeJobId, setActiveJobId] = useState(() => sessionStorage.getItem('nexbrief_discovery_job_id') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [filterSearch, setFilterSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [statusCounts, setStatusCounts] = useState({});
  const [followupAt, setFollowupAt] = useState({});
  const [composer, setComposer] = useState(null);
  const [draft, setDraft] = useState('');
  const [draftBusy, setDraftBusy] = useState(false);
  const [language, setLanguage] = useState('english');
  const [tone, setTone] = useState('friendly');
  const [instruction, setInstruction] = useState('');
  const [phone, setPhone] = useState('');

  const refresh = async (jobId = activeJobId, nextPage = page, nextStatus = statusFilter, nextSearch = activeSearch) => {
    const response = await clientFlowApi.discoveredBusinesses(jobId, nextPage, 50, nextStatus, nextSearch);
    const rows = response?.data || [];
    const hydrated = await Promise.all(rows.map(async item => {
      if (item.auditStatus !== 'completed') return item;
      try {
        const auditResponse = await api(`/growth/businesses/${item._id}/audit/latest`);
        return { ...item, auditFindings: auditResponse.data.findings || [] };
      } catch {
        return item;
      }
    }));
    setItems(hydrated);
    setPagination(response?.pagination || { page: nextPage, pages: 1, total: hydrated.length });
    setStatusCounts(response?.statusCounts || {});
  };

  useEffect(() => {
    refresh(activeJobId, 1, '', '').catch(() => setItems([]));
  }, []);

  const updateSearch = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));

  const runSearch = async event => {
    event.preventDefault();
    setBusy(true);
    setJob(null);
    setItems([]);
    onError('');
    sessionStorage.removeItem('nexbrief_discovery_job_id');
    try {
      const response = await clientFlowApi.discover({ ...form, role: serviceRole, limit: Number(form.limit) });
      const jobId = response.data.jobId;
      setActiveJobId(jobId);
      setPage(1);
      setStatusFilter('');
      setFilterSearch('');
      setActiveSearch('');
      sessionStorage.setItem('nexbrief_discovery_job_id', jobId);

      let current;
      for (let attempt = 0; attempt < 90; attempt += 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        current = await clientFlowApi.discoveryJob(jobId);
        if (['completed', 'failed'].includes(current.data.status)) break;
      }
      setJob(current.data);
      if (current.data.status === 'completed') {
        await refresh(jobId, 1, '', '');
        onToast(`${current.data.resultCount || 0} prospects found.`);
      } else {
        onError(current.data.errorMessage || 'The search is taking longer than expected. Try again shortly.');
      }
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const applyFilters = async event => {
    event.preventDefault();
    setPage(1);
    setActiveSearch(filterSearch);
    try {
      await refresh(activeJobId, 1, statusFilter, filterSearch);
    } catch (error) {
      onError(error.message);
    }
  };

  const changeStatusFilter = async event => {
    const nextStatus = event.target.value;
    setStatusFilter(nextStatus);
    setPage(1);
    try {
      await refresh(activeJobId, 1, nextStatus, activeSearch);
    } catch (error) {
      onError(error.message);
    }
  };

  const setProspectStatus = async (item, status) => {
    try {
      await clientFlowApi.updateProspecting(item._id, { status });
      await refresh();
      onToast(status === 'contacted' ? 'Marked as contacted. Add a follow-up date if needed.' : 'Prospect status updated.');
    } catch (error) {
      onError(error.message);
    }
  };

  const saveProspect = async item => {
    try {
      const response = await clientFlowApi.saveDiscovered(item._id);
      setSaved(current => ({ ...current, [item._id]: true }));
      await refresh();
      onToast(response.data.alreadySaved ? 'Already saved as a lead.' : 'Saved to your leads.');
    } catch (error) {
      onError(error.message);
    }
  };

  const auditWebsite = async item => {
    setAuditing(current => ({ ...current, [item._id]: true }));
    try {
      const response = await clientFlowApi.auditDiscovered(item._id);
      let result;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        try {
          result = (await api(`/growth/audits/${response.data.auditId}`)).data;
        } catch {
          // Keep polling while the audit is still being created.
        }
        if (result && ['completed', 'failed'].includes(result.status)) break;
      }

      if (result?.status === 'completed') {
        setItems(current => current.map(row => row._id === item._id
          ? { ...row, auditStatus: 'completed', auditFindings: result.findings, auditId: response.data.auditId }
          : row));
        onToast('Website check complete. Review the findings before drafting.');
      } else if (result?.status === 'failed') {
        setItems(current => current.map(row => row._id === item._id
          ? { ...row, auditStatus: 'failed', auditError: result.errorMessage }
          : row));
        onError(result.errorMessage || 'Website check failed.');
      } else {
        setItems(current => current.map(row => row._id === item._id ? { ...row, auditStatus: 'running' } : row));
        onToast('Website check is still running. You can continue reviewing other prospects.');
      }
    } catch (error) {
      onError(error.message);
    } finally {
      setAuditing(current => ({ ...current, [item._id]: false }));
    }
  };

  const findContacts = async item => {
    setChecking(current => ({ ...current, [item._id]: true }));
    try {
      const response = await api(`/growth/businesses/${item._id}/contacts`, { method: 'POST' });
      setItems(current => current.map(row => row._id === item._id ? { ...row, publicContact: response.data.publicContact } : row));
      onToast(response.data.publicContact?.email || response.data.publicContact?.phone
        ? 'Public contact details updated.'
        : 'No public email or phone found.');
    } catch (error) {
      onError(error.message);
    } finally {
      setChecking(current => ({ ...current, [item._id]: false }));
    }
  };

  const generateDraft = async item => {
    setComposer(item);
    setDraft('');
    setInstruction('');
    setPhone(item.publicContact?.phone || '');
    setDraftBusy(true);
    try {
      const response = await api(`/growth/businesses/${item._id}/outreach`, {
        method: 'POST',
        body: JSON.stringify({ kind: 'whatsapp', language, tone, instruction }),
      });
      setDraft(response.data.content);
    } catch (error) {
      onError(error.message);
    } finally {
      setDraftBusy(false);
    }
  };

  const regenerateDraft = async () => {
    if (!composer) return;
    setDraftBusy(true);
    try {
      const response = await api(`/growth/businesses/${composer._id}/outreach`, {
        method: 'POST',
        body: JSON.stringify({ kind: 'whatsapp', language, tone, instruction }),
      });
      setDraft(response.data.content);
    } catch (error) {
      onError(error.message);
    } finally {
      setDraftBusy(false);
    }
  };

  const scheduleFollowup = async item => {
    const value = followupAt[item._id] || toLocalDateTime(item.nextFollowUpAt);
    if (!value || new Date(value) <= new Date()) {
      onError('Choose a future follow-up date and time.');
      return;
    }
    try {
      const response = await clientFlowApi.updateProspecting(item._id, { nextFollowUpAt: new Date(value).toISOString() });
      setItems(current => current.map(row => row._id === item._id ? { ...row, ...response.data } : row));
      onToast('Prospecting follow-up scheduled. Save this prospect to add it to your CRM follow-up queue.');
    } catch (error) {
      onError(error.message);
    }
  };

  const openAllProspects = () => {
    setActiveJobId('');
    setPage(1);
    sessionStorage.removeItem('nexbrief_discovery_job_id');
    refresh('', 1, statusFilter, activeSearch).catch(error => onError(error.message));
  };

  const changePage = nextPage => {
    setPage(nextPage);
    refresh(activeJobId, nextPage).catch(error => onError(error.message));
  };

  const whatsappNumber = phone.replace(/\D/g, '');
  const whatsappUrl = whatsappNumber && draft
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(draft)}`
    : '';

  if (!isWebDeveloper) {
    return (
      <section className="nb-outbound-coming">
        <span className="ws-eyebrow">VIDEO EDITOR OUTBOUND</span>
        <h2>Video-specific prospecting is the next workflow.</h2>
        <p>This workspace keeps web-development discovery separate. Video editor prospecting will have its own sources, qualification details, and outreach templates.</p>
      </section>
    );
  }

  return (
    <section className="nb-outbound">
      {busy && (
        <div className="ws-discovery-search-glow" aria-live="polite">
          <div className="ws-discovery-dot-field" aria-hidden="true">{Array.from({ length: 28 }, (_, index) => <i key={index} />)}</div>
          <div className="ws-discovery-search-orb"><LoaderCircle size={22} className="ws-spin" /></div>
          <strong>Finding web prospects</strong>
          <span>Searching public business information near your chosen location…</span>
        </div>
      )}

      <header className="nb-outbound-hero">
        <div>
          <span className="nb-outbound-kicker"><MapPinned size={15} /> OUTBOUND · WEB DEVELOPMENT</span>
          <h2>Find your next web project.</h2>
          <p>Choose a business type and location. Review real website evidence, then decide who to contact.</p>
        </div>
        <span className="nb-outbound-trust"><ShieldCheck size={15} /> Public business information</span>
      </header>

      <form className="nb-search-panel" onSubmit={runSearch}>
        <div className="nb-search-panel-heading">
          <span className="nb-search-step">01</span>
          <div><strong>Set your target</strong><small>Start with where you want to find clients.</small></div>
        </div>
        <div className="nb-search-grid">
          <label>Country<input name="country" value={form.country} onChange={updateSearch} required /></label>
          <label>State <span>Optional</span><input name="state" value={form.state} onChange={updateSearch} placeholder="Andhra Pradesh" /></label>
          <label>City or area<input name="city" value={form.city} onChange={updateSearch} placeholder="e.g. Ongole" minLength={2} required /></label>
          <label>Business type<input name="category" value={form.category} onChange={updateSearch} placeholder="e.g. dental clinics" required /></label>
          <label>Website service<input name="serviceNeed" value={form.serviceNeed} onChange={updateSearch} placeholder="e.g. mobile-friendly redesign" /></label>
          <label>Keywords <span>Optional</span><input name="keywords" value={form.keywords} onChange={updateSearch} placeholder="e.g. appointments, online booking" /></label>
          <label>Results<select name="limit" value={form.limit} onChange={updateSearch}><option value="10">10 prospects</option><option value="20">20 prospects</option><option value="50">50 prospects</option></select></label>
          <button className="ws-button ws-primary nb-search-submit" disabled={busy}>
            {busy ? <LoaderCircle size={16} className="ws-spin" /> : <Search size={16} />}
            {busy ? 'Finding prospects…' : 'Find prospects'}
            {!busy && <ArrowRight size={15} />}
          </button>
        </div>
      </form>

      {job && (
        <div className={`ws-discovery-job ${job.status}`} role="status">
          <Sparkles size={16} />
          {job.status === 'completed' ? `${job.resultCount || 0} prospects are ready to review.` : `Search ${job.status}.`}
        </div>
      )}

      <div className="nb-outbound-stats" aria-label="Prospecting progress">
        <article><span>New prospects</span><strong>{statusCounts.new || 0}</strong></article>
        <article><span>Contacted</span><strong>{statusCounts.contacted || 0}</strong></article>
        <article><span>Replies</span><strong>{statusCounts.replied || 0}</strong></article>
        <article className={statusCounts.followUpsDue ? 'is-due' : ''}><span>Follow-ups due</span><strong>{statusCounts.followUpsDue || 0}</strong></article>
      </div>

      <section className="nb-prospect-section" aria-labelledby="nb-prospect-heading">
        <div className="nb-prospect-toolbar">
          <div className="nb-prospect-title">
            <span className="ws-eyebrow">YOUR PROSPECT LIST · {pagination.total || items.length}</span>
            <h3 id="nb-prospect-heading">Review before you reach out</h3>
            <p>Check the business, mark its progress, and save promising prospects as leads.</p>
          </div>
          <div className="nb-prospect-actions">
            {activeJobId && <button type="button" className="ws-button ws-secondary" onClick={openAllProspects}>All prospects</button>}
            <button type="button" className="ws-button ws-secondary" disabled={!items.length} onClick={() => downloadCsv(items)}><Download size={15} />Export page</button>
          </div>
        </div>

        <form className="nb-prospect-filters" onSubmit={applyFilters}>
          <label className="nb-prospect-search"><Search size={16} /><input value={filterSearch} onChange={event => setFilterSearch(event.target.value)} placeholder="Search name, category, or location" /><button type="submit">Search</button></label>
          <label className="nb-prospect-status-filter">Progress<select value={statusFilter} onChange={changeStatusFilter}><option value="">All statuses</option>{prospectStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        </form>

        <div className="nb-prospect-list">
          {items.map(item => (
            <article className="nb-prospect-card" key={item._id}>
              <div className="nb-prospect-card-top">
                <span className="nb-prospect-icon"><Globe2 size={18} /></span>
                <div className="nb-prospect-identity">
                  <h4>{item.name}</h4>
                  <p>{[item.category, item.location || item.address].filter(Boolean).join(' · ') || 'Public business listing'}</p>
                </div>
                <span className="nb-prospect-score">{item.opportunityScore ? `${item.opportunityScore} match` : 'Review fit'}</span>
              </div>

              <div className="nb-prospect-details">
                {item.websiteUrl && <a className="nb-prospect-website" href={item.websiteUrl} target="_blank" rel="noreferrer"><Globe2 size={14} />{item.websiteUrl}</a>}
                <div className="nb-prospect-contacts">
                  <span>Email</span>{item.publicContact?.email ? <a href={`mailto:${item.publicContact.email}`}>{item.publicContact.email}</a> : <small>Not listed</small>}
                  <span>Phone</span>{item.publicContact?.phone ? <a href={`tel:${item.publicContact.phone}`}>{item.publicContact.phone}</a> : <small>Not listed</small>}
                </div>
                {item.opportunitySignals?.length > 0 && <div className="nb-prospect-signals">{item.opportunitySignals.map(signal => <span key={signal}>{signal}</span>)}</div>}
              </div>

              {(item.auditStatus || item.auditFindings?.length > 0 || item.auditError) && (
                <div className={`nb-audit-summary ${item.auditStatus === 'failed' ? 'is-error' : ''}`}>
                  <div className="nb-audit-summary-title"><ScanSearch size={15} /><strong>Website check</strong><span>{item.auditStatus === 'completed' ? 'Complete' : item.auditStatus === 'failed' ? 'Could not finish' : item.auditStatus}</span></div>
                  {item.auditError && <p>{item.auditError}</p>}
                  {item.auditFindings?.length > 0 && <ul>{item.auditFindings.slice(0, 3).map((finding, index) => <li key={`${finding.title}-${index}`}><strong>{finding.title}</strong><span>{finding.evidence}</span></li>)}</ul>}
                </div>
              )}

              <div className="nb-prospect-controls">
                <label className="nb-prospect-progress">Progress<select value={item.prospectingStatus || 'new'} onChange={event => setProspectStatus(item, event.target.value)}>{prospectStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <div className="nb-prospect-buttons">
                  <button type="button" className="ws-button ws-secondary" disabled={!item.websiteUrl || auditing[item._id]} onClick={() => auditWebsite(item)}><ScanSearch size={14} />{auditing[item._id] ? 'Checking…' : item.auditStatus === 'completed' ? 'Recheck site' : 'Check website'}</button>
                  {(!item.publicContact?.email || !item.publicContact?.phone) && <button type="button" className="ws-button ws-secondary" disabled={!item.websiteUrl || checking[item._id]} onClick={() => findContacts(item)}>{checking[item._id] ? <LoaderCircle size={14} className="ws-spin" /> : <Search size={14} />}{checking[item._id] ? 'Finding contacts…' : 'Find contacts'}</button>}
                  <button type="button" className="ws-button ws-secondary" disabled={item.auditStatus !== 'completed'} onClick={() => generateDraft(item)}><Sparkles size={14} />Draft message</button>
                  <button type="button" className="ws-button ws-secondary" disabled={saved[item._id] || Boolean(item.crmLeadId)} onClick={() => saveProspect(item)}>{saved[item._id] || item.crmLeadId ? <Check size={14} /> : <Save size={14} />}{saved[item._id] || item.crmLeadId ? 'Saved to leads' : 'Save as lead'}</button>
                </div>
              </div>

              <div className="nb-prospect-followup">
                <div><strong>{item.nextFollowUpAt ? `Follow-up · ${new Date(item.nextFollowUpAt).toLocaleString()}` : 'No follow-up scheduled'}</strong><small>{item.lastOutreachAt ? `Last marked contacted ${new Date(item.lastOutreachAt).toLocaleDateString()}` : 'Set a reminder to keep this prospect moving.'}</small></div>
                <label>Reminder date<input type="datetime-local" value={followupAt[item._id] ?? toLocalDateTime(item.nextFollowUpAt)} onChange={event => setFollowupAt(current => ({ ...current, [item._id]: event.target.value }))} /></label>
                <button type="button" className="ws-button ws-secondary" disabled={!followupAt[item._id] && !item.nextFollowUpAt} onClick={() => scheduleFollowup(item)}>Set reminder</button>
              </div>
            </article>
          ))}

          {!items.length && (
            <div className="nb-prospect-empty">
              <span><MapPinned size={22} /></span>
              <strong>{job?.status === 'completed' ? 'No matching prospects found' : 'Your prospect list is ready'}</strong>
              <p>{job?.status === 'completed' ? 'Try a nearby location or a different business type.' : 'Search by business type and location to start building your list.'}</p>
            </div>
          )}
        </div>

        {pagination.pages > 1 && (
          <nav className="nb-prospect-pagination" aria-label="Prospect pages">
            <span>Page {pagination.page} of {pagination.pages}</span>
            <button type="button" className="ws-button ws-secondary" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous</button>
            <button type="button" className="ws-button ws-secondary" disabled={page >= pagination.pages} onClick={() => changePage(page + 1)}>Next</button>
          </nav>
        )}
      </section>

      <p className="nb-outbound-footnote"><ShieldCheck size={14} />Review public details before contacting anyone. Match scores are only a sorting aid and do not predict buying intent. WhatsApp drafts are opened for you to review and send.</p>

      {composer && (
        <div className="ws-outreach-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setComposer(null); }}>
          <section className="ws-outreach-modal" role="dialog" aria-modal="true" aria-labelledby="outreach-title">
            <header><div><span className="ws-eyebrow">PERSONALIZED WEB OUTREACH</span><h2 id="outreach-title">{composer.name}</h2></div><button type="button" className="ws-icon" aria-label="Close" onClick={() => setComposer(null)}><X size={18} /></button></header>
            <div className="ws-outreach-options">
              <label>Language<select value={language} onChange={event => setLanguage(event.target.value)}><option value="english">English</option><option value="telugu">Telugu</option><option value="tenglish">Tenglish</option></select></label>
              <label>Tone<select value={tone} onChange={event => setTone(event.target.value)}><option value="friendly">Friendly</option><option value="professional">Professional</option><option value="short">Short</option></select></label>
            </div>
            <label className="ws-outreach-instruction">Extra direction<input value={instruction} onChange={event => setInstruction(event.target.value)} placeholder="Keep it short and mention a specific finding…" /></label>
            {draftBusy ? <div className="ws-outreach-loading"><LoaderCircle className="ws-spin" />Preparing a draft from verified website findings…</div> : <textarea className="ws-outreach-draft" value={draft} onChange={event => setDraft(event.target.value)} rows={8} aria-label="Review and edit outreach message" />}
            <label className="nb-outreach-phone">WhatsApp number<input value={phone} onChange={event => setPhone(event.target.value)} placeholder="Country code + number" /></label>
            <footer>
              <button type="button" className="ws-button ws-secondary" disabled={draftBusy} onClick={regenerateDraft}><Sparkles size={14} />Regenerate</button>
              <button type="button" className="ws-button ws-secondary" disabled={!draft} onClick={() => navigator.clipboard?.writeText(draft).then(() => onToast('Message copied.')).catch(() => onError('Clipboard access failed.'))}><Copy size={14} />Copy</button>
              <a className={`ws-button ws-primary ${!whatsappUrl ? 'is-disabled' : ''}`} href={whatsappUrl || undefined} target="_blank" rel="noreferrer" onClick={event => { if (!whatsappUrl) { event.preventDefault(); onError('Add a WhatsApp number first.'); } }}><MessageSquare size={14} />Open WhatsApp</a>
            </footer>
            <small>WhatsApp opens with your reviewed message. You press Send in WhatsApp.</small>
          </section>
        </div>
      )}
    </section>
  );
}
