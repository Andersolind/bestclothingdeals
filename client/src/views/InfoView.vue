<template>
  <div>
    <nav class="vd-crumbs" aria-label="Breadcrumb">
      <span class="vd-crumbs__item"><RouterLink :to="`/${app.locale}`">Best Clothing Deals</RouterLink></span>
      <span class="vd-crumbs__item">{{ page === 'faq' ? app.t('faqTitle') : app.t('aboutTitle') }}</span>
    </nav>

    <section v-if="page === 'about'" class="vd-section" style="padding-top:8px;max-width:960px">
      <span class="vd-eyebrow">{{ app.country === 'CA' ? 'TORONTO, ON · CANADA' : app.market.heroLocation }}</span>
      <h1 class="vd-display-l">{{ app.t('aboutTitle') }}</h1>
      <p class="vd-lead">
        {{ app.locText(aboutCopy.lead) }}
      </p>

      <div class="vd-grid-4" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr));margin-top:12px">
        <div v-for="pillar in aboutCopy.pillars" :key="pillar.num" class="vd-panel" style="padding:24px">
          <span style="font:800 34px/1 var(--font-display);color:var(--brand)">{{ pillar.num }}</span>
          <h2 style="font:800 22px/1.2 var(--font-display);margin:10px 0 8px">
            {{ app.locText(pillar.title) }}
          </h2>
          <p class="vd-muted">
            {{ app.locText(pillar.body) }}
          </p>
        </div>
      </div>
    </section>

    <section v-else class="vd-section" style="padding-top:8px;max-width:820px">
      <h1 class="vd-display-l">{{ app.t('faqTitle') }}</h1>
      <div class="vd-stack" style="gap:10px">
        <details v-for="(item, idx) in faqItems" :key="idx" class="vd-faq__item" :open="idx === 0">
          <summary>{{ app.locText(item.q) }}</summary>
          <div class="vd-faq__body">{{ app.locText(item.a) }}</div>
        </details>
      </div>
    </section>
  </div>
</template>

<script setup>
import { watch } from 'vue';
import { useAppStore } from '../stores/app.js';
import {
  applySeo,
  SITE_ORIGIN,
  buildAboutJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
} from '../utils/seo.js';
import { DISTINCT_LANGUAGE_LOCALES } from '../config/markets.js';
import { FAQ_ITEMS } from '../config/faq.js';

const props = defineProps({
  page: { type: String, default: 'about' },
});

const app = useAppStore();

