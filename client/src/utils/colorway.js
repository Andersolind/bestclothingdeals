/**
 * Calibrated visual colorway styling for studio apparel photography.
 */

function extractPrimaryHex(swatch = '') {
  const match = String(swatch).match(/#[0-9a-fA-F]{6}/);
  return match ? match[0] : null;
}

export function getColorwayVisual(product, colorIdx = 0) {
  const colors = product?.colors || [];
  const active = colors[colorIdx] || null;
  if (!active || colorIdx <= 0) {
    return {
      activeColor: active,
      isDefault: true,
      imgStyle: {},
      tintStyle: null,
      screenStyle: null,
    };
  }

  const hex = extractPrimaryHex(active.swatch);
  return {
    activeColor: active,
    isDefault: false,
    imgStyle: { filter: 'saturate(0.92) contrast(1.04)' },
    tintStyle: hex ? { background: hex, opacity: 0.32 } : null,
    screenStyle: null,
  };
}
