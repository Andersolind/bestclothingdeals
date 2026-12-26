'use client';

import Link from 'next/link';
import { useApp } from '../context/AppContext.jsx';

export default function BrandMarquee({ brands = [] }) {
  const app = useApp();
  if (!brands.length) return null;

  return (
    <section className="vd-section vd-brands-section" aria-labelledby="vd-brands-title">
      <h2 id="vd-brands-title" className="vd-heading">
        {app.t('dealsByBrand')}
      </h2>
      <div className="vd-brands">
        <div className="vd-brands__track">
          <ul className="vd-brands__list">
            {brands.map((brand) => (
              <li key={brand.slug}>
                <Link
                  className="vd-brands__item"
                  href={`/${app.locale}/brands/${brand.slug}`}
                  aria-label={`All ${brand.name} deals`}
                >
                  <span className="vd-brands__wordmark">{brand.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          <ul className="vd-brands__list" aria-hidden="true">
            {brands.map((brand) => (
              <li key={`${brand.slug}-copy`}>
                <Link
                  className="vd-brands__item"
                  tabIndex={-1}
                  href={`/${app.locale}/brands/${brand.slug}`}
                >
                  <span className="vd-brands__wordmark">{brand.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
