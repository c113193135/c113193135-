# 台股研究儀表板

互動式台股金融分析 Web App（繁體中文台灣用語），以 React 19、TypeScript、Vite、Tailwind CSS v4 與 Recharts 建立。專案提供多標的比較、日期篩選、CSV 上傳與嚴格驗證、金融指標純函式計算、互動式圖表、規則式文字解讀與可執行自動測試面板，**僅供金融資料分析教學與研究用途，不含自動交易或投資買賣指令**。

---

## 1. 執行方式

### 環境需求
- Node.js 18+（建議 20 LTS 或更新版本）
- npm（隨 Node.js 附帶）

### 安裝與啟動
```bash
npm install
npm run dev
```
啟動後預設於 `http://localhost:3000` 開啟。

### 常用指令
```bash
# 執行 TypeScript 型別檢查
npm run lint

# 建置正式環境靜態檔案（輸出至 dist/）
npm run build

# 預覽正式建置結果
npm run preview
```

### 主要專案結構
```text
src/
├── App.tsx                       # 主頁面狀態、模式切換、競態防護與非同步清理
├── data/
│   └── syntheticStocks.ts        # 固定種子合成資料（Seed #20260401）與分析整合
├── utils/
│   ├── financialMetrics.ts       # 可測試的純金融指標與共同交易日對齊函式
│   ├── csvParser.ts              # RFC 4180 CSV 解析、欄位與格式嚴格驗證、示範檔產生
│   └── formatters.ts             # 台股紅漲綠跌格式化與 CSV 匯出（含公式注入防護）
├── tests/
│   └── verificationSuite.ts      # 20 項固定測試案例與回歸測試套件
└── components/
    ├── ControlPanel.tsx          # 股票多選、日期區間、分析與重設控制
    ├── DataModePanel.tsx         # 模擬資料 / CSV / 真實資料模式與 Colab 匯出教學
    ├── KpiSummaryStrip.tsx       # 四張摘要 KPI 卡片
    ├── PerformanceChart.tsx      # 標準化績效折線圖（起始值 = 100）
    ├── MovingAverageChart.tsx    # 個股收盤價與 SMA20 / SMA50 均線圖
    ├── RiskReturnChart.tsx       # 報酬與風險散佈比較圖
    ├── DrawdownChart.tsx         # 最大回撤時間序列圖（正值損失幅度 %）
    ├── RuleBasedInsights.tsx     # 規則式相對績效與風險解讀（無買賣建議）
    ├── ComparisonTable.tsx       # 可排序比較表與 CSV 匯出入口
    ├── MethodologySection.tsx    # 指標定義與資料限制說明
    ├── OpenSourcePage.tsx        # 開源資源與 yfinance 說明頁
    └── TestVerificationPanel.tsx # 視覺化自動測試與驗收面板
```

---

## 2. 資料模式

應用程式明確區分三種資料來源，**在 CSV 或真實資料模式下絕不會悄悄回退成模擬資料**：

| 模式 | 狀態與說明 |
| :--- | :--- |
| **模擬資料** | 預設開啟。使用固定種子（`Seed #20260401`）產生的合成台股交易日序列（`2024-01-02` ～ `2026-12-24`），包含 `2330.TW`、`2317.TW`、`0050.TW`，不含真實股利與分割事件。 |
| **CSV 上傳** | 支援多股票批次匯入，必要欄位為 `Date`、`Ticker`、`Close`（選填 `Open`、`High`、`Low`、`Volume`）。提供可下載示範檔（`台股示範匯入_Date_Ticker_Close.csv`）。價格是否經股利與分割調整預設標示為「未知」，可由使用者手動切換註記。 |
| **真實資料（yfinance）** | 目前執行環境未安裝 Python `yfinance` 套件且無即時行情後端 API，因此維持「未連線」狀態。畫面提供可在 Google Colab 執行的 Python 匯出程式碼，將下載結果存成 CSV 後匯入本儀表板。 |

### CSV 驗證規則
- 拒絕空檔案、僅含標題列、超過 **5 MB** 的檔案及包含二進位空字元（`\0`）的內容。
- 拒絕無效西曆日期（例如 `2026-02-30`）、非正數收盤價（`<= 0` 或非數字）及重複的 `(Date, Ticker)` 組合。
- 若有提供選填 `Volume` 欄位，必須為大於或等於 `0` 的數值。

