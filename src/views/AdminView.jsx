'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';

export default function AdminView() {
  const app = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [dashboard, setDashboard] = useState(null);
  const [emailLogs, setEmailLogs] = useState([]);
  const [forbiddenError, setForbiddenError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [activeTab, setActiveTab] = useState('users'); // users | emails | events | newsletter

  const [filterQ, setFilterQ] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterDays, setFilterDays] = useState('all');
  const [emailDirection, setEmailDirection] = useState('all');

  const [testEmailTo, setTestEmailTo] = useState('');
  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [testConfirmCode, setTestConfirmCode] = useState('');
  const [refreshingLogId, setRefreshingLogId] = useState('');
  const [digestBusy, setDigestBusy] = useState(false);

  const testEmailRef = useRef('');
  useEffect(() => {
    testEmailRef.current = testEmailTo;
  }, [testEmailTo]);

  const maxDailyCount = useMemo(() => {
    const series = dashboard?.dailySeries || [];
    let max = 1;
    for (const d of series) {
      if (d.started > max) max = d.started;
      if (d.verified > max) max = d.verified;
    }
    return max;
  }, [dashboard]);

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
    if (
      status === 'confirmed' ||
      status === 'delivered' ||
      status === 'received' ||
      status === 'opened' ||
      status === 'clicked'
    ) {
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
    if (
      type === 'signup_verified' ||
      type === '2fa_login_verified' ||
      type === 'magic_link_verified'
    ) {
      return 'ok';
    }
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

  const loadEmailLogs = useCallback(
    async (dirOverride) => {
      try {
        const res = await api.getAdminEmailLogs({
          direction: dirOverride ?? emailDirection,
        });
        setEmailLogs(res.logs || []);
      } catch {}
    },
    [emailDirection]
  );

  const loadDashboard = useCallback(
    async (overrides = {}) => {
      setBusy(true);
      setErrorMsg('');
      setForbiddenError('');
      try {
        const res = await api.getAdminSignups({
          q: overrides.q ?? filterQ,
          status: overrides.status ?? filterStatus,
          days: overrides.days ?? filterDays,
        });
        setDashboard(res);
        if (!testEmailRef.current && app.user?.email) {
          setTestEmailTo(app.user.email);
        }
        await loadEmailLogs(overrides.direction);
      } catch (err) {
        if (/restricted|ADMIN_EMAILS|sign in/i.test(err.message)) {
          setForbiddenError(err.message);
          setDashboard(null);
        } else {
          setErrorMsg(err.message);
        }
      } finally {
        setBusy(false);
      }
    },
    [app.user, filterDays, filterQ, filterStatus, loadEmailLogs]
  );

  const confirmTestParam = String(searchParams.get('confirmTest') || '').trim();
  const processedConfirmRef = useRef('');

  useEffect(() => {
    let active = true;
    async function init() {
      const u = await app.fetchCurrentUser({ force: true });
      if (!active) return;
      if (!testEmailRef.current && u?.email) {
        setTestEmailTo(u.email);
      }
      await loadDashboard();
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!confirmTestParam || processedConfirmRef.current === confirmTestParam) return;
    processedConfirmRef.current = confirmTestParam;
    let active = true;
    async function runConfirm() {
      setActiveTab('emails');
      try {
        await api.confirmAdminTestEmail({ token: confirmTestParam });
        if (!active) return;
        setStatusMsg('Round-trip email sending & receiving confirmed via email link!');
        app.showToast('Email send & receive confirmed!');
        router.replace(`/${app.locale}/admin`);
        await loadDashboard();
      } catch (err) {
        if (active) setErrorMsg(err.message);
      }
    }
    runConfirm();
    return () => {
      active = false;
    };
  }, [confirmTestParam]);

  async function handleExportCsv() {
    setExporting(true);
    setErrorMsg('');
    try {
      const csv = await api.downloadAdminSignupsCsv({
        q: filterQ,
        status: filterStatus,
        days: filterDays,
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
      setErrorMsg(err.message);
    } finally {
      setExporting(false);
    }
  }

  async function copyWebhookUrl() {
    const url = dashboard?.webhookUrl || '';
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      app.showToast('Webhook URL copied!');
    } catch {
      setStatusMsg(`Webhook URL: ${url}`);
    }
  }

  async function handleSendTestEmail(e) {
    e.preventDefault();
    setTestBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    setTestResult(null);
    try {
      const res = await api.sendAdminTestEmail({
        to: testEmailTo,
        locale: app.locale,
      });
      setTestResult(res);
      setTestConfirmCode('');
      setStatusMsg(
        `Diagnostic email sent to ${res.to} via ${res.provider}. Check your inbox and confirm receipt below.`
      );
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setTestBusy(false);
    }
  }

  async function handleConfirmTestCode(e) {
    e.preventDefault();
    setTestBusy(true);
    setErrorMsg('');
    try {
      await api.confirmAdminTestEmail({
        to: testResult?.to || testEmailTo,
        code: testConfirmCode,
      });
      setTestConfirmCode('');
      setStatusMsg('Round-trip email sending & receiving confirmed!');
      app.showToast('Email send & receive confirmed!');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setTestBusy(false);
    }
  }

  async function handleRefreshEmailLog(id) {
    setRefreshingLogId(id);
    setErrorMsg('');
    try {
      const res = await api.refreshAdminEmailLog(id);
      if (res.liveCheck?.reason) {
        setStatusMsg(res.liveCheck.reason);
      } else if (res.emailLog?.status) {
        setStatusMsg(`Latest delivery status: ${formatEmailStatus(res.emailLog.status)}`);
      }
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setRefreshingLogId('');
    }
  }

  async function handleSendWeeklyDigest(testOnly) {
    setDigestBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.sendAdminWeeklyDigest({ testOnly, force: !testOnly });
      const sent = res.run?.sentCount ?? 0;
      const skipped = res.run?.skippedCount ?? 0;
      const failed = res.run?.failedCount ?? 0;
      setStatusMsg(
        testOnly
          ? `Test daily newsletter sent to ${app.user?.email} (${res.results?.[0]?.dealsCount || 0} detailed drops).`
          : `Daily newsletter batch complete: ${sent} sent, ${skipped} skipped, ${failed} failed.`
      );
      app.showToast(
        testOnly ? 'Test newsletter sent!' : `Newsletter sent to ${sent} subscriber(s)!`
      );
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setDigestBusy(false);
    }
  }

  async function handleExportMailingCsv() {
    setErrorMsg('');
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
      setErrorMsg(err.message);
    }
  }

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
        </span>
        <span className="vd-crumbs__item" aria-current="page">
          {app.t('adminTitle')}
        </span>
      </nav>

      <section className="vd-section bb-admin-section">
        {forbiddenError ? (
          <div className="vd-panel bb-admin-restricted" data-admin-restricted="">
            <span className="vd-eyebrow">ADMIN ACCESS RESTRICTED</span>
            <h1 className="vd-display-l">{app.t('adminTitle')}</h1>
            <p className="vd-muted" style={{ maxWidth: '640px', fontSize: '15px' }}>
              {forbiddenError}
            </p>
            <div className="bb-admin-setup-box">
              <strong>How to unlock this dashboard on Netlify or locally:</strong>
              <ol className="bb-auth-list" style={{ marginTop: '8px' }}>
                <li>
                  Add{' '}
                  <code className="vd-mono">
                    ADMIN_EMAILS={app.user?.email || 'info@bestclothingdeals.ca'}
                  </code>{' '}
                  in <strong>Netlify → Site configuration → Environment variables</strong> (or your
                  local <code className="vd-mono">.env</code>).
                </li>
                <li>
                  Redeploy (or restart the local server) and sign in with your verified 2-way
                  account.
                </li>
              </ol>
            </div>
            <div className="vd-row" style={{ gap: '10px', flexWrap: 'wrap' }}>
              <Link href={`/${app.locale}/signin`} className="vd-btn vd-btn--primary">
                Go to Account Portal
              </Link>
              <Link href={`/${app.locale}/deals`} className="vd-btn vd-btn--secondary">
                Browse Deals
              </Link>
            </div>
          </div>
        ) : dashboard ? (
          <div className="vd-stack" style={{ gap: '24px' }} data-admin-dashboard="">
            <div className="bb-admin-head">
              <div className="vd-stack" style={{ gap: '4px' }}>
                <span className="vd-eyebrow">ADMIN · NETLIFY BLOBS + RESEND TELEMETRY</span>
                <h1 className="vd-display-l" style={{ margin: 0 }}>
                  User Sign-Ups &amp; 2-Way Email Health
                </h1>
              </div>
              <div className="vd-row" style={{ gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="vd-btn vd-btn--secondary vd-btn--sm"
                  disabled={busy}
                  data-admin-refresh=""
                  onClick={() => loadDashboard()}
                >
                  {busy ? 'Refreshing…' : 'Refresh data'}
                </button>
                <button
                  type="button"
                  className="vd-btn vd-btn--primary vd-btn--sm"
                  disabled={exporting}
                  data-admin-export-csv=""
                  onClick={handleExportCsv}
                >
                  {exporting ? 'Exporting…' : 'Export Sign-Ups CSV ↓'}
                </button>
              </div>
            </div>

            {statusMsg && (
              <div className="bb-auth-notice bb-auth-notice--ok" role="status">
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div className="vd-form-error" role="alert">
                {errorMsg}
              </div>
            )}

            <div className="bb-admin-kpis" data-admin-kpis="">
              <article className="vd-panel bb-kpi-card">
                <span className="vd-eyebrow">TOTAL SIGN-UPS</span>
                <strong className="bb-kpi-card__val" data-kpi-total="">
                  {dashboard.summary.totalUsers}
                </strong>
                <span className="vd-mono vd-muted" style={{ fontSize: '12px' }}>
                  +{dashboard.summary.signupsToday} today · {dashboard.summary.signups7d} (7d)
                </span>
              </article>
              <article className="vd-panel bb-kpi-card">
                <span className="vd-eyebrow">VERIFIED ACCOUNTS</span>
                <strong className="bb-kpi-card__val" data-kpi-verified="">
                  {dashboard.summary.verifiedUsers}
                </strong>
                <span className="vd-mono vd-muted" style={{ fontSize: '12px' }}>
                  {dashboard.summary.verificationRatePct}% confirmed ·{' '}
                  {dashboard.summary.pendingUsers} pending
                </span>
              </article>
              <article className="vd-panel bb-kpi-card">
                <span className="vd-eyebrow">2FA PROTECTED</span>
                <strong className="bb-kpi-card__val">{dashboard.summary.twoFactorUsers}</strong>
                <span className="vd-mono vd-muted" style={{ fontSize: '12px' }}>
                  {dashboard.summary.signups30d} sign-ups (30d)
                </span>
              </article>
              <article className="vd-panel bb-kpi-card">
                <span className="vd-eyebrow">EMAILS CONFIRMED</span>
                <strong className="bb-kpi-card__val" data-kpi-emails-confirmed="">
                  {dashboard.summary.emailCounts.confirmed}
                </strong>
                <span className="vd-mono vd-muted" style={{ fontSize: '12px' }}>
                  {dashboard.summary.emailCounts.delivered} delivered ·{' '}
                  {dashboard.summary.emailCounts.bounced + dashboard.summary.emailCounts.failed}{' '}
                  failed/bounced
                </span>
              </article>
              <article className="vd-panel bb-kpi-card">
                <span className="vd-eyebrow">INBOUND RECEIVED</span>
                <strong className="bb-kpi-card__val" data-kpi-inbound="">
                  {dashboard.summary.emailCounts.received}
                </strong>
                <span className="vd-mono vd-muted" style={{ fontSize: '12px' }}>
                  Newsletter: {dashboard.summary.newsletterCount}
                </span>
              </article>
            </div>

            <div className="vd-panel bb-admin-chart-panel" data-admin-chart="">
              <div
                className="vd-row"
                style={{ justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}
              >
                <div>
                  <span className="vd-eyebrow">14-DAY SIGN-UP VELOCITY</span>
                  <h2 className="vd-heading" style={{ margin: '2px 0 0' }}>
                    Daily Sign-Ups vs. 2-Way Verified
                  </h2>
                </div>
                <div className="vd-row" style={{ gap: '14px', fontSize: '12.5px' }}>
                  <span className="bb-legend-dot bb-legend-dot--started">Started</span>
                  <span className="bb-legend-dot bb-legend-dot--verified">Verified</span>
                </div>
              </div>

              <div
                className="bb-bar-chart"
                role="img"
                aria-label={`14-day sign-up chart: ${dashboard.summary.totalUsers} total sign-ups, ${dashboard.summary.verifiedUsers} verified`}
              >
                {dashboard.dailySeries.map((day) => (
                  <div key={day.date} className="bb-bar-col">
                    <div className="bb-bar-col__tracks">
                      <span
                        className="bb-bar bb-bar--started"
                        style={{
                          height: `${Math.max(
                            day.started ? 10 : 3,
                            Math.round((day.started / maxDailyCount) * 100)
                          )}%`,
                        }}
                        title={`${day.date}: ${day.started} started`}
                      />
                      <span
                        className="bb-bar bb-bar--verified"
                        style={{
                          height: `${Math.max(
                            day.verified ? 10 : 3,
                            Math.round((day.verified / maxDailyCount) * 100)
                          )}%`,
                        }}
                        title={`${day.date}: ${day.verified} verified`}
                      />
                    </div>
                    <span className="bb-bar-col__label">{day.date.slice(5)}</span>
                    <span className="bb-bar-col__num">
                      {day.verified}/{day.started}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="vd-tabs" role="tablist" aria-label="Admin sections">
              <button
                type="button"
                role="tab"
                className="vd-tab"
                aria-selected={activeTab === 'users'}
                data-admin-tab="users"
                onClick={() => setActiveTab('users')}
              >
                Registered Users <span>{dashboard.users.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                className="vd-tab"
                aria-selected={activeTab === 'emails'}
                data-admin-tab="emails"
                onClick={() => {
                  setActiveTab('emails');
                  loadEmailLogs();
                }}
              >
                2-Way Email Send &amp; Receive <span>{emailLogs.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                className="vd-tab"
                aria-selected={activeTab === 'events'}
                data-admin-tab="events"
                onClick={() => setActiveTab('events')}
              >
                Activity Feed <span>{dashboard.events.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                className="vd-tab"
                aria-selected={activeTab === 'newsletter'}
                data-admin-tab="newsletter"
                onClick={() => setActiveTab('newsletter')}
              >
                Daily Newsletter <span>{dashboard.summary.newsletterCount}</span>
              </button>
            </div>

            {activeTab === 'users' && (
              <div className="vd-panel bb-admin-panel" data-admin-users-panel="">
                <form
                  className="bb-admin-filters"
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadDashboard();
                  }}
                >
                  <div className="vd-form__field" style={{ flex: '1 1 220px' }}>
                    <label htmlFor="admin-user-search">Search users</label>
                    <input
                      id="admin-user-search"
                      value={filterQ}
                      onChange={(e) => setFilterQ(e.target.value)}
                      type="search"
                      placeholder="Name, email, phone, or source…"
                    />
                  </div>
                  <div className="vd-form__field" style={{ flex: '0 1 160px' }}>
                    <label htmlFor="admin-user-status">Status</label>
                    <select
                      id="admin-user-status"
                      value={filterStatus}
                      onChange={(e) => {
                        setFilterStatus(e.target.value);
                        loadDashboard({ status: e.target.value });
                      }}
                    >
                      <option value="all">All statuses</option>
                      <option value="verified">Verified</option>
                      <option value="pending">Pending 2FA</option>
                      <option value="bounced">Bounced / Failed</option>
                    </select>
                  </div>
                  <div className="vd-form__field" style={{ flex: '0 1 160px' }}>
                    <label htmlFor="admin-user-days">Timeframe</label>
                    <select
                      id="admin-user-days"
                      value={filterDays}
                      onChange={(e) => {
                        setFilterDays(e.target.value);
                        loadDashboard({ days: e.target.value });
                      }}
                    >
                      <option value="all">All time</option>
                      <option value="1">Last 24 hours</option>
                      <option value="7">Last 7 days</option>
                      <option value="30">Last 30 days</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="vd-btn vd-btn--secondary vd-btn--sm"
                    style={{ alignSelf: 'flex-end', height: '44px' }}
                  >
                    Filter
                  </button>
                </form>

                <div className="bb-admin-table-wrap">
                  <table className="bb-admin-table" data-admin-users-table="">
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
                      {!dashboard.users.length ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="vd-muted"
                            style={{ textAlign: 'center', padding: '24px' }}
                          >
                            No sign-ups match the selected filters yet.
                          </td>
                        </tr>
                      ) : (
                        dashboard.users.map((u) => (
                          <tr key={u.id}>
                            <td>
                              <div className="vd-stack" style={{ gap: '2px' }}>
                                <strong>{u.name}</strong>
                                <span className="vd-mono vd-muted" style={{ fontSize: '12px' }}>
                                  {u.email || u.phone}
                                </span>
                                {u.email && u.phone && (
                                  <span className="vd-mono vd-muted" style={{ fontSize: '11.5px' }}>
                                    {u.phone}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td>
                              <span
                                className={`vd-badge ${
                                  u.verified ? 'vd-badge--top' : 'vd-badge--cyan'
                                }`}
                              >
                                {u.verified ? '✓ Verified' : 'Pending 2FA'}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`bb-status-pill bb-status-pill--${statusTone(
                                  u.lastEmailStatus
                                )}`}
                              >
                                {formatEmailStatus(u.lastEmailStatus)}
                              </span>
                            </td>
                            <td className="vd-mono" style={{ fontSize: '12.5px' }}>
                              {u.twoFactorEnabled
                                ? u.twoFactorChannel.toUpperCase()
                                : 'Off (verified)'}
                            </td>
                            <td>
                              <div className="vd-stack" style={{ gap: '2px', fontSize: '12.5px' }}>
                                <span className="vd-mono">{u.locale}</span>
                                <span className="vd-muted">{u.signupSource || 'direct'}</span>
                              </div>
                            </td>
                            <td
                              className="vd-mono vd-muted"
                              style={{ fontSize: '12px', whiteSpace: 'nowrap' }}
                            >
                              {formatDate(u.createdAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'emails' && (
              <div className="vd-stack" style={{ gap: '20px' }} data-admin-emails-panel="">
                <div className="bb-admin-two-col">
                  <div className="vd-panel bb-admin-panel">
                    <span className="vd-eyebrow">RESEND SEND &amp; RECEIVE READINESS</span>
                    <h2 className="vd-heading" style={{ margin: 0 }}>
                      Provider &amp; Webhook Status
                    </h2>

                    <dl className="bb-kv-list">
                      <div>
                        <dt>Active Mailer</dt>
                        <dd className="vd-mono">{dashboard.mailerStatus?.provider || 'preview'}</dd>
                      </div>
                      <div>
                        <dt>Sender (From)</dt>
                        <dd className="vd-mono">
                          {dashboard.mailerStatus?.senderEmail || 'onboarding@resend.dev'}
                        </dd>
                      </div>
                      <div>
                        <dt>Reply-To</dt>
                        <dd className="vd-mono">
                          {dashboard.mailerStatus?.replyTo || 'Not set (optional MAILER_REPLY_TO)'}
                        </dd>
                      </div>
                      <div>
                        <dt>Webhook Secret</dt>
                        <dd>
                          <span
                            className={`bb-status-pill ${
                              dashboard.mailerStatus?.webhookSecretConfigured
                                ? 'bb-status-pill--ok'
                                : 'bb-status-pill--warn'
                            }`}
                          >
                            {dashboard.mailerStatus?.webhookSecretConfigured
                              ? '✓ RESEND_WEBHOOK_SECRET set'
                              : 'Not configured yet'}
                          </span>
                        </dd>
                      </div>
                    </dl>

                    {dashboard.mailerStatus?.usingResendSandboxSender && (
                      <div className="vd-form-error" role="alert">
                        Sandbox sender active (<code className="vd-mono">onboarding@resend.dev</code>
                        ): Resend only delivers to your own Resend account email until you verify{' '}
                        <code className="vd-mono">bestclothingdeals.com</code> and set{' '}
                        <code className="vd-mono">RESEND_FROM_EMAIL=auth@bestclothingdeals.com</code>
                        .
                      </div>
                    )}

                    <div className="bb-admin-setup-box">
                      <span className="vd-eyebrow">
                        RESEND WEBHOOK ENDPOINT (DELIVERY + INBOUND)
                      </span>
                      <div
                        className="vd-row"
                        style={{ gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}
                      >
                        <code
                          className="vd-mono"
                          style={{ fontSize: '12.5px', wordBreak: 'break-all' }}
                          data-admin-webhook-url=""
                        >
                          {dashboard.webhookUrl}
                        </code>
                        <button
                          type="button"
                          className="vd-btn vd-btn--secondary vd-btn--sm"
                          onClick={copyWebhookUrl}
                        >
                          Copy URL
                        </button>
                      </div>
                      <p className="vd-muted" style={{ fontSize: '12.5px', margin: '8px 0 0' }}>
                        In Resend → Webhooks, subscribe to{' '}
                        <code className="vd-mono">email.sent</code>,{' '}
                        <code className="vd-mono">email.delivered</code>,{' '}
                        <code className="vd-mono">email.bounced</code>,{' '}
                        <code className="vd-mono">email.complained</code>, and{' '}
                        <code className="vd-mono">email.received</code>, then save the signing
                        secret in Netlify as <code className="vd-mono">RESEND_WEBHOOK_SECRET</code>.
                      </p>
                    </div>
                  </div>

                  <div className="vd-panel bb-admin-panel" data-admin-email-test="">
                    <span className="vd-eyebrow">ROUND-TRIP DIAGNOSTIC</span>
                    <h2 className="vd-heading" style={{ margin: 0 }}>
                      Confirm Sending &amp; Receiving
                    </h2>
                    <p className="vd-muted" style={{ fontSize: '13.5px', margin: 0 }}>
                      Send a live test email with a 6-digit code and one-click link, check Resend
                      domain verification, and confirm inbox receipt end-to-end.
                    </p>

                    <form
                      className="vd-form"
                      style={{ gap: '12px' }}
                      onSubmit={handleSendTestEmail}
                    >
                      <div className="vd-form__field">
                        <label htmlFor="admin-test-email">Recipient email</label>
                        <input
                          id="admin-test-email"
                          value={testEmailTo}
                          onChange={(e) => setTestEmailTo(e.target.value)}
                          type="email"
                          required
                          placeholder="info@bestclothingdeals.ca"
                        />
                      </div>
                      <button
                        type="submit"
                        className="vd-btn vd-btn--primary"
                        disabled={testBusy}
                        data-admin-send-test=""
                      >
                        {testBusy ? 'Sending test…' : 'Send Test Email & Check Resend'}
                      </button>
                    </form>

                    {testResult && (
                      <div className="bb-admin-test-result" data-admin-test-result="">
                        <div
                          className="vd-row"
                          style={{
                            justifyContent: 'space-between',
                            gap: '8px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <strong className="vd-mono" style={{ fontSize: '13px' }}>
                            Provider: {testResult.provider} · From: {testResult.from}
                          </strong>
                          {testResult.messageId && (
                            <span className="vd-mono vd-muted" style={{ fontSize: '12px' }}>
                              ID: {testResult.messageId}
                            </span>
                          )}
                        </div>

                        {testResult.domains && (
                          <div style={{ marginTop: '8px' }}>
                            {testResult.domains.domains?.length ? (
                              <div className="vd-row" style={{ gap: '6px', flexWrap: 'wrap' }}>
                                {testResult.domains.domains.map((d) => (
                                  <span
                                    key={d.id || d.name}
                                    className={`bb-status-pill ${
                                      d.status === 'verified'
                                        ? 'bb-status-pill--ok'
                                        : 'bb-status-pill--warn'
                                    }`}
                                  >
                                    {d.name}: {d.status}
                                  </span>
                                ))}
                              </div>
                            ) : testResult.domains.reason ? (
                              <p className="vd-muted" style={{ fontSize: '12px', margin: 0 }}>
                                Domains check: {testResult.domains.reason}
                              </p>
                            ) : null}
                          </div>
                        )}

                        <form
                          className="vd-row"
                          style={{ gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}
                          data-admin-test-confirm-form=""
                          onSubmit={handleConfirmTestCode}
                        >
                          <label className="vd-sr" htmlFor="admin-test-code">
                            6-digit test confirmation code
                          </label>
                          <input
                            id="admin-test-code"
                            value={testConfirmCode}
                            onChange={(e) => setTestConfirmCode(e.target.value)}
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]{6}"
                            maxLength={6}
                            required
                            className="vd-facet-search bb-auth-otp"
                            placeholder="123456"
                          />
                          <button
                            type="submit"
                            className="vd-btn vd-btn--secondary vd-btn--sm"
                            disabled={testBusy}
                            data-admin-confirm-test=""
                          >
                            Confirm Email Received
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </div>

                <div className="vd-panel bb-admin-panel">
                  <div
                    className="vd-row"
                    style={{ justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}
                  >
                    <div>
                      <span className="vd-eyebrow">EMAIL DELIVERY &amp; RECEIPT LEDGER</span>
                      <h2 className="vd-heading" style={{ margin: '2px 0 0' }}>
                        Outbound &amp; Inbound Email Logs
                      </h2>
                    </div>
                    <div className="vd-row" style={{ gap: '8px', flexWrap: 'wrap' }}>
                      <select
                        value={emailDirection}
                        onChange={(e) => {
                          setEmailDirection(e.target.value);
                          loadEmailLogs(e.target.value);
                        }}
                        aria-label="Filter email direction"
                        className="vd-facet-search"
                        style={{ width: 'auto', margin: 0 }}
                      >
                        <option value="all">All directions</option>
                        <option value="outbound">Outbound (Sent)</option>
                        <option value="inbound">Inbound (Received)</option>
                      </select>
                      <button
                        type="button"
                        className="vd-btn vd-btn--secondary vd-btn--sm"
                        onClick={() => loadEmailLogs()}
                      >
                        Reload logs
                      </button>
                    </div>
                  </div>

                  <div className="bb-admin-table-wrap">
                    <table className="bb-admin-table" data-admin-email-logs="">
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
                        {!emailLogs.length ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="vd-muted"
                              style={{ textAlign: 'center', padding: '24px' }}
                            >
                              No email logs recorded yet. Send a test email above or register a
                              user.
                            </td>
                          </tr>
                        ) : (
                          emailLogs.map((log) => (
                            <tr key={log.id}>
                              <td>
                                <div className="vd-stack" style={{ gap: '2px' }}>
                                  <strong
                                    style={{ textTransform: 'uppercase', fontSize: '12px' }}
                                  >
                                    {log.direction}
                                  </strong>
                                  <span className="vd-mono vd-muted" style={{ fontSize: '11.5px' }}>
                                    {log.kind}
                                  </span>
                                </div>
                              </td>
                              <td>
                                <div className="vd-stack" style={{ gap: '2px' }}>
                                  <span className="vd-mono" style={{ fontSize: '12.5px' }}>
                                    {log.direction === 'inbound' ? `From: ${log.from}` : log.to}
                                  </span>
                                  <span className="vd-muted" style={{ fontSize: '12px' }}>
                                    {log.subject}
                                  </span>
                                  {log.error && (
                                    <span
                                      style={{
                                        color: 'var(--stop)',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                      }}
                                    >
                                      {log.error}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>
                                <span
                                  className={`bb-status-pill bb-status-pill--${statusTone(
                                    log.status
                                  )}`}
                                >
                                  {formatEmailStatus(log.status)}
                                </span>
                              </td>
                              <td className="vd-mono vd-muted" style={{ fontSize: '11.5px' }}>
                                <div>{log.provider}</div>
                                {log.messageId && <div>{log.messageId}</div>}
                              </td>
                              <td
                                className="vd-mono vd-muted"
                                style={{ fontSize: '12px', whiteSpace: 'nowrap' }}
                              >
                                {formatDate(log.updatedAt || log.createdAt)}
                              </td>
                              <td>
                                {log.direction === 'outbound' ? (
                                  <button
                                    type="button"
                                    className="vd-btn vd-btn--secondary vd-btn--sm"
                                    disabled={refreshingLogId === log.id}
                                    onClick={() => handleRefreshEmailLog(log.id)}
                                  >
                                    {refreshingLogId === log.id ? 'Checking…' : 'Check status'}
                                  </button>
                                ) : (
                                  <span className="vd-muted vd-mono" style={{ fontSize: '11.5px' }}>
                                    Webhook
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'events' && (
              <div className="vd-panel bb-admin-panel" data-admin-events-panel="">
                <div className="bb-admin-table-wrap">
                  <table className="bb-admin-table">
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
                      {!dashboard.events.length ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="vd-muted"
                            style={{ textAlign: 'center', padding: '24px' }}
                          >
                            No sign-up events recorded yet.
                          </td>
                        </tr>
                      ) : (
                        dashboard.events.map((evt) => (
                          <tr key={evt.id}>
                            <td>
                              <span
                                className={`bb-status-pill bb-status-pill--${eventTone(evt.type)}`}
                              >
                                {evt.type}
                              </span>
                            </td>
                            <td>
                              <div className="vd-stack" style={{ gap: '2px' }}>
                                <strong>{evt.name || '—'}</strong>
                                <span className="vd-mono vd-muted" style={{ fontSize: '12px' }}>
                                  {evt.email || evt.phone}
                                </span>
                              </div>
                            </td>
                            <td className="vd-mono" style={{ fontSize: '12px' }}>
                              {evt.channel}
                              {evt.provider ? ` · ${evt.provider}` : ''}
                            </td>
                            <td className="vd-muted" style={{ fontSize: '12px' }}>
                              {evt.meta?.error ||
                                evt.meta?.method ||
                                evt.meta?.signupSource ||
                                evt.locale}
                            </td>
                            <td
                              className="vd-mono vd-muted"
                              style={{ fontSize: '12px', whiteSpace: 'nowrap' }}
                            >
                              {formatDate(evt.createdAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'newsletter' && (
              <div className="vd-stack" style={{ gap: '20px' }} data-admin-newsletter-panel="">
                <div className="vd-panel bb-admin-panel">
                  <div
                    className="vd-row"
                    style={{ justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}
                  >
                    <div className="vd-stack" style={{ gap: '4px' }}>
                      <span className="vd-eyebrow">
                        NETLIFY SCHEDULED FUNCTIONS · DAILY 13:00 UTC (+ MONDAYS 13:30 UTC WEEKLY)
                      </span>
                      <h2 className="vd-heading" style={{ margin: 0 }}>
                        Daily Drops Newsletter Controls
                      </h2>
                      <p className="vd-muted" style={{ fontSize: '13.5px', margin: 0 }}>
                        Active subscribers receive a personalized detailed Resend email showing
                        today’s drops, exact dollar savings, 180-day record lows, sizes, and
                        boutique shipping info.
                        {dashboard.summary.newsletterCadenceCounts && (
                          <span className="vd-mono">
                            {' '}
                            ({dashboard.summary.newsletterCadenceCounts.daily} daily ·{' '}
                            {dashboard.summary.newsletterCadenceCounts.dropsOnly} drops-only ·{' '}
                            {dashboard.summary.newsletterCadenceCounts.weekly} weekly)
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="vd-row" style={{ gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="vd-btn vd-btn--secondary vd-btn--sm"
                        disabled={digestBusy}
                        data-admin-send-digest-test=""
                        onClick={() => handleSendWeeklyDigest(true)}
                      >
                        {digestBusy ? 'Sending…' : 'Send Test Daily Newsletter to Me'}
                      </button>
                      <button
                        type="button"
                        className="vd-btn vd-btn--primary vd-btn--sm"
                        disabled={digestBusy}
                        data-admin-send-digest-all=""
                        onClick={() => handleSendWeeklyDigest(false)}
                      >
                        Send Daily Newsletter Now
                      </button>
                      <button
                        type="button"
                        className="vd-btn vd-btn--secondary vd-btn--sm"
                        data-admin-export-mailing-csv=""
                        onClick={handleExportMailingCsv}
                      >
                        Export Subscribers CSV ↓
                      </button>
                    </div>
                  </div>

                  <div className="bb-admin-table-wrap">
                    <table className="bb-admin-table" data-admin-mailing-table="">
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
                        {!dashboard.newsletter.length ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="vd-muted"
                              style={{ textAlign: 'center', padding: '24px' }}
                            >
                              No mailing list subscribers yet.
                            </td>
                          </tr>
                        ) : (
                          dashboard.newsletter.map((n) => (
                            <tr key={n.id || `${n.email}-${n.createdAt}`}>
                              <td>
                                <div className="vd-stack" style={{ gap: '2px' }}>
                                  {n.name && <strong>{n.name}</strong>}
                                  <span className="vd-mono">{n.email}</span>
                                  <span className="vd-mono vd-muted" style={{ fontSize: '11.5px' }}>
                                    {n.locale || 'en-ca'}
                                  </span>
                                </div>
                              </td>
                              <td>
                                <span
                                  className={`bb-status-pill ${
                                    n.status === 'unsubscribed'
                                      ? 'bb-status-pill--muted'
                                      : 'bb-status-pill--ok'
                                  }`}
                                >
                                  {n.status === 'unsubscribed' ? 'Unsubscribed' : '✓ Active'}
                                </span>
                              </td>
                              <td className="vd-mono" style={{ fontSize: '12px' }}>
                                <div>
                                  {n.frequency === 'drops_only'
                                    ? 'Daily (Drops)'
                                    : n.frequency === 'weekly'
                                      ? 'Weekly'
                                      : 'Daily'}
                                </div>
                                <div className="vd-muted">Min -{n.minDiscountPct ?? 20}%</div>
                              </td>
                              <td>
                                <div
                                  className="vd-row"
                                  style={{ gap: '4px', flexWrap: 'wrap', maxWidth: '340px' }}
                                >
                                  {(n.followedCategories || []).map((c) => (
                                    <span key={`c-${c}`} className="bb-status-pill bb-status-pill--warn">
                                      {c}
                                    </span>
                                  ))}
                                  {(n.followedBrands || []).map((b) => (
                                    <span key={`b-${b}`} className="bb-status-pill bb-status-pill--ok">
                                      {b}
                                    </span>
                                  ))}
                                  {(n.followedShops || []).map((s) => (
                                    <span key={`s-${s}`} className="bb-status-pill bb-status-pill--muted">
                                      {s}
                                    </span>
                                  ))}
                                  {!(
                                    n.followedCategories?.length ||
                                    n.followedBrands?.length ||
                                    n.followedShops?.length
                                  ) && (
                                    <span className="vd-muted" style={{ fontSize: '12px' }}>
                                      All market deals
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="vd-mono" style={{ fontSize: '12px' }}>
                                <div>{n.digestsSentCount || 0}</div>
                                {n.lastDigestSentAt && (
                                  <div className="vd-muted" style={{ fontSize: '11px' }}>
                                    {formatDate(n.lastDigestSentAt)}
                                  </div>
                                )}
                              </td>
                              <td
                                className="vd-mono vd-muted"
                                style={{ fontSize: '12px', whiteSpace: 'nowrap' }}
                              >
                                {formatDate(n.createdAt)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {dashboard.digestRuns?.length > 0 && (
                  <div className="vd-panel bb-admin-panel">
                    <span className="vd-eyebrow">DAILY NEWSLETTER DISPATCH HISTORY</span>
                    <div className="bb-admin-table-wrap">
                      <table className="bb-admin-table">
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
                          {dashboard.digestRuns.map((run) => (
                            <tr key={run.id}>
                              <td className="vd-mono">{formatDate(run.sentAt)}</td>
                              <td className="vd-mono">
                                {run.testOnly ? `${run.triggeredBy} (test)` : run.triggeredBy}
                              </td>
                              <td className="vd-mono">{run.sentCount}</td>
                              <td className="vd-mono vd-muted">{run.skippedCount}</td>
                              <td className="vd-mono">{run.failedCount}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="vd-panel bb-admin-panel" aria-busy="true">
            <span className="vd-eyebrow">ADMIN TELEMETRY</span>
            <h1 className="vd-display-l">{app.t('adminTitle')}</h1>
            <p className="vd-muted">{app.t('loadingPage')}</p>
          </div>
        )}
      </section>
    </div>
  );
}
