import { validateVendorOfferLink } from '../services/linkValidator.js';

export async function validateLink(payload = {}) {
  const productSlug = String(payload.productSlug || payload.product || '').trim();
  const shopSlug = String(payload.shopSlug || payload.shop || '').trim();
  const lang = String(payload.lang || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en';

  if (!productSlug || !shopSlug) {
    return {
      status: 400,
      data: { valid: false, error: 'productSlug and shopSlug are required' },
    };
  }

  return validateVendorOfferLink({ productSlug, shopSlug, lang });
}
