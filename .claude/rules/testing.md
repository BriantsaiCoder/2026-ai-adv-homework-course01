---
paths:
  - "tests/**"
  - "vitest.config.js"
---

# 測試規則

本專案用 **Vitest + Supertest**，對 Express app 做 API 層整合測試。

## 結構

- 測試檔在 `tests/`，命名 `<module>.test.js`
- `tests/setup.js` 提供共用 helper：`getAdminToken()`、`registerUser()`、匯出 `app` / `request`
- `describe` 為被測模組，`it` 用自然語言描述行為
- 遵循 AAA：Arrange（建資料 / 取 token）→ Act（發請求）→ Assert（驗 status + 回應信封）

## 執行順序（重要）

- `vitest.config.js` 設 `fileParallelism: false` 並明確指定檔案順序
- 原因：所有測試共用同一個 `database.sqlite`，平行或亂序會互相污染狀態
- 新增測試檔時，必須把它加進 `vitest.config.js` 的 `sequence.files` 清單，否則不會被執行
- 測試內自建唯一資料（`registerUser` 用時間戳 + 亂數產生 email），不假設資料表為空

## 斷言重點

- 驗 HTTP `status`
- 驗回應信封三鍵：成功 `error` 為 `null`、失敗 `data` 為 `null` 且 `error` 非空
- 驗 `data` 內的關鍵欄位

## 執行

- 全部測試：`npm test`（等同 `vitest run`）
- 測試環境 `NODE_ENV=test` 時 bcrypt salt rounds 降為 1，加速登入 / 註冊測試

## 新增測試流程

1. 先寫失敗的測試（Red）
2. 最小實作讓測試通過（Green）
3. 重構並保持測試通過（Refactor）
4. 把新測試檔加入 `vitest.config.js` 的 `sequence.files`
5. Commit：`test(<module>): 新增 xxx 測試`
