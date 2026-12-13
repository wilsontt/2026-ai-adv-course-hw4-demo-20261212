const { applyCoupon } = require('../src/utils/coupon');
const { calculateShipping } = require('../src/utils/shipping');
const { app, request, getAdminToken, registerUser } = require('./setup');
const db = require('../src/database');

describe('Coupon module', () => {
  it.each([undefined, null, ''])('未使用優惠碼（%j）時折扣為 0', (code) => {
    expect(applyCoupon(code, 1000)).toEqual({ couponCode: null, discount: 0 });
  });

  it.each([
    ['FLOWER100', 800, 100],
    ['flower100', 800, 100],
    ['SPRING10', 1234, 123],
    ['SPRING10', 1235, 124],
    ['SPRING10', 3000, 300],
    ['SPRING10', 3500, 300]
  ])('%s 於小計 %i 折抵 %i', (code, subtotal, discount) => {
    expect(applyCoupon(code, subtotal)).toEqual({ couponCode: code.toUpperCase(), discount });
  });

  it.each([
    ['FLOWER100', 799],
    ['SUMMER50', 1000],
    ['NOT-A-COUPON', 1000],
    ['__proto__', 1000],
    ['ſpring10', 1000],
    ['ﬂower100', 1000],
    ['constructor', 1000],
    [100, 1000],
    [['FLOWER100'], 1000]
  ])('%j 於小計 %i 不可使用', (code, subtotal) => {
    const result = applyCoupon(code, subtotal);

    expect(result.error).toEqual(expect.any(String));
    expect(result).not.toHaveProperty('discount');
  });
});

describe('折扣與運費', () => {
  it('免運門檻以折扣後小計判斷，總額扣除折扣', () => {
    expect(calculateShipping({ subtotal: 1550, discount: 100, method: 'home_delivery' }))
      .toMatchObject({ shippingFee: 120, totalAmount: 1570 });
    expect(calculateShipping({ subtotal: 1600, discount: 100, method: 'home_delivery' }))
      .toMatchObject({ shippingFee: 0, totalAmount: 1500 });
  });

  it.each([-1, 1001, NaN])('discount=%s 視為程式錯誤', (discount) => {
    expect(() => calculateShipping({ subtotal: 1000, discount, method: 'home_delivery' })).toThrow(TypeError);
  });
});

describe('POST /api/orders 使用優惠碼', () => {
  async function checkout(price, extra) {
    const admin = await getAdminToken();
    const product = await request(app)
      .post('/api/admin/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({ name: `優惠碼測試 ${price}`, price, stock: 10 });
    const { token } = await registerUser();
    const auth = { Authorization: `Bearer ${token}` };
    await request(app).post('/api/cart').set(auth).send({ productId: product.body.data.id, quantity: 1 });
    const res = await request(app).post('/api/orders').set(auth).send({
      recipientName: '測試收件人',
      recipientEmail: 'recipient@example.com',
      recipientAddress: '台北市測試路 123 號',
      shippingMethod: 'home_delivery',
      isRemoteArea: false,
      isExpress: false,
      ...extra
    });
    return { res, auth };
  }

  it('回應、訂單詳情與資料庫都記錄大寫優惠碼與折扣', async () => {
    const { res, auth } = await checkout(800, { couponCode: 'flower100' });
    const expected = { subtotal: 800, discount: 100, shipping_fee: 120, total_amount: 820, coupon_code: 'FLOWER100' };

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject(expected);
    const detail = await request(app).get(`/api/orders/${res.body.data.id}`).set(auth);
    expect(detail.body.data).toMatchObject(expected);
    expect(db.prepare('SELECT * FROM orders WHERE id = ?').get(res.body.data.id)).toMatchObject(expected);
  });

  it('客戶端自帶的 discount 與 total_amount 會被忽略', async () => {
    const { res } = await checkout(800, { discount: 700, total_amount: 1 });

    expect(res.body.data).toMatchObject({ discount: 0, total_amount: 920, coupon_code: null });
  });

  it('不可用的優惠碼回 400 INVALID_COUPON，不建單、不扣庫存、購物車保留', async () => {
    const { res, auth } = await checkout(799, { couponCode: 'FLOWER100' });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ data: null, error: 'INVALID_COUPON' });
    const cart = await request(app).get('/api/cart').set(auth);
    expect(cart.body.data.items).toHaveLength(1);
    expect(cart.body.data.items[0].product.stock).toBe(10);
    const orders = await request(app).get('/api/orders').set(auth);
    expect(orders.body.data.orders).toHaveLength(0);
  });
});
