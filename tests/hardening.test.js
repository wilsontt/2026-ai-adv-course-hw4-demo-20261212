const { findConfigProblems } = require('../src/utils/config');
const { buildAioFormHtml } = require('../src/utils/ecpay');

const SAFE_ENV = {
  NODE_ENV: 'production',
  JWT_SECRET: 'x'.repeat(32),
  ADMIN_PASSWORD: 'a-strong-admin-password',
  ECPAY_MERCHANT_ID: 'merchant',
  ECPAY_HASH_KEY: 'hash-key',
  ECPAY_HASH_IV: 'hash-iv',
  ECPAY_ENV: 'production'
};

describe('production 啟動設定檢查', () => {
  it('設定完整時沒有問題', () => {
    expect(findConfigProblems(SAFE_ENV)).toEqual([]);
  });

  it('非 production 只要求 JWT_SECRET', () => {
    expect(findConfigProblems({ NODE_ENV: 'development', JWT_SECRET: 'short' })).toEqual([]);
    expect(findConfigProblems({ NODE_ENV: 'development' })).toHaveLength(1);
  });

  it.each([
    ['JWT_SECRET', undefined],
    ['JWT_SECRET', 'short'],
    ['JWT_SECRET', 'your-jwt-secret-key-change-in-production'],
    ['ADMIN_PASSWORD', undefined],
    ['ADMIN_PASSWORD', '12345678'],
    ['ECPAY_MERCHANT_ID', undefined],
    ['ECPAY_HASH_KEY', ''],
    ['ECPAY_HASH_IV', undefined],
    ['ECPAY_ENV', undefined]
  ])('%s=%s 時回報問題', (key, value) => {
    const problems = findConfigProblems({ ...SAFE_ENV, [key]: value });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(key);
  });
});

describe('綠界 ItemName 長度', () => {
  it('第一個品項名稱超長時仍保留名稱開頭，且不超過 400 bytes', () => {
    const html = buildAioFormHtml(
      { merchant_trade_no: 'T1', total_amount: 100 },
      [{ product_name: '花'.repeat(200), quantity: 1 }]
    );
    const itemName = html.match(/name="ItemName" value="([^"]*)"/)[1];

    expect(itemName.startsWith('花花花')).toBe(true);
    expect(itemName.endsWith('...')).toBe(true);
    expect(Buffer.byteLength(itemName, 'utf8')).toBeLessThanOrEqual(400);
  });
});
