# 開發規範

## 專案結構

```
app.js                  Express app 組裝（middleware、路由掛載）
server.js               啟動進入點（檢查 JWT_SECRET、app.listen）
swagger-config.js       OpenAPI 定義
generate-openapi.js     產生 openapi.json
src/
  database.js           better-sqlite3 連線、建表、seed
  middleware/           authMiddleware / adminMiddleware / sessionMiddleware / errorHandler
  routes/               各資源路由（含 @openapi JSDoc）
views/                  EJS：layouts / pages / partials
public/                 靜態資源：css / js（含 js/pages/<name>.js）
tests/                  Vitest + Supertest 測試
docs/                   專案文件
```

## 命名規則

| 元素 | 慣例 | 範例 |
|------|------|------|
| 路由檔 | camelCase + `Routes.js` 字尾 | `productRoutes.js` |
| 中介層檔 | camelCase + `Middleware.js` 字尾 | `authMiddleware.js` |
| 資料表 / 欄位 | snake_case | `order_items`、`created_at` |
| API 路徑 | kebab / 複數名詞 | `/api/admin/products` |
| 業務錯誤碼 | SCREAMING_SNAKE_CASE | `STOCK_INSUFFICIENT` |
| 環境變數 | SCREAMING_SNAKE_CASE | `JWT_SECRET` |
| 頁面腳本 | 與 `pageScript` 同名 | `public/js/pages/cart.js` |

## 新增一個 API 端點的步驟

1. 在對應的 `src/routes/<resource>Routes.js` 加 handler；需認證時確認檔案頂端已有 `router.use(authMiddleware)`
2. 在 handler 入口手動驗證 `req.body` / `req.query` / `req.params`（本專案無 schema validation 套件）
3. 回應一律用統一信封 `{ data, error, message }`
4. 在 handler 上方補 `@openapi` JSDoc 區塊
5. 執行 `npm run openapi` 重新產生 `openapi.json`
6. 補 / 更新 `tests/<resource>.test.js` 的測試
7. 同步更新 `docs/ARCHITECTURE.md` 路由總覽表與 `docs/FEATURES.md`

## 修改資料庫 schema

本專案**無 migration 系統**。流程：

1. 修改 `src/database.js` 的 `CREATE TABLE` 語句
2. 既有的 `database.sqlite` 不會自動套用新欄位——本機需刪除該檔讓它於下次啟動重建（或手動 `ALTER TABLE`）
3. 在 PR 描述明確註明「需重建本機 DB」，提醒其他開發者

## 環境變數

於專案根目錄建立 `.env`（範例見 `.env.example`，不進版控）。

| 變數 | 用途 | 必要 | 預設 |
|------|------|------|------|
| `JWT_SECRET` | JWT 簽章密鑰 | 是 | —（未設定則 server 結束） |
| `PORT` | 伺服器埠號 | 否 | `3001` |
| `BASE_URL` | 伺服器對外網址 | 否 | — |
| `FRONTEND_URL` | CORS 允許來源 | 否 | `http://localhost:3001` |
| `ADMIN_EMAIL` | seed 管理員帳號 | 否 | `admin@hexschool.com` |
| `ADMIN_PASSWORD` | seed 管理員密碼 | 否 | `12345678` |
| `ECPAY_MERCHANT_ID` | ECPay 商店代號 | 否（金流尚未串接） | — |
| `ECPAY_HASH_KEY` | ECPay HashKey | 否（金流尚未串接） | — |
| `ECPAY_HASH_IV` | ECPay HashIV | 否（金流尚未串接） | — |
| `ECPAY_ENV` | ECPay 環境（staging / production） | 否 | — |
| `NODE_ENV` | 執行環境；`test` 時 bcrypt salt rounds 降為 1 | 否 | — |

## 計畫歸檔流程

功能開發採「先寫計畫、完成後歸檔」：

1. **檔名慣例**：`docs/plans/YYYY-MM-DD-<feature-name>.md`（`YYYY-MM-DD` 為計畫**建立日**，建檔時固定，不隨歸檔變動）
2. **文件結構**：`User Story → Spec → Tasks` 三段
3. **完成後**：把檔頭狀態行更新為已完成並填入完成日，將計畫檔移至 `docs/plans/archive/`（**檔名不變**）
4. **同步更新**：`docs/FEATURES.md`（功能狀態）與 `docs/CHANGELOG.md`

計畫檔最小骨架：

```markdown
# <feature-name>

> 狀態：進行中 ｜ 建立日：YYYY-MM-DD ｜ 完成日：—

## User Story
作為 <角色>，我想要 <能力>，以便 <價值>。

## Spec
功能行為、輸入/輸出、邊界條件、錯誤情境；列出可驗證的驗收條件。

## Tasks
- [ ] 任務一
- [ ] 任務二
```

歸檔時把狀態行更新為 `狀態：已完成 ｜ 建立日：… ｜ 完成日：<歸檔當天日期>`。

## 提交規範

- Conventional Commits，zh-TW（見 `.claude/rules/git-commit.md`）
- 套件安裝：`package.json` + `package-lock.json` 同一個 commit
- 不 commit：`.env`、`database.sqlite`、`public/css/output.css`、`.claude/settings.local.json`
