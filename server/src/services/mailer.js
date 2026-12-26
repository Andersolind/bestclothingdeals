/**
 * Zero-dependency Transactional Mailer for Netlify Functions & Node.js.
 *
 * Resend-first for 2-Way Authentication (2FA) on Netlify, with automatic fallbacks:
 *   1. Resend  (RESEND_API_KEY)                      — Primary (3,000 free emails/mo, native Netlify integration)
 *   2. Brevo   (BREVO_API_KEY)                       — 300 free emails/day (~9,000/mo)
 *   3. Mailjet (MAILJET_API_KEY + MAILJET_API_SECRET) — 200 free emails/day (6,000/mo)
 *   4. Webhook (MAILER_WEBHOOK_URL)                  — Custom HTTPS relay (Cloudflare Worker, Make, n8n)
 *   5. Preview (local/dev fallback when no key set)  — Logs cleanly & returns preview metadata in non-production
 */

import crypto from 'node:crypto';

const DEFAULT_FROM_EMAIL = 'deals@bestclothingdeals.com';
const RESEND_SANDBOX_FROM_EMAIL = 'onboarding@resend.dev';
const DEFAULT_FROM_NAME = 'Best Clothing Deals';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function getActiveMailerProvider() {
  const forced = String(process.env.MAILER_PROVIDER || '').trim().toLowerCase();
  if (forced === 'resend' && process.env.RESEND_API_KEY) return 'resend';
  if (forced === 'brevo' && process.env.BREVO_API_KEY) return 'brevo';
  if (forced === 'mailjet' && process.env.MAILJET_API_KEY && process.env.MAILJET_API_SECRET) {
    return 'mailjet';
  }
  if (forced === 'webhook' && process.env.MAILER_WEBHOOK_URL) return 'webhook';
  if (forced === 'preview') return 'preview';

  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.BREVO_API_KEY) return 'brevo';
  if (process.env.MAILJET_API_KEY && process.env.MAILJET_API_SECRET) return 'mailjet';
  if (process.env.MAILER_WEBHOOK_URL) return 'webhook';
  return 'preview';
}

export function getSender(provider = getActiveMailerProvider()) {
  const customResendFrom = String(process.env.RESEND_FROM_EMAIL || '').trim();
  const customMailerFrom = String(process.env.MAILER_FROM_EMAIL || '').trim();
  const customFromName = String(
    process.env.RESEND_FROM_NAME || process.env.MAILER_FROM_NAME || DEFAULT_FROM_NAME
  ).trim();
  const replyTo = String(process.env.MAILER_REPLY_TO || '').trim();

  let email = customMailerFrom || DEFAULT_FROM_EMAIL;
  if (provider === 'resend') {
    email = customResendFrom || customMailerFrom || RESEND_SANDBOX_FROM_EMAIL;
  }

  return {
    email,
    name: customFromName || DEFAULT_FROM_NAME,
    replyTo,
  };
}

export function getMailerStatus() {
  const provider = getActiveMailerProvider();
  const sender = getSender(provider);
  return {
    provider,
    resendConfigured: Boolean(process.env.RESEND_API_KEY),
    senderEmail: sender.email,
    replyTo: sender.replyTo || '',
    usingResendSandboxSender: provider === 'resend' && sender.email.toLowerCase() === RESEND_SANDBOX_FROM_EMAIL,
    webhookSecretConfigured: Boolean(String(process.env.RESEND_WEBHOOK_SECRET || '').trim()),
  };
}

export function normalizeResendEventStatus(eventType = '') {
  const clean = String(eventType || '').trim().toLowerCase().replace(/^email\./, '');
  if (clean === 'sent') return 'sent';
  if (clean === 'delivered') return 'delivered';
  if (clean === 'delivery_delayed') return 'delivery_delayed';
  if (clean === 'bounced') return 'bounced';
  if (clean === 'complained') return 'complained';
  if (clean === 'opened') return 'opened';
  if (clean === 'clicked') return 'clicked';
  if (clean === 'failed') return 'failed';
  if (clean === 'received') return 'received';
  if (clean === 'queued' || clean === 'scheduled') return 'queued';
  return '';
}

