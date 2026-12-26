import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="vd-shell" style={{ paddingBlock: '64px' }}>
      <div className="vd-empty">
        <h1 className="vd-display-l">Page not found</h1>
        <p className="vd-muted" style={{ marginBottom: '20px' }}>
          The deal or page you are looking for may have moved or sold out.
        </p>
        <Link href="/en-ca/deals" className="vd-btn vd-btn--primary">
          Browse live clothing deals →
        </Link>
      </div>
    </main>
  );
}
