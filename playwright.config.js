import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

function resolveBrowserChannel() {
  if (process.env.PW_CHANNEL) return process.env.PW_CHANNEL;
  if (fs.existsSync(CHROME_PATH)) return 'chrome';
  if (fs.existsSync(EDGE_PATH)) return 'msedge';
  return undefined;
}

const PORT = Number(process.env.PW_PORT || 3098);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    channel: resolveBrowserChannel(),
    headless: true,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p ${PORT}`,
    url: `${BASE_URL}/api/health`,
    env: {
      ...process.env,
      PORT: String(PORT),
      API_RATE_LIMIT_READ: process.env.API_RATE_LIMIT_READ || '2000',
      API_RATE_LIMIT_WRITE: process.env.API_RATE_LIMIT_WRITE || '300',
      ADMIN_EMAILS: process.env.ADMIN_EMAILS || 'admin@bestclothingdeals.com',
      BCD_ENABLE_TEST_PREVIEW: process.env.BCD_ENABLE_TEST_PREVIEW || '1',
      RESEND_WEBHOOK_SECRET:
        process.env.RESEND_WEBHOOK_SECRET || 'whsec_dGVzdC1yZXNlbmQtd2ViaG9vay1zZWNyZXQtMzJieXRl',
    },
    reuseExistingServer: process.env.PW_REUSE_SERVER === '1',
    timeout: 30_000,
  },
});
