import { useEffect, useState } from 'react';
import { api } from './api';
import { Check, X, MessageSquare, Loader2 } from 'lucide-react';
import './inquiry.css';
import {PageSkeleton} from './SkeletonLoader';

export default function ClientReviewPage() {
  const token = location.pathname.split('/').pop();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState('review');

  useEffect(() => {
    api(`/review/${token}`)
      .then(r => setData(r.data))
      .catch(e => setError(e.message));
  }, [token]);

  async function submitReview(type) {
    const name = prompt('Your name (required):');
    if (!name) return;

    let text = '';
    if (type === 'message') {
      text = prompt('Your message:') || '';
    }

    setBusy(true);
    setError('');
    try {
      await api(`/review/${token}`, {
        method: 'POST',
        body: JSON.stringify({ type, text, name }),
      });
      const fresh = await api(`/review/${token}`);
      setData(fresh.data);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  if (error) {
    return (
      <main className="inquiry">
        <section>
          <h1>Review link expired</h1>
          <p>{error}</p>
          <p>Please contact the freelancer for a new link.</p>
        </section>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="inquiry">
        <section>
          <PageSkeleton title={false} cards={2} rows={3}/>
        </section>
      </main>
    );
  }

  const { project, client, portal } = data;
  const deliverable = project.latestDeliverable;
  const isVideo = deliverable?.mimeType?.startsWith('video/') || deliverable?.url?.match(/\.(mp4|mov|webm|mkv)$/i);

  return (
    <main className="inquiry">
      <a href="/" className="inquiry-brand">NexBrief.</a>

      <section>
        <small>CLIENT REVIEW</small>
        <h1>{project.name}</h1>
        <p>{client?.company} · {client?.name}</p>

        <div className="review-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'review'}
            className={activeTab === 'review' ? 'active' : ''}
            onClick={() => setActiveTab('review')}
          >
            <MessageSquare size={16} /> Review
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'files'}
            className={activeTab === 'files' ? 'active' : ''}
            onClick={() => setActiveTab('files')}
          >
            Files ({project.files?.length || 0})
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'messages'}
            className={activeTab === 'messages' ? 'active' : ''}
            onClick={() => setActiveTab('messages')}
          >
            Messages ({portal?.messages?.length || 0})
          </button>
        </div>

        {activeTab === 'review' && (
          <div className="review-content">
            {deliverable && (
              <article className="review-deliverable">
                <h3>Latest Deliverable</h3>
                <p>{deliverable.name}</p>
                {isVideo ? (
                  <video
                    src={deliverable.url}
                    controls
                    style={{ maxWidth: '100%', maxHeight: '500px' }}
                    poster=""
                  />
                ) : (
                  <a href={deliverable.url} target="_blank" rel="noreferrer" className="review-file-link">
                    {deliverable.name} ↗
                  </a>
                )}
              </article>
            )}

            <article className="review-status">
              <h3>Project Status</h3>
              <div className="status-grid">
                <div><small>Stage</small><strong>{project.stage}</strong></div>
                <div><small>Approval</small><strong className={project.approvalStatus === 'approved' ? 'status-approved' : project.approvalStatus === 'changes-requested' ? 'status-changes' : ''}>{project.approvalStatus || 'Pending'}</strong></div>
                <div><small>Deadline</small><strong>{project.deadline ? formatDate(project.deadline) : 'Not set'}</strong></div>
              </div>
            </article>

            <article className="review-actions">
              <h3>Your Action</h3>
              <p className="review-note">Click an option below. No login required — your response is saved instantly.</p>
              <div className="review-buttons">
                <button
                  className="ws-button ws-primary"
                  disabled={busy || project.approvalStatus === 'approved'}
                  onClick={() => submitReview('approve')}
                >
                  {busy ? <Loader2 size={16} /> : <> <Check size={16} /> Approve Work</> }
                </button>
                <button
                  className="ws-button ws-secondary"
                  disabled={busy || project.approvalStatus === 'changes-requested'}
                  onClick={() => submitReview('changes')}
                >
                  {busy ? <Loader2 size={16} /> : <> <X size={16} /> Request Changes</> }
                </button>
                <button
                  className="ws-button ws-secondary"
                  disabled={busy}
                  onClick={() => submitReview('message')}
                >
                  {busy ? <Loader2 size={16} /> : <> <MessageSquare size={16} /> Send Message</> }
                </button>
              </div>
              {error && <p role="alert" className="review-error">{error}</p>}
            </article>
          </div>
        )}

        {activeTab === 'files' && (
          <div className="review-files">
            <h3>All Project Files</h3>
            {project.files?.length ? (
              <ul className="file-list">
                {project.files.map((file, i) => (
                  <li key={i} className="file-item">
                    <a href={file.url} target="_blank" rel="noreferrer">
                      <span className="file-icon">{file.mimeType?.startsWith('video/') ? '🎬' : '📄'}</span>
                      <span className="file-name">{file.name}</span>
                      <span className="file-date">{formatDate(file.uploadedAt)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No files shared yet.</p>
            )}
          </div>
        )}

        {activeTab === 'messages' && (
          <div className="review-messages">
            <h3>Messages</h3>
            {portal?.messages?.length ? (
              <div className="message-thread">
                {portal.messages.map((message, i) => (
                  <div key={i} className={`message ${message.sender === 'client' ? 'message-client' : 'message-freelancer'}`}>
                    <div className="message-header">
                      <strong>{message.sender === 'client' ? 'You' : (client?.name || 'Freelancer')}</strong>
                      <time>{formatDate(message.createdAt)}</time>
                    </div>
                    <p className="message-text">{message.text}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p>No messages yet. Use "Send Message" in the Review tab to start a conversation.</p>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
