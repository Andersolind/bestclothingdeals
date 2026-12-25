import { store } from '../db/store.js';

export function subscribeNewsletter(body = {}) {
  try {
    const result = store.subscribeNewsletter(body?.email, body?.locale);
    return { status: 201, data: result };
  } catch (err) {
    return { status: 400, data: { error: err.message } };
  }
}
