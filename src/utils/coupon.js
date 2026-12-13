// Coupon rules: each rule returns the discount on the item subtotal (shipping is never discounted)
const COUPONS = new Map([
  ['FLOWER100', { minSubtotal: 800, calculate: () => 100 }],
  ['SPRING10', { calculate: (subtotal) => Math.min(Math.round(subtotal / 10), 300) }],
  ['SUMMER50', { expired: true }]
]);

/**
 * 驗證優惠碼並計算折扣。未傳、null 或空字串視為未使用。
 * @param {unknown} code 使用者輸入的優惠碼，不分大小寫
 * @param {number} subtotal 商品小計
 * @returns {{ couponCode: string | null, discount: number } | { error: string }}
 */
function applyCoupon(code, subtotal) {
  if (code === undefined || code === null || code === '') {
    return { couponCode: null, discount: 0 };
  }

  // Limit to ASCII first: toUpperCase() would turn characters like 'ſ' into 'S'
  const couponCode = typeof code === 'string' && /^[A-Za-z0-9]+$/.test(code) ? code.toUpperCase() : null;
  const coupon = COUPONS.get(couponCode);

  if (!coupon) {
    return { error: '優惠碼無效' };
  }
  if (coupon.expired) {
    return { error: '優惠碼已失效' };
  }
  if (coupon.minSubtotal && subtotal < coupon.minSubtotal) {
    return { error: `商品小計需滿 ${coupon.minSubtotal} 元才能使用此優惠碼` };
  }

  return { couponCode, discount: coupon.calculate(subtotal) };
}

module.exports = { applyCoupon };
