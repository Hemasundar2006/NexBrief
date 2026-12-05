import { useEffect, useState } from 'react';
import { CreditCard, ShieldCheck } from 'lucide-react';
import { api } from './api';
import './adminBillingPages.css';

export function AdminBilling({ preview }) {
  const [rows,setRows]=useState([]); const [status,setStatus]=useState('pending'); const [error,setError]=useState(''); const [reason,setReason]=useState({});
  const load=()=>{if(preview)return;api(`/admin/manual-subscriptions?status=${status}`).then(r=>setRows(r.data||[])).catch(e=>setError(e.message));}; useEffect(load,[preview,status]);
  const review=async(row,action)=>{const rejectionReason=reason[row._id]||'';if(action==='reject'&&!rejectionReason)return setError('Enter a rejection reason first.');try{await api(`/admin/manual-subscriptions/${row._id}`,{method:'PATCH',body:JSON.stringify({action,rejectionReason})});load()}catch(e){setError(e.message)}};
  return <section className="main-admin-page"><span className="platform-detail-kicker">MANUAL PLAN REVIEW</span><h1>Pro and Plus requests</h1><p>Review UTRs and payment screenshots. Approve only after you verify the payment.</p><div className="admin-billing-filters"><select value={status} onChange={e=>setStatus(e.target.value)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></div>{error&&<p role="alert">{error}</p>}<div className="admin-manual-request-list">{rows.map(row=><article className="admin-manual-request" key={row._id}><div><h3>{row.planId.toUpperCase()} · ₹{row.amount} · {row.billingCycle}</h3><p><b>{row.customerName}</b> · {row.email} · {row.phone}</p><p>UTR: <b>{row.utr}</b></p><p>{row.billingAddress?.line1}, {row.billingAddress?.city}, {row.billingAddress?.state} {row.billingAddress?.postalCode}</p>{row.paymentScreenshot&&<a href={row.paymentScreenshot} target="_blank" rel="noreferrer">View payment screenshot ↗</a>}{row.rejectionReason&&<p>Reason: {row.rejectionReason}</p>}</div>{status==='pending'&&<div className="admin-manual-actions"><button className="ws-button ws-primary" onClick={()=>review(row,'approve')}>Approve {row.planId}</button><input placeholder="Reason if rejecting" value={reason[row._id]||''} onChange={e=>setReason({...reason,[row._id]:e.target.value})}/><button className="ws-button ws-secondary" onClick={()=>review(row,'reject')}>Reject</button></div>}</article>)}{!rows.length&&<div className="admin-empty-row">No manual plan requests.</div>}</div></section>;
}

function Pager({ page, pages, total, onPage }) {
  return <div className="admin-billing-pager"><span>{total} records · Page {page} of {Math.max(1, pages)}</span><div><button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button><button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button></div></div>;
}

export function AdminBillingLegacy({ preview }) {
  const [stats, setStats] = useState({});
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (preview) { setStats({ subscriptions: 3, active: 2, collectedRevenue: 2 }); setRows([]); return; }
    api('/admin/subscription-analytics').then(result => setStats(result.data || {})).catch(problem => setError(problem.message));
  }, [preview]);
  useEffect(() => {
    if (preview) return;
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ page: String(page), limit: '25' });
      if (search.trim()) query.set('search', search.trim());
      if (status) query.set('status', status);
      api(`/admin/subscriptions?${query}`).then(result => { setRows(result.data || []); setMeta(result.pagination || { page, pages: 1, total: 0 }); setError(''); }).catch(problem => setError(problem.message));
    }, 250);
    return () => clearTimeout(timer);
  }, [preview, page, search, status]);
  return <section className="main-admin-page"><span className="platform-detail-kicker">SUBSCRIPTIONS</span><h1>Plans and subscription payments</h1><p>See active plans, upcoming renewals, failed renewals, and money received. Private client work is not shown.</p><div className="admin-billing-summary"><article><CreditCard size={18}/><span>All subscriptions</span><strong>{stats.subscriptions || 0}</strong></article><article><span>Active subscriptions</span><strong>{stats.active || 0}</strong></article><article><span>Money received</span><strong>₹{Number(stats.collectedRevenue || 0).toLocaleString()}</strong></article><article><span>Failed renewals</span><strong>{stats.failedRenewals || 0}</strong></article></div><div className="admin-billing-filters"><input aria-label="Search subscriptions" placeholder="Search member name or email" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /><select aria-label="Filter subscription status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">All payment statuses</option><option value="ACTIVE">Active</option><option value="PENDING">Waiting for payment</option><option value="CANCELLED">Cancelled</option><option value="EXPIRED">Expired</option></select></div>{error && <p role="alert">{error}</p>}<div className="admin-table admin-billing-table"><div className="admin-table-head"><span>Member</span><span>Subscription ID</span><span>Plan</span><span>Payment schedule</span><span>Status</span><span>Next payment</span></div>{rows.map(row => <div className="admin-table-row" key={row._id}><strong>{row.userId?.name || 'Member'}<small>{row.userId?.email}</small></strong><span>{row.subscriptionId}</span><span className={`ws-plan-badge ws-plan-${row.planId}`}>{row.planName}</span><span>{row.billingCycle}</span><span>{row.subscriptionStatus}</span><span>{row.nextBillingDate ? new Date(row.nextBillingDate).toLocaleDateString() : '—'}</span></div>)}{!rows.length && <div className="admin-empty-row">No subscriptions match your search.</div>}</div><Pager {...meta} onPage={setPage}/><div className="main-admin-note"><ShieldCheck size={18}/><span>The total includes only payments confirmed as successful.</span></div></section>;
}

export function AdminTransactionLedger({ preview }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (preview) return;
    const query = new URLSearchParams({ page: String(page), limit: '25' });
    if (status) query.set('status', status);
    api(`/admin/transactions?${query}`).then(result => { setRows(result.data || []); setMeta(result.pagination || { page, pages: 1, total: 0 }); setError(''); }).catch(problem => setError(problem.message));
  }, [preview, page, status]);
  return <section className="main-admin-page"><span className="platform-detail-kicker">PAYMENT HISTORY</span><h2>Cashfree payments</h2><p>See first payments, renewals, failures, and refunds.</p><div className="admin-billing-filters"><select aria-label="Filter payment status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">All payment statuses</option><option value="SUCCESS">Successful</option><option value="FAILED">Failed</option><option value="PENDING">Waiting</option><option value="REFUNDED">Refunded</option></select></div>{error && <p role="alert">{error}</p>}<div className="admin-table"><div className="admin-table-head"><span>Payment ID</span><span>Member</span><span>Payment type</span><span>Amount</span><span>Status</span><span>Date</span></div>{rows.map(row => <div className="admin-table-row admin-transaction-row" key={row._id}><strong>{row.cashfreePaymentId || row._id}</strong><span>{row.userId?.name || row.userId?.email || 'Member'}</span><span>{row.transactionType}</span><span>₹{row.amount}</span><span>{row.paymentStatus}</span><span>{row.paymentTimestamp ? new Date(row.paymentTimestamp).toLocaleString() : '—'}</span></div>)}{!rows.length && <div className="admin-empty-row">No payments match this filter.</div>}</div><Pager {...meta} onPage={setPage}/></section>;
}
