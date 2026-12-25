/**
 * Resend Webhook Handler (`POST /api/webhooks/resend`).
 *
 * Verifies Svix HMAC-SHA256 signatures using `RESEND_WEBHOOK_SECRET` and
 * updates outbound email delivery status (`email.sent`, `email.delivered`,
 * `email.bounced`, `email.complained`, `email.delivery_delayed`, `email.opened`,
 * `email.clicked`, `email.failed`) as well as logging inbound emails
 * (`email.received`) when Resend Inbound Receiving is enabled on the domain.
 */

import { store } from '../db/store.js';
import {
  verifyResendWebhookSignature,
  normalizeResendEventStatus,
} from '../services/mailer.js';

function extractPrimaryRecipient(toField) {
  if (Array.isArray(toField)) return String(toField[0] || '').trim().toLowerCase();
  return String(toField || '').trim().toLowerCase();
}

export function handleResendWebhook({ body = {}, rawBody = '', headers = {} } = {}) {
  const secret = String(process.env.RESEND_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return {
      status: 503,
      data: {
        error:
          'Resend webhook receiver is not configured. Set RESEND_WEBHOOK_SECRET in Netlify environment variables.',
      },
    };
  }

  const verification = verifyResendWebhookSignature({
    rawBody: rawBody || JSON.stringify(body || {}),
    headers,
    secret,
  });

  if (!verification.valid) {
    return {
      status: 401,
      data: { error: verification.reason || 'Invalid webhook signature.' },
    };
  }

  const eventType = String(body?.type || '').trim().toLowerCase();
  const data = body?.data && typeof body.data === 'object' ? body.data : {};
  const timestamp = String(body?.created_at || data?.created_at || new Date().toISOString());

  if (!eventType) {
    return { status: 400, data: { error: 'Missing webhook event type.' } };
  }

  // Inbound email received via Resend Receiving (MX / *.resend.app)
  if (eventType === 'email.received') {
    const emailId = String(data.email_id || data.id || '').trim();
    const fromAddr = String(data.from || '').trim();
    const toAddr = extractPrimaryRecipient(data.to);
    const subject = String(data.subject || '(No subject)').trim();

    const existing = emailId ? store.getEmailLogByMessageId(emailId) : null;
    if (existing) {
      return { status: 200, data: { ok: true, duplicate: true, emailLogId: existing.id } };
    }

    const log = store.recordEmailLog({
      messageId: emailId || null,
      direction: 'inbound',
      kind: 'inbound',
      from: fromAddr,
      to: toAddr,
      subject,
      provider: 'resend',
      status: 'received',
      detail: `Inbound email received from ${fromAddr || 'unknown sender'}`,
    });

    return {
      status: 200,
      data: {
        ok: true,
        eventType,
        direction: 'inbound',
        emailLogId: log.id,
      },
    };
  }

  // Outbound email delivery lifecycle event
  const messageId = String(data.email_id || data.id || '').trim();
  const status = normalizeResendEventStatus(eventType);
  if (!messageId || !status) {
    return {
      status: 200,
      data: { ok: true, ignored: true, eventType },
    };
  }

  const bounceMsg =
    data?.bounce?.message ||
    data?.bounce?.type ||
    data?.reason ||
    data?.error?.message ||
    '';
  const detail =
    bounceMsg ||
    (status === 'delivered'
      ? 'Recipient mail server confirmed delivery'
      : status === 'sent'
        ? 'Dispatched by Resend SMTP'
        : `Resend event: ${eventType}`);

  let updated = store.updateEmailLogEvent({
    messageId,
    eventType,
    status,
    detail,
    error: status === 'bounced' || status === 'failed' || status === 'complained' ? bounceMsg || eventType : '',
    timestamp,
  });

  // If webhook arrived for an email sent outside this instance or before log creation, record it cleanly
  if (!updated) {
    const toAddr = extractPrimaryRecipient(data.to);
    const user = toAddr ? store.getUserByEmail(toAddr) : null;
    updated = store.recordEmailLog({
      messageId,
      direction: 'outbound',
      kind: 'twoFactor',
      from: String(data.from || '').trim(),
      to: toAddr,
      subject: String(data.subject || '').trim(),
      provider: 'resend',
      userId: user?.id || '',
      status,
      error: status === 'bounced' || status === 'failed' || status === 'complained' ? bounceMsg || eventType : '',
      detail,
    });
  }

  return {
    status: 200,
    data: {
      ok: true,
      eventType,
      status: updated.status,
      emailLogId: updated.id,
    },
  };
}
