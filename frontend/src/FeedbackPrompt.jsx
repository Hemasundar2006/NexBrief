import { useState } from 'react';
import { Check, MessageSquare, X } from 'lucide-react';
import { api } from './api';
import './feedbackPrompt.css';

const contextLabels = { outbound: 'Outbound discovery', inbound: 'Inbound enquiries', 'ai-drafts': 'AI drafts', 'lead-saved': 'Saved leads', general: 'NexBrief' };

export default function FeedbackPrompt({ prompt, onClose, onSubmitted }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  if (!prompt) return null;
  const submit = async event => {
    event.preventDefault(); setBusy(true); setError('');
    try { await api('/feedback/contextual', { method: 'POST', body: JSON.stringify({ ...Object.fromEntries(new FormData(event.currentTarget)), context: prompt.context }) }); setSent(true); onSubmitted?.(); }
    catch (problem) { setError(problem.message || 'Your feedback could not be sent.'); }
    finally { setBusy(false); }
  };
  return <aside className="nexbrief-feedback-prompt" role="dialog" aria-label="Share feedback">
    <button type="button" className="nexbrief-feedback-close" aria-label="Close feedback prompt" onClick={onClose}><X size={16} /></button>
    {sent ? <div className="nexbrief-feedback-sent"><span><Check size={17} /></span><h2>Thanks for helping us improve.</h2><p>Your response is now with the NexBrief team.</p><button type="button" onClick={onClose}>Close</button></div> : <form onSubmit={submit}>
      <div className="nexbrief-feedback-kicker"><span><MessageSquare size={13} /> QUICK FEEDBACK</span><small>{contextLabels[prompt.context] || 'NexBrief'}</small></div>
      <h2>How did this feel?</h2><p>Two minutes of feedback helps us make this workflow better.</p>
      <label>What was difficult or unclear?<textarea name="difficulty" rows="2" required maxLength="1000" /></label>
      <label>What should we improve next?<textarea name="desiredFeature" rows="2" required maxLength="1000" /></label>
      <label>Would you recommend NexBrief?<select name="recommend" defaultValue="yes" required><option value="yes">Yes</option><option value="maybe">Maybe</option><option value="no">No</option></select></label>
      <input type="hidden" name="dislikedFeature" value="Not specified" />
      {error && <p className="nexbrief-feedback-error" role="alert">{error}</p>}
      <div className="nexbrief-feedback-actions"><button type="button" className="nexbrief-feedback-later" onClick={onClose}>Maybe later</button><button className="nexbrief-feedback-send" disabled={busy}>{busy ? 'Sending…' : 'Send feedback'}</button></div>
    </form>}
  </aside>;
}
