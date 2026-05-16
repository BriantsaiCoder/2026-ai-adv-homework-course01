# 花卉電商網站後端（backend-project）

## 專案概述

花卉電商網站的後端服務 — Express 4 REST API + EJS 伺服器渲染頁面，採 better-sqlite3 單檔資料庫、JWT 認證，前端為原生 JavaScript + Tailwind CSS v4。

## 常用指令

| 指令 | 說明 |
|------|------|
| `npm install` | 安裝依賴 |
| `npm start` | 建置 CSS 後啟動伺服器（port 3001） |
| `npm run dev:server` | 僅啟動伺服器（不建置 CSS） |
| `npm run dev:css` | 監看模式建置 Tailwind CSS |
| `npm run css:build` | 一次性建置並壓縮 CSS |
| `npm run openapi` | 從路由 JSDoc 產生 `openapi.json` |
| `npm test` | 執行全部測試（Vitest） |

## 關鍵規則

- 所有 API 回應用統一信封 `{ data, error, message }`——成功與失敗皆三鍵齊備（見 `.claude/rules/api-design.md`）
- 資料庫一律用 better-sqlite3 prepared statement；同步 API 不加 `await`；多步寫入包 `db.transaction(...)`
- Secrets 走環境變數；`JWT_SECRET` 未設定時伺服器會直接結束程序
- token 不得寫入新的 `localStorage` / `sessionStorage` 位置
- 改動 API 端點後執行 `npm run openapi` 並同步 `docs/ARCHITECTURE.md` 路由表與 `docs/FEATURES.md`
- 新增測試檔必須加入 `vitest.config.js` 的 `sequence.files`，否則不會被執行
- 功能開發於 `docs/plans/` 記錄計畫；完成後移至 `docs/plans/archive/`

## 文件索引

- `README.md` — 快速開始與技術棧
- `docs/ARCHITECTURE.md` — 架構、啟動流程、路由總覽、資料庫 schema
- `docs/DEVELOPMENT.md` — 開發規範、新增功能步驟、環境變數、計畫歸檔流程
- `docs/FEATURES.md` — 各 API 功能行為、請求 / 回應、錯誤情境
- `docs/TESTING.md` — 測試規範與已知陷阱
- `docs/CHANGELOG.md` — 更新日誌

## 規則與自動化

- `.claude/rules/` — path-scoped 規則（api-design / db-access / frontend / testing）與全域規則（git-commit / security）
- `.claude/agents/` — code-reviewer / security-auditor / debug-expert / test-runner
- `.claude/hooks/` — protect-files（擋敏感檔）、auto-api-docs（路由變更後重產 OpenAPI）、run-tests（編輯後跑對應測試）、notify
