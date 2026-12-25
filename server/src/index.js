import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { handleApiRequest } from './apiHandler.js';
import { evaluateApiSecurity, PAGE_SECURITY_HEADERS } from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3001);

app.disable('x-powered-by');
app.use(
  express.json({
    limit: '64kb',
    verify: (req, _res, buf) => {
      req.rawBody = buf ? buf.toString('utf8') : '';
    },
  })
);

// Apply baseline security headers to all non-API responses
app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) {
    for (const [k, v] of Object.entries(PAGE_SECURITY_HEADERS)) {
      res.setHeader(k, v);
    }
  }
  next();
});

app.use('/api', async (req, res) => {
  const sec = evaluateApiSecurity({
    method: req.method,
    pathname: req.path,
    headers: req.headers,
    remoteIp: req.socket?.remoteAddress || '127.0.0.1',
  });

  for (const [k, v] of Object.entries(sec.headers)) {
    res.setHeader(k, v);
  }

  if (!sec.allowed) {
    return res.status(sec.status).json(sec.body);
  }

  if (req.method.toUpperCase() === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    const result = await handleApiRequest({
      method: req.method,
      pathname: req.path,
      query: req.query,
      body: req.body,
      rawBody: req.rawBody || '',
      headers: req.headers,
    });
    if (result.headers) {
      for (const [k, v] of Object.entries(result.headers)) {
        res.setHeader(k, v);
      }
    }
    if (result.status === 204) {
      return res.status(204).end();
    }
    if (typeof result.rawBody === 'string') {
      return res.status(result.status).send(result.rawBody);
    }
    return res.status(result.status).json(result.data);
  } catch (err) {
    console.error('[api] Unhandled error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Serve built Vue client + build-time prerendered SEO HTML shells when present
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  // Permanent 301 canonical redirects for trailing slashes, .html suffixes, and uppercase locales
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/assets') || req.path.startsWith('/images')) {
      return next();
    }
    let nextPath = req.path;
    let changed = false;
    if (nextPath !== '/index.html' && nextPath.endsWith('.html')) {
      nextPath = nextPath.slice(0, -5) || '/';
      changed = true;
    }
    if (nextPath.length > 1 && nextPath.endsWith('/')) {
      nextPath = nextPath.replace(/\/+$/, '') || '/';
      changed = true;
    }
    const locMatch = /^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/|$)/i.exec(nextPath);
    if (locMatch && locMatch[1] !== locMatch[1].toLowerCase()) {
      nextPath = `/${locMatch[1].toLowerCase()}${nextPath.slice(locMatch[1].length + 1)}`;
      changed = true;
    }
    if (changed) {
      const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
      return res.redirect(301, `${nextPath}${qs}`);
    }
    return next();
  });

  app.use(express.static(clientDist, { redirect: false, index: false }));
  app.get('/', (_req, res) => {
    res.redirect(301, '/en-ca');
  });
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    const clean = req.path.replace(/\/+$/, '');
    if (clean && clean !== '/') {
      const flatHtml = path.resolve(clientDist, `.${clean}.html`);
      if (flatHtml.startsWith(`${clientDist}${path.sep}`) && fs.existsSync(flatHtml)) {
        return res.sendFile(flatHtml);
      }
      const dirIndex = path.resolve(clientDist, `.${clean}`, 'index.html');
      if (dirIndex.startsWith(`${clientDist}${path.sep}`) && fs.existsSync(dirIndex)) {
        return res.sendFile(dirIndex);
      }
    }
    return res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Best Clothing Deals API listening on http://localhost:${PORT}`);
});
