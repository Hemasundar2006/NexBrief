import { useEffect, useState } from 'react';
import { ArrowRight, Check, Download, ExternalLink, Film, Flag, Globe2, LoaderCircle, MapPinned, Save, Search, ShieldCheck, X } from 'lucide-react';
import { clientFlowApi } from './api';
import './outbound.css';
import './outbound-priority0.css';

const initialSearch = { searchMode: 'standard', country: 'India', state: '', city: '', category: '', serviceNeed: '', platform: '', contentType: '', portfolioUrl: '', portfolioSummary: '', keywords: '' };

function exportText(value) {
  if (Array.isArray(value)) return value.map(item => exportText(item)).filter(Boolean).join('; ');
  if (value instanceof Date) return value.toISOString();
  return String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/[\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function safeCsvCell(value) {
  const text = exportText(value);
  // Keep spreadsheet formulas disabled without changing ordinary negative numbers.
  const safe = /^[\s]*[=+@]/.test(text) || /^[\s]*-[A-Za-z(]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function downloadCsv(items, isVideoEditor) {
  const columns = isVideoEditor
    ? ['Potential client', 'Category', 'Location', 'Platform / content fit', 'Editing service', 'Phone', 'Phone source', 'Email', 'Email source', 'Contact form', 'Checked at', 'Profile / website']
    : ['Business name', 'Category', 'City / address', 'Phone', 'Phone source', 'Email', 'Email source', 'Contact form', 'Checked at', 'Website', 'Maps link', 'Rating', 'Reviews'];
  const rows = items.map(item => isVideoEditor
    ? [item.name, item.category, item.address || item.location, (item.opportunitySignals || []).join('; '), item.suggestedService, item.publicContact?.phone, item.publicContact?.phoneSourceUrl, item.publicContact?.email, item.publicContact?.emailSourceUrl, item.publicContact?.contactFormUrl, item.publicContact?.checkedAt, item.websiteUrl]
    : [item.name, item.category, item.address || item.location, item.publicContact?.phone, item.publicContact?.phoneSourceUrl, item.publicContact?.email, item.publicContact?.emailSourceUrl, item.publicContact?.contactFormUrl, item.publicContact?.checkedAt, item.websiteUrl, item.googleMapsUrl, item.rating, item.reviewCount]);
  // Every row is generated from the same column list, with CRLF line endings and
  // a UTF-8 BOM so Excel opens the file in separate, correctly aligned columns.
  const csv = '\uFEFF' + [columns, ...rows].map(row => columns.map((_, index) => safeCsvCell(row[index])).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = isVideoEditor ? 'nexbrief-video-editing-prospects.csv' : 'nexbrief-prospects.csv';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function savedIdsForSearch(jobId) {
  if (!jobId) return new Set();
  try {
    const value = JSON.parse(sessionStorage.getItem(`nexbrief_discovery_saved_${jobId}`) || '[]');
    return new Set(Array.isArray(value) ? value.map(String) : []);
  } catch {
    return new Set();
  }
}

function prospectKey(item) {
  return String(item.websiteUrl || item.profileUrl || item.name || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').trim();
}

function deduplicateProspects(items) {
  return [...new Map(items.map(item => [prospectKey(item) || item._id, item])).values()];
}

export default function OutboundDiscovery({ onToast, onError, onFeatureUsed, serviceRole = 'web-developer' }) {
  const isVideoEditor = serviceRole === 'video-editor';
  const [form, setForm] = useState(initialSearch);
  const [items, setItems] = useState([]);
  const [contactFilter, setContactFilter] = useState('all');
  const [selected, setSelected] = useState({});
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [job, setJob] = useState(null);
  const [activeJobId, setActiveJobId] = useState(() => sessionStorage.getItem('nexbrief_discovery_job_id') || '');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [usage, setUsage] = useState(null);
  const [firstSession, setFirstSession] = useState(() => localStorage.getItem('nexbrief_outbound_first_session_done') !== 'true');
  const [drafts, setDrafts] = useState({});
  const [draftingId, setDraftingId] = useState('');
  const [reminderDates, setReminderDates] = useState({});

  const refreshUsage = () => clientFlowApi.usage().then(response => setUsage(response?.data?.data || response?.data || response)).catch(() => {});

  const refresh = async (jobId = activeJobId, nextPage = page, contact = contactFilter) => {
    const response = await clientFlowApi.discoveredBusinesses(jobId, nextPage, 50, '', '', contact);
    const savedInBatch = savedIdsForSearch(jobId);
    const rows = deduplicateProspects((response?.data || []).filter(item => !savedInBatch.has(item._id)));
    const firstSessionRows = firstSession ? rows.slice(0, 3) : rows;
    setItems(firstSessionRows);
    const pageInfo = response?.pagination || { page: nextPage, pages: 1, total: rows.length };
    setPagination({ ...pageInfo, pages: firstSession ? 1 : pageInfo.pages, total: firstSession ? Math.min(3, pageInfo.total) : Math.max(0, pageInfo.total - savedInBatch.size) });
    setSelected({});
  };

  useEffect(() => {
    if (sessionStorage.getItem('nexbrief_discovery_results_cleared') === 'true') return;
    refresh(activeJobId, 1).catch(() => setItems([]));
  }, [contactFilter]);

  useEffect(() => { refreshUsage(); }, []);

  const updateSearch = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));

  const runSearch = async event => {
    event.preventDefault();
    setBusy(true);
    setJob(null);
    setItems([]);
    setSelected({});
    onError('');
    sessionStorage.removeItem('nexbrief_discovery_job_id');
    sessionStorage.removeItem('nexbrief_discovery_results_cleared');
    try {
      const response = await clientFlowApi.discover({ ...form, role: serviceRole, limit: 20 });
      const jobId = response.data.jobId;
      setActiveJobId(jobId);
      setPage(1);
      sessionStorage.setItem('nexbrief_discovery_job_id', jobId);

      let current;
      for (let attempt = 0; attempt < 90; attempt += 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        current = await clientFlowApi.discoveryJob(jobId);
        if (['completed', 'failed'].includes(current.data.status)) break;
      }
      setJob(current.data);
      if (current.data.status === 'completed') {
        await refresh(jobId, 1);
        await refreshUsage();
        const foundCount = current.data.resultCount || 0;
        onToast(`${foundCount} ${isVideoEditor ? 'potential editing clients' : 'businesses'} found. ${foundCount} discovery credits used.`);
        onFeatureUsed?.();
      } else {
        onError(current.data.errorMessage || 'The search is taking longer than expected. Try again shortly.');
      }
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleSelected = id => setSelected(current => {
    if (!current[id] && firstSession && Object.values(current).filter(Boolean).length >= 1) {
      onError('For your first session, choose one of the three relevant leads.');
      return current;
    }
    return { ...current, [id]: !current[id] };
  });

  const selectVisible = () => {
    const available = items.filter(item => !item.crmLeadId);
    const allSelected = available.length > 0 && available.every(item => selected[item._id]);
    setSelected(current => ({
      ...current,
      ...Object.fromEntries(available.slice(0, firstSession ? 1 : available.length).map(item => [item._id, !allSelected])),
    }));
  };

  const saveSelected = async () => {
    const chosen = items.filter(item => selected[item._id] && !item.crmLeadId).slice(0, firstSession ? 1 : undefined);
    if (!chosen.length) return;
    setSaving(true);
    try {
      const results = await Promise.allSettled(chosen.map(item => clientFlowApi.saveDiscovered(item._id)));
      const savedIds = new Set(chosen.filter((_, index) => results[index].status === 'fulfilled').map(item => item._id));
      const succeeded = savedIds.size;
      const failed = results.length - succeeded;
      if (succeeded) {
        if (activeJobId) {
          const storageKey = `nexbrief_discovery_saved_${activeJobId}`;
          const previouslySaved = savedIdsForSearch(activeJobId);
          savedIds.forEach(id => previouslySaved.add(id));
          sessionStorage.setItem(storageKey, JSON.stringify([...previouslySaved]));
        }
        setItems(current => current.filter(item => !savedIds.has(item._id)));
        setSelected(current => Object.fromEntries(Object.entries(current).filter(([id]) => !savedIds.has(id))));
        setPagination(current => ({ ...current, total: Math.max(0, current.total - succeeded) }));
        if (firstSession) {
          localStorage.setItem('nexbrief_outbound_first_session_done', 'true');
          setFirstSession(false);
        }
      }
      if (failed) onError(`${succeeded} saved to Leads. ${failed} could not be saved; select them and try again.`);
      else onToast(`${succeeded} ${succeeded === 1 ? 'lead' : 'leads'} saved. Open Leads to message them one by one.`);
    } catch (error) {
      onError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const updateProspect = async (item, input) => {
    try {
      await clientFlowApi.updateProspecting(item._id, input);
      setItems(current => current.filter(row => row._id !== item._id));
      onToast(input.status === 'not-fit' ? 'Removed from this search. Your feedback was recorded.' : 'Lead updated.');
    } catch (error) {
      onError(error.message);
    }
  };

  const draftOutreach = async item => {
    setDraftingId(item._id);
    try {
      const response = await clientFlowApi.draftDiscovered(item._id, { kind: 'cold-email', language: 'english', tone: 'friendly' });
      setDrafts(current => ({ ...current, [item._id]: response?.data?.content || response?.data?.draft?.content || 'Draft created. Open AI drafts to review it.' }));
      onToast('Personalized draft created for review.');
    } catch (error) {
      onError(error.message);
    } finally {
      setDraftingId('');
    }
  };

  const setReminder = async item => {
    const value = reminderDates[item._id];
    if (!value) return onError('Choose a follow-up date first.');
    await updateProspect(item, { status: 'reviewed', nextFollowUpAt: new Date(`${value}T09:00:00`).toISOString() });
  };

  const exportResults = async () => {
    setExporting(true);
    try {
      const first = await clientFlowApi.discoveredBusinesses(activeJobId, 1, 50);
      let all = first?.data || [];
      const pages = Math.min(first?.pagination?.pages || 1, 20);
      for (let nextPage = 2; nextPage <= pages; nextPage += 1) {
        const response = await clientFlowApi.discoveredBusinesses(activeJobId, nextPage, 50);
        all = all.concat(response?.data || []);
      }
      if (!all.length) {
        onError('Search for businesses before downloading a CSV.');
        return;
      }
      downloadCsv(all, isVideoEditor);
      onToast(`Downloaded ${all.length} prospects as CSV.`);
    } catch (error) {
      onError(error.message);
    } finally {
      setExporting(false);
    }
  };

  const changePage = nextPage => {
    setPage(nextPage);
    refresh(activeJobId, nextPage).catch(error => onError(error.message));
  };

  const clearResults = () => {
    setItems([]);
    setSelected({});
    setJob(null);
    setActiveJobId('');
    setPage(1);
    setPagination({ page: 1, pages: 1, total: 0 });
    sessionStorage.removeItem('nexbrief_discovery_job_id');
    sessionStorage.setItem('nexbrief_discovery_results_cleared', 'true');
    onToast('This search was cleared from Outbound. Saved leads remain in Leads.');
  };

  const availableItems = items.filter(item => !item.crmLeadId);
  const selectedCount = items.filter(item => selected[item._id] && !item.crmLeadId).length;
  const allVisibleSelected = availableItems.length > 0 && availableItems.every(item => selected[item._id]);

  return (
    <section className="nb-outbound">
      {busy && (
        <div className="ws-discovery-search-glow" aria-live="polite">
          <div className="ws-discovery-dot-field" aria-hidden="true">{Array.from({ length: 28 }, (_, index) => <i key={index} />)}</div>
          <div className="ws-discovery-search-orb"><LoaderCircle size={22} className="ws-spin" /></div>
          <strong>{isVideoEditor ? 'Finding video-editing opportunities' : 'Finding businesses'}</strong>
          <span>{isVideoEditor ? 'Looking for people and businesses publishing video content who may need editing support…' : 'Searching public business listings for your location…'}</span>
        </div>
      )}

      <header className="nb-outbound-hero">
        <div>
          <span className="nb-outbound-kicker">{isVideoEditor ? <Film size={15} /> : <MapPinned size={15} />} OUTBOUND · {isVideoEditor ? 'VIDEO EDITING' : 'WEB DEVELOPMENT'}</span>
          <h2>{isVideoEditor ? 'Find people who may need video editing.' : 'Find businesses to work with.'}</h2>
          <p>{isVideoEditor ? 'Search for creators, podcasters, brands, and businesses publishing video content—not video editors or editing agencies.' : 'Search a location, check the contact details, and save only the businesses you want to follow up with.'}</p>
        </div>
        <span className="nb-outbound-trust"><ShieldCheck size={15} /> Public business information</span>
      </header>

      <div className="nb-outbound-limits" role="status">
        <span><strong>{usage?.data?.discoveries?.remaining ?? '—'}</strong> discoveries left today</span>
        <small>{isVideoEditor ? 'Search for potential clients who publish video content.' : 'Search for businesses that fit your service.'} Limits reset tomorrow.</small>
      </div>

      {firstSession && <section className="nb-outbound-onboarding" aria-labelledby="outbound-start-title">
        <div><span className="ws-eyebrow">FIRST SEARCH · 3 QUICK DETAILS</span><h3 id="outbound-start-title">Tell NexBrief what a good opportunity looks like.</h3><p>These details make your first results more relevant. You can change them in the search form below.</p></div>
        <div className="nb-outbound-onboarding-grid">
          <label><span>01 · Skill or service</span><input placeholder={isVideoEditor ? 'Podcast clips and reels' : 'Website redesign'} onChange={event=>setForm(current=>({...current,serviceNeed:event.target.value}))}/></label>
          <label><span>02 · Portfolio or experience</span><input placeholder="Portfolio link or one-line experience" onChange={event=>setForm(current=>({...current,keywords:event.target.value}))}/></label>
          <label><span>03 · Location preference</span><input placeholder="Hyderabad or remote" onChange={event=>setForm(current=>({...current,city:event.target.value}))}/></label>
        </div>
      </section>}

      <form className="nb-search-panel" onSubmit={runSearch}>
        <div className="nb-search-mode" role="group" aria-label="Search type">
          <button type="button" className={form.searchMode === 'standard' ? 'is-active' : ''} onClick={() => setForm(current => ({ ...current, searchMode: 'standard' }))}>Standard search<span>Search by business type and location</span></button>
          <button type="button" className={form.searchMode === 'portfolio' ? 'is-active' : ''} onClick={() => setForm(current => ({ ...current, searchMode: 'portfolio' }))}>Match my portfolio<span>Find prospects that fit your work</span></button>
        </div>
        <div className="nb-search-grid">
          <label>Country<input name="country" value={form.country} onChange={updateSearch} required /></label>
          <label>State <span>Optional</span><input name="state" value={form.state} onChange={updateSearch} placeholder="Andhra Pradesh" /></label>
          <label>City or area<input name="city" value={form.city} onChange={updateSearch} placeholder={isVideoEditor ? 'e.g. Hyderabad' : 'e.g. Ongole'} minLength={2} required /></label>
          <label>{form.searchMode === 'portfolio' ? 'Target client type' : isVideoEditor ? 'Potential client type' : 'Business type'}<input name="category" value={form.category} onChange={updateSearch} placeholder={form.searchMode === 'portfolio' ? 'e.g. SaaS companies or local brands' : isVideoEditor ? 'e.g. podcasters, coaches, realtors, local brands' : 'e.g. dental clinics'} required /></label>
          {form.searchMode === 'portfolio' && <>
            <label>Portfolio link <span>Optional</span><input name="portfolioUrl" type="url" value={form.portfolioUrl} onChange={updateSearch} placeholder="https://yourportfolio.com" /></label>
            <label className="nb-search-portfolio-summary">What your portfolio shows<input name="portfolioSummary" value={form.portfolioSummary} onChange={updateSearch} placeholder={isVideoEditor ? 'Reels, podcast clips, captions, and YouTube edits' : 'React websites, landing pages, and SaaS dashboards'} /></label>
          </>}
          {isVideoEditor && <>
            <label>Platform<select name="platform" value={form.platform} onChange={updateSearch}><option value="">Any platform</option><option>YouTube</option><option>Instagram</option><option>TikTok</option><option>LinkedIn</option></select></label>
            <label>Content type<select name="contentType" value={form.contentType} onChange={updateSearch}><option value="">Any video content</option><option>Reels and Shorts</option><option>Podcast clips</option><option>Long-form video</option><option>Product videos</option></select></label>
          </>}
          <label className="nb-search-service">{isVideoEditor ? 'Editing service to offer' : 'Service you offer'} <span>Optional</span><input name="serviceNeed" value={form.serviceNeed} onChange={updateSearch} placeholder={isVideoEditor ? 'e.g. podcast clips and captions' : 'e.g. website redesign'} /></label>
          <button className="ws-button ws-primary nb-search-submit" disabled={busy}>
            {busy ? <LoaderCircle size={16} className="ws-spin" /> : <Search size={16} />}
            {busy ? 'Searching…' : isVideoEditor ? 'Find opportunities' : 'Find businesses'}
            {!busy && <ArrowRight size={15} />}
          </button>
        </div>
      </form>

      {job?.status === 'completed' && (
        <p className="nb-search-result-count" role="status">
          <Check size={15} /> {job.resultCount || 0} {isVideoEditor ? 'potential editing clients' : 'businesses'} found · {job.resultCount || 0} discovery credits counted
        </p>
      )}
      {job?.status === 'failed' && <div className="ws-discovery-job failed" role="status">{job.errorMessage || 'Search did not finish. Please try again.'}</div>}

      <section className="nb-prospect-section" aria-labelledby="nb-prospect-heading">
        <div className="nb-prospect-toolbar">
          <div className="nb-prospect-title">
            <span className="ws-eyebrow">SEARCH RESULTS · {pagination.total || items.length}</span>
            <h3 id="nb-prospect-heading">Choose who to save</h3>
            <p>{isVideoEditor ? 'Review the public profile and contact details. Saved prospects move to Leads for one-by-one outreach.' : 'Review phone, email, and website. Saved businesses move to Leads and clear from this search.'}</p>
          </div>
          <div className="nb-prospect-actions">
            {(items.length > 0 || job?.status === 'completed') && (
              <button type="button" className="ws-button ws-secondary" onClick={clearResults}>Clear results</button>
            )}
            <button type="button" className="ws-button ws-secondary" disabled={!items.length || exporting} onClick={exportResults}>
              {exporting ? <LoaderCircle size={15} className="ws-spin" /> : <Download size={15} />}
              {exporting ? 'Preparing CSV…' : 'Download CSV'}
            </button>
            <button type="button" className="ws-button ws-primary" disabled={!selectedCount || saving} onClick={saveSelected}>
              {saving ? <LoaderCircle size={15} className="ws-spin" /> : <Save size={15} />}
              {saving ? 'Saving…' : `Save selected${selectedCount ? ` (${selectedCount})` : ''}`}
            </button>
          </div>
        </div>

        <label className="nb-contact-filter">Contact method <select value={contactFilter} onChange={event=>{setContactFilter(event.target.value);setPage(1);}}><option value="all">All prospects</option><option value="email">Has email</option><option value="phone">Has phone</option><option value="form">Has contact form</option><option value="none">No public contact</option></select></label>
        {items.length > 0 && (
          <label className="nb-select-visible">
            <input type="checkbox" checked={allVisibleSelected} onChange={selectVisible} />
            Select all unsaved results on this page
          </label>
        )}

        <div className="nb-prospect-list">
          {items.map(item => {
            const alreadySaved = Boolean(item.crmLeadId);
            return (
            <article className={`nb-prospect-card${alreadySaved ? ' is-saved' : ''}`} key={item._id}>
                <label className="nb-prospect-select" aria-label={`Select ${item.name}`}>
                  <input type="checkbox" checked={alreadySaved || Boolean(selected[item._id])} disabled={alreadySaved || saving} onChange={() => toggleSelected(item._id)} />
                </label>
                <div className="nb-prospect-card-top">
                  <span className="nb-prospect-icon">{isVideoEditor ? <Film size={18} /> : <Globe2 size={18} />}</span>
                  <div className="nb-prospect-identity">
                    <h4>{item.name}</h4>
                    <p>{[item.category, item.location || item.address].filter(Boolean).join(' · ') || 'Public business listing'}</p>
                  </div>
                  <span className={`nb-prospect-type ${item.opportunityType === 'open-opportunity' ? 'is-open' : ''}`}>{item.opportunityType === 'open-opportunity' ? 'Open opportunity' : 'Cold prospect'}</span>
                  {alreadySaved && <span className="nb-prospect-saved"><Check size={13} /> In Leads</span>}
                </div>

                <div className="nb-prospect-details">
                  {item.opportunityScore != null && <div className="nb-prospect-fit"><strong>{item.opportunityScore}% fit</strong><span>{item.scoreReason || 'Matched your search criteria.'}</span></div>}
                  <small className="nb-prospect-source-confidence">Source confidence: {item.sourceConfidence || 'medium'} · {item.nextAction || 'Review the source before contacting.'}</small>
                  {item.publicContact?.phone && <a href={`tel:${item.publicContact.phone}`}><span>Phone</span>{item.publicContact.phone}</a>}{item.publicContact?.phoneSourceUrl && <a className="nb-contact-source" href={item.publicContact.phoneSourceUrl} target="_blank" rel="noopener noreferrer">Phone source <ExternalLink size={12}/></a>}
                  {item.publicContact?.email && <a href={`mailto:${item.publicContact.email}`}><span>Email</span>{item.publicContact.email}</a>}{item.publicContact?.emailSourceUrl && <a className="nb-contact-source" href={item.publicContact.emailSourceUrl} target="_blank" rel="noopener noreferrer">Email source <ExternalLink size={12}/></a>}
                  {item.publicContact?.contactFormUrl && <a href={item.publicContact.contactFormUrl} target="_blank" rel="noopener noreferrer"><span>Form</span>Open contact form <ExternalLink size={12}/></a>}
                  {(item.verifiedAt || item.publicContact?.checkedAt || item.createdAt) && <small className="nb-contact-checked">Verified {new Date(item.verifiedAt || item.publicContact?.checkedAt || item.createdAt).toLocaleDateString()}</small>}
                  {item.address && <p className="nb-prospect-address">{item.address}</p>}
                  {item.rating != null && <small className="nb-prospect-rating">Rating {item.rating}{item.reviewCount != null ? ` · ${item.reviewCount} reviews` : ''}</small>}
                  {!item.publicContact?.phone && !item.publicContact?.email && !item.publicContact?.contactFormUrl && <p className="nb-prospect-no-contact">No public contact found.</p>}
                </div>

                <div className="nb-prospect-buttons">
                  {item.websiteUrl && <a className="ws-button ws-secondary" href={item.websiteUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} />{isVideoEditor ? 'Open profile' : 'Open website'}</a>}
                  {item.googleMapsUrl && <a className="ws-button ws-secondary" href={item.googleMapsUrl} target="_blank" rel="noopener noreferrer"><MapPinned size={14} />Open map</a>}
                  {!alreadySaved && <button type="button" className="ws-button ws-secondary" onClick={() => draftOutreach(item)} disabled={draftingId === item._id}>{draftingId === item._id ? <LoaderCircle size={14} className="ws-spin" /> : <Search size={14} />}{draftingId === item._id ? 'Drafting…' : 'Draft message'}</button>}
                  {!alreadySaved && <button type="button" className="ws-button ws-secondary" onClick={() => updateProspect(item, { status: 'reviewed' })}><Check size={14} />Mark reviewed</button>}
                  {!alreadySaved && <button type="button" className="ws-button ws-secondary" onClick={() => updateProspect(item, { status: 'not-fit', note: 'Dismissed from search results.' })}><X size={14} />Dismiss</button>}
                  {!alreadySaved && <button type="button" className="ws-button ws-secondary" onClick={() => updateProspect(item, { status: 'not-fit', note: 'Reported as invalid or irrelevant.' })}><Flag size={14} />Report invalid</button>}
                  {!alreadySaved && <div className="nb-prospect-reminder"><label htmlFor={`reminder-${item._id}`}>Follow-up date</label><input id={`reminder-${item._id}`} type="date" value={reminderDates[item._id] || ''} onChange={event => setReminderDates(current => ({ ...current, [item._id]: event.target.value }))}/><button type="button" className="ws-button ws-secondary" onClick={() => setReminder(item)}>Set reminder</button></div>}
                  {alreadySaved && <span className="nb-prospect-saved-note"><Check size={14} />Saved to Leads</span>}
                </div>
                {drafts[item._id] && <div className="nb-prospect-draft"><strong>Draft for your review</strong><p>{drafts[item._id]}</p><small>Review and edit it before sending. NexBrief never sends it automatically.</small></div>}
              </article>
            );
          })}

          {!items.length && (
            <div className="nb-prospect-empty">
              <span><MapPinned size={22} /></span>
              <strong>{job?.status === 'completed' ? isVideoEditor ? 'No potential editing clients found' : 'No businesses match this filter' : 'Start with a location and type'}</strong>
              <p>{job?.status === 'completed' ? isVideoEditor ? 'Try a different client niche or a wider area. Video editors and editing agencies are excluded from these results.' : 'Try a nearby area, platform, or a different business type.' : 'Review results, select the prospects you want, and save them together.'}</p>
            </div>
          )}
        </div>

        {pagination.pages > 1 && (
          <nav className="nb-prospect-pagination" aria-label="Search result pages">
            <span>Page {pagination.page} of {pagination.pages}</span>
            <button type="button" className="ws-button ws-secondary" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous</button>
            <button type="button" className="ws-button ws-secondary" disabled={page >= pagination.pages} onClick={() => changePage(page + 1)}>Next</button>
          </nav>
        )}
      </section>

      <p className="nb-outbound-footnote"><ShieldCheck size={14} />Review each potential client’s public {isVideoEditor ? 'profile or business page' : 'business listing'} before contacting them. CSV export includes search results; saving selected prospects puts them in Leads for one-by-one follow-up.</p>
    </section>
  );
}