function getHeaderValue(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    return String(headers.get(name) || '').trim();
  }
  const lower = name.toLowerCase();
  const val = headers[lower] ?? headers[name];
  if (Array.isArray(val)) return String(val[0] || '').trim();
  return String(val || '').trim();
}

/**
 * Verifies Resend (Svix / Standard Webhooks) HMAC-SHA256 webhook signature.
 * Requires the exact raw UTF-8 request body string.
 */
export function verifyResendWebhookSignature({
  rawBody = '',
  headers = {},
  secret = process.env.RESEND_WEBHOOK_SECRET || '',
  toleranceSeconds = 300,
  nowSeconds = Math.floor(Date.now() / 1000),
} = {}) {
  const cleanSecret = String(secret || '').trim();
  if (!cleanSecret) {
    return { valid: false, reason: 'RESEND_WEBHOOK_SECRET is not configured.' };
  }

  const svixId = getHeaderValue(headers, 'svix-id') || getHeaderValue(headers, 'webhook-id');
  const svixTimestamp =
    getHeaderValue(headers, 'svix-timestamp') || getHeaderValue(headers, 'webhook-timestamp');
  const svixSignature =
    getHeaderValue(headers, 'svix-signature') || getHeaderValue(headers, 'webhook-signature');

  if (!svixId || !svixTimestamp || !svixSignature) {
    return { valid: false, reason: 'Missing Svix webhook signature headers.' };
  }

  const ts = Number.parseInt(svixTimestamp, 10);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > toleranceSeconds) {
    return { valid: false, reason: 'Webhook timestamp outside tolerance window.' };
  }

  const secretRaw = cleanSecret.startsWith('whsec_') ? cleanSecret.slice(6) : cleanSecret;
  let secretBytes;
  try {
    secretBytes = Buffer.from(secretRaw, 'base64');
  } catch {
    return { valid: false, reason: 'Invalid webhook secret format.' };
  }
  if (!secretBytes.length) {
    return { valid: false, reason: 'Empty webhook secret.' };
  }

  const signedContent = `${svixId}.${svixTimestamp}.${String(rawBody || '')}`;
  const expectedSig = crypto
    .createHmac('sha256', secretBytes)
    .update(signedContent, 'utf8')
    .digest('base64');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  const candidates = svixSignature
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    const [version, sigValue] = candidate.split(',', 2);
    if (version !== 'v1' || !sigValue) continue;
    const actualBuf = Buffer.from(sigValue, 'utf8');
    if (actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf)) {
      return { valid: true, svixId, timestamp: ts };
    }
  }

  return { valid: false, reason: 'Invalid Resend webhook signature.' };
}

/**
 * Fetches live delivery status of a Resend email via GET /emails/:id.
 */
export async function fetchResendEmailStatus(messageId) {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const cleanId = String(messageId || '').trim();
  if (!apiKey || !cleanId || cleanId.startsWith('preview-')) {
    return { ok: false, skipped: true, reason: 'Resend API key or Resend messageId unavailable.' };
  }
  const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(cleanId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    let msg = raw.slice(0, 180);
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.message) msg = parsed.message;
    } catch {}
    return { ok: false, statusCode: res.status, reason: msg || `HTTP ${res.status}` };
  }
  const data = await res.json().catch(() => ({}));
  const lastEvent = String(data.last_event || '').trim();
  return {
    ok: true,
    messageId: data.id || cleanId,
    lastEvent,
    status: normalizeResendEventStatus(lastEvent) || 'sent',
    from: data.from || '',
    to: Array.isArray(data.to) ? data.to : [],
    subject: data.subject || '',
    createdAt: data.created_at || null,
  };
}

/**
 * Checks verified sending/receiving domains in Resend via GET /domains.
 * Gracefully reports restricted status if the API key is sending-only.
 */
