# cycle-private 專案規則

此為獨立的 GitHub Pages Web App。先讀全域指示指定的共用庫，或相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文（台灣）溝通。

- 每次施工先依共用開工流程檢查規範更新，再按固定順序讀本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先讀完第一、二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。
- 編輯、測試與發布前依 `../webapp-kit/tools/lock.mjs` 取得專案鎖，完成後務必釋放。
- 開發與預覽：`node tools/prepare-preview.mjs` → `node --test tools/verify.mjs` → `node tools/preview.mjs`。
- 發布：`node tools/publish.mjs`（沿用已預覽版號，不重複加號）；同步公開清單 `webApps` 時需一次取得 `cycle-private,webApps` 鎖。

## 本專案特有需求與例外

- **Beta 標記**：首發採 `v001 · Beta`（僅顯示於頁首 `#version` 與公開清單 `data-beta` 標籤，`version.js` 嚴格保持 `const RELEASE = 'v001';`）。
- **零雲端與資料安全**：`app.js` 嚴格僅用 `localStorage.getItem/setItem/removeItem`（相容 `tools/history.mjs` 隔離檢查），零外部 CDN、零上傳；加密備份採 Web Crypto AES-256-GCM + PBKDF2-SHA256。
- **R042 單檔保留清單連結**：`tools/verify.mjs` 與 `tools/history.mjs` 僅放行 `href="https://peterkuo.github.io/webApps/"`，其餘外部 `href=`/`src=` 一律禁止。
- **R053 分享歸類**：純個人私密即時工具，分享按鈕位於「？」說明頁頂端，絕不夾帶個人資料。
- **18 語系狀態**：`en`、`zh-TW`、`zh-CN`、`ja`、`ko` 全欄位在地化，其餘 13 語系核心導航／按鈕／說明已翻譯並以英文補齊次要詞彙（`tools/directory-names.json` 18 語系全齊）；日後轉正可再精修次要 13 語系的症狀／備份長句。
