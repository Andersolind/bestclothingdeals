<template>
  <div :class="{ 'bb-auth-gated-wrap': gated }">
    <nav v-if="!gated" class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item">
        <RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink>
      </span>
      <span class="vd-crumbs__item">{{ app.user ? app.t('authAccountTitle') : app.t('authSignInTitle') }}</span>
    </nav>

    <!-- Compact brand, locale & theme controls when rendered as the full-site login gate -->
    <div v-if="gated" class="bb-auth-gate__bar">
      <BrandLogo />
      <div class="bb-auth-gate__tools">
        <div class="vd-toggle bb-locale-toggle" role="group" aria-label="Region and language">
          <button type="button" :aria-pressed="app.locale === 'fr-ca'" title="Canada (Français · CAD)" @click="switchGateLocale('fr-ca')">FR</button>
          <button type="button" :aria-pressed="app.locale === 'en-ca'" title="Canada (English · CAD)" @click="switchGateLocale('en-ca')">EN</button>
          <button type="button" :aria-pressed="app.locale === 'en-us'" title="United States (USD)" @click="switchGateLocale('en-us')">US</button>
          <button type="button" :aria-pressed="app.locale === 'en-gb'" title="United Kingdom (GBP)" @click="switchGateLocale('en-gb')">UK</button>
          <button type="button" :aria-pressed="app.locale === 'pt-pt'" title="Portugal (EUR · IVA incl.)" @click="switchGateLocale('pt-pt')">PT</button>
          <button type="button" :aria-pressed="app.locale === 'it-it'" title="Italy (EUR · IVA incl.)" @click="switchGateLocale('it-it')">IT</button>
        </div>
        <button
          type="button"
          class="vd-icon-btn bb-act-icon"
          :aria-label="app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')"
          :title="app.theme === 'dark' ? app.t('switchToLight') : app.t('switchToDark')"
          @click="app.toggleTheme()"
        >
          <svg v-if="app.theme === 'dark'" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />
          </svg>
          <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          </svg>
        </button>
      </div>
    </div>

    <section class="vd-section bb-auth-section" :class="{ 'bb-auth-section--gated': gated }">
      <!-- Signed-in Member Portal Dashboard -->
      <div v-if="app.user" class="bb-auth-grid">
        <div class="vd-panel bb-auth-card" data-auth-dashboard>
          <div class="bb-auth-profile">
            <span class="bb-auth-avatar" aria-hidden="true">{{ userInitials }}</span>
            <div class="vd-stack" style="gap:4px;min-width:0">
              <div class="vd-row" style="gap:8px;flex-wrap:wrap">
                <h1 class="vd-heading" style="margin:0">{{ app.user.name }}</h1>
                <span
                  class="vd-badge"
                  :class="app.user.verified || app.user.phoneVerified ? 'vd-badge--top' : 'vd-badge--cyan'"
                  data-auth-verified-badge
                >
                  {{ app.user.verified || app.user.phoneVerified ? `✓ ${app.t('authVerifiedBadge')}` : app.t('authUnverifiedBadge') }}
                </span>
                <span
                  v-if="app.user.twoFactorEnabled"
                  class="vd-badge vd-badge--top"
                  data-auth-2fa-badge
                >
                  ✓ {{ app.t('auth2faActiveBadge', { channel: app.user.twoFactorChannel === 'sms' ? app.t('authChannelSms') : app.t('authChannelEmail') }) }}
                </span>
              </div>
              <span v-if="app.user.email" class="vd-mono vd-muted" data-auth-user-email>{{ app.user.email }}</span>
              <span v-if="app.user.phone" class="vd-mono vd-muted" data-auth-user-phone>{{ app.user.phone }}</span>
            </div>
          </div>

          <div v-if="statusMsg" class="bb-auth-notice bb-auth-notice--ok" role="status">
            {{ statusMsg }}
          </div>
          <div v-if="errorMsg" class="vd-form-error" role="alert">
            {{ errorMsg }}
          </div>

          <!-- Inline email verification block if user has an unverified email -->
          <div v-if="app.user.email && !app.user.verified" class="bb-auth-verify-box">
            <div class="vd-stack" style="gap:4px">
              <strong>{{ app.t('authVerifyPromptTitle') }}</strong>
              <span class="vd-muted" style="font-size:13.5px">{{ app.t('authVerifyPromptSub') }}</span>
            </div>
            <form class="vd-row" style="gap:8px;flex-wrap:wrap" @submit.prevent="submitInlineVerifyCode">
              <label class="vd-sr" for="inline-verify-code">{{ app.t('authCodeLabel') }}</label>
              <input
                id="inline-verify-code"
                v-model="verifyCode"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                pattern="[0-9]{6}"
                maxlength="6"
                required
                class="vd-facet-search bb-auth-otp"
                :placeholder="app.t('authCodePlaceholder')"
              />
              <button type="submit" class="vd-btn vd-btn--primary vd-btn--sm" :disabled="busy">
                {{ app.t('authVerifyBtn') }}
              </button>
              <button type="button" class="vd-btn vd-btn--secondary vd-btn--sm" :disabled="busy" @click="handleResendVerification">
                {{ app.t('authResendBtn') }}
              </button>
            </form>
          </div>

          <!-- Local / Dev Delivery Preview Box (only returned outside production when no API key is set) -->
          <div v-if="devPreview" class="bb-auth-devbox" data-auth-dev-preview>
            <span class="vd-eyebrow">
              LOCAL {{ devPreview.channel === 'sms' ? 'SMS' : 'MAILER' }} PREVIEW
            </span>
            <p class="vd-muted" style="font-size:13px;margin:0">
              <span v-if="devPreview.destination">{{ devPreview.destination }} · </span>
              Code: <strong class="vd-mono" data-dev-code>{{ devPreview.code }}</strong>
            </p>
            <button
              v-if="devPreview.token"
              type="button"
              class="vd-btn vd-btn--secondary vd-btn--sm"
              data-dev-use-link
              @click="consumeDevLink"
            >
              {{ app.t('authUsePreviewLink') }} →
            </button>
          </div>

          <!-- 2-Way Authentication (2FA) Security Settings -->
          <div class="bb-auth-2fa-panel" data-auth-2fa-panel>
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <div class="vd-stack" style="gap:2px">
                <span class="vd-eyebrow">2-WAY AUTHENTICATION (2FA)</span>
                <strong style="font-size:16px">{{ app.t('auth2faPanelTitle') }}</strong>
              </div>
              <button
                v-if="app.user.twoFactorEnabled"
                type="button"
                class="vd-btn vd-btn--secondary vd-btn--sm"
                data-2fa-disable
                :disabled="busy"
                @click="handleDisable2fa"
              >
                {{ app.t('auth2faDisableBtn') }}
              </button>
            </div>
            <p class="vd-muted" style="font-size:13.5px;margin:0">{{ app.t('auth2faPanelSub') }}</p>

            <div class="bb-channel-group" role="group" :aria-label="app.t('auth2faChannelLabel')">
              <button
                v-if="app.user.email"
                type="button"
                class="bb-channel-btn"
                :aria-pressed="setupChannel === 'email'"
                data-2fa-setup-channel="email"
                @click="setupChannel = 'email'; setupCodeSent = false"
              >
                {{ app.t('authChannelEmail') }}
              </button>
              <button
                type="button"
                class="bb-channel-btn"
                :aria-pressed="setupChannel === 'sms'"
                data-2fa-setup-channel="sms"
                @click="setupChannel = 'sms'; setupCodeSent = false"
              >
                {{ app.t('authChannelSms') }}
              </button>
            </div>

            <form class="vd-form" style="gap:12px" @submit.prevent="submitSetup2fa">
              <div v-if="setupChannel === 'sms'" class="vd-form__field">
                <label for="auth-2fa-phone">{{ app.t('authPhoneLabel') }}</label>
                <input
                  id="auth-2fa-phone"
                  v-model="setupPhone"
                  type="tel"
                  autocomplete="tel"
                  required
                  placeholder="+1 905-555-0199"
                />
              </div>
              <button
                type="submit"
                class="vd-btn vd-btn--secondary vd-btn--sm"
                data-2fa-send-setup
                :disabled="busy"
                style="align-self:flex-start"
              >
                {{ busy ? app.t('authWorking') : app.t('auth2faSendSetupBtn') }}
              </button>
            </form>

            <form v-if="setupCodeSent" class="vd-row bb-auth-step2" style="gap:8px;flex-wrap:wrap" @submit.prevent="submitConfirm2fa">
              <label class="vd-sr" for="auth-2fa-setup-code">{{ app.t('authOtpCodeLabel') }}</label>
              <input
                id="auth-2fa-setup-code"
                v-model="setupCode"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                pattern="[0-9]{6}"
                maxlength="6"
                required
                class="vd-facet-search bb-auth-otp"
                :placeholder="app.t('authCodePlaceholder')"
              />
              <button type="submit" class="vd-btn vd-btn--primary vd-btn--sm" data-2fa-confirm-setup :disabled="busy">
                {{ app.t('auth2faConfirmBtn') }}
              </button>
            </form>
          </div>

          <!-- Quick Member Links -->
          <div class="bb-auth-quick">
            <RouterLink :to="`/${app.locale}/saved`" rel="nofollow" class="bb-auth-tile">
              <span class="vd-eyebrow">{{ app.t('navWardrobe') }}</span>
              <strong>{{ app.savedSlugs.length }}</strong>
            </RouterLink>
            <RouterLink :to="`/${app.locale}/alerts`" rel="nofollow" class="bb-auth-tile">
              <span class="vd-eyebrow">{{ app.t('navAlerts') }}</span>
              <strong>{{ app.alertsCount }}</strong>
            </RouterLink>
            <RouterLink :to="`/${app.locale}/builder`" class="bb-auth-tile">
              <span class="vd-eyebrow">{{ app.t('navBuilder') }}</span>
              <strong>{{ app.buildKit.length }}</strong>
            </RouterLink>
          </div>

          <div class="vd-row" style="justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--line)">
            <span class="vd-mono vd-muted" style="font-size:12px">
              JWT HttpOnly · {{ mailerLabel }} · SMS: {{ smsLabel }}
            </span>
            <button
              type="button"
              class="vd-btn vd-btn--secondary vd-btn--sm"
              data-auth-logout
              :disabled="busy"
              @click="handleLogout"
            >
              {{ app.t('authSignOutBtn') }}
            </button>
          </div>
        </div>

        <aside class="vd-panel bb-auth-info">
          <span class="vd-eyebrow">NETLIFY + RESEND · 2-WAY AUTH</span>
          <h2 class="vd-heading">{{ app.t('authPortalBenefitsTitle') }}</h2>
          <ul class="bb-auth-list">
            <li>{{ app.t('authBenefit1') }}</li>
            <li>{{ app.t('authBenefit2') }}</li>
            <li>{{ app.t('authBenefit3') }}</li>
          </ul>
          <RouterLink :to="`/${app.locale}/deals`" class="vd-btn vd-btn--primary" style="margin-top:auto">
            {{ app.t('allDeals') }} →
          </RouterLink>
        </aside>
      </div>

      <!-- Guest Sign-In / 2-Way Challenge / Register / One-Time Code / Reset Portal -->
      <div v-else class="bb-auth-grid">
        <!-- Step 2: 2-Way Verification Challenge (after Password Login or 2FA Registration) -->
        <div v-if="pending2fa" class="vd-panel bb-auth-card" data-auth-2fa-challenge>
          <div class="vd-stack" style="gap:6px">
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span class="vd-eyebrow">2-WAY VERIFICATION · {{ deliveryLabel }}</span>
              <span class="vd-badge vd-badge--cyan">10 min TTL</span>
            </div>
            <h1 class="vd-display-l">{{ app.t('auth2faChallengeTitle') }}</h1>
            <p class="vd-muted" style="font-size:14.5px" data-2fa-destination>
              {{
                app.t('auth2faChallengeSub', {
                  channel: pending2fa.channel === 'sms' ? app.t('authChannelSms') : app.t('authChannelEmail'),
                  dest: pending2fa.maskedDestination,
                })
              }}
            </p>
          </div>

          <div v-if="statusMsg" class="bb-auth-notice bb-auth-notice--ok" role="status">
            {{ statusMsg }}
          </div>
          <div v-if="errorMsg" class="vd-form-error" role="alert">
            {{ errorMsg }}
          </div>

          <div v-if="devPreview" class="bb-auth-devbox" data-auth-dev-preview>
            <span class="vd-eyebrow">
              LOCAL {{ devPreview.channel === 'sms' ? 'SMS' : 'RESEND PREVIEW' }}
            </span>
            <p class="vd-muted" style="font-size:13px;margin:0">
              <span v-if="devPreview.destination">{{ devPreview.destination }} · </span>
              Code: <strong class="vd-mono" data-dev-code>{{ devPreview.code }}</strong>
            </p>
            <button
              v-if="devPreview.token"
              type="button"
              class="vd-btn vd-btn--secondary vd-btn--sm"
              data-dev-use-2fa-link
              :disabled="busy"
              @click="consumeDev2faLink"
            >
              {{ app.t('auth2faUseApproveLink') }} →
            </button>
          </div>

          <form class="vd-form" @submit.prevent="submitTwoFactorCode">
            <div class="vd-form__field">
              <label for="auth-2fa-code">{{ app.t('authOtpCodeLabel') }}</label>
              <input
                id="auth-2fa-code"
                ref="twoFactorInputEl"
                v-model="twoFactorCode"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                pattern="[0-9]{6}"
                maxlength="6"
                required
                class="bb-auth-otp"
                :placeholder="app.t('authCodePlaceholder')"
                @input="twoFactorCode = twoFactorCode.replace(/\D/g, '').slice(0, 6)"
              />
            </div>
            <button
              type="submit"
              class="vd-btn vd-btn--primary vd-btn--block"
              data-auth-submit="2fa-verify"
              :disabled="busy"
            >
              {{ busy ? app.t('authWorking') : app.t('auth2faVerifyLoginBtn') }}
            </button>
          </form>

          <!-- Switch between Email (Resend) and Phone SMS or Resend -->
          <div class="vd-row" style="gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--line)">
            <button
              type="button"
              class="vd-btn vd-btn--secondary vd-btn--sm"
              data-2fa-resend
              :disabled="busy || resendCooldown > 0"
              @click="handleResend2fa(pending2fa.channel)"
            >
              {{ resendCooldown > 0 ? app.t('auth2faResendWait', { s: resendCooldown }) : app.t('auth2faResendBtn') }}
            </button>
            <button
              v-if="pending2fa.availableChannels.includes('sms') && pending2fa.channel !== 'sms'"
              type="button"
              class="vd-btn vd-btn--secondary vd-btn--sm"
              data-2fa-switch="sms"
              :disabled="busy"
              @click="handleResend2fa('sms')"
            >
              {{ app.t('auth2faSwitchToSms') }}
            </button>
            <button
              v-if="pending2fa.availableChannels.includes('email') && pending2fa.channel !== 'email'"
              type="button"
              class="vd-btn vd-btn--secondary vd-btn--sm"
              data-2fa-switch="email"
              :disabled="busy"
              @click="handleResend2fa('email')"
            >
              {{ app.t('auth2faSwitchToEmail') }}
            </button>
            <button
              type="button"
              class="vd-btn vd-btn--ghost vd-btn--sm"
              data-auth-2fa-cancel
              :disabled="busy"
              @click="cancelTwoFactor"
            >
              {{ app.t('auth2faBackBtn') }}
            </button>
          </div>
        </div>

        <!-- Step 1: Standard Tabs -->
        <div v-else class="vd-panel bb-auth-card" data-auth-portal>
          <div class="vd-stack" style="gap:6px">
            <span class="vd-eyebrow">JWT SECURE PORTAL</span>
            <h1 class="vd-display-l">{{ portalHeading }}</h1>
            <p class="vd-muted" style="font-size:14.5px">{{ app.t('authPortalSub') }}</p>
          </div>

          <!-- Mode Tabs -->
          <div class="vd-tabs" role="tablist" :aria-label="app.t('authSignInTitle')">
            <button
              type="button"
              role="tab"
              class="vd-tab"
              :aria-selected="mode === 'signin'"
              data-auth-tab="signin"
              @click="switchMode('signin')"
            >
              {{ app.t('authTabSignIn') }}
            </button>
            <button
              type="button"
              role="tab"
              class="vd-tab"
              :aria-selected="mode === 'register'"
              data-auth-tab="register"
              @click="switchMode('register')"
            >
              {{ app.t('authTabRegister') }}
            </button>
            <button
              type="button"
              role="tab"
              class="vd-tab"
              :aria-selected="mode === 'magic'"
              data-auth-tab="magic"
              @click="switchMode('magic')"
            >
              {{ app.t('authTabMagic') }}
            </button>
            <button
              type="button"
              role="tab"
              class="vd-tab"
              :aria-selected="mode === 'reset'"
              data-auth-tab="reset"
              @click="switchMode('reset')"
            >
              {{ app.t('authTabReset') }}
            </button>
          </div>

          <div v-if="statusMsg" class="bb-auth-notice bb-auth-notice--ok" role="status">
            {{ statusMsg }}
          </div>
          <div v-if="errorMsg" class="vd-form-error" role="alert">
            {{ errorMsg }}
          </div>

          <!-- Local / Dev Delivery Preview Box -->
          <div v-if="devPreview" class="bb-auth-devbox" data-auth-dev-preview>
            <span class="vd-eyebrow">
              LOCAL {{ devPreview.channel === 'sms' ? 'SMS' : 'MAILER' }} PREVIEW
            </span>
            <p class="vd-muted" style="font-size:13px;margin:0">
              <span v-if="devPreview.destination">{{ devPreview.destination }} · </span>
              Code: <strong class="vd-mono" data-dev-code>{{ devPreview.code }}</strong>
            </p>
            <button
              v-if="devPreview.token"
              type="button"
              class="vd-btn vd-btn--secondary vd-btn--sm"
              data-dev-use-link
              @click="consumeDevLink"
            >
              {{ app.t('authUsePreviewLink') }} →
            </button>
          </div>

          <!-- Mode 1: Password Sign In (with automatic 2FA challenge if enabled) -->
          <form v-if="mode === 'signin'" class="vd-form" @submit.prevent="submitLogin">
            <div class="vd-form__field">
              <label for="auth-login-email">{{ app.t('authIdentifierLabel') }}</label>
              <input
                id="auth-login-email"
                v-model="email"
                type="text"
                autocomplete="username"
                required
                placeholder="shopper@example.com or +1 416-555-0199"
              />
            </div>
            <div class="vd-form__field">
              <label for="auth-login-password">{{ app.t('authPasswordLabel') }}</label>
              <input
                id="auth-login-password"
                v-model="password"
                type="password"
                autocomplete="current-password"
                required
                minlength="8"
                placeholder="••••••••"
              />
            </div>
            <button type="submit" class="vd-btn vd-btn--primary vd-btn--block" :disabled="busy" data-auth-submit="login">
              {{ busy ? app.t('authWorking') : app.t('authSignInBtn') }}
            </button>
          </form>

          <!-- Mode 2: Create Account (with optional Phone Number & 2-Way Auth toggle) -->
          <form v-else-if="mode === 'register'" class="vd-form" @submit.prevent="submitRegister">
            <div class="vd-form__field">
              <label for="auth-reg-name">{{ app.t('authNameLabel') }}</label>
              <input
                id="auth-reg-name"
                v-model="name"
                type="text"
                autocomplete="name"
                required
                minlength="2"
                placeholder="Alex Tremblay"
              />
            </div>
            <div class="vd-form__field">
              <label for="auth-reg-email">{{ app.t('emailLabel') }}</label>
              <input
                id="auth-reg-email"
                v-model="email"
                type="email"
                autocomplete="email"
                required
                placeholder="shopper@example.com"
              />
            </div>
            <div class="vd-form__field">
              <label for="auth-reg-phone">{{ app.t('authPhoneOptionalLabel') }}</label>
              <input
                id="auth-reg-phone"
                v-model="phone"
                type="tel"
                autocomplete="tel"
                :required="regTwoFactor && regTwoFactorChannel === 'sms'"
                placeholder="+1 905-555-0199"
              />
            </div>
            <div class="vd-form__field">
              <label for="auth-reg-password">{{ app.t('authPasswordLabel') }}</label>
              <input
                id="auth-reg-password"
                v-model="password"
                type="password"
                autocomplete="new-password"
                required
                minlength="8"
                :placeholder="app.t('authPasswordHint')"
              />
            </div>

            <div class="bb-auth-2fa-optin">
              <label class="bb-auth-check" for="auth-reg-2fa">
                <input
                  id="auth-reg-2fa"
                  v-model="regTwoFactor"
                  type="checkbox"
                  data-reg-2fa-toggle
                />
                <span>{{ app.t('authReg2faLabel') }}</span>
              </label>

              <div
                v-if="regTwoFactor"
                class="bb-channel-group"
                role="group"
                :aria-label="app.t('auth2faChannelLabel')"
              >
                <button
                  type="button"
                  class="bb-channel-btn"
                  :aria-pressed="regTwoFactorChannel === 'email'"
                  data-reg-2fa-channel="email"
                  @click="regTwoFactorChannel = 'email'"
                >
                  {{ app.t('authChannelEmail') }}
                </button>
                <button
                  type="button"
                  class="bb-channel-btn"
                  :aria-pressed="regTwoFactorChannel === 'sms'"
                  data-reg-2fa-channel="sms"
                  @click="regTwoFactorChannel = 'sms'"
                >
                  {{ app.t('authChannelSms') }}
                </button>
              </div>
            </div>

            <button type="submit" class="vd-btn vd-btn--primary vd-btn--block" :disabled="busy" data-auth-submit="register">
              {{ busy ? app.t('authWorking') : app.t('authCreateAccountBtn') }}
            </button>
          </form>

          <!-- Mode 3: Passwordless One-Time Code via Email OR Phone Number -->
          <div v-else-if="mode === 'magic'" class="vd-stack" style="gap:16px">
            <div class="bb-channel-group" role="group" :aria-label="app.t('auth2faChannelLabel')">
              <button
                type="button"
                class="bb-channel-btn"
                :aria-pressed="otpChannel === 'email'"
                data-otp-channel="email"
                @click="otpChannel = 'email'; magicSent = false; errorMsg = ''; statusMsg = ''"
              >
                {{ app.t('authChannelEmail') }}
              </button>
              <button
                type="button"
                class="bb-channel-btn"
                :aria-pressed="otpChannel === 'sms'"
                data-otp-channel="sms"
                @click="otpChannel = 'sms'; magicSent = false; errorMsg = ''; statusMsg = ''"
              >
                {{ app.t('authChannelSms') }}
              </button>
            </div>

            <form class="vd-form" @submit.prevent="submitMagicRequest">
              <div v-if="otpChannel === 'email'" class="vd-form__field">
                <label for="auth-magic-email">{{ app.t('emailLabel') }}</label>
                <input
                  id="auth-magic-email"
                  v-model="email"
                  type="email"
                  autocomplete="email"
                  required
                  placeholder="shopper@example.com"
                />
              </div>
              <div v-else class="vd-form__field">
                <label for="auth-magic-phone">{{ app.t('authPhoneLabel') }}</label>
                <input
                  id="auth-magic-phone"
                  v-model="phone"
                  type="tel"
                  autocomplete="tel"
                  required
                  placeholder="+1 905-555-0199"
                />
              </div>
              <button type="submit" class="vd-btn vd-btn--primary vd-btn--block" :disabled="busy" data-auth-submit="magic-request">
                {{ busy ? app.t('authWorking') : otpChannel === 'sms' ? app.t('authSendSmsCodeBtn') : app.t('authSendMagicBtn') }}
              </button>
            </form>

            <form v-if="magicSent" class="vd-form bb-auth-step2" @submit.prevent="submitMagicCode">
              <div class="vd-form__field">
                <label for="auth-magic-code">{{ app.t('authOtpCodeLabel') }}</label>
                <input
                  id="auth-magic-code"
                  v-model="verifyCode"
                  type="text"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxlength="6"
                  required
                  class="bb-auth-otp"
                  :placeholder="app.t('authCodePlaceholder')"
                />
              </div>
              <button type="submit" class="vd-btn vd-btn--secondary vd-btn--block" :disabled="busy" data-auth-submit="magic-verify">
                {{ app.t('authVerifyBtn') }}
              </button>
            </form>
          </div>

          <!-- Mode 4: Password Reset -->
          <div v-else-if="mode === 'reset'" class="vd-stack" style="gap:16px">
            <form v-if="!resetToken" class="vd-form" @submit.prevent="submitForgotPassword">
              <div class="vd-form__field">
                <label for="auth-reset-email">{{ app.t('emailLabel') }}</label>
                <input
                  id="auth-reset-email"
                  v-model="email"
                  type="email"
                  autocomplete="email"
                  required
                  placeholder="shopper@example.com"
                />
              </div>
              <button type="submit" class="vd-btn vd-btn--primary vd-btn--block" :disabled="busy" data-auth-submit="forgot">
                {{ busy ? app.t('authWorking') : app.t('authSendResetBtn') }}
              </button>
            </form>

            <form v-if="resetSent || resetToken" class="vd-form bb-auth-step2" @submit.prevent="submitResetPassword">
              <div v-if="!resetToken" class="vd-form__field">
                <label for="auth-reset-code">{{ app.t('authCodeLabel') }}</label>
                <input
                  id="auth-reset-code"
                  v-model="verifyCode"
                  type="text"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxlength="6"
                  required
                  class="bb-auth-otp"
                  :placeholder="app.t('authCodePlaceholder')"
                />
              </div>
              <div class="vd-form__field">
                <label for="auth-reset-password">{{ app.t('authNewPasswordLabel') }}</label>
                <input
                  id="auth-reset-password"
                  v-model="newPassword"
                  type="password"
                  autocomplete="new-password"
                  required
                  minlength="8"
                  :placeholder="app.t('authPasswordHint')"
                />
              </div>
              <button type="submit" class="vd-btn vd-btn--primary vd-btn--block" :disabled="busy" data-auth-submit="reset-confirm">
                {{ busy ? app.t('authWorking') : app.t('authUpdatePasswordBtn') }}
              </button>
            </form>
          </div>
        </div>

        <aside class="vd-panel bb-auth-info">
          <span class="vd-eyebrow">NETLIFY + RESEND · 2-WAY AUTH</span>
          <h2 class="vd-heading">{{ app.t('authPortalBenefitsTitle') }}</h2>
          <ul class="bb-auth-list">
            <li>{{ app.t('authBenefit1') }}</li>
            <li>{{ app.t('authBenefit2') }}</li>
            <li>{{ app.t('authBenefit3') }}</li>
          </ul>
          <span class="vd-mono vd-muted" style="font-size:12px;margin-top:auto" data-auth-mailer-status>
            {{ app.t('authMailerStatusLabel') }}: {{ mailerLabel }} · SMS: {{ smsLabel }}
          </span>
        </aside>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import { api } from '../services/api.js';
