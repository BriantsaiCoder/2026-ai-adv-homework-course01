---
paths:
  - "views/**"
  - "public/**"
---

# 前端規則

本專案前端為 **EJS 伺服器渲染 + 原生 JavaScript + Tailwind CSS v4**，無 React / Vue / TypeScript / 打包工具。

## 頁面渲染

- 頁面樣板在 `views/pages/`，共用片段在 `views/partials/`，外層佈局在 `views/layouts/`（`front.ejs` / `admin.ejs`）
- 路由用 `src/routes/pageRoutes.js` 的 `renderFront` / `renderAdmin` helper：先渲染頁面內容，再注入對應 layout
- 每個頁面傳入 `title` 與 `pageScript`；`pageScript` 對應 `public/js/pages/<name>.js`
- EJS 預設會 escape `<%= %>`；插入原始 HTML 用 `<%- %>` 前務必確認來源可信

## JavaScript

- 頁面專屬邏輯放 `public/js/pages/<name>.js`，共用工具放 `public/js/`（`api.js`、`auth.js`、`notification.js`、`header-init.js`）
- 純 ES（瀏覽器原生），無打包——不要用 `import`/`export` 模組語法或 npm 套件
- API 呼叫統一走 `public/js/api.js`，不要在頁面腳本內各自 `fetch`
- 使用者面向的提示用 `notification.js` 的彈窗，不用 `alert()` / `confirm()`

## 認證與 token（重要）

- 前端登入後 token 的儲存方式沿用 `public/js/auth.js` 既有做法；新增程式碼**不得**把 token 寫入新的 `localStorage` / `sessionStorage` 位置
- 訪客購物車靠 `X-Session-Id` header；登入後的請求帶 `Authorization: Bearer <token>`

## 樣式

- 用 Tailwind v4 utility class；原始碼 `public/css/input.css`，產生物 `public/css/output.css`（不進版控）
- 改樣式後需重跑 `npm run css:build`，或開發時用 `npm run dev:css` 監看
- 重複 3 次以上的 class 組合抽成 EJS partial
- 避免 inline style 與 `!important`
