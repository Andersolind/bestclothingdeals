/**
 * Lightweight route SEO topic copy & Schema.org topical entities for Best Clothing Deals.
 * Shared between Vue client views and build-time SEO prerendering.
 */

export const CLOTHINGSTORE_KNOWS_ABOUT = [
  'Outerwear, Parkas, Puffers & Tailored Coats',
  'Heavyweight Streetwear Hoodies & Graphic Tees',
  'Selvedge Denim, Chinos & Everyday Trousers',
  'Merino & Cashmere Knitwear',
  'Sneakers, Leather Boots & Handcrafted Loafers',
  'Dresses, Tailoring & Contemporary Menswear and Womenswear',
  'Activewear, Fleece Midlayers & Joggers',
  'Leather Bags, Totes, Backpacks & Accessories',
  'Multi-Shop Clothing Price Comparison',
  '180-Day Apparel Price History & Drop Alerts',
];

export const CATEGORY_SEO_COPY = {
  outerwear: {
    summary: {
      en: 'Compare wool coats, down parkas, rain shells, chore jackets, gilets, and blazers across independent boutiques with 180-day price history.',
      fr: 'Comparez manteaux en laine, parkas, imperméables, vestes utilitaires, gilets et blazers dans les boutiques indépendantes avec historique 180 jours.',
      pt: 'Compare casacos de lã, parkas, impermeáveis, coletes e blazers em lojas independentes com histórico de preços de 180 dias.',
      it: 'Confronta cappotti in lana, parka, impermeabili, giacche, gilet e blazer nei negozi indipendenti con storico prezzi a 180 giorni.',
    },
    about: ['Outerwear', 'Winter jackets', 'Parkas & puffers', 'Wool coats', 'Blazers'],
  },
  'jackets-and-coats': {
    summary: {
      en: 'Track wool overcoats, bombers, chore coats, leather jackets, and denim truckers on sale with live size availability.',
      fr: 'Suivez les soldes sur les manteaux en laine, blousons, vestes chore et vestes en cuir avec tailles en stock.',
      pt: 'Acompanhe descontos em casacos, sobretudos de lã, bombers e casacos de trabalho com stock em tempo real.',
      it: 'Monitora offerte su cappotti sartoriali, bomber, giacche chore e giubbotti con disponibilità taglie in tempo reale.',
    },
    about: ['Jackets & coats', 'Wool overcoats', 'Bomber jackets', 'Chore coats'],
  },
  'parkas-and-puffers': {
    summary: {
      en: 'Find insulated down parkas, quilted puffers, and sub-zero winter coats at verified record-low prices.',
      fr: 'Trouvez des parkas en duvet, doudounes matelassées et manteaux d’hiver aux plus bas prix vérifiés.',
      pt: 'Encontre parkas térmicas e blusões acolchoados de inverno aos preços mais baixos verificados.',
      it: 'Trova parka invernali e piumini imbottiti ai minimi storici verificati.',
    },
    about: ['Parkas', 'Down puffers', 'Winter coats'],
  },
  'rain-and-wind-shells': {
    summary: {
      en: 'Compare waterproof rain shells, windbreakers, and technical anoraks tracked nightly across boutiques.',
      fr: 'Comparez imperméables, coupe-vent et anoraks techniques suivis chaque nuit.',
      pt: 'Compare impermeáveis, corta-vento e anoraques técnicos monitorizados todas as noites.',
      it: 'Confronta giacche impermeabili, antivento e anorak tecnici monitorati ogni notte.',
    },
    about: ['Rain jackets', 'Windbreakers', 'Waterproof shells'],
  },
  'vests-and-gilets': {
    summary: {
      en: 'Compare insulated vests, quilted gilets, and fleece bodywarmers for effortless three-season layering.',
      fr: 'Comparez vestes sans manche, gilets matelassés et polaires pour vos superpositions.',
      pt: 'Compare coletes acolchoados, coletes polares e camadas leves em promoção.',
      it: 'Confronta gilet imbottiti, smanicati in pile e capi layering in offerta.',
    },
    about: ['Vests & gilets', 'Insulated vests', 'Layering outerwear'],
  },
  'blazers-and-trench': {
    summary: {
      en: 'Shop tailored blazers, double-breasted sport coats, and classic mac trench coats on sale.',
      fr: 'Magasinez blazers taillés, vestons croisés et trenchs classiques en solde.',
      pt: 'Descubra blazers de alfaiataria e gabardinas clássicas em promoção.',
      it: 'Scopri blazer sartoriali, giacche doppiopetto e trench classici in saldo.',
    },
    about: ['Blazers', 'Trench coats', 'Tailored outerwear'],
  },
  'tops-and-knitwear': {
    summary: {
      en: 'Compare loopback hoodies, merino & cashmere sweaters, Oxford overshirts, and heavyweight tees across verified fashion shops.',
      fr: 'Comparez cotons ouatés, chandails en mérinos et cachemire, chemises Oxford et t-shirts épais dans les boutiques mode vérifiées.',
      pt: 'Compare hoodies, camisolas de lã e cashmere, camisas Oxford e t-shirts em lojas verificadas.',
      it: 'Confronta felpe, maglioni in cashmere e merino, camicie Oxford e t-shirt nei negozi moda verificati.',
    },
    about: ['Hoodies & sweatshirts', 'Cashmere knitwear', 'Oxford shirts', 'T-shirts'],
  },
  'hoodies-and-sweatshirts': {
    summary: {
      en: 'Track French terry hoodies, loopback crewnecks, and garment-dyed sweatshirts on sale.',
      fr: 'Suivez les rabais sur les cotons ouatés en molleton, pulls ras du cou et hoodies.',
      pt: 'Acompanhe promoções em hoodies de algodão orgânico e sweatshirts loopback.',
      it: 'Monitora saldi su felpe con cappuccio, girocollo loopback e crewneck.',
    },
    about: ['Hoodies', 'Sweatshirts', 'French terry crewnecks'],
  },
  't-shirts-and-polos': {
    summary: {
      en: 'Compare organic cotton t-shirts, knit polos, and heavyweight pocket tees at verified lowest prices.',
      fr: 'Comparez t-shirts en coton biologique, polos en maille et t-shirts épais au meilleur prix.',
      pt: 'Compare t-shirts de algodão orgânico e polos de malha aos melhores preços.',
      it: 'Confronta t-shirt in cotone organico e polo in maglia ai migliori prezzi.',
    },
    about: ['T-shirts', 'Knit polos', 'Heavyweight tees'],
  },
  'shirts-and-overshirts': {
    summary: {
      en: 'Shop brushed flannel overshirts, linen button-downs, and crisp Oxford shirts from independent boutiques.',
      fr: 'Magasinez surchemises en flanelle, chemises en lin et chemises Oxford en solde.',
      pt: 'Explore camisas Oxford, sobrecamisas de lã e camisas de linho em promoção.',
      it: 'Esplora overshirt in lana, camicie in lino e camicie Oxford in saldo.',
    },
    about: ['Overshirts', 'Oxford shirts', 'Flannel shirts'],
  },
  'sweaters-and-cardigans': {
    summary: {
      en: 'Compare regenerated cashmere, Scottish lambswool, and fine merino sweaters and cardigans.',
      fr: 'Comparez chandails et cardigans en cachemire, laine d’agneau et mérinos fin.',
      pt: 'Compare camisolas e cardigans em cashmere, lã merino e malha portuguesa.',
      it: 'Confronta maglioni e cardigan in cashmere rigenerato, lana merino e filati italiani.',
    },
    about: ['Cashmere sweaters', 'Merino knitwear', 'Cardigans'],
  },
  'bottoms-and-denim': {
    summary: {
      en: 'Compare Japanese selvedge denim, performance stretch pants, pleated chinos, cargo shorts, and skirts.',
      fr: 'Comparez jeans selvedge, pantalons extensibles, chinos plissés, shorts cargo et jupes en solde.',
      pt: 'Compare ganga selvedge, calças chino, calções cargo e saias em promoção.',
      it: 'Confronta jeans selvedge, pantaloni chino sartoriali, shorts cargo e gonne in saldo.',
    },
    about: ['Selvedge denim', 'Chinos & trousers', 'Shorts', 'Skirts'],
  },
  'jeans-and-denim': {
    summary: {
      en: 'Track raw Japanese selvedge jeans, relaxed straight denim, and performance stretch jeans on sale.',
      fr: 'Suivez les rabais sur les jeans selvedge bruts, coupes droites et denims extensibles.',
      pt: 'Acompanhe descontos em jeans selvedge e ganga orgânica.',
      it: 'Monitora offerte su jeans selvedge giapponesi e denim stretch.',
    },
    about: ['Selvedge jeans', 'Raw denim', 'Stretch jeans'],
  },
  'pants-and-chinos': {
    summary: {
      en: 'Compare tailored wool trousers, relaxed pleated chinos, and everyday stretch pants.',
      fr: 'Comparez pantalons habillés en laine, chinos plissés et pantalons extensibles.',
      pt: 'Compare calças chino, calças de alfaiataria e calças confortáveis.',
      it: 'Confronta pantaloni chino, pantaloni con pince e modelli sartoriali.',
    },
    about: ['Chinos', 'Pleated trousers', 'Everyday pants'],
  },
  'dresses-and-tailoring': {
    summary: {
      en: 'Compare minimalist dresses, tailored two-piece suits, matching sets, and utility jumpsuits.',
      fr: 'Comparez robes minimalistes, complets taillés, ensembles coordonnés et combinaisons.',
      pt: 'Compare vestidos minimalistas, fatos de alfaiataria, conjuntos e macacões.',
      it: 'Confronta abiti minimalisti, completi sartoriali, tailleur e tute intere.',
    },
    about: ['Dresses', 'Suits & tailoring', 'Jumpsuits'],
  },
  footwear: {
    summary: {
      en: 'Compare sneakers, Goodyear-welted leather boots, Italian loafers, flats, and everyday sandals across 70+ boutiques.',
      fr: 'Comparez sneakers, bottes en cuir Goodyear, mocassins italiens et sandales dans plus de 70 boutiques.',
      pt: 'Compare sapatilhas, botas em pele, mocassins italianos e sandálias em mais de 70 lojas.',
      it: 'Confronta sneakers, stivali in pelle, mocassini artigianali italiani e sandali in oltre 70 boutique.',
    },
    about: ['Sneakers', 'Leather boots', 'Loafers & dress shoes', 'Sandals'],
  },
  sneakers: {
    summary: {
      en: 'Track Nike, New Balance, ASICS, adidas Originals, Salomon, and artisanal European sneakers on sale.',
      fr: 'Suivez les rabais sur Nike, New Balance, ASICS, adidas Originals, Salomon et sneakers européennes.',
      pt: 'Acompanhe promoções em Nike, New Balance, ASICS, Sanjo, WAYZ e Superga.',
      it: 'Monitora saldi su Nike, New Balance, ASICS, adidas Originals, Superga e Fessura.',
    },
    about: ['Sneakers', 'Running trainers', 'Limited footwear deals'],
  },
  boots: {
    summary: {
      en: 'Compare Chelsea boots, lace-up service boots, and all-weather leather footwear at verified lows.',
      fr: 'Comparez bottes Chelsea, bottes lacées en cuir et bottes quatre-saisons aux meilleurs prix.',
      pt: 'Compare botas Chelsea e botas em pele fabricadas eticamente.',
      it: 'Confronta stivaletti Chelsea, anfibi e stivali artigianali in pelle.',
    },
    about: ['Chelsea boots', 'Leather boots', 'Service boots'],
  },
  'loafers-and-heels': {
    summary: {
      en: 'Shop handcrafted Italian penny loafers, suede derbies, ballet flats, and dress shoes on sale.',
      fr: 'Magasinez mocassins italiens faits main, derbies en suède, ballerines et souliers habillés.',
      pt: 'Descubra mocassins em pele, sapatos derby e sabrinas em promoção.',
      it: 'Scopri mocassini artigianali Made in Italy, derby in camoscio e ballerine in saldo.',
    },
    about: ['Loafers', 'Derby shoes', 'Flats & heels'],
  },
  'activewear-and-athleisure': {
    summary: {
      en: 'Compare technical training tops, heavyweight joggers, and merino fleece midlayers across active boutiques.',
      fr: 'Comparez hauts d’entraînement, joggeurs en molleton et polaires techniques.',
      pt: 'Compare tops de treino, joggers e polares técnicos em promoção.',
      it: 'Confronta maglie da allenamento, joggers e pile termici in saldo.',
    },
    about: ['Activewear', 'Joggers', 'Fleece midlayers'],
  },
  streetwear: {
    summary: {
      en: 'Compare graphic tees, 450gsm boxy hoodies, and double-knee workwear from top streetwear boutiques.',
      fr: 'Comparez t-shirts graphiques, hoodies épais et pantalons workwear des meilleures boutiques streetwear.',
      pt: 'Compare t-shirts gráficos, hoodies pesados e workwear nas melhores lojas streetwear.',
      it: 'Confronta t-shirt grafiche, felpe heavyweight e pantaloni workwear dalle migliori boutique streetwear.',
    },
    about: ['Streetwear', 'Graphic tees', 'Heavyweight hoodies', 'Workwear'],
  },
  'bags-and-leather': {
    summary: {
      en: 'Compare leather tote bags, commuter backpacks, crossbody slings, wallets, and belts on sale.',
      fr: 'Comparez sacs fourre-tout en cuir, sacs à dos, bandoulières, portefeuilles et ceintures.',
      pt: 'Compare malas tote em pele, mochilas, carteiras e cintos em promoção.',
      it: 'Confronta borse tote in pelle, zaini, tracolle, portafogli e cinture in saldo.',
    },
    about: ['Leather bags', 'Backpacks', 'Wallets & belts'],
  },
  'accessories-and-eyewear': {
    summary: {
      en: 'Compare cashmere beanies, baseball caps, wool scarves, sunglasses, and watches across boutiques.',
      fr: 'Comparez tuques en cachemire, casquettes, écharpes en laine, lunettes de soleil et montres.',
      pt: 'Compare gorros de lã, bonés, cachecóis, óculos de sol e relógios.',
      it: 'Confronta berretti in cashmere, cappellini, sciarpe, occhiali da sole e orologi.',
    },
    about: ['Beanies & caps', 'Scarves & gloves', 'Sunglasses'],
  },
  'essentials-and-lounge': {
    summary: {
      en: 'Compare merino socks, organic underwear, loungewear sets, and sustainable swimwear deals.',
      fr: 'Comparez chaussettes en mérinos, sous-vêtements biologiques, détente et maillots de bain.',
      pt: 'Compare meias de algodão orgânico, loungewear e fatos de banho sustentáveis.',
      it: 'Confronta calze in cashmere, intimo organico, loungewear e costumi da bagno.',
    },
    about: ['Socks & underwear', 'Loungewear', 'Swimwear'],
  },
};

