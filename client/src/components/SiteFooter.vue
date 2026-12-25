<template>
  <footer class="vd-footer">
    <div class="vd-footer__body">
      <div class="vd-footer__about">
        <BrandLogo />
        <p>{{ app.t('footerAbout') }}</p>
        <span class="vd-mono" style="color:var(--brand);font-size:12px">
          ● {{ app.t('footerCraft') }}
        </span>
      </div>

      <nav class="vd-footer__cols" aria-label="Footer">
        <div>
          <p class="vd-footer__label">{{ app.t('footerExplore') }}</p>
          <ul>
            <li><RouterLink :to="`/${app.locale}/deals`">{{ app.t('allDeals') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/category/outerwear`">{{ app.t('footerOuterwear') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/category/footwear`">{{ app.t('footerFootwear') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/category/streetwear`">{{ app.t('footerStreetwear') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/brands`">{{ app.t('footerAllBrands') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/shops`">{{ app.t('footerAllShops') }}</RouterLink></li>
          </ul>
        </div>

        <div>
          <p class="vd-footer__label">{{ app.t('footerToolsHeading') }}</p>
          <ul>
            <li><RouterLink :to="`/${app.locale}/builder`">{{ app.t('navBuilder') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/compare`">{{ app.t('compareTitle') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/saved`" rel="nofollow">{{ app.t('wardrobeTitle') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/alerts`" rel="nofollow">{{ app.t('footerAlertsLink') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/mailing-list`" rel="nofollow">{{ app.t('mailingListNavLabel') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/signin`" rel="nofollow">{{ app.user ? app.t('authAccountTitle') : app.t('authSignInTitle') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/todays-drops`">{{ app.t('navTodaysDrops') }}</RouterLink></li>
          </ul>
        </div>

        <div>
          <p class="vd-footer__label">{{ app.t('footerLegal') }}</p>
          <ul>
            <li><RouterLink :to="`/${app.locale}/about`">{{ app.t('footerAboutLink') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/faq`">{{ app.t('footerFaqLink') }}</RouterLink></li>
            <li><RouterLink :to="`/${app.locale}/shops#suggest`">{{ app.t('footerSuggestShop') }}</RouterLink></li>
            <li><RouterLink to="/en-ca">Canada (EN · CAD)</RouterLink></li>
            <li><RouterLink to="/fr-ca">Canada (FR · CAD)</RouterLink></li>
            <li><RouterLink to="/en-us">United States (USD)</RouterLink></li>
            <li><RouterLink to="/en-gb">United Kingdom (GBP)</RouterLink></li>
            <li><RouterLink to="/pt-pt">Portugal (EUR)</RouterLink></li>
            <li><RouterLink to="/it-it">Italy (EUR)</RouterLink></li>
          </ul>
        </div>
      </nav>
    </div>

    <div class="vd-footer__bottom">
      <span>© 2026 BEST CLOTHING DEALS</span>
      <span>{{ app.t('footerDisclaimer') }}</span>
    </div>
  </footer>
</template>

<script setup>
import { useAppStore } from '../stores/app.js';
import BrandLogo from './BrandLogo.vue';

const app = useAppStore();
</script>
