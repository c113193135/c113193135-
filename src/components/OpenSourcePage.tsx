import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Server,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { SYNTHETIC_SEED } from '../data/syntheticStocks';

interface OpenSourcePageProps {
  onBackToDashboard: () => void;
}

type DataModeKey = 'simulated' | 'csv' | 'realtime';

interface DataModeInfo {
  key: DataModeKey;
  title: string;
  subtitle: string;
  statusLabel: string;
  statusTextClass: string;
  statusBorderClass: string;
  environment: string;
  reliability: string;
  corsAndRateLimit: string;
  licenseNote: string;
  description: string;
  nextStep: string;
  icon: typeof Database;
}

const DATA_MODES: DataModeInfo[] = [
  {
    key: 'simulated',
    title: '模擬資料',
    subtitle: '固定種子合成序列（Seed #20260401）',
    statusLabel: '目前啟用中',
    statusTextClass: 'text-blue-800',
    statusBorderClass: 'border-blue-300 bg-blue-50/40',
    environment: '純瀏覽器端（TypeScript）',
    reliability: '教學與介面測試專用（非真實市價）',
    corsAndRateLimit: '免網路請求、無 CORS 與限流問題',
    licenseNote: '本專案自建演算法，無外部授權限制',
    description:
      '採用 Mulberry32 固定種子與幾何布朗運動模型，於瀏覽器即時產生 2330.TW、2317.TW、0050.TW 三檔具連動性的模擬日線行情與成交量（張），確保重整後結果一致。',
    nextStep: '可直接切換至儀表板操作多選、日期篩選、績效圖與均線分析。',
    icon: Sparkles,
  },
  {
    key: 'csv',
    title: 'CSV 資料',
    subtitle: '本地上傳與嚴格驗證（Date / Ticker / Close）',
    statusLabel: '已啟用（支援上傳驗證與匯出）',
    statusTextClass: 'text-emerald-800',
    statusBorderClass: 'border-emerald-300 bg-emerald-50/35',
    environment: '瀏覽器本地解析（支援多股票與示範檔下載）',
    reliability: '取決於匯入之歷史資料來源',
    corsAndRateLimit: '離線讀取、不受 Yahoo 頻率限制影響',
    licenseNote: '須遵守原始下載來源之使用條款',
    description:
      '已實作 CSV 拖放與選檔上傳、嚴格驗證（拒絕無效日期、非正價格、重複日期代號組合、缺欄位與空檔）及示範 CSV 下載，並支援將分析比較表匯出為 UTF-8 CSV。',
    nextStep: '可於儀表板切換至「CSV 匯入」模式直接上傳檔案或下載示範檔測試。',
    icon: FileSpreadsheet,
  },
  {
    key: 'realtime',
    title: '真實資料（yfinance）',
    subtitle: 'Yahoo Finance 公開 API（經 Python 後端）',
    statusLabel: '尚未連線（環境未安裝 yfinance）',
    statusTextClass: 'text-slate-700',
    statusBorderClass: 'border-slate-200 bg-white',
    environment: '偵測環境：Python 3.11.2（缺 yfinance，無後端 API）',
    reliability: '非官方免費介面，僅供研究與教學參考',
    corsAndRateLimit: '受 CORS 與 HTTP 429 / YFRateLimitError 限制',
    licenseNote: 'Apache-2.0（套件本身）；資料限個人使用',
    description:
      'yfinance 為 Python 函式庫，無法直接作為瀏覽器 JavaScript 套件匯入。經檢查目前容器未安裝 yfinance 且無 Python 後端代理 API，真實資料模式不會改用模擬資料。',
    nextStep: '請改於儀表板「真實資料（yfinance）」模式複製 Google Colab 程式抓檔匯出 CSV，再切回「CSV 匯入」分析。',
    icon: Server,
  },
];

const PYTHON_SAMPLE = `import yfinance as yf

# 讀取台股權值標的（台股上市代號需加上 .TW 後綴）
ticker = yf.Ticker("2330.TW")

# 取得近一年日線歷史資料（auto_adjust=True 會自動還原除權息價格）
# 注意：start 為「包含當日」、end 為「不包含當日」
hist = ticker.history(
    start="2025-12-24",
    end="2026-12-25",
    interval="1d",
    auto_adjust=True,
)

# 重要單位轉換：Yahoo Finance 的 Volume 單位為「股」
# 若要符合台股慣例的「張」，需除以 1,000
hist["volume_lots"] = (hist["Volume"] / 1000).round(0)

print(hist[["Open", "High", "Low", "Close", "volume_lots"]].tail(5))`;

