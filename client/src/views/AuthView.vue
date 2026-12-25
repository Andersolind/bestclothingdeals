<template>
  <div :class="{ 'bb-auth-gated-wrap': gated }">
    <nav v-if="!gated" class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item">
        <RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink>
      </span>
      <span class="vd-crumbs__item" aria-current="page">{{ app.user ? app.t('authAccountTitle') : app.t('authSignInTitle') }}</span>
    </nav>

    <!-- Compact brand, locale & theme controls when rendered as the full-site login gate -->
    <div v-if="gated" class="bb-auth-gate__bar">
      <BrandLogo :disabled="true" />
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

          <!-- Extra Sign-In Protection Settings -->
          <div class="bb-auth-2fa-panel" data-auth-2fa-panel>
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <div class="vd-stack" style="gap:2px">
                <span class="vd-eyebrow">{{ app.t('authSecurityEyebrow') }}</span>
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
            <RouterLink
              :to="`/${app.locale}/mailing-list`"
              rel="nofollow"
              class="bb-auth-tile"
              data-auth-mailing-link
            >
              <span class="vd-eyebrow">WEEKLY DROPS</span>
              <strong>Mailing List →</strong>
            </RouterLink>
            <RouterLink
              v-if="app.user.isAdmin"
              :to="`/${app.locale}/admin`"
              rel="nofollow"
              class="bb-auth-tile bb-auth-tile--admin"
              data-auth-admin-link
            >
              <span class="vd-eyebrow">ADMIN</span>
              <strong>Sign-Ups →</strong>
            </RouterLink>
          </div>

          <div class="vd-row" style="justify-content:flex-end;gap:10px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--line)">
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
          <span class="vd-eyebrow">{{ app.t('authPerksEyebrow') }}</span>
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

      <!-- Guest Sign-In / Verification Step / Create Account / One-Time Code / Reset -->
      <div v-else class="bb-auth-grid">
        <!-- Step 2: Friendly Verification Code Screen -->
        <div v-if="pending2fa" class="vd-panel bb-auth-card" data-auth-2fa-challenge>
          <div class="vd-stack" style="gap:6px">
            <div class="vd-row" style="justify-content:space-between;gap:8px;flex-wrap:wrap">
              <span class="vd-eyebrow">
                {{ pending2fa.channel === 'sms' ? app.t('authCheckTextsEyebrow') : app.t('authCheckInboxEyebrow') }}
              </span>
              <span class="vd-badge vd-badge--cyan">{{ app.t('authCodeExpiresBadge') }}</span>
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

          <!-- Friendly Email Delivery Status -->
          <div
            v-if="pending2fa.channel === 'email'"
            class="bb-delivery-tracker"
            data-2fa-delivery-tracker
          >
            <ol class="bb-delivery-steps">
              <li class="bb-delivery-step is-done">
                <span class="bb-delivery-step__dot" aria-hidden="true">✓</span>
                <div class="bb-delivery-step__body">
                  <strong>{{ app.t('auth2faStepSent') }}</strong>
                  <span class="vd-muted" style="font-size:12px">
                    {{ pending2fa.maskedDestination }}
                  </span>
                </div>
              </li>
              <li
                class="bb-delivery-step"
                :class="pending2fa.bounced ? 'is-error' : pending2fa.delivered ? 'is-done' : 'is-active'"
                data-2fa-delivery-step
              >
                <span class="bb-delivery-step__dot" aria-hidden="true">
                  {{ pending2fa.bounced ? '!' : pending2fa.delivered ? '✓' : '…' }}
                </span>
                <div class="bb-delivery-step__body">
                  <strong>
                    {{
                      pending2fa.bounced
                        ? app.t('auth2faStepBounced')
                        : pending2fa.delivered
                          ? app.t('auth2faStepDelivered')
                          : app.t('auth2faStepWaitingDelivery')
                    }}
                  </strong>
                  <span class="vd-muted" style="font-size:12px">
                    {{
                      pending2fa.bounced
                        ? pending2fa.bounceReason || app.t('auth2faBounceHint')
                        : pending2fa.delivered
                          ? app.t('auth2faDeliveredHint')
                          : app.t('auth2faAutoUnlockHint')
                    }}
                  </span>
                </div>
              </li>
              <li class="bb-delivery-step">
                <span class="bb-delivery-step__dot" aria-hidden="true">3</span>
                <div class="bb-delivery-step__body">
                  <strong>{{ app.t('auth2faStepConfirmed') }}</strong>
                </div>
              </li>
            </ol>
          </div>

          <div v-if="pending2fa.bounced" class="vd-form-error" role="alert" data-2fa-bounce-alert>
            {{ pending2fa.bounceReason || app.t('auth2faBounceHint') }}
          </div>

          <div v-if="devPreview" class="bb-auth-devbox" data-auth-dev-preview>
            <span class="vd-eyebrow">
              {{ devPreview.channel === 'sms' ? 'TEST TEXT CODE' : 'TEST EMAIL CODE' }}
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

        <!-- Step 1: Clean, Focused Sign-In & Registration Card -->
        <div v-else class="vd-panel bb-auth-card" data-auth-portal>
          <div class="vd-stack" style="gap:6px">
            <span class="vd-eyebrow">{{ app.t('authWelcomeEyebrow') }}</span>
            <h1 class="vd-display-l">{{ portalHeading }}</h1>
            <p class="vd-muted" style="font-size:14.5px;margin:0">{{ app.t('authPortalSub') }}</p>
          </div>

          <!-- Primary 2-Tab Switcher (Sign in / Create account) — progressive disclosure keeps secondary flows uncluttered -->
          <div
            v-if="mode === 'signin' || mode === 'register'"
            class="vd-tabs"
            role="tablist"
            :aria-label="app.t('authSignInTitle')"
          >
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
          </div>

          <!-- Compact Back Link when in One-Time Code or Reset Password mode -->
          <div v-else class="vd-row" style="justify-content:flex-start">
            <button
              type="button"
              class="vd-btn vd-btn--ghost vd-btn--sm"
              data-auth-tab="signin"
              @click="switchMode('signin')"
            >
              ← {{ app.t('authBackToSignIn') }}
            </button>
          </div>

          <div v-if="statusMsg" class="bb-auth-notice bb-auth-notice--ok" role="status">
            {{ statusMsg }}
          </div>
          <div v-if="errorMsg" id="auth-form-error" class="vd-form-error" role="alert">
            {{ errorMsg }}
          </div>

          <!-- Local / Dev Delivery Preview Box -->
          <div v-if="devPreview" class="bb-auth-devbox" data-auth-dev-preview>
            <span class="vd-eyebrow">
              {{ devPreview.channel === 'sms' ? 'TEST TEXT CODE' : 'TEST EMAIL CODE' }}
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

          <!-- Mode 1: Sign In -->
          <form v-if="mode === 'signin'" class="vd-form" @submit.prevent="submitLogin">
            <div class="vd-form__field">
              <label for="auth-login-email">{{ app.t('authIdentifierLabel') }}</label>
              <input
                id="auth-login-email"
                v-model="email"
                type="text"
                autocomplete="username"
                required
                :aria-invalid="Boolean(errorMsg) || undefined"
                :aria-describedby="errorMsg ? 'auth-form-error' : undefined"
                placeholder="you@example.com"
              />
            </div>
            <div class="vd-form__field">
              <div class="vd-row" style="justify-content:space-between;gap:8px">
                <label for="auth-login-password">{{ app.t('authPasswordLabel') }}</label>
                <button
                  type="button"
                  class="bb-auth-inline-link"
                  data-auth-tab="reset"
                  @click="switchMode('reset')"
                >
                  {{ app.t('authForgotLink') }}
                </button>
              </div>
              <div class="bb-password-wrap">
                <input
                  id="auth-login-password"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  autocomplete="current-password"
                  required
                  minlength="8"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  class="bb-password-toggle"
                  :aria-pressed="showPassword"
                  :aria-label="showPassword ? app.t('authHidePassword') : app.t('authShowPassword')"
                  @click="showPassword = !showPassword"
                >
                  {{ showPassword ? app.t('authHideShort') : app.t('authShowShort') }}
                </button>
              </div>
            </div>
            <button type="submit" class="vd-btn vd-btn--primary vd-btn--block" :disabled="busy" data-auth-submit="login">
              {{ busy ? app.t('authWorking') : app.t('authSignInBtn') }}
            </button>

            <div class="bb-auth-alt-row">
              <button
                type="button"
                class="bb-auth-inline-link"
                data-auth-tab="magic"
                @click="switchMode('magic')"
              >
                {{ app.t('authUseCodeInstead') }} →
              </button>
            </div>
          </form>

          <!-- Mode 2: Create Account (progressive disclosure: phone only shown when Text/SMS selected) -->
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
                placeholder="you@example.com"
              />
            </div>
            <div class="vd-form__field">
              <label for="auth-reg-password">{{ app.t('authPasswordLabel') }}</label>
              <div class="bb-password-wrap">
                <input
                  id="auth-reg-password"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  required
                  minlength="8"
                  aria-describedby="auth-reg-pw-hint"
                  :placeholder="app.t('authPasswordHint')"
                />
                <button
                  type="button"
                  class="bb-password-toggle"
                  :aria-pressed="showPassword"
                  :aria-label="showPassword ? app.t('authHidePassword') : app.t('authShowPassword')"
                  @click="showPassword = !showPassword"
                >
                  {{ showPassword ? app.t('authHideShort') : app.t('authShowShort') }}
                </button>
              </div>
              <span
                id="auth-reg-pw-hint"
                class="bb-pw-hint"
                :class="{ 'is-met': password.length >= 8 }"
              >
                {{ password.length >= 8 ? `✓ ${app.t('authPasswordRuleMet')}` : app.t('authPasswordRuleHint') }}
              </span>
            </div>

            <div class="bb-auth-2fa-optin">
              <p class="vd-muted" style="font-size:13px;margin:0">
                {{ app.t('authReg2faRequiredNote') }}
              </p>

              <div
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

              <div v-if="regTwoFactorChannel === 'sms'" class="vd-form__field">
                <label for="auth-reg-phone">{{ app.t('authPhoneLabel') }}</label>
                <input
                  id="auth-reg-phone"
                  v-model="phone"
                  type="tel"
                  autocomplete="tel"
                  required
                  placeholder="+1 905-555-0199"
                />
              </div>

              <label class="bb-auth-check" for="auth-reg-2fa">
                <input
                  id="auth-reg-2fa"
                  v-model="regTwoFactor"
                  type="checkbox"
                  data-reg-2fa-toggle
                />
                <span>{{ app.t('authReg2faLabel') }}</span>
              </label>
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
                  @input="verifyCode = verifyCode.replace(/\D/g, '').slice(0, 6)"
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
          <span class="vd-eyebrow">{{ app.t('authPerksEyebrow') }}</span>
          <h2 class="vd-heading">{{ app.t('authPortalBenefitsTitle') }}</h2>
          <div v-if="app.stats.dealsCount > 0" class="bb-auth-stats" data-auth-live-proof>
            <div class="bb-auth-stat">
              <strong>{{ app.stats.dealsCount }}+</strong>
              <span>{{ app.t('statDeals') }}</span>
            </div>
            <div class="bb-auth-stat">
              <strong>{{ app.stats.shopsCount }}+</strong>
              <span>{{ app.t('statShops') }}</span>
            </div>
            <div class="bb-auth-stat">
              <strong>−{{ app.stats.avgDiscount }}%</strong>
              <span>{{ app.t('statDiscount') }}</span>
            </div>
          </div>
          <ul class="bb-auth-list">
            <li>{{ app.t('authBenefit1') }}</li>
            <li>{{ app.t('authBenefit2') }}</li>
            <li>{{ app.t('authBenefit3') }}</li>
          </ul>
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
import { trackEvent, getSignupAttribution } from '../utils/analytics.js';
import BrandLogo from '../components/BrandLogo.vue';