export function getCategorySeoTopic(slug, lang = 'en') {
  const entry = CATEGORY_SEO_COPY[String(slug || '').toLowerCase()];
  if (!entry) return null;
  const text = entry.summary?.[lang] || entry.summary?.en || '';
  return {
    summary: text,
    about: entry.about || [],
  };
}

export function getBrandSeoTopic(brandName, { lang = 'en', count = 0, curr = 'CAD' } = {}) {
  const cleanName = String(brandName || '').trim();
  if (!cleanName) return null;
  const templates = {
    en: `Compare ${count} verified ${cleanName} clothing & footwear deals in ${curr} across independent boutiques with 180-day price history and free alerts.`,
    fr: `Comparez ${count} rabais mode ${cleanName} vérifiés en ${curr} dans les boutiques indépendantes avec historique 180 jours et alertes prix.`,
    pt: `Compare ${count} promoções verificadas ${cleanName} em ${curr} nas lojas de moda monitorizadas com histórico de 180 dias e alertas grátis.`,
    it: `Confronta ${count} offerte moda ${cleanName} verificate in ${curr} nei negozi monitorati con storico prezzi a 180 giorni e avvisi ribasso.`,
  };
  return {
    summary: templates[lang] || templates.en,
    about: [cleanName, `${cleanName} clothing deals`, `${cleanName} price history`],
  };
}

