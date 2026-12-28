import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  ServerOff,
  Trash2,
  Upload,
} from 'lucide-react';
import { DataMode, SYNTHETIC_SEED } from '../data/syntheticStocks';
import { CsvParseError, downloadDemoCsv } from '../utils/csvParser';
import { PriceAdjustmentStatus } from '../utils/financialMetrics';

export interface CsvUploadState {
  status: 'idle' | 'loading' | 'success' | 'error';
  fileName?: string;
  rowCount?: number;
  symbols?: string[];
  minDate?: string;
  maxDate?: string;
  errors?: CsvParseError[];
  totalErrorCount?: number;
}

interface DataModePanelProps {
  dataMode: DataMode;
  onChangeDataMode: (mode: DataMode) => void;
  csvState: CsvUploadState;
  csvPriceAdjustment: PriceAdjustmentStatus;
  onChangeCsvPriceAdjustment: (status: PriceAdjustmentStatus) => void;
  onUploadCsvFile: (file: File) => void;
  onClearCsv: () => void;
  onOpenSourcesPage: () => void;
}

const COLAB_EXPORT_CODE = `# 在 Google Colab 新增儲存格執行以下程式碼
!pip install -q yfinance pandas

import pandas as pd
import yfinance as yf
from google.colab import files

# 1. 設定欲下載的台股代號與日期區間（end 為「不含當日」）
tickers = ["2330.TW", "2317.TW", "0050.TW"]
start_date = "2026-01-01"
end_date = "2026-12-25"

# 2. 逐檔抓取並整理成儀表板要求的 Date, Ticker, Close 格式
frames = []
for sym in tickers:
    hist = yf.Ticker(sym).history(
        start=start_date,
        end=end_date,
        interval="1d",
        auto_adjust=True,
    )
    if hist.empty:
        print(f"提醒：{sym} 沒有抓到資料，請確認代號或稍後重試。")
        continue
    df = hist.reset_index()[["Date", "Close"]].copy()
    df["Date"] = pd.to_datetime(df["Date"]).dt.strftime("%Y-%m-%d")
    df["Ticker"] = sym
    df["Close"] = df["Close"].round(2)
    frames.append(df[["Date", "Ticker", "Close"]])

if not frames:
    raise RuntimeError("未取得任何有效股價資料（可能遭遇網路或 429 頻率限制）。")

result = pd.concat(frames, ignore_index=True)
result = result.drop_duplicates(subset=["Date", "Ticker"]).sort_values(["Date", "Ticker"])

# 3. 輸出 UTF-8 CSV 並觸發瀏覽器下載
output_name = "taiwan_stocks_yfinance.csv"
result.to_csv(output_name, index=False, encoding="utf-8-sig")
print(f"已完成匯出：{output_name}，共 {len(result)} 筆資料。")
files.download(output_name)`;

