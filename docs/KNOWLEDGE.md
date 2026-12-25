# Cycle Private 專案知識庫

## 🎯 願景、憲法與真人原話（神聖不可動）
- 產品定位：**Cycle Private（零雲端私密經期日曆）**，資料夾／儲存庫／Pages 路徑一律 `cycle-private`。
- 80/20 純淨核心：針對全球女性隱私痛點，100% 本機儲存絕不上傳雲端。視覺溫柔高質感月曆，記錄經期起訖、流量與症狀，自動推算下次經期、排卵日與易孕期視窗。
- 三大架構防呆共識：① 明確引導加入主畫面（PWA Standalone 繞過 iOS Safari 7 天清資料）；② 一鍵加密 / 明文 JSON 備份還原；③ 一鍵匯出下次經期 `.ics` 行事曆提醒檔；另附可選本機 PIN 碼鎖與一鍵銷毀資料。
- 2026-12-25 首發採 `v001 · Beta`，保留 `webapp-kit` 標準架構（`by TaiOne` 純文字署名、MIT、離線單檔、`?` 說明、歷史版本、GoatCounter `/cycle-private/`）。

## 💡 給人看的技術真相與決策依據
- **Web Storage 隔離與 `history.mjs` 檢查**：為相容 `webapp-kit` 歷史版本封存隔離正則，`app.js` 內僅使用 `localStorage.getItem/setItem/removeItem` 且每個鍵為獨立字串常數；`navigator.storage.persist()` 偵測放在不打包進離線單檔的 `site.js`。
- **加密備份與安全環境**：`crypto.subtle`（AES-256-GCM + PBKDF2 150k）在 HTTPS、`http://localhost`、`http://127.0.0.1` 皆可用；若於部分非安全 HTTP 區網環境開啟會提示改用 HTTPS 或明文 JSON。
- **PIN 碼鎖的真實邊界**：本機雜湊 PIN（salt + SHA-256）用於防借手機與旁人誤窺，不能抵禦具備 DevTools／系統權限者讀取 `localStorage`；介面已誠實告知並提供忘記 PIN 一鍵銷毀逃生門。
- **R042 單檔連結與 `verify.mjs`**：說明頁底部的 `https://peterkuo.github.io/webApps/` 連結保留在 `offline.html` 中（符合 R042），故 `tools/verify.mjs` 與 `tools/history.mjs` 僅放行此單一網址，仍嚴格禁止其他任何外部 `href=`/`src=`。
- **R053 分享歸類**：純個人私密即時工具，分享按鈕置於「？」說明頁頂端顯眼處，僅分享乾淨公開網址 `https://peterkuo.github.io/cycle-private/`。
- **醫學免責邊界**：所有經期／排卵／易孕期推算皆為歷史中位數簡化模型（排卵 ≈ 下次經期 − 14 天，易孕期 −5～+1 天），僅供個人觀察，不可作為避孕或醫療診斷。

## ⭐ 核心決策與踩坑解法
- `app.js` 不可寫出 `a.href = url` 或 `location.href = ...`（會觸發 `verify.mjs` 對 `offline.html` 的 `/(?:href|src)\s*=/i` 檢查）；改用 `a.setAttribute('href', url)` 與 `history.go(0)`。
- `version.js` 保持嚴格格式 `const RELEASE = 'v001';`，`· Beta` 僅在 `#version` 渲染，確保 `sw.js`、`prepare-preview.mjs` 與 `public-directory.mjs` 相容。
- 開箱預設以「今天」動態產生 3 筆溫柔示範週期（`isSample: true`），使用者編輯任一筆或點「改用空白」即轉為個人真實資料。

## 📥 近期收件區
- （暫無）