---

## 3. 金融分析計算公式

所有指標均拆分為純函式（位於 `src/utils/financialMetrics.ts`），並以台股習慣顯示（紅漲綠跌，搭配 ▲／▼ 符號）：

1. **共同有效交易日對齊**：多檔股票比較時取共同有效的交易日交集，不進行前值填補或插補造假。
2. **標準化績效序列**：以區間首日收盤價為基準 $100$：
   $$\text{Index}_t = \frac{P_t}{P_0} \times 100$$
3. **累積報酬率（%）**：$\frac{P_{\text{end}} - P_0}{P_0} \times 100$（至少需 2 個交易日，否則顯示「不適用」）。
4. **年化報酬率（CAGR，%）**：$(1 + R_{\text{cum}})^{\frac{252}{n-1}} - 1$；若極端短區間造成數值溢位（非有限值），回傳 `null`（顯示「不適用」）。
5. **簡單移動平均線（SMA20／SMA50）**：分別取前 20 日與前 50 日收盤價算術平均；資料不足期間嚴格回傳 `null`。
6. **年化波動率（%）**：日簡單報酬率之**樣本標準差**（分母 $n-1$）乘上 $\sqrt{252} \times 100\%$（至少需 3 個交易日／2 筆日報酬，否則顯示「不適用」）。
7. **最大回撤（Max Drawdown，%）**：相對歷史累積高點的最大跌幅，以**正的損失幅度**呈現：
   $$\text{MDD} = \max_t \left(\frac{\max_{s \le t} P_s - P_t}{\max_{s \le t} P_s}\right) \times 100\%$$
8. **夏普值（Sharpe Ratio）**：$(\text{年化報酬率} - 1.50\%) \div \text{年化波動率}$（無風險利率預設參考台灣一年期定存 `1.50%`；波動率不足或為 `0` 時顯示「不適用」）。

---

## 4. 測試方式

### 介面測試面板
於應用程式內切換至「**測試面板**」，系統會在頁面載入時即時執行真實的計算函式與 CSV 驗證器（也可點擊「執行自動測試」重新執行，或「重設為未執行」），逐筆呈現輸入摘要、預期值、實際計算值與 `PASS` / `FAIL` / `未執行` 狀態。

### 命令列執行（CLI）
```bash
npx tsx -e "import { runVerificationSuite } from './src/tests/verificationSuite.ts'; const s = runVerificationSuite(); console.log('PASSED:', s.passed, 'FAILED:', s.failed, 'NOT_RUN:', s.notRun, 'MS:', s.totalDurationMs); if (s.failed > 0 || s.notRun > 0) process.exit(1);"
```

目前已涵蓋 **20 項固定測試案例**：
- **指標公式（T01–T07）**：價格 `[100, 120, 90, 108]` 的累積報酬率 `8.00%`、最大回撤 `25.00%`、標準化序列 `[100, 120, 90, 108]`、每日回撤序列 `[0%, 0%, 25%, 10%]`；連續價格 `1..50` 的第 20 日 `SMA20 = 10.5`、第 50 日 `SMA50 = 25.5`；樣本標準差年化波動率。
- **CSV 驗證與安全性（T08–T12、T17–T19）**：空檔案、僅標題列、無效價格、無效西曆日期、重複 `(Date, Ticker)`、匯出 CSV 公式注入防護（保留負數）、二進位空字元 `\0` 攔截、負數 `Volume` 攔截。
- **邊界與對齊（T13–T16、T20）**：SMA 前期 `null`、2 個交易日資料不足顯示不適用、日期篩選與共同交易日交集對齊、不同期間連動重算、極端短區間年化報酬率溢位防護。

---

## 5. 授權與開源資源來源

