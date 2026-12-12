# AI Review：訂單、付款、運費、購物車

- 日期：2026-12-12
- 基準：`main` @ `9af6f29`，比對起點為起始 commit `716e4e6`
- 方式：`security-reviewer`、`code-reviewer` 靜態審查，`test-runner` 執行測試；主要問題另以記憶體 SQLite 重現
- 狀態：**已修復 1–7、10、11、13；8、9、12 未修改**（見下方「修復狀態」）。以下「結論」之後的內容是修復前的審查紀錄

## 修復狀態

修復後 `test:unit` 86 項、`test:integration` 10 項全部通過，沒有略過。`test:e2e` 與 `test:acceptance` 未執行。

| # | 狀態 | 作法 |
|---|---|---|
| 1 | 已修 | `findOrderForUser()` |
| 2 | 已修 | `parsePositiveInteger()`；開發資料庫沒有非整數資料。DB 約束未加（需 migration） |
| 3 | 已修 | 改回 `>=`，恢復被跳過與放寬的測試 |
| 4 | 已修 | 驗章改為必要條件 |
| 5、10 | 已修 | production 啟動檢查（`src/utils/config.js`） |
| 6 | 已修 | `src/middleware/failureLimiter.js`；`register` 的 409 仍會透露 Email 是否存在 |
| 7 | 已修 | 角色讀自資料庫 |
| 8 | 未改 | `docs/ARCHITECTURE.md` 明訂付款表單頁不需登入 |
| 9 | 未改 | 依賴尚未實作的取消訂單功能 |
| 11 | 已修 | 長度上限 50 / 254 / 200 |
| 12 | 未改 | `docs/FEATURES.md` 說明本地端不會呼叫 `ReturnURL` |
| 13 | 已修 | 依位元組截斷名稱 |

「缺少的測試」僅補上與本次修復相關的部分。`tests/acceptance/helpers.js` 的改動仍待向助教確認。

## 結論

測試全部通過，但有 4 個由重構引入的行為退步，其中 3 個高風險，修好前不應上線。現有測試沒抓到它們：其中一個的測試被 `it.skip`，其餘沒有對應案例。

| # | 嚴重度 | 問題 | 位置 | 引入 commit | 驗證 |
|---|---|---|---|---|---|
| 1 | 高 | 會員可讀取他人訂單 | `src/routes/orderRoutes.js:351` | `7a79be5` | 已重現 |
| 2 | 高 | 購物車可改成小數數量，能以低價下單 | `src/routes/cartRoutes.js:296` | `58f9a62` | 已重現 |
| 3 | 高 | 小計剛好 1,500 元仍收基本運費 | `src/utils/shipping.js:40` | `58f9a62` | 已重現 |
| 4 | 中 | 綠界回應缺 `CheckMacValue` 時略過驗章 | `src/services/paymentService.js:15` | `128ba4d` | 已重現 |

## 測試結果

| 指令 | 通過 | 失敗 | 略過 |
|---|---|---|---|
| `npm run test:unit` | 54 | 0 | 1 |
| `npm run test:integration` | 10 | 0 | 0 |

`test:e2e` 與 `test:acceptance` 未執行。

## 高

### 1. 會員可讀取他人訂單（IDOR）

- **位置**：`src/routes/orderRoutes.js:350-364`
- **問題**：`GET /api/orders/:id` 的查詢由 `WHERE id = ? AND user_id = ?` 改成 `findOrderById()`，擁有者條件消失。違反 `docs/FEATURES.md`（他人訂單應回 404）。
- **重現**：會員 B 讀會員 A 的訂單，回 200，內容含收件人 Email（實際回應還包含姓名、地址、品項與金額）。訂單 ID 是 UUID，需從網址、截圖或日誌外流取得。
- **建議修法**：改用 `findOrderForUser(req.params.id, req.user.userId)`，並補「他人訂單回 404」測試。

### 2. 購物車 `PATCH` 的數量驗證被放寬

