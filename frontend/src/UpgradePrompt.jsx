import { useEffect } from 'react';
import { ArrowRight, Clock3, X, Zap } from 'lucide-react';
import './upgradePrompt.css';

export default function UpgradePrompt({ prompt, onClose, onUpgrade, onTrack }) {
  useEffect(() => {
    if (prompt) onTrack?.('impression', prompt.source, prompt.feature);
  }, [prompt, onTrack]);
  if (!prompt) return null;
  return <aside className="nexbrief-upgrade-prompt" role="dialog" aria-label="Upgrade to Pro">
    <button type="button" className="nexbrief-upgrade-close" aria-label="Close upgrade prompt" onClick={() => { onTrack?.('dismiss', prompt.source, prompt.feature); onClose('dismissed'); }}><X size={16} /></button>
    <div className="nexbrief-upgrade-kicker"><span><Zap size={13} /> NEXBRIEF PRO</span><small>{prompt.source === 'timer' ? 'A quick plan check-in' : 'More room for client work'}</small></div>
    <h2>Keep your client work moving.</h2>
    <p>{prompt.source === 'limit' ? 'You have reached a Free limit. Upgrade to keep creating, finding, and following up without waiting.' : 'Unlock higher limits, faster workflows, and more room to turn leads into paid projects.'}</p>
    <div className="nexbrief-upgrade-meta"><Clock3 size={14} /> Upgrade when it suits your workflow</div>
    <div className="nexbrief-upgrade-actions">
      <button type="button" className="nexbrief-upgrade-primary" onClick={() => { onTrack?.('click', prompt.source, prompt.feature); onUpgrade(); }}>Upgrade to Pro <ArrowRight size={15} /></button>
      <button type="button" className="nexbrief-upgrade-later" onClick={() => { onTrack?.('dismiss', prompt.source, prompt.feature); onClose('later'); }}>Maybe Later</button>
    </div>
  </aside>;
}