import BrandLogo from '../components/BrandLogo.vue';

const props = defineProps({
  gated: { type: Boolean, default: false },
});

const app = useAppStore();
const route = useRoute();
const router = useRouter();

function switchGateLocale(nextLocale) {
  if (app.locale === nextLocale) return;
  const pathRest = /^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/|\?|#|$)/i.test(route.fullPath)
    ? route.fullPath.replace(/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)/i, '')
    : '';
  router.push(`/${nextLocale}${pathRest}`);
}

const mode = ref('signin'); // signin | register | magic | reset
const name = ref('');
const email = ref('');
const phone = ref('');
const password = ref('');
const newPassword = ref('');
const verifyCode = ref('');
const resetToken = ref('');
const magicSent = ref(false);
const resetSent = ref(false);
const otpChannel = ref('email'); // email | sms
const otpSentDestination = ref('');
const regTwoFactor = ref(true);
const regTwoFactorChannel = ref('email');

// 2FA login challenge state (Factor 2)
const pending2fa = ref(null);
const twoFactorCode = ref('');
const twoFactorInputEl = ref(null);
const resendCooldown = ref(0);
let cooldownTimer = null;

// Signed-in 2FA setup state
const setupChannel = ref('email');
const setupPhone = ref('');
const setupCode = ref('');
const setupCodeSent = ref(false);

