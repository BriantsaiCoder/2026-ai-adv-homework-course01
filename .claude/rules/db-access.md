---
paths:
  - "src/database.js"
  - "src/routes/**"
---

# 資料庫規則

本專案用 **better-sqlite3**（同步 API），單一資料庫檔 `database.sqlite`，啟用 WAL 模式與 `foreign_keys = ON`。

## 存取慣例

- 一律用 prepared statement：`db.prepare('... ?').get/all/run(...)`
- **禁字串拼接 SQL**；所有外部輸入走 `?` 參數綁定
- better-sqlite3 為同步 API——route handler 內**不要** `await` 資料庫呼叫
- 多步寫入（建單、扣庫存、清購物車）必須包在 `db.transaction(() => { ... })` 內，確保原子性（見 `orderRoutes.js` 建單流程）
- 查詢明確列欄位，避免 `SELECT *`（既有少數 `SELECT *` 為現況，新查詢請列欄位）

## Schema 變更

- Schema 定義在 `src/database.js` 的 `initializeDatabase()`，用 `CREATE TABLE IF NOT EXISTS`
- **本專案無 migration 系統**——改 schema 時直接改 `CREATE TABLE` 語句
- 既有開發資料庫不會自動套用新欄位；改 schema 後需刪除 `database.sqlite` 讓它重建，或手動下 `ALTER TABLE`
- 任何 schema 變更務必在 PR 描述註明「需重建本機 DB」

## 欄位慣例

- 主鍵 `id` 為 `TEXT`，值用 `uuidv4()` 產生
- 外鍵命名 `<resource>_id`，並宣告 `FOREIGN KEY (...) REFERENCES ...`
- 時間欄位 `created_at` / `updated_at`，型別 `TEXT`，預設 `datetime('now')`
- 金額用 `INTEGER`（單位：元），加 `CHECK` 約束（例：`price > 0`、`stock >= 0`）
- 列舉值用 `CHECK(col IN (...))`（例：`role`、`status`）

## Seed 資料

- 管理員帳號與商品 seed 在 `src/database.js`，僅當資料不存在時插入（idempotent）
- 測試環境（`NODE_ENV=test`）bcrypt salt rounds 降為 1 以加速
