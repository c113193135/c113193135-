import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Info } from 'lucide-react';
import { ComparisonTable } from './components/ComparisonTable';
import { ControlPanel } from './components/ControlPanel';
import { CsvUploadState, DataModePanel } from './components/DataModePanel';
import { DrawdownChart } from './components/DrawdownChart';
import { KpiSummaryStrip } from './components/KpiSummaryStrip';
import { MethodologySection } from './components/MethodologySection';
import { MovingAverageChart } from './components/MovingAverageChart';
import { OpenSourcePage } from './components/OpenSourcePage';
import { PerformanceChart } from './components/PerformanceChart';
import { RiskReturnChart } from './components/RiskReturnChart';
import { RuleBasedInsights } from './components/RuleBasedInsights';
import { TestVerificationPanel } from './components/TestVerificationPanel';
import {
  DATE_PRESETS,
  DataMode,
  SYNTHETIC_DATASET,
  SYNTHETIC_SEED,
  StockDataset,
  StockSymbol,
  analyzeDataset,
  getPriceAdjustmentMeta,
} from './data/syntheticStocks';
import { MAX_CSV_FILE_BYTES, parseAndValidateCsv } from './utils/csvParser';
import { PriceAdjustmentStatus } from './utils/financialMetrics';
import { exportComparisonCsv } from './utils/formatters';

interface FilterParams {
  symbols: StockSymbol[];
  startDate: string;
  endDate: string;
}

function buildDefaultParams(dataset: StockDataset, preferPresetId: string): FilterParams {
  const preset = DATE_PRESETS.find((p) => p.id === preferPresetId) ?? DATE_PRESETS[DATE_PRESETS.length - 1];
  const range = preset.getRange(dataset.dates);
  return {
    symbols: dataset.catalog.map((s) => s.symbol),
    startDate: range.startDate,
    endDate: range.endDate,
  };
}

const DEFAULT_SIM_PARAMS = buildDefaultParams(SYNTHETIC_DATASET, '1y');

