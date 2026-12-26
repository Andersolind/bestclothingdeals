<template>
  <div>
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item">
        <RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink>
      </span>
      <span class="vd-crumbs__item" aria-current="page">{{ app.t('adminTitle') }}</span>
    </nav>

    <section class="vd-section bb-admin-section">
      <!-- Non-admin / Restricted State -->
      <div v-if="forbiddenError" class="vd-panel bb-admin-restricted" data-admin-restricted>
        <span class="vd-eyebrow">ADMIN ACCESS RESTRICTED</span>
        <h1 class="vd-display-l">{{ app.t('adminTitle') }}</h1>
        <p class="vd-muted" style="max-width:640px;font-size:15px">{{ forbiddenError }}</p>
        <div class="bb-admin-setup-box">
          <strong>How to unlock this dashboard on Netlify or locally:</strong>
          <ol class="bb-auth-list" style="margin-top:8px">
            <li>
              Add <code class="vd-mono">ADMIN_EMAILS={{ app.user?.email || 'info@bestclothingdeals.ca' }}</code>
              in <strong>Netlify → Site configuration → Environment variables</strong> (or your local <code class="vd-mono">.env</code>).
            </li>
            <li>Redeploy (or restart the local server) and sign in with your verified 2-way account.</li>
          </ol>
        </div>
        <div class="vd-row" style="gap:10px;flex-wrap:wrap">
          <RouterLink :to="`/${app.locale}/signin`" class="vd-btn vd-btn--primary">
            Go to Account Portal
          </RouterLink>
          <RouterLink :to="`/${app.locale}/deals`" class="vd-btn vd-btn--secondary">
            Browse Deals
          </RouterLink>
        </div>
      </div>

      <!-- Authorized Admin Sign-Up Tracker & 2-Way Email Health Dashboard -->
      <div v-else-if="dashboard" class="vd-stack" style="gap:24px" data-admin-dashboard>
        <!-- Header Bar -->
        <div class="bb-admin-head">
          <div class="vd-stack" style="gap:4px">
            <span class="vd-eyebrow">ADMIN · NETLIFY BLOBS + RESEND TELEMETRY</span>
            <h1 class="vd-display-l" style="margin:0">User Sign-Ups &amp; 2-Way Email Health</h1>
          </div>
          <div class="vd-row" style="gap:10px;flex-wrap:wrap">
            <button
              type="button"
              class="vd-btn vd-btn--secondary vd-btn--sm"
              :disabled="busy"
              data-admin-refresh
              @click="loadDashboard()"
            >
              {{ busy ? 'Refreshing…' : 'Refresh data' }}
            </button>
            <button
              type="button"
              class="vd-btn vd-btn--primary vd-btn--sm"
              :disabled="exporting"
              data-admin-export-csv
              @click="handleExportCsv"
            >
              {{ exporting ? 'Exporting…' : 'Export Sign-Ups CSV ↓' }}
            </button>
          </div>
        </div>

        <div v-if="statusMsg" class="bb-auth-notice bb-auth-notice--ok" role="status">
          {{ statusMsg }}
        </div>
        <div v-if="errorMsg" class="vd-form-error" role="alert">
          {{ errorMsg }}
        </div>

        <!-- KPI Cards -->
        <div class="bb-admin-kpis" data-admin-kpis>
          <article class="vd-panel bb-kpi-card">
            <span class="vd-eyebrow">TOTAL SIGN-UPS</span>
            <strong class="bb-kpi-card__val" data-kpi-total>{{ dashboard.summary.totalUsers }}</strong>
            <span class="vd-mono vd-muted" style="font-size:12px">
              +{{ dashboard.summary.signupsToday }} today · {{ dashboard.summary.signups7d }} (7d)
            </span>
          </article>
          <article class="vd-panel bb-kpi-card">
            <span class="vd-eyebrow">VERIFIED ACCOUNTS</span>
            <strong class="bb-kpi-card__val" data-kpi-verified>{{ dashboard.summary.verifiedUsers }}</strong>
            <span class="vd-mono vd-muted" style="font-size:12px">
              {{ dashboard.summary.verificationRatePct }}% confirmed · {{ dashboard.summary.pendingUsers }} pending
            </span>
          </article>
          <article class="vd-panel bb-kpi-card">
            <span class="vd-eyebrow">2FA PROTECTED</span>
            <strong class="bb-kpi-card__val">{{ dashboard.summary.twoFactorUsers }}</strong>
            <span class="vd-mono vd-muted" style="font-size:12px">
              {{ dashboard.summary.signups30d }} sign-ups (30d)
            </span>
          </article>
          <article class="vd-panel bb-kpi-card">
            <span class="vd-eyebrow">EMAILS CONFIRMED</span>
            <strong class="bb-kpi-card__val" data-kpi-emails-confirmed>
              {{ dashboard.summary.emailCounts.confirmed }}
            </strong>
            <span class="vd-mono vd-muted" style="font-size:12px">
              {{ dashboard.summary.emailCounts.delivered }} delivered · {{ dashboard.summary.emailCounts.bounced + dashboard.summary.emailCounts.failed }} failed/bounced
            </span>
          </article>
          <article class="vd-panel bb-kpi-card">
            <span class="vd-eyebrow">INBOUND RECEIVED</span>
            <strong class="bb-kpi-card__val" data-kpi-inbound>
              {{ dashboard.summary.emailCounts.received }}
            </strong>
            <span class="vd-mono vd-muted" style="font-size:12px">
              Newsletter: {{ dashboard.summary.newsletterCount }}
            </span>
          </article>
        </div>

        <!-- 14-Day Sign-Up Trend Chart -->
        <div class="vd-panel bb-admin-chart-panel" data-admin-chart>
          <div class="vd-row" style="justify-content:space-between;gap:12px;flex-wrap:wrap">
            <div>
              <span class="vd-eyebrow">14-DAY SIGN-UP VELOCITY</span>
              <h2 class="vd-heading" style="margin:2px 0 0">Daily Sign-Ups vs. 2-Way Verified</h2>
            </div>
            <div class="vd-row" style="gap:14px;font-size:12.5px">
              <span class="bb-legend-dot bb-legend-dot--started">Started</span>
              <span class="bb-legend-dot bb-legend-dot--verified">Verified</span>
            </div>
          </div>

          <div
            class="bb-bar-chart"
            role="img"
            :aria-label="`14-day sign-up chart: ${dashboard.summary.totalUsers} total sign-ups, ${dashboard.summary.verifiedUsers} verified`"
          >
            <div v-for="day in dashboard.dailySeries" :key="day.date" class="bb-bar-col">
              <div class="bb-bar-col__tracks">
                <span
                  class="bb-bar bb-bar--started"
                  :style="{ height: `${Math.max(day.started ? 10 : 3, Math.round((day.started / maxDailyCount) * 100))}%` }"
                  :title="`${day.date}: ${day.started} started`"
                ></span>
                <span
                  class="bb-bar bb-bar--verified"
                  :style="{ height: `${Math.max(day.verified ? 10 : 3, Math.round((day.verified / maxDailyCount) * 100))}%` }"
                  :title="`${day.date}: ${day.verified} verified`"
                ></span>
              </div>
              <span class="bb-bar-col__label">{{ day.date.slice(5) }}</span>
              <span class="bb-bar-col__num">{{ day.verified }}/{{ day.started }}</span>
            </div>
          </div>
        </div>

        <!-- Admin Navigation Tabs -->
        <div class="vd-tabs" role="tablist" aria-label="Admin sections">
          <button
            type="button"
            role="tab"
            class="vd-tab"
            :aria-selected="activeTab === 'users'"
            data-admin-tab="users"
            @click="activeTab = 'users'"
          >
            Registered Users <span>{{ dashboard.users.length }}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="vd-tab"
            :aria-selected="activeTab === 'emails'"
            data-admin-tab="emails"
            @click="activeTab = 'emails'; loadEmailLogs()"
          >
            2-Way Email Send &amp; Receive <span>{{ emailLogs.length }}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="vd-tab"
            :aria-selected="activeTab === 'events'"
            data-admin-tab="events"
            @click="activeTab = 'events'"
          >
            Activity Feed <span>{{ dashboard.events.length }}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="vd-tab"
            :aria-selected="activeTab === 'newsletter'"
            data-admin-tab="newsletter"
            @click="activeTab = 'newsletter'"
          >
            Daily Newsletter <span>{{ dashboard.summary.newsletterCount }}</span>
          </button>
        </div>

        <!-- TAB 1: REGISTERED USERS -->
        <div v-if="activeTab === 'users'" class="vd-panel bb-admin-panel" data-admin-users-panel>
          <form class="bb-admin-filters" @submit.prevent="loadDashboard()">
            <div class="vd-form__field" style="flex:1 1 220px">
              <label for="admin-user-search">Search users</label>
              <input
                id="admin-user-search"
                v-model="filterQ"
                type="search"
                placeholder="Name, email, phone, or source…"
              />
            </div>
            <div class="vd-form__field" style="flex:0 1 160px">
              <label for="admin-user-status">Status</label>
              <select id="admin-user-status" v-model="filterStatus" @change="loadDashboard()">
                <option value="all">All statuses</option>
                <option value="verified">Verified</option>
                <option value="pending">Pending 2FA</option>
                <option value="bounced">Bounced / Failed</option>
              </select>
            </div>
            <div class="vd-form__field" style="flex:0 1 160px">
              <label for="admin-user-days">Timeframe</label>
              <select id="admin-user-days" v-model="filterDays" @change="loadDashboard()">
                <option value="all">All time</option>
                <option value="1">Last 24 hours</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </select>
            </div>
            <button type="submit" class="vd-btn vd-btn--secondary vd-btn--sm" style="align-self:flex-end;height:44px">
              Filter
            </button>
          </form>

          <div class="bb-admin-table-wrap">
            <table class="bb-admin-table" data-admin-users-table>
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Status</th>
                  <th scope="col">Email Delivery</th>
                  <th scope="col">2FA</th>
                  <th scope="col">Locale / Source</th>
                  <th scope="col">Signed Up</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="!dashboard.users.length">
                  <td colspan="6" class="vd-muted" style="text-align:center;padding:24px">
                    No sign-ups match the selected filters yet.
                  </td>
                </tr>
                <tr v-for="u in dashboard.users" :key="u.id">
                  <td>
                    <div class="vd-stack" style="gap:2px">
                      <strong>{{ u.name }}</strong>
                      <span class="vd-mono vd-muted" style="font-size:12px">{{ u.email || u.phone }}</span>
                      <span v-if="u.email && u.phone" class="vd-mono vd-muted" style="font-size:11.5px">{{ u.phone }}</span>
                    </div>
                  </td>
                  <td>
                    <span class="vd-badge" :class="u.verified ? 'vd-badge--top' : 'vd-badge--cyan'">
                      {{ u.verified ? '✓ Verified' : 'Pending 2FA' }}
                    </span>
                  </td>
                  <td>
                    <span class="bb-status-pill" :class="`bb-status-pill--${statusTone(u.lastEmailStatus)}`">
                      {{ formatEmailStatus(u.lastEmailStatus) }}
                    </span>
                  </td>
                  <td class="vd-mono" style="font-size:12.5px">
                    {{ u.twoFactorEnabled ? u.twoFactorChannel.toUpperCase() : 'Off (verified)' }}
                  </td>
                  <td>
                    <div class="vd-stack" style="gap:2px;font-size:12.5px">
                      <span class="vd-mono">{{ u.locale }}</span>
                      <span class="vd-muted">{{ u.signupSource || 'direct' }}</span>
                    </div>
                  </td>
                  <td class="vd-mono vd-muted" style="font-size:12px;white-space:nowrap">
                    {{ formatDate(u.createdAt) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- TAB 2: 2-WAY EMAIL SEND & RECEIVE DIAGNOSTICS + RESEND LOGS -->
        <div v-else-if="activeTab === 'emails'" class="vd-stack" style="gap:20px" data-admin-emails-panel>
          <div class="bb-admin-two-col">
            <!-- Resend Configuration & Webhook Status -->
            <div class="vd-panel bb-admin-panel">
              <span class="vd-eyebrow">RESEND SEND &amp; RECEIVE READINESS</span>
              <h2 class="vd-heading" style="margin:0">Provider &amp; Webhook Status</h2>

              <dl class="bb-kv-list">
                <div>
                  <dt>Active Mailer</dt>
                  <dd class="vd-mono">{{ dashboard.mailerStatus?.provider || 'preview' }}</dd>
                </div>
                <div>
                  <dt>Sender (From)</dt>
                  <dd class="vd-mono">{{ dashboard.mailerStatus?.senderEmail || 'onboarding@resend.dev' }}</dd>
                </div>
                <div>
                  <dt>Reply-To</dt>
                  <dd class="vd-mono">{{ dashboard.mailerStatus?.replyTo || 'Not set (optional MAILER_REPLY_TO)' }}</dd>
                </div>
                <div>
                  <dt>Webhook Secret</dt>
                  <dd>
                    <span
                      class="bb-status-pill"
                      :class="dashboard.mailerStatus?.webhookSecretConfigured ? 'bb-status-pill--ok' : 'bb-status-pill--warn'"
                    >
                      {{ dashboard.mailerStatus?.webhookSecretConfigured ? '✓ RESEND_WEBHOOK_SECRET set' : 'Not configured yet' }}
                    </span>
                  </dd>
                </div>
              </dl>

              <div
                v-if="dashboard.mailerStatus?.usingResendSandboxSender"
                class="vd-form-error"
                role="alert"
              >
                Sandbox sender active (<code class="vd-mono">onboarding@resend.dev</code>): Resend only delivers to your own Resend account email until you verify <code class="vd-mono">bestclothingdeals.com</code> and set <code class="vd-mono">RESEND_FROM_EMAIL=auth@bestclothingdeals.com</code>.
              </div>

              <div class="bb-admin-setup-box">
                <span class="vd-eyebrow">RESEND WEBHOOK ENDPOINT (DELIVERY + INBOUND)</span>
                <div class="vd-row" style="gap:8px;flex-wrap:wrap;margin-top:6px">
                  <code class="vd-mono" style="font-size:12.5px;word-break:break-all" data-admin-webhook-url>
                    {{ dashboard.webhookUrl }}
                  </code>
                  <button type="button" class="vd-btn vd-btn--secondary vd-btn--sm" @click="copyWebhookUrl">
                    Copy URL
                  </button>
                </div>
                <p class="vd-muted" style="font-size:12.5px;margin:8px 0 0">
                  In Resend → Webhooks, subscribe to <code class="vd-mono">email.sent</code>, <code class="vd-mono">email.delivered</code>, <code class="vd-mono">email.bounced</code>, <code class="vd-mono">email.complained</code>, and <code class="vd-mono">email.received</code>, then save the signing secret in Netlify as <code class="vd-mono">RESEND_WEBHOOK_SECRET</code>.
                </p>
              </div>
            </div>

            <!-- Interactive Round-Trip Send & Receive Diagnostic Test -->
            <div class="vd-panel bb-admin-panel" data-admin-email-test>
              <span class="vd-eyebrow">ROUND-TRIP DIAGNOSTIC</span>
              <h2 class="vd-heading" style="margin:0">Confirm Sending &amp; Receiving</h2>
              <p class="vd-muted" style="font-size:13.5px;margin:0">
                Send a live test email with a 6-digit code and one-click link, check Resend domain verification, and confirm inbox receipt end-to-end.
              </p>

              <form class="vd-form" style="gap:12px" @submit.prevent="handleSendTestEmail">
                <div class="vd-form__field">
                  <label for="admin-test-email">Recipient email</label>
                  <input
                    id="admin-test-email"
                    v-model="testEmailTo"
                    type="email"
                    required
                    placeholder="info@bestclothingdeals.ca"
                  />
                </div>
                <button
                  type="submit"
                  class="vd-btn vd-btn--primary"
                  :disabled="testBusy"
                  data-admin-send-test
                >
                  {{ testBusy ? 'Sending test…' : 'Send Test Email & Check Resend' }}
                </button>
              </form>

              <div v-if="testResult" class="bb-admin-test-result" data-admin-test-result>
                <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
                  <strong class="vd-mono" style="font-size:13px">
                    Provider: {{ testResult.provider }} · From: {{ testResult.from }}
                  </strong>
                  <span v-if="testResult.messageId" class="vd-mono vd-muted" style="font-size:12px">
                    ID: {{ testResult.messageId }}
                  </span>
                </div>

                <!-- Resend Domains Check -->
                <div v-if="testResult.domains" style="margin-top:8px">
                  <div v-if="testResult.domains.domains?.length" class="vd-row" style="gap:6px;flex-wrap:wrap">
                    <span
                      v-for="d in testResult.domains.domains"
                      :key="d.id || d.name"
                      class="bb-status-pill"
                      :class="d.status === 'verified' ? 'bb-status-pill--ok' : 'bb-status-pill--warn'"
                    >
                      {{ d.name }}: {{ d.status }}
                    </span>
                  </div>
                  <p v-else-if="testResult.domains.reason" class="vd-muted" style="font-size:12px;margin:0">
                    Domains check: {{ testResult.domains.reason }}
                  </p>
                </div>

                <!-- Confirm Receipt Step -->
                <form
                  class="vd-row"
                  style="gap:8px;flex-wrap:wrap;margin-top:12px"
                  data-admin-test-confirm-form
                  @submit.prevent="handleConfirmTestCode"
                >
                  <label class="vd-sr" for="admin-test-code">6-digit test confirmation code</label>
                  <input
                    id="admin-test-code"
                    v-model="testConfirmCode"
                    type="text"
                    inputmode="numeric"
                    pattern="[0-9]{6}"
                    maxlength="6"
                    required
                    class="vd-facet-search bb-auth-otp"
                    placeholder="123456"
                  />
                  <button
                    type="submit"
                    class="vd-btn vd-btn--secondary vd-btn--sm"
                    :disabled="testBusy"
                    data-admin-confirm-test
                  >
                    Confirm Email Received
                  </button>
                </form>
              </div>
            </div>
          </div>

          <!-- Email Send & Receive Audit Log Table -->
          <div class="vd-panel bb-admin-panel">
            <div class="vd-row" style="justify-content:space-between;gap:12px;flex-wrap:wrap">
              <div>
                <span class="vd-eyebrow">EMAIL DELIVERY &amp; RECEIPT LEDGER</span>
                <h2 class="vd-heading" style="margin:2px 0 0">Outbound &amp; Inbound Email Logs</h2>
              </div>
              <div class="vd-row" style="gap:8px;flex-wrap:wrap">
                <select
                  v-model="emailDirection"
                  aria-label="Filter email direction"
                  class="vd-facet-search"
                  style="width:auto;margin:0"
                  @change="loadEmailLogs()"
                >
                  <option value="all">All directions</option>
                  <option value="outbound">Outbound (Sent)</option>
                  <option value="inbound">Inbound (Received)</option>
                </select>
                <button type="button" class="vd-btn vd-btn--secondary vd-btn--sm" @click="loadEmailLogs()">
                  Reload logs
                </button>
              </div>
            </div>

            <div class="bb-admin-table-wrap">
              <table class="bb-admin-table" data-admin-email-logs>
                <thead>
                  <tr>
                    <th scope="col">Direction / Flow</th>
                    <th scope="col">Recipient / Sender</th>
                    <th scope="col">Status</th>
                    <th scope="col">Provider / Message ID</th>
                    <th scope="col">Timestamp</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-if="!emailLogs.length">
                    <td colspan="6" class="vd-muted" style="text-align:center;padding:24px">
                      No email logs recorded yet. Send a test email above or register a user.
                    </td>
                  </tr>
                  <tr v-for="log in emailLogs" :key="log.id">
                    <td>
                      <div class="vd-stack" style="gap:2px">
                        <strong style="text-transform:uppercase;font-size:12px">{{ log.direction }}</strong>
                        <span class="vd-mono vd-muted" style="font-size:11.5px">{{ log.kind }}</span>
                      </div>
                    </td>
                    <td>
                      <div class="vd-stack" style="gap:2px">
                        <span class="vd-mono" style="font-size:12.5px">
                          {{ log.direction === 'inbound' ? `From: ${log.from}` : log.to }}
                        </span>
                        <span class="vd-muted" style="font-size:12px">{{ log.subject }}</span>
                        <span v-if="log.error" style="color:var(--stop);font-size:12px;font-weight:600">
                          {{ log.error }}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span class="bb-status-pill" :class="`bb-status-pill--${statusTone(log.status)}`">
                        {{ formatEmailStatus(log.status) }}
                      </span>
                    </td>
                    <td class="vd-mono vd-muted" style="font-size:11.5px">
                      <div>{{ log.provider }}</div>
                      <div v-if="log.messageId">{{ log.messageId }}</div>
                    </td>
                    <td class="vd-mono vd-muted" style="font-size:12px;white-space:nowrap">
                      {{ formatDate(log.updatedAt || log.createdAt) }}
                    </td>
                    <td>
                      <button
                        v-if="log.direction === 'outbound'"
                        type="button"
                        class="vd-btn vd-btn--secondary vd-btn--sm"
                        :disabled="refreshingLogId === log.id"
                        @click="handleRefreshEmailLog(log.id)"
                      >
                        {{ refreshingLogId === log.id ? 'Checking…' : 'Check status' }}
                      </button>
                      <span v-else class="vd-muted vd-mono" style="font-size:11.5px">Webhook</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- TAB 3: ACTIVITY FEED -->
        <div v-else-if="activeTab === 'events'" class="vd-panel bb-admin-panel" data-admin-events-panel>
          <div class="bb-admin-table-wrap">
            <table class="bb-admin-table">
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">User</th>
                  <th scope="col">Channel / Provider</th>
                  <th scope="col">Details</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="!dashboard.events.length">
                  <td colspan="5" class="vd-muted" style="text-align:center;padding:24px">
                    No sign-up events recorded yet.
                  </td>
                </tr>
                <tr v-for="evt in dashboard.events" :key="evt.id">
                  <td>
                    <span class="bb-status-pill" :class="`bb-status-pill--${eventTone(evt.type)}`">
                      {{ evt.type }}
                    </span>
                  </td>
                  <td>
                    <div class="vd-stack" style="gap:2px">
                      <strong>{{ evt.name || '—' }}</strong>
                      <span class="vd-mono vd-muted" style="font-size:12px">{{ evt.email || evt.phone }}</span>
                    </div>
                  </td>
                  <td class="vd-mono" style="font-size:12px">
                    {{ evt.channel }}<template v-if="evt.provider"> · {{ evt.provider }}</template>
                  </td>
                  <td class="vd-muted" style="font-size:12px">
                    {{ evt.meta?.error || evt.meta?.method || evt.meta?.signupSource || evt.locale }}
                  </td>
                  <td class="vd-mono vd-muted" style="font-size:12px;white-space:nowrap">
                    {{ formatDate(evt.createdAt) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- TAB 4: DAILY DROPS & WEEKLY NEWSLETTER -->
        <div v-else-if="activeTab === 'newsletter'" class="vd-stack" style="gap:20px" data-admin-newsletter-panel>
          <div class="vd-panel bb-admin-panel">
            <div class="vd-row" style="justify-content:space-between;gap:12px;flex-wrap:wrap">
              <div class="vd-stack" style="gap:4px">
                <span class="vd-eyebrow">NETLIFY SCHEDULED FUNCTIONS · DAILY 13:00 UTC (+ MONDAYS 13:30 UTC WEEKLY)</span>
                <h2 class="vd-heading" style="margin:0">Daily Drops Newsletter Controls</h2>
                <p class="vd-muted" style="font-size:13.5px;margin:0">
                  Active subscribers receive a personalized detailed Resend email showing today’s drops, exact dollar savings, 180-day record lows, sizes, and boutique shipping info.
                  <template v-if="dashboard.summary.newsletterCadenceCounts">
                    <span class="vd-mono">
                      ({{ dashboard.summary.newsletterCadenceCounts.daily }} daily ·
                      {{ dashboard.summary.newsletterCadenceCounts.dropsOnly }} drops-only ·
                      {{ dashboard.summary.newsletterCadenceCounts.weekly }} weekly)
                    </span>
                  </template>
                </p>
              </div>
              <div class="vd-row" style="gap:8px;flex-wrap:wrap">
                <button
                  type="button"
                  class="vd-btn vd-btn--secondary vd-btn--sm"
                  :disabled="digestBusy"
                  data-admin-send-digest-test
                  @click="handleSendWeeklyDigest(true)"
                >
                  {{ digestBusy ? 'Sending…' : 'Send Test Daily Newsletter to Me' }}
                </button>
                <button
                  type="button"
                  class="vd-btn vd-btn--primary vd-btn--sm"
                  :disabled="digestBusy"
                  data-admin-send-digest-all
                  @click="handleSendWeeklyDigest(false)"
                >
                  Send Daily Newsletter Now
                </button>
                <button
                  type="button"
                  class="vd-btn vd-btn--secondary vd-btn--sm"
                  data-admin-export-mailing-csv
                  @click="handleExportMailingCsv"
                >
                  Export Subscribers CSV ↓
                </button>
              </div>
            </div>

            <div class="bb-admin-table-wrap">
              <table class="bb-admin-table" data-admin-mailing-table>
                <thead>
                  <tr>
                    <th scope="col">Subscriber</th>
                    <th scope="col">Status</th>
                    <th scope="col">Cadence / Threshold</th>
                    <th scope="col">Following (Categories · Brands · Boutiques)</th>
                    <th scope="col">Digests Sent</th>
                    <th scope="col">Subscribed</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-if="!dashboard.newsletter.length">
                    <td colspan="6" class="vd-muted" style="text-align:center;padding:24px">
                      No mailing list subscribers yet.
                    </td>
                  </tr>
                  <tr v-for="n in dashboard.newsletter" :key="n.id || `${n.email}-${n.createdAt}`">
                    <td>
                      <div class="vd-stack" style="gap:2px">
                        <strong v-if="n.name">{{ n.name }}</strong>
                        <span class="vd-mono">{{ n.email }}</span>
                        <span class="vd-mono vd-muted" style="font-size:11.5px">{{ n.locale || 'en-ca' }}</span>
                      </div>
                    </td>
                    <td>
                      <span
                        class="bb-status-pill"
                        :class="n.status === 'unsubscribed' ? 'bb-status-pill--muted' : 'bb-status-pill--ok'"
                      >
                        {{ n.status === 'unsubscribed' ? 'Unsubscribed' : '✓ Active' }}
                      </span>
                    </td>
                    <td class="vd-mono" style="font-size:12px">
                      <div>{{ n.frequency === 'drops_only' ? 'Daily (Drops)' : n.frequency === 'weekly' ? 'Weekly' : 'Daily' }}</div>
                      <div class="vd-muted">Min -{{ n.minDiscountPct ?? 20 }}%</div>
                    </td>
                    <td>
                      <div class="vd-row" style="gap:4px;flex-wrap:wrap;max-width:340px">
                        <span
                          v-for="c in (n.followedCategories || [])"
                          :key="`c-${c}`"
                          class="bb-status-pill bb-status-pill--warn"
                        >
                          {{ c }}
                        </span>
                        <span
                          v-for="b in (n.followedBrands || [])"
                          :key="`b-${b}`"
                          class="bb-status-pill bb-status-pill--ok"
                        >
                          {{ b }}
                        </span>
                        <span
                          v-for="s in (n.followedShops || [])"
                          :key="`s-${s}`"
                          class="bb-status-pill bb-status-pill--muted"
                        >
                          {{ s }}
                        </span>
                        <span
                          v-if="!(n.followedCategories?.length || n.followedBrands?.length || n.followedShops?.length)"
                          class="vd-muted"
                          style="font-size:12px"
                        >
                          All market deals
                        </span>
                      </div>
                    </td>
                    <td class="vd-mono" style="font-size:12px">
                      <div>{{ n.digestsSentCount || 0 }}</div>
                      <div v-if="n.lastDigestSentAt" class="vd-muted" style="font-size:11px">
                        {{ formatDate(n.lastDigestSentAt) }}
                      </div>
                    </td>
                    <td class="vd-mono vd-muted" style="font-size:12px;white-space:nowrap">
                      {{ formatDate(n.createdAt) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div v-if="dashboard.digestRuns?.length" class="vd-panel bb-admin-panel">
            <span class="vd-eyebrow">DAILY NEWSLETTER DISPATCH HISTORY</span>
            <div class="bb-admin-table-wrap">
              <table class="bb-admin-table">
                <thead>
                  <tr>
                    <th scope="col">Run Time</th>
                    <th scope="col">Trigger</th>
                    <th scope="col">Sent</th>
                    <th scope="col">Skipped</th>
                    <th scope="col">Failed</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="run in dashboard.digestRuns" :key="run.id">
                    <td class="vd-mono">{{ formatDate(run.sentAt) }}</td>
                    <td class="vd-mono">{{ run.testOnly ? `${run.triggeredBy} (test)` : run.triggeredBy }}</td>
                    <td class="vd-mono">{{ run.sentCount }}</td>
                    <td class="vd-mono vd-muted">{{ run.skippedCount }}</td>
                    <td class="vd-mono">{{ run.failedCount }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';

const app = useAppStore();
const route = useRoute();
const router = useRouter();

const dashboard = ref(null);
const emailLogs = ref([]);
const forbiddenError = ref('');
const statusMsg = ref('');
const errorMsg = ref('');
const busy = ref(false);
const exporting = ref(false);
const activeTab = ref('users'); // users | emails | events | newsletter

const filterQ = ref('');
const filterStatus = ref('all');
const filterDays = ref('all');
const emailDirection = ref('all');

const testEmailTo = ref('');
const testBusy = ref(false);
const testResult = ref(null);
const testConfirmCode = ref('');
const refreshingLogId = ref('');
const digestBusy = ref(false);

const maxDailyCount = computed(() => {
  const series = dashboard.value?.dailySeries || [];
  let max = 1;
  for (const d of series) {
    if (d.started > max) max = d.started;
    if (d.verified > max) max = d.verified;
  }
  return max;
});

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString(app.locale === 'fr-ca' ? 'fr-CA' : 'en-CA', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(iso).slice(0, 16);
  }
}

function statusTone(status) {
  if (status === 'confirmed' || status === 'delivered' || status === 'received' || status === 'opened' || status === 'clicked') {
    return 'ok';
  }
  if (status === 'bounced' || status === 'failed' || status === 'complained') {
    return 'err';
  }
  if (status === 'sent' || status === 'queued' || status === 'delivery_delayed') {
    return 'warn';
  }
  return 'muted';
}

function eventTone(type) {
  if (type === 'signup_verified' || type === '2fa_login_verified' || type === 'magic_link_verified') return 'ok';
  if (type === 'signup_failed') return 'err';
  return 'warn';
}

function formatEmailStatus(status) {
  if (!status) return '—';
  const map = {
    confirmed: '✓ Confirmed',
    delivered: '✓ Delivered',
    sent: 'Sent',
    queued: 'Queued',
    delivery_delayed: 'Delayed',
    bounced: '⚠ Bounced',
    complained: '⚠ Spam Complaint',
    failed: '✕ Failed',
    received: '✓ Inbound Received',
    opened: 'Opened',
    clicked: 'Clicked',
  };
  return map[status] || status;
}

async function loadDashboard() {
  busy.value = true;
  errorMsg.value = '';
  forbiddenError.value = '';
  try {
    const res = await api.getAdminSignups({
      q: filterQ.value,
      status: filterStatus.value,
      days: filterDays.value,
    });
    dashboard.value = res;
    if (!testEmailTo.value && app.user?.email) {
      testEmailTo.value = app.user.email;
    }
    await loadEmailLogs();
  } catch (err) {
    if (/restricted|ADMIN_EMAILS|sign in/i.test(err.message)) {
      forbiddenError.value = err.message;
      dashboard.value = null;
    } else {
      errorMsg.value = err.message;
    }
  } finally {
    busy.value = false;
  }
}

async function loadEmailLogs() {
  try {
    const res = await api.getAdminEmailLogs({ direction: emailDirection.value });
    emailLogs.value = res.logs || [];
  } catch {}
}

async function handleExportCsv() {
  exporting.value = true;
  errorMsg.value = '';
  try {
    const csv = await api.downloadAdminSignupsCsv({
      q: filterQ.value,
      status: filterStatus.value,
      days: filterDays.value,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bestclothingdeals-signups-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    app.showToast('CSV exported!');
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    exporting.value = false;
  }
}

async function copyWebhookUrl() {
  const url = dashboard.value?.webhookUrl || '';
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    app.showToast('Webhook URL copied!');
  } catch {
    statusMsg.value = `Webhook URL: ${url}`;
  }
}

async function handleSendTestEmail() {
  testBusy.value = true;
  errorMsg.value = '';
  statusMsg.value = '';
  testResult.value = null;
  try {
    const res = await api.sendAdminTestEmail({
      to: testEmailTo.value,
      locale: app.locale,
    });
    testResult.value = res;
    testConfirmCode.value = '';
    statusMsg.value = `Diagnostic email sent to ${res.to} via ${res.provider}. Check your inbox and confirm receipt below.`;
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    testBusy.value = false;
  }
}

async function handleConfirmTestCode() {
  testBusy.value = true;
  errorMsg.value = '';
  try {
    await api.confirmAdminTestEmail({
      to: testResult.value?.to || testEmailTo.value,
      code: testConfirmCode.value,
    });
    testConfirmCode.value = '';
    statusMsg.value = 'Round-trip email sending & receiving confirmed!';
    app.showToast('Email send & receive confirmed!');
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    testBusy.value = false;
  }
}

async function handleRefreshEmailLog(id) {
  refreshingLogId.value = id;
  errorMsg.value = '';
  try {
    const res = await api.refreshAdminEmailLog(id);
    if (res.liveCheck?.reason) {
      statusMsg.value = res.liveCheck.reason;
    } else if (res.emailLog?.status) {
      statusMsg.value = `Latest delivery status: ${formatEmailStatus(res.emailLog.status)}`;
    }
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    refreshingLogId.value = '';
  }
}

async function handleConfirmTestQuery() {
  const token = String(route.query.confirmTest || '').trim();
  if (!token) return;
  activeTab.value = 'emails';
  try {
    await api.confirmAdminTestEmail({ token });
    statusMsg.value = 'Round-trip email sending & receiving confirmed via email link!';
    app.showToast('Email send & receive confirmed!');
    router.replace(`/${app.locale}/admin`);
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err.message;
  }
}

async function handleSendWeeklyDigest(testOnly) {
  digestBusy.value = true;
  errorMsg.value = '';
  statusMsg.value = '';
  try {
    const res = await api.sendAdminWeeklyDigest({ testOnly, force: !testOnly });
    const sent = res.run?.sentCount ?? 0;
    const skipped = res.run?.skippedCount ?? 0;
    const failed = res.run?.failedCount ?? 0;
    statusMsg.value = testOnly
      ? `Test daily newsletter sent to ${app.user?.email} (${res.results?.[0]?.dealsCount || 0} detailed drops).`
      : `Daily newsletter batch complete: ${sent} sent, ${skipped} skipped, ${failed} failed.`;
    app.showToast(testOnly ? 'Test newsletter sent!' : `Newsletter sent to ${sent} subscriber(s)!`);
    await loadDashboard();
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    digestBusy.value = false;
  }
}

async function handleExportMailingCsv() {
  errorMsg.value = '';
  try {
    const csv = await api.downloadAdminMailingListCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bestclothingdeals-mailing-list-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    app.showToast('Mailing list CSV exported!');
  } catch (err) {
    errorMsg.value = err.message;
  }
}

watch(() => route.query.confirmTest, () => handleConfirmTestQuery());

onMounted(() => {
  app.runPageLoad(async () => {
    await app.fetchCurrentUser();
    await loadDashboard();
    await handleConfirmTestQuery();
  });
});
</script>
