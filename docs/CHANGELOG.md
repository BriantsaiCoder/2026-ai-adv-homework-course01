# 更新日誌

本檔記錄專案的重要變更。格式參考 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.1.0/)。

## [Unreleased]

### 新增
- 建立 AI 輔助開發文件：`CLAUDE.md`、`docs/`（ARCHITECTURE / DEVELOPMENT / FEATURES / TESTING）、`.claude/` 規則與自動化設定
- 串接綠界 ECPay 全方位金流 AIO（信用卡），零新依賴：
  - `POST /api/orders/:id/payment` 發起付款，回傳綠界結帳 `action` 與 `params`（含 `CheckMacValue`）
  - `POST /api/orders/:id/payment/verify` 主動查詢綠界 `QueryTradeInfo/V5` 並驗證 `CheckMacValue` 後更新訂單狀態
  - `POST /api/ecpay/notify` 綠界 ReturnURL 處理器（本地端無法接收，保留供未來部署）
  - `orders` 表新增 `merchant_trade_no` / `ecpay_trade_no` / `payment_type` / `paid_at` 欄位（含冪等 `ALTER TABLE` migration）

### 變更
- 付款結果改由本地端主動查詢綠界驗證，不依賴 Server Notify callback

### 移除
- 移除模擬付款端點 `PATCH /api/orders/:id/pay`

## [1.0.0] - 2026-05-16

### 新增
- 使用者註冊 / 登入 / 個人資料查詢（JWT + bcrypt）
- 商品瀏覽：列表（分頁）與詳情
- 購物車：支援登入使用者與訪客 session（dualAuth）
- 訂單：建立（含庫存檢查與 transaction）、查詢、模擬付款
- 管理後台：商品 CRUD、訂單查詢（admin 角色限定）
- EJS 伺服器渲染前台與後台頁面（Tailwind CSS v4）
- swagger-jsdoc 產生 OpenAPI 文件
- Vitest + Supertest 測試套件