- **位置**：`src/routes/cartRoutes.js:296-315`
- **問題**：原本要求正整數，現在只做 `Number()` 與 `isNaN` 檢查。SQLite 的 `CHECK(quantity > 0)` 擋不住正小數。
- **重現**：

  | `quantity` | 結果 | 應為 |
  |---|---|---|
  | `0`、`-1` | 500 `INTERNAL_ERROR` | 400 |
  | `1.5` | 200 | 400 |
  | `1/750`（商品單價 750） | 200，接著建單成功，小計 1 元、總額 121 元 | 400 |

  建單後商品庫存變成非整數（97.99866…）。
- **建議修法**：比照 `POST` 使用 `parsePositiveInteger()`，不合法回 400；修完後檢查既有 `cart_items`、`order_items`、`products.stock` 是否已有非整數資料。DB 層可加 `typeof(quantity) = 'integer'` 約束（既有資料庫需 migration）。

### 3. 免運門檻由 `>=` 改成 `>`

- **位置**：`src/utils/shipping.js:40`
- **問題**：違反 `docs/FEATURES.md`「滿 1,500 元免基本運費」。前端 `public/js/pages/checkout.js:28`、`views/pages/cart.ejs:17` 仍用 `>=` 的邏輯，畫面與實際收費不一致。
- **重現**：750 元商品買 2 件宅配，`shipping_fee = 120`、總額 1,620；畫面顯示免運、總額 1,500。超商取貨多收 60 元。
- **連帶影響**：實作優惠碼後，`tests/acceptance/coupon.test.js` 的「折扣後剛好 1,500 元免運」案例會失敗。
- **建議修法**：改回 `>=`，移除 `tests/shipping.test.js:29` 的 `.skip`，附加費免運案例改回小計 1,500、總額 1,950。

## 中

### 4. 綠界回應缺 `CheckMacValue` 時略過驗章

- **位置**：`src/services/paymentService.js:15`
- **問題**：條件為 `tradeInfo.CheckMacValue && !verify...`，沒帶簽章就放行。重構前驗章是必要條件。
- **重現**：`isTradePaid()` 對「`TradeStatus=1`、訂單編號與金額相符、無簽章」的回應回傳 `true`。
- **攻擊條件**：需能控制綠界查詢的回應（中間人、被竄改的代理或 DNS、錯誤設定的端點），一般會員無法直接觸發。`code-reviewer` 評為高，`security-reviewer` 評為中，本文件採中。
- **建議修法**：移除 `tradeInfo.CheckMacValue &&`，並在 integration 測試的偽造回應加入「無簽章」案例。

### 5. 預設帳密與密鑰可讓部署被接管

- **位置**：`src/database.js`（`seedAdminUser`）、`.env.example`、`server.js:6`
- **問題**：未設 `ADMIN_PASSWORD` 時用原始碼內的預設值建立管理員；`JWT_SECRET` 只檢查非空，沿用範例佔位字串也能啟動，之後可自簽 `role: admin` 的 Token。
- **成立條件**：取決於實際部署的環境變數（本次未讀 `.env`）。
- **建議修法**：非測試環境缺值或沿用範例值時拒絕啟動，`JWT_SECRET` 要求最小長度。

## 低

| # | 問題 | 位置 | 建議修法 |
|---|---|---|---|
| 6 | 登入與註冊無速率限制，`register` 的 409 可探測 Email | `src/routes/authRoutes.js` | 對 `/api/auth/*` 加速率限制 |
| 7 | 管理員角色只看 Token，降權後最多 7 天仍有效 | `src/middleware/authMiddleware.js` | 角色改讀 DB |
| 8 | 付款頁不需登入，知道訂單 UUID 即可看品項與金額 | `src/routes/pageRoutes.js:61-72` | 簽發短效付款票證，或在文件明訂「連結即憑證」 |
| 9 | 未付款訂單永久占用庫存，可被用來清空庫存 | `src/services/orderService.js` | 逾期取消並回補，限制單一會員 pending 數 |
| 10 | 綠界金鑰有寫死的後備值 | `src/utils/ecpay.js:3-8` | production 缺值時拒絕啟動 |
| 11 | 收件欄位與姓名沒有長度上限 | `orderRoutes.js`、`authRoutes.js` | 限制長度 |
| 12 | `ReturnURL` 指向不存在的 `/ecpay/notify`，付款狀態只能靠 `check-payment` 更新 | `src/utils/ecpay.js:114` | 補路由，或在文件說明 |
| 13 | 第一個品項名稱超過 400 bytes 時，`ItemName` 只剩 `#...` | `src/utils/ecpay.js:87-96` | 依位元組截斷名稱 |

