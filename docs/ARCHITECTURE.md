# 架構

## 啟動流程（`app.js` / `server.js`）

1. `server.js` 載入 `app.js`；若直接執行（非被 import），先檢查 `process.env.JWT_SECRET`，未設定則 `console.error` 後 `process.exit(1)`
2. `app.js` 載入 `.env`（dotenv），接著 `require('./src/database')` —— **import 即建表**：載入 `database.js` 時就會建立資料表並 seed
3. 設定 EJS 為 view engine，`views/` 為樣板目錄
4. Middleware pipeline（**順序敏感**）：
   `express.static(public)` → `cors` → `express.json` → `express.urlencoded` → `sessionMiddleware`
5. 掛載 API 路由（`/api/*`）與頁面路由（`/`）
6. 404 handler：`/api` 路徑回 JSON 信封，其餘 render `pages/404`
7. `errorHandler` 為最後一道 middleware
8. `server.js` 呼叫 `app.listen(PORT)`，`PORT` 取自 env，預設 `3001`

`app.js` 匯出 `app`（供測試直接以 Supertest 掛載，不需起真實 server）。

## API 路由總覽

所有 API 回應統一信封：`{ data, error, message }`。

| 路由前綴 | 檔案 | 認證 | 說明 |
|---------|------|------|------|
| `/api/auth` | `authRoutes.js` | 公開 / JWT | 註冊、登入、查詢個人資料 |
| `/api/products` | `productRoutes.js` | 公開 | 商品列表（分頁）、商品詳情 |
| `/api/cart` | `cartRoutes.js` | dualAuth | 購物車 CRUD（支援訪客 session） |
| `/api/orders` | `orderRoutes.js` | JWT | 建立 / 查詢訂單、模擬付款 |
| `/api/admin/products` | `adminProductRoutes.js` | JWT + admin | 商品管理 CRUD |
| `/api/admin/orders` | `adminOrderRoutes.js` | JWT + admin | 訂單管理查詢 |
| `/` | `pageRoutes.js` | 公開 | EJS 前台 / 後台頁面 |

完整端點行為見 `FEATURES.md`。

## 認證機制

三種認證方式並存：

| 機制 | 套用處 | 行為 |
|------|--------|------|
| `authMiddleware` | orders、admin 路由 | 要求 `Authorization: Bearer <JWT>`；驗 HS256 簽章 → 確認 user 存在 → 注入 `req.user` |
| `adminMiddleware` | admin 路由（接在 authMiddleware 後） | 檢查 `req.user.role === 'admin'`，否則回 403 |
| `dualAuth`（定義於 `cartRoutes.js`） | cart 路由 | 先試 JWT；無 `Authorization` header 時改用 `X-Session-Id` 訪客 session |

- JWT 以 `process.env.JWT_SECRET` 簽章 / 驗證，演算法明確鎖定 `HS256`
- `dualAuth` 的關鍵行為：若帶了 `Authorization` header 但 token 無效，**立即回 401**，不靜默 fallback 成訪客
- `sessionMiddleware`：把 `X-Session-Id` header 讀進 `req.sessionId`（訪客購物車用）

## 統一回應格式

```js
{ data: <object|null>, error: <string|null>, message: <string> }
```

- 成功：`data` 有值、`error` 為 `null`
- 失敗：`data` 為 `null`、`error` 為業務錯誤代碼字串
- 常見 `error` 代碼：`VALIDATION_ERROR`、`UNAUTHORIZED`、`FORBIDDEN`、`NOT_FOUND`、`CART_EMPTY`、`STOCK_INSUFFICIENT`、`INVALID_STATUS`、`INTERNAL_ERROR`
- 5xx 錯誤經 `errorHandler` 收斂為「伺服器內部錯誤」，不洩漏內部細節

## 資料庫

- 引擎：better-sqlite3，單一檔案 `database.sqlite`（不進版控）
- 啟用 `journal_mode = WAL` 與 `foreign_keys = ON`
- Schema 定義於 `src/database.js` 的 `initializeDatabase()`，用 `CREATE TABLE IF NOT EXISTS`
- **無 migration 系統**——改 schema 需直接改 `CREATE TABLE` 語句並重建 DB（見 `DEVELOPMENT.md`）

