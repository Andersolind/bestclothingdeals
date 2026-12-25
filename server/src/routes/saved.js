import { store } from '../db/store.js';

export function getSaved() {
  const items = store.getSavedDetailed();
  const totalRegular = items.reduce((s, p) => s + p.regularPrice, 0);
  const totalBest = items.reduce((s, p) => s + p.bestPrice, 0);
  return {
    status: 200,
    data: {
      items,
      savedSlugs: store.state.savedSlugs || [],
      summary: {
        count: items.length,
        totalRegular: Math.round(totalRegular * 100) / 100,
        totalBest: Math.round(totalBest * 100) / 100,
        totalSavings: Math.round((totalRegular - totalBest) * 100) / 100,
      },
    },
  };
}

export function toggleSaved(slug) {
  try {
    const result = store.toggleSaved(slug);
    return { status: 200, data: result };
  } catch (err) {
    return { status: 404, data: { error: err.message } };
  }
}
