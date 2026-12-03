import { useEffect, useState } from 'react';
import { api } from './api';

function offerStage(lead, offer, project) {
  if (lead.stage === 'Lost') return 'Closed';
  if (project?.stage === 'Final delivery') return 'Final delivery';
  if (project) return 'Project started';
  if (offer?.paymentStatus === 'Paid in full') return 'Payment received';
  if (offer?.paymentStatus === 'Deposit paid' || offer?.paymentStatus === 'Partially paid') return 'Partially paid';
  if (offer?.status === 'Accepted') return 'Payment pending';
  if (lead.stage === 'Won') return 'Confirmed client';
  if (offer?.status === 'Declined') return 'Offer declined';
  if (offer?.status === 'Viewed') return 'Offer viewed';
  if (lead.stage === 'Proposal sent') return 'Package shared';
  return lead.stage === 'New lead' ? 'New enquiry' : 'Brief reviewed';
}

export default function VideoInbound({ leads, proposals, canOffer, canEdit, onChanged, onPayments }) {
  const [selected, setSelected] = useState('');
  const [packages, setPackages] = useState([]);
  const [projects, setProjects] = useState([]);
  const [packageId, setPackageId] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lead = leads.find(item => item.id === selected);
  const offer = proposals.find(item => item.leadId === selected);
  const projectFor = id => projects.find(item => String(item.clientId) === id);
  const stageFor = item => offerStage(item, proposals.find(proposal => proposal.leadId === item.id), projectFor(item.id));
  const visibleStages = [...new Set(leads.map(stageFor))];

  useEffect(() => {
    let active = true;
    api('/projects').then(result => {
      if (active) setProjects(result.data);
    }).catch(error => { if (active && canEdit) setMessage(error.message); });
    return () => { active = false; };
  }, [canEdit]);

  useEffect(() => {
    if (!canOffer) return;
    let active = true;
    api('/workflow/templates').then(result => {
      if (active) setPackages(result.data.filter(item => item.profession === 'video-editor' && item.active !== false));
    }).catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [canOffer]);

  async function run(action) {
    setBusy(true);
    setMessage('');
    try { await action(); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  function move(stage) {
    return run(async () => {
      await api('/leads/' + lead.id, { method: 'PATCH', body: JSON.stringify({ stage }) });
      await onChanged();
    });
  }

  function makeLink() {
    return run(async () => {
      let id = offer?.id;
      if (!id || ['Accepted', 'Declined', 'Expired'].includes(offer.status)) {
        const template = packages.find(item => item._id === packageId);
        if (!template) return;
        const result = await api('/workflow/proposals', {
          method: 'POST', body: JSON.stringify({ ...template, leadId: lead.id }),
        });
        id = result.data._id;
        await onChanged();
      }
      const result = await api('/journey/proposals/' + id + '/share', { method: 'POST' });
      setLink(location.origin + '/proposal/' + result.data.token);
      await onChanged();
    });
  }

  return <section className="flow-panel">
    {message && <p role="status">{message}</p>}
    {!lead && <div className="flow-grid flow-three">{visibleStages.map(stage => <section key={stage}>
      <h3>{stage}</h3>
      {leads.filter(item => stageFor(item) === stage).map(item => (
      <article className="flow-card" key={item.id}>
        <h3>{item.company}</h3>
        <p>{item.name} · {item.service}</p>
        <button onClick={() => { setSelected(item.id); setLink(''); setPackageId(''); setMessage(''); }}>Open enquiry</button>
      </article>
      ))}</section>)}{!leads.length && <p>No enquiries to show.</p>}</div>}
    {lead && <article className="flow-card flow-editor">
      <button onClick={() => setSelected('')}>Back to enquiries</button>
      <h2>{lead.company}</h2>
      <p>{lead.name} · {lead.service} · {offerStage(lead, offer, projectFor(lead.id))}</p>
      {projectFor(lead.id) && <p>Project stage · {projectFor(lead.id).stage}</p>}
      <p>{[lead.email, lead.phone].filter(Boolean).join(' · ')}</p>
      <p>Budget {lead.currency} {lead.value}{lead.deadline && ' · Due ' + new Date(lead.deadline).toLocaleDateString()}</p>
      <p>{lead.notes}</p>
      {Object.entries(lead.customFields || {}).map(([field, value]) => (
        <p key={field}>{field === 'selectedPackage' ? 'Requested package' : field.replace(/^field_/, 'Form answer ')} · {typeof value === 'object' && value?.name ? value.name : String(value)}</p>
      ))}
      {offer && <p>Offer {offer.title} · {offer.status === 'Sent' && lead.stage !== 'Proposal sent' ? 'Link created' : offer.status} · {offer.paymentStatus}</p>}
      {canOffer && (!offer || ['Declined', 'Expired'].includes(offer.status)) && <label>Package
        <select value={packageId} onChange={event => setPackageId(event.target.value)}>
          <option value="">Choose a package</option>
          {packages.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
        </select>
      </label>}
      {canOffer && offer?.status !== 'Accepted' && <button disabled={busy || (!offer || ['Declined', 'Expired'].includes(offer.status)) && !packageId} onClick={makeLink}>
        {['Sent', 'Viewed'].includes(offer?.status) ? 'Renew private link' : 'Create private package link'}
      </button>}
      {link && <div className="flow-actions"><input aria-label="Private package link" readOnly value={link} />
        <button onClick={() => run(async () => { await navigator.clipboard.writeText(link); setMessage('Link copied.'); })}>Copy link</button>
      </div>}
      <div className="flow-actions">
        {canEdit && lead.stage === 'New lead' && <button disabled={busy} onClick={() => move('Contacted')}>Mark brief reviewed</button>}
        {canEdit && ['Sent', 'Viewed'].includes(offer?.status) && !['Proposal sent', 'Won', 'Lost'].includes(lead.stage) && <button disabled={busy} onClick={() => move('Proposal sent')}>Mark package shared</button>}
        {offer?.status === 'Accepted' && <button onClick={() => onPayments(offer.id)}>Record payment</button>}
        {canEdit && offer?.status === 'Accepted' && lead.stage !== 'Won' && <button disabled={busy} onClick={() => move('Won')}>Confirm client</button>}
        {canEdit && !['Won', 'Lost'].includes(lead.stage) && <button disabled={busy} onClick={() => move('Lost')}>Close enquiry</button>}
      </div>
    </article>}
  </section>;
}
