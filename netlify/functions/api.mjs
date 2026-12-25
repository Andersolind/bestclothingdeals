import { getStore } from '@netlify/blobs';
import { store } from '../../server/src/db/store.js';
import { handleApiRequest, searchParamsToQuery } from '../../server/src/apiHandler.js';
import { evaluateApiSecurity } from '../../server/src/security.js';

const BLOB_STORE_NAME = 'best-clothing-deals';
const BLOB_STATE_KEY = 'state';
const BLOB_CATALOG_KEY = 'live-catalog';

function getPersistentBlobStore() {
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

export default async function handler(req, context) {
  const url = new URL(req.url, 'https://bestclothingdeals.com');
  const sec = evaluateApiSecurity({
    method: req.method,
    pathname: url.pathname,
    headers: req.headers,
    remoteIp: context?.ip || 'unknown',
    requestOrigin: /^https?:\/\//i.test(req.url || '') ? url.origin : '',
  });

  try {
    if (!sec.allowed) {
      return new Response(JSON.stringify(sec.body), {
        status: sec.status,
        headers: sec.headers,
      });
    }

    if (req.method.toUpperCase() === 'OPTIONS') {
      return new Response(null, { status: 204, headers: sec.headers });
    }

    const parsedBody = await parseJsonBody(req);
    if (!parsedBody.ok) {
      return new Response(JSON.stringify({ error: 'Invalid JSON request body' }), {
        status: 400,
        headers: sec.headers,
      });
    }

    const blobStore = getPersistentBlobStore();
    if (blobStore) {
      try {
        const [savedState, liveCatalog] = await Promise.all([
          blobStore.get(BLOB_STATE_KEY, { type: 'json' }).catch(() => null),
          blobStore.get(BLOB_CATALOG_KEY, { type: 'json' }).catch(() => null),
        ]);
        if (liveCatalog) {
          store.applyLiveCatalog(liveCatalog);
        }
        if (savedState) {
          store.applyState(savedState);
        }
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
      return new Response(null, { status: 204, headers: responseHeaders });
    }

    if (typeof result.rawBody === 'string') {
      return new Response(result.rawBody, {
        status: result.status,
        headers: responseHeaders,
      });
    }

    return new Response(JSON.stringify(result.data), {
      status: result.status,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error('[api] Unhandled error:', err);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: sec.headers,
    });
  }
}
