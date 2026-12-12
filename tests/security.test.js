const jwt = require('jsonwebtoken');
const { app, request, getAdminToken, registerUser } = require('./setup');
const db = require('../src/database');

const ORDER_BODY = {
  recipientName: '測試收件人',
  recipientEmail: 'recipient@example.com',
  recipientAddress: '台北市測試路 123 號',
  shippingMethod: 'home_delivery',
  isRemoteArea: false,
  isExpress: false
};

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

async function createProduct(price, stock = 50) {
  const res = await request(app)
    .post('/api/admin/products')
    .set(bearer(await getAdminToken()))
    .send({ name: `安全測試花束 ${price}`, price, stock });
  return res.body.data.id;
}

async function addToCart(token, productId, quantity) {
  const res = await request(app).post('/api/cart').set(bearer(token)).send({ productId, quantity });
  return res.body.data.id;
}

describe('訂單擁有者檢查', () => {
  it('他人訂單的查詢、付款與付款確認一律回 404', async () => {
    const owner = await registerUser();
    const stranger = await registerUser();
    await addToCart(owner.token, await createProduct(500), 1);
    const order = await request(app).post('/api/orders').set(bearer(owner.token)).send(ORDER_BODY);
    const orderUrl = `/api/orders/${order.body.data.id}`;

    const responses = [
      await request(app).get(orderUrl).set(bearer(stranger.token)),
      await request(app).patch(`${orderUrl}/pay`).set(bearer(stranger.token)).send({ action: 'success' }),
      await request(app).post(`${orderUrl}/check-payment`).set(bearer(stranger.token))
    ];

    for (const res of responses) {
      expect(res.status).toBe(404);
      expect(res.body.data).toBeNull();
    }
  });
});

describe('購物車數量驗證', () => {
  it.each([0, -1, 1.5, 0.001, '', null, true, [5], '0x10'])('PATCH quantity=%j 回 400 且不更動', async (quantity) => {
    const { token } = await registerUser();
    const itemId = await addToCart(token, await createProduct(750), 2);

    const res = await request(app).patch(`/api/cart/${itemId}`).set(bearer(token)).send({ quantity });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
    expect(db.prepare('SELECT quantity FROM cart_items WHERE id = ?').get(itemId).quantity).toBe(2);
  });
});

describe('免運門檻', () => {
  it('小計剛好 1,500 元的訂單不收基本運費', async () => {
    const { token } = await registerUser();
    await addToCart(token, await createProduct(750), 2);

    const res = await request(app).post('/api/orders').set(bearer(token)).send(ORDER_BODY);

    expect(res.status).toBe(201);
    expect(res.body.data.shipping_fee).toBe(0);
    expect(res.body.data.total_amount).toBe(1500);
  });
});

describe('管理員角色以資料庫為準', () => {
  it('降權後的舊 Token 不能再使用後台 API', async () => {
    const { user } = await registerUser();
    const staleToken = jwt.sign(
      { userId: user.id, email: user.email, role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const res = await request(app).get('/api/admin/orders').set(bearer(staleToken));

    expect(res.status).toBe(403);
  });
});

describe('欄位長度上限', () => {
  const longEmail = `${'a'.repeat(250)}@example.com`;

  it.each([
    ['name', { name: '名'.repeat(51) }],
    ['email', { email: longEmail }]
  ])('註冊時 %s 過長回 400', async (_field, overrides) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: `len-${Date.now()}@example.com`, password: 'password123', name: '測試', ...overrides });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['recipientName', '名'.repeat(51)],
    ['recipientEmail', longEmail],
    ['recipientAddress', '路'.repeat(201)]
  ])('建單時 %s 過長回 400', async (field, value) => {
    const { token } = await registerUser();
    await addToCart(token, await createProduct(500), 1);

    const res = await request(app)
      .post('/api/orders')
      .set(bearer(token))
      .send({ ...ORDER_BODY, [field]: value });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('VALIDATION_ERROR');
  });
});