export function DataModePanel({
  dataMode,
  onChangeDataMode,
  csvState,
  csvPriceAdjustment,
  onChangeCsvPriceAdjustment,
  onUploadCsvFile,
  onClearCsv,
  onOpenSourcesPage,
}: DataModePanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedColab, setCopiedColab] = useState(false);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadCsvFile(file);
    }
    // 重設 input value，讓使用者修改同一檔名檔案後仍可重複觸發上傳
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadCsvFile(file);
    }
  };

  const handleCopyColab = async () => {
    try {
      await navigator.clipboard.writeText(COLAB_EXPORT_CODE);
      setCopiedColab(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedColab(false);
        copyTimerRef.current = null;
      }, 2200);
    } catch {
      // 忽略瀏覽器剪貼簿權限限制
    }
  };

  return (
    <section
      aria-label="資料來源模式選擇"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
    >
      {/* 標題與三模式切換器 */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">資料來源模式</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            切換不同資料輸入方式。CSV 與真實資料模式不會偷偷改用模擬資料。
          </p>
        </div>

        <div
          role="tablist"
          aria-label="切換資料來源模式"
          className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={dataMode === 'simulated'}
            onClick={() => onChangeDataMode('simulated')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              dataMode === 'simulated'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" aria-hidden="true" />
            <span>模擬資料</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={dataMode === 'csv'}
            onClick={() => onChangeDataMode('csv')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              dataMode === 'csv'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CSV 匯入</span>
            {csvState.status === 'success' && (
              <span className="text-[11px] font-mono text-emerald-700">✓</span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={dataMode === 'realtime'}
            onClick={() => onChangeDataMode('realtime')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              dataMode === 'realtime'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ServerOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>真實資料（yfinance）</span>
          </button>
        </div>
      </div>

      {/* 模式一：模擬資料 */}
      {dataMode === 'simulated' && (
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-amber-800">目前顯示：模擬資料</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700">Seed #{SYNTHETIC_SEED}</span>
            <span aria-hidden="true">·</span>
            <span>含 2330.TW、2317.TW、0050.TW 合成日線與成交量（非真實股價）</span>
          </div>
          <button
            type="button"
            onClick={onOpenSourcesPage}
            className="text-blue-700 hover:underline font-medium whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            檢視開源資源與說明 →
          </button>
        </div>
      )}

      {/* 模式二：CSV 上傳與驗證 */}
      {dataMode === 'csv' && (
        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* 上傳拖放區 */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`lg:col-span-8 border border-dashed rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/60'
                  : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-semibold text-slate-900">
                  上傳多股票 CSV 檔案
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  必填欄位：<span className="font-mono font-semibold text-slate-900">Date</span>、
                  <span className="font-mono font-semibold text-slate-900">Ticker</span>、
                  <span className="font-mono font-semibold text-slate-900">Close</span>
                  （日期須為有效 <span className="font-mono">YYYY-MM-DD</span>、價格須大於 0、不可有重複日期與代號組合；選填 <span className="font-mono">Volume</span>）。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileInputChange}
                  className="hidden"
                  aria-label="選擇 CSV 檔案"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={csvState.status === 'loading'}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {csvState.status === 'loading' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{csvState.status === 'loading' ? '驗證中…' : '選擇 CSV 檔案'}</span>
                </button>

                {csvState.status === 'success' && (
                  <button
                    type="button"
                    onClick={onClearCsv}
                    className="inline-flex items-center gap-1 min-h-[40px] px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    title="清除已上傳的 CSV"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>清除</span>
                  </button>
                )}
              </div>
            </div>

            {/* 示範 CSV 下載卡片 */}
            <div className="lg:col-span-4 border border-slate-200 bg-white rounded-lg p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-900">下載示範 CSV 測試</div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  內含 2330.TW、2317.TW、0050.TW 共 95 個交易日（與模擬資料價位不同，上傳後可立即對照圖表變化）。
                </p>
              </div>
              <button
                type="button"
                onClick={downloadDemoCsv}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>下載示範 CSV</span>
              </button>
            </div>
          </div>

          {/* 四種明確狀態：載入中 / 成功 / 錯誤 / 空資料 */}
          {csvState.status === 'loading' && (
            <div
              role="status"
              className="border border-blue-200 bg-blue-50/60 rounded-lg p-3.5 flex items-center gap-2.5 text-xs text-blue-900"
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              <span>正在讀取並驗證 CSV 欄位、日期合法性、正數價格與重複鍵值…</span>
            </div>
          )}

          {csvState.status === 'success' && (
            <div
              role="status"
              className="border border-emerald-200 bg-emerald-50/70 rounded-lg p-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-xs text-emerald-950"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5">
                  <div className="font-semibold">
                    驗證成功並已載入 CSV：{csvState.fileName}
                  </div>
                  <div className="text-emerald-900/85 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono tabular-nums">{csvState.rowCount} 筆資料</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {csvState.symbols?.join('、')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {csvState.minDate} ～ {csvState.maxDate}
                    </span>
                  </div>
                </div>
              </div>

              {/* CSV 價格調整狀態聲明（預設未知） */}
              <div className="flex flex-wrap items-center gap-2 pl-6 lg:pl-0 shrink-0">
                <span className="text-emerald-900 font-medium">股利／分割調整：</span>
                <div
                  className="inline-flex items-center gap-1 bg-white/80 border border-emerald-200 p-0.5 rounded-md"
                  role="group"
                  aria-label="標記 CSV 價格調整狀態"
                >
                  {(
                    [
                      { id: 'unknown', label: '未知（預設）' },
                      { id: 'adjusted', label: '已調整' },
                      { id: 'unadjusted', label: '未調整' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeCsvPriceAdjustment(opt.id)}
                      aria-pressed={csvPriceAdjustment === opt.id}
                      className={`px-2 py-1 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                        csvPriceAdjustment === opt.id
                          ? 'bg-emerald-800 text-white'
                          : 'text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {csvState.status === 'error' && (
            <div
              role="alert"
              className="border border-red-200 bg-red-50/70 rounded-lg p-4 space-y-2 text-xs text-red-950"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="font-semibold">
                  CSV 驗證失敗（檔案：{csvState.fileName ?? '未知檔案'}），已拒絕載入，共發現{' '}
                  <span className="font-mono tabular-nums">{csvState.totalErrorCount ?? csvState.errors?.length ?? 0}</span>{' '}
                  項錯誤：
                </div>
              </div>
              <ul className="list-disc pl-6 space-y-1 text-red-900">
                {(csvState.errors ?? []).map((err, idx) => (
                  <li key={`${err.line ?? 'g'}-${idx}`}>
                    {err.line !== undefined && (
                      <span className="font-mono font-semibold mr-1">第 {err.line} 列：</span>
                    )}
                    {err.message}
                  </li>
                ))}
              </ul>
              {(csvState.totalErrorCount ?? 0) > (csvState.errors?.length ?? 0) && (
                <div className="text-[11px] text-red-800 pl-6">
                  （僅顯示前 {csvState.errors?.length} 筆錯誤，請修正檔案後重新上傳。）
                </div>
              )}
            </div>
          )}

          {csvState.status === 'idle' && (
            <div className="border border-slate-200 bg-slate-50 rounded-lg p-3.5 text-xs text-slate-600">
              <span className="font-semibold text-slate-800 mr-1.5">狀態：空資料（尚未上傳 CSV）。</span>
              請上傳符合 <span className="font-mono">Date,Ticker,Close</span> 格式的檔案，或先點擊右側「下載示範 CSV」後再上傳測試；本模式不會改用模擬資料填充圖表。
            </div>
          )}
        </div>
      )}

      {/* 模式三：真實資料 (yfinance) — 誠實揭露環境無後端與 yfinance */}
      {dataMode === 'realtime' && (
        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div
            role="alert"
            className="border border-amber-200 bg-amber-50/75 rounded-lg p-4 flex items-start gap-2.5 text-xs text-amber-950"
          >
            <ServerOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 leading-relaxed">
              <div className="font-semibold">
                狀態：尚未連線（目前環境不支援直接執行 yfinance 下載）
              </div>
              <p className="text-amber-900/90">
                經實際檢查執行環境，雖具備 <span className="font-mono font-medium">Python 3.11.2</span>，但未安裝{' '}
                <span className="font-mono font-medium">yfinance</span>，且本應用目前為純前端介面（無可用的 Python 後端代理 API）。依據教學原則，本模式<strong>不會虛構 API 或偷偷改用模擬資料</strong>，請改用下方 Google Colab 程式抓檔匯出 CSV，再切回「CSV 匯入」模式分析。
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5 border border-slate-200 rounded-lg p-4 bg-slate-50/60 space-y-3 text-xs text-slate-700">
              <h3 className="text-sm font-semibold text-slate-900">
                Google Colab 匯出真實股價 CSV 步驟
              </h3>
              <ol className="list-decimal pl-4 space-y-2 leading-relaxed">
                <li>
                  開啟{' '}
                  <a
                    href="https://colab.research.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-700 hover:underline font-medium"
                  >
                    Google Colab
                  </a>{' '}
                  並建立新的筆記本。
                </li>
                <li>複製右側 Python 程式碼貼入儲存格並執行（Colab 會自動安裝 <span className="font-mono">yfinance</span>）。</li>
                <li>執行完成後會自動下載 <span className="font-mono">taiwan_stocks_yfinance.csv</span>（欄位嚴格對應 <span className="font-mono">Date,Ticker,Close</span>）。</li>
                <li>回到本儀表板並切換至「CSV 匯入」模式上傳該檔案，即可產生真實歷史行情之 KPI、績效圖與均線圖。</li>
              </ol>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onChangeDataMode('csv')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>前往 CSV 匯入模式</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-slate-900">
                  Colab Python 匯出程式（輸出 Date,Ticker,Close）
                </span>
                <button
                  type="button"
                  onClick={handleCopyColab}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer shrink-0"
                >
                  {copiedColab ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span className="text-emerald-700">已複製程式</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>複製 Colab 程式</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="flex-1 bg-slate-900 text-slate-100 rounded-lg p-4 overflow-x-auto text-[11px] leading-relaxed font-mono max-h-[300px] max-w-full">
                <code>{COLAB_EXPORT_CODE}</code>
              </pre>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
