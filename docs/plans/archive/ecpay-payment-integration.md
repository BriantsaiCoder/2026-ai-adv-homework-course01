# 串接綠界 ECPay 金流（本地端主動查詢驗證架構）

## Context

花卉電商後端目前的付款是「模擬付款」——`PATCH /api/orders/:id/pay` 直接依 `action`
把訂單狀態改成 `paid` / `failed`，沒有真實金流。

本次要改接綠界 ECPay **全方位金流 AIO**（CMV-SHA256 協議），付款方式僅開放**信用卡 Credit**。

**關鍵約束**：本專案僅在本地端運行，綠界的 Server-to-Server 付款結果通知（ReturnURL）
無法送達 localhost。因此付款結果的確認**不依賴任何 callback**，改為消費者付款後由本地端
**主動呼叫綠界 `QueryTradeInfo/V5` 查詢 API**，驗證回傳 CheckMacValue 後更新訂單狀態。

預期成果：使用者於訂單詳情頁點「前往綠界付款」→ 導向綠界 stage 付款頁完成信用卡付款
→ 按「返回商店」導回訂單詳情頁 → 本地端自動（並可手動）查詢綠界、驗證後將訂單標記為
`paid` / `failed`。

> ⚠️ 高風險變更（payment）。Rollback：本功能全部在 2 個獨立 commit，
> 還原 commit 即回到模擬付款；schema 為新增欄位（向下相容，舊欄位不動）。

## 架構與流程

```
訂單詳情頁                  本地後端                         綠界 (stage)
   │                          │                                │
   ├─ 點「前往綠界付款」──────→│ POST /api/orders/:id/payment   │
   │                          │  產生 merchant_trade_no + CMV  │
   │←─ 回傳 { action, params }─┤                                │
   │                          │                                │
   ├─ 前端組 hidden form POST ─────────────────────────────────→│ /Cashier/AioCheckOut/V5
   │                          │   消費者於綠界頁完成信用卡付款   │
   │←──────────── ClientBackURL GET 導回 /orders/:id?from=ecpay ─┤
   │                          │                                │
   ├─ 自動 / 手動觸發 ────────→│ POST /api/orders/:id/payment/  │
   │                          │  verify → 主動查詢 ───────────→│ /Cashier/QueryTradeInfo/V5
   │                          │  驗證回傳 CMV、讀 TradeStatus ←─┤  (URL-encoded 回應)
   │←─ 回傳更新後訂單 ─────────┤  更新 orders 狀態              │
```

- **不使用** `OrderResultURL`（避免綠界 form POST 回 localhost），改用 `ClientBackURL`
  純 GET 導回。
- `ReturnURL` 為 AIO **必填**參數，仍須提供合法 URL；指向本地 `/api/ecpay/notify`，
  本地端收不到屬預期。該端點仍實作為正確處理器（驗 CMV + 冪等更新 + 回 `1|OK`），
  未來若部署即可用，本地不影響。
- `MerchantTradeNo`：綠界限英數字、永久唯一、≤20 字元。訂單 `order_no`（`ORD-...` 含
  連字號）不合規 → 另存新欄位 `merchant_trade_no`，發起付款時產生
  （`FL` + `Date.now()` base36 + 6 碼亂數，約 16 字元）。每次發起付款重新產生並覆寫。

## 變更項目

### 1. 新增 `src/services/ecpayService.js`
封裝所有綠界邏輯，零新依賴（Node 內建 `crypto` + 全域 `fetch`，Node 22）：
- 讀環境變數：`ECPAY_MERCHANT_ID` / `ECPAY_HASH_KEY` / `ECPAY_HASH_IV` / `ECPAY_ENV` / `BASE_URL`。
  `ECPAY_ENV=staging` → `payment-stage.ecpay.com.tw`，其餘 → `payment.ecpay.com.tw`。
- `ecpayUrlEncode(str)` — `encodeURIComponent` → `%20`→`+` → `~`→`%7e` → `'`→`%27`
  → 轉小寫 → .NET 字元還原（`%2d→- %5f→_ %2e→. %21→! %2a→* %28→( %29→)`）。
  （演算法見技能 guides/13；與 AES 的 `aesUrlEncode` 不可混用。）
- `generateCheckMacValue(params)` — 排除 `CheckMacValue`，key 不分大小寫排序，
  前綴 `HashKey=`、後綴 `&HashIV=`，`ecpayUrlEncode` → SHA256 → 大寫。
