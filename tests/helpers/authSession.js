/**
 * Registers a fresh test member via the real JWT auth API, completes the
 * required 2-way confirmation code step, and attaches the resulting HttpOnly
 * `bcd_session` cookie to the Playwright browser context.
 */
export async function signInTestSession(
  page,
  request,
  { name = 'Test Shopper', email = '', twoFactorEnabled = false } = {}
) {
  const userEmail =
    email || `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.ca`;
  const regRes = await request.post('/api/auth/register', {
    data: {
      name,
      email: userEmail,
      password: 'TestPassword2026!',
      twoFactorEnabled,
      locale: 'en-ca',
    },
  });
  if (!regRes.ok()) {
    throw new Error(`signInTestSession register failed (${regRes.status()}): ${await regRes.text()}`);
  }
  const regData = await regRes.json();

  let sessionData = regData;
  if (regData.requiresTwoFactor && regData.challengeToken && regData.devPreview?.code) {
    const verifyRes = await request.post('/api/auth/2fa/verify', {
      data: {
        challengeToken: regData.challengeToken,
        code: regData.devPreview.code,
      },
    });
    if (!verifyRes.ok()) {
      throw new Error(
        `signInTestSession 2fa verify failed (${verifyRes.status()}): ${await verifyRes.text()}`
      );
    }
    sessionData = await verifyRes.json();
  }

  const baseURL = process.env.PW_PORT
    ? `http://127.0.0.1:${process.env.PW_PORT}`
    : 'http://127.0.0.1:3098';
  await page.context().addCookies([
    {
      name: 'bcd_session',
      value: encodeURIComponent(sessionData.token),
      url: baseURL,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  return sessionData;
}
