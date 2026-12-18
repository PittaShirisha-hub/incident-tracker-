export default function Brand({ size = 'md' }) {
  return (
    <div className={`brand brand-${size}`}>
      <svg className="brand-mark" width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill="var(--accent)" />
        <path d="M14 6.5 22 21H6z" fill="none" stroke="var(--on-accent)" strokeWidth="2" strokeLinejoin="round" />
        <path d="M14 12v4.2" stroke="var(--on-accent)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="14" cy="18.6" r="1.1" fill="var(--on-accent)" />
      </svg>
      <h1>Incident Tracker</h1>
    </div>
  );
}
