/**
 * Multilingual (EN/FR/PT/IT) clothing, streetwear, outerwear & footwear filter,
 * taxonomy classifier, brand normalizer, and cross-shop canonical deduplication engine.
 */

export function foldText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function slugify(str) {
  return foldText(str)
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const LIFESTYLE_MIXED_SHOPS = new Set([
  'lost-and-found',
  'deadstock-livestock',
  'muttonhead',
  'ecologyst',
  'tanner-goods',
  'goodhood',
  'outsiders-store',
  'finisterre',
  'sanjo',
  'burel-factory',
  'canoe-club',
]);

// Hard-exclude non-apparel / non-fashion items (homewares, gift cards, electronics, fragrance, etc.)
const GLOBAL_EXCLUDE_RE =
  /\b(gift\s*card|e-?gift|carte\s*cadeau|vale\s*presente|buono\s*regalo|shipping\s*protection|route\s*package|warranty|incense|candle|bougie|vela\b|mug\b|tumbler|flask|thermos|bottle\b|coaster|plate\b|bowl\b|vase\b|ashtray|lamp\b|chair\b|rug\b|blanket|towel\b|pillow|cushion|poster|magazine|book\b|vinyl|record\b|headphone|speaker|adaptor|adapter|charger|head\s*torch|headlamp|flashlight|tent\b|sleeping\s*bag|stove\b|cookset|soap\b|shampoo|lotion|cleansing|serum|moisturizer|perfume|eau\s*de\s*parfum|cologne|fragrance|diffuser|coffee\s*beans|tea\b|spaghetti|olive\s*oil|dog\s*collar|leash|skateboard\s*deck|wax\s*comb|surfboard|bicycle|bike\s*frame|key\s*chain|keychain|sticker|pin\s*badge|donation|tip\b|membership|deposit|alteration|repair\s*fee|shoe\s*care\s*kit|cleaner\s*spray|brush\s*only|laces?\s*only)\b/i;

// Known fashion / clothing / footwear signal words used to validate items from lifestyle shops
const CLOTHING_SIGNAL_RE =
  /\b(jacket|coat|parka|puffer|trench|blazer|anorak|windbreaker|shell|vest\b|gilet|colete|overshirt|shacket|cardigan|sweater|knit|pullover|jumper|crewneck|hoodie|sweatshirt|fleece|fleece|t-?shirt|tee\b|polo|shirt|blouse|henley|tank\s*top|camisole|tunic|bodysuit|jeans?|denim|selvedge|selvage|trouser|pant|pants|chino|cargo|jogger|sweatpant|short|shorts|skirt|legging|tight|dress|gown|jumpsuit|romper|overall|coverall|suit\b|tuxedo|sneaker|trainer|shoe|boot|loafer|derby|oxford|brogue|moccasin|chelsea|clog|mule|sandal|slide|slipper|espadrille|heel|flat\b|ballerina|hat\b|cap\b|beanie|toque|beret|bucket\s*hat|scarf|gloves?|mitten|belt\b|wallet|cardholder|tote|backpack|duffel|duffle|crossbody|messenger\s*bag|shoulder\s*bag|handbag|clutch|pouch|sunglass|eyewear|watch\b|necklace|bracelet|ring\b|earring|sock|socks|underwear|boxer|brief|bra\b|pajama|pyjama|robe\b|swimsuit|bikini|swim\s*trunk|boardshort|manteau|veste|blouson|doudoune|chandail|chemise|pantalon|jupe|robe\b|chaussure|botte|espadrille|basket|casquette|tuque|bonnet|echarpe|gant|sac\b|ceinture|casaco|sobretudo|camisola|camisa|calcas|calcoes|saia|vestido|sapato|sapatilha|bota|chinelo|gorro|bone|cachecol|mala\b|giacca|cappotto|piumino|maglione|felpa|camicia|maglietta|pantaloni|gonna|abito|scarpa|scarpe|stivale|mocassino|cappello|sciarpa|borsa|calze)\b/i;

export function isClothingProduct(raw, shopSlug = '') {
  const title = String(raw?.title || '');
  const vendor = String(raw?.vendor || '');
  const type = String(raw?.product_type || '');
  const tags = Array.isArray(raw?.tags) ? raw.tags.join(' ') : String(raw?.tags || '');
  const combined = foldText(`${title} ${vendor} ${type} ${tags}`);

  if (!title.trim() || title.trim().length < 3) return false;
  if (GLOBAL_EXCLUDE_RE.test(combined)) return false;
  if (/\b(mystery\s*box|sample\s*sale\s*ticket|shipping\s*fee|gift\s*wrap|wrapping)\b/i.test(combined)) {
    return false;
  }

  if (LIFESTYLE_MIXED_SHOPS.has(shopSlug)) {
    return CLOTHING_SIGNAL_RE.test(combined);
  }

  return true;
}

const BRAND_CANONICAL_MAP = {
  nike: { slug: 'nike', name: 'Nike', country: 'USA' },
  'nike sb': { slug: 'nike', name: 'Nike', country: 'USA' },
  'nike sportswear': { slug: 'nike', name: 'Nike', country: 'USA' },
  jordan: { slug: 'jordan', name: 'Jordan', country: 'USA' },
  'air jordan': { slug: 'jordan', name: 'Jordan', country: 'USA' },
  adidas: { slug: 'adidas', name: 'adidas', country: 'Germany' },
  'adidas originals': { slug: 'adidas', name: 'adidas', country: 'Germany' },
  'new balance': { slug: 'new-balance', name: 'New Balance', country: 'USA' },
  asics: { slug: 'asics', name: 'ASICS', country: 'Japan' },
  salomon: { slug: 'salomon', name: 'Salomon', country: 'France' },
  saucony: { slug: 'saucony', name: 'Saucony', country: 'USA' },
  converse: { slug: 'converse', name: 'Converse', country: 'USA' },
  vans: { slug: 'vans', name: 'Vans', country: 'USA' },
  puma: { slug: 'puma', name: 'PUMA', country: 'Germany' },
  reebok: { slug: 'reebok', name: 'Reebok', country: 'USA' },
  'dr martens': { slug: 'dr-martens', name: 'Dr. Martens', country: 'UK' },
  'dr. martens': { slug: 'dr-martens', name: 'Dr. Martens', country: 'UK' },
  birkenstock: { slug: 'birkenstock', name: 'Birkenstock', country: 'Germany' },
  blundstone: { slug: 'blundstone', name: 'Blundstone', country: 'Australia' },
  clarks: { slug: 'clarks', name: 'Clarks', country: 'UK' },
  'clarks originals': { slug: 'clarks', name: 'Clarks', country: 'UK' },
  timberland: { slug: 'timberland', name: 'Timberland', country: 'USA' },
  'reigning champ': { slug: 'reigning-champ', name: 'Reigning Champ', country: 'Canada' },
  kotn: { slug: 'kotn', name: 'Kotn', country: 'Canada' },
  duer: { slug: 'duer', name: 'DUER', country: 'Canada' },
  tentree: { slug: 'tentree', name: 'tentree', country: 'Canada' },
  'oak + fort': { slug: 'oak-and-fort', name: 'Oak + Fort', country: 'Canada' },
  'oak and fort': { slug: 'oak-and-fort', name: 'Oak + Fort', country: 'Canada' },
  'poppy barley': { slug: 'poppy-barley', name: 'Poppy Barley', country: 'Canada' },
  'province of canada': { slug: 'province-of-canada', name: 'Province of Canada', country: 'Canada' },
  anian: { slug: 'anian', name: 'Anian', country: 'Canada' },
  ecologyst: { slug: 'ecologyst', name: 'Ecologyst', country: 'Canada' },
  encircled: { slug: 'encircled', name: 'Encircled', country: 'Canada' },
  'naked & famous': { slug: 'naked-and-famous', name: 'Naked & Famous', country: 'Canada' },
  'naked & famous denim': { slug: 'naked-and-famous', name: 'Naked & Famous', country: 'Canada' },
  'red canoe': { slug: 'red-canoe', name: 'Red Canoe', country: 'Canada' },
  'peace collective': { slug: 'peace-collective', name: 'Peace Collective', country: 'Canada' },
  kith: { slug: 'kith', name: 'Kith', country: 'USA' },
  'carhartt wip': { slug: 'carhartt-wip', name: 'Carhartt WIP', country: 'USA' },
  carhartt: { slug: 'carhartt-wip', name: 'Carhartt WIP', country: 'USA' },
  stussy: { slug: 'stussy', name: 'Stüssy', country: 'USA' },
  'stüssy': { slug: 'stussy', name: 'Stüssy', country: 'USA' },
  'the north face': { slug: 'the-north-face', name: 'The North Face', country: 'USA' },
  patagonia: { slug: 'patagonia', name: 'Patagonia', country: 'USA' },
  "arc'teryx": { slug: 'arcteryx', name: "Arc'teryx", country: 'Canada' },
  arcteryx: { slug: 'arcteryx', name: "Arc'teryx", country: 'Canada' },
  'stone island': { slug: 'stone-island', name: 'Stone Island', country: 'Italy' },
  'c.p. company': { slug: 'cp-company', name: 'C.P. Company', country: 'Italy' },
  'cp company': { slug: 'cp-company', name: 'C.P. Company', country: 'Italy' },
  'save the duck': { slug: 'save-the-duck', name: 'Save The Duck', country: 'Italy' },
  velasca: { slug: 'velasca', name: 'Velasca', country: 'Italy' },
  'pini parma': { slug: 'pini-parma', name: 'Pini Parma', country: 'Italy' },
  superga: { slug: 'superga', name: 'Superga', country: 'Italy' },
  boglioli: { slug: 'boglioli', name: 'Boglioli', country: 'Italy' },
  slowear: { slug: 'slowear', name: 'Slowear', country: 'Italy' },
  incotex: { slug: 'slowear', name: 'Slowear', country: 'Italy' },
  'daniele fiesoli': { slug: 'daniele-fiesoli', name: 'Daniele Fiesoli', country: 'Italy' },
  rifo: { slug: 'rifo', name: 'Rifò', country: 'Italy' },
  'rifò': { slug: 'rifo', name: 'Rifò', country: 'Italy' },
  fessura: { slug: 'fessura', name: 'Fessura', country: 'Italy' },
  womsh: { slug: 'womsh', name: 'Womsh', country: 'Italy' },
  'taylor stitch': { slug: 'taylor-stitch', name: 'Taylor Stitch', country: 'USA' },
  'marine layer': { slug: 'marine-layer', name: 'Marine Layer', country: 'USA' },
  faherty: { slug: 'faherty', name: 'Faherty', country: 'USA' },
  'faherty brand': { slug: 'faherty', name: 'Faherty', country: 'USA' },
  outerknown: { slug: 'outerknown', name: 'Outerknown', country: 'USA' },
  allbirds: { slug: 'allbirds', name: 'Allbirds', country: 'USA' },
  cotopaxi: { slug: 'cotopaxi', name: 'Cotopaxi', country: 'USA' },
  'american trench': { slug: 'american-trench', name: 'American Trench', country: 'USA' },
  'dehen 1920': { slug: 'dehen-1920', name: 'Dehen 1920', country: 'USA' },
  'imogene + willie': { slug: 'imogene-and-willie', name: 'Imogene + Willie', country: 'USA' },
  'brave star selvage': { slug: 'brave-star-selvage', name: 'Brave Star Selvage', country: 'USA' },
  'wax london': { slug: 'wax-london', name: 'Wax London', country: 'UK' },
  'universal works': { slug: 'universal-works', name: 'Universal Works', country: 'UK' },
  folk: { slug: 'folk', name: 'Folk', country: 'UK' },
  'folk clothing': { slug: 'folk', name: 'Folk', country: 'UK' },
  'oliver spencer': { slug: 'oliver-spencer', name: 'Oliver Spencer', country: 'UK' },
  sunspel: { slug: 'sunspel', name: 'Sunspel', country: 'UK' },
  represent: { slug: 'represent', name: 'Represent', country: 'UK' },
  'represent clothing': { slug: 'represent', name: 'Represent', country: 'UK' },
  finisterre: { slug: 'finisterre', name: 'Finisterre', country: 'UK' },
  percival: { slug: 'percival', name: 'Percival', country: 'UK' },
  kestin: { slug: 'kestin', name: 'Kestin', country: 'UK' },
  barbour: { slug: 'barbour', name: 'Barbour', country: 'UK' },
  'fred perry': { slug: 'fred-perry', name: 'Fred Perry', country: 'UK' },
  isto: { slug: 'isto', name: 'ISTO.', country: 'Portugal' },
  'isto.': { slug: 'isto', name: 'ISTO.', country: 'Portugal' },
  'la paz': { slug: 'la-paz', name: 'La Paz', country: 'Portugal' },
  sanjo: { slug: 'sanjo', name: 'Sanjo', country: 'Portugal' },
  wayz: { slug: 'wayz', name: 'WAYZ', country: 'Portugal' },
  'nae vegan shoes': { slug: 'nae-vegan', name: 'NAE Vegan Shoes', country: 'Portugal' },
  nae: { slug: 'nae-vegan', name: 'NAE Vegan Shoes', country: 'Portugal' },
  latitid: { slug: 'latitid', name: 'LATITID', country: 'Portugal' },
  '38 graus': { slug: '38-graus', name: '38 Graus', country: 'Portugal' },
  paez: { slug: 'paez', name: 'Paez', country: 'Portugal' },
  naturapura: { slug: 'naturapura', name: 'NaturaPura', country: 'Portugal' },
  'polo ralph lauren': { slug: 'ralph-lauren', name: 'Polo Ralph Lauren', country: 'USA' },
  'ralph lauren': { slug: 'ralph-lauren', name: 'Polo Ralph Lauren', country: 'USA' },
  rrl: { slug: 'rrl', name: 'RRL', country: 'USA' },
  'levi\'s': { slug: 'levis', name: "Levi's", country: 'USA' },
  levis: { slug: 'levis', name: "Levi's", country: 'USA' },
  dickies: { slug: 'dickies', name: 'Dickies', country: 'USA' },
  champion: { slug: 'champion', name: 'Champion', country: 'USA' },
  'ami paris': { slug: 'ami-paris', name: 'AMI Paris', country: 'France' },
  'a.p.c.': { slug: 'apc', name: 'A.P.C.', country: 'France' },
  apc: { slug: 'apc', name: 'A.P.C.', country: 'France' },
  'acne studios': { slug: 'acne-studios', name: 'Acne Studios', country: 'Sweden' },
  'our legacy': { slug: 'our-legacy', name: 'Our Legacy', country: 'Sweden' },
  'norse projects': { slug: 'norse-projects', name: 'Norse Projects', country: 'Denmark' },
  'nn07': { slug: 'nn07', name: 'NN.07', country: 'Denmark' },
  'nn.07': { slug: 'nn07', name: 'NN.07', country: 'Denmark' },
  'beams plus': { slug: 'beams-plus', name: 'Beams Plus', country: 'Japan' },
  'engineered garments': { slug: 'engineered-garments', name: 'Engineered Garments', country: 'USA' },
  needles: { slug: 'needles', name: 'Needles', country: 'Japan' },
  'human made': { slug: 'human-made', name: 'Human Made', country: 'Japan' },
  'neighborhood': { slug: 'neighborhood', name: 'NEIGHBORHOOD', country: 'Japan' },
  'wtaps': { slug: 'wtaps', name: 'WTAPS', country: 'Japan' },
  'maison margiela': { slug: 'maison-margiela', name: 'Maison Margiela', country: 'France' },
  'rick owens': { slug: 'rick-owens', name: 'Rick Owens', country: 'USA' },
  'maison kitsune': { slug: 'maison-kitsune', name: 'Maison Kitsuné', country: 'France' },
  'marni': { slug: 'marni', name: 'Marni', country: 'Italy' },
  'jacquemus': { slug: 'jacquemus', name: 'Jacquemus', country: 'France' },
  'nudie jeans': { slug: 'nudie-jeans', name: 'Nudie Jeans', country: 'Sweden' },
  'unbranded': { slug: 'unbranded', name: 'The Unbranded Brand', country: 'Canada' },
  'the unbranded brand': { slug: 'unbranded', name: 'The Unbranded Brand', country: 'Canada' },
  'iron heart': { slug: 'iron-heart', name: 'Iron Heart', country: 'Japan' },
  '3sixteen': { slug: '3sixteen', name: '3sixteen', country: 'USA' },
  'merz b. schwanen': { slug: 'merz-b-schwanen', name: 'Merz b. Schwanen', country: 'Germany' },
  'porter': { slug: 'porter-yoshida', name: 'Porter-Yoshida & Co.', country: 'Japan' },
  'porter-yoshida': { slug: 'porter-yoshida', name: 'Porter-Yoshida & Co.', country: 'Japan' },
  'filson': { slug: 'filson', name: 'Filson', country: 'USA' },
  'pendleton': { slug: 'pendleton', name: 'Pendleton', country: 'USA' },
  'woolrich': { slug: 'woolrich', name: 'Woolrich', country: 'USA' },
  'gramicci': { slug: 'gramicci', name: 'Gramicci', country: 'USA' },
  'snow peak': { slug: 'snow-peak', name: 'Snow Peak', country: 'Japan' },
  'and wander': { slug: 'and-wander', name: 'and wander', country: 'Japan' },
  'goldwin': { slug: 'goldwin', name: 'Goldwin', country: 'Japan' },
  'hoka': { slug: 'hoka', name: 'HOKA', country: 'USA' },
  'on running': { slug: 'on-running', name: 'On', country: 'Switzerland' },
  'ugg': { slug: 'ugg', name: 'UGG', country: 'USA' },
  'rains': { slug: 'rains', name: 'Rains', country: 'Denmark' },
  'veja': { slug: 'veja', name: 'Veja', country: 'France' },
};

export function normalizeBrand(rawVendor = '', rawTitle = '') {
  const cleaned = String(rawVendor || '').trim().replace(/\s+/g, ' ');
  const key = foldText(cleaned);
  if (key && BRAND_CANONICAL_MAP[key]) {
    return BRAND_CANONICAL_MAP[key];
  }
  const foldedTitle = foldText(rawTitle);
  if (
    !key ||
    /shop|store|boutique|clothing|sneakers|deadstock|livestock|rooney|nomad|gravitypope|slam\s*jam|one\s*block|goodhood|bodega|concepts|notre|feature|packer|feeting|wrong\s*weather|urban\s*jungle|black\s*box|special\s*milano|antonia|antonioli|biffi|eraldo/i.test(
      key
    )
  ) {
    for (const [alias, info] of Object.entries(BRAND_CANONICAL_MAP)) {
      if (foldedTitle.startsWith(`${alias} `) || foldedTitle === alias) {
        return info;
      }
    }
  }
  if (!cleaned) {
    return { slug: 'atelier-essentials', name: 'Atelier Essentials', country: 'Canada' };
  }
  const slug = slugify(cleaned) || 'atelier-essentials';
  return { slug, name: cleaned, country: 'Canada' };
}

/**
 * Classifies a fashion/apparel/footwear product into { categorySlug, subCategorySlug }
 * across EN, FR, PT, and IT titles, product_type, and tags.
 */
export function classifyClothingProduct(raw) {
  const title = foldText(raw?.title || '');
  const type = foldText(raw?.product_type || '');
  const tags = foldText(Array.isArray(raw?.tags) ? raw.tags.join(' ') : raw?.tags || '');
  const text = `${title} ${type}`;
  const full = `${title} ${type} ${tags}`;

  // 1. Footwear (check early so sneaker/boot/loafer titles aren't misread)
  if (
    /\b(boots?|botte|bottes|bota|botas|stival[ei]|anfib[io]|chelsea\s*boot|chukka|lace-?up\s*boot|work\s*boot|combat\s*boot|blundstone|timberland)\b/.test(
      text
    ) &&
    !/\b(bootcut|boot\s*cut|sock)\b/.test(title)
  ) {
    return { categorySlug: 'footwear', subCategorySlug: 'boots' };
  }
  if (
    /\b(sandals?|slides?|flip[- ]?flops?|mules?|clogs?|espadrilles?|slippers?|sandales?|sandalias?|chinelos?|ciabatte|sandali|birkenstock|paez)\b/.test(
      text
    )
  ) {
    return { categorySlug: 'footwear', subCategorySlug: 'sandals-and-slides' };
  }
  if (
    /\b(loafers?|moccasins?|mocassins?|mocassin[oi]|derby|derbies|oxford\s*shoe|brogues?|monk\s*strap|ballet\s*flat|ballerin[ae]|flats?\b|heels?|pumps?\b|mary\s*jane|boat\s*shoe|dress\s*shoe)\b/.test(
      text
    )
  ) {
    return { categorySlug: 'footwear', subCategorySlug: 'loafers-and-heels' };
  }
  if (
    /\b(sneakers?|trainers?|running\s*shoes?|basketball\s*shoes?|skate\s*shoes?|low\s*top|high\s*top|air\s*force|air\s*jordan|air\s*max|dunk\s*low|dunk\s*high|gel-?kayano|gel-?1130|gel-?nyc|chuck\s*70|superstar|samba|gazelle|spezial|990v|991|992|993|2002r|1906r|574|xt-?6|speedcross|progrid|omni\s*9|sapatilhas?|baskets?|espadrilles?|scarpe\s*sportive|shoes?\b|footwear|calzado|calcado|calzature)\b/.test(
      text
    ) &&
    !/\b(shirt|jacket|hoodie|pant|short|bag|sock|hat|cap)\b/.test(title)
  ) {
    return { categorySlug: 'footwear', subCategorySlug: 'sneakers' };
  }

  // 2. Swimwear
  if (/\b(swimsuit|swimwear|bikini|swim\s*short|swim\s*trunk|boardshort|maillot\s*de\s*bain|fato\s*de\s*banho|costume\s*da\s*bagno|biquini)\b/.test(text)) {
    return { categorySlug: 'essentials-and-lounge', subCategorySlug: 'swimwear' };
  }

  // 3. Socks, underwear & loungewear
  if (/\b(socks?|chaussettes?|meias?|calze|calzini|underwear|boxer|briefs?|trunk\s*pack|bralette|sous[- ]?vetement|intimo|roupa\s*interior)\b/.test(text)) {
    return { categorySlug: 'essentials-and-lounge', subCategorySlug: 'socks-and-underwear' };
  }
  if (/\b(pajamas?|pyjamas?|loungewear|bathrobe|dressing\s*gown|sleepwear|pigiam[ai]|robes?\s*de\s*chambre)\b/.test(text)) {
    return { categorySlug: 'essentials-and-lounge', subCategorySlug: 'loungewear-and-sleep' };
  }

  // 4. Bags, leather goods, belts & wallets
  if (/\b(backpacks?|rucksacks?|duffels?|duffles?|weekender|gym\s*bag|sacs?\s*a\s*dos|mochilas?|zain[oi]|borson[ei])\b/.test(text)) {
    return { categorySlug: 'bags-and-leather', subCategorySlug: 'backpacks-and-duffels' };
  }
  if (/\b(wallets?|card\s*holders?|cardholders?|porta[- ]?cartoes|portafogli|portefeuilles?|belts?|ceintures?|cintos?|cintur[ae]|coin\s*purse|key\s*case)\b/.test(text)) {
    return { categorySlug: 'bags-and-leather', subCategorySlug: 'wallets-and-belts' };
  }
  if (/\b(tote\s*bag|totes?\b|crossbody|shoulder\s*bag|messenger\s*bag|sling\s*bag|handbag|clutch|pouch|shopper\s*bag|sac\s*a\s*main|bandouliere|malas?\b|bors[ae]\b|bag\b)\b/.test(text)) {
    return { categorySlug: 'bags-and-leather', subCategorySlug: 'totes-and-crossbody' };
  }

  // 5. Accessories & Eyewear
  if (/\b(sunglass(?:es)?|eyewear|frames?\b|lunettes?\s*de\s*soleil|oculos|occhiali)\b/.test(text)) {
    return { categorySlug: 'accessories-and-eyewear', subCategorySlug: 'sunglasses-and-eyewear' };
  }
  if (/\b(beanies?|toques?|caps?\b|baseball\s*cap|bucket\s*hat|trucker\s*hat|berets?|fedoras?|hats?\b|watch\s*cap|casquettes?|tuques?|bonnets?|gorros?|bones?|cappellin[oi]|cappello)\b/.test(text)) {
    return { categorySlug: 'accessories-and-eyewear', subCategorySlug: 'hats-and-beanies' };
  }
  if (/\b(scarf|scarves|echarpes?|cachecois?|cachecol|sciarpa|sciarpe|gloves?|mittens?|gants?|luvas?|guanti|bandana|neck\s*warmer)\b/.test(text)) {
    return { categorySlug: 'accessories-and-eyewear', subCategorySlug: 'scarves-and-gloves' };
  }
  if (/\b(watch|watches|g-?shock|necklace|bracelet|earrings?|rings?\b|pendant|chain\s*necklace|jewelry|jewellery|bijoux|joalharia|gioielli|orologi)\b/.test(text)) {
    return { categorySlug: 'accessories-and-eyewear', subCategorySlug: 'jewelry-and-watches' };
  }

  // 6. Dresses, jumpsuits & tailored suits
  if (/\b(jumpsuits?|rompers?|overalls?|coveralls?|dungarees?|combinaisons?|macacoes?|macacao|tuta\s*intera)\b/.test(text)) {
    return { categorySlug: 'dresses-and-tailoring', subCategorySlug: 'jumpsuits-and-rompers' };
  }
  if (/\b(dress|dresses|midi\s*dress|maxi\s*dress|mini\s*dress|slip\s*dress|shirt\s*dress|sundress|robes?\b|vestidos?|abit[oi]\b)\b/.test(text) && !/\b(dress\s*shirt|dress\s*pant|dress\s*shoe|dressing)\b/.test(title)) {
    return { categorySlug: 'dresses-and-tailoring', subCategorySlug: 'dresses' };
  }
  if (/\b(suits?\b|tuxedo|tailored\s*set|matching\s*set|two[- ]?piece|complets?\b|tailleur|fatos?\b|completi)\b/.test(text) && !/\b(tracksuit|swimsuit|sweatsuit)\b/.test(title)) {
    return { categorySlug: 'dresses-and-tailoring', subCategorySlug: 'suits-and-sets' };
  }

  // 7. Outerwear (parkas, puffers, rain/wind shells, vests, blazers, jackets/coats)
  if (/\b(parkas?|puffers?|down\s*jacket|down\s*coat|piumin[oi]|doudounes?|insulated\s*jacket|quilted\s*coat)\b/.test(text)) {
    return { categorySlug: 'outerwear', subCategorySlug: 'parkas-and-puffers' };
  }
  if (/\b(rain\s*jacket|raincoat|windbreaker|wind\s*shell|gore[- ]?tex|hardshell|softshell|anorak|waterproof\s*jacket|coupe[- ]?vent|impermeable|impermeabile|impermeavel|corta[- ]?vento|antivento)\b/.test(text)) {
    return { categorySlug: 'outerwear', subCategorySlug: 'rain-and-wind-shells' };
  }
  if (/\b(vests?\b|gilets?\b|coletes?\b|bodywarmer|puffer\s*vest|insulated\s*vest|quilted\s*vest|smanicat[oi])\b/.test(text)) {
    return { categorySlug: 'outerwear', subCategorySlug: 'vests-and-gilets' };
  }
  if (/\b(blazers?|trench\s*coat|trench|sport\s*coat|suit\s*jacket|mac\s*coat|gabardina|double[- ]?breasted)\b/.test(text)) {
    return { categorySlug: 'outerwear', subCategorySlug: 'blazers-and-trench' };
  }
  if (/\b(jackets?|coats?|bomber|overcoat|peacoat|chore\s*coat|chore\s*jacket|trucker\s*jacket|denim\s*jacket|leather\s*jacket|track\s*jacket|varsity|blouson|manteaux?|manteau|vestes?\b|casacos?|sobretudos?|giacc[ah]e?|cappott[oi])\b/.test(text)) {
    return { categorySlug: 'outerwear', subCategorySlug: 'jackets-and-coats' };
  }

  // 8. Activewear & Athleisure
  if (/\b(joggers?|sweatpants?|track\s*pants?|fleece\s*pant|lounge\s*pant|running\s*pant|joggeurs?|pantalons?\s*sport)\b/.test(text)) {
    return { categorySlug: 'activewear-and-athleisure', subCategorySlug: 'joggers-and-track-pants' };
  }
  if (/\b(fleece\s*(pullover|half[- ]?zip|quarter[- ]?zip|jacket|crew)|quarter[- ]?zip|half[- ]?zip|polaire|pile\b|midlayer|thermal\s*top)\b/.test(text)) {
    return { categorySlug: 'activewear-and-athleisure', subCategorySlug: 'performance-fleece' };
  }
  if (/\b(training\s*top|running\s*top|running\s*tee|athletic\s*tee|workout|gym\s*top|sports?\s*bra|compression|performance\s*tee|dri-?fit|tech\s*tee)\b/.test(text)) {
    return { categorySlug: 'activewear-and-athleisure', subCategorySlug: 'training-tops' };
  }

  // 9. Bottoms & Denim
  if (/\b(jeans?|denim|selvedge|selvage|501|505|511|straight\s*fit\s*denim|ganga)\b/.test(text)) {
    return { categorySlug: 'bottoms-and-denim', subCategorySlug: 'jeans-and-denim' };
  }
  if (/\b(skirts?|leggings?|tights?|jupes?|saias?|gonn[ae])\b/.test(text)) {
    return { categorySlug: 'bottoms-and-denim', subCategorySlug: 'skirts-and-leggings' };
  }
  if (/\b(shorts?|cargo\s*short|sweatshort|chino\s*short|bermuda|calcoes|pantaloncini)\b/.test(text)) {
    return { categorySlug: 'bottoms-and-denim', subCategorySlug: 'shorts-and-cargo' };
  }
  if (/\b(pants?|trousers?|chinos?|slacks|pleated\s*trouser|fatigue\s*pant|utility\s*pant|work\s*pant|carpenter\s*pant|double\s*knee|pantalons?|calcas|pantaloni)\b/.test(text)) {
    if (/\b(double\s*knee|utility|carpenter|work\s*pant|fatigue)\b/.test(full)) {
      return { categorySlug: 'streetwear', subCategorySlug: 'workwear-and-utility' };
    }
    return { categorySlug: 'bottoms-and-denim', subCategorySlug: 'pants-and-chinos' };
  }

  // 10. Streetwear & Tops/Knitwear
  if (/\b(hoodies?|hooded\s*sweatshirt|sweatshirts?|crewneck|crew\s*neck\s*sweat|loopback|loopwheel|coton\s*ouate|felp[ae])\b/.test(text)) {
    if (/\b(heavyweight|400gsm|450gsm|500gsm|boxy|oversized|loopwheel|graphic|vintage|washed|represent|kith|stussy|carhartt)\b/.test(full)) {
      return { categorySlug: 'streetwear', subCategorySlug: 'heavyweight-fleece' };
    }
    return { categorySlug: 'tops-and-knitwear', subCategorySlug: 'hoodies-and-sweatshirts' };
  }
  if (/\b(sweaters?|cardigans?|knitwear|knits?\b|jumpers?|pullovers?|turtlenecks?|mock\s*neck|cashmere|merino|lambswool|chandails?|maglion[ei]|camisolas?\s*de\s*malha)\b/.test(text)) {
    return { categorySlug: 'tops-and-knitwear', subCategorySlug: 'sweaters-and-cardigans' };
  }
  if (/\b(overshirts?|shackets?|cpo\s*shirt|oxford\s*shirt|button[- ]?down|button[- ]?up|flannel|chambray|linen\s*shirt|work\s*shirt|camp\s*collar|blouses?|chemises?|surchemises?|camisas?|camic[ie]a?)\b/.test(text)) {
    return { categorySlug: 'tops-and-knitwear', subCategorySlug: 'shirts-and-overshirts' };
  }
  if (/\b(graphic\s*tee|graphic\s*t-?shirt|printed\s*tee|logo\s*tee|band\s*tee)\b/.test(text)) {
    return { categorySlug: 'streetwear', subCategorySlug: 'graphic-tees' };
  }
  if (/\b(t-?shirts?|tees?\b|polos?|polo\s*shirt|henleys?|long\s*sleeve|short\s*sleeve|tank\s*top|tops?\b|camisolas?|magliett[ae])\b/.test(text)) {
    return { categorySlug: 'tops-and-knitwear', subCategorySlug: 't-shirts-and-polos' };
  }

  // Soft fallbacks
  if (/\b(workwear|chore|canvas|duck\s*canvas|ripstop|utility)\b/.test(full)) {
    return { categorySlug: 'streetwear', subCategorySlug: 'workwear-and-utility' };
  }
  if (/\b(outerwear|winter|coat|jacket)\b/.test(full)) {
    return { categorySlug: 'outerwear', subCategorySlug: 'jackets-and-coats' };
  }
  if (/\b(footwear|shoe|sneaker|boot)\b/.test(full)) {
    return { categorySlug: 'footwear', subCategorySlug: 'sneakers' };
  }
  return { categorySlug: 'tops-and-knitwear', subCategorySlug: 't-shirts-and-polos' };
}

const COLOR_SWATCH_MAP = [
  [/\b(black|noir|preto|nero|obsidian|onyx|jet|coal|charcoal|graphite|caviar|pitch)\b/i, '#181c24'],
  [/\b(white|blanc|branco|bianco|ecru|ivory|chalk|cream|off[- ]?white|bone|pearl|natural|snow|niege)\b/i, '#eef0ec'],
  [/\b(grey|gray|gris|cinza|grigio|heather|silver|slate|ash|smoke|stone|pewter|cement)\b/i, '#7b8794'],
  [/\b(navy|marine|midnight|indigo|marinho|blu|cobalt|royal)\b/i, '#1e3a6e'],
  [/\b(blue|bleu|azul|azzurro|sky|denim|chambray|slate\s*blue|teal|cyan|cerulean)\b/i, '#2563eb'],
  [/\b(green|vert|verde|olive|sage|forest|emerald|khaki|moss|thyme|cypress|eucalyptus|pine|army|sycamore)\b/i, '#2f6f4e'],
  [/\b(red|rouge|vermelho|rosso|crimson|scarlet|brick|burgundy|maroon|wine|oxblood|bordeaux|cherry)\b/i, '#b91c3c'],
  [/\b(orange|terracotta|rust|copper|amber|ochre|burnt|coral|apricot)\b/i, '#d95f24'],
  [/\b(yellow|jaune|amarelo|giallo|butter|mustard|gold|honey|lemon|sandstone|sun)\b/i, '#d4a72c'],
  [/\b(brown|brun|castanho|marrone|tan|beige|sand|taupe|camel|dune|oat|espresso|walnut|oak|chocolate|almond|tobacco)\b/i, '#8b5e3c'],
  [/\b(pink|rose|rosa|blush|mauve|berry|magenta|fuchsia|coral\s*pink)\b/i, '#db4b7e'],
  [/\b(purple|violet|plum|lavender|lilac|aubergine|grape|amethyst)\b/i, '#7c3aed'],
];

export function resolveColorSwatch(colorName = '') {
  for (const [re, hex] of COLOR_SWATCH_MAP) {
    if (re.test(colorName)) return hex;
  }
  return '#475569';
}

/**
 * Builds a canonical product merge key so identical clothing/sneaker styles carried
 * by multiple shops collapse into one multi-shop comparison product.
 */
export function buildCanonicalKey(brandSlug, rawTitle, subCategorySlug) {
  let t = foldText(rawTitle || '');
  const brandWords = brandSlug.replace(/-/g, ' ');
  if (t.startsWith(`${brandWords} `)) {
    t = t.slice(brandWords.length + 1);
  }
  t = t
    .replace(/\b(men'?s?|mens|homme|hommes|uomo|homem)\b/g, 'men')
    .replace(/\b(women'?s?|womens|femme|femmes|wmns|donna|mulher)\b/g, 'women')
    .replace(/\b(unisex|unisexe)\b/g, '')
    .replace(
      /\b(black|noir|nero|preto|white|blanc|bianco|branco|navy|olive|blue|bleu|red|rouge|green|vert|grey|gray|gris|beige|cream|ecru|yellow|orange|pink|rose|purple|brown|tan|silver|charcoal|heather|vintage|washed)\b/g,
      ''
    )
    .replace(/\b(xxs|xs|small|medium|large|xl|xxl|2xl|3xl|one\s*size|taille\s*unique)\b/g, '')
    .replace(/\b(2024|2025|2026|2027|fw25|ss25|fw26|ss26)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  const tokens = [...new Set(t.split(/\s+/).filter((w) => w.length >= 2))].sort();
  if (tokens.length < 2) {
    return `${brandSlug}::${subCategorySlug}::${slugify(rawTitle)}`;
  }
  return `${brandSlug}::${subCategorySlug}::${tokens.slice(0, 6).join('-')}`;
}
