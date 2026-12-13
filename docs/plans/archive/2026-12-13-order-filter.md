# 我的訂單篩選與分頁（Issue #4）

## 範圍
`GET /api/orders` 支援 `status`、`page`、`limit`，回應加上 `pagination`。

## 做法
- `orderService.listOrdersForUser(userId, { status, page, limit })` 回傳 `{ orders, total }`；以 `created_at DESC, rowid DESC` 排序，同一秒建立的訂單順序固定。
- 路由驗證參數：未提供時用預設值；提供但不合法（含空字串、重複參數、過大的 `page`）回 400 `VALIDATION_ERROR`。
- `limit` 超過 50 以 50 計。
- 前端訂單頁逐頁取完全部訂單，維持原本「列出所有訂單」的行為。

## 不做
後台訂單列表、日期與關鍵字搜尋、前端篩選與分頁 UI。