const props = defineProps({
  gated: { type: Boolean, default: false },
});

const app = useAppStore();
const route = useRoute();
const router = useRouter();

function switchGateLocale(nextLocale) {
  if (app.locale === nextLocale) return;
  const rawRedirect = resolveSafeRedirect();
  const nextRedirect = rawRedirect
    ? rawRedirect.replace(/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(?=\/|$)/i, `/${nextLocale}`)
    : '';
  router.replace({
    path: `/${nextLocale}/signin`,
    query: nextRedirect ? { redirect: nextRedirect } : {},
  });
}

function resolveSafeRedirect() {
  const raw = String(route.query.redirect || '').trim();
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '';
  if (!/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)(\/|$)/i.test(raw)) return '';
  if (/^\/(en-ca|fr-ca|en-us|en-gb|pt-pt|it-it)\/(signin|login)(\/|\?|$)/i.test(raw)) return '';
  return raw;
}

function redirectAfterAuth() {
  const target = resolveSafeRedirect();
  if (target) {
    router.replace(target);
  }
}

const mode = ref('signin'); // signin | register | magic | reset
const name = ref('');
const email = ref('');
const phone = ref('');
const password = ref('');
const showPassword = ref(false);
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
let statusPollTimer = null;
let statusPollInFlight = false;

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

