# 功能說明

所有 API 回應為統一信封 `{ data, error, message }`。以下僅列關鍵行為與錯誤情境；端點清單見 `ARCHITECTURE.md`。

## 認證（`/api/auth`）

### 註冊 — `POST /api/auth/register`
- 請求 body：`email`、`password`、`name`
- 成功回 `201`，`data` 含 `user`（`id` / `email` / `name` / `role`）與 `token`（JWT）
- 新使用者 `role` 預設 `user`
- `409` — email 已存在

### 登入 — `POST /api/auth/login`
- 請求 body：`email`、`password`
- 成功回 `data.user` 與 `data.token`
- 失敗回 `401`（不區分「帳號不存在」與「密碼錯誤」）

### 個人資料 — `GET /api/auth/profile`
- 需 `Authorization: Bearer <token>`（`authMiddleware`）
- 回當前登入使用者資料

## 商品（`/api/products`，公開）

### 商品列表 — `GET /api/products`
- Query：`page`（預設 1）、`limit`（預設 10，上限 100）
- 回 `data.products` 與 `data.pagination`（`total` / `page` / `limit` / `totalPages`）
- 依 `created_at` 由新到舊排序

### 商品詳情 — `GET /api/products/:id`
- 回單一商品完整欄位
- `404` — 商品不存在

## 購物車（`/api/cart`，dualAuth）

購物車支援**登入使用者**與**訪客**兩種身分（見 `ARCHITECTURE.md` 的 `dualAuth`）：

- 登入者：帶 `Authorization: Bearer <token>`，購物車繫結 `user_id`
- 訪客：帶 `X-Session-Id: <id>`，購物車繫結 `session_id`
- 帶了 `Authorization` 但 token 無效 → 立即 `401`，不退化成訪客

| 操作 | 端點 |
|------|------|
| 查看購物車 | `GET /api/cart` |
| 加入商品 | `POST /api/cart` |
| 調整數量 | `PATCH /api/cart/:itemId` |
| 移除品項 | `DELETE /api/cart/:itemId` |

## 訂單（`/api/orders`，需 JWT）

### 建立訂單 — `POST /api/orders`
- 請求 body：`recipientName`、`recipientEmail`、`recipientAddress`（皆必填）
- 業務邏輯：
  1. 驗證收件人欄位齊全、`recipientEmail` 格式正確（否則 `400 VALIDATION_ERROR`）
  2. 讀取當前使用者的購物車品項；購物車為空回 `400 CART_EMPTY`
  3. 逐項檢查庫存；任一不足回 `400 STOCK_INSUFFICIENT`（訊息列出商品名）
  4. 加總金額，於**單一 transaction** 內：建立 `orders` + `order_items`（快照商品名 / 單價）、扣減商品庫存、清空該使用者購物車
- 成功回 `201`，`data` 含訂單 `id`、`order_no`、`total_amount` 等
- 訂單初始狀態為 `pending`

### 查詢訂單
- `GET /api/orders` — 當前使用者的訂單列表
- `GET /api/orders/:id` — 訂單詳情（僅限本人訂單，否則 `404`）

### 發起綠界付款 — `POST /api/orders/:id/payment`
- 訂單須為 `pending`，否則 `400 INVALID_STATUS`；訂單不存在或非本人 → `404`
- 產生 `merchant_trade_no`（綠界交易編號）並寫回訂單；每次發起付款重新產生
- 回傳 `data: { action, params }`——`action` 為綠界結帳頁網址，`params` 含完整結帳欄位與
  `CheckMacValue`，由前端組成 hidden form 送往綠界

### 查詢驗證付款結果 — `POST /api/orders/:id/payment/verify`
- 本地端無法接收綠界 Server Notify，付款結果一律以此端點主動查詢綠界 `QueryTradeInfo/V5` 確認
- 已 `paid` 的訂單直接回傳現況（冪等）；訂單尚未發起付款 → `400 PAYMENT_NOT_INITIATED`
- 查詢回應的 `CheckMacValue` 以 `timingSafeEqual` 驗證；驗證不符或查詢失敗 → `502 ECPAY_QUERY_FAILED`，不更新訂單
- 依綠界 `TradeStatus`：`1` → 訂單改 `paid`（寫入 `ecpay_trade_no` / `payment_type` / `paid_at`）；
  `10200095` → 改 `failed`；`0` 或其他 → 維持 `pending`
- 訂單不存在或非本人 → `404`

### 綠界付款結果通知 — `POST /api/ecpay/notify`（公開）
- 綠界 ReturnURL 處理器：驗證 `CheckMacValue` 且 `RtnCode === '1'` 時冪等更新訂單為 `paid`
- 無論驗證結果一律回純文字 `1|OK`
- **註**：本專案僅運行於本地端，綠界通常無法送達此端點；保留為正確處理器，未來部署即生效

## 管理後台 — 商品（`/api/admin/products`，需 JWT + admin）

| 操作 | 端點 |
|------|------|
| 商品列表 | `GET /api/admin/products` |
| 新增商品 | `POST /api/admin/products` |
| 更新商品 | `PUT /api/admin/products/:id` |
| 刪除商品 | `DELETE /api/admin/products/:id` |

非 admin 角色存取一律回 `403 FORBIDDEN`。

## 管理後台 — 訂單（`/api/admin/orders`，需 JWT + admin）

| 操作 | 端點 |
|------|------|
| 全部訂單列表 | `GET /api/admin/orders` |
| 訂單詳情 | `GET /api/admin/orders/:id` |

## 前台 / 後台頁面（EJS）

由 `pageRoutes.js` 伺服器渲染：首頁、商品詳情、購物車、結帳、登入、我的訂單、訂單詳情、管理後台（商品 / 訂單）。頁面互動由 `public/js/pages/<name>.js` 透過 API 完成。

## 功能狀態

| 功能 | 狀態 |
|------|------|
| 註冊 / 登入 / 個人資料 | 已完成 |
| 商品瀏覽（列表 / 詳情） | 已完成 |
| 購物車（登入 + 訪客） | 已完成 |
| 訂單建立 / 查詢 | 已完成 |
| 付款（綠界 ECPay 信用卡） | 已完成 |
| 管理後台（商品 / 訂單） | 已完成 |
