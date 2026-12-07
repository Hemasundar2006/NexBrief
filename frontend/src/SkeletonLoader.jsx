import './skeleton-loader.css';

export function Skeleton({ className = '', animate = true }) {
  return <span className={`nb-skeleton ${animate ? 'is-animated' : ''} ${className}`.trim()} aria-hidden="true" />;
}

export function SkeletonReveal({ loading, skeleton, children, className = '' }) {
  return <div className={`nb-skeleton-reveal ${loading ? 'is-loading' : ''} ${className}`.trim()} aria-busy={loading}>
    {loading ? skeleton : children}
  </div>;
}

export function PageSkeleton({ title = true, cards = 4, rows = 5 }) {
  return <div className="nb-page-skeleton" role="status" aria-label="Loading page">
    {title && <div className="nb-skeleton-heading"><Skeleton className="nb-skeleton-kicker" /><Skeleton className="nb-skeleton-title" /><Skeleton className="nb-skeleton-subtitle" /></div>}
    <div className="nb-skeleton-cards">{Array.from({ length: cards }, (_, index) => <div className="nb-skeleton-card" key={index}><Skeleton className="nb-skeleton-icon" /><Skeleton className="nb-skeleton-label" /><Skeleton className="nb-skeleton-value" /><Skeleton className="nb-skeleton-line" /></div>)}</div>
    <div className="nb-skeleton-list">{Array.from({ length: rows }, (_, index) => <div className="nb-skeleton-row" key={index}><Skeleton className="nb-skeleton-avatar" /><div><Skeleton className="nb-skeleton-row-title" /><Skeleton className="nb-skeleton-row-line" /></div><Skeleton className="nb-skeleton-row-meta" /></div>)}</div>
  </div>;
}

export function WorkspaceSkeleton({ message = 'Loading your workspace…', overlay = false }) {
  return <div className={`nb-workspace-loader ${overlay ? 'is-overlay' : ''}`} role="status" aria-live="polite" aria-label={message}>
    <div className="nb-workspace-loader-inner">
      <div className="nb-loader-logo"><span className="nb-loader-orbit">{Array.from({ length: 8 }, (_, index) => <i key={index} />)}</span><img src="/images/nexbrief-logo.png" alt="" /></div>
      <div className="nb-loader-copy"><strong>{message}</strong><span>Preparing the latest details…</span></div>
      <div className="nb-loader-dots" aria-hidden="true"><i /><i /><i /></div>
    </div>
  </div>;
}
