# 花卉電商網站後端（backend-project）

花卉電商網站的後端服務 — 提供商品、購物車、訂單與管理後台的 REST API，並以 EJS 伺服器渲染前台與後台頁面。

## 技術棧

- **執行環境**：Node.js（開發於 v24）
- **Web 框架**：Express 4
- **資料庫**：better-sqlite3（SQLite 單檔，WAL 模式）
- **認證**：JSON Web Token（HS256）+ bcrypt
- **樣板**：EJS 伺服器渲染
- **樣式**：Tailwind CSS v4（`@tailwindcss/cli`）
- **API 文件**：swagger-jsdoc（從路由 JSDoc 產生 OpenAPI）
- **測試**：Vitest + Supertest

## 快速開始

```bash
npm install                       # 安裝依賴
cp .env.example .env               # 建立環境變數檔，並填入 JWT_SECRET
npm start                          # 建置 CSS 並啟動伺服器
```

啟動後預設服務於 http://localhost:3001 。首次啟動會自動建立資料表、管理員帳號與商品 seed 資料於 `database.sqlite`。

> `JWT_SECRET` 未設定時伺服器會立即結束並回報錯誤——務必在 `.env` 填入。

## 常用指令

| 指令 | 說明 |
|------|------|
| `npm start` | 建置 CSS 後啟動伺服器 |
| `npm run dev:server` | 僅啟動伺服器（不建置 CSS） |
| `npm run dev:css` | 監看模式建置 Tailwind CSS |
| `npm run css:build` | 一次性建置並壓縮 CSS |
| `npm run openapi` | 產生 `openapi.json` |
| `npm test` | 執行全部測試 |

## 文件索引

| 文件 | 內容 |
|------|------|
| `docs/ARCHITECTURE.md` | 架構、啟動流程、路由總覽、資料庫 schema |
| `docs/DEVELOPMENT.md` | 開發規範、新增功能步驟、環境變數、計畫歸檔流程 |
| `docs/FEATURES.md` | 各 API 功能行為、請求 / 回應、錯誤情境 |
| `docs/TESTING.md` | 測試規範與已知陷阱 |
| `docs/CHANGELOG.md` | 更新日誌 |

## 預設帳號

首次啟動會 seed 一組管理員帳號（帳密由 `.env` 的 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 決定，預設見 `.env.example`）。
