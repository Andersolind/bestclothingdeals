import { getHome } from './routes/home.js';
import {
  compareProducts,
  suggestProducts,
  listProducts,
  getProductDetail,
} from './routes/products.js';
import { listBrands, getBrandDetail, toggleFollowBrand } from './routes/brands.js';
import { listShops, getShopDetail, suggestShop, discoverNearbyShops, validateShop } from './routes/shops.js';
import {
  listAlerts,
  createAlert,
  runNightlyScan,
  updateAlert,
  deleteAlert,
} from './routes/alerts.js';
import { subscribeNewsletter } from './routes/newsletter.js';
import { getSaved, toggleSaved } from './routes/saved.js';
import { validateLink } from './routes/links.js';
import {
  getAuthMe,
  registerUser,
  loginUser,
  verifyTwoFactorLogin,
  resendTwoFactorLogin,
  setupTwoFactor,
  confirmTwoFactorSetup,
  disableTwoFactor,
  requestMagicLink,
  verifyAuthTokenOrCode,
  resendVerificationEmail,
  forgotPassword,
  resetPassword,
  logoutUser,
} from './routes/auth.js';

export function searchParamsToQuery(searchParams) {
  const query = {};
  for (const key of new Set(searchParams.keys())) {
    const values = searchParams.getAll(key);
    query[key] = values.length > 1 ? values : values[0];
  }
  return query;
}

function safeDecode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function normalizeApiSegments(pathname = '/') {
  const stripped = String(pathname || '/')
    .replace(/^\/\.netlify\/functions\/api(?=\/|$)/, '')
    .replace(/^\/api(?=\/|$)/, '')
    .replace(/\/+$/, '');
  if (!stripped || stripped === '/') return [];
  return stripped
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map(safeDecode);
}

export async function handleApiRequest({ method = 'GET', pathname = '/', query = {}, body = {}, headers = {} }) {
  const upperMethod = String(method || 'GET').toUpperCase();
  if (upperMethod === 'OPTIONS') {
    return { status: 204, data: null };
  }

  const segments = normalizeApiSegments(pathname);
  const [resource, second, third] = segments;

  if (resource === 'health' && segments.length === 1 && upperMethod === 'GET') {
    return {
      status: 200,
      data: {
        status: 'ok',
        service: 'Best Clothing Deals API',
        timestamp: new Date().toISOString(),
      },
    };
  }

  if (resource === 'home' && segments.length === 1 && upperMethod === 'GET') {
    return getHome(query);
  }

  if (resource === 'products') {
    if (segments.length === 1 && upperMethod === 'GET') {
      return listProducts(query);
    }
    if (segments.length === 2 && upperMethod === 'GET') {
      if (second === 'compare') return compareProducts(query);
      if (second === 'suggest') return suggestProducts(query);
      return getProductDetail(second, query);
    }
  }

  if (resource === 'brands') {
    if (segments.length === 1 && upperMethod === 'GET') {
      return listBrands();
    }
    if (segments.length === 2 && upperMethod === 'GET') {
      return getBrandDetail(second);
    }
    if (segments.length === 3 && third === 'follow' && upperMethod === 'POST') {
      return toggleFollowBrand(second);
    }
  }

  if (resource === 'shops') {
    if (segments.length === 1 && upperMethod === 'GET') {
      return listShops(query);
    }
    if (segments.length === 2 && second === 'discover' && upperMethod === 'GET') {
      return await discoverNearbyShops(query);
    }
    if (segments.length === 2 && second === 'suggest' && upperMethod === 'POST') {
      return await suggestShop(body);
    }
    if (segments.length === 2 && upperMethod === 'GET') {
      return getShopDetail(second);
    }
    if (segments.length === 3 && third === 'validate' && (upperMethod === 'GET' || upperMethod === 'POST')) {
      return await validateShop(second);
    }
  }

  if (resource === 'alerts') {
    if (segments.length === 1 && upperMethod === 'GET') {
      return listAlerts();
    }
    if (segments.length === 1 && upperMethod === 'POST') {
      return createAlert(body);
    }
    if (segments.length === 2 && second === 'scan' && upperMethod === 'POST') {
      return runNightlyScan();
    }
    if (segments.length === 2 && upperMethod === 'PATCH') {
      return updateAlert(second, body);
    }
    if (segments.length === 2 && upperMethod === 'DELETE') {
      return deleteAlert(second);
    }
  }

  if (resource === 'newsletter' && segments.length === 1 && upperMethod === 'POST') {
    return subscribeNewsletter(body);
  }

  if (resource === 'links') {
    if (segments.length === 2 && second === 'validate' && (upperMethod === 'POST' || upperMethod === 'GET')) {
      return await validateLink(upperMethod === 'POST' ? body : query);
    }
  }

  if (resource === 'auth') {
    if (segments.length === 2 && second === 'me' && upperMethod === 'GET') {
      return getAuthMe({ headers });
    }
    if (segments.length === 2 && second === 'register' && upperMethod === 'POST') {
      return await registerUser({ body, headers });
    }
    if (segments.length === 2 && second === 'login' && upperMethod === 'POST') {
      return await loginUser({ body, headers });
    }
    if (segments.length === 3 && second === '2fa' && third === 'verify' && upperMethod === 'POST') {
      return verifyTwoFactorLogin({ body, headers });
    }
    if (segments.length === 3 && second === '2fa' && third === 'resend' && upperMethod === 'POST') {
      return await resendTwoFactorLogin({ body, headers });
    }
    if (segments.length === 3 && second === '2fa' && third === 'setup' && upperMethod === 'POST') {
      return await setupTwoFactor({ body, headers });
    }
    if (segments.length === 3 && second === '2fa' && third === 'confirm' && upperMethod === 'POST') {
      return confirmTwoFactorSetup({ body, headers });
    }
    if (segments.length === 3 && second === '2fa' && third === 'disable' && upperMethod === 'POST') {
      return disableTwoFactor({ headers });
    }
    if (segments.length === 2 && second === 'magic-link' && upperMethod === 'POST') {
      return await requestMagicLink({ body, headers });
    }
    if (segments.length === 2 && second === 'verify' && upperMethod === 'POST') {
      return verifyAuthTokenOrCode({ body, headers });
    }
    if (segments.length === 2 && second === 'resend-verification' && upperMethod === 'POST') {
      return await resendVerificationEmail({ body, headers });
    }
    if (segments.length === 2 && second === 'forgot-password' && upperMethod === 'POST') {
      return await forgotPassword({ body, headers });
    }
    if (segments.length === 2 && second === 'reset-password' && upperMethod === 'POST') {
      return resetPassword({ body, headers });
    }
    if (segments.length === 2 && second === 'logout' && upperMethod === 'POST') {
      return logoutUser({ headers });
    }
  }

  if (resource === 'saved') {
    if (segments.length === 1 && upperMethod === 'GET') {
      return getSaved();
    }
    if (segments.length === 2 && upperMethod === 'POST') {
      return toggleSaved(second);
    }
  }

  return { status: 404, data: { error: 'Not found' } };
}