const busy = ref(false);
const statusMsg = ref('');
const errorMsg = ref('');
const devPreview = ref(null);

const portalHeading = computed(() => {
  if (mode.value === 'register') return app.t('authTabRegister');
  if (mode.value === 'magic') return app.t('authTabMagic');
  if (mode.value === 'reset') return app.t('authTabReset');
  return app.t('authSignInTitle');
});

const userInitials = computed(() => {
  const n = String(app.user?.name || app.user?.email || app.user?.phone || 'B').trim();
  const parts = n.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return n.slice(0, 2).toUpperCase();
});

const mailerLabel = computed(() => {
  const p = app.mailerProvider || 'preview';
  if (p === 'resend') return 'Resend (Netlify)';
  if (p === 'brevo') return 'Brevo (Free API)';
  if (p === 'mailjet') return 'Mailjet (Free API)';
  if (p === 'webhook') return 'Custom Mailer Webhook';
  return 'Resend Ready (Local Preview)';
});

const deliveryLabel = computed(() => {
  if (pending2fa.value?.channel === 'sms') return 'SMS';
  const p = pending2fa.value?.deliveryProvider || app.mailerProvider || 'preview';
  if (p === 'resend') return 'RESEND EMAIL';
  if (p === 'brevo') return 'BREVO EMAIL';
  if (p === 'mailjet') return 'MAILJET EMAIL';
  return 'EMAIL 2FA';
});

