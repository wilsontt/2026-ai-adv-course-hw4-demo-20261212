const SHIPPING_METHODS = Object.freeze({
  HOME_DELIVERY: 'home_delivery',
  CONVENIENCE_STORE: 'convenience_store'
});

const SHIPPING_RATES = Object.freeze({
  HOME_DELIVERY: 120,
  CONVENIENCE_STORE: 60,
  FREE_SHIPPING_THRESHOLD: 1500,
  REMOTE_AREA_SURCHARGE: 200,
  EXPRESS_SURCHARGE: 250
});

const BASE_FEES = Object.freeze({
  [SHIPPING_METHODS.HOME_DELIVERY]: SHIPPING_RATES.HOME_DELIVERY,
  [SHIPPING_METHODS.CONVENIENCE_STORE]: SHIPPING_RATES.CONVENIENCE_STORE
});

// Surcharges are always charged, even when the base fee is waived
const SURCHARGE_RULES = Object.freeze([
  { field: 'remoteAreaSurcharge', option: 'isRemoteArea', amount: SHIPPING_RATES.REMOTE_AREA_SURCHARGE },
  { field: 'expressSurcharge', option: 'isExpress', amount: SHIPPING_RATES.EXPRESS_SURCHARGE }
]);

function assertValidInput({ subtotal, discount, method, isRemoteArea, isExpress }) {
  if (!Number.isFinite(subtotal) || subtotal < 0) {
    throw new TypeError('subtotal 必須為非負有限數');
  }

  if (!Number.isFinite(discount) || discount < 0 || discount > subtotal) {
    throw new TypeError('discount 必須介於 0 與 subtotal 之間');
  }

  if (!Object.prototype.hasOwnProperty.call(BASE_FEES, method)) {
    throw new TypeError(`不支援的配送方式：${method}`);
  }

  if (typeof isRemoteArea !== 'boolean' || typeof isExpress !== 'boolean') {
    throw new TypeError('isRemoteArea 與 isExpress 必須為 boolean');
  }
}

function qualifiesForFreeShipping(subtotal) {
  return subtotal >= SHIPPING_RATES.FREE_SHIPPING_THRESHOLD;
}

function calculateSurcharges(options) {
  return SURCHARGE_RULES.reduce((surcharges, rule) => {
    surcharges[rule.field] = options[rule.option] ? rule.amount : 0;
    return surcharges;
  }, {});
}

/**
 * Calculate shipping fees from an order subtotal and delivery conditions.
 * The free-shipping threshold applies to the discounted subtotal.
 * Free shipping only waives the base fee; surcharges are always charged.
 */
function calculateShipping({ subtotal, discount = 0, method, isRemoteArea = false, isExpress = false }) {
  assertValidInput({ subtotal, discount, method, isRemoteArea, isExpress });
  const discountedSubtotal = subtotal - discount;

  const originalBaseFee = BASE_FEES[method];
  const isFreeShipping = qualifiesForFreeShipping(discountedSubtotal);
  const baseFee = isFreeShipping ? 0 : originalBaseFee;
  const { remoteAreaSurcharge, expressSurcharge } = calculateSurcharges({ isRemoteArea, isExpress });
  const shippingFee = baseFee + remoteAreaSurcharge + expressSurcharge;

  return Object.freeze({
    method,
    subtotal,
    discount,
    qualifiesForFreeShipping: isFreeShipping,
    originalBaseFee,
    baseFee,
    remoteAreaSurcharge,
    expressSurcharge,
    shippingFee,
    totalAmount: discountedSubtotal + shippingFee
  });
}

module.exports = {
  SHIPPING_METHODS,
  SHIPPING_RATES,
  qualifiesForFreeShipping,
  calculateShipping
};