### `users`
| 欄位 | 型別 | 約束 | 說明 |
|------|------|------|------|
| `id` | TEXT | PK | uuid v4 |
| `email` | TEXT | UNIQUE, NOT NULL | |
| `password_hash` | TEXT | NOT NULL | bcrypt |
| `name` | TEXT | NOT NULL | |
| `role` | TEXT | NOT NULL DEFAULT 'user' | `user` / `admin` |
| `created_at` | TEXT | NOT NULL DEFAULT datetime('now') | |

### `products`
| 欄位 | 型別 | 約束 |
|------|------|------|
| `id` | TEXT | PK（uuid） |
| `name` | TEXT | NOT NULL |
| `description` | TEXT | |
| `price` | INTEGER | NOT NULL, CHECK(price > 0) |
| `stock` | INTEGER | NOT NULL DEFAULT 0, CHECK(stock >= 0) |
| `image_url` | TEXT | |
| `created_at` / `updated_at` | TEXT | NOT NULL DEFAULT datetime('now') |

### `cart_items`
| 欄位 | 型別 | 約束 |
|------|------|------|
| `id` | TEXT | PK（uuid） |
| `session_id` | TEXT | 訪客購物車用 |
| `user_id` | TEXT | FK → users(id) |
| `product_id` | TEXT | NOT NULL, FK → products(id) |
| `quantity` | INTEGER | NOT NULL DEFAULT 1, CHECK(quantity > 0) |

`session_id` 與 `user_id` 擇一填寫：訪客用 session、登入者用 user。

### `orders`
| 欄位 | 型別 | 約束 |
|------|------|------|
| `id` | TEXT | PK（uuid） |
| `order_no` | TEXT | UNIQUE, NOT NULL |
| `user_id` | TEXT | NOT NULL, FK → users(id) |
| `recipient_name` / `recipient_email` / `recipient_address` | TEXT | NOT NULL |
| `total_amount` | INTEGER | NOT NULL |
| `status` | TEXT | NOT NULL DEFAULT 'pending', CHECK IN ('pending','paid','failed') |
| `created_at` | TEXT | NOT NULL DEFAULT datetime('now') |

### `order_items`
| 欄位 | 型別 | 約束 |
|------|------|------|
| `id` | TEXT | PK（uuid） |
| `order_id` | TEXT | NOT NULL, FK → orders(id) |
| `product_id` | TEXT | NOT NULL |
| `product_name` / `product_price` / `quantity` | — | 下單當下快照，不隨商品異動 |

訂單品項在建單時把商品名稱與單價快照進 `order_items`，後續商品改價不影響歷史訂單。

## 前端頁面（`pageRoutes.js`）

- 前台頁面用 `renderFront`（套 `layouts/front.ejs`）；後台用 `renderAdmin`（套 `layouts/admin.ejs`）
- 每個頁面傳入 `title` 與 `pageScript`；`pageScript` 對應 `public/js/pages/<name>.js`
- 頁面：首頁、商品詳情、購物車、結帳、登入、我的訂單、訂單詳情、管理後台（商品 / 訂單）

## 第三方整合

### 金流（現況）

- `.env.example` 已備妥 ECPay（綠界）設定鍵（`ECPAY_MERCHANT_ID` / `ECPAY_HASH_KEY` / `ECPAY_HASH_IV` / `ECPAY_ENV`）
- **目前付款為模擬流程**：`PATCH /api/orders/:id/pay` 接受 `action: success | fail`，直接把訂單狀態改為 `paid` / `failed`
- 尚未實際串接 ECPay API（無 CheckMacValue、無導轉、無 callback）

## OpenAPI 文件

- `swagger-config.js` 定義 OpenAPI 基本資訊與 security schemes，`apis` 指向 `./src/routes/*.js`
- 各路由以 `@openapi` JSDoc 區塊描述端點
- `npm run openapi`（`generate-openapi.js`）讀取 JSDoc 並輸出 `openapi.json`
