// 綠界相關環境變數：CI 無 .env，於此提供官方公開測試帳號值
process.env.ECPAY_MERCHANT_ID = process.env.ECPAY_MERCHANT_ID || '3002607';
process.env.ECPAY_HASH_KEY = process.env.ECPAY_HASH_KEY || 'pwFHCqoQZGmho4w6';
process.env.ECPAY_HASH_IV = process.env.ECPAY_HASH_IV || 'EkRm7iFT261dpevs';
process.env.ECPAY_ENV = process.env.ECPAY_ENV || 'staging';
process.env.BASE_URL = process.env.BASE_URL || 'http://localhost:3001';

const { app, request, registerUser } = require('./setup');
const ecpayService = require('../src/services/ecpayService');

/** 建立一筆 pending 訂單，回傳訂單資料。 */
async function createPendingOrder(token) {
  const prodRes = await request(app).get('/api/products');
  const productId = prodRes.body.data.products[0].id;
  await request(app)
    .post('/api/cart')
    .set('Authorization', `Bearer ${token}`)
    .send({ productId, quantity: 1 });
  const orderRes = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${token}`)
    .send({
      recipientName: '測試收件人',
      recipientEmail: 'recipient@example.com',
      recipientAddress: '台北市測試路 123 號',
    });
  return orderRes.body.data;
}

describe('ECPay CheckMacValue', () => {
  // 來源：ecpay skill test-vectors/checkmacvalue.json — 綠界官方測試向量
  const keys = { hashKey: 'pwFHCqoQZGmho4w6', hashIV: 'EkRm7iFT261dpevs' };

  it('產生的 CheckMacValue 與綠界官方 SHA256 向量相符', () => {
    const params = {
      MerchantID: '3002607',
      MerchantTradeNo: 'Test1234567890',
      MerchantTradeDate: '2025/01/01 12:00:00',
      PaymentType: 'aio',
      TotalAmount: '100',
      TradeDesc: '測試',
      ItemName: '測試商品',
      ReturnURL: 'https://example.com/notify',
      ChoosePayment: 'ALL',
      EncryptType: '1',
    };
    const cmv = ecpayService.generateCheckMacValue(params, keys);
    expect(cmv).toBe('291CBA324D31FB5A4BBBFDF2CFE5D32598524753AFD4959C3BF590C5B2F57FB2');
  });

  it('處理特殊字元的 CheckMacValue 與官方向量相符', () => {
    const params = { MerchantID: '3002607', ItemName: "Tom's Shop", TotalAmount: '100' };
    const cmv = ecpayService.generateCheckMacValue(params, keys);
    expect(cmv).toBe('CF0A3D4901D99459D8641516EC57210700E8A5C9AB26B1D021301E9CB93EF78D');
  });

  it('verifyCheckMacValue 對正確簽章回傳 true、竄改後回傳 false', () => {
    const params = { MerchantID: '3002607', ItemName: 'Test~Product', TotalAmount: '200' };
    const valid = { ...params, CheckMacValue: ecpayService.generateCheckMacValue(params, keys) };
    process.env.ECPAY_HASH_KEY = 'pwFHCqoQZGmho4w6';
    process.env.ECPAY_HASH_IV = 'EkRm7iFT261dpevs';
    expect(ecpayService.verifyCheckMacValue(valid)).toBe(true);
    expect(ecpayService.verifyCheckMacValue({ ...valid, TotalAmount: '999' })).toBe(false);
  });
});

describe('POST /api/orders/:id/payment', () => {
  let userToken;

  beforeAll(async () => {
    const { token } = await registerUser();
    userToken = token;
  });

  it('回傳綠界結帳的 action 與 params（含 CheckMacValue）', async () => {
    const order = await createPendingOrder(userToken);

    const res = await request(app)
      .post(`/api/orders/${order.id}/payment`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('error', null);
    expect(res.body.data.action).toContain('/Cashier/AioCheckOut/V5');
    expect(res.body.data.params).toHaveProperty('MerchantTradeNo');
    expect(res.body.data.params).toHaveProperty('ChoosePayment', 'Credit');
    expect(res.body.data.params.CheckMacValue).toMatch(/^[0-9A-F]{64}$/);
  });

  it('將 merchant_trade_no 寫入訂單', async () => {
    const order = await createPendingOrder(userToken);

    const payRes = await request(app)
      .post(`/api/orders/${order.id}/payment`)
      .set('Authorization', `Bearer ${userToken}`);

    const detail = await request(app)
      .get(`/api/orders/${order.id}`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(detail.body.data.merchant_trade_no).toBe(payRes.body.data.params.MerchantTradeNo);
  });

  it('非本人訂單回傳 404', async () => {
    const order = await createPendingOrder(userToken);
    const { token: otherToken } = await registerUser();

    const res = await request(app)
      .post(`/api/orders/${order.id}/payment`)
      .set('Authorization', `Bearer ${otherToken}`);

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('data', null);
    expect(res.body.error).not.toBeNull();
  });

  it('非 pending 訂單回傳 INVALID_STATUS', async () => {
    const order = await createPendingOrder(userToken);
    await request(app)
      .post(`/api/orders/${order.id}/payment`)
      .set('Authorization', `Bearer ${userToken}`);

    // 以查詢驗證將訂單標記為 paid
    const spy = vi.spyOn(ecpayService, 'queryTradeInfo').mockResolvedValue({
      TradeStatus: '1', PaymentType: 'Credit_CreditCard', TradeNo: '2501010000000001',
      PaymentDate: '2025/01/01 12:05:00',
    });
    await request(app)
      .post(`/api/orders/${order.id}/payment/verify`)
      .set('Authorization', `Bearer ${userToken}`);
    spy.mockRestore();

    const res = await request(app)
      .post(`/api/orders/${order.id}/payment`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error', 'INVALID_STATUS');
  });
});

describe('POST /api/orders/:id/payment/verify', () => {
  let userToken;

  beforeAll(async () => {
    const { token } = await registerUser();
    userToken = token;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** 建立訂單並發起付款，使其具備 merchant_trade_no。 */
  async function createPaidPendingOrder() {
    const order = await createPendingOrder(userToken);
    await request(app)
      .post(`/api/orders/${order.id}/payment`)
      .set('Authorization', `Bearer ${userToken}`);
    return order;
  }

  it('TradeStatus=1 時將訂單標記為 paid', async () => {
    const order = await createPaidPendingOrder();
    vi.spyOn(ecpayService, 'queryTradeInfo').mockResolvedValue({
      TradeStatus: '1', PaymentType: 'Credit_CreditCard', TradeNo: '2501010000000099',
      PaymentDate: '2025/01/01 12:05:00',
    });

    const res = await request(app)
      .post(`/api/orders/${order.id}/payment/verify`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('paid');
    expect(res.body.data.ecpay_trade_no).toBe('2501010000000099');
    expect(res.body.data.paid_at).toBe('2025/01/01 12:05:00');
  });

  it('TradeStatus=0 時維持 pending', async () => {
    const order = await createPaidPendingOrder();
    vi.spyOn(ecpayService, 'queryTradeInfo').mockResolvedValue({ TradeStatus: '0' });

    const res = await request(app)
      .post(`/api/orders/${order.id}/payment/verify`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('pending');
  });

  it('TradeStatus=10200095 時將訂單標記為 failed', async () => {
    const order = await createPaidPendingOrder();
    vi.spyOn(ecpayService, 'queryTradeInfo').mockResolvedValue({ TradeStatus: '10200095' });

    const res = await request(app)
      .post(`/api/orders/${order.id}/payment/verify`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('failed');
  });

  it('未發起付款的訂單回傳 PAYMENT_NOT_INITIATED', async () => {
    const order = await createPendingOrder(userToken);

    const res = await request(app)
      .post(`/api/orders/${order.id}/payment/verify`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error', 'PAYMENT_NOT_INITIATED');
  });

  it('綠界查詢拋錯時回傳 502 且不更新訂單', async () => {
    const order = await createPaidPendingOrder();
    vi.spyOn(ecpayService, 'queryTradeInfo').mockRejectedValue(new Error('CheckMacValue mismatch'));

    const res = await request(app)
      .post(`/api/orders/${order.id}/payment/verify`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(502);
    expect(res.body).toHaveProperty('error', 'ECPAY_QUERY_FAILED');

    const detail = await request(app)
      .get(`/api/orders/${order.id}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(detail.body.data.status).toBe('pending');
  });
});