export default function App() {
  const [dataMode, setDataMode] = useState<DataMode>('simulated');
  const [csvDataset, setCsvDataset] = useState<StockDataset | null>(null);
  const [csvState, setCsvState] = useState<CsvUploadState>({ status: 'idle' });

  // 模擬模式與 CSV 模式各自保存獨立的篩選條件，避免互相污染
  const [simDraft, setSimDraft] = useState<FilterParams>(DEFAULT_SIM_PARAMS);
  const [simCommitted, setSimCommitted] = useState<FilterParams>(DEFAULT_SIM_PARAMS);
  const [simPresetId, setSimPresetId] = useState<string | null>('1y');

  const [csvDraft, setCsvDraft] = useState<FilterParams | null>(null);
  const [csvCommitted, setCsvCommitted] = useState<FilterParams | null>(null);
  const [csvPresetId, setCsvPresetId] = useState<string | null>('all');

  const [validationError, setValidationError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [activeMaSymbol, setActiveMaSymbol] = useState<StockSymbol>('2330.TW');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<'dashboard' | 'sources' | 'tests'>('dashboard');

  // 非同步競態防護：追蹤最新請求序號與所有計時器，避免舊上傳/舊分析覆蓋新狀態或卸載後更新
  const csvRequestIdRef = useRef(0);
  const csvReaderRef = useRef<FileReader | null>(null);
  const csvTimerRef = useRef<number | null>(null);
  const analyzeRequestIdRef = useRef(0);
  const analyzeTimerRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const exportNoticeTimerRef = useRef<number | null>(null);

  const cancelPendingAnalyze = () => {
    analyzeRequestIdRef.current += 1;
    if (analyzeTimerRef.current !== null) {
      window.clearTimeout(analyzeTimerRef.current);
      analyzeTimerRef.current = null;
    }
    setIsAnalyzing(false);
  };

  const cancelPendingCsvUpload = () => {
    csvRequestIdRef.current += 1;
    if (csvReaderRef.current && csvReaderRef.current.readyState === FileReader.LOADING) {
      try {
        csvReaderRef.current.abort();
      } catch {
        // 忽略瀏覽器重複 abort 錯誤
      }
    }
    csvReaderRef.current = null;
    if (csvTimerRef.current !== null) {
      window.clearTimeout(csvTimerRef.current);
      csvTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cancelPendingCsvUpload();
      cancelPendingAnalyze();
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
      if (exportNoticeTimerRef.current !== null) window.clearTimeout(exportNoticeTimerRef.current);
    };
  }, []);

  const activeDataset: StockDataset | null =
    dataMode === 'simulated'
      ? SYNTHETIC_DATASET
      : dataMode === 'csv'
      ? csvDataset
      : null; // 真實資料模式未連線時嚴格為 null，絕不改用模擬資料

  const activeDraft = dataMode === 'csv' ? csvDraft : simDraft;
  const activeCommitted = dataMode === 'csv' ? csvCommitted : simCommitted;
  const activePresetId = dataMode === 'csv' ? csvPresetId : simPresetId;

  const analysis = useMemo(() => {
    if (!activeDataset || !activeCommitted) return null;
    return analyzeDataset(
      activeDataset,
      activeCommitted.symbols,
      activeCommitted.startDate,
      activeCommitted.endDate,
    );
  }, [activeDataset, activeCommitted]);

  const hasPendingChanges = useMemo(() => {
    if (!activeDraft || !activeCommitted) return false;
    const sortedDraft = [...activeDraft.symbols].sort().join(',');
    const sortedCommitted = [...activeCommitted.symbols].sort().join(',');
    return (
      sortedDraft !== sortedCommitted ||
      activeDraft.startDate !== activeCommitted.startDate ||
      activeDraft.endDate !== activeCommitted.endDate
    );
  }, [activeDraft, activeCommitted]);

  const navigateToSection = (sectionId: string) => {
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    if (activePage !== 'dashboard') {
      setActivePage('dashboard');
      scrollTimerRef.current = window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        scrollTimerRef.current = null;
      }, 60);
    } else {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openSourcesPage = () => {
    setActivePage('sources');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openTestsPage = () => {
    setActivePage('tests');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChangeDataMode = (mode: DataMode) => {
    cancelPendingAnalyze();
    setDataMode(mode);
    setValidationError(null);
    if (mode === 'simulated') {
      if (!simCommitted.symbols.includes(activeMaSymbol)) {
        setActiveMaSymbol(simCommitted.symbols[0]);
      }
    } else if (mode === 'csv' && csvCommitted) {
      if (!csvCommitted.symbols.includes(activeMaSymbol)) {
        setActiveMaSymbol(csvCommitted.symbols[0]);
      }
    }
  };

  const handleUploadCsvFile = (file: File) => {
    cancelPendingCsvUpload();
    cancelPendingAnalyze();
    setValidationError(null);

    if (file.size === 0) {
      setCsvDataset(null);
      setCsvDraft(null);
      setCsvCommitted(null);
      setCsvState({
        status: 'error',
        fileName: file.name,
        errors: [{ message: '檔案大小為 0 位元組（空檔），請上傳有效的 CSV 檔案。' }],
        totalErrorCount: 1,
      });
      return;
    }

    if (file.size > MAX_CSV_FILE_BYTES) {
      setCsvDataset(null);
      setCsvDraft(null);
      setCsvCommitted(null);
      setCsvState({
        status: 'error',
        fileName: file.name,
        errors: [
          {
            message: `檔案過大（${(file.size / 1024 / 1024).toFixed(2)} MB），上限為 5 MB 以避免瀏覽器記憶體耗盡。`,
          },
        ],
        totalErrorCount: 1,
      });
      return;
    }

    const reqId = csvRequestIdRef.current;
    setCsvState({ status: 'loading', fileName: file.name });

    const reader = new FileReader();
    csvReaderRef.current = reader;

    reader.onerror = () => {
      if (reqId !== csvRequestIdRef.current) return;
      csvReaderRef.current = null;
      setCsvDataset(null);
      setCsvDraft(null);
      setCsvCommitted(null);
      setCsvState({
        status: 'error',
        fileName: file.name,
        errors: [{ message: '無法讀取此檔案，請確認檔案未損毀且為純文字 CSV 格式。' }],
        totalErrorCount: 1,
      });
    };

    reader.onload = () => {
      if (reqId !== csvRequestIdRef.current) return;
      csvReaderRef.current = null;
      const content = typeof reader.result === 'string' ? reader.result : '';
      csvTimerRef.current = window.setTimeout(() => {
        if (reqId !== csvRequestIdRef.current) return;
        csvTimerRef.current = null;
        const parsed = parseAndValidateCsv(content, file.name);
        if (!parsed.ok || !parsed.dataset || !parsed.summary) {
          setCsvDataset(null);
          setCsvDraft(null);
          setCsvCommitted(null);
          setCsvState({
            status: 'error',
            fileName: file.name,
            errors: parsed.errors,
            totalErrorCount: parsed.totalErrorCount,
          });
          return;
        }

        const nextDataset = parsed.dataset;
        const nextParams = buildDefaultParams(nextDataset, 'all');
        setCsvDataset(nextDataset);
        setCsvDraft(nextParams);
        setCsvCommitted(nextParams);
        setCsvPresetId('all');
        setActiveMaSymbol(nextParams.symbols[0]);
        setCsvState({
          status: 'success',
          fileName: parsed.summary.fileName,
          rowCount: parsed.summary.rowCount,
          symbols: parsed.summary.symbols,
          minDate: parsed.summary.minDate,
          maxDate: parsed.summary.maxDate,
        });
      }, 150);
    };

    reader.readAsText(file, 'utf-8');
  };

  const handleClearCsv = () => {
    cancelPendingCsvUpload();
    cancelPendingAnalyze();
    setCsvDataset(null);
    setCsvDraft(null);
    setCsvCommitted(null);
    setCsvPresetId('all');
    setCsvState({ status: 'idle' });
    setValidationError(null);
  };

  const handleChangeCsvPriceAdjustment = (status: PriceAdjustmentStatus) => {
    const adj = getPriceAdjustmentMeta(status, false);
    setCsvDataset((prev) =>
      prev
        ? {
            ...prev,
            priceAdjustment: status,
            priceAdjustmentLabel: adj.label,
            priceAdjustmentNote: adj.note,
          }
        : prev,
    );
  };

  const updateCurrentDraft = (updater: (prev: FilterParams) => FilterParams) => {
    setValidationError(null);
    if (dataMode === 'csv') {
      setCsvDraft((prev) => (prev ? updater(prev) : prev));
    } else if (dataMode === 'simulated') {
      setSimDraft((prev) => updater(prev));
    }
  };

  const setCurrentPresetId = (presetId: string | null) => {
    if (dataMode === 'csv') {
      setCsvPresetId(presetId);
    } else {
      setSimPresetId(presetId);
    }
  };

  const handleToggleSymbol = (symbol: StockSymbol) => {
    updateCurrentDraft((prev) => ({
      ...prev,
      symbols: prev.symbols.includes(symbol)
        ? prev.symbols.filter((s) => s !== symbol)
        : [...prev.symbols, symbol],
    }));
  };

  const handleSelectAllSymbols = () => {
    if (!activeDataset) return;
    const allSyms = activeDataset.catalog.map((s) => s.symbol);
    updateCurrentDraft((prev) => ({ ...prev, symbols: allSyms }));
  };

  const handleApplyPreset = (presetId: string) => {
    if (!activeDataset) return;
    const preset = DATE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const range = preset.getRange(activeDataset.dates);
    updateCurrentDraft((prev) => ({
      ...prev,
      startDate: range.startDate,
      endDate: range.endDate,
    }));
    setCurrentPresetId(presetId);
  };

  const handleStartDateChange = (value: string) => {
    updateCurrentDraft((prev) => ({ ...prev, startDate: value }));
    setCurrentPresetId(null);
  };

  const handleEndDateChange = (value: string) => {
    updateCurrentDraft((prev) => ({ ...prev, endDate: value }));
    setCurrentPresetId(null);
  };

  const handleAnalyze = () => {
    if (!activeDataset || !activeDraft) return;
    if (activeDraft.symbols.length === 0) {
      setValidationError('請至少選取一檔股票標的後再開始分析。');
      return;
    }
    if (!activeDraft.startDate || !activeDraft.endDate) {
      setValidationError('請選擇完整的起始與結束日期。');
      return;
    }
    if (activeDraft.startDate > activeDraft.endDate) {
      setValidationError('起始日期不可晚於結束日期。');
      return;
    }
    if (activeDraft.startDate < activeDataset.minDate || activeDraft.endDate > activeDataset.maxDate) {
      setValidationError(
        `請選擇 ${activeDataset.minDate} 至 ${activeDataset.maxDate} 之間的日期區間。`,
      );
      return;
    }

    const preview = analyzeDataset(
      activeDataset,
      activeDraft.symbols,
      activeDraft.startDate,
      activeDraft.endDate,
    );
    if (!preview) {
      setValidationError('所選區間內的有效交易日少於 2 日，請放寬日期範圍。');
      return;
    }

    setValidationError(null);
    cancelPendingAnalyze();
    const reqId = analyzeRequestIdRef.current;
    const modeAtSubmit = dataMode;
    setIsAnalyzing(true);
    analyzeTimerRef.current = window.setTimeout(() => {
      if (reqId !== analyzeRequestIdRef.current) return;
      analyzeTimerRef.current = null;
      const nextParams: FilterParams = {
        symbols: [...activeDraft.symbols],
        startDate: activeDraft.startDate,
        endDate: activeDraft.endDate,
      };
      if (modeAtSubmit === 'csv') {
        setCsvCommitted(nextParams);
      } else {
        setSimCommitted(nextParams);
      }
      if (!preview.symbols.includes(activeMaSymbol)) {
        setActiveMaSymbol(preview.symbols[0]);
      }
      setIsAnalyzing(false);
    }, 140);
  };

  const handleReset = () => {
    cancelPendingAnalyze();
    if (!activeDataset) return;
    setValidationError(null);
    if (dataMode === 'csv') {
      const nextParams = buildDefaultParams(activeDataset, 'all');
      setCsvDraft(nextParams);
      setCsvCommitted(nextParams);
      setCsvPresetId('all');
      setActiveMaSymbol(nextParams.symbols[0]);
    } else {
      const nextParams = buildDefaultParams(SYNTHETIC_DATASET, '1y');
      setSimDraft(nextParams);
      setSimCommitted(nextParams);
      setSimPresetId('1y');
      setActiveMaSymbol(nextParams.symbols[0]);
    }
  };

  const handleSelectStockForMa = (symbol: StockSymbol) => {
    setActiveMaSymbol(symbol);
    const el = document.getElementById('moving-average');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleExportCsv = () => {
    if (!analysis) return;
    const sourceTag =
      analysis.sourceMode === 'csv'
        ? `CSV上傳資料(${csvState.fileName ?? '自訂檔案'})`
        : `模擬資料(Seed ${SYNTHETIC_SEED})`;
    exportComparisonCsv(
      analysis.metrics,
      analysis.startDate,
      analysis.endDate,
      sourceTag,
      analysis.priceAdjustmentLabel,
    );
    setExportNotice(`已匯出 ${analysis.startDate} ～ ${analysis.endDate} 比較表 CSV`);
    if (exportNoticeTimerRef.current !== null) {
      window.clearTimeout(exportNoticeTimerRef.current);
    }
    exportNoticeTimerRef.current = window.setTimeout(() => {
      setExportNotice(null);
      exportNoticeTimerRef.current = null;
    }, 3200);
  };

  const headerBannerStatus =
    dataMode === 'simulated'
      ? `模擬資料（Seed #${SYNTHETIC_SEED}）`
      : dataMode === 'csv'
      ? csvState.status === 'success'
        ? `CSV 上傳資料（${csvState.fileName}）`
        : 'CSV 模式（等待上傳檔案）'
      : '真實資料模式（未連線 yfinance）';

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 flex flex-col">
      {/* 單行三區 Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setActivePage('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            台股研究儀表板
          </button>

          <nav
            aria-label="主導覽"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => navigateToSection('performance')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              績效總覽
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('moving-average')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              均線分析
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('comparison')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              指標比較
            </button>
            <button
              type="button"
              onClick={openSourcesPage}
              aria-current={activePage === 'sources' ? 'page' : undefined}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === 'sources'
                  ? 'text-blue-700 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              開源資源
            </button>
            <button
              type="button"
              onClick={openTestsPage}
              aria-current={activePage === 'tests' ? 'page' : undefined}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePage === 'tests'
                  ? 'text-blue-700 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              自動測試
            </button>
          </nav>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!analysis}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>匯出比較 CSV</span>
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 w-full min-w-0 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {activePage === 'sources' ? (
          <OpenSourcePage
            onBackToDashboard={() => {
              setActivePage('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : activePage === 'tests' ? (
          <TestVerificationPanel
            onBackToDashboard={() => {
              setActivePage('dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : (
          <>
            {/* 頁面主標題與當前資料來源標示 */}
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 min-w-0">
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                  台股多標的績效與均線分析
                </h1>
                <p className="text-sm text-slate-600 mt-1.5">
                  比較權值電子股與市值型 ETF 在指定區間的報酬、波動風險與移動平均線趨勢排列。
                </p>
              </div>

              <div
                role="note"
                aria-label="資料來源說明"
                className={`border rounded-lg px-3.5 py-2.5 flex items-start gap-2.5 text-xs w-full lg:w-auto lg:max-w-xl min-w-0 ${
                  dataMode === 'csv' && csvState.status === 'success'
                    ? 'bg-emerald-50/75 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50/80 border-amber-200 text-amber-950'
                }`}
              >
                <Info
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    dataMode === 'csv' && csvState.status === 'success'
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                  aria-hidden="true"
                />
                <div className="leading-relaxed min-w-0 break-words">
                  <div className="font-semibold break-all">
                    目前模式：{headerBannerStatus}
                  </div>
                  <div className="opacity-85 mt-0.5">
                    {analysis ? (
                      <>
                        日期 <span className="font-mono tabular-nums">{analysis.startDate} ～ {analysis.endDate}</span> ·{' '}
                        有效筆數 <span className="font-mono tabular-nums">{analysis.validObservationCount}</span> 筆（{analysis.commonTradingDays} 日 × {analysis.symbols.length} 檔）。{' '}
                      </>
                    ) : dataMode === 'realtime' ? (
                      '未偵測到可用 Python yfinance 後端，本模式不會改用模擬資料。 '
                    ) : (
                      '支援切換 CSV 上傳驗證，或查看開源資源了解 yfinance 限制。 '
                    )}
                    <button
                      type="button"
                      onClick={openSourcesPage}
                      className="font-semibold text-blue-800 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      開源資源與說明 →
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 手機版快速區塊跳轉（非 sticky，避免佔據手機視窗高度） */}
            <nav
              aria-label="行動裝置章節導覽"
              className="md:hidden flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
            >
              {[
                { id: 'performance', label: '績效圖' },
                { id: 'moving-average', label: '均線圖' },
                { id: 'risk-return', label: '報酬風險' },
                { id: 'drawdown', label: '回撤圖' },
                { id: 'insights', label: '規則解讀' },
                { id: 'comparison', label: '比較表' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToSection(item.id)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={openSourcesPage}
                className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                開源資源
              </button>
              <button
                type="button"
                onClick={openTestsPage}
                className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                自動測試
              </button>
            </nav>

            {/* 匯出成功提示 */}
            {exportNotice && (
              <div
                role="status"
                className="bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg inline-block"
              >
                {exportNotice}
              </div>
            )}

            {/* 三種資料模式切換與 CSV 上傳／Colab 說明面板 */}
            <DataModePanel
              dataMode={dataMode}
              onChangeDataMode={handleChangeDataMode}
              csvState={csvState}
              csvPriceAdjustment={csvDataset?.priceAdjustment ?? 'unknown'}
              onChangeCsvPriceAdjustment={handleChangeCsvPriceAdjustment}
              onUploadCsvFile={handleUploadCsvFile}
              onClearCsv={handleClearCsv}
              onOpenSourcesPage={openSourcesPage}
            />

            {/* 僅在有真實可用資料集時顯示控制列與分析圖表 */}
            {activeDataset && activeDraft ? (
              <>
                <ControlPanel
                  catalog={activeDataset.catalog}
                  minDate={activeDataset.minDate}
                  maxDate={activeDataset.maxDate}
                  sourceMode={activeDataset.sourceMode}
                  draftSymbols={activeDraft.symbols}
                  draftStartDate={activeDraft.startDate}
                  draftEndDate={activeDraft.endDate}
                  activePresetId={activePresetId}
                  hasPendingChanges={hasPendingChanges}
                  isAnalyzing={isAnalyzing}
                  validationError={validationError}
                  onToggleSymbol={handleToggleSymbol}
                  onSelectAllSymbols={handleSelectAllSymbols}
                  onStartDateChange={handleStartDateChange}
                  onEndDateChange={handleEndDateChange}
                  onApplyPreset={handleApplyPreset}
                  onReset={handleReset}
                  onAnalyze={handleAnalyze}
                />

                {analysis ? (
                  <>
                    <KpiSummaryStrip
                      analysis={analysis}
                      onSelectStockForMa={handleSelectStockForMa}
                    />

                    {/* 四大互動視覺化圖表 */}
                    <div className="space-y-6">
                      <PerformanceChart analysis={analysis} />
                      <MovingAverageChart
                        analysis={analysis}
                        activeSymbol={activeMaSymbol}
                        onChangeSymbol={setActiveMaSymbol}
                      />
                      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
                        <RiskReturnChart
                          key={`rr-${analysis.symbols.join(',')}`}
                          analysis={analysis}
                          activeSymbol={activeMaSymbol}
                          onSelectSymbol={setActiveMaSymbol}
                        />
                        <DrawdownChart
                          key={`dd-${analysis.symbols.join(',')}`}
                          analysis={analysis}
                          activeSymbol={activeMaSymbol}
                          onChangeSymbol={setActiveMaSymbol}
                        />
                      </div>
                    </div>

                    {/* 規則式決策支援解讀（不含買賣建議） */}
                    <RuleBasedInsights
                      analysis={analysis}
                      onSelectSymbol={handleSelectStockForMa}
                    />

                    <ComparisonTable
                      analysis={analysis}
                      onInspectMa={handleSelectStockForMa}
                      onExportCsv={handleExportCsv}
                    />
                  </>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                    <p className="text-sm font-medium text-slate-900">
                      目前選取標的與日期區間內無足夠的共同有效交易日
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      至少需要 2 個共同有效交易日（各標的同日皆有正數收盤價）才能計算績效與風險指標。請調整標的選取或放寬起迄日期範圍。
                    </p>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      恢復目前資料全區間
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-900">
                  {dataMode === 'csv'
                    ? csvState.status === 'error'
                      ? 'CSV 驗證未通過，目前無可分析資料'
                      : '尚未上傳 CSV 資料檔案'
                    : '真實資料（yfinance）尚未連線'}
                </p>
                <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                  {dataMode === 'csv'
                    ? csvState.status === 'error'
                      ? '請修正上方列出的錯誤原因後重新上傳 CSV，或下載示範 CSV 檔案測試。'
                      : '請在上方區塊上傳包含 Date、Ticker、Close 欄位的 CSV，或先下載示範 CSV 後上傳檢視圖表變化。'
                    : '為避免誤導教學判斷，本模式不會自動改用模擬資料。請參考上方 Google Colab 程式碼抓檔匯出 CSV，再切換至「CSV 匯入」模式分析。'}
                </p>
              </div>
            )}

            {/* 資料說明與公式教學 */}
            <MethodologySection />
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-8">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <div>台股研究儀表板 · 互動圖表與決策支援（非即時報價與投資建議）</div>
          <div className="flex flex-wrap items-center gap-2">
            <span>目前模式：{headerBannerStatus}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={openSourcesPage}
              className="text-blue-700 hover:underline cursor-pointer"
            >
              開源資源與模式狀態
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={openTestsPage}
              className="text-blue-700 hover:underline cursor-pointer"
            >
              自動測試面板
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => navigateToSection('methodology')}
              className="text-blue-700 hover:underline cursor-pointer"
            >
              計算公式說明
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