const smsLabel = computed(() => {
  const p = app.smsProvider || 'preview';
  if (p === 'twilio') return 'Twilio';
  if (p === 'brevo') return 'Brevo SMS';
  if (p === 'textbelt') return 'Textbelt';
  if (p === 'webhook') return 'SMS Webhook';
  return 'Local Preview';
});

function startResendCooldown(seconds = 30) {
  if (cooldownTimer) {
    clearInterval(cooldownTimer);
    cooldownTimer = null;
  }
  resendCooldown.value = Math.max(0, Number(seconds) || 0);
  if (resendCooldown.value <= 0) return;
  cooldownTimer = setInterval(() => {
    if (resendCooldown.value <= 1) {
      resendCooldown.value = 0;
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    } else {
      resendCooldown.value -= 1;
    }
  }, 1000);
}

function focus2faInput() {
  nextTick(() => twoFactorInputEl.value?.focus());
}

function syncSetupDefaults() {
  if (!app.user) return;
  setupChannel.value = app.user.twoFactorChannel === 'sms' || !app.user.email ? 'sms' : 'email';
  setupPhone.value = app.user.phone || '';
}

function switchMode(next) {
  mode.value = next;
  errorMsg.value = '';
  statusMsg.value = '';
  devPreview.value = null;
  if (next !== 'reset') resetToken.value = '';
}

