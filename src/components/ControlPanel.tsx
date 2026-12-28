import { Check, Play, RotateCcw } from 'lucide-react';
import { DATE_PRESETS, StockMeta, StockSymbol } from '../data/syntheticStocks';

interface ControlPanelProps {
  catalog: StockMeta[];
  minDate: string;
  maxDate: string;
  sourceMode: 'simulated' | 'csv';
  draftSymbols: StockSymbol[];
  draftStartDate: string;
  draftEndDate: string;
  activePresetId: string | null;
  hasPendingChanges: boolean;
  isAnalyzing: boolean;
  validationError: string | null;
  onToggleSymbol: (symbol: StockSymbol) => void;
  onSelectAllSymbols: () => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onApplyPreset: (presetId: string) => void;
  onReset: () => void;
  onAnalyze: () => void;
}

export function ControlPanel({
  catalog,
  minDate,
  maxDate,
  sourceMode,
  draftSymbols,
  draftStartDate,
  draftEndDate,
  activePresetId,
  hasPendingChanges,
  isAnalyzing,
  validationError,
  onToggleSymbol,
  onSelectAllSymbols,
  onStartDateChange,
  onEndDateChange,
  onApplyPreset,
  onReset,
  onAnalyze,
}: ControlPanelProps) {
  const allSelected = draftSymbols.length === catalog.length;

  return (
    <section
      aria-label="分析條件設定"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
        {/* 股票多選區塊 */}
        <div className="lg:col-span-5">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <label className="text-sm font-semibold text-slate-900">
              分析標的（可複選）
            </label>
            <button
              type="button"
              onClick={onSelectAllSymbols}
              disabled={allSelected}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 disabled:text-slate-400 disabled:cursor-default transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {allSelected ? `已全選（${catalog.length} 檔）` : `全選 ${catalog.length} 檔`}
            </button>
          </div>
          <div
            className={`grid gap-2 ${
              catalog.length <= 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-3 max-h-[148px] overflow-y-auto pr-1'
            }`}
          >
            {catalog.map((stock) => {
              const selected = draftSymbols.includes(stock.symbol);
              return (
                <button
                  key={stock.symbol}
                  type="button"
                  onClick={() => onToggleSymbol(stock.symbol)}
                  aria-pressed={selected}
                  className={`group flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 cursor-pointer ${
                    selected
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: selected ? '#FFFFFF' : stock.color }}
                        aria-hidden="true"
                      />
                      <span className="font-mono text-xs font-semibold tabular-nums truncate">
                        {stock.symbol}
                      </span>
                    </div>
                    <div
                      className={`text-xs truncate mt-0.5 ${
                        selected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {stock.shortName}
                    </div>
                  </div>
                  <span
                    className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors ${
                      selected
                        ? 'border-white/40 bg-white/15 text-white'
                        : 'border-slate-300 text-transparent group-hover:border-slate-400'
                    }`}
                    aria-hidden="true"
                  >
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 日期區間選擇 */}
        <div className="lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <label className="text-sm font-semibold text-slate-900">
              日期區間
            </label>
            <div
              className="flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-lg"
              role="group"
              aria-label="快速日期區間"
            >
              {DATE_PRESETS.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onApplyPreset(preset.id)}
                    aria-pressed={isActive}
                    className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="relative">
              <label htmlFor="start-date-input" className="sr-only">
                起始日期
              </label>
              <input
                id="start-date-input"
                type="date"
                value={draftStartDate}
                min={minDate}
                max={draftEndDate || maxDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-colors"
              />
            </div>
            <div className="relative">
              <label htmlFor="end-date-input" className="sr-only">
                結束日期
              </label>
              <input
                id="end-date-input"
                type="date"
                value={draftEndDate}
                min={draftStartDate || minDate}
                max={maxDate}
                onChange={(e) => onEndDateChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 transition-colors"
              />
            </div>
          </div>
        </div>

        {/* 分析按鈕與重設 */}
        <div className="lg:col-span-2 flex items-center gap-2">
          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 active:bg-blue-900 disabled:bg-blue-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>{isAnalyzing ? '計算中…' : '開始分析'}</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            title="重設為預設條件"
            aria-label="重設為預設條件"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-2.5 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 底部狀態提示 */}
      <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{sourceMode === 'csv' ? 'CSV 可用期間：' : '可用模擬期間：'}</span>
          <span className="font-mono tabular-nums text-slate-700">
            {minDate} ～ {maxDate}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {sourceMode === 'csv'
              ? '依上傳檔案實際交易日計算'
              : '僅含模擬台股交易日（排除週末與國定休市日示意）'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {validationError ? (
            <span role="alert" className="text-red-700 font-medium">
              {validationError}
            </span>
          ) : hasPendingChanges ? (
            <span className="text-amber-700 font-medium">
              條件已變更，請點擊「開始分析」套用至下方圖表與表格
            </span>
          ) : (
            <span className="text-slate-500">目前圖表已同步最新分析條件</span>
          )}
        </div>
      </div>
    </section>
  );
}
