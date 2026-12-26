import Link from 'next/link';
import { getMarket } from '../config/markets.js';
import { tServer, locTextServer } from '../utils/seo.js';
import { FAQ_ITEMS } from '../config/faq.js';

const ABOUT_COPY = {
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

export default function InfoView({ locale = 'en-ca', page = 'about' }) {
  const market = getMarket(locale);
  const lang = market.lang;
  const t = (key, vars) => tServer(locale, key, vars);
  const locText = (obj) => locTextServer(obj, lang);

  return (
    <div>
      <nav className="vd-crumbs" aria-label="Breadcrumb">
        <span className="vd-crumbs__item">
          <Link href={`/${locale}`}>Best Clothing Deals</Link>
        </span>
        <span className="vd-crumbs__item" aria-current="page">
          {page === 'faq' ? t('faqTitle') : t('aboutTitle')}
        </span>
      </nav>

      {page === 'about' ? (
        <section className="vd-section" style={{ paddingTop: '8px', maxWidth: '960px' }}>
          <span className="vd-eyebrow">
            {market.country === 'CA' ? 'TORONTO, ON · CANADA' : market.heroLocation}
          </span>
          <h1 className="vd-display-l">{t('aboutTitle')}</h1>
          <p className="vd-lead">{locText(ABOUT_COPY.lead)}</p>

          <div
            className="vd-grid-4"
            style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', marginTop: '12px' }}
          >
            {ABOUT_COPY.pillars.map((pillar) => (
              <div key={pillar.num} className="vd-panel" style={{ padding: '24px' }}>
                <span style={{ font: '800 34px/1 var(--font-display)', color: 'var(--brand)' }}>
                  {pillar.num}
                </span>
                <h2 style={{ font: '800 22px/1.2 var(--font-display)', margin: '10px 0 8px' }}>
                  {locText(pillar.title)}
                </h2>
                <p className="vd-muted">{locText(pillar.body)}</p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="vd-section" style={{ paddingTop: '8px', maxWidth: '820px' }}>
          <h1 className="vd-display-l">{t('faqTitle')}</h1>
          <div className="vd-stack" style={{ gap: '10px' }}>
            {FAQ_ITEMS.map((item, idx) => (
              <details key={idx} className="vd-faq__item" open={idx === 0}>
                <summary>{locText(item.q)}</summary>
                <div className="vd-faq__body">{locText(item.a)}</div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
