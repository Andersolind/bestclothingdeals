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
} from '../server/src/services/mailer.js';

const WCAG22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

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

  test('API handles register, HttpOnly JWT cookie, Bearer auth, 6-digit verification, password reset, and magic link', async ({ request }) => {
    const email = `shopper-${Date.now()}@example.ca`;

    // 1. Register -> sets HttpOnly JWT cookie, never returns passwordHash
    const regRes = await request.post('/api/auth/register', {
      data: { name: 'Alex Shopper', email, password: 'WardrobePassword1!', locale: 'en-ca' },
    });
    expect(regRes.status()).toBe(201);
    const setCookie = regRes.headers()['set-cookie'] || '';
    expect(setCookie).toContain('bcd_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');

    const regData = await regRes.json();
    expect(regData.ok).toBe(true);
    expect(regData.user.email).toBe(email);
    expect(regData.user.verified).toBe(false);
    expect(regData.user.passwordHash).toBeUndefined();
    expect(regData.token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(regData.devPreview?.code).toMatch(/^\d{6}$/);

    // 2. GET /api/auth/me works via Bearer JWT header
    const meBearer = await request.get('/api/auth/me', {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    expect(meBearer.status()).toBe(200);
    const meData = await meBearer.json();
    expect(meData.authenticated).toBe(true);
    expect(meData.user.email).toBe(email);

    // 3. Verify email using the 6-digit code from the mailer
    const verRes = await request.post('/api/auth/verify', {
      data: { email, code: regData.devPreview.code, purpose: 'verify' },
    });
    expect(verRes.status()).toBe(200);
    const verData = await verRes.json();
    expect(verData.user.verified).toBe(true);

    // Reusing a consumed 6-digit code is rejected
    const reuseRes = await request.post('/api/auth/verify', {
      data: { email, code: regData.devPreview.code, purpose: 'verify' },
    });
    expect(reuseRes.status()).toBe(400);

    // 4. Wrong password is rejected with 401; correct password succeeds
    const badLogin = await request.post('/api/auth/login', {
      data: { email, password: 'WrongPassword!' },
    });
    expect(badLogin.status()).toBe(401);

    const goodLogin = await request.post('/api/auth/login', {
      data: { email, password: 'WardrobePassword1!' },
    });
    expect(goodLogin.status()).toBe(200);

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

    // Switch to Create account tab — 2-way authentication (Resend Email) is enabled by default!
    await page.locator('[data-auth-tab="register"]').click();
    await expect(page.locator('[data-reg-2fa-toggle]')).toBeChecked();
    await page.locator('#auth-reg-name').fill('Alex Tremblay');
    await page.locator('#auth-reg-email').fill(uniqueEmail);
    await page.locator('#auth-reg-password').fill('CashmereCoat2026!');
    await page.locator('[data-auth-submit="register"]').click();

    // Opens 2-Way Verification Challenge screen with both 6-digit code & one-click Resend approval link
    await expect(page.locator('[data-auth-2fa-challenge]')).toBeVisible();
    await expect(page.locator('[data-dev-code]')).toHaveText(/^\d{6}$/);
    await expect(page.locator('[data-dev-use-2fa-link]')).toBeVisible();

    // Approve registration via the one-click 2-way Resend email link
    await page.locator('[data-dev-use-2fa-link]').click();

    // Signed-in member dashboard renders with Verified + 2FA Email badges
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();
    await expect(page.locator('[data-auth-user-email]')).toHaveText(uniqueEmail);
    await expect(page.locator('[data-header-signin]')).toHaveClass(/bb-act-icon--authed/);
    await expect(page.locator('[data-auth-verified-badge]')).toContainText('Verified');
    await expect(page.locator('[data-auth-2fa-badge]')).toContainText('2FA: Email');

    // Switch 2-Way Authentication to Phone (SMS) in the member security panel
    await page.locator('[data-2fa-setup-channel="sms"]').click();
    await page.locator('#auth-2fa-phone').fill(uniquePhone);
    await page.locator('[data-2fa-send-setup]').click();

    const setupSmsCode = (await page.locator('[data-dev-code]').textContent())?.trim() || '';
    expect(setupSmsCode).toMatch(/^\d{6}$/);

    await page.locator('#auth-2fa-setup-code').fill(setupSmsCode);
    await page.locator('[data-2fa-confirm-setup]').click();
    await expect(page.locator('[data-auth-2fa-badge]')).toContainText('2FA: Phone (SMS)');

    // Reload page -> HttpOnly JWT cookie keeps user signed in with 2FA active
    await page.reload();
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();
    await expect(page.locator('[data-auth-2fa-badge]')).toContainText('2FA: Phone (SMS)');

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
    const challengeAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(challengeAxe.violations, 'WCAG violations on 2FA challenge screen').toEqual([]);

    // Switch delivery channel on the challenge screen from SMS -> Email, then verify code!
    await page.locator('[data-2fa-switch="email"]').click();
    await expect(page.locator('[data-2fa-destination]')).toContainText('Email');
    const login2faCode = (await page.locator('[data-dev-code]').textContent())?.trim() || '';
    expect(login2faCode).toMatch(/^\d{6}$/);

    await page.locator('#auth-2fa-code').fill(login2faCode);
    await page.locator('[data-auth-submit="2fa-verify"]').click();
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();

    // Sign out -> Passwordless One-Time Code via Phone (SMS)
    await page.locator('[data-auth-logout]').click();
    await page.locator('[data-auth-tab="magic"]').click();
    await page.locator('[data-otp-channel="sms"]').click();
    await page.locator('#auth-magic-phone').fill(uniquePhone);
    await page.locator('[data-auth-submit="magic-request"]').click();

    const smsOtp = (await page.locator('[data-dev-code]').textContent())?.trim() || '';
    expect(smsOtp).toMatch(/^\d{6}$/);
    await page.locator('#auth-magic-code').fill(smsOtp);
    await page.locator('[data-auth-submit="magic-verify"]').click();
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Full-site auth gate requires sign-in on all routes and shows a 20% translucent non-interactive background until authenticated', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const email = `gate-shopper-${Date.now()}@example.ca`;

    // 1. Visiting /en-ca/deals while signed out triggers the Auth Gate overlay
    await page.goto('/en-ca/deals');
    const gate = page.locator('[data-auth-gate]');
    const backdrop = page.locator('[data-gate-backdrop]');
    await expect(gate).toBeVisible();
    await expect(backdrop).toHaveAttribute('aria-hidden', 'true');
    await expect(backdrop).toHaveAttribute('inert', '');

    const backdropStyles = await backdrop.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        opacity: Number(parseFloat(cs.opacity).toFixed(2)),
        pointerEvents: cs.pointerEvents,
        overflow: cs.overflow,
      };
    });
    expect(backdropStyles.opacity).toBeCloseTo(0.2, 2);
    expect(backdropStyles.pointerEvents).toBe('none');

    // Ctrl+K cannot open Command Palette while signed out
    await page.keyboard.press('Control+k');
    await expect(page.locator('.bb-cmdk-layer')).toHaveCount(0);

    // WCAG 2.2 AA compliance on Auth Gate in both Dark and Light themes
    const gateDarkAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(gateDarkAxe.violations, 'WCAG violations on Auth Gate [dark]').toEqual([]);

    await gate.locator('.bb-auth-gate__bar .bb-act-icon[aria-label*="light" i]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.waitForTimeout(250);
    const gateLightAxe = await new AxeBuilder({ page }).withTags(WCAG22_TAGS).analyze();
    expect(gateLightAxe.violations, 'WCAG violations on Auth Gate [light]').toEqual([]);

    // 2. Register with default 2-way auth directly inside the Auth Gate on /en-ca/deals
    await gate.locator('[data-auth-tab="register"]').click();
    await gate.locator('#auth-reg-name').fill('Gate Tester');
    await gate.locator('#auth-reg-email').fill(email);
    await gate.locator('#auth-reg-password').fill('GateSecret2026!');
    await gate.locator('[data-auth-submit="register"]').click();

    await expect(gate.locator('[data-auth-2fa-challenge]')).toBeVisible();
    const code = (await gate.locator('[data-dev-code]').textContent())?.trim() || '';
    expect(code).toMatch(/^\d{6}$/);
    await gate.locator('#auth-2fa-code').fill(code);
    await gate.locator('[data-auth-submit="2fa-verify"]').click();

    // 3. Gate dissolves cleanly and unlocks /en-ca/deals at 100% opacity
    await expect(gate).toHaveCount(0);
    await expect(backdrop).not.toHaveAttribute('aria-hidden', 'true');
    const unlockedOpacity = await backdrop.evaluate((el) => Number(parseFloat(getComputedStyle(el).opacity).toFixed(2)));
    expect(unlockedOpacity).toBe(1);
    await expect(page).toHaveURL(/\/en-ca\/deals$/);
    await expect(page.locator('.vd-card').first()).toBeVisible();

    // 4. Signing out immediately re-locks the site behind the 20% translucent Auth Gate
    await page.goto('/en-ca/signin');
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();
    await page.locator('[data-auth-logout]').click();
    await expect(page.locator('[data-auth-gate]')).toBeVisible();
    await expect(backdrop).toHaveAttribute('aria-hidden', 'true');

    expect(errors).toEqual([]);
  });
});