const HISTORY_PARAMS = [
  {
    name: 'period',
    type: 'str',
    defaultVal: '"1mo"',
    desc: '回溯期間長度，常用值包含 1d、5d、1mo、3mo、6mo、1y、2y、5y、10y、ytd、max。若已指定 start/end 則應擇一使用，避免參數衝突引發 ValueError。',
  },
  {
    name: 'interval',
    type: 'str',
    defaultVal: '"1d"',
    desc: 'K 線時間粒度：1m、2m、5m、15m、30m、60m、90m、1h、1d、5d、1wk、1mo、3mo。盤中分鐘級資料有嚴格回溯天數限制。',
  },
  {
    name: 'start',
    type: 'str | datetime',
    defaultVal: 'None',
    desc: '查詢起始日期（格式 YYYY-MM-DD），包含起始當日之交易資料。',
  },
  {
    name: 'end',
    type: 'str | datetime',
    defaultVal: 'None',
    desc: '查詢結束日期（格式 YYYY-MM-DD），不包含結束當日；例如 end="2026-12-25" 實際只會取到 2026-12-24。',
  },
  {
    name: 'auto_adjust',
    type: 'bool',
    defaultVal: 'True',
    desc: 'True（預設）會自動依除權息與股票分割調整 Open/High/Low/Close；False 則保留原始 OHLC 並額外回傳 Adj Close 欄位。',
  },
];

const INTERVAL_LIMITS = [
  { interval: '1m（1 分鐘線）', maxRange: '最多約 7 天', note: '適合極短線測試，不可查詢多年資料' },
  { interval: '2m / 5m / 15m / 30m', maxRange: '最多約 60 天', note: '受 Yahoo Finance 盤中歷史區間限制' },
  { interval: '1h / 60m（小時線）', maxRange: '最多約 730 天（2 年）', note: '超過 2 年區間需改用日線' },
  { interval: '1d / 5d / 1wk / 1mo', maxRange: '無嚴格上限', note: '本專題日線比較與 MA5/20/60 分析適用' },
];

const PYTHON_DEPS = [
  { name: 'pandas (>=1.3.0)', role: 'DataFrame 結構與時間序列索引處理' },
  { name: 'numpy (>=1.16.5)', role: '數值陣列與向量化計算' },
  { name: 'requests (>=2.31)', role: 'HTTP 連線請求基礎套件' },
  { name: 'curl_cffi (>=0.17)', role: '模擬瀏覽器 TLS 指紋以相容 API 連線' },
  { name: 'beautifulsoup4 (>=4.11.1)', role: 'HTML / 網頁結構解析輔助' },
  { name: 'lxml (>=4.9.0)', role: '高效能 XML / HTML 解析器' },
  { name: 'peewee (>=3.16.2)', role: '本地快取資料庫存取（SQLite）' },
  { name: 'platformdirs (>=2.0.0)', role: '跨平台快取目錄路徑管理' },
  { name: 'protobuf (>=3.19.0)', role: 'WebSocket 即時訊息協定解碼' },
  { name: 'pytz (>=2022.5)', role: '全球交易所時區轉換（台股為 Asia/Taipei）' },
  { name: 'websockets (>=13.0)', role: '即時串流連線支援' },
];

const RESOURCE_LINKS = [
  {
    title: 'yfinance GitHub 原始碼儲存庫',
    url: 'https://github.com/ranaroussi/yfinance',
    note: '查看 README、pyproject.toml、Issue 回報與版本更新紀錄。',
  },
  {
    title: 'yfinance 官方文件網站',
    url: 'https://ranaroussi.github.io/yfinance/',
    note: '查閱 Ticker、history()、download() 與快取機制之 API 參考手冊。',
  },
  {
    title: 'Apache License 2.0 授權全文',
    url: 'https://github.com/ranaroussi/yfinance/blob/main/LICENSE.txt',
    note: '確認開源程式碼的使用、修改、散佈與免責條款規範。',
  },
];

