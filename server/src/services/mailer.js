/**
 * Zero-dependency Free Transactional Mailer for Netlify Functions & Node.js.
 *
 * Automatically picks the first configured free-tier HTTPS email API:
 *   1. Brevo   (BREVO_API_KEY)                       — 300 free emails/day (~9,000/mo), no custom domain required to start
 *   2. Resend  (RESEND_API_KEY)                      — 3,000 free emails/month (100/day)
 *   3. Mailjet (MAILJET_API_KEY + MAILJET_API_SECRET) — 200 free emails/day (6,000/mo)
 *   4. Webhook (MAILER_WEBHOOK_URL)                  — Free relay (Google Apps Script, Cloudflare Worker, Make, n8n)
 *   5. Preview (local/dev fallback when no key set)  — Logs cleanly & returns preview metadata in non-production
 */

const DEFAULT_FROM_EMAIL = 'deals@bestclothingdeals.com';
const DEFAULT_FROM_NAME = "Best Clothing Deals";

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function getActiveMailerProvider() {
  const forced = String(process.env.MAILER_PROVIDER || '').trim().toLowerCase();
  if (forced === 'brevo' && process.env.BREVO_API_KEY) return 'brevo';
  if (forced === 'resend' && process.env.RESEND_API_KEY) return 'resend';
  if (forced === 'mailjet' && process.env.MAILJET_API_KEY && process.env.MAILJET_API_SECRET) {
    return 'mailjet';
  }
  if (forced === 'webhook' && process.env.MAILER_WEBHOOK_URL) return 'webhook';
  if (forced === 'preview') return 'preview';

  if (process.env.BREVO_API_KEY) return 'brevo';
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.MAILJET_API_KEY && process.env.MAILJET_API_SECRET) return 'mailjet';
  if (process.env.MAILER_WEBHOOK_URL) return 'webhook';
  return 'preview';
}

function getSender() {
  return {
    email: String(process.env.MAILER_FROM_EMAIL || DEFAULT_FROM_EMAIL).trim(),
    name: String(process.env.MAILER_FROM_NAME || DEFAULT_FROM_NAME).trim(),
  };
}

async function sendViaBrevo({ to, toName, subject, html, text }) {
  const sender = getSender();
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
  return { ok: true, provider: 'brevo', messageId: data.messageId || null };
}

