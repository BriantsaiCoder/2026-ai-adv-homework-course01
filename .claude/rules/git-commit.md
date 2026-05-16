---
# 全域規則，無 paths
---

# Git Commit 規則

## Message 格式（Conventional Commits, zh-TW）

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

## Type 類型

| Type | 用途 | 範例 |
|------|------|------|
| `feat` | 新功能 | `feat(auth): 新增 JWT refresh token 機制` |
| `fix` | Bug 修復 | `fix(api): 修正訂單金額計算錯誤` |
| `chore` | 雜務（deps、config） | `chore(deps): 更新 better-sqlite3 至 12.x` |
| `refactor` | 重構（不改行為） | `refactor(order): 抽出建單共用邏輯` |
| `test` | 測試 | `test(order): 補建單邊界測試` |
| `docs` | 文件 | `docs(readme): 更新啟動指令` |
| `perf` | 效能優化 | `perf(query): 加 index 降低商品查詢時間` |
| `style` | 格式（不改邏輯） | `style: 格式化` |
| `build` | 建置系統 | `build: 升級 Tailwind CLI` |
| `ci` | CI 設定 | `ci: 新增 lint step` |

## Scope 慣例

- 模組名稱（`api`、`auth`、`product`、`cart`、`order`、`admin`）
- 跨模組變更省略 scope：`refactor: 統一回應信封 helper`

## Description 規則

- **zh-TW**，動詞開頭：新增 / 修正 / 更新 / 移除 / 重構 / 優化
- 30 字以內；詳細內容寫 body
- 不加句點，指令式語氣（「新增 xxx」不是「新增了 xxx」）

## Branch 命名

- `feat/` — 新功能；`fix/` — Bug 修復；`chore/` — 雜務；`refactor/` — 重構
- Kebab-case：`feat/order-payment`

## 禁止 commit

- `.env`、credentials、private key
- `node_modules/`、`dist/`、`public/css/output.css`
- `*.db`、`*.sqlite*`、`*.log`、`.DS_Store`
- `.claude/settings.local.json`

## Force push 政策

- `main` / `master`：**禁止 force push**
- 個人 feature branch：僅 `--force-with-lease`，不用 `--force`
