/**
 * Zero-dependency Serverless SMS One-Time Code Service for Netlify Functions & Node.js.
 *
 * Automatically selects the first configured HTTPS SMS API:
 *   1. Twilio   (TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_FROM_NUMBER) — free trial credits
 *   2. Brevo    (BREVO_API_KEY + BREVO_SMS_SENDER)                            — same Brevo account as email
 *   3. Textbelt (TEXTBELT_API_KEY; use "textbelt" for 1 free SMS/day)         — zero-signup free daily SMS
 *   4. Webhook  (SMS_WEBHOOK_URL)                                             — custom relay (n8n / Make / Worker)
 *   5. Preview  (local/dev fallback when no SMS key is set)                   — logs cleanly & returns preview outside prod
 */

const SMS_COPY = {
  en: {
    '2fa_login': "Best Clothing Deals: Your 2-way sign-in code is {code}. Expires in 10 min. Never share this code.",
    '2fa_setup': "Best Clothing Deals: Confirm your 2-way authentication setup with code {code}. Expires in 10 min.",
    magic: "Best Clothing Deals: Your one-time sign-in code is {code}. Expires in 10 min.",
    verify: "Best Clothing Deals: Your phone verification code is {code}. Expires in 10 min.",
  },
  fr: {
    '2fa_login': "Best Clothing Deals : Votre code de connexion à 2 facteurs est {code}. Expire dans 10 min.",
    '2fa_setup': "Best Clothing Deals : Confirmez l'activation 2FA avec le code {code}. Expire dans 10 min.",
    magic: "Best Clothing Deals : Votre code à usage unique est {code}. Expire dans 10 min.",
    verify: "Best Clothing Deals : Votre code de vérification est {code}. Expire dans 10 min.",
  },
  pt: {
    '2fa_login': "Best Clothing Deals: O seu código de acesso 2FA é {code}. Expira em 10 min.",
    '2fa_setup': "Best Clothing Deals: Confirme a ativação 2FA com o código {code}. Expira em 10 min.",
    magic: "Best Clothing Deals: O seu código único de acesso é {code}. Expira em 10 min.",
    verify: "Best Clothing Deals: O seu código de verificação é {code}. Expira em 10 min.",
  },
  it: {
    '2fa_login': "Best Clothing Deals: Il tuo codice di accesso 2FA è {code}. Scade tra 10 min.",
    '2fa_setup': "Best Clothing Deals: Conferma l'attivazione 2FA con il codice {code}. Scade tra 10 min.",
    magic: "Best Clothing Deals: Il tuo codice monouso di accesso è {code}. Scade tra 10 min.",
    verify: "Best Clothing Deals: Il tuo codice di verifica è {code}. Scade tra 10 min.",
  },
};

export function getActiveSmsProvider() {
  const forced = String(process.env.SMS_PROVIDER || '').trim().toLowerCase();
  if (
    forced === 'twilio' &&
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM_NUMBER
  ) {
    return 'twilio';
  }
  if (forced === 'brevo' && process.env.BREVO_API_KEY && process.env.BREVO_SMS_SENDER) {
    return 'brevo';
  }
  if (forced === 'textbelt' && process.env.TEXTBELT_API_KEY) {
    return 'textbelt';
  }
  if (forced === 'webhook' && process.env.SMS_WEBHOOK_URL) {
    return 'webhook';
  }
  if (forced === 'preview') return 'preview';

  if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM_NUMBER
  ) {
    return 'twilio';
  }
  if (process.env.BREVO_API_KEY && process.env.BREVO_SMS_SENDER) {
    return 'brevo';
  }
  if (process.env.TEXTBELT_API_KEY) {
    return 'textbelt';
  }
  if (process.env.SMS_WEBHOOK_URL) {
    return 'webhook';
  }
  return 'preview';
}

async function sendViaTwilio({ to, message }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`, 'utf8').toString('base64');
  const form = new URLSearchParams({
    To: to,
    From: process.env.TWILIO_FROM_NUMBER,
    Body: message,
  });
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Twilio SMS API error (${res.status}): ${detail.slice(0, 180)}`);
  }
  const data = await res.json().catch(() => ({}));
  return { ok: true, provider: 'twilio', messageId: data.sid || null };
}

async function sendViaBrevoSms({ to, message }) {
  const sender = String(process.env.BREVO_SMS_SENDER || 'BestCloth').slice(0, 11);
  const res = await fetch('https://api.brevo.com/v3/transactionalSMS/sms', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      type: 'transactional',
      sender,
      recipient: to.replace(/^\+/, ''),
      content: message,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Brevo SMS API error (${res.status}): ${detail.slice(0, 180)}`);
  }
  const data = await res.json().catch(() => ({}));
  return { ok: true, provider: 'brevo', messageId: data.messageId || null };
}

async function sendViaTextbelt({ to, message }) {
  const res = await fetch('https://textbelt.com/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: to,
      message,
      key: process.env.TEXTBELT_API_KEY,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(`Textbelt SMS error: ${data.error || res.status}`);
  }
  return { ok: true, provider: 'textbelt', messageId: data.textId || null };
}

async function sendViaSmsWebhook({ to, message, meta }) {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.SMS_WEBHOOK_SECRET) {
    headers['X-SMS-Secret'] = process.env.SMS_WEBHOOK_SECRET;
  }
  const res = await fetch(process.env.SMS_WEBHOOK_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ to, message, meta }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`SMS webhook error (${res.status}): ${detail.slice(0, 180)}`);
  }
  return { ok: true, provider: 'webhook', messageId: null };
}

export async function sendSms({ to, message, meta = {} }) {
  const provider = getActiveSmsProvider();
  if (provider === 'twilio') return sendViaTwilio({ to, message });
  if (provider === 'brevo') return sendViaBrevoSms({ to, message });
  if (provider === 'textbelt') return sendViaTextbelt({ to, message });
  if (provider === 'webhook') return sendViaSmsWebhook({ to, message, meta });

  console.log(`[sms:preview] To=${to} | Code=${meta.code || '-'} | Message="${message}"`);
  return {
    ok: true,
    provider: 'preview',
    messageId: `sms-preview-${Date.now().toString(36)}`,
    preview: {
      to,
      code: meta.code || null,
      message,
    },
  };
}

export async function sendAuthSms({ kind = '2fa_login', to, code, lang = 'en' }) {
  const safeLang = ['en', 'fr', 'pt', 'it'].includes(lang) ? lang : 'en';
  const template =
    SMS_COPY[safeLang]?.[kind] ||
    SMS_COPY.en[kind] ||
    SMS_COPY.en['2fa_login'];
  const message = template.replaceAll('{code}', String(code));
  return sendSms({ to, message, meta: { kind, code } });
}
