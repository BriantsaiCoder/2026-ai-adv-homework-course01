const express = require('express');
const db = require('../database');
const ecpayService = require('../services/ecpayService');

const router = express.Router();

/**
 * @openapi
 * /api/ecpay/notify:
 *   post:
 *     summary: 綠界付款結果通知（ReturnURL）
 *     description: >
 *       綠界 Server-to-Server 付款結果通知端點。本專案僅運行於本地端，綠界通常
 *       無法送達此端點——付款結果確認改由 POST /api/orders/{id}/payment/verify
 *       主動查詢。此端點仍實作為正確處理器，未來部署至公開環境即可生效。
 *     tags: [ECPay]
 *     requestBody:
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: 一律回純文字 `1|OK`
 */
router.post('/notify', (req, res) => {
  const params = req.body || {};

  // 驗證 CheckMacValue；不符則不更新訂單，但仍回 1|OK 避免綠界持續重送
  if (ecpayService.verifyCheckMacValue(params) && params.RtnCode === '1') {
    const order = db.prepare(
      "SELECT id, status FROM orders WHERE merchant_trade_no = ?"
    ).get(params.MerchantTradeNo);

    if (order && order.status === 'pending') {
      // 冪等更新：WHERE status='pending' 確保與主動查詢不會重複寫入
      const markPaid = db.transaction(() => {
        db.prepare(
          `UPDATE orders
           SET status = 'paid', payment_type = ?, ecpay_trade_no = ?, paid_at = ?
           WHERE id = ? AND status = 'pending'`
        ).run(
          params.PaymentType || null,
          params.TradeNo || null,
          params.PaymentDate || null,
          order.id
        );
      });
      markPaid();
    }
  }

  // 綠界規定：無論處理結果皆回應純文字 1|OK
  res.type('text/plain').send('1|OK');
});

module.exports = router;
