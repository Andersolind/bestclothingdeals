import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  signJwt,
  verifyJwt,
  hashPassword,
  verifyPassword,
  normalizePhoneNumber,
  maskEmail,
  maskPhone,
} from '../server/src/services/jwtAuth.js';
import {
  getActiveMailerProvider,
  getMailerStatus,
  sendAuthEmail,
  verifyResendWebhookSignature,
} from '../server/src/services/mailer.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const TEST_WEBHOOK_SECRET =
  process.env.RESEND_WEBHOOK_SECRET || 'whsec_dGVzdC1yZXNlbmQtd2ViaG9vay1zZWNyZXQtMzJieXRl';

function signSvixHeaders(rawBody, secret = TEST_WEBHOOK_SECRET) {
  const svixId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const svixTimestamp = String(Math.floor(Date.now() / 1000));
  const rawSecret = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  const sig = crypto
    .createHmac('sha256', Buffer.from(rawSecret, 'base64'))
    .update(`${svixId}.${svixTimestamp}.${rawBody}`, 'utf8')
    .digest('base64');
  return {
    'svix-id': svixId,
    'svix-timestamp': svixTimestamp,
    'svix-signature': `v1,${sig}`,
  };
}

function randomNaPhone() {
  const suffix = String(Math.floor(1000000 + Math.random() * 8999999));
  return `+1905${suffix}`;
}

