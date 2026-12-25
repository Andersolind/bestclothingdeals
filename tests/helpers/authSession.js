/**
 * Registers a fresh test member via the real JWT auth API and attaches the
 * resulting HttpOnly `bcd_session` cookie to the Playwright browser context.
 */
export async function signInTestSession(page, request, { name = 'Test Shopper' } = {}) {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.ca`;
  const res = await request.post('/api/auth/register', {
    data: {
      name,
      email,
      password: 'TestPassword2026!',
      twoFactorEnabled: false,
      locale: 'en-ca',
    },
  });
  if (!res.ok()) {
    throw new Error(`signInTestSession failed (${res.status()}): ${await res.text()}`);
  }
  const data = await res.json();
  const baseURL = process.env.PW_PORT
    ? `http://127.0.0.1:${process.env.PW_PORT}`
    : 'http://127.0.0.1:3098';
  await page.context().addCookies([
    {
      name: 'bcd_session',
      value: encodeURIComponent(data.token),
      url: baseURL,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  return data;
}
