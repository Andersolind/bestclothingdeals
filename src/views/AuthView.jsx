'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { trackEvent, getSignupAttribution } from '../utils/analytics.js';
import BrandLogo from '../components/BrandLogo.jsx';

export default function AuthView({ gated = false }) {
  const app = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState('signin'); // signin | register | magic | reset
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [magicSent, setMagicSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [otpChannel, setOtpChannel] = useState('email'); // email | sms
  const [otpSentDestination, setOtpSentDestination] = useState('');
  const [regTwoFactor, setRegTwoFactor] = useState(true);
  const [regTwoFactorChannel, setRegTwoFactorChannel] = useState('email');
  const [regDailyNewsletter, setRegDailyNewsletter] = useState(true);

  // 2FA login challenge state (Factor 2)
  const [pending2fa, setPending2fa] = useState(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const twoFactorInputRef = useRef(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownTimerRef = useRef(null);
  const statusPollTimerRef = useRef(null);
  const statusPollInFlightRef = useRef(false);
  const pending2faRef = useRef(null);
  const userRef = useRef(app.user);

  // Signed-in 2FA setup state
  const [setupChannel, setSetupChannel] = useState('email');
  const [setupPhone, setSetupPhone] = useState('');
  const [setupCode, setSetupCode] = useState('');
  const [setupCodeSent, setSetupCodeSent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    pending2faRef.current = pending2fa;
  }, [pending2fa]);

  useEffect(() => {
    userRef.current = app.user;
  }, [app.user]);

  const resolveSafeRedirect = useCallback(() => {
    const raw = String(searchParams.get('redirect') || '').trim();
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '';
    if (!/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/|$)/i.test(raw)) return '';
    if (/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)\/(signin|login)(\/|\?|$)/i.test(raw)) return '';
    return raw;
  }, [searchParams]);

  const redirectAfterAuth = useCallback(() => {
    const target = resolveSafeRedirect();
    if (target) {
      router.replace(target);
    }
  }, [resolveSafeRedirect, router]);

  function switchGateLocale(nextLocale) {
    if (app.locale === nextLocale) return;
    const rawRedirect = resolveSafeRedirect();
    const nextRedirect = rawRedirect
      ? rawRedirect.replace(/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(?=\/|$)/i, `/${nextLocale}`)
      : '';
    router.replace(
      nextRedirect
        ? `/${nextLocale}/signin?redirect=${encodeURIComponent(nextRedirect)}`
        : `/${nextLocale}/signin`
    );
  }

  const portalHeading = useMemo(() => {
    if (mode === 'register') return app.t('authTabRegister');
    if (mode === 'magic') return app.t('authTabMagic');
    if (mode === 'reset') return app.t('authTabReset');
    return app.t('authSignInTitle');
  }, [mode, app]);

  const userInitials = useMemo(() => {
    const n = String(app.user?.name || app.user?.email || app.user?.phone || 'B').trim();
    const parts = n.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return n.slice(0, 2).toUpperCase();
  }, [app.user]);

  const startResendCooldown = useCallback((seconds = 30) => {
    if (cooldownTimerRef.current) {
      clearInterval(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
    const startVal = Math.max(0, Number(seconds) || 0);
    setResendCooldown(startVal);
    if (startVal <= 0) return;
    cooldownTimerRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownTimerRef.current) {
            clearInterval(cooldownTimerRef.current);
            cooldownTimerRef.current = null;
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const syncSetupDefaults = useCallback((u) => {
    const activeUser = u || userRef.current;
    if (!activeUser) return;
    setSetupChannel(activeUser.twoFactorChannel === 'sms' || !activeUser.email ? 'sms' : 'email');
    setSetupPhone(activeUser.phone || '');
  }, []);

  const switchMode = useCallback((next) => {
    setMode(next);
    setErrorMsg('');
    setStatusMsg('');
    if (next !== 'reset') setResetToken('');
  }, []);

  const stopStatusPolling = useCallback(() => {
    if (statusPollTimerRef.current) {
      clearInterval(statusPollTimerRef.current);
      statusPollTimerRef.current = null;
    }
    statusPollInFlightRef.current = false;
  }, []);

  const pollTwoFactorStatusOnce = useCallback(async () => {
    const currentChallenge = pending2faRef.current;
    const token = currentChallenge?.challengeToken;
    if (!token || statusPollInFlightRef.current || userRef.current) return;
    statusPollInFlightRef.current = true;
    try {
      const res = await api.auth2faStatus({ challengeToken: token });
      if (!pending2faRef.current || pending2faRef.current.challengeToken !== token) return;

      if (res.status === 'approved' && res.user) {
        stopStatusPolling();
        startResendCooldown(0);
        const ch = pending2faRef.current.channel;
        app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
        syncSetupDefaults(res.user);
        setPending2fa(null);
        setTwoFactorCode('');
        setStatusMsg(app.t('auth2faLoginVerified'));
        if (res.isNewSignupVerified) {
          trackEvent('sign_up', {
            method: 'password_2fa',
            channel: ch,
            verification_method: 'auto_poll',
            locale: app.locale,
          });
        }
        trackEvent('two_factor_verified', {
          channel: ch,
          method: 'auto_poll',
          locale: app.locale,
        });
        app.showToast(app.t('authSignedInToast', { name: res.user.name }));
        redirectAfterAuth();
        return;
      }

      if (res.status === 'expired') {
        stopStatusPolling();
        return;
      }

      setPending2fa((prev) => {
        if (!prev || prev.challengeToken !== token) return prev;
        return {
          ...prev,
          deliveryStatus: res.deliveryStatus || prev.deliveryStatus,
          delivered: Boolean(res.delivered),
          bounced: Boolean(res.bounced),
          bounceReason: res.bounceReason || '',
          deliveredAt: res.deliveredAt || null,
          senderEmail: res.senderEmail || prev.senderEmail || '',
          messageId: res.messageId || prev.messageId || null,
        };
      });
    } catch {
      // Non-fatal: keep polling until user verifies or cancels
    } finally {
      statusPollInFlightRef.current = false;
    }
  }, [app, redirectAfterAuth, startResendCooldown, stopStatusPolling, syncSetupDefaults]);

  const startStatusPolling = useCallback(
    (challengeToken) => {
      stopStatusPolling();
      if (!challengeToken) return;
      statusPollTimerRef.current = setInterval(() => {
        pollTwoFactorStatusOnce();
      }, 3000);
    },
    [pollTwoFactorStatusOnce, stopStatusPolling]
  );

  const setPendingChallenge = useCallback(
    (res) => {
      const nextChallenge = {
        challengeToken: res.challengeToken,
        channel: res.channel,
        maskedDestination: res.maskedDestination,
        availableChannels: res.availableChannels || [res.channel],
        deliveryProvider: res.deliveryProvider || res.mailerProvider || 'preview',
        deliveryStatus: res.deliveryStatus || 'sent',
        delivered: res.deliveryStatus === 'delivered' || res.deliveryStatus === 'confirmed',
        bounced: res.deliveryStatus === 'bounced' || res.deliveryStatus === 'failed',
        bounceReason: '',
        senderEmail: res.senderEmail || '',
        messageId: res.messageId || null,
        isSignup: Boolean(res.requiresEmailConfirmation),
      };
      pending2faRef.current = nextChallenge;
      setPending2fa(nextChallenge);
      setTwoFactorCode('');
      startResendCooldown(res.cooldownSeconds || 30);
      startStatusPolling(res.challengeToken);
      setStatusMsg(app.t('auth2faSentNotice', { dest: res.maskedDestination }));
      setTimeout(() => twoFactorInputRef.current?.focus(), 0);
    },
    [app, startResendCooldown, startStatusPolling]
  );

  function cancelTwoFactor() {
    stopStatusPolling();
    setPending2fa(null);
    setTwoFactorCode('');
    setErrorMsg('');
    setStatusMsg('');
    startResendCooldown(0);
  }

  const qMode = String(searchParams.get('mode') || '').toLowerCase();
  const qToken = String(searchParams.get('token') || '').trim();
  const processedTokenRef = useRef('');

  useEffect(() => {
    if (qToken && ['2fa', 'verify', 'magic'].includes(qMode)) return;
    let active = true;
    async function init() {
      const u = await app.fetchCurrentUser({ force: true });
      if (active && u) syncSetupDefaults(u);
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (app.user) syncSetupDefaults(app.user);
  }, [app.user, syncSetupDefaults]);

  useEffect(() => {
    let active = true;

    async function handleQueryToken() {
      if (!qToken) {
        if (['signin', 'register', 'magic', 'reset'].includes(qMode)) {
          setMode(qMode);
        }
        return;
      }

      const tokenKey = `${qMode}:${qToken}`;
      if (processedTokenRef.current === tokenKey) return;
      processedTokenRef.current = tokenKey;

      if (qMode === 'reset') {
        setMode('reset');
        setResetToken(qToken);
        setStatusMsg(app.t('authResetLinkReady'));
        return;
      }

      if (qMode === '2fa') {
        setBusy(true);
        setErrorMsg('');
        try {
          const res = await api.authVerify2fa({ token: qToken });
          if (!active) return;
          stopStatusPolling();
          app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
          syncSetupDefaults(res.user);
          setPending2fa(null);
          setTwoFactorCode('');
          startResendCooldown(0);
          setStatusMsg(app.t('auth2faLoginVerified'));
          if (res.isNewSignupVerified) {
            trackEvent('sign_up', {
              method: 'password_2fa',
              channel: 'email',
              verification_method: 'link',
              locale: app.locale,
            });
          }
          trackEvent('two_factor_verified', {
            channel: 'email',
            method: 'link',
            locale: app.locale,
          });
          app.showToast(app.t('authSignedInToast', { name: res.user.name }));
          router.replace(resolveSafeRedirect() || `/${app.locale}/signin`);
        } catch (err) {
          if (active) setErrorMsg(err.message);
        } finally {
          if (active) setBusy(false);
        }
        return;
      }

      if (qMode === 'verify' || qMode === 'magic') {
        setBusy(true);
        setErrorMsg('');
        try {
          const res = await api.authVerify({ token: qToken });
          if (!active) return;
          app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
          syncSetupDefaults(res.user);
          setStatusMsg(app.t('authVerifiedSuccess'));
          app.showToast(app.t('authVerifiedSuccess'));
          router.replace(resolveSafeRedirect() || `/${app.locale}/signin`);
        } catch (err) {
          if (active) setErrorMsg(err.message);
        } finally {
          if (active) setBusy(false);
        }
      }
    }

    handleQueryToken();
    return () => {
      active = false;
    };
  }, [qMode, qToken]);

  useEffect(() => {
    return () => {
      stopStatusPolling();
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
      }
    };
  }, [stopStatusPolling]);

  async function submitLogin(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.authLogin({
        identifier: email,
        email,
        password,
        locale: app.locale,
      });
      setPassword('');
      if (res.requiresTwoFactor && res.challengeToken) {
        setPendingChallenge(res);
        trackEvent('two_factor_challenge_sent', {
          channel: res.channel,
          provider: res.deliveryProvider || res.mailerProvider || 'preview',
          locale: app.locale,
        });
        return;
      }
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
      syncSetupDefaults(res.user);
      trackEvent('login', { method: 'password', locale: app.locale });
      app.showToast(app.t('authSignedInToast', { name: res.user.name }));
      redirectAfterAuth();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitRegister(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.authRegister({
        name,
        email,
        phone,
        password,
        locale: app.locale,
        twoFactorEnabled: regTwoFactor,
        twoFactorChannel: regTwoFactorChannel,
        subscribeDailyNewsletter: regDailyNewsletter,
        signupSource: getSignupAttribution(),
      });
      setPassword('');
      trackEvent('sign_up_started', {
        method: regTwoFactor ? 'password_2fa' : 'password_verified',
        channel: regTwoFactorChannel,
        locale: app.locale,
      });
      if (res.requiresTwoFactor && res.challengeToken) {
        setPendingChallenge(res);
        trackEvent('two_factor_challenge_sent', {
          channel: res.channel,
          provider: res.deliveryProvider || res.mailerProvider || 'preview',
          locale: app.locale,
        });
        return;
      }
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
      syncSetupDefaults(res.user);
      setStatusMsg(app.t('authRegisteredNotice', { email: res.user.email }));
      app.showToast(app.t('authSignedInToast', { name: res.user.name }));
    } catch (err) {
      setErrorMsg(err.message);
      trackEvent('sign_up_error', { stage: 'register', locale: app.locale });
    } finally {
      setBusy(false);
    }
  }

  async function submitTwoFactorCode(e) {
    e.preventDefault();
    if (!pending2fa?.challengeToken) return;
    setBusy(true);
    setErrorMsg('');
    const activeChannel = pending2fa.channel;
    try {
      const res = await api.authVerify2fa({
        challengeToken: pending2fa.challengeToken,
        code: twoFactorCode,
      });
      stopStatusPolling();
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
      syncSetupDefaults(res.user);
      setPending2fa(null);
      setTwoFactorCode('');
      startResendCooldown(0);
      setStatusMsg(app.t('auth2faLoginVerified'));
      if (res.isNewSignupVerified) {
        trackEvent('sign_up', {
          method: 'password_2fa',
          channel: activeChannel,
          verification_method: 'code',
          locale: app.locale,
        });
      }
      trackEvent('two_factor_verified', {
        channel: activeChannel,
        method: 'code',
        locale: app.locale,
      });
      app.showToast(app.t('authSignedInToast', { name: res.user.name }));
      redirectAfterAuth();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleResend2fa(channel) {
    if (!pending2fa?.challengeToken) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.authResend2fa({
        challengeToken: pending2fa.challengeToken,
        channel,
        locale: app.locale,
      });
      setPendingChallenge(res);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitSetup2fa(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.authSetup2fa({
        channel: setupChannel,
        phone: setupChannel === 'sms' ? setupPhone : undefined,
        locale: app.locale,
      });
      setSetupCodeSent(true);
      setSetupCode('');
      setStatusMsg(app.t('auth2faSetupSentNotice', { dest: res.maskedDestination }));
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitConfirm2fa(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.authConfirm2fa({
        channel: setupChannel,
        phone: setupChannel === 'sms' ? setupPhone : undefined,
        code: setupCode,
      });
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
      syncSetupDefaults(res.user);
      setSetupCodeSent(false);
      setSetupCode('');
      setStatusMsg(app.t('auth2faEnabledSuccess'));
      app.showToast(app.t('auth2faEnabledSuccess'));
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable2fa() {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.authDisable2fa();
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
      setSetupCodeSent(false);
      setStatusMsg(app.t('auth2faDisabledNotice'));
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitMagicRequest(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const payload =
        otpChannel === 'sms'
          ? { channel: 'sms', phone, locale: app.locale, signupSource: getSignupAttribution() }
          : { channel: 'email', email, locale: app.locale, signupSource: getSignupAttribution() };
      const res = await api.authMagicLink(payload);
      setMagicSent(true);
      setOtpSentDestination(res.phone || res.email || '');
      setStatusMsg(
        otpChannel === 'sms'
          ? app.t('authSmsCodeSentNotice', { dest: res.maskedDestination || phone })
          : app.t('authMagicSentNotice', { email })
      );
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitMagicCode(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const payload =
        otpChannel === 'sms'
          ? { phone: otpSentDestination || phone, code: verifyCode, purpose: 'magic' }
          : { email, code: verifyCode, purpose: 'magic' };
      const res = await api.authVerify(payload);
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
      syncSetupDefaults(res.user);
      setVerifyCode('');
      app.showToast(app.t('authSignedInToast', { name: res.user.name }));
      redirectAfterAuth();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitInlineVerifyCode(e) {
    e.preventDefault();
    if (!app.user?.email) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.authVerify({
        email: app.user.email,
        code: verifyCode,
        purpose: 'verify',
      });
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
      syncSetupDefaults(res.user);
      setVerifyCode('');
      setStatusMsg(app.t('authVerifiedSuccess'));
      app.showToast(app.t('authVerifiedSuccess'));
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleResendVerification() {
    setBusy(true);
    setErrorMsg('');
    try {
      await api.authResendVerification({ locale: app.locale });
      setStatusMsg(app.t('authVerificationResent'));
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitForgotPassword(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await api.authForgotPassword({ email, locale: app.locale });
      setResetSent(true);
      setStatusMsg(app.t('authResetSentNotice'));
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitResetPassword(e) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const payload = resetToken
        ? { token: resetToken, password: newPassword }
        : { email, code: verifyCode, password: newPassword };
      const res = await api.authResetPassword(payload);
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
      syncSetupDefaults(res.user);
      setNewPassword('');
      setVerifyCode('');
      setResetToken('');
      setStatusMsg(app.t('authPasswordUpdated'));
      app.showToast(app.t('authPasswordUpdated'));
      router.replace(`/${app.locale}/signin`);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await app.logout();
      setPending2fa(null);
      setSetupCodeSent(false);
      setStatusMsg(app.t('authSignedOutNotice'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={gated ? 'bb-auth-gated-wrap' : undefined}>
      {!gated && (
        <nav className="vd-crumbs" aria-label="Breadcrumb">
          <span className="vd-crumbs__item">
            <Link href={`/${app.locale}`}>Best Clothing Deals</Link>
          </span>
          <span className="vd-crumbs__item" aria-current="page">
            {app.user ? app.t('authAccountTitle') : app.t('authSignInTitle')}
          </span>
        </nav>
      )}

      {gated && (
        <div className="bb-auth-gate__bar">
          <BrandLogo disabled />
          <div className="bb-auth-gate__tools">
            <div className="vd-toggle bb-locale-toggle" role="group" aria-label="Region and language">
              {[
                { code: 'fr-ca', label: 'FR', title: 'Canada (Français · CAD)' },
                { code: 'en-ca', label: 'EN', title: 'Canada (English · CAD)' },
                { code: 'en-us', label: 'US', title: 'United States (USD)' },
                { code: 'en-gb', label: 'UK', title: 'United Kingdom (GBP)' },
                { code: 'pt-pt', label: 'PT', title: 'Portugal (EUR · IVA incl.)' },
                { code: 'it-it', label: 'IT', title: 'Italy (EUR · IVA incl.)' },
              ].map((loc) => (
                <button
                  key={loc.code}
                  type="button"
                  aria-pressed={app.locale === loc.code}
                  title={loc.title}
                  onClick={() => switchGateLocale(loc.code)}
                >
                  {loc.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="vd-icon-btn bb-act-icon"
              aria-label={app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')}
              title={app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')}
              onClick={app.toggleTheme}
            >
              {app.theme === 'dark' ? (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />
                </svg>
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      )}

      <section className={`vd-section bb-auth-section${gated ? ' bb-auth-section--gated' : ''}`}>
        {app.user ? (
          <div className="bb-auth-grid">
            <div className="vd-panel bb-auth-card" data-auth-dashboard="">
              <div className="bb-auth-profile">
                <span className="bb-auth-avatar" aria-hidden="true">
                  {userInitials}
                </span>
                <div className="vd-stack" style={{ gap: '4px', minWidth: 0 }}>
                  <div className="vd-row" style={{ gap: '8px', flexWrap: 'wrap' }}>
                    <h1 className="vd-heading" style={{ margin: 0 }}>
                      {app.user.name}
                    </h1>
                    <span
                      className={`vd-badge ${
                        app.user.verified || app.user.phoneVerified ? 'vd-badge--top' : 'vd-badge--cyan'
                      }`}
                      data-auth-verified-badge=""
                    >
                      {app.user.verified || app.user.phoneVerified
                        ? `✓ ${app.t('authVerifiedBadge')}`
                        : app.t('authUnverifiedBadge')}
                    </span>
                    {app.user.twoFactorEnabled && (
                      <span className="vd-badge vd-badge--top" data-auth-2fa-badge="">
                        ✓{' '}
                        {app.t('auth2faActiveBadge', {
                          channel:
                            app.user.twoFactorChannel === 'sms'
                              ? app.t('authChannelSms')
                              : app.t('authChannelEmail'),
                        })}
                      </span>
                    )}
                  </div>
                  {app.user.email && (
                    <span className="vd-mono vd-muted" data-auth-user-email="">
                      {app.user.email}
                    </span>
                  )}
                  {app.user.phone && (
                    <span className="vd-mono vd-muted" data-auth-user-phone="">
                      {app.user.phone}
                    </span>
                  )}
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

              {app.user.email && !app.user.verified && (
                <div className="bb-auth-verify-box">
                  <div className="vd-stack" style={{ gap: '4px' }}>
                    <strong>{app.t('authVerifyPromptTitle')}</strong>
                    <span className="vd-muted" style={{ fontSize: '13.5px' }}>
                      {app.t('authVerifyPromptSub')}
                    </span>
                  </div>
                  <form
                    className="vd-row"
                    style={{ gap: '8px', flexWrap: 'wrap' }}
                    onSubmit={submitInlineVerifyCode}
                  >
                    <label className="vd-sr" htmlFor="inline-verify-code">
                      {app.t('authCodeLabel')}
                    </label>
                    <input
                      id="inline-verify-code"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      className="vd-facet-search bb-auth-otp"
                      placeholder={app.t('authCodePlaceholder')}
                    />
                    <button type="submit" className="vd-btn vd-btn--primary vd-btn--sm" disabled={busy}>
                      {app.t('authVerifyBtn')}
                    </button>
                    <button
                      type="button"
                      className="vd-btn vd-btn--secondary vd-btn--sm"
                      disabled={busy}
                      onClick={handleResendVerification}
                    >
                      {app.t('authResendBtn')}
                    </button>
                  </form>
                </div>
              )}

              <div className="bb-auth-2fa-panel" data-auth-2fa-panel="">
                <div
                  className="vd-row"
                  style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}
                >
                  <div className="vd-stack" style={{ gap: '2px' }}>
                    <span className="vd-eyebrow">{app.t('authSecurityEyebrow')}</span>
                    <strong style={{ fontSize: '16px' }}>{app.t('auth2faPanelTitle')}</strong>
                  </div>
                  {app.user.twoFactorEnabled && (
                    <button
                      type="button"
                      className="vd-btn vd-btn--secondary vd-btn--sm"
                      data-2fa-disable=""
                      disabled={busy}
                      onClick={handleDisable2fa}
                    >
                      {app.t('auth2faDisableBtn')}
                    </button>
                  )}
                </div>
                <p className="vd-muted" style={{ fontSize: '13.5px', margin: 0 }}>
                  {app.t('auth2faPanelSub')}
                </p>

                <div
                  className="bb-channel-group"
                  role="group"
                  aria-label={app.t('auth2faChannelLabel')}
                >
                  {app.user.email && (
                    <button
                      type="button"
                      className="bb-channel-btn"
                      aria-pressed={setupChannel === 'email'}
                      data-2fa-setup-channel="email"
                      onClick={() => {
                        setSetupChannel('email');
                        setSetupCodeSent(false);
                      }}
                    >
                      {app.t('authChannelEmail')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="bb-channel-btn"
                    aria-pressed={setupChannel === 'sms'}
                    data-2fa-setup-channel="sms"
                    onClick={() => {
                      setSetupChannel('sms');
                      setSetupCodeSent(false);
                    }}
                  >
                    {app.t('authChannelSms')}
                  </button>
                </div>

                <form className="vd-form" style={{ gap: '12px' }} onSubmit={submitSetup2fa}>
                  {setupChannel === 'sms' && (
                    <div className="vd-form__field">
                      <label htmlFor="auth-2fa-phone">{app.t('authPhoneLabel')}</label>
                      <input
                        id="auth-2fa-phone"
                        value={setupPhone}
                        onChange={(e) => setSetupPhone(e.target.value)}
                        type="tel"
                        autoComplete="tel"
                        required
                        placeholder="+1 905-555-0199"
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    className="vd-btn vd-btn--secondary vd-btn--sm"
                    data-2fa-send-setup=""
                    disabled={busy}
                    style={{ alignSelf: 'flex-start' }}
                  >
                    {busy ? app.t('authWorking') : app.t('auth2faSendSetupBtn')}
                  </button>
                </form>

                {setupCodeSent && (
                  <form
                    className="vd-row bb-auth-step2"
                    style={{ gap: '8px', flexWrap: 'wrap' }}
                    onSubmit={submitConfirm2fa}
                  >
                    <label className="vd-sr" htmlFor="auth-2fa-setup-code">
                      {app.t('authOtpCodeLabel')}
                    </label>
                    <input
                      id="auth-2fa-setup-code"
                      value={setupCode}
                      onChange={(e) => setSetupCode(e.target.value)}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      className="vd-facet-search bb-auth-otp"
                      placeholder={app.t('authCodePlaceholder')}
                    />
                    <button
                      type="submit"
                      className="vd-btn vd-btn--primary vd-btn--sm"
                      data-2fa-confirm-setup=""
                      disabled={busy}
                    >
                      {app.t('auth2faConfirmBtn')}
                    </button>
                  </form>
                )}
              </div>

              <div className="bb-auth-quick">
                <Link href={`/${app.locale}/saved`} rel="nofollow" className="bb-auth-tile">
                  <span className="vd-eyebrow">{app.t('navWardrobe')}</span>
                  <strong>{app.savedSlugs.length}</strong>
                </Link>
                <Link href={`/${app.locale}/alerts`} rel="nofollow" className="bb-auth-tile">
                  <span className="vd-eyebrow">{app.t('navAlerts')}</span>
                  <strong>{app.alertsCount}</strong>
                </Link>
                <Link href={`/${app.locale}/builder`} className="bb-auth-tile">
                  <span className="vd-eyebrow">{app.t('navBuilder')}</span>
                  <strong>{app.buildKit.length}</strong>
                </Link>
                <Link
                  href={`/${app.locale}/mailing-list`}
                  rel="nofollow"
                  className="bb-auth-tile"
                  data-auth-mailing-link=""
                >
                  <span className="vd-eyebrow">DAILY DROPS</span>
                  <strong>Newsletter →</strong>
                </Link>
                {app.user.isAdmin && (
                  <Link
                    href={`/${app.locale}/admin`}
                    rel="nofollow"
                    className="bb-auth-tile bb-auth-tile--admin"
                    data-auth-admin-link=""
                  >
                    <span className="vd-eyebrow">ADMIN</span>
                    <strong>Sign-Ups →</strong>
                  </Link>
                )}
              </div>

              <div
                className="vd-row"
                style={{
                  justifyContent: 'flex-end',
                  gap: '10px',
                  flexWrap: 'wrap',
                  paddingTop: '12px',
                  borderTop: '1px solid var(--line)',
                }}
              >
                <button
                  type="button"
                  className="vd-btn vd-btn--secondary vd-btn--sm"
                  data-auth-logout=""
                  disabled={busy}
                  onClick={handleLogout}
                >
                  {app.t('authSignOutBtn')}
                </button>
              </div>
            </div>

            <aside className="vd-panel bb-auth-info">
              <span className="vd-eyebrow">{app.t('authPerksEyebrow')}</span>
              <h2 className="vd-heading">{app.t('authPortalBenefitsTitle')}</h2>
              <ul className="bb-auth-list">
                <li>{app.t('authBenefit1')}</li>
                <li>{app.t('authBenefit2')}</li>
                <li>{app.t('authBenefit3')}</li>
              </ul>
              <Link
                href={`/${app.locale}/deals`}
                className="vd-btn vd-btn--primary"
                style={{ marginTop: 'auto' }}
              >
                {app.t('allDeals')} →
              </Link>
            </aside>
          </div>
        ) : (
          <div className="bb-auth-grid">
            {pending2fa ? (
              <div className="vd-panel bb-auth-card" data-auth-2fa-challenge="">
                <div className="vd-stack" style={{ gap: '6px' }}>
                  <div
                    className="vd-row"
                    style={{ justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}
                  >
                    <span className="vd-eyebrow">
                      {pending2fa.channel === 'sms'
                        ? app.t('authCheckTextsEyebrow')
                        : app.t('authCheckInboxEyebrow')}
                    </span>
                    <span className="vd-badge vd-badge--cyan">{app.t('authCodeExpiresBadge')}</span>
                  </div>
                  <h1 className="vd-display-l">{app.t('auth2faChallengeTitle')}</h1>
                  <p className="vd-muted" style={{ fontSize: '14.5px' }} data-2fa-destination="">
                    {app.t('auth2faChallengeSub', {
                      channel:
                        pending2fa.channel === 'sms'
                          ? app.t('authChannelSms')
                          : app.t('authChannelEmail'),
                      dest: pending2fa.maskedDestination,
                    })}
                  </p>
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

                {pending2fa.channel === 'email' && (
                  <div className="bb-delivery-tracker" data-2fa-delivery-tracker="">
                    <ol className="bb-delivery-steps">
                      <li className="bb-delivery-step is-done">
                        <span className="bb-delivery-step__dot" aria-hidden="true">
                          ✓
                        </span>
                        <div className="bb-delivery-step__body">
                          <strong>{app.t('auth2faStepSent')}</strong>
                          <span className="vd-muted" style={{ fontSize: '12px' }}>
                            {pending2fa.maskedDestination}
                          </span>
                        </div>
                      </li>
                      <li
                        className={`bb-delivery-step ${
                          pending2fa.bounced
                            ? 'is-error'
                            : pending2fa.delivered
                              ? 'is-done'
                              : 'is-active'
                        }`}
                        data-2fa-delivery-step=""
                      >
                        <span className="bb-delivery-step__dot" aria-hidden="true">
                          {pending2fa.bounced ? '!' : pending2fa.delivered ? '✓' : '…'}
                        </span>
                        <div className="bb-delivery-step__body">
                          <strong>
                            {pending2fa.bounced
                              ? app.t('auth2faStepBounced')
                              : pending2fa.delivered
                                ? app.t('auth2faStepDelivered')
                                : app.t('auth2faStepWaitingDelivery')}
                          </strong>
                          <span className="vd-muted" style={{ fontSize: '12px' }}>
                            {pending2fa.bounced
                              ? pending2fa.bounceReason || app.t('auth2faBounceHint')
                              : pending2fa.delivered
                                ? app.t('auth2faDeliveredHint')
                                : app.t('auth2faAutoUnlockHint')}
                          </span>
                        </div>
                      </li>
                      <li className="bb-delivery-step">
                        <span className="bb-delivery-step__dot" aria-hidden="true">
                          3
                        </span>
                        <div className="bb-delivery-step__body">
                          <strong>{app.t('auth2faStepConfirmed')}</strong>
                        </div>
                      </li>
                    </ol>
                  </div>
                )}

                {pending2fa.bounced && (
                  <div className="vd-form-error" role="alert" data-2fa-bounce-alert="">
                    {pending2fa.bounceReason || app.t('auth2faBounceHint')}
                  </div>
                )}

                <form className="vd-form" onSubmit={submitTwoFactorCode}>
                  <div className="vd-form__field">
                    <label htmlFor="auth-2fa-code">{app.t('authOtpCodeLabel')}</label>
                    <input
                      id="auth-2fa-code"
                      ref={twoFactorInputRef}
                      value={twoFactorCode}
                      onChange={(e) =>
                        setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      className="bb-auth-otp"
                      placeholder={app.t('authCodePlaceholder')}
                    />
                  </div>
                  <button
                    type="submit"
                    className="vd-btn vd-btn--primary vd-btn--block"
                    data-auth-submit="2fa-verify"
                    disabled={busy}
                  >
                    {busy ? app.t('authWorking') : app.t('auth2faVerifyLoginBtn')}
                  </button>
                </form>

                <div
                  className="vd-row"
                  style={{
                    gap: '8px',
                    flexWrap: 'wrap',
                    paddingTop: '10px',
                    borderTop: '1px solid var(--line)',
                  }}
                >
                  <button
                    type="button"
                    className="vd-btn vd-btn--secondary vd-btn--sm"
                    data-2fa-resend=""
                    disabled={busy || resendCooldown > 0}
                    onClick={() => handleResend2fa(pending2fa.channel)}
                  >
                    {resendCooldown > 0
                      ? app.t('auth2faResendWait', { s: resendCooldown })
                      : app.t('auth2faResendBtn')}
                  </button>
                  {pending2fa.availableChannels.includes('sms') && pending2fa.channel !== 'sms' && (
                    <button
                      type="button"
                      className="vd-btn vd-btn--secondary vd-btn--sm"
                      data-2fa-switch="sms"
                      disabled={busy}
                      onClick={() => handleResend2fa('sms')}
                    >
                      {app.t('auth2faSwitchToSms')}
                    </button>
                  )}
                  {pending2fa.availableChannels.includes('email') &&
                    pending2fa.channel !== 'email' && (
                      <button
                        type="button"
                        className="vd-btn vd-btn--secondary vd-btn--sm"
                        data-2fa-switch="email"
                        disabled={busy}
                        onClick={() => handleResend2fa('email')}
                      >
                        {app.t('auth2faSwitchToEmail')}
                      </button>
                    )}
                  <button
                    type="button"
                    className="vd-btn vd-btn--ghost vd-btn--sm"
                    data-auth-2fa-cancel=""
                    disabled={busy}
                    onClick={cancelTwoFactor}
                  >
                    {app.t('auth2faBackBtn')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="vd-panel bb-auth-card" data-auth-portal="">
                <div className="vd-stack" style={{ gap: '6px' }}>
                  <span className="vd-eyebrow">{app.t('authWelcomeEyebrow')}</span>
                  <h1 className="vd-display-l">{portalHeading}</h1>
                  <p className="vd-muted" style={{ fontSize: '14.5px', margin: 0 }}>
                    {app.t('authPortalSub')}
                  </p>
                </div>

                {mode === 'signin' || mode === 'register' ? (
                  <div className="vd-tabs" role="tablist" aria-label={app.t('authSignInTitle')}>
                    <button
                      type="button"
                      role="tab"
                      className="vd-tab"
                      aria-selected={mode === 'signin'}
                      data-auth-tab="signin"
                      onClick={() => switchMode('signin')}
                    >
                      {app.t('authTabSignIn')}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      className="vd-tab"
                      aria-selected={mode === 'register'}
                      data-auth-tab="register"
                      onClick={() => switchMode('register')}
                    >
                      {app.t('authTabRegister')}
                    </button>
                  </div>
                ) : (
                  <div className="vd-row" style={{ justifyContent: 'flex-start' }}>
                    <button
                      type="button"
                      className="vd-btn vd-btn--ghost vd-btn--sm"
                      data-auth-tab="signin"
                      onClick={() => switchMode('signin')}
                    >
                      ← {app.t('authBackToSignIn')}
                    </button>
                  </div>
                )}

                {statusMsg && (
                  <div className="bb-auth-notice bb-auth-notice--ok" role="status">
                    {statusMsg}
                  </div>
                )}
                {errorMsg && (
                  <div id="auth-form-error" className="vd-form-error" role="alert">
                    {errorMsg}
                  </div>
                )}

                {mode === 'signin' && (
                  <form className="vd-form" onSubmit={submitLogin}>
                    <div className="vd-form__field">
                      <label htmlFor="auth-login-email">{app.t('authIdentifierLabel')}</label>
                      <input
                        id="auth-login-email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        type="text"
                        autoComplete="username"
                        required
                        aria-invalid={Boolean(errorMsg) || undefined}
                        aria-describedby={errorMsg ? 'auth-form-error' : undefined}
                        placeholder="info@bestclothingdeals.ca"
                      />
                    </div>
                    <div className="vd-form__field">
                      <div
                        className="vd-row"
                        style={{ justifyContent: 'space-between', gap: '8px' }}
                      >
                        <label htmlFor="auth-login-password">{app.t('authPasswordLabel')}</label>
                        <button
                          type="button"
                          className="bb-auth-inline-link"
                          data-auth-tab="reset"
                          onClick={() => switchMode('reset')}
                        >
                          {app.t('authForgotLink')}
                        </button>
                      </div>
                      <div className="bb-password-wrap">
                        <input
                          id="auth-login-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          required
                          minLength={8}
                          placeholder="••••••••"
                        />
                        <button
                          type="button"
                          className="bb-password-toggle"
                          aria-pressed={showPassword}
                          aria-label={
                            showPassword ? app.t('authHidePassword') : app.t('authShowPassword')
                          }
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? app.t('authHideShort') : app.t('authShowShort')}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="vd-btn vd-btn--primary vd-btn--block"
                      disabled={busy}
                      data-auth-submit="login"
                    >
                      {busy ? app.t('authWorking') : app.t('authSignInBtn')}
                    </button>

                    <div className="bb-auth-alt-row">
                      <button
                        type="button"
                        className="bb-auth-inline-link"
                        data-auth-tab="magic"
                        onClick={() => switchMode('magic')}
                      >
                        {app.t('authUseCodeInstead')} →
                      </button>
                    </div>
                  </form>
                )}

                {mode === 'register' && (
                  <form className="vd-form" onSubmit={submitRegister}>
                    <div className="vd-form__field">
                      <label htmlFor="auth-reg-name">{app.t('authNameLabel')}</label>
                      <input
                        id="auth-reg-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        type="text"
                        autoComplete="name"
                        required
                        minLength={2}
                        placeholder="Alex Tremblay"
                      />
                    </div>
                    <div className="vd-form__field">
                      <label htmlFor="auth-reg-email">{app.t('emailLabel')}</label>
                      <input
                        id="auth-reg-email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        type="email"
                        autoComplete="email"
                        required
                        placeholder="info@bestclothingdeals.ca"
                      />
                    </div>
                    <div className="vd-form__field">
                      <label htmlFor="auth-reg-password">{app.t('authPasswordLabel')}</label>
                      <div className="bb-password-wrap">
                        <input
                          id="auth-reg-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={8}
                          aria-describedby="auth-reg-pw-hint"
                          placeholder={app.t('authPasswordHint')}
                        />
                        <button
                          type="button"
                          className="bb-password-toggle"
                          aria-pressed={showPassword}
                          aria-label={
                            showPassword ? app.t('authHidePassword') : app.t('authShowPassword')
                          }
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? app.t('authHideShort') : app.t('authShowShort')}
                        </button>
                      </div>
                      <span
                        id="auth-reg-pw-hint"
                        className={`bb-pw-hint${password.length >= 8 ? ' is-met' : ''}`}
                      >
                        {password.length >= 8
                          ? `✓ ${app.t('authPasswordRuleMet')}`
                          : app.t('authPasswordRuleHint')}
                      </span>
                    </div>

                    <div className="bb-auth-2fa-optin">
                      <p className="vd-muted" style={{ fontSize: '13px', margin: 0 }}>
                        {app.t('authReg2faRequiredNote')}
                      </p>

                      <div
                        className="bb-channel-group"
                        role="group"
                        aria-label={app.t('auth2faChannelLabel')}
                      >
                        <button
                          type="button"
                          className="bb-channel-btn"
                          aria-pressed={regTwoFactorChannel === 'email'}
                          data-reg-2fa-channel="email"
                          onClick={() => setRegTwoFactorChannel('email')}
                        >
                          {app.t('authChannelEmail')}
                        </button>
                        <button
                          type="button"
                          className="bb-channel-btn"
                          aria-pressed={regTwoFactorChannel === 'sms'}
                          data-reg-2fa-channel="sms"
                          onClick={() => setRegTwoFactorChannel('sms')}
                        >
                          {app.t('authChannelSms')}
                        </button>
                      </div>

                      {regTwoFactorChannel === 'sms' && (
                        <div className="vd-form__field">
                          <label htmlFor="auth-reg-phone">{app.t('authPhoneLabel')}</label>
                          <input
                            id="auth-reg-phone"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            type="tel"
                            autoComplete="tel"
                            required
                            placeholder="+1 905-555-0199"
                          />
                        </div>
                      )}

                      <label className="bb-auth-check" htmlFor="auth-reg-2fa">
                        <input
                          id="auth-reg-2fa"
                          checked={regTwoFactor}
                          onChange={(e) => setRegTwoFactor(e.target.checked)}
                          type="checkbox"
                          data-reg-2fa-toggle=""
                        />
                        <span>{app.t('authReg2faLabel')}</span>
                      </label>

                      <label className="bb-auth-check" htmlFor="auth-reg-daily-newsletter">
                        <input
                          id="auth-reg-daily-newsletter"
                          checked={regDailyNewsletter}
                          onChange={(e) => setRegDailyNewsletter(e.target.checked)}
                          type="checkbox"
                          data-reg-daily-newsletter-toggle=""
                        />
                        <span>{app.t('authDailyNewsletterOptIn')}</span>
                      </label>
                    </div>

                    <button
                      type="submit"
                      className="vd-btn vd-btn--primary vd-btn--block"
                      disabled={busy}
                      data-auth-submit="register"
                    >
                      {busy ? app.t('authWorking') : app.t('authCreateAccountBtn')}
                    </button>
                  </form>
                )}

                {mode === 'magic' && (
                  <div className="vd-stack" style={{ gap: '16px' }}>
                    <div
                      className="bb-channel-group"
                      role="group"
                      aria-label={app.t('auth2faChannelLabel')}
                    >
                      <button
                        type="button"
                        className="bb-channel-btn"
                        aria-pressed={otpChannel === 'email'}
                        data-otp-channel="email"
                        onClick={() => {
                          setOtpChannel('email');
                          setMagicSent(false);
                          setErrorMsg('');
                          setStatusMsg('');
                        }}
                      >
                        {app.t('authChannelEmail')}
                      </button>
                      <button
                        type="button"
                        className="bb-channel-btn"
                        aria-pressed={otpChannel === 'sms'}
                        data-otp-channel="sms"
                        onClick={() => {
                          setOtpChannel('sms');
                          setMagicSent(false);
                          setErrorMsg('');
                          setStatusMsg('');
                        }}
                      >
                        {app.t('authChannelSms')}
                      </button>
                    </div>

                    <form className="vd-form" onSubmit={submitMagicRequest}>
                      {otpChannel === 'email' ? (
                        <div className="vd-form__field">
                          <label htmlFor="auth-magic-email">{app.t('emailLabel')}</label>
                          <input
                            id="auth-magic-email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            type="email"
                            autoComplete="email"
                            required
                            placeholder="info@bestclothingdeals.ca"
                          />
                        </div>
                      ) : (
                        <div className="vd-form__field">
                          <label htmlFor="auth-magic-phone">{app.t('authPhoneLabel')}</label>
                          <input
                            id="auth-magic-phone"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            type="tel"
                            autoComplete="tel"
                            required
                            placeholder="+1 905-555-0199"
                          />
                        </div>
                      )}
                      <button
                        type="submit"
                        className="vd-btn vd-btn--primary vd-btn--block"
                        disabled={busy}
                        data-auth-submit="magic-request"
                      >
                        {busy
                          ? app.t('authWorking')
                          : otpChannel === 'sms'
                            ? app.t('authSendSmsCodeBtn')
                            : app.t('authSendMagicBtn')}
                      </button>
                    </form>

                    {magicSent && (
                      <form className="vd-form bb-auth-step2" onSubmit={submitMagicCode}>
                        <div className="vd-form__field">
                          <label htmlFor="auth-magic-code">{app.t('authOtpCodeLabel')}</label>
                          <input
                            id="auth-magic-code"
                            value={verifyCode}
                            onChange={(e) =>
                              setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            pattern="[0-9]{6}"
                            maxLength={6}
                            required
                            className="bb-auth-otp"
                            placeholder={app.t('authCodePlaceholder')}
                          />
                        </div>
                        <button
                          type="submit"
                          className="vd-btn vd-btn--secondary vd-btn--block"
                          disabled={busy}
                          data-auth-submit="magic-verify"
                        >
                          {app.t('authVerifyBtn')}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {mode === 'reset' && (
                  <div className="vd-stack" style={{ gap: '16px' }}>
                    {!resetToken && (
                      <form className="vd-form" onSubmit={submitForgotPassword}>
                        <div className="vd-form__field">
                          <label htmlFor="auth-reset-email">{app.t('emailLabel')}</label>
                          <input
                            id="auth-reset-email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            type="email"
                            autoComplete="email"
                            required
                            placeholder="info@bestclothingdeals.ca"
                          />
                        </div>
                        <button
                          type="submit"
                          className="vd-btn vd-btn--primary vd-btn--block"
                          disabled={busy}
                          data-auth-submit="forgot"
                        >
                          {busy ? app.t('authWorking') : app.t('authSendResetBtn')}
                        </button>
                      </form>
                    )}

                    {(resetSent || resetToken) && (
                      <form className="vd-form bb-auth-step2" onSubmit={submitResetPassword}>
                        {!resetToken && (
                          <div className="vd-form__field">
                            <label htmlFor="auth-reset-code">{app.t('authCodeLabel')}</label>
                            <input
                              id="auth-reset-code"
                              value={verifyCode}
                              onChange={(e) => setVerifyCode(e.target.value)}
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              pattern="[0-9]{6}"
                              maxLength={6}
                              required
                              className="bb-auth-otp"
                              placeholder={app.t('authCodePlaceholder')}
                            />
                          </div>
                        )}
                        <div className="vd-form__field">
                          <label htmlFor="auth-reset-password">
                            {app.t('authNewPasswordLabel')}
                          </label>
                          <input
                            id="auth-reset-password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={8}
                            placeholder={app.t('authPasswordHint')}
                          />
                        </div>
                        <button
                          type="submit"
                          className="vd-btn vd-btn--primary vd-btn--block"
                          disabled={busy}
                          data-auth-submit="reset-confirm"
                        >
                          {busy ? app.t('authWorking') : app.t('authUpdatePasswordBtn')}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}

            <aside className="vd-panel bb-auth-info">
              <span className="vd-eyebrow">{app.t('authPerksEyebrow')}</span>
              <h2 className="vd-heading">{app.t('authPortalBenefitsTitle')}</h2>
              {app.stats.dealsCount > 0 && (
                <div className="bb-auth-stats" data-auth-live-proof="">
                  <div className="bb-auth-stat">
                    <strong>{app.stats.dealsCount}+</strong>
                    <span>{app.t('statDeals')}</span>
                  </div>
                  <div className="bb-auth-stat">
                    <strong>{app.stats.shopsCount}+</strong>
                    <span>{app.t('statShops')}</span>
                  </div>
                  <div className="bb-auth-stat">
                    <strong>−{app.stats.avgDiscount}%</strong>
                    <span>{app.t('statDiscount')}</span>
                  </div>
                </div>
              )}
              <ul className="bb-auth-list">
                <li>{app.t('authBenefit1')}</li>
                <li>{app.t('authBenefit2')}</li>
                <li>{app.t('authBenefit3')}</li>
              </ul>
              <div
                className="bb-auth-guest-nl"
                style={{
                  marginTop: 'auto',
                  paddingTop: '14px',
                  borderTop: '1px solid var(--line)',
                }}
              >
                <p className="vd-muted" style={{ fontSize: '13px', margin: '0 0 8px' }}>
                  {app.t('authGuestNewsletterPrompt')}
                </p>
                <Link
                  href={`/${app.locale}/mailing-list`}
                  rel="nofollow"
                  className="vd-btn vd-btn--secondary vd-btn--sm"
                  data-auth-direct-newsletter=""
                >
                  {app.t('authGuestNewsletterLink')} →
                </Link>
              </div>
            </aside>
          </div>
        )}
      </section>
    </div>
  );
}