export function getFeaturedTopicHubs(locale = 'en-ca') {
  const loc = String(locale || 'en-ca').toLowerCase();
  if (loc === 'fr-ca') {
    return [
      { label: 'Manteaux & vestes', to: `/${loc}/category/outerwear` },
      { label: 'Cotons ouatés', to: `/${loc}/category/hoodies-and-sweatshirts` },
      { label: 'Espadrilles & baskets', to: `/${loc}/category/sneakers` },
      { label: 'Jeans & denim', to: `/${loc}/category/jeans-and-denim` },
      { label: 'Chandails & mailles', to: `/${loc}/category/sweaters-and-cardigans` },
      { label: 'Bottes en cuir', to: `/${loc}/category/boots` },
      { label: 'Streetwear', to: `/${loc}/category/streetwear` },
      { label: 'Sacs & maroquinerie', to: `/${loc}/category/bags-and-leather` },
    ];
  }
  if (loc === 'pt-pt') {
    return [
      { label: 'Casacos & sobretudos', to: `/${loc}/category/outerwear` },
      { label: 'Sapatilhas', to: `/${loc}/category/sneakers` },
      { label: 'Camisolas & malhas', to: `/${loc}/category/sweaters-and-cardigans` },
      { label: 'Botas', to: `/${loc}/category/boots` },
      { label: 'Camisas', to: `/${loc}/category/shirts-and-overshirts` },
      { label: 'Calças & ganga', to: `/${loc}/category/bottoms-and-denim` },
      { label: 'Malas & pele', to: `/${loc}/category/bags-and-leather` },
      { label: 'Fatos de banho', to: `/${loc}/category/swimwear` },
    ];
  }
  if (loc === 'it-it') {
    return [
      { label: 'Capispalla & giacche', to: `/${loc}/category/outerwear` },
      { label: 'Sneakers', to: `/${loc}/category/sneakers` },
      { label: 'Maglioni & cashmere', to: `/${loc}/category/sweaters-and-cardigans` },
      { label: 'Mocassini & scarpe', to: `/${loc}/category/loafers-and-heels` },
      { label: 'Felpe & hoodie', to: `/${loc}/category/hoodies-and-sweatshirts` },
      { label: 'Pantaloni & denim', to: `/${loc}/category/bottoms-and-denim` },
      { label: 'Streetwear', to: `/${loc}/category/streetwear` },
      { label: 'Borse & pelletteria', to: `/${loc}/category/bags-and-leather` },
    ];
  }
  return [
    { label: 'Outerwear & Coats', to: `/${loc}/category/outerwear` },
    { label: 'Sneakers', to: `/${loc}/category/sneakers` },
    { label: 'Hoodies & Fleece', to: `/${loc}/category/hoodies-and-sweatshirts` },
    { label: 'Knitwear & Sweaters', to: `/${loc}/category/sweaters-and-cardigans` },
    { label: 'Selvedge Denim', to: `/${loc}/category/jeans-and-denim` },
    { label: 'Boots & Loafers', to: `/${loc}/category/boots` },
    { label: 'Streetwear', to: `/${loc}/category/streetwear` },
    { label: 'Bags & Leather', to: `/${loc}/category/bags-and-leather` },
  ];
}
