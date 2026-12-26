'use client';

import { useState, useEffect, useRef } from 'react';

function stripWidthParam(url = '') {
  if (!url || !/[?&]width=\d+/i.test(url)) return '';
  return url.replace(/([?&])width=\d+&?/i, '$1').replace(/[?&]$/, '');
}

export default function AsyncPhoto({
  src = '',
  alt = '',
  imgClass = '',
  imgStyle = undefined,
  loading = undefined,
  priority = false,
  width = 400,
  height = 400,
  compact = false,
}) {
  const cleanInitial = String(src || '').trim();
  const [status, setStatus] = useState(cleanInitial ? 'loading' : 'error');
  const [activeSrc, setActiveSrc] = useState(cleanInitial);
  const imgRef = useRef(null);
  const seqRef = useRef(0);
  const retriedRef = useRef(false);

  const resolvedLoading = loading || (priority ? 'eager' : 'lazy');

  useEffect(() => {
    const seq = ++seqRef.current;
    retriedRef.current = false;
    const clean = String(src || '').trim();
    setActiveSrc(clean);

    if (!clean) {
      setStatus('error');
      return;
    }

    const el = imgRef.current;
    if (el && el.getAttribute('src') === clean && el.complete) {
      if (el.naturalWidth > 0) {
        setStatus('loaded');
        return;
      }
      // Image already errored during SSR before React attached onError
      const fallbackRaw = stripWidthParam(clean);
      if (fallbackRaw && fallbackRaw !== clean && !retriedRef.current) {
        retriedRef.current = true;
        setActiveSrc(fallbackRaw);
        setStatus('loading');
      } else {
        setStatus('error');
      }
      return;
    }
    setStatus('loading');

    return () => {
      if (seqRef.current === seq) seqRef.current += 1;
    };
  }, [src]);

  useEffect(() => {
    const el = imgRef.current;
    if (!el || !activeSrc || status !== 'loading') return;
    if (el.complete) {
      if (el.naturalWidth > 0) {
        setStatus('loaded');
      } else {
        handleError();
      }
    }
  }, [activeSrc, status]);

  function handleLoad() {
    const seq = seqRef.current;
    const el = imgRef.current;
    if (el && typeof el.decode === 'function') {
      Promise.race([
        el.decode().catch(() => {}),
        new Promise((r) => setTimeout(r, 250)),
      ]).finally(() => {
        if (seqRef.current === seq) setStatus('loaded');
      });
    } else {
      setStatus('loaded');
    }
  }

  function handleError() {
    if (!retriedRef.current) {
      const fallbackRaw = stripWidthParam(activeSrc);
      if (fallbackRaw && fallbackRaw !== activeSrc) {
        retriedRef.current = true;
        setActiveSrc(fallbackRaw);
        setStatus('loading');
        return;
      }
    }
    setStatus('error');
  }

  return (
    <span
      className={`bb-async-photo bb-async-photo--${status}${compact ? ' bb-async-photo--compact' : ''}`}
      data-photo-status={status}
    >
      {status === 'loading' && (
        <span className="bb-photo-loader" data-photo-loader="loading" aria-hidden="true">
          <span className="bb-photo-loader__shimmer" />
          <span className="bb-photo-loader__ring" />
        </span>
      )}

      {status === 'error' && (
        <span className="bb-photo-fallback" data-photo-fallback="true" aria-hidden="true">
          <svg
            width={compact ? 16 : 28}
            height={compact ? 16 : 28}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 7a2 2 0 1 0-2-2" />
            <path d="M12 7v2l8 5.2a1.4 1.4 0 0 1-.76 2.55H4.76A1.4 1.4 0 0 1 4 14.2L12 9" />
          </svg>
        </span>
      )}

      {activeSrc && status !== 'error' && (
        <img
          ref={imgRef}
          src={activeSrc}
          alt={alt}
          width={compact ? 64 : width}
          height={compact ? 64 : height}
          className={`bb-async-photo__img${imgClass ? ` ${imgClass}` : ''}${status === 'loaded' ? ' is-loaded' : ''}`}
          style={imgStyle}
          loading={resolvedLoading}
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : undefined}
          referrerPolicy="no-referrer"
          onLoad={handleLoad}
          onError={handleError}
        />
      )}
    </span>
  );
}