test.describe('JWT Sign-In Portal, 2-Way Auth (Email/SMS), Netlify API & Free Mailer', () => {
  test('HS256 JWT signing/verification enforces signature, 2FA purpose isolation, phone E.164 normalization, and scrypt hashing', () => {
    const secret = 'unit-test-jwt-secret-at-least-32-chars-long';
    const sessionToken = signJwt({ sub: 'usr-1', email: 'a@example.ca', purpose: 'session' }, { secret });
    const ok = verifyJwt(sessionToken, { expectedPurpose: 'session', secret });
    expect(ok.valid).toBe(true);
    expect(ok.payload.sub).toBe('usr-1');

    // Purpose confusion is blocked (verify & 2fa_challenge tokens cannot act as session)
    const verifyToken = signJwt({ sub: 'usr-1', email: 'a@example.ca', purpose: 'verify' }, { secret });
    expect(verifyJwt(verifyToken, { expectedPurpose: 'session', secret }).valid).toBe(false);

    const challengeToken = signJwt({ sub: 'usr-1', channel: 'sms', purpose: '2fa_challenge' }, { secret });
    expect(verifyJwt(challengeToken, { expectedPurpose: 'session', secret }).valid).toBe(false);
    expect(verifyJwt(challengeToken, { expectedPurpose: '2fa_challenge', secret }).valid).toBe(true);

    // Tampered token signature is rejected
    const tampered = `${sessionToken.slice(0, -4)}AAAA`;
    expect(verifyJwt(tampered, { expectedPurpose: 'session', secret }).valid).toBe(false);

    // Phone normalization & destination masking
    expect(normalizePhoneNumber('(905) 555-0199')).toBe('+19055550199');
    expect(normalizePhoneNumber('+44 7700 900123')).toBe('+447700900123');
    expect(normalizePhoneNumber('12345')).toBe('');
    expect(maskPhone('+19055550199')).toBe('+1 ••• ••• 0199');
    expect(maskEmail('alex.shopper@example.ca')).toBe('al***@example.ca');

    // Password hashing uses unique random salts and constant-time comparison
    const h1 = hashPassword('ClothingDeals2026!');
    const h2 = hashPassword('ClothingDeals2026!');
    expect(h1).not.toBe(h2);
    expect(verifyPassword('ClothingDeals2026!', h1)).toBe(true);
    expect(verifyPassword('WrongPassword!', h1)).toBe(false);
  });

  test('Resend mailer is prioritized #1, sends 2FA OTP + approval link payloads, and handles Netlify Function 2-way auth end-to-end', async () => {
    const prevEnv = {
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
      BREVO_API_KEY: process.env.BREVO_API_KEY,
      MAILER_PROVIDER: process.env.MAILER_PROVIDER,
      MAILER_FROM_EMAIL: process.env.MAILER_FROM_EMAIL,
    };
    const origFetch = globalThis.fetch;

    try {
      // 1. Resend wins over Brevo when both keys exist, and defaults to onboarding@resend.dev if no custom sender is set
      process.env.RESEND_API_KEY = 're_test_123456789';
      process.env.BREVO_API_KEY = 'xkeysib_fallback';
      delete process.env.RESEND_FROM_EMAIL;
      delete process.env.MAILER_FROM_EMAIL;
      delete process.env.MAILER_PROVIDER;

      expect(getActiveMailerProvider()).toBe('resend');
      const statusDefault = getMailerStatus();
      expect(statusDefault.provider).toBe('resend');
      expect(statusDefault.resendConfigured).toBe(true);
      expect(statusDefault.senderEmail).toBe('onboarding@resend.dev');
      expect(statusDefault.usingResendSandboxSender).toBe(true);

      // 2. Custom RESEND_FROM_EMAIL + exact Resend API v1 request body & headers
      process.env.RESEND_FROM_EMAIL = 'auth@bestclothingdeals.com';
      const captured = [];
      globalThis.fetch = async (url, init) => {
        captured.push({ url: String(url), init, body: JSON.parse(init.body) });
        return new Response(JSON.stringify({ id: 're_msg_2fa_001' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      const sendRes = await sendAuthEmail({
        kind: 'twoFactor',
        to: 'buyer@example.ca',
        toName: 'Buyer',
        code: '654321',
        actionUrl: 'https://bestclothingdeals.com/en-ca/signin?mode=2fa&token=abc.def.ghi',
        lang: 'en',
        idempotencyKey: '2fa-unit-nonce',
      });
      expect(sendRes.ok).toBe(true);
      expect(sendRes.provider).toBe('resend');
      expect(sendRes.messageId).toBe('re_msg_2fa_001');
      expect(captured.length).toBe(1);
      expect(captured[0].url).toBe('https://api.resend.com/emails');
      expect(captured[0].init.headers.Authorization).toBe('Bearer re_test_123456789');
      expect(captured[0].init.headers['Idempotency-Key']).toBe('2fa-unit-nonce');
      expect(captured[0].body.from).toBe('Best Clothing Deals <auth@bestclothingdeals.com>');
      expect(captured[0].body.to).toEqual(['buyer@example.ca']);
      expect(captured[0].body.html).toContain('654321');
      expect(captured[0].body.html).toContain('Approve sign-in');
      expect(captured[0].body.html).toContain('mode=2fa&amp;token=abc.def.ghi');
      expect(captured[0].body.tags).toEqual([
        { name: 'app', value: 'best-clothing-deals' },
        { name: 'flow', value: 'twoFactor' },
      ]);

      // 3. Helpful 403 domain verification guidance from Resend
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({ message: 'You can only send testing emails to your own email address; verify a domain.' }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        );
      await expect(
        sendAuthEmail({ kind: 'twoFactor', to: 'other@example.ca', code: '111222', lang: 'en' })
      ).rejects.toThrow(/RESEND_FROM_EMAIL=onboarding@resend\.dev/i);

      // 4. Netlify Function handler executes 2-way register + Resend delivery + one-click approval link + replay lock in native Node ESM
      const nfScript = `
        import netlifyApiHandler from './netlify/functions/api.mjs';
        process.env.RESEND_API_KEY = 're_test_nf_987654';
        process.env.RESEND_FROM_EMAIL = 'auth@bestclothingdeals.com';
        process.env.JWT_SECRET = 'netlify-function-test-jwt-secret-32-chars-min';
        let lastResendBody = null;
        let failNextSend = false;
        globalThis.fetch = async (_url, init) => {
          if (failNextSend) {
            return new Response(JSON.stringify({ message: 'Resend upstream failure' }), { status: 500 });
          }
          lastResendBody = JSON.parse(init.body);
          return new Response(JSON.stringify({ id: 're_msg_nf_002' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        };
        const nfEmail = 'nf-resend-' + Date.now() + '@example.ca';
        const baseHeaders = {
          host: 'best-clothing-deals.netlify.app',
          origin: 'https://best-clothing-deals.netlify.app',
          referer: 'https://best-clothing-deals.netlify.app/en-ca/signin',
          'sec-fetch-site': 'same-origin',
          'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0',
          'content-type': 'application/json',
        };
        // A. Rollback check: if Resend fails during 2FA registration, user is NOT left half-created
        failNextSend = true;
        const failRes = await netlifyApiHandler(
          new Request('https://best-clothing-deals.netlify.app/api/auth/register', {
            method: 'POST',
            headers: baseHeaders,
            body: JSON.stringify({
              name: 'Rollback User',
              email: nfEmail,
              password: 'ResendPassword1!',
              twoFactorEnabled: true,
              twoFactorChannel: 'email',
              locale: 'en-ca',
            }),
          }),
          { ip: '198.51.100.42' }
        );
        // B. Retrying registration after Resend recovers succeeds cleanly (201)
        failNextSend = false;
        const regRes = await netlifyApiHandler(
          new Request('https://best-clothing-deals.netlify.app/api/auth/register', {
            method: 'POST',
            headers: baseHeaders,
            body: JSON.stringify({
              name: 'Netlify Resend User',
              email: nfEmail,
              password: 'ResendPassword1!',
              twoFactorEnabled: true,
              twoFactorChannel: 'email',
              locale: 'en-ca',
            }),
          }),
          { ip: '198.51.100.42' }
        );
        const regBody = await regRes.json();
        const tokenMatch = /mode=2fa&token=([^\\s]+)/.exec(lastResendBody?.text || '');
        const approveToken = tokenMatch ? decodeURIComponent(tokenMatch[1]) : '';
        const approveRes = await netlifyApiHandler(
          new Request('https://best-clothing-deals.netlify.app/api/auth/2fa/verify', {
            method: 'POST',
            headers: baseHeaders,
            body: JSON.stringify({ token: approveToken }),
          }),
          { ip: '198.51.100.42' }
        );
        const approveBody = await approveRes.json();
        const replayRes = await netlifyApiHandler(
          new Request('https://best-clothing-deals.netlify.app/api/auth/2fa/verify', {
            method: 'POST',
            headers: baseHeaders,
            body: JSON.stringify({ token: approveToken }),
          }),
          { ip: '198.51.100.42' }
        );
        console.log(JSON.stringify({
          failStatus: failRes.status,
          regStatus: regRes.status,
          regCookie: regRes.headers.get('set-cookie'),
          regRequires2fa: regBody.requiresTwoFactor,
          regHasDevPreview: Boolean(regBody.devPreview),
          deliveryProvider: regBody.deliveryProvider,
          resendTo: lastResendBody?.to,
          hasApproveToken: Boolean(approveToken),
          approveStatus: approveRes.status,
          approveCookie: approveRes.headers.get('set-cookie'),
          approveVerified: approveBody.user?.verified,
          approve2fa: approveBody.user?.twoFactorEnabled,
          replayStatus: replayRes.status,
        }));
      `;
      const rawOut = execFileSync(process.execPath, ['--input-type=module', '-e', nfScript], {
        encoding: 'utf8',
        env: { ...process.env, NETLIFY: 'true' },
      });
      const nf = JSON.parse(rawOut.trim().split('\n').pop());
      expect(nf.failStatus).toBe(502);
      expect(nf.regStatus).toBe(201);
      expect(nf.regCookie).toBeNull();
      expect(nf.regRequires2fa).toBe(true);
      expect(nf.regHasDevPreview).toBe(false);
      expect(nf.deliveryProvider).toBe('resend');
      expect(nf.hasApproveToken).toBe(true);
      expect(nf.approveStatus).toBe(200);
      expect(nf.approveCookie).toContain('bcd_session=');
      expect(nf.approveVerified).toBe(true);
      expect(nf.approve2fa).toBe(true);
      expect(nf.replayStatus).toBe(400);
    } finally {
      globalThis.fetch = origFetch;
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  test('API enforces email confirmation on register, HttpOnly JWT cookie, Bearer auth, password reset, and magic link', async ({ request }) => {
    const email = `shopper-${Date.now()}@example.ca`;

    // 1. Register (even with twoFactorEnabled: false for future logins) ALWAYS requires initial 2-way email confirmation before issuing a session cookie
    const regRes = await request.post('/api/auth/register', {
      data: {
        name: 'Alex Shopper',
        email,
        password: 'WardrobePassword1!',
        twoFactorEnabled: false,
        locale: 'en-ca',
      },
    });
    expect(regRes.status()).toBe(201);
    expect(regRes.headers()['set-cookie']).toBeUndefined();

    const regData = await regRes.json();
    expect(regData.ok).toBe(true);
    expect(regData.requiresTwoFactor).toBe(true);
    expect(regData.requiresEmailConfirmation).toBe(true);
    expect(regData.challengeToken).toBeTruthy();
    expect(regData.devPreview?.code).toMatch(/^\d{6}$/);

    // 2. Confirm signup via 6-digit code -> sets HttpOnly JWT cookie & marks verified
    const verRes = await request.post('/api/auth/2fa/verify', {
      data: { challengeToken: regData.challengeToken, code: regData.devPreview.code },
    });
    expect(verRes.status()).toBe(200);
    const setCookie = verRes.headers()['set-cookie'] || '';
    expect(setCookie).toContain('bcd_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');

    const verData = await verRes.json();
    expect(verData.user.email).toBe(email);
    expect(verData.user.verified).toBe(true);
    expect(verData.user.passwordHash).toBeUndefined();
    expect(verData.token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);

    // Reusing a consumed 6-digit code is rejected
    const reuseRes = await request.post('/api/auth/2fa/verify', {
      data: { challengeToken: regData.challengeToken, code: regData.devPreview.code },
    });
    expect(reuseRes.status()).toBe(400);

    // 3. GET /api/auth/me works via Bearer JWT header
    const meBearer = await request.get('/api/auth/me', {
      headers: { Authorization: `Bearer ${verData.token}` },
    });
    expect(meBearer.status()).toBe(200);
    const meData = await meBearer.json();
    expect(meData.authenticated).toBe(true);
    expect(meData.user.email).toBe(email);
    expect(meData.user.verified).toBe(true);

    // 4. Wrong password is rejected with 401; correct password succeeds directly (twoFactorEnabled was false & email already verified)
    const badLogin = await request.post('/api/auth/login', {
      data: { email, password: 'WrongPassword!' },
    });
    expect(badLogin.status()).toBe(401);

    const goodLogin = await request.post('/api/auth/login', {
      data: { email, password: 'WardrobePassword1!' },
    });
    expect(goodLogin.status()).toBe(200);
    expect((await goodLogin.json()).token).toBeTruthy();

    // 5. Forgot password + reset password via 6-digit code
    const forgotRes = await request.post('/api/auth/forgot-password', {
      data: { email, locale: 'en-ca' },
    });
    expect(forgotRes.status()).toBe(200);
    const forgotData = await forgotRes.json();
    expect(forgotData.devPreview?.code).toMatch(/^\d{6}$/);

    const resetRes = await request.post('/api/auth/reset-password', {
      data: { email, code: forgotData.devPreview.code, password: 'NewCarbonPassword2!' },
    });
    expect(resetRes.status()).toBe(200);

    const loginNewPw = await request.post('/api/auth/login', {
      data: { email, password: 'NewCarbonPassword2!' },
    });
    expect(loginNewPw.status()).toBe(200);

    // 6. Passwordless magic link flow (Email)
    const magicEmail = `magic-${Date.now()}@example.ca`;
    const magicRes = await request.post('/api/auth/magic-link', {
      data: { email: magicEmail, locale: 'en-ca' },
    });
    expect(magicRes.status()).toBe(200);
    const magicData = await magicRes.json();
    expect(magicData.devPreview?.token).toBeTruthy();

    const verifyMagic = await request.post('/api/auth/verify', {
      data: { token: magicData.devPreview.token },
    });
    expect(verifyMagic.status()).toBe(200);
    const verifyMagicData = await verifyMagic.json();
    expect(verifyMagicData.user.email).toBe(magicEmail);
    expect(verifyMagicData.user.verified).toBe(true);

    // 7. Logout clears HttpOnly cookie
    const logoutRes = await request.post('/api/auth/logout');
    expect(logoutRes.status()).toBe(200);
    expect(logoutRes.headers()['set-cookie']).toContain('Max-Age=0');
  });

  test('API enforces 2-way authentication via Email and Phone (SMS) one-time codes with challenge JWT isolation', async ({ request }) => {
    const email = `twofa-${Date.now()}@example.ca`;
    const phone = randomNaPhone();

    // 1. Register with 2FA enabled on SMS -> returns challengeToken and NO session cookie yet
    const regRes = await request.post('/api/auth/register', {
      data: {
        name: 'TwoWay Shopper',
        email,
        phone,
        password: 'TwoWayPassword1!',
        twoFactorEnabled: true,
        twoFactorChannel: 'sms',
        locale: 'en-ca',
      },
    });
    expect(regRes.status()).toBe(201);
    expect(regRes.headers()['set-cookie']).toBeUndefined();
    const regData = await regRes.json();
    expect(regData.requiresTwoFactor).toBe(true);
    expect(regData.channel).toBe('sms');
    expect(regData.availableChannels).toEqual(['email', 'sms']);
    expect(regData.challengeToken).toBeTruthy();
    expect(regData.devPreview?.code).toMatch(/^\d{6}$/);

    // 2. Challenge JWT MUST NOT authenticate /api/auth/me!
    const meWithChallenge = await request.get('/api/auth/me', {
      headers: { Authorization: `Bearer ${regData.challengeToken}` },
    });
    expect((await meWithChallenge.json()).authenticated).toBe(false);

    // 3. Wrong 6-digit code is rejected
    const bad2fa = await request.post('/api/auth/2fa/verify', {
      data: { challengeToken: regData.challengeToken, code: '000000' },
    });
    expect(bad2fa.status()).toBe(400);

    // 4. Correct SMS 6-digit code issues HttpOnly session cookie & marks phoneVerified
    const verifySms = await request.post('/api/auth/2fa/verify', {
      data: { challengeToken: regData.challengeToken, code: regData.devPreview.code },
    });
    expect(verifySms.status()).toBe(200);
    expect(verifySms.headers()['set-cookie']).toContain('bcd_session=');
    const verifySmsData = await verifySms.json();
    expect(verifySmsData.user.twoFactorEnabled).toBe(true);
    expect(verifySmsData.user.twoFactorChannel).toBe('sms');
    expect(verifySmsData.user.phoneVerified).toBe(true);

    // 5. Re-using the same 2FA OTP is rejected
    const replay2fa = await request.post('/api/auth/2fa/verify', {
      data: { challengeToken: regData.challengeToken, code: regData.devPreview.code },
    });
    expect(replay2fa.status()).toBe(400);

    // 6. Login by phone number + password triggers 2FA challenge -> switch channel to Email -> verify!
    const loginRes = await request.post('/api/auth/login', {
      data: { identifier: phone, password: 'TwoWayPassword1!' },
    });
    expect(loginRes.status()).toBe(200);
    expect(loginRes.headers()['set-cookie']).toBeUndefined();
    const loginData = await loginRes.json();
    expect(loginData.requiresTwoFactor).toBe(true);
    expect(loginData.channel).toBe('sms');

    const switchRes = await request.post('/api/auth/2fa/resend', {
      data: { challengeToken: loginData.challengeToken, channel: 'email' },
    });
    expect(switchRes.status()).toBe(200);
    const switchData = await switchRes.json();
    expect(switchData.channel).toBe('email');
    expect(switchData.devPreview?.code).toMatch(/^\d{6}$/);

    const verifyEmail2fa = await request.post('/api/auth/2fa/verify', {
      data: { challengeToken: switchData.challengeToken, code: switchData.devPreview.code },
    });
    expect(verifyEmail2fa.status()).toBe(200);
    const sessionToken = (await verifyEmail2fa.json()).token;

    // 7. Signed-in user can disable 2FA, then re-enable via setup + confirm
    const disableRes = await request.post('/api/auth/2fa/disable', {
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    expect(disableRes.status()).toBe(200);
    expect((await disableRes.json()).user.twoFactorEnabled).toBe(false);

    const setupRes = await request.post('/api/auth/2fa/setup', {
      headers: { Authorization: `Bearer ${sessionToken}` },
      data: { channel: 'email' },
    });
    expect(setupRes.status()).toBe(200);
    const setupData = await setupRes.json();
    expect(setupData.devPreview?.code).toMatch(/^\d{6}$/);

    const confirmRes = await request.post('/api/auth/2fa/confirm', {
      headers: { Authorization: `Bearer ${sessionToken}` },
      data: { channel: 'email', code: setupData.devPreview.code },
    });
    expect(confirmRes.status()).toBe(200);
    expect((await confirmRes.json()).user.twoFactorEnabled).toBe(true);

    // 8. Passwordless SMS one-time code sign-in by phone number
    const smsOnlyPhone = randomNaPhone();
    const smsReq = await request.post('/api/auth/magic-link', {
      data: { channel: 'sms', phone: smsOnlyPhone, locale: 'en-ca' },
    });
    expect(smsReq.status()).toBe(200);
    const smsReqData = await smsReq.json();
    expect(smsReqData.channel).toBe('sms');
    expect(smsReqData.devPreview?.code).toMatch(/^\d{6}$/);

    const smsVerify = await request.post('/api/auth/verify', {
      data: { phone: smsOnlyPhone, code: smsReqData.devPreview.code, purpose: 'magic' },
    });
    expect(smsVerify.status()).toBe(200);
    const smsVerifyData = await smsVerify.json();
    expect(smsVerifyData.user.phone).toBe(smsOnlyPhone);
    expect(smsVerifyData.user.phoneVerified).toBe(true);
  });

  test('Sign-In Portal UI supports registration, 2-way Email/SMS verification, SMS one-time login, noindex, and WCAG 2.2 AA', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const uniqueEmail = `ui-shopper-${Date.now()}@example.ca`;
    const uniquePhone = randomNaPhone();

    await page.goto('/en-ca/signin');
    await page.locator('main h1').waitFor({ state: 'visible' });
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');

    // WCAG 2.2 AA on guest Sign-In Portal (dark)
    const guestDarkAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(guestDarkAxe.violations, 'WCAG violations on /signin guest [dark]').toEqual([]);

    // Switch to Create account tab — 2-way authentication (Resend Email) & optional Daily Drops Newsletter opt-in are visible
    await page.locator('[data-auth-tab="register"]').click();
    await expect(page.locator('[data-reg-2fa-toggle]')).toBeChecked();
    await expect(page.locator('[data-reg-daily-newsletter-toggle]')).toBeChecked();
    await expect(page.locator('[data-auth-direct-newsletter]')).toBeVisible();
    await page.locator('#auth-reg-name').fill('Alex Tremblay');
    await page.locator('#auth-reg-email').fill(uniqueEmail);
    await page.locator('#auth-reg-password').fill('CashmereCoat2026!');
    const [regRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/register') && r.request().method() === 'POST'),
      page.locator('[data-auth-submit="register"]').click(),
    ]);
    const regJson = await regRes.json();
    expect(regJson.devPreview?.code).toMatch(/^\d{6}$/);
    expect(regJson.devPreview?.actionUrl).toContain('mode=2fa&token=');

    // Opens 2-Way Verification Challenge screen — preview test code/link box is NEVER rendered in UI
    await expect(page.locator('[data-auth-2fa-challenge]')).toBeVisible();
    await expect(page.locator('[data-auth-dev-preview]')).toHaveCount(0);
    await expect(page.locator('[data-dev-code]')).toHaveCount(0);
    await expect(page.locator('[data-dev-use-2fa-link]')).toHaveCount(0);

    // Approve registration via the real one-click 2-way Resend email link URL
    const approveUrl = new URL(regJson.devPreview.actionUrl);
    await page.goto(`${approveUrl.pathname}${approveUrl.search}`);

    // Signed-in member dashboard renders with Verified + 2FA Email badges, and Daily Drops opt-in was activated
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();
    await expect(page.locator('[data-auth-user-email]')).toHaveText(uniqueEmail);
    const prefsAfterReg = await page.evaluate(async () => {
      const r = await fetch('/api/newsletter/preferences?locale=en-ca', { credentials: 'same-origin' });
      return r.json();
    });
    expect(prefsAfterReg.subscribed).toBe(true);
    expect(prefsAfterReg.subscriber?.frequency).toBe('daily');
    await expect(page.locator('[data-header-signin]')).toHaveClass(/bb-act-icon--authed/);
    await expect(page.locator('[data-auth-verified-badge]')).toContainText('Verified');
    await expect(page.locator('[data-auth-2fa-badge]')).toContainText('Protected: Email');

    // Switch extra protection to Text (SMS) in the member security panel
    await page.locator('[data-2fa-setup-channel="sms"]').click();
    await page.locator('#auth-2fa-phone').fill(uniquePhone);
    const [setupRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/2fa/setup') && r.request().method() === 'POST'),
      page.locator('[data-2fa-send-setup]').click(),
    ]);
    const setupSmsCode = (await setupRes.json()).devPreview?.code || '';
    expect(setupSmsCode).toMatch(/^\d{6}$/);
    await expect(page.locator('[data-auth-dev-preview]')).toHaveCount(0);

    await page.locator('#auth-2fa-setup-code').fill(setupSmsCode);
    await page.locator('[data-2fa-confirm-setup]').click();
    await expect(page.locator('[data-auth-2fa-badge]')).toContainText('Protected: Text (SMS)');

    // Reload page -> HttpOnly JWT cookie keeps user signed in with protection active
    await page.reload();
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();
    await expect(page.locator('[data-auth-2fa-badge]')).toContainText('Protected: Text (SMS)');

    // WCAG 2.2 AA on signed-in dashboard with 2FA panel in light mode
    await page.locator('header .bb-act-icon[aria-label*="light" i]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.waitForTimeout(250);
    const authedLightAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(authedLightAxe.violations, 'WCAG violations on /signin dashboard [light]').toEqual([]);

    // Sign out -> Sign back in -> triggers 2-Way Verification Challenge screen!
    await page.locator('[data-auth-logout]').click();
    await expect(page.locator('[data-auth-portal]')).toBeVisible();
    await page.locator('#auth-login-email').fill(uniqueEmail);
    await page.locator('#auth-login-password').fill('CashmereCoat2026!');
    await page.locator('[data-auth-submit="login"]').click();

    await expect(page.locator('[data-auth-2fa-challenge]')).toBeVisible();
    await expect(page.locator('[data-auth-dev-preview]')).toHaveCount(0);
    const challengeAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(challengeAxe.violations, 'WCAG violations on 2FA challenge screen').toEqual([]);

    // Switch delivery channel on the challenge screen from SMS -> Email, then verify code!
    const [resendRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/2fa/resend') && r.request().method() === 'POST'),
      page.locator('[data-2fa-switch="email"]').click(),
    ]);
    await expect(page.locator('[data-2fa-destination]')).toContainText('Email');
    await expect(page.locator('[data-auth-dev-preview]')).toHaveCount(0);
    const login2faCode = (await resendRes.json()).devPreview?.code || '';
    expect(login2faCode).toMatch(/^\d{6}$/);

    await page.locator('#auth-2fa-code').fill(login2faCode);
    await page.locator('[data-auth-submit="2fa-verify"]').click();
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();

    // Sign out -> Passwordless One-Time Code via Phone (SMS)
    await page.locator('[data-auth-logout]').click();
    await page.locator('[data-auth-tab="magic"]').click();
    await page.locator('[data-otp-channel="sms"]').click();
    await page.locator('#auth-magic-phone').fill(uniquePhone);
    const [magicRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/magic-link') && r.request().method() === 'POST'),
      page.locator('[data-auth-submit="magic-request"]').click(),
    ]);

    const smsOtp = (await magicRes.json()).devPreview?.code || '';
    expect(smsOtp).toMatch(/^\d{6}$/);
    await expect(page.locator('[data-auth-dev-preview]')).toHaveCount(0);
    await page.locator('#auth-magic-code').fill(smsOtp);
    await page.locator('[data-auth-submit="magic-verify"]').click();
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Any signed-out visitor can navigate to every page unrestricted without logging in, and Ctrl+K search works for guests', async ({ page, request }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    const homeData = await (await request.get('/api/home?locale=en-ca')).json();
    const sampleSlug = homeData.dealOfTheMoment?.slug;
    expect(sampleSlug).toBeTruthy();

    const unrestrictedRoutes = [
      '/en-ca',
      '/en-ca/deals',
      '/en-ca/todays-drops',
      `/en-ca/product/${sampleSlug}`,
      '/en-ca/brands',
      '/en-ca/shops',
      '/en-ca/builder',
      '/en-ca/compare',
      '/en-ca/saved',
      '/en-ca/alerts',
      '/en-ca/mailing-list',
      '/en-ca/daily-newsletter',
      '/en-ca/about',
      '/en-ca/faq',
      '/en-ca/signin',
    ];

    for (const targetPath of unrestrictedRoutes) {
      await page.goto(targetPath);
      await page.locator('main h1').first().waitFor({ state: 'visible' });
      expect(new URL(page.url()).pathname, `Unrestricted route should not redirect: ${targetPath}`).toBe(targetPath);
      await expect(page.locator('[data-auth-gate]')).toHaveCount(0);
      const backdrop = page.locator('[data-gate-backdrop]');
      await expect(backdrop).not.toHaveAttribute('aria-hidden', 'true');
      await expect(backdrop).not.toHaveAttribute('inert', '');
    }

    // Command Palette (Ctrl+K) works unrestricted for signed-out guests
    await page.goto('/en-ca');
    await page.locator('main h1').first().waitFor({ state: 'visible' });
    await page.keyboard.press('Control+k');
    await expect(page.locator('.bb-cmdk-layer')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.bb-cmdk-layer')).toHaveCount(0);

    // Admin route renders restricted message cleanly without redirecting or exposing admin data
    await page.goto('/en-ca/admin');
    await expect(page.locator('[data-admin-restricted]')).toBeVisible();
    await expect(page.locator('[data-admin-dashboard]')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('Resend webhooks, live 2FA delivery & cross-tab auto-unlock, Admin Sign-Up Dashboard, CSV export, and round-trip email test', async ({ request, page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // 1. Unit check Svix HMAC-SHA256 webhook signature verifier
    const sampleRaw = JSON.stringify({ type: 'email.delivered', data: { email_id: 're_unit_1' } });
    const goodSig = signSvixHeaders(sampleRaw);
    expect(
      verifyResendWebhookSignature({ rawBody: sampleRaw, headers: goodSig, secret: TEST_WEBHOOK_SECRET }).valid
    ).toBe(true);
    expect(
      verifyResendWebhookSignature({
        rawBody: sampleRaw,
        headers: { ...goodSig, 'svix-signature': 'v1,invalidSignature==' },
        secret: TEST_WEBHOOK_SECRET,
      }).valid
    ).toBe(false);

    // 2. Register a tracked user -> test live 2FA status polling + Resend webhook delivery + cross-tab auto-unlock
    const trackedEmail = `tracked-${Date.now()}@example.ca`;
    const regRes = await request.post('/api/auth/register', {
      data: {
        name: 'Tracked Shopper',
        email: trackedEmail,
        password: 'TrackedPassword2026!',
        twoFactorEnabled: true,
        twoFactorChannel: 'email',
        signupSource: 'google / cpc / winter-coats',
        locale: 'en-ca',
      },
    });
    expect(regRes.status()).toBe(201);
    const regData = await regRes.json();
    expect(regData.messageId).toBeTruthy();
    expect(regData.deliveryStatus).toBe('sent');
    expect(regData.devPreview?.token).toBeTruthy();

    // Poll before delivery webhook -> pending + sent
    const poll1 = await request.post('/api/auth/2fa/status', {
      data: { challengeToken: regData.challengeToken },
    });
    expect(poll1.status()).toBe(200);
    const poll1Data = await poll1.json();
    expect(poll1Data.status).toBe('pending');
    expect(poll1Data.deliveryStatus).toBe('sent');
    expect(poll1Data.delivered).toBe(false);

    // Unsigned webhook is rejected with 401
    const badWebhook = await request.post('/api/webhooks/resend', {
      data: { type: 'email.delivered', data: { email_id: regData.messageId } },
    });
    expect(badWebhook.status()).toBe(401);

    // Signed Resend `email.delivered` webhook updates delivery status live!
    const deliveredPayload = JSON.stringify({
      type: 'email.delivered',
      created_at: new Date().toISOString(),
      data: {
        email_id: regData.messageId,
        from: 'auth@bestclothingdeals.com',
        to: [trackedEmail],
        subject: 'Your 2-way sign-in code — Best Clothing Deals',
      },
    });
    const delivHook = await request.post('/api/webhooks/resend', {
      headers: {
        'Content-Type': 'application/json',
        ...signSvixHeaders(deliveredPayload),
      },
      data: deliveredPayload,
    });
    expect(delivHook.status()).toBe(200);
    expect((await delivHook.json()).status).toBe('delivered');

    // Poll again -> now shows delivered: true!
    const poll2 = await request.post('/api/auth/2fa/status', {
      data: { challengeToken: regData.challengeToken },
    });
    const poll2Data = await poll2.json();
    expect(poll2Data.status).toBe('pending');
    expect(poll2Data.delivered).toBe(true);
    expect(poll2Data.deliveryStatus).toBe('delivered');

    // Simulate user clicking one-click Resend approval link in another tab/phone
    const linkApprove = await request.post('/api/auth/2fa/verify', {
      data: { token: regData.devPreview.token },
    });
    expect(linkApprove.status()).toBe(200);

    // Original waiting tab polls /api/auth/2fa/status -> automatically receives approved session & cookie (single-use!)
    const poll3 = await request.post('/api/auth/2fa/status', {
      data: { challengeToken: regData.challengeToken },
    });
    expect(poll3.status()).toBe(200);
    expect(poll3.headers()['set-cookie']).toContain('bcd_session=');
    const poll3Data = await poll3.json();
    expect(poll3Data.status).toBe('approved');
    expect(poll3Data.authenticated).toBe(true);
    expect(poll3Data.user.email).toBe(trackedEmail);

    // Replay of cross-tab auto-unlock claim does NOT issue another session
    const poll4 = await request.post('/api/auth/2fa/status', {
      data: { challengeToken: regData.challengeToken },
    });
    expect((await poll4.json()).status).not.toBe('approved');

    // Inbound `email.received` webhook is logged cleanly
    const inboundPayload = JSON.stringify({
      type: 'email.received',
      created_at: new Date().toISOString(),
      data: {
        email_id: `re_inbound_${Date.now()}`,
        from: trackedEmail,
        to: ['replies@bestclothingdeals.com'],
        subject: 'Re: 2-Way Email Delivery Test',
      },
    });
    const inboundHook = await request.post('/api/webhooks/resend', {
      headers: {
        'Content-Type': 'application/json',
        ...signSvixHeaders(inboundPayload),
      },
      data: inboundPayload,
    });
    expect(inboundHook.status()).toBe(200);
    expect((await inboundHook.json()).direction).toBe('inbound');

    // 3. Non-admin verified user is blocked (403) from /api/admin/signups
    const nonAdminRes = await request.get('/api/admin/signups', {
      headers: { Authorization: `Bearer ${poll3Data.token}` },
    });
    expect(nonAdminRes.status()).toBe(403);

    // 4. Sign in as configured ADMIN_EMAILS user (`admin@bestclothingdeals.com`) via UI + verify analytics events (no PII)
    const adminEmail = 'admin@bestclothingdeals.com';
    const adminPassword = 'AdminPassword2026!';
    // Ensure admin user exists or sign in freshly via UI
    const preReg = await request.post('/api/auth/register', {
      data: {
        name: 'Site Admin',
        email: adminEmail,
        password: adminPassword,
        twoFactorEnabled: true,
        twoFactorChannel: 'email',
        locale: 'en-ca',
      },
    });
    if (preReg.status() === 201) {
      const preRegData = await preReg.json();
      await request.post('/api/auth/2fa/verify', {
        data: { challengeToken: preRegData.challengeToken, code: preRegData.devPreview.code },
      });
    }

    await page.addInitScript(() => {
      window.__bcdAnalytics = [];
      window.addEventListener('bcd:analytics', (e) => {
        window.__bcdAnalytics.push(e.detail);
      });
    });

    await page.goto('/en-ca/signin');
    await expect(page.locator('[data-auth-portal]')).toBeVisible();
    await page.locator('#auth-login-email').fill(adminEmail);
    await page.locator('#auth-login-password').fill(adminPassword);
    const [adminLoginRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/login') && r.request().method() === 'POST'),
      page.locator('[data-auth-submit="login"]').click(),
    ]);

    await expect(page.locator('[data-auth-2fa-challenge]')).toBeVisible();
    await expect(page.locator('[data-2fa-delivery-tracker]')).toBeVisible();
    await expect(page.locator('[data-auth-dev-preview]')).toHaveCount(0);
    const adminOtp = (await adminLoginRes.json()).devPreview?.code || '';
    expect(adminOtp).toMatch(/^\d{6}$/);
    await page.locator('#auth-2fa-code').fill(adminOtp);
    await page.locator('[data-auth-submit="2fa-verify"]').click();

    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();
    await expect(page.locator('[data-header-admin]')).toBeVisible();
    await expect(page.locator('[data-auth-admin-link]')).toBeVisible();

    // Check analytics events fired with NO PII
    const analyticsEvents = await page.evaluate(() => window.__bcdAnalytics || []);
    expect(analyticsEvents.some((e) => e.name === 'two_factor_challenge_sent')).toBe(true);
    expect(analyticsEvents.some((e) => e.name === 'two_factor_verified')).toBe(true);
    for (const ev of analyticsEvents) {
      expect(JSON.stringify(ev.params)).not.toContain(adminEmail);
    }

    // 5. Open Admin Sign-Ups Dashboard -> inspect KPIs, chart, user table, CSV export, and Send/Receive test
    await page.locator('[data-auth-admin-link]').click();
    await expect(page.locator('[data-admin-dashboard]')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
    await expect(page.locator('[data-admin-users-table]')).toContainText(trackedEmail);
    await expect(page.locator('[data-admin-users-table]')).toContainText('google / cpc / winter-coats');
    await expect(page.locator('[data-kpi-inbound]')).not.toHaveText('0');

    // CSV export API returns valid CSV with headers & tracked user
    const csvText = await page.evaluate(async () => {
      const r = await fetch('/api/admin/signups/export', { credentials: 'same-origin' });
      return { status: r.status, ct: r.headers.get('content-type') || '', text: await r.text() };
    });
    expect(csvText.status).toBe(200);
    expect(csvText.ct).toContain('text/csv');
    expect(csvText.text).toContain('"Email","Phone","Verified"');
    expect(csvText.text).toContain(trackedEmail);

    // WCAG 2.2 AA on Admin Dashboard (dark)
    const adminDarkAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(adminDarkAxe.violations, 'WCAG violations on /admin [dark]').toEqual([]);

    // Switch to 2-Way Email Send & Receive tab -> run round-trip diagnostic test & confirm receipt
    await page.locator('[data-admin-tab="emails"]').click();
    await expect(page.locator('[data-admin-email-test]')).toBeVisible();
    await expect(page.locator('[data-admin-email-logs]')).toContainText('inbound');
    const [adminTestRes] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/admin/email-diagnostics/test') && r.request().method() === 'POST'),
      page.locator('[data-admin-send-test]').click(),
    ]);
    await expect(page.locator('[data-admin-test-result]')).toBeVisible();
    await expect(page.locator('[data-admin-test-preview]')).toHaveCount(0);
    const testCode = (await adminTestRes.json()).devPreview?.code || '';
    expect(testCode).toMatch(/^\d{6}$/);
    await page.locator('#admin-test-code').fill(testCode);
    await page.locator('[data-admin-confirm-test]').click();
    await expect(page.locator('[data-admin-email-logs]')).toContainText('Confirmed');

    // WCAG 2.2 AA on Admin Dashboard Email Tab (light)
    await page.locator('header .bb-act-icon[aria-label*="light" i]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.waitForTimeout(250);
    const adminLightAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(adminLightAxe.violations, 'WCAG violations on /admin [light]').toEqual([]);

    expect(errors).toEqual([]);
  });

  test('Daily Drops Newsletter delivers detailed drop emails, supports guest signup & live HTML preview, Today’s Drops banner, daily batch dispatch, one-click unsubscribe, and WCAG 2.2 AA', async ({ request, page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // 1. Subscribe via API with default daily cadence -> verify rich detailed email content (prices, savings, 180d range, Deal Score, boutique, shipping)
    const subEmail = `daily-drops-${Date.now()}@example.ca`;
    const subRes = await request.post('/api/newsletter', {
      data: {
        email: subEmail,
        name: 'Daily Drop Follower',
        locale: 'en-ca',
        minDiscountPct: 10,
        followedCategories: ['outerwear', 'footwear'],
        followedBrands: ['nike', 'asics'],
      },
    });
    expect(subRes.status()).toBe(201);
    const subData = await subRes.json();
    expect(subData.ok).toBe(true);
    expect(subData.subscriber.frequency).toBe('daily');
    expect(subData.subscriber.followedCategories).toEqual(['outerwear', 'footwear']);
    expect(subData.subscriber.followedBrands).toEqual(['nike', 'asics']);
    expect(subData.matchedDealsPreview.deals.length).toBeGreaterThan(0);
    expect(subData.matchedDealsPreview.marketBriefing.trackedShopsCount).toBeGreaterThan(0);
    const firstDeal = subData.matchedDealsPreview.deals[0];
    expect(firstDeal.formattedPrice).toBeTruthy();
    expect(firstDeal.formattedAllTimeLow).toBeTruthy();
    expect(firstDeal.formattedAllTimeHigh).toBeTruthy();
    expect(firstDeal.dealScore).toBeGreaterThan(0);
    expect(firstDeal.bestShopName).toBeTruthy();

    // Verify rich email HTML & plain-text payload details
    expect(subData.emailPreview?.subject).toContain('Daily Drops');
    expect(subData.emailPreview?.html).toContain('DAILY DROPS NEWSLETTER');
    expect(subData.emailPreview?.html).toContain('180-Day Range');
    expect(subData.emailPreview?.html).toContain('Deal Score');
    expect(subData.emailPreview?.html).toContain('Best Boutique');
    expect(subData.emailPreview?.html).toContain('Shipping');
    expect(subData.emailPreview?.html).toContain('Compare Prices &amp; 180d Chart');
    expect(subData.emailPreview?.html).toContain('No login required');
    expect(subData.emailPreview?.text).toContain('MARKET BRIEFING:');
    expect(subData.emailPreview?.text).toContain('180-Day Range:');
    expect(subData.devPreview?.manageUrl).toContain('/en-ca/mailing-list?token=');
    expect(subData.devPreview?.unsubscribeUrl).toContain('/en-ca/mailing-list?unsubscribe=');

    // 2. Signed-out guest visits /en-ca/daily-newsletter directly (no login required), previews drop details & exact email HTML, and subscribes
    const guestEmail = `guest-daily-${Date.now()}@example.ca`;
    await page.goto('/en-ca/daily-newsletter');
    await expect(page.locator('[data-auth-gate]')).toHaveCount(0);
    await expect(page.locator('[data-mailing-list-page]')).toBeVisible();
    await expect(page.locator('[data-ml-frequency]')).toHaveValue('daily');
    await expect(page.locator('[data-email-preview-subject]')).toContainText('Daily Drops');
    await expect(page.locator('[data-email-briefing]')).toBeVisible();
    await expect(page.locator('[data-mailing-preview-item]').first()).toContainText('180d range:');
    await expect(page.locator('[data-mailing-preview-item]').first()).toContainText('Boutique:');
    await expect(page.locator('[data-mailing-preview-item]').first()).toContainText('Shipping:');

    // Switch preview to Exact Email HTML iframe and back
    await page.locator('[data-preview-mode="email"]').click();
    await expect(page.locator('[data-email-html-preview] iframe')).toBeVisible();
    await page.locator('[data-preview-mode="details"]').click();
    await page.waitForTimeout(200);

    // WCAG 2.2 AA on Daily Newsletter page in Dark & Light themes
    const mlDarkAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(mlDarkAxe.violations, 'WCAG violations on /daily-newsletter [dark]').toEqual([]);

    await page.locator('header .bb-act-icon[aria-label*="light" i]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.waitForTimeout(250);
    const mlLightAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(mlLightAxe.violations, 'WCAG violations on /daily-newsletter [light]').toEqual([]);

    // Guest fills email directly and joins Daily Drops Newsletter without an account
    await page.locator('#ml-email').fill(guestEmail);
    await page.locator('[data-ml-cat="outerwear"]').click();
    await page.locator('[data-mailing-save]').click();
    await expect(page.locator('[data-mailing-status-msg]')).toBeVisible();
    await expect(page.locator('[data-mailing-status-badge]')).toContainText('Subscribed');

    // 3. Today's Drops page is open to guests and displays inline Daily Drops Newsletter signup banner (WCAG 2.2 AA)
    const dropsBannerEmail = `todays-drops-${Date.now()}@example.ca`;
    await page.goto('/en-ca/todays-drops');
    await expect(page.locator('[data-todays-drops-newsletter]')).toBeVisible();
    const dropsAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(dropsAxe.violations, 'WCAG violations on /todays-drops with newsletter banner').toEqual([]);
    await page.locator('#drops-nl-email').fill(dropsBannerEmail);
    await page.locator('[data-drops-newsletter-submit]').click();
    await expect(page.locator('[data-drops-newsletter-done]')).toBeVisible();

    // 4. Guest opens Manage Preferences link directly from email -> updates followed categories
    const managePath = new URL(subData.devPreview.manageUrl).pathname + new URL(subData.devPreview.manageUrl).search;
    await page.goto(managePath);
    await expect(page.locator('[data-mailing-status-badge]')).toContainText('Subscribed');
    await expect(page.locator('[data-ml-cat="outerwear"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-ml-cat="streetwear"]').click();
    await page.locator('[data-mailing-save]').click();
    await expect(page.locator('[data-mailing-status-msg]')).toBeVisible();

    // 5. Admin triggers daily newsletter batch dispatch (and verifies daily cooldown + CSV export)
    const adminEmail = 'admin@bestclothingdeals.com';
    const adminPassword = 'AdminPassword2026!';
    const loginRes = await request.post('/api/auth/login', {
      data: { email: adminEmail, password: adminPassword },
    });
    let adminToken = '';
    const loginData = await loginRes.json();
    if (loginData.requiresTwoFactor && loginData.devPreview?.code) {
      const v = await request.post('/api/auth/2fa/verify', {
        data: { challengeToken: loginData.challengeToken, code: loginData.devPreview.code },
      });
      adminToken = (await v.json()).token;
    } else {
      adminToken = loginData.token;
    }
    expect(adminToken).toBeTruthy();

    const batchRes = await request.post('/api/admin/mailing-list/send-digest', {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { testOnly: false, cadence: 'daily', force: true },
    });
    expect(batchRes.status()).toBe(200);
    const batchData = await batchRes.json();
    expect(batchData.run.sentCount).toBeGreaterThanOrEqual(3);
    expect(batchData.results.some((r) => r.email === subEmail && r.ok)).toBe(true);
    expect(batchData.results.some((r) => r.email === guestEmail && r.ok)).toBe(true);
    expect(batchData.results.some((r) => r.email === dropsBannerEmail && r.ok)).toBe(true);

    // Immediate non-forced daily batch respects 20h cooldown and skips already-sent daily subscribers
    const cooldownRes = await request.post('/api/admin/mailing-list/send-digest', {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { testOnly: false, cadence: 'daily', force: false },
    });
    expect(cooldownRes.status()).toBe(200);
    const cooldownData = await cooldownRes.json();
    expect(cooldownData.results.some((r) => r.email === subEmail && r.skipped)).toBe(true);

    // Export Mailing List CSV via Admin API
    const mlCsvRes = await request.get('/api/admin/mailing-list/export', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(mlCsvRes.status()).toBe(200);
    expect(mlCsvRes.headers()['content-type']).toContain('text/csv');
    const mlCsvText = await mlCsvRes.text();
    expect(mlCsvText).toContain('"Followed Categories","Followed Brands","Followed Shops"');
    expect(mlCsvText).toContain(subEmail);
    expect(mlCsvText).toContain(guestEmail);
    expect(mlCsvText).toContain('streetwear');

    // 6. Guest clicks One-Click Unsubscribe link from email -> immediately unsubscribes without needing login
    const unsubPath = new URL(subData.devPreview.unsubscribeUrl).pathname + new URL(subData.devPreview.unsubscribeUrl).search;
    await page.goto(unsubPath);
    await expect(page.locator('[data-mailing-unsubscribed]')).toBeVisible();

    expect(errors).toEqual([]);
  });
});
