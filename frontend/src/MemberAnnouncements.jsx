import { useEffect, useRef, useState } from 'react';
import { Bell, CalendarDays, X } from 'lucide-react';
import { api } from './api';
import './announcements.css';

export function NotificationBell({ preview = false, onNavigate }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const host = useRef(null);
  const load = async () => {
    if (preview) return;
    try { const result = await api('/announcements/notifications'); setRows(result.data || []); setError(''); }
    catch (e) { setError(e.message); }
  };
  useEffect(() => { void load(); const timer = setInterval(load, 60000); return () => clearInterval(timer); }, [preview]);
  useEffect(() => {
    if (!open) return;
    const close = e => { if (e.key === 'Escape' || (e.type === 'pointerdown' && !host.current?.contains(e.target))) setOpen(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const unread = rows.filter(row => !row.read).length;
  const select = async row => {
    if (!row.read && !preview) {
      try { await api(`/announcements/notifications/${row._id}/read`, { method: 'PATCH' }); setRows(current => current.map(item => item._id === row._id ? { ...item, read: true } : item)); }
      catch (e) { setError(e.message); }
    }
    if (row.relatedUpdateId) { setOpen(false); onNavigate('Updates'); }
  };
  return <div className="announce-bell-wrap" ref={host}>
    <button type="button" className="announce-bell" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} onClick={() => { setOpen(value => !value); void load(); }}><Bell size={19} />{unread > 0 && <i>{unread > 9 ? '9+' : unread}</i>}</button>
    {open && <div className="announce-popover" role="region" aria-label="Notifications"><header><strong>Notifications</strong><button type="button" aria-label="Close notifications" onClick={() => setOpen(false)}><X size={17} /></button></header>{error && <p role="alert">{error}</p>}<div className="announce-popover-list">{rows.map(row => <button type="button" key={row._id} className={row.read ? '' : 'is-unread'} onClick={() => select(row)}><strong>{row.title}</strong><span>{row.message}</span><small>{new Date(row.createdAt).toLocaleDateString()}</small></button>)}{!rows.length && <p>You're all caught up.</p>}</div></div>}
  </div>;
}

export function MemberUpdates({ preview = false }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState('');
  useEffect(() => { if (preview) return; api('/announcements/updates').then(result => setRows(result.data || [])).catch(e => setError(e.message)).finally(() => setLoading(false)); }, [preview]);
  return <section className="member-updates"><div className="member-updates-intro"><span className="ws-eyebrow">WHAT'S NEW</span><p>New features and important improvements for every NexBrief member.</p></div>{error && <p role="alert" className="announce-error">{error}</p>}{loading && <p>Loading updates…</p>}{rows.map(row => <article key={row._id} className="member-update-card"><img src={row.imageUrl} alt={row.title} loading="lazy" /><div><span><CalendarDays size={14} />{new Date(row.createdAt).toLocaleDateString()}</span><h3>{row.title}</h3><p>{row.message}</p></div></article>)}{!loading && !rows.length && <div className="member-updates-empty">No active updates right now. Check back soon.</div>}</section>;
}