- **核心前端套件**：React（MIT）、Vite（MIT）、TypeScript（Apache-2.0）、Tailwind CSS（MIT）、Recharts（MIT）、Lucide Icons（ISC）。
- **外部開源參考 — `ranaroussi/yfinance`**：
  - GitHub：<https://github.com/ranaroussi/yfinance>
  - 官方文件：<https://ranaroussi.github.io/yfinance/>
  - 授權條款：**Apache License 2.0**
  - 使用限制提醒：`yfinance` 為 Python 套件，並非瀏覽器 JavaScript 套件，且透過非官方方式取得 Yahoo! Finance 資料，僅適合研究與教學用途；實際使用須留意速率限制、資料延遲、欄位變動與服務條款風險。本專案並未將 `yfinance` 內嵌於瀏覽器端，也未虛構連線 API。

---

## 6. 安全性與目前限制

- **金鑰與交易安全**：前端不包含任何 API 金鑰、私密憑證或外部下單功能；無自動交易邏輯。
- **匯出與匯入防護**：匯出 CSV 會針對非純數字且以公式符號開頭的文字進行跳脫，避免試算表公式注入；匯入限制 5 MB 並擋下二進位異常內容。
- **已知限制**：
  1. 本環境未安裝 Python `yfinance`，無即時後端報價連線。
  2. 上傳的 CSV 檔案預設無法自動判定是否含除權息與分割調整，需由使用者自行標註。
  3. 本 App 產出之解讀文字為規則式統計描述，不構成投資建議。

---

## 7. GitHub 交付步驟

### 方式一：透過 AI Studio 內建 GitHub 面板同步（建議）
1. 點擊對話視窗中顯示的 **GitHub** 操作按鈕開啟整合面板。
2. 依畫面引導完成 GitHub 帳號授權。
3. 選擇或建立你自己的 Repository 與目標分支。
4. 使用建議的提交訊息執行推送：
   ```text
   feat: build interactive stock analysis dashboard
   ```

### 方式二：下載原始碼後手動使用 Git 推送
若改以本機手動推送，請先下載專案原始碼並解壓縮至本機資料夾，再於終端機執行：
```bash
git init
git add .
git commit -m "feat: build interactive stock analysis dashboard"
git branch -M main
git remote add origin https://github.com/<你的帳號>/<你的Repository>.git
git push -u origin main
```

---

## 8. 驗收清單

| 項目 | 狀態 | 說明 |
| :--- | :--- | :--- |
| **選股（多選與全選）** | 部分已驗證（程式邏輯／建置）· 待實機點擊 | 已實作多選、全選、至少保留一檔檢查與個股切換連動；尚未於真實瀏覽器手動逐一點擊截圖驗收。 |
| **日期篩選與預設區間** | 已驗證（單元測試與建置） | `T15`、`T16` 已驗證交集對齊與不同區間重算（3M vs 1Y）；瀏覽器原生 `date` 選擇器外觀待實機確認。 |
| **CSV 上傳與驗證** | 已驗證（自動化測試） | `T08`～`T12`、`T18`、`T19` 已驗證拒絕空檔、無效日期、非正價格、重複組合、空字元與負成交量；實際拖拉／選檔操作待手動測試。 |
| **互動圖表（4 張）** | 部分已驗證（型別與建置）· 待視覺驗收 | 標準化績效、價格均線、報酬風險散佈、回撤圖與規則式解讀已通過建置與型別檢查；滑鼠提示與手機捲動效果尚未截圖實測。 |
| **測試面板** | 已驗證（CLI 20/20 PASS） | `verificationSuite.ts` 經 `npx tsx` 實測 **20 PASS / 0 FAIL / 0 未執行**；介面互動按鈕已編譯通過，待實機點擊確認。 |
| **匯出（比較表 CSV／示範 CSV）** | 部分已驗證（公式防護測試與建置） | `T17` 已驗證匯出欄位公式注入防護與負數保留；實際觸發瀏覽器下載檔名與 Excel 開啟顯示待實機確認。 |
| **README 與交付說明** | 已驗證 | 已建立根目錄 `README.md`，涵蓋用途、執行方式、資料模式、公式、授權來源、測試方式、限制與 GitHub 交付步驟。 |
| **GitHub 推送與部署** | 未執行 | 須由使用者親自完成授權、選擇 Repository 並推送（建議提交訊息：`feat: build interactive stock analysis dashboard`）。 |
