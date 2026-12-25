/**
 * Full-text multilingual (EN/FR/PT/IT) clothing & footwear search engine & multi-entity typeahead.
 * Supports tokenization, stemming, apparel synonym expansion, typo tolerance
 * (bounded Damerau-Levenshtein), SKU/UPC lookup, relevance ranking, and
 * 6-bucket autocomplete (queries, scoped, categories, brands, shops, products).
 */

import { foldText } from './catalogClassifier.js';
import { getMarket } from '../config/markets.js';
import {
  matchKeywordSuggestions,
  getCategoryKeywordTokenMap,
} from '../config/seoKeywords.js';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'for', 'of', 'in', 'on', 'with', 'and', 'or', 'to', 'by',
  'de', 'du', 'des', 'la', 'le', 'les', 'et', 'ou', 'pour', 'avec', 'en', 'au', 'aux', 'un', 'une',
]);

const IRREGULAR_STEMS = {
  hoodies: 'hoodie',
  sweatshirts: 'sweatshirt',
  sweaters: 'sweater',
  cardigans: 'cardigan',
  jackets: 'jacket',
  coats: 'coat',
  parkas: 'parka',
  puffers: 'puffer',
  blazers: 'blazer',
  trenchs: 'trench',
  trenches: 'trench',
  vests: 'vest',
  gilets: 'gilet',
  coletes: 'colete',
  shirts: 'shirt',
  overshirts: 'overshirt',
  shackets: 'shacket',
  tshirts: 'tshirt',
  tees: 'tee',
  polos: 'polo',
  blouses: 'blouse',
  jeans: 'jean',
  pants: 'pant',
  trousers: 'trouser',
  chinos: 'chino',
  shorts: 'short',
  joggers: 'jogger',
  sweatpants: 'sweatpant',
  leggings: 'legging',
  skirts: 'skirt',
  dresses: 'dress',
  suits: 'suit',
  jumpsuits: 'jumpsuit',
  sneakers: 'sneaker',
  trainers: 'trainer',
  shoes: 'shoe',
  boots: 'boot',
  loafers: 'loafer',
  moccasins: 'moccasin',
  sandals: 'sandal',
  slides: 'slide',
  heels: 'heel',
  flats: 'flat',
  bags: 'bag',
  totes: 'tote',
  backpacks: 'backpack',
  duffels: 'duffel',
  wallets: 'wallet',
  belts: 'belt',
  hats: 'hat',
  caps: 'cap',
  beanies: 'beanie',
  toques: 'toque',
  scarves: 'scarf',
  gloves: 'glove',
  sunglasses: 'sunglass',
  glasses: 'sunglass',
  watches: 'watch',
  socks: 'sock',
  manteaux: 'manteau',
  vestes: 'veste',
  doudounes: 'doudoune',
  chandails: 'chandail',
  chemises: 'chemise',
  pantalons: 'pantalon',
  jupes: 'jupe',
  robes: 'robe',
  chaussures: 'chaussure',
  bottes: 'botte',
  espadrilles: 'espadrille',
  baskets: 'basket',
  casquettes: 'casquette',
  tuques: 'tuque',
  echarpes: 'echarpe',
  gants: 'gant',
  sacs: 'sac',
  ceintures: 'ceinture',
  casacos: 'casaco',
  camisolas: 'camisola',
  camisas: 'camisa',
  calcas: 'calca',
  calcoes: 'calcao',
  saias: 'saia',
  vestidos: 'vestido',
  sapatilhas: 'sapatilha',
  sapatos: 'sapato',
  botas: 'bota',
  giacche: 'giacca',
  cappotti: 'cappotto',
  piumini: 'piumino',
  maglioni: 'maglione',
  felpe: 'felpa',
  camicie: 'camicia',
  magliette: 'maglietta',
  pantaloni: 'pantalon',
  gonne: 'gonna',
  abiti: 'abito',
  scarpe: 'scarpa',
  stivali: 'stivale',
  mocassini: 'mocassino',
};

const KEEP_S_SUFFIX = new Set([
  'asics', 'adidas', 'vans', 'levis', 'clarks', 'rains', 'allbirds', 'duer', 'jeans', 'pants', 'shorts', 'dress', 'fleece', 'canvas', 'cotton', 'linen', 'denim',
]);

export function stemToken(raw) {
  const w = foldText(raw).trim();
  if (!w) return '';
  if (IRREGULAR_STEMS[w]) return IRREGULAR_STEMS[w];
  if (w.length <= 3 || KEEP_S_SUFFIX.has(w)) return w;
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith('es') && /(sh|ch|x|z)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) {
    return w.slice(0, -1);
  }
  return w;
}