function stopStatusPolling() {
  if (statusPollTimer) {
    clearInterval(statusPollTimer);
    statusPollTimer = null;
  }
  statusPollInFlight = false;
}

async function pollTwoFactorStatusOnce() {
  const token = pending2fa.value?.challengeToken;
  if (!token || statusPollInFlight || app.user) return;
  statusPollInFlight = true;
  try {
    const res = await api.auth2faStatus({ challengeToken: token });
    if (!pending2fa.value || pending2fa.value.challengeToken !== token) return;

    if (res.status === 'approved' && res.user) {
      stopStatusPolling();
      startResendCooldown(0);
      const ch = pending2fa.value.channel;
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
      syncSetupDefaults();
      pending2fa.value = null;
      twoFactorCode.value = '';
      devPreview.value = null;
      statusMsg.value = app.t('auth2faLoginVerified');
      if (res.isNewSignupVerified) {
        trackEvent('sign_up', { method: 'password_2fa', channel: ch, verification_method: 'auto_poll', locale: app.locale });
      }
      trackEvent('two_factor_verified', { channel: ch, method: 'auto_poll', locale: app.locale });
      app.showToast(app.t('authSignedInToast', { name: res.user.name }));
      redirectAfterAuth();
      return;
    }

    if (res.status === 'expired') {
      stopStatusPolling();
      return;
    }

    pending2fa.value = {
      ...pending2fa.value,
      deliveryStatus: res.deliveryStatus || pending2fa.value.deliveryStatus,
      delivered: Boolean(res.delivered),
      bounced: Boolean(res.bounced),
      bounceReason: res.bounceReason || '',
      deliveredAt: res.deliveredAt || null,
      senderEmail: res.senderEmail || pending2fa.value.senderEmail || '',
      messageId: res.messageId || pending2fa.value.messageId || null,
    };
  } catch {
    // Non-fatal: keep polling until user verifies or cancels
  } finally {
    statusPollInFlight = false;
  }
}

