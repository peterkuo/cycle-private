# cycle-private 素材與授權

起始架構、共用離線打包與更新邏輯來自本機 `webapp-kit` 範本，保留既有 MIT 授權與聲明。圖示（`icons/app-180.png`、`app-192.png`、`app-512.png`）由本專案 `tools/icons.mjs` 原創程式繪製，介面使用系統字型，零外部字型、零 CDN 執行期依賴。TaiOne 僅作個人筆名，商標已查核過，不再重複查核。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| `webapp-kit` 範本（`sw.js`、`download.js`、`versions.js`、`tools/*`） | TaiOne / MIT License | 保留授權聲明即可修改再散布 | `LICENSE`（2026-12-25） |
| `index.html`、`style.css`、`app.js`、`locales.js`、`site.js` | TaiOne / MIT License（本專案原創） | 保留授權聲明 | `LICENSE`（2026-12-25） |
| `icons/app-180.png`、`app-192.png`、`app-512.png` | TaiOne / MIT License（`tools/icons.mjs` 程式原創） | 保留授權聲明 | `tools/icons.mjs`（2026-12-25） |

## 隱私與密碼學說明

- 本工具所有資料 100% 存於使用者瀏覽器本機 `localStorage`（鍵值：`cycle-private:data`、`cycle-private:lang`、`cycle-private:pin`、`cycle-private:meta`）。
- 加密 JSON 備份採用瀏覽器原生 Web Crypto API（`PBKDF2-SHA256` 150,000 次 + `AES-256-GCM`），未引入第三方密碼學套件。
- 本機 PIN 鎖以隨機 16-byte salt 加 `SHA-256` 雜湊儲存，屬視覺防窺保護，非抵禦高權限本機攻擊。

## 瀏覽統計（2026-12-25）

正式站 `https://peterkuo.github.io/cycle-private/` 以 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計線上頁面瀏覽，固定路徑 `/cycle-private/`，不傳送網址參數、片段或任何輸入資料。本機、預覽、`file://` 與離線下載版不啟用。

## 歷史版本

首發 `v001 · Beta`，`history/index.json` 為 `[]`。後續封存皆核對原版 `LICENSE`、單檔隔離與無網路依賴。