export function tokenize(str) {
  const folded = foldText(str);
  const rawParts = folded
    .replace(/['’]/g, '')
    .split(/[^a-z0-9+]+/)
    .filter(Boolean);
  const out = [];
  for (const part of rawParts) {
    out.push(part);
    // Split letter+digit combos like "nb990" -> "nb", "990" for flexible matching
    const alphaNum = /^([a-z]{2,})(\d{2,})$/.exec(part);
    if (alphaNum) {
      out.push(alphaNum[1], alphaNum[2]);
    }
  }
  return out;
}

/**
 * Bidirectional multilingual clothing & footwear synonym rings.
 */
const SYNONYM_GROUPS = [
  ['hoodie', 'sweatshirt', 'crewneck', 'fleece', 'coton-ouate', 'felpa', 'pullover', 'loopback'],
  ['sweater', 'jumper', 'knit', 'knitwear', 'cardigan', 'chandail', 'maglione', 'camisola', 'cashmere', 'merino'],
  ['jacket', 'coat', 'blouson', 'manteau', 'veste', 'casaco', 'giacca', 'cappotto', 'overcoat', 'bomber'],
  ['parka', 'puffer', 'down', 'doudoune', 'piumino', 'winter', 'insulated'],
  ['rain', 'waterproof', 'windbreaker', 'shell', 'anorak', 'impermeable', 'corta-vento', 'antivento', 'goretex'],
  ['vest', 'gilet', 'colete', 'bodywarmer', 'smanicato', 'sleeveless'],
  ['blazer', 'trench', 'mac', 'gabardina', 'sportcoat', 'tailored'],
  ['shirt', 'overshirt', 'shacket', 'oxford', 'flannel', 'chambray', 'chemise', 'surchemise', 'camisa', 'camicia', 'blouse'],
  ['tshirt', 'tee', 'polo', 'henley', 'maglietta', 'camisola'],
  ['jean', 'denim', 'selvedge', 'selvage', 'ganga'],
  ['pant', 'trouser', 'chino', 'slack', 'pantalon', 'calca', 'pantaloni'],
  ['jogger', 'sweatpant', 'trackpant', 'joggeur'],
  ['short', 'cargo', 'bermuda', 'calcao'],
  ['skirt', 'legging', 'jupe', 'saia', 'gonna'],
  ['dress', 'gown', 'robe', 'vestido', 'abito'],
  ['suit', 'tailleur', 'complet', 'fato', 'completo'],
  ['sneaker', 'trainer', 'kick', 'basket', 'espadrille', 'sapatilha', 'shoe', 'chaussure', 'scarpa', 'sapato'],
  ['boot', 'chelsea', 'chukka', 'botte', 'bota', 'stivale', 'anfibio'],
  ['loafer', 'moccasin', 'derby', 'oxford', 'brogue', 'mocassin', 'mocassino', 'heel', 'flat', 'ballerina'],
  ['sandal', 'slide', 'mule', 'clog', 'slipper', 'sandale', 'sandalia', 'chinelo', 'ciabatta'],
  ['bag', 'tote', 'crossbody', 'shoulder', 'handbag', 'sac', 'mala', 'borsa'],
  ['backpack', 'rucksack', 'duffel', 'duffle', 'mochila', 'zaino'],
  ['wallet', 'cardholder', 'belt', 'ceinture', 'cinto', 'cintura', 'portafoglio'],
  ['hat', 'cap', 'beanie', 'toque', 'casquette', 'tuque', 'gorro', 'bone', 'cappello'],
  ['scarf', 'glove', 'mitten', 'echarpe', 'gant', 'cachecol', 'luva', 'sciarpa', 'guanto'],
  ['sunglass', 'eyewear', 'lunette', 'oculo', 'occhiale'],
  ['sock', 'chaussette', 'meia', 'calza', 'underwear', 'boxer'],
  ['swimsuit', 'swimwear', 'bikini', 'boardshort', 'maillot-de-bain', 'costume'],
  ['workwear', 'utility', 'chore', 'carpenter', 'fatigue', 'canvas'],
];

const PHRASE_SYNONYMS = [
  { match: /\bt[- ]?shirts?\b/g, add: ['tshirt', 'tee'] },
  { match: /\bcoton\s+ouate\b/g, add: ['hoodie', 'sweatshirt', 'coton-ouate'] },
  { match: /\bdown\s+jackets?\b/g, add: ['parka', 'puffer', 'down', 'winter'] },
  { match: /\bpuffer\s+jackets?\b/g, add: ['parka', 'puffer', 'down', 'winter'] },
  { match: /\btrench\s+coats?\b/g, add: ['trench', 'blazer', 'coat'] },
  { match: /\brain\s+jackets?\b/g, add: ['rain', 'waterproof', 'shell', 'jacket'] },
  { match: /\bselvedge\s+denim\b/g, add: ['jean', 'denim', 'selvedge'] },
  { match: /\braw\s+denim\b/g, add: ['jean', 'denim', 'selvedge'] },
  { match: /\bchelsea\s+boots?\b/g, add: ['boot', 'chelsea'] },
  { match: /\brunning\s+shoes?\b/g, add: ['sneaker', 'trainer', 'shoe'] },
  { match: /\btote\s+bags?\b/g, add: ['bag', 'tote'] },
  { match: /\bcrossbody\s+bags?\b/g, add: ['bag', 'crossbody'] },
  { match: /\bwatch\s+caps?\b/g, add: ['beanie', 'toque', 'hat'] },
  { match: /\bmaillot\s+de\s+bain\b/g, add: ['swimsuit', 'swimwear'] },
  { match: /\bfato\s+de\s+banho\b/g, add: ['swimsuit', 'swimwear'] },
  { match: /\bcostume\s+da\s+bagno\b/g, add: ['swimsuit', 'swimwear'] },
  { match: /\bquarter[- ]?zip\b/g, add: ['fleece', 'pullover', 'sweater'] },
  { match: /\bdouble\s+knee\b/g, add: ['workwear', 'utility', 'pant'] },
  { match: /\bchore\s+(?:coat|jacket)\b/g, add: ['workwear', 'chore', 'jacket'] },
];

// Build token -> Set<synonymToken> lookup map
const SYNONYM_MAP = new Map();
for (const group of SYNONYM_GROUPS) {
  const stemmedGroup = [...new Set(group.map((g) => (g.includes('-') ? g : stemToken(g))))];
  for (const term of stemmedGroup) {
    if (!SYNONYM_MAP.has(term)) SYNONYM_MAP.set(term, new Set());
    for (const peer of stemmedGroup) {
      if (peer !== term) SYNONYM_MAP.get(term).add(peer);
    }
  }
}

const CATEGORY_KEYWORDS = {
  'jackets-and-coats': ['jacket', 'coat', 'bomber', 'overcoat', 'manteau', 'veste', 'casaco', 'giacca', 'cappotto'],
  'parkas-and-puffers': ['parka', 'puffer', 'down', 'doudoune', 'piumino', 'winter', 'insulated'],
  'rain-and-wind-shells': ['rain', 'wind', 'shell', 'waterproof', 'anorak', 'goretex', 'impermeable', 'windbreaker'],
  'vests-and-gilets': ['vest', 'gilet', 'colete', 'bodywarmer', 'sleeveless', 'quilted'],
  'blazers-and-trench': ['blazer', 'trench', 'mac', 'gabardina', 'tailored', 'suit'],
  'hoodies-and-sweatshirts': ['hoodie', 'sweatshirt', 'crewneck', 'loopback', 'felpa', 'coton-ouate'],
  't-shirts-and-polos': ['tshirt', 'tee', 'polo', 'henley', 'maglietta'],
  'shirts-and-overshirts': ['shirt', 'overshirt', 'shacket', 'oxford', 'flannel', 'chemise', 'camisa', 'camicia'],
  'sweaters-and-cardigans': ['sweater', 'cardigan', 'knit', 'knitwear', 'cashmere', 'merino', 'wool', 'maglione', 'chandail'],
  'jeans-and-denim': ['jean', 'denim', 'selvedge', 'selvage', 'ganga'],
  'pants-and-chinos': ['pant', 'trouser', 'chino', 'pantalon', 'calca', 'pantaloni'],
  'shorts-and-cargo': ['short', 'cargo', 'bermuda', 'calcao'],
  'skirts-and-leggings': ['skirt', 'legging', 'jupe', 'saia', 'gonna'],
  dresses: ['dress', 'midi', 'maxi', 'robe', 'vestido', 'abito'],
  'suits-and-sets': ['suit', 'tailleur', 'complet', 'fato', 'completo'],
  'jumpsuits-and-rompers': ['jumpsuit', 'romper', 'overall', 'coverall', 'combinaison'],
  sneakers: ['sneaker', 'trainer', 'shoe', 'basket', 'espadrille', 'sapatilha', 'jordan', 'nike', 'adidas', 'asics'],
  boots: ['boot', 'chelsea', 'chukka', 'botte', 'bota', 'stivale'],
  'loafers-and-heels': ['loafer', 'moccasin', 'derby', 'oxford', 'brogue', 'heel', 'flat', 'ballerina'],
  'sandals-and-slides': ['sandal', 'slide', 'mule', 'clog', 'slipper', 'espadrille'],
  'training-tops': ['training', 'running', 'workout', 'athletic', 'performance'],
  'joggers-and-track-pants': ['jogger', 'sweatpant', 'trackpant', 'fleece'],
  'performance-fleece': ['fleece', 'quarter', 'halfzip', 'midlayer', 'polaire', 'pile'],
  'graphic-tees': ['graphic', 'printed', 'logo', 'tee', 'tshirt', 'streetwear'],
  'heavyweight-fleece': ['heavyweight', 'boxy', 'oversized', 'hoodie', 'loopwheel', 'streetwear'],
  'workwear-and-utility': ['workwear', 'utility', 'double', 'knee', 'carpenter', 'fatigue', 'chore'],
  'totes-and-crossbody': ['tote', 'crossbody', 'shoulder', 'handbag', 'bag', 'sac', 'mala', 'borsa'],
  'backpacks-and-duffels': ['backpack', 'rucksack', 'duffel', 'weekender', 'mochila', 'zaino'],
  'wallets-and-belts': ['wallet', 'cardholder', 'belt', 'leather', 'ceinture', 'cinto'],
  'hats-and-beanies': ['hat', 'cap', 'beanie', 'toque', 'bucket', 'casquette', 'tuque', 'gorro', 'cappello'],
  'scarves-and-gloves': ['scarf', 'glove', 'mitten', 'echarpe', 'gant', 'cachecol', 'sciarpa'],
  'sunglasses-and-eyewear': ['sunglass', 'eyewear', 'frame', 'lunette', 'oculo', 'occhiale'],
  'jewelry-and-watches': ['watch', 'jewelry', 'necklace', 'bracelet', 'ring', 'bijoux'],
  'socks-and-underwear': ['sock', 'underwear', 'boxer', 'brief', 'chaussette', 'meia', 'calza'],
  'loungewear-and-sleep': ['pajama', 'pyjama', 'loungewear', 'robe', 'sleepwear'],
  swimwear: ['swimsuit', 'swimwear', 'bikini', 'boardshort', 'swim'],
};

// Merge online-verified cycling SEO category tokens from the 2,000-keyword taxonomy
const SEO_CATEGORY_TOKEN_MAP = getCategoryKeywordTokenMap();
for (const [slug, tokenSet] of SEO_CATEGORY_TOKEN_MAP.entries()) {
  if (!CATEGORY_KEYWORDS[slug]) continue;
  const merged = new Set(CATEGORY_KEYWORDS[slug]);
  for (const tok of tokenSet) {
    const stemmed = stemToken(tok);
    if (stemmed && stemmed.length >= 3) merged.add(stemmed);
  }
  CATEGORY_KEYWORDS[slug] = [...merged];
}

/**
 * Bounded Damerau-Levenshtein distance for typo tolerance (returns maxDist + 1 if exceeded).
 */
export function boundedEditDistance(a, b, maxDist = 1) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev2 = new Array(lb + 1).fill(0);
  let prev1 = new Array(lb + 1).fill(0);
  let curr = new Array(lb + 1).fill(0);
  for (let j = 0; j <= lb; j += 1) prev1[j] = j;

  for (let i = 1; i <= la; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j += 1) {
      const cb = b.charCodeAt(j - 1);
      const cost = ca === cb ? 0 : 1;
      let val = Math.min(prev1[j] + 1, curr[j - 1] + 1, prev1[j - 1] + cost);
      if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb) {
        val = Math.min(val, prev2[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev2;
    prev2 = prev1;
    prev1 = curr;
    curr = tmp;
  }
  return prev1[lb];
}

/**
 * Precomputes an in-memory search document for every product so queries run in < 10ms.
 */
export function buildSearchIndex(products, categories, shopMap) {
  const catNameMap = new Map();
  for (const cat of categories) {
    catNameMap.set(cat.slug, `${cat.name.en} ${cat.name.fr}`);
    for (const sub of cat.subcategories || []) {
      catNameMap.set(sub.slug, `${sub.name.en} ${sub.name.fr}`);
    }
  }

  return products.map((product) => {
    const titleCombined = foldText(`${product.name?.en || ''} ${product.name?.fr || ''}`);
    const brandFolded = foldText(`${product.brandName || ''} ${product.brandSlug || ''}`);
    const catText = foldText(
      `${catNameMap.get(product.categorySlug) || ''} ${catNameMap.get(product.subCategorySlug) || ''} ${product.categorySlug} ${product.subCategorySlug}`
    );
    const summaryFolded = foldText(`${product.summary?.en || ''} ${product.summary?.fr || ''}`);
    const shopNames = (product.offers || [])
      .map((o) => shopMap.get(o.shopSlug)?.name || o.shopSlug)
      .join(' ');
    const skuUpc = foldText(`${product.sku || ''} ${product.upc || ''} ${product.slug || ''}`);

    const titleTokens = new Set(tokenize(titleCombined).map(stemToken).filter(Boolean));
    const brandTokens = new Set(tokenize(brandFolded).map(stemToken).filter(Boolean));
    const catTokens = new Set([
      ...tokenize(catText).map(stemToken).filter(Boolean),
      ...(CATEGORY_KEYWORDS[product.subCategorySlug] || []),
    ]);
    const bodyTokens = new Set(
      tokenize(`${summaryFolded} ${shopNames} ${skuUpc}`).map(stemToken).filter(Boolean)
    );

    // Also add phrase tokens discovered in title (e.g. "bar mitts" -> "bar-mitt", "coupe-vent" -> "coupe-vent")
    for (const rule of PHRASE_SYNONYMS) {
      if (rule.match.test(titleCombined)) {
        rule.add.forEach((tok) => titleTokens.add(tok));
      }
      rule.match.lastIndex = 0;
    }

    const allTokens = new Set([...titleTokens, ...brandTokens, ...catTokens, ...bodyTokens]);
    // Expanded synonym tokens (separate set so exact tokens always score higher than synonym matches)
    const synonymTokens = new Set();
    for (const tok of [...titleTokens, ...catTokens]) {
      const peers = SYNONYM_MAP.get(tok);
      if (peers) {
        for (const p of peers) {
          if (!allTokens.has(p)) synonymTokens.add(p);
        }
      }
    }

    // Compact fuzzy token list (title + brand tokens >= 4 chars, kept separate from category keywords)
    const fuzzyTitlePool = [...new Set([...titleTokens, ...brandTokens])].filter(
      (t) => t.length >= 4 && !t.includes('-')
    );
    const fuzzyCatPool = [...catTokens].filter((t) => t.length >= 4 && !t.includes('-'));

    return {
      product,
      titleCombined,
      brandFolded,
      skuUpc,
      titleTokens,
      brandTokens,
      catTokens,
      bodyTokens,
      allTokens,
      synonymTokens,
      fuzzyTitlePool,
      fuzzyCatPool,
    };
  });
}

function expandQuery(rawQuery) {
  const folded = foldText(rawQuery).trim();
  if (!folded) return { folded: '', tokens: [], phraseTokens: [], isBarcode: false };

  const digitsOnly = folded.replace(/[\s-]+/g, '');
  const isBarcode = /^\d{8,14}$/.test(digitsOnly);

  const rawTokens = tokenize(folded).filter((t) => !STOP_WORDS.has(t));
  const stemmed = [...new Set((rawTokens.length ? rawTokens : tokenize(folded)).map(stemToken).filter(Boolean))];

  const phraseTokens = [];
  for (const rule of PHRASE_SYNONYMS) {
    if (rule.match.test(folded)) {
      phraseTokens.push(...rule.add);
    }
    rule.match.lastIndex = 0;
  }

  return {
    folded,
    digitsOnly,
    isBarcode,
    tokens: stemmed,
    phraseTokens: [...new Set(phraseTokens)],
  };
}

function scoreTokenAgainstDoc(tok, doc, allowFuzzy = false) {
  // 1. Exact stemmed match in title / brand / category / body
  if (doc.titleTokens.has(tok)) return { score: 42, kind: 'exact' };
  if (doc.brandTokens.has(tok)) return { score: 38, kind: 'exact' };
  if (doc.catTokens.has(tok)) return { score: 26, kind: 'exact' };
  if (doc.bodyTokens.has(tok)) return { score: 14, kind: 'exact' };

  // 2. Prefix match (great for live typeahead like "pogi" -> "pogie", "wind" -> "windstopper")
  if (tok.length >= 3) {
    for (const t of doc.titleTokens) {
      if (t.startsWith(tok)) return { score: 30, kind: 'prefix' };
    }
    for (const t of doc.brandTokens) {
      if (t.startsWith(tok)) return { score: 28, kind: 'prefix' };
    }
    for (const t of doc.catTokens) {
      if (t.startsWith(tok)) return { score: 20, kind: 'prefix' };
    }
  }

  // 3. Cycling bilingual synonym match
  const peers = SYNONYM_MAP.get(tok);
  if (peers) {
    for (const peer of peers) {
      if (doc.titleTokens.has(peer)) return { score: 24, kind: 'synonym' };
      if (doc.catTokens.has(peer)) return { score: 18, kind: 'synonym' };
    }
  }
  if (doc.synonymTokens.has(tok)) return { score: 16, kind: 'synonym' };

  // 4. Typo / fuzzy match (only when enabled or for long tokens)
  if (allowFuzzy && tok.length >= 4) {
    const maxDist = tok.length >= 7 ? 2 : 1;
    let bestDist = maxDist + 1;
    for (const cand of doc.fuzzyTitlePool) {
      const d = boundedEditDistance(tok, cand, maxDist);
      if (d < bestDist) bestDist = d;
      if (bestDist === 1) break;
    }
    if (bestDist <= maxDist) {
      return { score: bestDist === 1 ? 20 : 12, kind: 'fuzzy' };
    }
    // Compound-typo check against title/brand only (e.g. "windvst" -> "wind" / "windstopper" in title)
    if (tok.length >= 6) {
      const head = tok.slice(0, 4);
      for (const cand of doc.fuzzyTitlePool) {
        if (cand.startsWith(head) && Math.abs(cand.length - tok.length) <= 6) {
          return { score: 11, kind: 'fuzzy' };
        }
      }
    }
    for (const cand of doc.fuzzyCatPool) {
      const d = boundedEditDistance(tok, cand, 1);
      if (d <= 1) return { score: 9, kind: 'fuzzy' };
    }
  }

  return null;
}

/**
 * Searches the precomputed index and returns relevance-ranked matches:
 * { items: Array<{ product, score, matchKind }>, matchMode }
 */
export function searchIndex(index, rawQuery) {
  const q = expandQuery(rawQuery);
  if (!q.folded || !q.tokens.length) {
    return { items: index.map((d) => ({ product: d.product, score: 0, matchKind: 'all' })), matchMode: 'all' };
  }

  // Direct barcode / SKU lookup
  if (q.isBarcode) {
    const exactCode = index.filter((d) => d.skuUpc.includes(q.digitsOnly));
    if (exactCode.length) {
      return {
        items: exactCode.map((d) => ({ product: d.product, score: 500, matchKind: 'exact' })),
        matchMode: 'exact',
      };
    }
  }

  const strictHits = [];

  for (const doc of index) {
    let matchedCount = 0;
    let totalScore = 0;
    let usedSynonym = false;

    // Exact phrase bonus in title
    if (q.folded.length >= 3 && doc.titleCombined.includes(q.folded)) {
      totalScore += 75;
    } else if (q.folded.length >= 3 && doc.skuUpc.includes(q.folded)) {
      totalScore += 90;
    }

    for (const tok of q.tokens) {
      const hit = scoreTokenAgainstDoc(tok, doc, false);
      if (hit) {
        matchedCount += 1;
        totalScore += hit.score;
        if (hit.kind === 'synonym') usedSynonym = true;
      }
    }

    // Phrase-level cycling synonym boost (e.g. "bar mitts" -> pogie/bar-mitt)
    let phraseMatch = false;
    if (q.phraseTokens.length) {
      for (const pt of q.phraseTokens) {
        if (doc.titleTokens.has(pt) || doc.catTokens.has(pt)) {
          totalScore += 28;
          phraseMatch = true;
        }
      }
    }

    // Strict pass: all query tokens matched, OR a known cycling phrase matched strongly
    if (matchedCount === q.tokens.length || (phraseMatch && matchedCount >= Math.max(1, q.tokens.length - 1))) {
      // Gentle tie-breakers for stock, multi-shop coverage, and discount
      const p = doc.product;
      const qualityBonus =
        (p.inStock ? 6 : 0) +
        Math.min(10, (p.shopCount || 1) * 2.5) +
        Math.min(8, (p.discountPct || 0) * 0.15);

      strictHits.push({
        product: p,
        score: totalScore + qualityBonus,
        matchKind: usedSynonym ? 'synonym' : 'exact',
      });
    }
  }

  if (strictHits.length >= 3) {
    strictHits.sort((a, b) => b.score - a.score || b.product.discountPct - a.product.discountPct);
    const hasExact = strictHits.some((h) => h.matchKind === 'exact');
    return { items: strictHits, matchMode: hasExact ? 'exact' : 'synonym' };
  }

  // Pass 2: Fuzzy / typo-tolerant & relaxed multi-token fallback when strict pass yields < 3 results
  const seenSlugs = new Set(strictHits.map((h) => h.product.slug));
  const fuzzyHits = [...strictHits];
  const minTokensNeeded = q.tokens.length <= 2 ? 1 : Math.ceil(q.tokens.length * 0.6);

  for (const doc of index) {
    if (seenSlugs.has(doc.product.slug)) continue;
    let matchedCount = 0;
    let totalScore = 0;

    for (const tok of q.tokens) {
      const hit = scoreTokenAgainstDoc(tok, doc, true);
      if (hit) {
        matchedCount += 1;
        totalScore += hit.score;
      }
    }

    if (matchedCount >= minTokensNeeded && totalScore >= 8) {
      const p = doc.product;
      const qualityBonus = (p.inStock ? 4 : 0) + Math.min(6, (p.discountPct || 0) * 0.1);
      fuzzyHits.push({
        product: p,
        score: totalScore * 0.6 + qualityBonus,
        matchKind: 'fuzzy',
      });
    }
  }

  fuzzyHits.sort((a, b) => b.score - a.score || b.product.discountPct - a.product.discountPct);
  return {
    items: fuzzyHits,
    matchMode: strictHits.length > 0 ? 'exact' : fuzzyHits.length > 0 ? 'fuzzy' : 'none',
  };
}

const TRENDING_QUERIES = {
  en: ['heavyweight hoodie', 'winter jacket', 'sneakers', 'selvedge denim', 'merino sweater', 'leather boots'],
  fr: ['coton ouaté', 'manteau hiver', 'espadrilles', 'denim selvedge', 'chandail laine', 'bottes cuir'],
  pt: ['casaco', 'sapatilhas', 'camisola malha', 'botas', 'camisa algodão', 'mala tote'],
  it: ['giacca', 'sneakers', 'maglione cashmere', 'mocassini', 'cappotto', 'felpa'],
};

/**
 * Raveeto-style 6-bucket typeahead:
 * { q, queries, scoped, categories, brands, shops, products, total }
 */
export function buildSuggestions(store, index, rawQuery = '', lang = 'en', localeOverride = '') {
  const normLang = TRENDING_QUERIES[lang] ? lang : 'en';
  const locale =
    localeOverride ||
    (normLang === 'fr' ? 'fr-ca' : normLang === 'pt' ? 'pt-pt' : normLang === 'it' ? 'it-it' : 'en-ca');
  const trimmed = String(rawQuery || '').trim();
  const q = expandQuery(trimmed);
  const activeCountry = getMarket(locale).country || 'CA';

  // Empty focus state -> return trending cycling queries + local vendors for active locale
  if (!q.folded) {
    const list = TRENDING_QUERIES[normLang];
    const localShops = store.shops
      .filter((s) => (s.country || 'CA') === activeCountry)
      .slice(0, 8)
      .map((s) => ({
        slug: s.slug,
        name: s.name,
        city: s.city,
        province: s.province,
        country: s.country || 'CA',
        href: `/${locale}/shops/${s.slug}`,
      }));
    return {
      q: '',
      queries: list.map((text) => ({
        text,
        href: `/${locale}/search?q=${encodeURIComponent(text)}`,
      })),
      scoped: [],
      categories: [],
      brands: [],
      shops: localShops,
      products: [],
      total: 0,
    };
  }

  // 1. Product matches via full-text engine (prefer active locale's local products on close scores)
  const searchRes = searchIndex(index, trimmed);
  const rankedProducts = [...searchRes.items].sort((a, b) => {
    const aLocal = a.product.offers?.some((o) => (store.shopMap.get(o.shopSlug)?.country || o.country || 'CA') === activeCountry) ? 1 : 0;
    const bLocal = b.product.offers?.some((o) => (store.shopMap.get(o.shopSlug)?.country || o.country || 'CA') === activeCountry) ? 1 : 0;
    return (b.score + bLocal * 25) - (a.score + aLocal * 25);
  });
  const products = rankedProducts.slice(0, 6).map(({ product: p }) => ({
    slug: p.slug,
    name: p.name,
    brandName: p.brandName,
    image: p.image,
    bestPrice: p.bestPrice,
    regularPrice: p.regularPrice,
    discountPct: p.discountPct,
    shopCount: p.shopCount,
  }));

  // 2. Category & Subcategory matches (including fashion synonyms like "felpa" -> Hoodies, "sapatilhas" -> Sneakers)
  const categoryStats = new Map();
  for (const p of store.products) {
    for (const slug of [p.categorySlug, p.subCategorySlug]) {
      if (!slug) continue;
      let st = categoryStats.get(slug);
      if (!st) {
        st = { total: 0, inStock: 0, onSale: 0 };
        categoryStats.set(slug, st);
      }
      st.total += 1;
      if (p.inStock) st.inStock += 1;
      if (p.discountPct > 0) st.onSale += 1;
    }
  }

  const matchedCategories = [];
  for (const cat of store.categories) {
    const checkCat = (slug, nameObj, parentNameObj = null) => {
      const st = categoryStats.get(slug);
      if (!st || st.total === 0) return;
      const directTokens = new Set(
        tokenize(`${nameObj.en} ${nameObj.fr} ${nameObj.pt || ''} ${nameObj.it || ''} ${slug}`).map(stemToken)
      );
      const keywords = new Set([
        ...directTokens,
        ...(CATEGORY_KEYWORDS[slug] || []),
      ]);
      let score = 0;
      let tokenHits = 0;
      for (const tok of q.tokens) {
        if (directTokens.has(tok)) {
          score += 50;
          tokenHits += 1;
        } else if (keywords.has(tok)) {
          score += 30;
          tokenHits += 1;
        } else if (tok.length >= 3 && [...keywords].some((k) => k.startsWith(tok))) {
          score += 20;
          tokenHits += 1;
        } else {
          const peers = SYNONYM_MAP.get(tok);
          if (peers && [...peers].some((peer) => keywords.has(peer))) {
            score += 16;
            tokenHits += 1;
          }
        }
      }
      let phraseHits = 0;
      for (const pt of q.phraseTokens) {
        if (keywords.has(pt)) {
          score += 26;
          phraseHits += 1;
        }
      }
      // For multi-word queries, require full token coverage or phrase match so "bar mitts" doesn't match "energy bars"
      const passesMultiWord = q.tokens.length <= 1 || tokenHits >= q.tokens.length || phraseHits > 0;
      if (score > 0 && passesMultiWord) {
        matchedCategories.push({
          score: score + (parentNameObj ? 6 : 0),
          slug,
          name: nameObj,
          parent: parentNameObj,
          href: `/${locale}/category/${slug}`,
          inStock: st.inStock,
          onSale: st.onSale,
          total: st.total,
        });
      }
    };

    checkCat(cat.slug, cat.name, null);
    for (const sub of cat.subcategories || []) {
      checkCat(sub.slug, sub.name, cat.name);
    }
  }
  matchedCategories.sort((a, b) => b.score - a.score || b.inStock - a.inStock);
  const categories = matchedCategories.slice(0, 4).map(({ score: _s, ...rest }) => rest);

  // 3. Brand matches
  const matchedBrands = [];
  for (const b of store.brands) {
    const bFold = foldText(b.name);
    const bTokens = tokenize(bFold).map(stemToken);
    let score = 0;
    if (bFold === q.folded) score = 100;
    else if (bFold.includes(q.folded)) score = 70;
    else {
      for (const tok of q.tokens) {
        if (bTokens.includes(tok)) score += 45;
        else if (tok.length >= 3 && bTokens.some((bt) => bt.startsWith(tok))) score += 25;
      }
    }
    if (score > 0) {
      const items = store.products.filter((p) => p.brandSlug === b.slug);
      if (items.length > 0) {
        matchedBrands.push({
          score,
          slug: b.slug,
          name: b.name,
          dealCount: items.length,
          onSale: items.filter((p) => p.discountPct > 0).length,
          href: `/${locale}/brands/${b.slug}`,
        });
      }
    }
  }
  matchedBrands.sort((a, b) => b.score - a.score || b.dealCount - a.dealCount);
  const brands = matchedBrands.slice(0, 4).map(({ score: _s, ...rest }) => rest);

  // 4. Scoped Brand + Category shortcuts (e.g., "rapha vest" -> Rapha in Vests & gilets)
  const scoped = [];
  if (brands.length > 0) {
    const topBrand = brands[0];
    const brandProducts = store.products.filter((p) => p.brandSlug === topBrand.slug);
    const subMap = new Map();
    for (const cat of store.categories) {
      for (const sub of cat.subcategories || []) {
        subMap.set(sub.slug, sub);
      }
    }
    const subCounts = new Map();
    for (const p of brandProducts) {
      subCounts.set(p.subCategorySlug, (subCounts.get(p.subCategorySlug) || 0) + 1);
    }

    // Prefer categories matched by the query, otherwise top subcategories for that brand
    const candidateSubs = matchedCategories.length
      ? matchedCategories
          .filter((c) => subCounts.has(c.slug))
          .map((c) => ({ slug: c.slug, name: c.name, count: subCounts.get(c.slug) }))
      : [...subCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([slug, count]) => ({ slug, name: subMap.get(slug)?.name, count }))
          .filter((x) => x.name);

    for (const sub of candidateSubs.slice(0, 2)) {
      scoped.push({
        brand: topBrand.name,
        brandSlug: topBrand.slug,
        category: sub.name,
        categorySlug: sub.slug,
        count: sub.count,
        href: `/${locale}/brands/${topBrand.slug}?category=${encodeURIComponent(sub.slug)}`,
      });
    }
  }

  // 5. Shop matches (prioritize local vendors for the active language/country)
  const shops = store.shops
    .filter((s) => {
      const text = foldText(`${s.name} ${s.city} ${s.province} ${s.country || 'CA'}`);
      return text.includes(q.folded) || q.tokens.every((t) => text.includes(t));
    })
    .sort(
      (a, b) =>
        Number((b.country || 'CA') === activeCountry) - Number((a.country || 'CA') === activeCountry) ||
        Number(b.partner) - Number(a.partner)
    )
    .slice(0, 6)
    .map((s) => ({
      slug: s.slug,
      name: s.name,
      city: s.city,
      province: s.province,
      country: s.country || 'CA',
      href: `/${locale}/shops/${s.slug}`,
    }));

  // 6. Online-validated SEO query suggestions for live typeahead
  const queries = matchKeywordSuggestions(trimmed, locale, 5);

  return {
    q: trimmed,
    queries,
    scoped,
    categories,
    brands,
    shops,
    products,
    total: searchRes.items.length,
  };
}