export async function fetchResendDomains() {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, configured: false, domains: [], reason: 'RESEND_API_KEY is not set.' };
  }
  try {
    const res = await fetch('https://api.resend.com/domains', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      const raw = await res.text().catch(() => '');
      let msg = raw.slice(0, 180);
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.message) msg = parsed.message;
      } catch {}
      const restricted = res.status === 401 || res.status === 403;
      return {
        ok: false,
        configured: true,
        restricted,
        domains: [],
        reason: restricted
          ? 'API key is sending-only (full-access key needed to list domains, or check Resend Dashboard → Domains).'
          : msg || `Resend domains check failed (${res.status})`,
      };
    }
    const payload = await res.json().catch(() => ({}));
    const list = Array.isArray(payload?.data) ? payload.data : [];
    return {
      ok: true,
      configured: true,
      restricted: false,
      domains: list.map((d) => ({
        id: d.id || '',
        name: d.name || '',
        status: d.status || 'unknown',
        region: d.region || '',
        capabilities: d.capabilities || null,
        createdAt: d.created_at || null,
      })),
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      restricted: false,
      domains: [],
      reason: err.message || 'Unable to reach Resend domains API.',
    };
  }
}

async function sendViaResend({ to, subject, html, text, meta = {} }) {
  const sender = getSender('resend');
  const flowTag = String(meta?.kind || 'auth')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 48) || 'auth';
  const idempotencyKey =
    String(meta?.idempotencyKey || '').trim() ||
    `bcd-${flowTag}-${crypto.randomBytes(8).toString('hex')}`;

  const payload = {
    from: `${sender.name} <${sender.email}>`,
    to: [to],
    subject,
    html,
    text,
    tags: [
      { name: 'app', value: 'best-clothing-deals' },
      { name: 'flow', value: flowTag },
    ],
  };
  if (sender.replyTo) {
    payload.reply_to = sender.replyTo;
  }
  if (meta?.headers && typeof meta.headers === 'object' && Object.keys(meta.headers).length) {
    payload.headers = meta.headers;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const rawDetail = await res.text().catch(() => '');
    let message = rawDetail.slice(0, 180);
    try {
      const parsed = JSON.parse(rawDetail);
      if (parsed?.message) message = parsed.message;
    } catch {}
    if (res.status === 403 && /domain|verify|testing emails/i.test(message)) {
      throw new Error(
        `Resend sender not verified (${message}). Verify your domain in Resend or set RESEND_FROM_EMAIL=onboarding@resend.dev in Netlify.`
      );
    }
    throw new Error(`Resend API error (${res.status}): ${message}`);
  }
  const data = await res.json().catch(() => ({}));
  return { ok: true, provider: 'resend', messageId: data.id || null, from: sender.email, subject };
}

async function sendViaBrevo({ to, toName, subject, html, text }) {
  const sender = getSender('brevo');
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { email: sender.email, name: sender.name },
      to: [{ email: to, ...(toName ? { name: toName } : {}) }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Brevo API error (${res.status}): ${detail.slice(0, 180)}`);
  }
  const data = await res.json().catch(() => ({}));
  return { ok: true, provider: 'brevo', messageId: data.messageId || null, from: sender.email, subject };
}

async function sendViaMailjet({ to, toName, subject, html, text }) {
  const sender = getSender('mailjet');
  const basic = Buffer.from(
    `${process.env.MAILJET_API_KEY}:${process.env.MAILJET_API_SECRET}`,
    'utf8'
  ).toString('base64');
  const res = await fetch('https://api.mailjet.com/v3.1/send', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      Messages: [
        {
          From: { Email: sender.email, Name: sender.name },
          To: [{ Email: to, ...(toName ? { Name: toName } : {}) }],
          Subject: subject,
          TextPart: text,
          HTMLPart: html,
        },
      ],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Mailjet API error (${res.status}): ${detail.slice(0, 180)}`);
  }
  const data = await res.json().catch(() => ({}));
  return {
    ok: true,
    provider: 'mailjet',
    messageId: data?.Messages?.[0]?.To?.[0]?.MessageID || null,
    from: sender.email,
    subject,
  };
}

