# 結帳優惠碼（Issue #1）

## 範圍

依 Issue #1：`POST /api/orders` 接受選填的 `couponCode`，訂單記錄 `coupon_code` 與 `discount`。
不含後台優惠碼管理、使用次數限制、前端輸入欄位。

## 設計

- `src/utils/coupon.js`：規則表與 `applyCoupon(code, subtotal)`，不依賴 Express 或資料庫。
- `src/utils/shipping.js`：`calculateShipping` 新增 `discount`（預設 0），免運以 `subtotal - discount` 判斷，`totalAmount = subtotal - discount + shippingFee`。
- `src/database.js`：`orders` 新增 `discount INTEGER NOT NULL DEFAULT 0`、`coupon_code TEXT`，舊資料庫以 `ALTER TABLE` 補欄位。
- `src/routes/orderRoutes.js`：建單前驗證優惠碼，不合法回 400 `INVALID_COUPON`，不寫入任何資料。
- 訂單詳情頁與後台訂單詳情：有折扣時顯示折抵金額，讓明細加總一致。
- `couponCode` 未傳、`null` 或空字串視為未使用；非字串回 400。

## 驗證

`npm run test:unit`、`npm run test:integration`、`npm run test:acceptance -- coupon`
