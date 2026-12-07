import { useEffect, useState } from 'react';
import { Bell, ImagePlus, Megaphone, Send, X } from 'lucide-react';
import { api } from './api';
import './announcements.css';

const tomorrow = () => { const date = new Date(Date.now() + 7 * 86400000); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const empty = () => ({ title: '', message: '', audience: 'all', userId: '', expiresAt: tomorrow(), image: '' });

export default function AdminAnnouncements({ preview = false, mode = 'notifications' }) {
  const [form, setForm] = useState(empty);
  const [rows, setRows] = useState([]);
  const [members, setMembers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const updateMode = mode === 'updates';
  const load = async () => {
    if (preview) return;
    const [a, b] = await Promise.all([api('/admin/announcements'), api('/platform/members')]);
    setRows(a.data || []);
    setMembers(b.data || []);
  };
  useEffect(() => { load().catch(e => setError(e.message)); }, [preview]);
  useEffect(() => { setForm(empty()); setNotice(''); setError(''); }, [mode]);
  const change = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const upload = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 500000) { setError('Use a PNG, JPEG, or WebP image under 500 KB.'); return; }
    const reader = new FileReader();
    reader.onload = () => { change('image', String(reader.result)); setError(''); };
    reader.readAsDataURL(file);
  };
  const submit = async event => {
    event.preventDefault(); setError(''); setNotice('');
    if (preview) { setError('Sign in to publish.'); return; }
    if (updateMode && !form.image) { setError('Choose a banner image first.'); return; }
    setBusy(true);
    try {
      await api(`/admin/announcements/${updateMode ? 'updates' : 'notifications'}`, { method: 'POST', body: JSON.stringify({ ...form, expiresAt: new Date(form.expiresAt).toISOString() }) });
      setForm(empty()); setNotice(updateMode ? 'Update published for all members.' : 'Notification sent.'); await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const deactivate = async row => {
    if (!window.confirm(`Stop showing “${row.title}”?`)) return;
    setBusy(true);
    try { await api(`/admin/announcements/${row._id}/deactivate`, { method: 'PATCH' }); await load(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return <section className="main-admin-page announcement-admin">
    <span className="platform-detail-kicker">PLATFORM COMMUNICATION</span>
    <h1>{updateMode ? 'Product updates' : 'Send notifications'}</h1>
    <p>{updateMode ? 'Publish one update for every member workspace. It disappears automatically at expiry.' : 'Send an important message to everyone, one work type, or a specific account.'}</p>
    {notice && <p role="status" className="announce-success">{notice}</p>}{error && <p role="alert" className="announce-error">{error}</p>}
    <form className="announce-composer" onSubmit={submit}>
      <div className="announce-composer-head">{updateMode ? <ImagePlus size={20} /> : <Megaphone size={20} />}<strong>{updateMode ? 'New update' : 'New message'}</strong></div>
      <div className="announce-grid"><label>Title<input required maxLength={120} value={form.title} onChange={e => change('title', e.target.value)} placeholder={updateMode ? 'What changed?' : 'A short, clear headline'} /></label>
        <label>Expires on<input required type="datetime-local" value={form.expiresAt} onChange={e => change('expiresAt', e.target.value)} /></label></div>
      {!updateMode && <div className="announce-grid"><label>Send to<select value={form.audience} onChange={e => change('audience', e.target.value)}><option value="all">All members</option><option value="web-developer">Web developers</option><option value="video-editor">Video editors</option><option value="creative">Creative members</option><option value="user">One member</option></select></label>{form.audience === 'user' && <label>Member<select required value={form.userId} onChange={e => change('userId', e.target.value)}><option value="">Choose an account</option>{members.filter(m => m.status === 'active').map(m => <option value={m.id || m._id} key={m.id || m._id}>{m.name} · {m.email}</option>)}</select></label>}</div>}
      <label>Message<textarea required maxLength={1200} rows={4} value={form.message} onChange={e => change('message', e.target.value)} placeholder="Write the message members will see." /></label>
      {updateMode && <label className="announce-upload">Banner image · PNG, JPEG, or WebP, under 500 KB<input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} />{form.image && <img src={form.image} alt="Banner preview" />}</label>}
      <div className="announce-actions"><small>Expiry uses your local time. Expired content is hidden automatically.</small><button disabled={busy || preview} type="submit"><Send size={15} />{busy ? 'Publishing…' : updateMode ? 'Publish update' : 'Send notification'}</button></div>
    </form>
    <div className="announce-list"><h2>{updateMode ? 'Published updates' : 'Sent messages'}</h2>{rows.filter(row => row.kind === (updateMode ? 'update' : 'notification')).map(row => <article key={row._id}><div><span>{row.audience === 'all' ? 'All members' : row.audience === 'user' ? 'One member' : row.audience}</span><h3>{row.title}</h3><p>{row.message}</p><small>{new Date(row.createdAt).toLocaleString()} · Expires {new Date(row.expiresAt).toLocaleString()} · {row.active && new Date(row.expiresAt) > new Date() ? 'Active' : 'Ended'}</small></div>{row.imageUrl && <img src={row.imageUrl} alt="Update banner" />}{row.active && <button type="button" disabled={busy || preview} onClick={() => deactivate(row)} aria-label={`End ${row.title}`}><X size={16} /> End</button>}</article>)}{!rows.some(row => row.kind === (updateMode ? 'update' : 'notification')) && <p>No {updateMode ? 'updates' : 'notifications'} yet.</p>}</div>
  </section>;
}