- `verifyCheckMacValue(params)` — 同上重算，`crypto.timingSafeEqual` 比對（**禁用 `==`**）。
- `buildCheckoutParams(order, merchantTradeNo)` — 產生 AIO V5 必填參數：
  `MerchantID`、`MerchantTradeNo`、`MerchantTradeDate`（UTC+8 `yyyy/MM/dd HH:mm:ss`）、
  `PaymentType=aio`、`TotalAmount`（`order.total_amount`）、`TradeDesc`、
  `ItemName`（order_items 商品名以 `#` 串接、截斷 ≤200、濾控制字元與綠界 WAF 關鍵字）、
  `ReturnURL=${BASE_URL}/api/ecpay/notify`、`ClientBackURL=${BASE_URL}/orders/${id}?from=ecpay`、
  `ChoosePayment=Credit`、`EncryptType=1`，最後附 `CheckMacValue`。
  回傳 `{ action: '<AioCheckOut V5 URL>', params }`。
- `queryTradeInfo(merchantTradeNo)` — POST `application/x-www-form-urlencoded` 至
  `/Cashier/QueryTradeInfo/V5`，body 含 `MerchantID`/`MerchantTradeNo`/`TimeStamp`
  （Unix **秒**，3 分鐘有效，每次重產）+ `CheckMacValue`。回應為 URL-encoded 字串，
  以 `URLSearchParams` 解析 → `verifyCheckMacValue` → 回傳 `{ TradeStatus, PaymentType,
  TradeNo, PaymentDate, ... }`。CMV 驗證失敗則拋錯。

### 2. 修改 `src/database.js` — orders 表新增欄位
`orders` 加 4 個欄位：`merchant_trade_no TEXT`、`ecpay_trade_no TEXT`、
`payment_type TEXT`、`paid_at TEXT`（皆可為 NULL，向下相容）。
- `CREATE TABLE` 語句加入新欄位（新建 DB 用）。
- 既有 `database.sqlite` 不會自動套用 → 在 schema 初始化後加**冪等 migration**：
  逐欄 `ALTER TABLE orders ADD COLUMN ...` 包 try/catch（欄位已存在時 SQLite 拋錯，忽略）。
- `status` CHECK 約束維持 `('pending','paid','failed')` 不變。

### 3. 修改 `src/routes/orderRoutes.js`
- **移除** `PATCH /:id/pay` 模擬付款 endpoint（含其 `@openapi` JSDoc 區塊）。
- 新增 `POST /:id/payment`（authMiddleware + 所有權檢查）：
  訂單須為 `pending`；產生 `merchant_trade_no` 寫回訂單；回傳
  `{ data: { action, params }, error: null, message }`。
- 新增 `POST /:id/payment/verify`（authMiddleware + 所有權檢查）：
  訂單若已 `paid` 直接回傳（冪等）；否則 `ecpayService.queryTradeInfo()` →
  `TradeStatus==='1'` → `db.transaction` 內 `UPDATE orders SET status='paid',
  payment_type, ecpay_trade_no, paid_at WHERE id=? AND status='pending'`；
  `TradeStatus==='10200095'` → `failed`；`'0'` → 維持 `pending`、message「尚未完成付款」。
  回傳更新後訂單（含 items），沿用 `{ data, error, message }` 信封。
- 兩個新 endpoint 補上與現有風格一致的 `@openapi` JSDoc。

### 4. 新增 `src/routes/ecpayRoutes.js` + 掛載
- 公開（不經 authMiddleware）`POST /notify`：綠界 ReturnURL handler。
  驗 CMV → `RtnCode==='1'` 時冪等更新訂單（以 `merchant_trade_no` 查單、
  `WHERE status='pending'`）→ 不論驗證結果皆回純文字 `1|OK` + HTTP 200。
- `app.js` 在 `/api/orders` 之前掛載 `app.use('/api/ecpay', require('./src/routes/ecpayRoutes'))`。

### 5. 前端
- `views/pages/order-detail.ejs`：移除「付款成功 / 付款失敗」模擬按鈕，改為
  「前往綠界付款」按鈕（`pending` 時顯示）與付款結果區塊。
- `public/js/pages/order-detail.js`：
  - 移除 `simulatePay()`。
  - `goToPayment()` — 呼叫 `POST /api/orders/:id/payment`，用回傳的 `action` + `params`
    動態建 hidden `<form method="POST">` 並 submit（導向綠界）。
  - `verifyPayment()` — 呼叫 `POST /api/orders/:id/payment/verify`，更新頁面狀態。
  - 載入時若網址帶 `?from=ecpay` 且訂單為 `pending` → 自動呼叫一次 `verifyPayment()`；
    另提供「重新確認付款結果」按鈕手動觸發。

