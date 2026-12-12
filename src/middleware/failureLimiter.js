/**
 * 依來源 IP 限制失敗請求次數（記憶體計數，單一行程有效）。
 * 進入時先計次、成功後退回，避免併發請求繞過上限。
 * @param {{ max?: number, windowMs?: number }} [options]
 */
function createFailureLimiter({ max = 20, windowMs = 15 * 60 * 1000 } = {}) {
  const attempts = new Map();

  return function failureLimiter(req, res, next) {
    const now = Date.now();
    let entry = attempts.get(req.ip);
    if (!entry || entry.resetAt <= now) {
      for (const [ip, stale] of attempts) {
        if (stale.resetAt <= now) attempts.delete(ip);
      }
      entry = { count: 0, resetAt: now + windowMs };
      attempts.set(req.ip, entry);
    }

    if (entry.count >= max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({
        data: null,
        error: 'TOO_MANY_REQUESTS',
        message: '嘗試次數過多，請稍後再試'
      });
    }

    entry.count += 1;
    res.on('finish', () => {
      if (res.statusCode < 400) entry.count -= 1;
    });
    next();
  };
}

module.exports = createFailureLimiter;
