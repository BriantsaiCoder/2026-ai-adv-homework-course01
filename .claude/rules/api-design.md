---
paths:
  - "src/routes/**"
---

# API 設計規則

## 統一回應格式

本專案**成功與失敗皆用同一個信封**，三個鍵永遠存在：

```js
{ data: <object|null>, error: <string|null>, message: <string> }
```

- 成功：`data` 為內容、`error` 為 `null`、`message` 為人類可讀說明
- 失敗：`data` 為 `null`、`error` 為錯誤代碼字串、`message` 為可面向 user 的訊息
- `error` 代碼為 SCREAMING_SNAKE_CASE 業務碼（例：`VALIDATION_ERROR`、`UNAUTHORIZED`、`NOT_FOUND`、`STOCK_INSUFFICIENT`、`CART_EMPTY`、`INVALID_STATUS`）
- 前端依 HTTP status + `error` 代碼判斷，不依賴 `message` 文字

不要為新端點發明第四種回應形狀；沿用此信封。

## 路由結構

- 每個資源一個 `src/routes/<resource>Routes.js`，於 `app.js` 以 `app.use('/api/<resource>', ...)` 掛載
- 需認證的路由在檔案頂端用 `router.use(authMiddleware)`；admin 路由再加 `adminMiddleware`（見 `adminProductRoutes.js`、`adminOrderRoutes.js`）
- 購物車路由用 `dualAuth`（JWT 或 `X-Session-Id` 訪客 session），不要直接套 `authMiddleware`
- RESTful：資源用複數名詞，巢狀資源限一層

## 驗證

- 本專案**無 schema validation 套件**——在 route handler 入口手動驗證 `req.body` / `req.query` / `req.params`
- 驗證失敗統一回 `400` + `error: 'VALIDATION_ERROR'`
- 數值參數先 `parseInt` 並夾在合理範圍（見 `productRoutes.js` 的 `page` / `limit`）
- 沿用既有手動驗證風格，不為單一端點引入 Zod / express-validator

## OpenAPI 文件

- 每個端點上方寫 `@openapi` JSDoc 區塊（見既有 routes）
- 改動端點後執行 `npm run openapi` 重新產生 `openapi.json`
- 新增 / 修改端點後同步更新 `docs/ARCHITECTURE.md` 路由總覽表與 `docs/FEATURES.md`

## 錯誤拋出

- 預期內的業務錯誤直接 `res.status(...).json(...)` 回傳信封
- 非預期錯誤交由 `errorHandler`（`src/middleware/errorHandler.js`）；它會對 5xx 隱藏內部細節