async function sendViaWebhook({ to, toName, subject, html, text, meta }) {
  const sender = getSender('webhook');
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.MAILER_WEBHOOK_SECRET) {
    headers['X-Mailer-Secret'] = process.env.MAILER_WEBHOOK_SECRET;
  }
  const res = await fetch(process.env.MAILER_WEBHOOK_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ from: sender, to, toName, subject, html, text, meta }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Mailer webhook error (${res.status}): ${detail.slice(0, 180)}`);
  }
  return { ok: true, provider: 'webhook', messageId: null, from: sender.email, subject };
}

export async function sendEmail({ to, toName = '', subject, html, text, meta = {} }) {
  const provider = getActiveMailerProvider();
  if (provider === 'resend') return sendViaResend({ to, toName, subject, html, text, meta });
  if (provider === 'brevo') return sendViaBrevo({ to, toName, subject, html, text });
  if (provider === 'mailjet') return sendViaMailjet({ to, toName, subject, html, text });
  if (provider === 'webhook') return sendViaWebhook({ to, toName, subject, html, text, meta });

  const sender = getSender('preview');
  // Local / staging preview fallback (no external API key configured yet)
  console.log(
    `[mailer:preview] To=${to} | Subject="${subject}" | Code=${meta.code || '-'} | URL=${meta.actionUrl || '-'}`
  );
  return {
    ok: true,
    provider: 'preview',
    messageId: `preview-${Date.now().toString(36)}`,
    from: sender.email,
    subject,
    preview: {
      to,
      subject,
      code: meta.code || null,
      actionUrl: meta.actionUrl || null,
    },
  };
}

const AUTH_EMAIL_COPY = {
  verify: {
    en: {
      subject: 'Verify your Best Clothing Deals account',
      heading: 'Confirm your email address',
      intro:
        'Thanks for creating a Best Clothing Deals account. Enter the 6-digit code below or click the button to verify your email.',
      cta: 'Verify my account',
      expire: 'This code and link expire in 15 minutes.',
    },
    fr: {
      subject: 'Vérifiez votre compte Best Clothing Deals',
      heading: 'Confirmez votre adresse courriel',
      intro:
        "Merci d'avoir créé un compte Best Clothing Deals. Saisissez le code à 6 chiffres ci-dessous ou cliquez sur le bouton pour confirmer votre courriel.",
      cta: 'Vérifier mon compte',
      expire: 'Ce code et ce lien expirent dans 15 minutes.',
    },
    pt: {
      subject: 'Verifique a sua conta Best Clothing Deals',
      heading: 'Confirme o seu endereço de email',
      intro:
        'Obrigado por criar conta no Best Clothing Deals. Introduza o código de 6 dígitos ou clique no botão para confirmar o seu email.',
      cta: 'Verificar a minha conta',
      expire: 'Este código e link expiram em 15 minutos.',
    },
    it: {
      subject: 'Verifica il tuo account Best Clothing Deals',
      heading: 'Conferma il tuo indirizzo email',
      intro:
        'Grazie per aver creato un account su Best Clothing Deals. Inserisci il codice a 6 cifre o clicca il pulsante per verificare la tua email.',
      cta: 'Verifica il mio account',
      expire: 'Questo codice e il link scadono tra 15 minuti.',
    },
  },
  magic: {
    en: {
      subject: 'Your Best Clothing Deals sign-in link',
      heading: 'Sign in with one click',
      intro:
        'Use the 6-digit code below or click the button to sign in without a password.',
      cta: 'Sign in now',
      expire: 'This sign-in link expires in 15 minutes and can only be used once.',
    },
    fr: {
      subject: 'Votre lien de connexion Best Clothing Deals',
      heading: 'Connexion en un clic',
      intro:
        'Utilisez le code à 6 chiffres ci-dessous ou cliquez sur le lien sécurisé pour vous connecter sans mot de passe.',
      cta: 'Se connecter maintenant',
      expire: "Ce lien expire dans 15 minutes et n'est utilisable qu'une seule fois.",
    },
    pt: {
      subject: 'O seu link de acesso Best Clothing Deals',
      heading: 'Iniciar sessão num clique',
      intro:
        'Utilize o código de 6 dígitos abaixo ou clique no link seguro para entrar sem palavra-passe.',
      cta: 'Iniciar sessão agora',
      expire: 'Este link expira em 15 minutos e só pode ser usado uma vez.',
    },
    it: {
      subject: 'Il tuo link di accesso Best Clothing Deals',
      heading: 'Accesso in un clic',
      intro:
        'Usa il codice a 6 cifre qui sotto oppure clicca sul link sicuro per accedere senza password.',
      cta: 'Accedi ora',
      expire: 'Questo link scade tra 15 minuti ed è monouso.',
    },
  },
  reset: {
    en: {
      subject: 'Reset your Best Clothing Deals password',
      heading: 'Reset your password',
      intro:
        'We received a password reset request for your account. Enter the 6-digit code below or click the button to choose a new password.',
      cta: 'Reset password',
      expire: 'This reset code expires in 15 minutes. Ignore this email if you did not request a reset.',
    },
    fr: {
      subject: 'Réinitialisez votre mot de passe Best Clothing Deals',
      heading: 'Réinitialiser votre mot de passe',
      intro:
        'Nous avons reçu une demande de réinitialisation de mot de passe. Saisissez le code à 6 chiffres ou cliquez sur le bouton ci-dessous.',
      cta: 'Réinitialiser le mot de passe',
      expire:
        "Ce code expire dans 15 minutes. Ignorez ce courriel si vous n'êtes pas à l'origine de cette demande.",
    },
    pt: {
      subject: 'Redefina a sua palavra-passe Best Clothing Deals',
      heading: 'Redefinir palavra-passe',
      intro:
        'Recebemos um pedido de redefinição de palavra-passe. Introduza o código de 6 dígitos ou clique no botão abaixo.',
      cta: 'Redefinir palavra-passe',
      expire: 'Este código expira em 15 minutos. Ignore este email se não fez este pedido.',
    },
    it: {
      subject: 'Reimposta la password di Best Clothing Deals',
      heading: 'Reimposta la tua password',
      intro:
        'Abbiamo ricevuto una richiesta di reimpostazione password. Inserisci il codice a 6 cifre o clicca sul pulsante qui sotto.',
      cta: 'Reimposta password',
      expire: 'Questo codice scade tra 15 minuti. Ignora questa email se non hai richiesto il ripristino.',
    },
  },
  twoFactor: {
    en: {
      subject: 'Your sign-in code — Best Clothing Deals',
      heading: 'Your verification code',
      intro:
        'Enter this 6-digit code in your browser—or click the button below—to finish signing in. Never share this code with anyone.',
      cta: 'Approve sign-in',
      expire: 'This code and link expire in 10 minutes.',
    },
    fr: {
      subject: 'Votre code de connexion — Best Clothing Deals',
      heading: 'Votre code de vérification',
      intro:
        'Saisissez ce code à 6 chiffres dans votre navigateur — ou cliquez sur le bouton ci-dessous — pour vous connecter.',
      cta: 'Approuver la connexion',
      expire: 'Ce code et ce lien expirent dans 10 minutes.',
    },
    pt: {
      subject: 'O seu código 2FA — Best Clothing Deals',
      heading: 'Código de verificação em 2 etapas',
      intro:
        'Introduza este código único de 6 dígitos no seu navegador — ou clique no botão seguro abaixo — para concluir o acesso.',
      cta: 'Aprovar início de sessão',
      expire: 'Este código e link expiram em 10 minutos e bloqueiam após 5 tentativas incorretas.',
    },
    it: {
      subject: 'Il tuo codice 2FA — Best Clothing Deals',
      heading: 'Codice di verifica in 2 passaggi',
      intro:
        'Inserisci questo codice monouso a 6 cifre nel browser — oppure clicca il pulsante sicuro qui sotto — per completare l’accesso.',
      cta: 'Approva accesso',
      expire: 'Questo codice e link scadono tra 10 minuti e si bloccano dopo 5 tentativi errati.',
    },
  },
  test: {
    en: {
      subject: '2-Way Email Delivery Test — Best Clothing Deals',
      heading: 'Confirm email sending & receiving',
      intro:
        'This diagnostic test email was sent from your Best Clothing Deals Admin Dashboard. Enter the 6-digit code in the Admin panel or click the button below to confirm round-trip delivery.',
      cta: 'Confirm email received',
      expire: 'If you have Resend Inbound configured, replying to this email will also log an inbound receipt event. Expires in 15 minutes.',
    },
    fr: {
      subject: 'Test d’envoi et de réception 2FA — Best Clothing Deals',
      heading: 'Confirmer l’envoi et la réception courriel',
      intro:
        'Ce courriel de diagnostic a été envoyé depuis le tableau de bord Admin. Saisissez le code à 6 chiffres ou cliquez sur le bouton ci-dessous pour confirmer la réception.',
      cta: 'Confirmer la réception',
      expire: 'Si la réception entrante Resend est configurée, répondre à ce courriel enregistrera aussi un événement entrant. Expire dans 15 minutes.',
    },
    pt: {
      subject: 'Teste de envio e receção 2FA — Best Clothing Deals',
      heading: 'Confirmar envio e receção de email',
      intro:
        'Este email de diagnóstico foi enviado do painel Admin. Introduza o código de 6 dígitos ou clique no botão abaixo para confirmar a receção.',
      cta: 'Confirmar email recebido',
      expire: 'Expira em 15 minutos.',
    },
    it: {
      subject: 'Test invio e ricezione 2FA — Best Clothing Deals',
      heading: 'Conferma invio e ricezione email',
      intro:
        'Questa email di diagnostica è stata inviata dalla dashboard Admin. Inserisci il codice a 6 cifre o clicca il pulsante qui sotto per confermare la ricezione.',
      cta: 'Conferma ricezione email',
      expire: 'Scade tra 15 minuti.',
    },
  },
};

export async function sendAuthEmail({
  kind = 'verify',
  to,
  toName = '',
  code,
  actionUrl = '',
  lang = 'en',
  idempotencyKey = '',
}) {
  const safeLang = ['en', 'fr', 'pt', 'it'].includes(lang) ? lang : 'en';
  const copy = AUTH_EMAIL_COPY[kind]?.[safeLang] || AUTH_EMAIL_COPY.verify.en;
  const ctaBlock =
    actionUrl && copy.cta
      ? `<div style="margin:0 0 20px;text-align:center;">
        <a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:13px 26px;border-radius:0;background:#000000;color:#ffffff;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;">
          ${escapeHtml(copy.cta)}
        </a>
      </div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="${safeLang}">
  <body style="margin:0;padding:24px 14px;background:#f5f5f5;color:#000000;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #000000;border-radius:0;overflow:hidden;">
      <div style="padding:12px 24px;background:#000000;color:#ffffff;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">
        <span style="display:inline-block;background:#ffffff;color:#000000;padding:2px 6px;font-weight:800;margin-right:8px;">B</span>BEST CLOTHING DEALS <span style="color:#c80000;">■</span>
      </div>
      <div style="padding:28px 24px;">
        <h1 style="margin:0 0 12px;font-size:24px;font-weight:800;letter-spacing:-0.02em;line-height:1.2;color:#000000;">${escapeHtml(copy.heading)}</h1>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#525252;">${escapeHtml(copy.intro)}</p>
        <div style="margin:0 0 20px;padding:18px 16px;border-radius:0;background:#f7f7f7;border:1px solid #000000;text-align:center;">
          <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#525252;margin-bottom:6px;">ONE-TIME CODE</div>
          <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:0.24em;color:#000000;">${escapeHtml(code)}</div>
        </div>
        ${ctaBlock}
        <p style="margin:0;font-size:12.5px;line-height:1.5;color:#525252;">${escapeHtml(copy.expire)}</p>
      </div>
    </div>
  </body>
</html>`;

  const text = actionUrl
    ? `${copy.heading}\n\n${copy.intro}\n\nCode: ${code}\nLink: ${actionUrl}\n\n${copy.expire}`
    : `${copy.heading}\n\n${copy.intro}\n\nCode: ${code}\n\n${copy.expire}`;

  return sendEmail({
    to,
    toName,
    subject: copy.subject,
    html,
    text,
    meta: { kind, code, actionUrl: actionUrl || null, idempotencyKey },
  });
}
