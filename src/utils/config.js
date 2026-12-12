// Values copied from .env.example or the seed fallback must never reach production
const PLACEHOLDER_JWT_SECRET = 'your-jwt-secret-key-change-in-production';
const DEFAULT_ADMIN_PASSWORD = '12345678';
const MIN_JWT_SECRET_LENGTH = 32;
const PRODUCTION_REQUIRED = ['ECPAY_MERCHANT_ID', 'ECPAY_HASH_KEY', 'ECPAY_HASH_IV', 'ECPAY_ENV'];

/**
 * 回傳讓伺服器不應啟動的設定問題；空陣列代表可以啟動。
 * 非 production 只要求 JWT_SECRET 存在。
 * @param {Record<string, string | undefined>} env
 * @returns {string[]}
 */
function findConfigProblems(env) {
  if (env.NODE_ENV !== 'production') {
    return env.JWT_SECRET ? [] : ['JWT_SECRET is not set'];
  }

  const problems = [];
  const secret = env.JWT_SECRET;
  if (!secret || secret.length < MIN_JWT_SECRET_LENGTH || secret === PLACEHOLDER_JWT_SECRET) {
    problems.push(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters and not the example value`);
  }
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD === DEFAULT_ADMIN_PASSWORD) {
    problems.push('ADMIN_PASSWORD must be set and not the default value');
  }
  for (const key of PRODUCTION_REQUIRED) {
    if (!env[key]) problems.push(`${key} is not set`);
  }
  return problems;
}

module.exports = { findConfigProblems };
