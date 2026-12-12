const { app, request, registerUser } = require('./setup');

describe('認證 API 速率限制', () => {
  it('成功登入不計次；失敗 20 次後回 429', async () => {
    const email = 'rate-limit@example.com';
    await registerUser({ email });
    const login = (password) => request(app).post('/api/auth/login').send({ email, password });

    for (let i = 0; i < 25; i += 1) {
      expect((await login('password123')).status).toBe(200);
    }
    for (let i = 0; i < 20; i += 1) {
      expect((await login('wrong-password')).status).toBe(401);
    }

    const blocked = await login('wrong-password');
    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ data: null, error: 'TOO_MANY_REQUESTS' });
  });

  it('重複註冊同一 Email 20 次後回 429', async () => {
    const body = { email: 'rate-limit-register@example.com', password: 'password123', name: '測試' };
    await request(app).post('/api/auth/register').send(body);

    for (let i = 0; i < 20; i += 1) {
      expect((await request(app).post('/api/auth/register').send(body)).status).toBe(409);
    }

    expect((await request(app).post('/api/auth/register').send(body)).status).toBe(429);
  });
});