function cancelTwoFactor() {
  pending2fa.value = null;
  twoFactorCode.value = '';
  devPreview.value = null;
  errorMsg.value = '';
  statusMsg.value = '';
  startResendCooldown(0);
}

async function handleQueryToken() {
  const qMode = String(route.query.mode || '').toLowerCase();
  const qToken = String(route.query.token || '').trim();
  if (!qToken) {
    if (['signin', 'register', 'magic', 'reset'].includes(qMode)) {
      mode.value = qMode;
    }
    return;
  }

  if (qMode === 'reset') {
    mode.value = 'reset';
    resetToken.value = qToken;
    statusMsg.value = app.t('authResetLinkReady');
    return;
  }

  if (qMode === '2fa') {
    busy.value = true;
    errorMsg.value = '';
    try {
      const res = await api.authVerify2fa({ token: qToken });
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
      syncSetupDefaults();
      pending2fa.value = null;
      twoFactorCode.value = '';
      devPreview.value = null;
      startResendCooldown(0);
      statusMsg.value = app.t('auth2faLoginVerified');
      app.showToast(app.t('authSignedInToast', { name: res.user.name }));
      router.replace(`/${app.locale}/signin`);
    } catch (err) {
      errorMsg.value = err.message;
    } finally {
      busy.value = false;
    }
    return;
  }

  if (qMode === 'verify' || qMode === 'magic') {
    busy.value = true;
    errorMsg.value = '';
    try {
      const res = await api.authVerify({ token: qToken });
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
      syncSetupDefaults();
      devPreview.value = null;
      statusMsg.value = app.t('authVerifiedSuccess');
      app.showToast(app.t('authVerifiedSuccess'));
      router.replace(`/${app.locale}/signin`);
    } catch (err) {
      errorMsg.value = err.message;
    } finally {
      busy.value = false;
    }
  }
}

