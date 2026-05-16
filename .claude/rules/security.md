---
# 全域規則，無 paths
---

# 安全性規則

## 認證 / 授權

- JWT 用 HS256 簽章，secret 取自 `process.env.JWT_SECRET`；`server.js` 在缺少時直接結束程序
- 驗證 token 一律明確指定 `{ algorithms: ['HS256'] }`，防演算法混淆攻擊
- 受保護路由在檔案頂端 `router.use(authMiddleware)`；admin 再加 `adminMiddleware`，不要把權限檢查散落於各 handler
- 購物車的 `dualAuth`：帶了 `Authorization` header 但 token 無效時立即回 401，不靜默 fallback 成訪客

## Secrets 管理

- 程式內禁止 hardcode secret；一律走 env var
- `.env.example` 只含 key name 與**非敏感的範例值**；真實 secret 不進版控
- `.env`、`.env.*`（除 `.env.example`）、`*.db`、`*.sqlite*` 必須在 `.gitignore` 內
- ECPay 的 `HASH_KEY` / `HASH_IV` 屬敏感資料；正式環境值不得寫死於程式碼或 commit

## 輸入驗證

- 所有外部輸入（body、query、params、header）在 handler 入口驗證
- 白名單優先（例：付款 `action` 僅允許 `success` / `fail`）
- 數值參數 `parseInt` 後夾範圍，避免負數 / 超大值

## Injection 防護

- SQL：一律 better-sqlite3 prepared statement 參數綁定，**禁字串拼接**
- 子行程：用陣列語法，不用 `shell: true`

## 錯誤訊息

- 5xx 錯誤由 `errorHandler` 回固定訊息（「伺服器內部錯誤」），不洩漏 stack / 內部細節
- 非 operational 錯誤不可把 `err.message` 直接回給 user

## 密碼

- 用 bcrypt hash，正式環境 salt rounds 10；**禁明文 / MD5 / SHA-1**
- 登入失敗回應不要區分「帳號不存在」與「密碼錯誤」

## CORS

- `app.js` 的 CORS `origin` 取自 `process.env.FRONTEND_URL`，明確白名單；不要改成 `*`

## Dependency 安全

- CI pipeline 跑 `npm audit`
- 主版本升級開 PR 討論並回歸測試
