# cycle-private 專案交接

## 目標與使用情境
- 產品名稱：**Cycle Private（私密經期日曆）**，資料夾／儲存庫／Pages 路徑皆為 `cycle-private`。
- 100% 本機儲存、零雲端上傳的溫柔高質感經期與排卵預測日曆，現行正式版 **`v004`**（已於 `v002` 轉正並加入意見回饋連結，`v003` 完成 `docs/REVIEW.md` Top 3 與關鍵 Bug 修繕，`v004` 將分享複製降級的原生 `prompt()` 改為內嵌 `#copyDialog`）。
- 三大架構防呆：① 引導加入主畫面（PWA Standalone 繞過 iOS Safari 7 天清資料）與持久儲存提示；② 本機 Web Crypto `AES-256-GCM` 加密／明文 JSON 備份還原；③ 標準 RFC 5545 `.ics` 行事曆提醒匯出（預設中性低調標題）。另附可選本機 PIN 碼鎖（加鹽 SHA-256 雜湊）與二次確認一鍵銷毀資料。

## 使用者已確認的偏好、專案例外及原因
- 使用者當次明確全權授權一條龍實作、自動化驗收、本機 Git 提交、建立並推送 `peterkuo/cycle-private` 公開儲存庫、啟用 GitHub Pages、同步 Local 與 `webApps` 清單，並標記 `v001 · Beta`。
- `version.js` 嚴格保持 `const RELEASE = 'v001';`，`· Beta` 僅顯示於頁首 `#version` 與 `webApps` 的 `data-beta` 標籤。
- R042：`offline.html` 保留底部清單連結 `https://peterkuo.github.io/webApps/`；`tools/verify.mjs` 與 `tools/history.mjs` 僅放行此單一連結，其餘外部 `href=`/`src=` 一律禁止。
- R053：純個人私密工具，分享按鈕位於「？」說明頁頂端，絕不含個人紀錄。
- 醫學免責聲明明確告知推算僅供個人觀察，不可作為避孕或醫療診斷依據。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css` / `app.js`：主介面、溫柔無印玫瑰霧粉 RWD 排版（桌機雙欄、手機 Hero → 月曆 → 當日編輯 → 近期週期）與全部核心互動邏輯。
- `locales.js`：18 語系（`en`、`zh-TW`、`zh-CN`、`ja`、`ko` 完整在地化；其餘 13 語系核心導航／按鈕／說明已翻譯並以英文補齊次要詞彙）。
- `site.js` / `sw.js` / `download.js` / `versions.js`：`webapp-kit` 標準更新隔離（瀏覽器/清單自動查版、安裝版手動更新）、R037 `from=webApps`、GoatCounter `/cycle-private/`、`navigator.storage.persist()` 提示。
- `localStorage` 鍵值（全包 `try/catch`，僅用 `getItem`/`setItem`/`removeItem`）：`cycle-private:data`、`cycle-private:lang`、`cycle-private:pin`、`cycle-private:meta`。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/icons.mjs` 產生原創 PNG 圖示；`node tools/prepare-preview.mjs` 編版並輸出 `offline.html`。
- 授權與素材詳見 `docs/RIGHTS.md` 與 `LICENSE`（MIT, © 2026 TaiOne）。

## 本次更新的通用偏好與範本同步狀態
- 已依 `webapp-kit` 2026-12-25 最新範本建立並附帶 `docs/WEBAPP-RULES.md` 與 `.webapp-kit`。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- **GitHub 公開清單 `webApps`**：已登記並推送 **`v137`**（提交 `4055f517e71570d938651db9f3a321f890cef4c8`，`app75` / `summary75`，`timeTools` 分類，`data-version-file data-beta`，第 76 款公開工具；含 `about/cycle-private/index.html`、`about/zh-tw/cycle-private/index.html`、`about/cards/cycle-private.svg` 與 `sitemap.xml`，`webApps/tools/verify.mjs` 36/36 通過）。
- **Local 清單（`catalog.mjs` / `@catalog`）**：執行 `catalog.mjs --add` 時 `@catalog` 鎖正被其他程序 (`node 39668`) 持有逾 10 分鐘而等候逾時，尚未寫入 `catalog.local`；待 `@catalog` 釋放後補跑 `node C:\projects\webApp\webapp-kit\tools\catalog.mjs --add cycle-private "私密經期日曆"` 與 `--refresh`。
- **主站 `sitemap-sync`**：受限於本機當下無法直連 `peterkuo.github.io`（ISP/網路逾時），需待連線恢復後重跑 `node tools/publish.mjs`（於 `webApps`）補驗 Sitemap。

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node tools/publish.mjs
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/cycle-private`（public，`main` 分支，首發提交 `578771da18f77345f733ad6f3b3316cae37d6eb8`）
- Pages 來源：`main` / `/`（根目錄，deployment `8836192092` 狀態 `success`，build `built`）
- 正式網址：`https://peterkuo.github.io/cycle-private/`
- 註：因本機 `gh` OAuth token 未含 `workflow` scope，已依同批專案慣例移除 `.github/workflows/verify.yml`，本機驗證與 `tools/verify.mjs` 完整保留。

