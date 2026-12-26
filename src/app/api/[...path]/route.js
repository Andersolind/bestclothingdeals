import { NextResponse } from 'next/server';
import { getStore } from '@netlify/blobs';
import { store } from '../../../../server/src/db/store.js';
import { handleApiRequest, searchParamsToQuery } from '../../../../server/src/apiHandler.js';
import { evaluateApiSecurity } from '../../../../server/src/security.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BLOB_STORE_NAME = 'best-clothing-deals';
const BLOB_STATE_KEY = 'state';
const BLOB_CATALOG_KEY = 'live-catalog';

function getPersistentBlobStore() {
  if (!process.env.NETLIFY && !process.env.NETLIFY_LOCAL) return null;
  try {
    return getStore(BLOB_STORE_NAME);
  } catch {
    return null;
  }
}

async function parseJsonBody(req) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return { ok: true, body: {}, rawBody: '' };
  }
  const text = await req.text();
  if (!text || !text.trim()) {
    return { ok: true, body: {}, rawBody: '' };
  }
  try {
    return { ok: true, body: JSON.parse(text), rawBody: text };
  } catch {
    return { ok: false, body: {}, rawBody: text };
  }
}

function getClientIp(req) {
  return (
    req.headers.get('x-nf-client-connection-ip') ||
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    '127.0.0.1'
  );
}

async function handle(req) {
  const url = new URL(req.url, 'http://127.0.0.1');
  const sec = evaluateApiSecurity({
    method: req.method,
    pathname: url.pathname,
    headers: req.headers,
    remoteIp: getClientIp(req),
    requestOrigin: /^https?:\/\//i.test(req.url || '') ? url.origin : '',
  });

  if (!sec.allowed) {
    return new NextResponse(JSON.stringify(sec.body), {
      status: sec.status,
      headers: sec.headers,
    });
  }

  if (req.method.toUpperCase() === 'OPTIONS') {
    return new NextResponse(null, { status: 204, headers: sec.headers });
  }

  const parsedBody = await parseJsonBody(req);
  if (!parsedBody.ok) {
    return new NextResponse(JSON.stringify({ error: 'Invalid JSON request body' }), {
      status: 400,
      headers: sec.headers,
    });
  }

  try {
    const blobStore = getPersistentBlobStore();
    if (blobStore) {
      try {
        const [savedState, liveCatalog] = await Promise.all([
          blobStore.get(BLOB_STATE_KEY, { type: 'json' }).catch(() => null),
          blobStore.get(BLOB_CATALOG_KEY, { type: 'json' }).catch(() => null),
        ]);
        if (liveCatalog) store.applyLiveCatalog(liveCatalog);
        if (savedState) store.applyState(savedState);
      } catch {
        // Fall back to bundled snapshot & in-memory state if Blobs cannot be read
      }
    }

    const result = await handleApiRequest({
      method: req.method,
      pathname: url.pathname,
      query: searchParamsToQuery(url.searchParams),
      body: parsedBody.body,
      rawBody: parsedBody.rawBody || '',
      headers: req.headers,
    });

    if (store.isDirty && blobStore) {
      try {
        await blobStore.setJSON(BLOB_STATE_KEY, store.state);
        store.isDirty = false;
      } catch {
        // Non-fatal fallback
      }
    }

    const responseHeaders = { ...sec.headers, ...(result.headers || {}) };

    if (result.status === 204) {
      return new NextResponse(null, { status: 204, headers: responseHeaders });
    }

    if (typeof result.rawBody === 'string') {
      return new NextResponse(result.rawBody, {
        status: result.status,
        headers: responseHeaders,
      });
    }

    return new NextResponse(JSON.stringify(result.data), {
      status: result.status,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error('[api] Unhandled error:', err);
    return new NextResponse(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: sec.headers,
    });
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
export const HEAD = handle;