## 測試完整性

**有跳過、有放寬，沒有發現測試檔或案例被刪除。** 兩項都在 `58f9a62`，與問題 3 同一個 commit。

- **跳過**：`tests/shipping.test.js:29` `it.skip('商品小計 1,500 元時免基本運費')`。`tests/` 內沒有其他 `.skip`、`.todo`、`.only`。
- **放寬**：「免運仍收附加費」案例的小計由 1,500 改為 2,000（總額 1,950 改 2,450），避開出錯的邊界。
- **設定檔**：`vitest*.config.js`、`playwright.config.js`、`package.json` 的 `scripts`、CI 沒有造成測試漏跑的變更。
- **待確認**：`tests/acceptance/helpers.js:6` 在 `9af6f29` 改用 `../setup/testServer`。`docs/TESTING.md` 規定此目錄不得修改。該變更只換測試伺服器的取得方式（修 macOS 隨機失敗），斷言未變，需向助教確認是否接受。

### 缺少的測試

| 檔案 | 應補案例 |
|---|---|
| `tests/orders.test.js` | 他人訂單 GET、pay、check-payment 回 404；輸入驗證回 400；經 API 建立小計 1,500 元訂單時運費為 0 |
| `tests/cart.test.js` | `PATCH` 的 `0`、`-1`、`1.5`、`""`、`null`；超過庫存；操作他人品項回 404 |
| `tests/integration/order-checkout.integration.test.js` | 缺 `CheckMacValue`、`MerchantTradeNo` 不符維持 pending；客戶端自帶金額被忽略 |
| `tests/auth.test.js`、`tests/cart.test.js` | 過期或偽造 Token 回 401 |
| `tests/adminOrders.test.js` | 訂單詳情的 401、403；狀態篩選需斷言結果非空 |

## 待確認

- Email 正規表示式（`authRoutes.js`、`orderRoutes.js`）對超長輸入可能有平方回溯，未實測耗時；先限長 254 即可排除。
- 綠界正式回應是否一定帶 `CheckMacValue`：影響問題 4 改嚴後是否誤擋，需 staging 回應樣本（重構前是強制驗章）。
- `X-Session-Id` 接受任意字串：只有 ID 外流或客戶端用弱 ID 時可被接管，目前沒有外流管道的證據。

## 未實作功能（不列為缺陷）

| 功能 | 驗收測試 | 缺少 |
|---|---|---|
| 優惠碼 | `tests/acceptance/coupon.test.js` | `couponCode`、折扣欄位、以折扣後小計判斷免運 |
| 取消訂單 | `tests/acceptance/cancel-order.test.js` | `POST /api/orders/:id/cancel`、`cancelled` 狀態、庫存回補 |
| 訂單篩選分頁 | `tests/acceptance/order-filter.test.js` | `status`、`page`、`limit`、`pagination` |

實作取消訂單時注意：

- `orders.status` 的 `CHECK` 只允許 `pending`、`paid`、`failed`，既有資料庫需要 migration。
- 訂單頁會把非 `paid` 的新狀態顯示成付款失敗，需一併調整。
- `check-payment` 忽略 `markOrderPaid()` 的回傳值；查詢期間訂單若被取消，仍會回「付款成功」。

## 建議修復順序

1. 問題 1、2（資料外洩與低價下單）。
2. 問題 3，同時恢復被跳過與放寬的測試。
3. 問題 4。
4. 其餘項目依部署時程處理；問題 5 須在上線前完成。

每項先寫會失敗的測試，再修程式。