async function submitLogin() {
  busy.value = true;
  errorMsg.value = '';
  statusMsg.value = '';
  devPreview.value = null;
  try {
    const res = await api.authLogin({
      identifier: email.value,
      email: email.value,
      password: password.value,
      locale: app.locale,
    });
    password.value = '';
    if (res.requiresTwoFactor && res.challengeToken) {
      pending2fa.value = {
        challengeToken: res.challengeToken,
        channel: res.channel,
        maskedDestination: res.maskedDestination,
        availableChannels: res.availableChannels || [res.channel],
        deliveryProvider: res.deliveryProvider || res.mailerProvider || 'preview',
      };
      twoFactorCode.value = '';
      devPreview.value = res.devPreview || null;
      startResendCooldown(res.cooldownSeconds || 30);
      statusMsg.value = app.t('auth2faSentNotice', { dest: res.maskedDestination });
      focus2faInput();
      return;
    }
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
    syncSetupDefaults();
    app.showToast(app.t('authSignedInToast', { name: res.user.name }));
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function submitRegister() {
  busy.value = true;
  errorMsg.value = '';
  statusMsg.value = '';
  devPreview.value = null;
  try {
    const res = await api.authRegister({
      name: name.value,
      email: email.value,
      phone: phone.value,
      password: password.value,
      locale: app.locale,
      twoFactorEnabled: regTwoFactor.value,
      twoFactorChannel: regTwoFactorChannel.value,
    });
    password.value = '';
    if (res.requiresTwoFactor && res.challengeToken) {
      pending2fa.value = {
        challengeToken: res.challengeToken,
        channel: res.channel,
        maskedDestination: res.maskedDestination,
        availableChannels: res.availableChannels || [res.channel],
        deliveryProvider: res.deliveryProvider || res.mailerProvider || 'preview',
      };
      twoFactorCode.value = '';
      devPreview.value = res.devPreview || null;
      startResendCooldown(res.cooldownSeconds || 30);
      statusMsg.value = app.t('auth2faSentNotice', { dest: res.maskedDestination });
      focus2faInput();
      return;
    }
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
    syncSetupDefaults();
    devPreview.value = res.devPreview || null;
    statusMsg.value = app.t('authRegisteredNotice', { email: res.user.email });
    app.showToast(app.t('authSignedInToast', { name: res.user.name }));
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function submitTwoFactorCode() {
  if (!pending2fa.value?.challengeToken) return;
  busy.value = true;
  errorMsg.value = '';
  try {
    const res = await api.authVerify2fa({
      challengeToken: pending2fa.value.challengeToken,
      code: twoFactorCode.value,
    });
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
    syncSetupDefaults();
    pending2fa.value = null;
    twoFactorCode.value = '';
    devPreview.value = null;
    startResendCooldown(0);
    statusMsg.value = app.t('auth2faLoginVerified');
    app.showToast(app.t('authSignedInToast', { name: res.user.name }));
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function consumeDev2faLink() {
  if (!devPreview.value?.token) return;
  busy.value = true;
  errorMsg.value = '';
  try {
    const res = await api.authVerify2fa({ token: devPreview.value.token });
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
    syncSetupDefaults();
    pending2fa.value = null;
    twoFactorCode.value = '';
    devPreview.value = null;
    startResendCooldown(0);
    statusMsg.value = app.t('auth2faLoginVerified');
    app.showToast(app.t('authSignedInToast', { name: res.user.name }));
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function handleResend2fa(channel) {
  if (!pending2fa.value?.challengeToken) return;
  busy.value = true;
  errorMsg.value = '';
  try {
    const res = await api.authResend2fa({
      challengeToken: pending2fa.value.challengeToken,
      channel,
      locale: app.locale,
    });
    pending2fa.value = {
      challengeToken: res.challengeToken,
      channel: res.channel,
      maskedDestination: res.maskedDestination,
      availableChannels: res.availableChannels || [res.channel],
      deliveryProvider: res.deliveryProvider || res.mailerProvider || 'preview',
    };
    twoFactorCode.value = '';
    devPreview.value = res.devPreview || null;
    startResendCooldown(res.cooldownSeconds || 30);
    statusMsg.value = app.t('auth2faSentNotice', { dest: res.maskedDestination });
    focus2faInput();
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function submitSetup2fa() {
  busy.value = true;
  errorMsg.value = '';
  statusMsg.value = '';
  devPreview.value = null;
  try {
    const res = await api.authSetup2fa({
      channel: setupChannel.value,
      phone: setupChannel.value === 'sms' ? setupPhone.value : undefined,
      locale: app.locale,
    });
    setupCodeSent.value = true;
    setupCode.value = '';
    devPreview.value = res.devPreview || null;
    statusMsg.value = app.t('auth2faSetupSentNotice', { dest: res.maskedDestination });
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function submitConfirm2fa() {
  busy.value = true;
  errorMsg.value = '';
  try {
    const res = await api.authConfirm2fa({
      channel: setupChannel.value,
      phone: setupChannel.value === 'sms' ? setupPhone.value : undefined,
      code: setupCode.value,
    });
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
    syncSetupDefaults();
    setupCodeSent.value = false;
    setupCode.value = '';
    devPreview.value = null;
    statusMsg.value = app.t('auth2faEnabledSuccess');
    app.showToast(app.t('auth2faEnabledSuccess'));
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function handleDisable2fa() {
  busy.value = true;
  errorMsg.value = '';
  try {
    const res = await api.authDisable2fa();
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
    setupCodeSent.value = false;
    devPreview.value = null;
    statusMsg.value = app.t('auth2faDisabledNotice');
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function submitMagicRequest() {
  busy.value = true;
  errorMsg.value = '';
  statusMsg.value = '';
  devPreview.value = null;
  try {
    const payload =
      otpChannel.value === 'sms'
        ? { channel: 'sms', phone: phone.value, locale: app.locale }
        : { channel: 'email', email: email.value, locale: app.locale };
    const res = await api.authMagicLink(payload);
    magicSent.value = true;
    otpSentDestination.value = res.phone || res.email || '';
    devPreview.value = res.devPreview || null;
    statusMsg.value =
      otpChannel.value === 'sms'
        ? app.t('authSmsCodeSentNotice', { dest: res.maskedDestination || phone.value })
        : app.t('authMagicSentNotice', { email: email.value });
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function submitMagicCode() {
  busy.value = true;
  errorMsg.value = '';
  try {
    const payload =
      otpChannel.value === 'sms'
        ? { phone: otpSentDestination.value || phone.value, code: verifyCode.value, purpose: 'magic' }
        : { email: email.value, code: verifyCode.value, purpose: 'magic' };
    const res = await api.authVerify(payload);
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
    syncSetupDefaults();
    verifyCode.value = '';
    devPreview.value = null;
    app.showToast(app.t('authSignedInToast', { name: res.user.name }));
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function submitInlineVerifyCode() {
  if (!app.user?.email) return;
  busy.value = true;
  errorMsg.value = '';
  try {
    const res = await api.authVerify({
      email: app.user.email,
      code: verifyCode.value,
      purpose: 'verify',
    });
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
    syncSetupDefaults();
    verifyCode.value = '';
    devPreview.value = null;
    statusMsg.value = app.t('authVerifiedSuccess');
    app.showToast(app.t('authVerifiedSuccess'));
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function handleResendVerification() {
  busy.value = true;
  errorMsg.value = '';
  try {
    const res = await api.authResendVerification({ locale: app.locale });
    devPreview.value = res.devPreview || null;
    statusMsg.value = app.t('authVerificationResent');
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function submitForgotPassword() {
  busy.value = true;
  errorMsg.value = '';
  statusMsg.value = '';
  devPreview.value = null;
  try {
    const res = await api.authForgotPassword({ email: email.value, locale: app.locale });
    resetSent.value = true;
    devPreview.value = res.devPreview || null;
    statusMsg.value = app.t('authResetSentNotice');
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function submitResetPassword() {
  busy.value = true;
  errorMsg.value = '';
  try {
    const payload = resetToken.value
      ? { token: resetToken.value, password: newPassword.value }
      : { email: email.value, code: verifyCode.value, password: newPassword.value };
    const res = await api.authResetPassword(payload);
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
    syncSetupDefaults();
    newPassword.value = '';
    verifyCode.value = '';
    resetToken.value = '';
    devPreview.value = null;
    statusMsg.value = app.t('authPasswordUpdated');
    app.showToast(app.t('authPasswordUpdated'));
    router.replace(`/${app.locale}/signin`);
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function consumeDevLink() {
  if (!devPreview.value?.token) return;
  if (mode.value === 'reset') {
    resetToken.value = devPreview.value.token;
    statusMsg.value = app.t('authResetLinkReady');
    return;
  }
  busy.value = true;
  errorMsg.value = '';
  try {
    const res = await api.authVerify({ token: devPreview.value.token });
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider);
    syncSetupDefaults();
    devPreview.value = null;
    statusMsg.value = app.t('authVerifiedSuccess');
    app.showToast(app.t('authVerifiedSuccess'));
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    busy.value = false;
  }
}

async function handleLogout() {
  busy.value = true;
  try {
    await app.logout();
    devPreview.value = null;
    pending2fa.value = null;
    setupCodeSent.value = false;
    statusMsg.value = app.t('authSignedOutNotice');
  } finally {
    busy.value = false;
  }
}

watch(() => [route.query.mode, route.query.token], () => handleQueryToken());

onBeforeUnmount(() => {
  if (cooldownTimer) {
    clearInterval(cooldownTimer);
    cooldownTimer = null;
  }
});

onMounted(() => {
  if (props.gated) {
    syncSetupDefaults();
    handleQueryToken();
    return;
  }
  app.runPageLoad(async () => {
    await app.fetchCurrentUser();
    syncSetupDefaults();
    await handleQueryToken();
  });
});
</script>