const aboutCopy = {
  lead: {
    en: 'Built in Toronto, Ontario by Best Clothing Deals, this independent fashion deal tracker scans 70+ clothing, streetwear, outerwear, and footwear boutiques across Canada, the US, the UK, Portugal, and Italy every night — with real 180-day price history and zero ads.',
    fr: 'Propulsé depuis Toronto par Best Clothing Deals, ce comparateur mode indépendant suit chaque nuit les vrais rabais de plus de 70 boutiques vêtements, streetwear et chaussures au Canada, aux É.-U., au R.-U., au Portugal et en Italie — avec historique 180 jours et sans publicité.',
    pt: 'Criado pelo Best Clothing Deals, este comparador de moda independente monitoriza todas as noites descontos reais em mais de 70 lojas de vestuário, streetwear e calçado em Portugal, Itália, Reino Unido, Canadá e EUA — com histórico de 180 dias e zero anúncios.',
    it: 'Creato da Best Clothing Deals, questo comparatore moda indipendente controlla ogni notte gli sconti reali in oltre 70 boutique di abbigliamento, streetwear e calzature in Italia, Portogallo, Regno Unito, Canada e USA — con storico prezzi a 180 giorni e zero pubblicità.',
  },
  pillars: [
    {
      num: '01',
      title: {
        en: 'Checked every night',
        fr: 'Relevés chaque nuit',
        pt: 'Verificado todas as noites',
        it: 'Controllato ogni notte',
      },
      body: {
        en: 'Our automated nightly scraper logs live prices and stock by size and colorway across independent boutiques so you spot genuine markdowns, not inflated MSRPs.',
        fr: 'Notre robot nocturne enregistre les prix et disponibilités par taille et couleur pour détecter les vraies baisses, pas les faux prix gonflés.',
        pt: 'O nosso robô noturno regista preços e stock por tamanho e cor nas lojas parceiras para detetar descontos reais e mínimos históricos.',
        it: 'Il nostro scraper notturno registra prezzi e disponibilità per taglia e colore nei negozi indipendenti per individuare veri ribassi.',
      },
    },
    {
      num: '02',
      title: {
        en: 'Independent fashion boutiques',
        fr: 'Boutiques mode indépendantes',
        pt: 'Lojas de moda independentes',
        it: 'Boutique moda indipendenti',
      },
      body: {
        en: 'From Toronto, Montreal, and Vancouver to New York, London, Lisbon, Porto, Milan, and Florence, every listing links directly to verified boutiques with transparent currency and tax math.',
        fr: 'De Toronto, Montréal et Vancouver à New York, Londres, Lisbonne, Porto, Milan et Florence, chaque fiche renvoie directement vers des boutiques vérifiées.',
        pt: 'De Lisboa e Porto a Milão, Florença, Londres, Nova Iorque e Canadá, cada produto liga diretamente a lojas verificadas com preços transparentes em EUR (IVA incluído).',
        it: 'Da Milano, Firenze e Torino a Lisbona, Porto, Londra, New York e Canada, ogni scheda rimanda direttamente a negozi verificati con prezzi trasparenti in EUR (IVA inclusa).',
      },
    },
    {
      num: '03',
      title: {
        en: 'Free price alerts',
        fr: 'Alertes prix gratuites',
        pt: 'Alertas de preço gratuitos',
        it: 'Avvisi prezzo gratuiti',
      },
      body: {
        en: 'Pick your target price on any coat, heavyweight hoodie, selvedge denim, or pair of sneakers and get notified the moment a tracked boutique drops below it.',
        fr: 'Choisissez votre prix cible sur n’importe quel manteau, coton ouaté, jean ou paire de sneakers et recevez une alerte dès que le seuil est atteint.',
        pt: 'Defina o seu preço-alvo em qualquer casaco, camisola, jeans ou sapatilhas e seja avisado assim que uma loja baixar o preço.',
        it: 'Imposta il tuo prezzo target su qualsiasi cappotto, felpa, denim o paio di sneakers e ricevi una notifica appena un negozio scende sotto soglia.',
      },
    },
  ],
};

const faqItems = FAQ_ITEMS;

watch(
  () => [props.page, app.locale],
  () => {
    const isFaq = props.page === 'faq';
    const slug = isFaq ? 'faq' : 'about';
    const path = `/${app.locale}/${slug}`;
    const canonicalLocale = DISTINCT_LANGUAGE_LOCALES.includes(app.locale)
      ? app.locale
      : 'en-ca';
    const canonicalPath = `/${canonicalLocale}/${slug}`;
    const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
    const pageName = isFaq ? app.t('faqTitle') : app.t('aboutTitle');
    const title = isFaq ? app.t('seoFaqTitle') : app.t('seoAboutTitle');
    const description = isFaq ? app.t('seoFaqDesc') : app.t('seoAboutDesc');

    const crumbs = buildBreadcrumbJsonLd(
      [
        { name: 'Best Clothing Deals', url: `/${canonicalLocale}` },
        { name: pageName, url: canonicalPath },
      ],
      canonicalUrl
    );
    const mainSchema = isFaq
      ? buildFaqJsonLd(faqItems, app.lang, {
          path: canonicalPath,
          locale: canonicalLocale,
          name: pageName,
          description,
          breadcrumbId: crumbs['@id'],
        })
      : buildAboutJsonLd({
          name: pageName,
          description,
          path: canonicalPath,
          locale: canonicalLocale,
          breadcrumbId: crumbs['@id'],
        });

    applySeo({
      title,
      description,
      path,
      canonicalPath,
      alternateLocales: DISTINCT_LANGUAGE_LOCALES,
      locale: app.locale,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [mainSchema, crumbs],
      },
    });
  },
  { immediate: true, flush: 'post' }
);
</script>
