const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, request, getAdminToken, registerUser } = require('./setup');

const ORDER_BODY = {
  recipientName: '測試收件人',
  recipientEmail: 'recipient@example.com',
  recipientAddress: '台北市測試路 123 號',
  shippingMethod: 'home_delivery',
  isRemoteArea: false,
  isExpress: false
};

const bearer = token => ({ Authorization: `Bearer ${token}` });

let productId;

beforeAll(async () => {
  const res = await request(app)
    .post('/api/admin/products')
    .set(bearer(await getAdminToken()))
    .send({ name: '訂單列表測試花束', price: 100, stock: 1000 });
  productId = res.body.data.id;
});

async function createOrders(token, count) {
  const ids = [];
  for (let i = 0; i < count; i++) {
    await request(app).post('/api/cart').set(bearer(token)).send({ productId, quantity: 1 });
    const res = await request(app).post('/api/orders').set(bearer(token)).send(ORDER_BODY);
    ids.push(res.body.data.id);
  }
  return ids;
}

const listOrders = (token, query = '') => request(app).get(`/api/orders${query}`).set(bearer(token));

describe('GET /api/orders 篩選與分頁', () => {
  let token;
  let ids;

  beforeAll(async () => {
    token = (await registerUser()).token;
    ids = await createOrders(token, 12);
    await request(app).patch(`/api/orders/${ids[3]}/pay`).set(bearer(token)).send({ action: 'success' });
    await request(app).patch(`/api/orders/${ids[4]}/pay`).set(bearer(token)).send({ action: 'fail' });
  });

  it('預設回傳第 1 頁 10 筆，新的在前（同一秒建立也一樣）', async () => {
    const res = await listOrders(token);

    expect(res.status).toBe(200);
    expect(res.body.data.orders.map(order => order.id)).toEqual([...ids].reverse().slice(0, 10));
    expect(res.body.data.pagination).toEqual({ page: 1, limit: 10, total: 12, totalPages: 2 });
  });

  it('各頁不重複、不遺漏', async () => {
    const seen = [];
    for (const page of [1, 2, 3]) {
      const res = await listOrders(token, `?page=${page}&limit=5`);
      seen.push(...res.body.data.orders.map(order => order.id));
    }

    expect(seen).toEqual([...ids].reverse());
  });

  it('超過最後一頁回傳空陣列', async () => {
    const res = await listOrders(token, '?page=9&limit=5');

    expect(res.status).toBe(200);
    expect(res.body.data.orders).toEqual([]);
    expect(res.body.data.pagination).toEqual({ page: 9, limit: 5, total: 12, totalPages: 3 });
  });

  it.each([
    ['paid', 3],
    ['failed', 4]
  ])('status=%s 只回傳該狀態，total 同步篩選', async (status, index) => {
    const res = await listOrders(token, `?status=${status}`);

    expect(res.body.data.orders.map(order => order.id)).toEqual([ids[index]]);
    expect(res.body.data.pagination).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
  });

  it('limit 超過 50 以 50 計', async () => {
    const res = await listOrders(token, '?limit=1000');

    expect(res.body.data.pagination.limit).toBe(50);
    expect(res.body.data.orders).toHaveLength(12);
  });

  it.each([
    '?status=unknown',
    '?status=',
    '?status=paid&status=pending',
    '?page=0',
    '?page=',
    '?page=abc',
    '?page=1.5',
    '?page=1&page=2',
    '?page=99999999999999999999',
    '?limit=0',
    '?limit=-1'
  ])('%s 回傳 400', async (query) => {
    const res = await listOrders(token, query);

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ data: null, error: 'VALIDATION_ERROR' });
  });

  it('沒有訂單時 total 與 totalPages 為 0，看不到他人訂單', async () => {
    const other = (await registerUser()).token;

    const res = await listOrders(other);

    expect(res.body.data.orders).toEqual([]);
    expect(res.body.data.pagination).toEqual({ page: 1, limit: 10, total: 0, totalPages: 0 });
  });
});

describe('我的訂單頁面腳本', () => {
  it('逐頁取完全部訂單，不因分頁只顯示前 10 筆', async () => {
    const source = fs.readFileSync(path.join(__dirname, '../public/js/pages/orders.js'), 'utf8');
    const pages = { 1: [{ id: 'a' }], 2: [{ id: 'b' }] };
    let state;
    let mounted;

    vm.runInNewContext(source, {
      Vue: {
        ref: value => ({ value }),
        onMounted: fn => { mounted = fn; },
        createApp: ({ setup }) => ({ mount: () => { state = setup(); } })
      },
      Auth: { requireAuth: () => true },
      formatDate: value => value,
      apiFetch: async url => {
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page') || 1);
        return { data: { orders: pages[page] || [], pagination: { page, totalPages: 2 } } };
      }
    });
    await mounted();

    expect(state.orders.value.map(order => order.id)).toEqual(['a', 'b']);
    expect(state.loading.value).toBe(false);
  });
});