function startStatusPolling() {
  stopStatusPolling();
  if (!pending2fa.value?.challengeToken) return;
  statusPollTimer = setInterval(() => {
    pollTwoFactorStatusOnce();
  }, 3000);
}

function setPendingChallenge(res) {
  pending2fa.value = {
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
  twoFactorCode.value = '';
  devPreview.value = res.devPreview || null;
  startResendCooldown(res.cooldownSeconds || 30);
  startStatusPolling();
  statusMsg.value = app.t('auth2faSentNotice', { dest: res.maskedDestination });
  focus2faInput();
}

function cancelTwoFactor() {
  stopStatusPolling();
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
      stopStatusPolling();
      app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
      syncSetupDefaults();
      pending2fa.value = null;
      twoFactorCode.value = '';
      devPreview.value = null;
      startResendCooldown(0);
      statusMsg.value = app.t('auth2faLoginVerified');
      if (res.isNewSignupVerified) {
        trackEvent('sign_up', { method: 'password_2fa', channel: 'email', verification_method: 'link', locale: app.locale });
      }
      trackEvent('two_factor_verified', { channel: 'email', method: 'link', locale: app.locale });
      app.showToast(app.t('authSignedInToast', { name: res.user.name }));
      router.replace(resolveSafeRedirect() || `/${app.locale}/signin`);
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
      router.replace(resolveSafeRedirect() || `/${app.locale}/signin`);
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
      setPendingChallenge(res);
      trackEvent('two_factor_challenge_sent', {
        channel: res.channel,
        provider: res.deliveryProvider || res.mailerProvider || 'preview',
        locale: app.locale,
      });
      return;
    }
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
    syncSetupDefaults();
    trackEvent('login', { method: 'password', locale: app.locale });
    app.showToast(app.t('authSignedInToast', { name: res.user.name }));
    redirectAfterAuth();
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
      signupSource: getSignupAttribution(),
    });
    password.value = '';
    trackEvent('sign_up_started', {
      method: regTwoFactor.value ? 'password_2fa' : 'password_verified',
      channel: regTwoFactorChannel.value,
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
    syncSetupDefaults();
    devPreview.value = res.devPreview || null;
    statusMsg.value = app.t('authRegisteredNotice', { email: res.user.email });
    app.showToast(app.t('authSignedInToast', { name: res.user.name }));
  } catch (err) {
    errorMsg.value = err.message;
    trackEvent('sign_up_error', { stage: 'register', locale: app.locale });
  } finally {
    busy.value = false;
  }
}

