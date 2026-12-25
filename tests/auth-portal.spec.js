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

    // Switch to Create account tab and register
    await page.locator('[data-auth-tab="register"]').click();
    await page.locator('#auth-reg-name').fill('Alex Tremblay');
    await page.locator('#auth-reg-email').fill(uniqueEmail);
    await page.locator('#auth-reg-password').fill('CashmereCoat2026!');
    await page.locator('[data-auth-submit="register"]').click();

    // Signed-in member dashboard renders with Unverified badge & local preview code
    await expect(page.locator('[data-auth-dashboard]')).toBeVisible();
    await expect(page.locator('[data-auth-user-email]')).toHaveText(uniqueEmail);
    await expect(page.locator('[data-header-signin]')).toHaveClass(/bb-act-icon--authed/);

    const code = (await page.locator('[data-dev-code]').textContent())?.trim() || '';
    expect(code).toMatch(/^\d{6}$/);

    // Enter 6-digit email verification code -> transitions to Verified badge
    await page.locator('#inline-verify-code').fill(code);
    await page.locator('.bb-auth-verify-box button[type="submit"]').click();
    await expect(page.locator('[data-auth-verified-badge]')).toContainText('Verified');

    // Enable 2-Way Authentication via Phone (SMS) in the member security panel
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
});
