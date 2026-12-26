'use client';

import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';

export default function BrandLogo({ disabled = false }) {
  const app = useApp();

  if (disabled) {
    return (
      <span className="bb-logo">
        <span className="bb-logo__badge" aria-hidden="true">B</span>
        <span className="bb-logo__text">
          <span className="bb-logo__main">BEST CLOTHING DEALS</span>
          <span className="bb-logo__sub">{app.market.radarSub}</span>
        </span>
      </span>
    );
  }

  return (
    <Link href={`/${app.locale}`} className="bb-logo">
      <span className="bb-logo__badge" aria-hidden="true">B</span>
      <span className="bb-logo__text">
        <span className="bb-logo__main">BEST CLOTHING DEALS</span>
        <span className="bb-logo__sub">{app.market.radarSub}</span>
      </span>
    </Link>
  );
}