export function OpenSourcePage({ onBackToDashboard }: OpenSourcePageProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(PYTHON_SAMPLE);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2200);
    } catch {
      // 忽略剪貼簿權限限制
    }
  };

  return (
    <div className="space-y-6">
      {/* 返回按鈕與頁面標題 */}
      <div className="flex flex-col gap-3">
        <div>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>返回股票分析儀表板</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              開源資源與資料來源說明
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 max-w-3xl">
              整理第二階段評估之 Python 開源套件 yfinance 的授權、資料限制、history API 參數與執行環境需求，並明確呈現三種資料模式的目前狀態。
            </p>
          </div>
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 shrink-0">
            <span>參考專案：ranaroussi/yfinance</span>
            <span aria-hidden="true">·</span>
            <span>目前儀表板模式：模擬資料（Seed #{SYNTHETIC_SEED}）</span>
          </div>
        </div>
      </div>

      {/* 一、三種資料模式狀態總覽 */}
      <section aria-labelledby="data-modes-title" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="data-modes-title" className="text-lg font-semibold text-slate-900">
            一、資料來源三種模式狀態
          </h2>
          <span className="text-xs text-slate-500">
            真實資料、CSV 與模擬資料並存規劃，避免前端誤把模擬數據當成真實報價
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {DATA_MODES.map((mode) => {
            const Icon = mode.icon;
            return (
              <article
                key={mode.key}
                className={`border rounded-xl p-5 flex flex-col justify-between gap-4 ${mode.statusBorderClass}`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-slate-700 shrink-0" aria-hidden="true" />
                      <h3 className="text-base font-semibold text-slate-900">{mode.title}</h3>
                    </div>
                    <span className={`text-xs font-semibold shrink-0 ${mode.statusTextClass}`}>
                      {mode.statusLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{mode.subtitle}</p>
                  <p className="text-xs leading-relaxed text-slate-700">{mode.description}</p>
                </div>

                <dl className="pt-3 border-t border-slate-200/80 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">執行環境</dt>
                    <dd className="text-slate-800 text-right">{mode.environment}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">資料性質</dt>
                    <dd className="text-slate-800 text-right">{mode.reliability}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">網路／限制</dt>
                    <dd className="text-slate-800 text-right">{mode.corsAndRateLimit}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500 shrink-0">授權規範</dt>
                    <dd className="text-slate-800 text-right">{mode.licenseNote}</dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      </section>

      {/* 二、官方可點擊資源連結 */}
      <section
        aria-labelledby="resource-links-title"
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
      >
        <h2 id="resource-links-title" className="text-base sm:text-lg font-semibold text-slate-900 mb-1">
          二、開源資源官方連結
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          以下資訊依據公開可查詢之 yfinance GitHub 儲存庫、pyproject.toml 與 API 文件頁面整理；若需比對特定版本之完整 README，亦可直接點擊檢視或提供該版本全文。
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {RESOURCE_LINKS.map((item) => (
            <a
              key={item.url}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group min-w-0 border border-slate-200 hover:border-blue-300 hover:bg-blue-50/30 rounded-lg p-4 flex flex-col justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 group-hover:text-blue-800">
                  {item.title}
                </span>
                <ExternalLink
                  className="w-4 h-4 text-slate-400 group-hover:text-blue-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.note}</p>
              <span className="text-[11px] font-mono text-blue-700 truncate mt-1">
                {item.url}
              </span>
            </a>
          ))}
        </div>
      </section>

      {/* 三、授權與法律免責、執行環境關鍵提醒 */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-3">
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            三、授權條款與合規限制
          </h2>
          <div className="text-xs leading-relaxed text-slate-700 space-y-2.5">
            <p>
              <span className="font-semibold text-slate-900">開源授權類型：</span>
              yfinance 程式碼採用 <span className="font-mono font-medium">Apache License 2.0</span>{' '}
              授權，允許在保留著作權與授權聲明的前提下用於研究、修改與整合。
            </p>
            <p>
              <span className="font-semibold text-slate-900">非官方附屬聲明：</span>
              該專案為獨立開源工具，與 Yahoo, Inc. 無附屬、背書或認證關係。Yahoo!、Y!Finance 與 Yahoo! finance 均為 Yahoo, Inc. 之註冊商標。
            </p>
            <p>
              <span className="font-semibold text-slate-900">資料使用限制：</span>
              套件存取的是 Yahoo 公開 API，官方條款強調僅供「個人研究與教學使用（personal use only）」，不可未經授權用於商業轉售、高頻爬取或大量散佈。
            </p>
            <p>
              <span className="font-semibold text-slate-900">頻率限制風險：</span>
              短時間大量請求可能觸發 HTTP <span className="font-mono">429 Too Many Requests</span>{' '}
              或 <span className="font-mono">YFRateLimitError</span>，造成連線 IP 暫時性封鎖（通常數小時至 24 小時以上），實務上需加上快取、節流延遲與錯誤重試機制。
            </p>
          </div>
        </article>

        <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                四、為什麼不可把 Python 套件直接當瀏覽器 JS 套件？
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                前端 Vite / React 執行於使用者瀏覽器沙盒，無法直接 import Python 套件。
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="border border-red-200 bg-red-50/50 rounded-lg p-3.5 text-slate-800">
              <div className="font-semibold text-red-900 mb-1">不可行做法（常見誤區）</div>
              <p className="leading-relaxed">
                在瀏覽器端 React 元件直接呼叫 Python <span className="font-mono">yfinance</span>{' '}
                或直接從前端對 Yahoo API 發出請求。除了語言與原生 C 擴充套件（如 pandas / curl_cffi）不相容外，也會被瀏覽器 CORS 同源政策阻擋。
              </p>
            </div>

            <div className="border border-slate-200 bg-slate-50 rounded-lg p-3.5 text-slate-800">
              <div className="font-semibold text-slate-900 mb-2">正確整合架構（後續階段採用）</div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-700">
                <span className="bg-white border border-slate-200 px-2.5 py-1.5 rounded-md">
                  瀏覽器前端 (React)
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="bg-white border border-slate-200 px-2.5 py-1.5 rounded-md">
                  自建後端 API / 快取層
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="bg-white border border-slate-200 px-2.5 py-1.5 rounded-md">
                  Python yfinance
                </span>
              </div>
              <p className="text-slate-600 mt-2 leading-relaxed">
                另一種輕量教學方案是由 Python 腳本離線執行 <span className="font-mono">history()</span>{' '}
                匯出 CSV 檔案，再由本儀表板讀取並呈現。
              </p>
            </div>
          </div>
        </article>
      </section>

      {/* 五、history() API 參數與粒度限制 */}
      <section
        aria-labelledby="history-api-title"
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6"
      >
        <div>
          <h2 id="history-api-title" className="text-base sm:text-lg font-semibold text-slate-900">
            五、Ticker.history() API 參數與資料限制
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            回傳格式為 pandas DataFrame（索引為交易時間，欄位含 Open、High、Low、Close、Volume、Dividends、Stock Splits；台股成交量為「股」，顯示「張」需除以 1,000）。
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th scope="col" className="py-2.5 px-4 text-left font-semibold whitespace-nowrap">參數名稱</th>
                <th scope="col" className="py-2.5 px-4 text-left font-semibold whitespace-nowrap">型別</th>
                <th scope="col" className="py-2.5 px-4 text-left font-semibold whitespace-nowrap">預設值</th>
                <th scope="col" className="py-2.5 px-4 text-left font-semibold">說明與注意事項</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {HISTORY_PARAMS.map((param) => (
                <tr key={param.name} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-semibold text-blue-800 whitespace-nowrap">
                    {param.name}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                    {param.type}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                    {param.defaultVal}
                  </td>
                  <td className="py-3 px-4 text-slate-700 leading-relaxed">{param.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 粒度天數限制表 */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-2.5">
              各時間粒度（interval）歷史區間上限
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th scope="col" className="py-2 px-3 text-left font-semibold">粒度</th>
                    <th scope="col" className="py-2 px-3 text-left font-semibold whitespace-nowrap">區間上限</th>
                    <th scope="col" className="py-2 px-3 text-left font-semibold">備註</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {INTERVAL_LIMITS.map((row) => (
                    <tr key={row.interval}>
                      <td className="py-2.5 px-3 font-mono text-slate-900 whitespace-nowrap">
                        {row.interval}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">
                        {row.maxRange}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Python 範例程式碼 */}
          <div className="flex flex-col min-w-0">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Python 呼叫範例（台股 2330.TW）
              </h3>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span className="text-emerald-700">已複製</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>複製程式碼</span>
                  </>
                )}
              </button>
            </div>
            <pre className="flex-1 bg-slate-900 text-slate-100 rounded-lg p-4 overflow-x-auto text-[11px] leading-relaxed font-mono max-w-full">
              <code>{PYTHON_SAMPLE}</code>
            </pre>
          </div>
        </div>
      </section>

      {/* 六、Python 執行環境與主要依賴套件 */}
      <section
        aria-labelledby="python-env-title"
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div>
          <h2 id="python-env-title" className="text-base sm:text-lg font-semibold text-slate-900">
            六、Python 執行環境與依賴套件（pyproject.toml）
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            需在具備 Python 3 的伺服器或本機環境透過 <span className="font-mono text-slate-700">pip install yfinance</span>{' '}
            安裝（具體最低 Python 小版號請以官方最新 <span className="font-mono">pyproject.toml</span> 為準）。以下為官方套件宣告之核心依賴：
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5 pt-2 border-t border-slate-100 text-xs">
          {PYTHON_DEPS.map((dep) => (
            <div key={dep.name} className="py-1.5 border-b border-slate-100">
              <div className="font-mono font-semibold text-slate-900">{dep.name}</div>
              <div className="text-slate-600 mt-0.5">{dep.role}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