## 如何查核線上版本與本機待發布內容
- 查核 `git rev-parse HEAD` 與 `git ls-remote origin refs/heads/main`，並檢查 `https://peterkuo.github.io/cycle-private/version.js`。

## 統計、搜尋驗證及索引狀態
- GoatCounter：`https://taione.goatcounter.com/count` 固定路徑 `/cycle-private/`（僅正式站線上瀏覽觸發，排除本機、離線單檔與參數）。
- Google Search Console：未設定（需使用者另案確認）。

## 已測項目與結果、實機待測項目
- **`v004`（2026-12-27，Wave 3 底線修繕）**：
  - 將分享網址複製降級的原生 `prompt()` 改為內嵌 `#copyDialog`（R099/R143，保留 `#helpDialog` 為首位 `<dialog>`）。
  - 驗證結果：`node tools/prepare-preview.mjs`（`v004` + `offline.html` 重建）、`node --test tools/verify.mjs` **18/18 通過**、`stability-lint` **0 error / 7 warn**、`stability-smoke` **8/8 gates 通過**。
- **`v003`（2026-12-26，依 `docs/REVIEW.md` 修繕 Top 3 與關鍵 Bug）**：
  - 修正 `buildIcsContent()` 鬧鐘 `TRIGGER` 公式（提前 N 天早 9 點改為 `-P(N-1)DT15H`／`-PT15H`，不再算成前 N+1 天 15:00）。
  - 修正 `#markStartBtn` 絕不預寫未來日期（最多補填至今天為止，且不覆寫既有紀錄流量），並為 `#logTodayBtn` 補上 Toast Undo 復原鈕與就地 4 顆精簡流量快選（`#heroFlowRow`）。
  - Hero 卡片 80/20 瘦身：撤除 `.quick-tools` 三顆磚頭按鈕，將備份與 PIN 鎖統一收進「？」（`#helpDialog`），行事曆提醒改為無工程師腔輕量連結（`#openIcsBtn`）；`#lockNowBtn` 的 `🔒` Emoji 換為單色 inline SVG；同步更新 `README.md` 版號為 `v003`。
  - 手機單手體驗與互動聯動：`.chip-btn`、`.sm-btn`、`.text-danger-btn`、`.sm-icon` 全面拉高至 `44px`；手機點擊 `#calendarGrid` 自動平滑捲動並微光聚焦 `#dayEditor`；桌面 `#calendarGrid` 支援方向鍵操作；`.cycle-item` 改為可點擊跳轉月份；`#sampleBanner` 與 `#iosBanner` 互斥顯示。
  - PIN 鎖屏收斂：記錄實際 PIN 位數（4–6 碼），`#pinDots` 依實際位數渲染，滿位輸錯立即清空並顯示錯誤提示。
  - 驗證結果：`node tools/prepare-preview.mjs`（`v003` + `offline.html` 重建）、`node --test tools/verify.mjs` **18/18 通過**、`stability-lint` **0 error**、`stability-smoke` **5/5 gates 通過**。
- 實機待測：iOS Safari 加入主畫面後 7 天免清資料體驗、`.ics` 匯入 Apple/Google 日曆提醒時間確認、實機螢幕鍵盤捲動與 iPhone 頂端模糊區確認、後台 GoatCounter 入帳。

## 已知限制與下一步
- 次要 13 語系（除 `en`/`zh-TW`/`zh-CN`/`ja`/`ko` 外）之症狀與備份彈窗長句暫沿用英文，待轉正時補齊完整在地翻譯。
- 使用者試玩 `v001 · Beta` 後，依回饋微調介面或功能，轉正時移除 `· Beta` 與 `data-beta` 並升至 `v002`。
