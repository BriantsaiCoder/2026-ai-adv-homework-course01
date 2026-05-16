# 測試

## 框架與結構

- **Vitest** + **Supertest**：對 `app.js` 匯出的 Express app 做 API 層整合測試（不需起真實 server）
- 測試檔在 `tests/`，命名 `<module>.test.js`
- `tests/setup.js` 提供共用 helper 並匯出 `app` / `request`：
  - `getAdminToken()` — 以 seed 管理員帳號登入，回傳 JWT
  - `registerUser(overrides?)` — 註冊新使用者，回傳 `{ token, user }`（email 預設用時間戳 + 亂數，確保唯一）

| 測試檔 | 涵蓋範圍 |
|--------|---------|
| `auth.test.js` | 註冊、登入、個人資料 |
| `products.test.js` | 商品列表、詳情 |
| `cart.test.js` | 購物車 CRUD |
| `orders.test.js` | 訂單建立、查詢、付款 |
| `adminProducts.test.js` | 後台商品管理 |
| `adminOrders.test.js` | 後台訂單管理 |

## 執行

| 指令 | 說明 |
|------|------|
| `npm test` | 執行全部測試（`vitest run`） |
| `npx vitest run tests/<module>.test.js` | 執行單一測試檔 |

## 執行順序（關鍵）

`vitest.config.js` 設定：

- `fileParallelism: false` — 測試檔**不平行**執行
- `sequence.files` — 明確指定測試檔執行順序

**原因**：所有測試共用同一個 `database.sqlite`。平行或亂序執行會造成測試間狀態互相污染。

> ⚠️ **新增測試檔時，必須把它加進 `vitest.config.js` 的 `sequence.files` 清單** —— 否則該檔不會被執行，容易誤判為「測試通過」。

## 撰寫慣例

- `describe` 為被測模組，`it` 用自然語言描述行為
- 遵循 AAA：Arrange（建資料 / 取 token）→ Act（發請求）→ Assert
- 斷言重點：
  - HTTP `status`
  - 回應信封三鍵：成功時 `error` 為 `null`、失敗時 `data` 為 `null` 且 `error` 非空
  - `data` 內關鍵欄位
- 測試內自建唯一資料（如 `registerUser` 產生唯一 email），不假設資料表為空

## 已知陷阱

- **共用資料庫**：測試會寫入正式的 `database.sqlite`；測試後資料殘留屬正常，下次靠唯一資料避開衝突
- **bcrypt 速度**：`NODE_ENV=test` 時 salt rounds 降為 1 以加速；勿在測試中假設 production 的 hash 強度
- **schema 變更**：若改了 `src/database.js` 的建表語句，既有 `database.sqlite` 不會自動更新，測試可能因缺欄位而失敗——需重建 DB