async function sendViaResend({ to, subject, html, text }) {
  const sender = getSender();
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `${sender.name} <${sender.email}>`,
      to: [to],
      subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Resend API error (${res.status}): ${detail.slice(0, 180)}`);
  }
  const data = await res.json().catch(() => ({}));
  return { ok: true, provider: 'resend', messageId: data.id || null };
}

async function sendViaMailjet({ to, toName, subject, html, text }) {
  const sender = getSender();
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
  };
}

async function sendViaWebhook({ to, toName, subject, html, text, meta }) {
  const sender = getSender();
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
  return { ok: true, provider: 'webhook', messageId: null };
}

export async function sendEmail({ to, toName = '', subject, html, text, meta = {} }) {
  const provider = getActiveMailerProvider();
  if (provider === 'brevo') return sendViaBrevo({ to, toName, subject, html, text });
  if (provider === 'resend') return sendViaResend({ to, toName, subject, html, text });
  if (provider === 'mailjet') return sendViaMailjet({ to, toName, subject, html, text });
  if (provider === 'webhook') return sendViaWebhook({ to, toName, subject, html, text, meta });

  // Local / staging preview fallback (no external API key configured yet)
  console.log(`[mailer:preview] To=${to} | Subject="${subject}" | Code=${meta.code || '-'} | URL=${meta.actionUrl || '-'}`);
  return {
    ok: true,
    provider: 'preview',
    messageId: `preview-${Date.now().toString(36)}`,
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
      subject: "Verify your Best Clothing Deals account",
      heading: 'Confirm your email address',
      intro: 'Thanks for creating a Best Clothing Deals account. Enter the 6-digit code below or click the button to verify your email.',
      cta: 'Verify my account',
      expire: 'This code and link expire in 15 minutes.',
    },
    fr: {
      subject: "Vérifiez votre compte Best Clothing Deals",
      heading: 'Confirmez votre adresse courriel',
      intro: "Merci d'avoir créé un compte Best Clothing Deals. Saisissez le code à 6 chiffres ci-dessous ou cliquez sur le bouton pour confirmer votre courriel.",
      cta: 'Vérifier mon compte',
      expire: 'Ce code et ce lien expirent dans 15 minutes.',
    },
    pt: {
      subject: "Verifique a sua conta Best Clothing Deals",
      heading: 'Confirme o seu endereço de email',
      intro: "Obrigado por criar conta no Best Clothing Deals. Introduza o código de 6 dígitos ou clique no botão para confirmar o seu email.",
      cta: 'Verificar a minha conta',
      expire: 'Este código e link expiram em 15 minutos.',
    },
    it: {
      subject: "Verifica il tuo account Best Clothing Deals",
      heading: 'Conferma il tuo indirizzo email',
      intro: "Grazie per aver creato un account su Best Clothing Deals. Inserisci il codice a 6 cifre o clicca il pulsante per verificare la tua email.",
      cta: 'Verifica il mio account',
      expire: 'Questo codice e il link scadono tra 15 minuti.',
    },
  },
  magic: {
    en: {
      subject: "Your Best Clothing Deals sign-in link",
      heading: 'One-click sign in',
      intro: 'Use the 6-digit code below or click the secure JWT link to sign in without a password.',
      cta: 'Sign in now',
      expire: 'This sign-in link expires in 15 minutes and can only be used once.',
    },
    fr: {
      subject: "Votre lien de connexion Best Clothing Deals",
      heading: 'Connexion en un clic',
      intro: 'Utilisez le code à 6 chiffres ci-dessous ou cliquez sur le lien sécurisé pour vous connecter sans mot de passe.',
      cta: 'Se connecter maintenant',
      expire: "Ce lien expire dans 15 minutes et n'est utilisable qu'une seule fois.",
    },
    pt: {
      subject: "O seu link de acesso Best Clothing Deals",
      heading: 'Iniciar sessão num clique',
      intro: 'Utilize o código de 6 dígitos abaixo ou clique no link seguro para entrar sem palavra-passe.',
      cta: 'Iniciar sessão agora',
      expire: 'Este link expira em 15 minutos e só pode ser usado uma vez.',
    },
    it: {
      subject: "Il tuo link di accesso Best Clothing Deals",
      heading: 'Accesso in un clic',
      intro: 'Usa il codice a 6 cifre qui sotto oppure clicca sul link sicuro per accedere senza password.',
      cta: 'Accedi ora',
      expire: 'Questo link scade tra 15 minuti ed è monouso.',
    },
  },
  reset: {
    en: {
      subject: "Reset your Best Clothing Deals password",
      heading: 'Reset your password',
      intro: 'We received a password reset request for your account. Enter the 6-digit code below or click the button to choose a new password.',
      cta: 'Reset password',
      expire: 'This reset code expires in 15 minutes. Ignore this email if you did not request a reset.',
    },
    fr: {
      subject: "Réinitialisez votre mot de passe Best Clothing Deals",
      heading: 'Réinitialiser votre mot de passe',
      intro: 'Nous avons reçu une demande de réinitialisation de mot de passe. Saisissez le code à 6 chiffres ou cliquez sur le bouton ci-dessous.',
      cta: 'Réinitialiser le mot de passe',
      expire: "Ce code expire dans 15 minutes. Ignorez ce courriel si vous n'êtes pas à l'origine de cette demande.",
    },
    pt: {
      subject: "Redefina a sua palavra-passe Best Clothing Deals",
      heading: 'Redefinir palavra-passe',
      intro: 'Recebemos um pedido de redefinição de palavra-passe. Introduza o código de 6 dígitos ou clique no botão abaixo.',
      cta: 'Redefinir palavra-passe',
      expire: 'Este código expira em 15 minutos. Ignore este email se não fez este pedido.',
    },
    it: {
      subject: "Reimposta la password di Best Clothing Deals",
      heading: 'Reimposta la tua password',
      intro: 'Abbiamo ricevuto una richiesta di reimpostazione password. Inserisci il codice a 6 cifre o clicca sul pulsante qui sotto.',
      cta: 'Reimposta password',
      expire: 'Questo codice scade tra 15 minuti. Ignora questa email se non hai richiesto il ripristino.',
    },
  },
  twoFactor: {
    en: {
      subject: "Your 2-way sign-in code — Best Clothing Deals",
      heading: 'Two-way verification code',
      intro: 'Enter this 6-digit one-time security code in your browser to finish signing in. Never share this code with anyone.',
      cta: '',
      expire: 'This one-time code expires in 10 minutes and locks after 5 incorrect attempts.',
    },
    fr: {
      subject: "Votre code de connexion 2FA — Best Clothing Deals",
      heading: 'Code de vérification à 2 facteurs',
      intro: 'Saisissez ce code de sécurité unique à 6 chiffres dans votre navigateur pour terminer la connexion.',
      cta: '',
      expire: 'Ce code unique expire dans 10 minutes et se verrouille après 5 essais incorrects.',
    },
    pt: {
      subject: "O seu código 2FA — Best Clothing Deals",
      heading: 'Código de verificação em 2 etapas',
      intro: 'Introduza este código único de 6 dígitos no seu navegador para concluir o acesso.',
      cta: '',
      expire: 'Este código expira em 10 minutos e bloqueia após 5 tentativas incorretas.',
    },
    it: {
      subject: "Il tuo codice 2FA — Best Clothing Deals",
      heading: 'Codice di verifica in 2 passaggi',
      intro: 'Inserisci questo codice monouso a 6 cifre nel browser per completare l’accesso.',
      cta: '',
      expire: 'Questo codice scade tra 10 minuti e si blocca dopo 5 tentativi errati.',
    },
  },
};

export async function sendAuthEmail({ kind = 'verify', to, toName = '', code, actionUrl = '', lang = 'en' }) {
  const safeLang = ['en', 'fr', 'pt', 'it'].includes(lang) ? lang : 'en';
  const copy = AUTH_EMAIL_COPY[kind]?.[safeLang] || AUTH_EMAIL_COPY.verify.en;
  const ctaBlock =
    actionUrl && copy.cta
      ? `<div style="margin:0 0 20px;text-align:center;">
        <a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:13px 26px;border-radius:12px;background:#f0c44d;color:#07090d;font-weight:700;font-size:15px;text-decoration:none;">
          ${escapeHtml(copy.cta)}
        </a>
      </div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="${safeLang}">
  <body style="margin:0;padding:24px;background:#07090d;color:#f3f6fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background:#0f131c;border:1px solid rgba(240,196,77,0.35);border-radius:18px;padding:28px;">
      <div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#f0c44d;margin-bottom:8px;">
        BEST CLOTHING DEALS
      </div>
      <h1 style="margin:0 0 12px;font-size:24px;line-height:1.2;color:#f3f6fc;">${escapeHtml(copy.heading)}</h1>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#94a3b8;">${escapeHtml(copy.intro)}</p>
      <div style="margin:0 0 20px;padding:16px;border-radius:12px;background:#05070a;border:1px solid rgba(255,255,255,0.12);text-align:center;">
        <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#94a3b8;margin-bottom:6px;">ONE-TIME CODE</div>
        <div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:0.24em;color:#f0c44d;">${escapeHtml(code)}</div>
      </div>
      ${ctaBlock}
      <p style="margin:0;font-size:12.5px;line-height:1.5;color:#94a3b8;">${escapeHtml(copy.expire)}</p>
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
    meta: { kind, code, actionUrl: actionUrl || null },
  });
}