### 6. 測試
- `tests/orders.test.js`：移除針對 `PATCH /:id/pay` 的測試。
- 新增 `tests/payment.test.js`：
  - `generateCheckMacValue` 以綠界官方 test vector 驗證（技能
    `test-vectors/checkmacvalue.json`，複製 1–2 組向量內嵌，純算式、不連網）。
  - `POST /:id/payment`：回傳 `action`/`params`/`CheckMacValue`，且 `merchant_trade_no`
    已寫入訂單；非 `pending` 訂單回錯誤；非本人 403。
  - `POST /:id/payment/verify`：以 `vi.spyOn(ecpayService, 'queryTradeInfo')` 模擬綠界
    回應，分別驗 `TradeStatus` 1 / 0 / 10200095 → 訂單狀態；未發起付款回錯誤。
- `vitest.config.js`：`sequence.files` 加入 `tests/payment.test.js`（置於 `orders.test.js` 之後）。

### 7. 文件
- `.env.example`：ECPay 變數已存在，確認 `BASE_URL` 註解涵蓋金流導回用途。
- `docs/ARCHITECTURE.md` 路由表、`docs/FEATURES.md`（移除模擬付款、新增綠界付款/查詢驗證
  行為與錯誤情境）、`docs/CHANGELOG.md`（Unreleased 新增條目）。
- 執行 `npm run openapi` 重新產生 `openapi.json`。
- 完成後將本計畫檔移至 `docs/plans/archive/`。

## 關鍵檔案

| 檔案 | 動作 |
|------|------|
| `src/services/ecpayService.js` | 新增 |
| `src/routes/ecpayRoutes.js` | 新增 |
| `tests/payment.test.js` | 新增 |
| `src/database.js` | 改：orders 加 4 欄 + 冪等 ALTER TABLE migration |
| `src/routes/orderRoutes.js` | 改：移除 `/:id/pay`、加 `/:id/payment` 與 `/:id/payment/verify` |
| `app.js` | 改：掛載 `/api/ecpay` |
| `views/pages/order-detail.ejs` | 改：付款 UI |
| `public/js/pages/order-detail.js` | 改：發起付款 + 查詢驗證 |
| `tests/orders.test.js` | 改：移除模擬付款測試 |
| `vitest.config.js` | 改：加入 payment.test.js |
| `docs/ARCHITECTURE.md` / `FEATURES.md` / `CHANGELOG.md` / `openapi.json` | 改 / 重產 |

## 沿用既有

- 回應信封 `{ data, error, message }`、錯誤碼 SCREAMING_SNAKE_CASE（`orderRoutes.js`）。
- `authMiddleware`、所有權檢查（`WHERE id=? AND user_id=?`）模式。
- `db.transaction(...)` 多步寫入（`orderRoutes.js` 建單）。
- `errorHandler` middleware；`@openapi` JSDoc 風格。
- better-sqlite3 prepared statement 同步 API（不加 `await`）。

## 安全

- HashKey / HashIV 僅走環境變數，不硬編碼、不進前端、不入版控（`.env.example` 用測試值）。
- 回傳的 `CheckMacValue` 一律 `crypto.timingSafeEqual` 比對；查詢/通知資料驗 CMV 後才採用。
- 綠界查詢失敗、CMV 不符 → 不更新訂單狀態，回固定錯誤訊息，不洩漏內部細節。
- 付款金額以伺服器端 `order.total_amount` 為準，不接受前端傳入金額。

## 驗證方式

1. **自動測試**：`npm test` 全綠（含新增 `payment.test.js` 的 CheckMacValue 向量、
   發起付款、查詢驗證三種 TradeStatus 分支）。
2. **CheckMacValue 正確性**：對綠界官方 test vector 通過 → 加密實作無誤的證據。
3. **端到端手測**：`.env` 填妥綠界測試帳號（MerchantID `3002607` 等）、`BASE_URL=http://localhost:3001`
   → `npm start` → 登入、加入購物車、結帳建單 → 訂單詳情頁點「前往綠界付款」
   → 綠界 stage 頁以測試卡 `4311-9522-2222-2222`／安全碼任意 3 碼／到期日任意未來／
   3DS 驗證碼 `1234` 完成付款 → 按「返回商店」導回訂單詳情頁
   → 頁面自動查詢、驗證後訂單狀態變 `paid`，顯示綠界 `TradeNo` 與付款時間。
4. **UI 驗證**：以 Playwright MCP（headed）跑過上述前端流程，確認按鈕、導向、
   自動／手動查詢與狀態顯示正確。
5. `npm run openapi` 後確認 `openapi.json` 含新端點、不含已移除的 `/:id/pay`。