async function submitTwoFactorCode() {
  if (!pending2fa.value?.challengeToken) return;
  busy.value = true;
  errorMsg.value = '';
  const activeChannel = pending2fa.value.channel;
  try {
    const res = await api.authVerify2fa({
      challengeToken: pending2fa.value.challengeToken,
      code: twoFactorCode.value,
    });
    stopStatusPolling();
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
    syncSetupDefaults();
    pending2fa.value = null;
    twoFactorCode.value = '';
    devPreview.value = null;
    startResendCooldown(0);
    statusMsg.value = app.t('auth2faLoginVerified');
    if (res.isNewSignupVerified) {
      trackEvent('sign_up', {
        method: 'password_2fa',
        channel: activeChannel,
        verification_method: 'code',
        locale: app.locale,
      });
    }
    trackEvent('two_factor_verified', { channel: activeChannel, method: 'code', locale: app.locale });
    app.showToast(app.t('authSignedInToast', { name: res.user.name }));
    redirectAfterAuth();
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
  const activeChannel = pending2fa.value?.channel || 'email';
  try {
    const res = await api.authVerify2fa({ token: devPreview.value.token });
    stopStatusPolling();
    app.setAuthUser(res.user, res.mailerProvider, res.smsProvider, res.mailerStatus);
    syncSetupDefaults();
    pending2fa.value = null;
    twoFactorCode.value = '';
    devPreview.value = null;
    startResendCooldown(0);
    statusMsg.value = app.t('auth2faLoginVerified');
    if (res.isNewSignupVerified) {
      trackEvent('sign_up', {
        method: 'password_2fa',
        channel: activeChannel,
        verification_method: 'link',
        locale: app.locale,
      });
    }
    trackEvent('two_factor_verified', { channel: activeChannel, method: 'link', locale: app.locale });
    app.showToast(app.t('authSignedInToast', { name: res.user.name }));
    redirectAfterAuth();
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
    setPendingChallenge(res);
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
        ? { channel: 'sms', phone: phone.value, locale: app.locale, signupSource: getSignupAttribution() }
        : { channel: 'email', email: email.value, locale: app.locale, signupSource: getSignupAttribution() };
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
    redirectAfterAuth();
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
  stopStatusPolling();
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
