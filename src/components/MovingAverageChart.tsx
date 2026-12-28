import { useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnalysisResult, StockSymbol } from '../data/syntheticStocks';
import { MovingAveragePoint } from '../utils/financialMetrics';
import {
  NOT_AVAILABLE_TEXT,
  formatPrice,
  formatShortDate,
  formatVolumeLots,
} from '../utils/formatters';

interface MovingAverageChartProps {
  analysis: AnalysisResult;
  activeSymbol: StockSymbol;
  onChangeSymbol: (symbol: StockSymbol) => void;
}

const MA_COLORS = {
  close: '#0F172A',
  sma20: '#1D4ED8',
  sma50: '#B45309',
  volume: '#CBD5E1',
};

interface TooltipMaItem {
  payload?: MovingAveragePoint;
}

function CustomMaTooltip({
  active,
  payload,
  decimals,
  hasOhlc,
  showSma20,
  showSma50,
  showVolume,
}: {
  active?: boolean;
  payload?: TooltipMaItem[];
  decimals: number;
  hasOhlc: boolean;
  showSma20: boolean;
  showSma50: boolean;
  showVolume: boolean;
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const bar = payload[0].payload;

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-md px-3.5 py-2.5 text-xs min-w-[208px]">
      <div className="font-mono font-semibold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100 tabular-nums">
        {bar.date}
      </div>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="font-sans text-slate-600">收盤價</span>
          <span className="font-semibold text-slate-900">
            {formatPrice(bar.close, decimals)} 元
          </span>
        </div>
        {hasOhlc && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span className="font-sans">開 / 高 / 低</span>
            <span>
              {formatPrice(bar.open, decimals)} / {formatPrice(bar.high, decimals)} /{' '}
              {formatPrice(bar.low, decimals)}
            </span>
          </div>
        )}
        {showSma20 && (
          <div className="flex items-center justify-between gap-4">
            <span className="font-sans flex items-center gap-1.5 text-slate-600">
              <span
                className="w-2.5 h-0.5 inline-block"
                style={{ backgroundColor: MA_COLORS.sma20 }}
              />
              SMA20（20日）
            </span>
            <span style={{ color: bar.sma20 !== null ? MA_COLORS.sma20 : '#94A3B8' }}>
              {bar.sma20 !== null ? formatPrice(bar.sma20, 2) : NOT_AVAILABLE_TEXT}
            </span>
          </div>
        )}
        {showSma50 && (
          <div className="flex items-center justify-between gap-4">
            <span className="font-sans flex items-center gap-1.5 text-slate-600">
              <span
                className="w-2.5 h-0.5 inline-block"
                style={{ backgroundColor: MA_COLORS.sma50 }}
              />
              SMA50（50日）
            </span>
            <span style={{ color: bar.sma50 !== null ? MA_COLORS.sma50 : '#94A3B8' }}>
              {bar.sma50 !== null ? formatPrice(bar.sma50, 2) : NOT_AVAILABLE_TEXT}
            </span>
          </div>
        )}
        {showVolume && bar.volumeLots !== null && (
          <div className="flex items-center justify-between gap-4 pt-1 mt-1 border-t border-slate-100 text-slate-600">
            <span className="font-sans">成交量</span>
            <span>{formatVolumeLots(bar.volumeLots)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function MovingAverageChart({
  analysis,
  activeSymbol,
  onChangeSymbol,
}: MovingAverageChartProps) {
  const [showSma20, setShowSma20] = useState(true);
  const [showSma50, setShowSma50] = useState(true);
  const [showVolume, setShowVolume] = useState(true);

  const safeSymbol = analysis.symbols.includes(activeSymbol)
    ? activeSymbol
    : analysis.symbols[0];
  const meta = analysis.catalogMap[safeSymbol];
  const bars = analysis.seriesBySymbol[safeSymbol] ?? [];
  const metric = analysis.metrics.find((m) => m.symbol === safeSymbol);
  const canShowVolume = analysis.hasVolume && bars.some((b) => b.volumeLots !== null);
  const effectiveShowVolume = canShowVolume && showVolume;

  const signalExplanation = (() => {
    if (!metric) return '';
    if (metric.maSignal === '多頭排列') {
      return `最新共同交易日顯示 SMA20 高於 SMA50，中期平均成本位於長期之上，趨勢偏向多方動能；前 19／49 日因區間內樣本不足，嚴格保留空白不補造數值。`;
    }
    if (metric.maSignal === '空頭排列') {
      return `最新共同交易日顯示 SMA20 低於 SMA50，中期平均成本位於長期之下，趨勢偏向空方壓力；前 19／49 日因區間內樣本不足，嚴格保留空白不補造數值。`;
    }
    if (metric.maSignal === '均線持平') {
      return `最新共同交易日 SMA20 與 SMA50 數值相等，處於短中期動能轉換觀察期。`;
    }
    return `目前共同有效交易日僅 ${analysis.commonTradingDays} 日，不足以同時計算 SMA20（需 20 日）與 SMA50（需 50 日），因此均線排列顯示「資料不足」。`;
  })();

  const signalClass =
    metric?.maSignal === '多頭排列'
      ? 'text-[#C81E1E]'
      : metric?.maSignal === '空頭排列'
      ? 'text-[#15803D]'
      : 'text-slate-600';

  if (!meta) return null;

  return (
    <section
      id="moving-average"
      aria-labelledby="ma-chart-title"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 scroll-mt-20"
    >
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-5">
        <div>
          <h2 id="ma-chart-title" className="text-base sm:text-lg font-semibold text-slate-900">
            {canShowVolume ? 'SMA20 / SMA50 均線與量價圖' : 'SMA20 / SMA50 移動平均線走勢圖'}
          </h2>
          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-slate-700">
              {meta.symbol} {meta.name}
            </span>
            <span aria-hidden="true">·</span>
            <span>{meta.sector}</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">{analysis.sourceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>依選取區間共同交易日計算（缺值顯示不適用）</span>
          </p>
        </div>

        {/* 標的切換分頁 */}
        <div
          className="inline-flex flex-wrap items-center p-0.5 bg-slate-100 rounded-lg self-start shrink-0"
          role="tablist"
          aria-label="選擇均線分析標的"
        >
          {analysis.symbols.map((sym) => {
            const item = analysis.catalogMap[sym];
            if (!item) return null;
            const active = sym === safeSymbol;
            return (
              <button
                key={sym}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeSymbol(sym)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className="font-mono tabular-nums">{item.symbol}</span>{' '}
                <span>{item.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 均線顯示開關與最新數值 */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3.5 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSma20((v) => !v)}
            aria-pressed={showSma20}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
              showSma20
                ? 'border-blue-200 bg-blue-50/60 text-slate-900'
                : 'border-slate-200 bg-white text-slate-400 hover:text-slate-600'
            }`}
          >
            <span
              className="w-3 h-0.5 rounded-full"
              style={{ backgroundColor: showSma20 ? MA_COLORS.sma20 : '#CBD5E1' }}
            />
            <span>SMA20（20日）</span>
            <span className="font-mono tabular-nums text-slate-600">
              {metric?.latestSma20 != null
                ? formatPrice(metric.latestSma20, 2)
                : NOT_AVAILABLE_TEXT}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowSma50((v) => !v)}
            aria-pressed={showSma50}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
              showSma50
                ? 'border-amber-200 bg-amber-50/60 text-slate-900'
                : 'border-slate-200 bg-white text-slate-400 hover:text-slate-600'
            }`}
          >
            <span
              className="w-3 h-0.5 rounded-full"
              style={{ backgroundColor: showSma50 ? MA_COLORS.sma50 : '#CBD5E1' }}
            />
            <span>SMA50（50日）</span>
            <span className="font-mono tabular-nums text-slate-600">
              {metric?.latestSma50 != null
                ? formatPrice(metric.latestSma50, 2)
                : NOT_AVAILABLE_TEXT}
            </span>
          </button>

          {canShowVolume && (
            <button
              type="button"
              onClick={() => setShowVolume((v) => !v)}
              aria-pressed={showVolume}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                showVolume
                  ? 'border-slate-300 bg-slate-100 text-slate-900'
                  : 'border-slate-200 bg-white text-slate-400 hover:text-slate-600'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-xs"
                style={{ backgroundColor: showVolume ? '#94A3B8' : '#E2E8F0' }}
              />
              <span>成交量（張）</span>
            </button>
          )}
        </div>

        {metric && (
          <div className="text-xs flex items-center gap-2">
            <span className="text-slate-500">SMA20 / SMA50 狀態：</span>
            <span className={`font-semibold ${signalClass}`}>{metric.maSignal}</span>
          </div>
        )}
      </div>

      {/* 主圖表 */}
      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={bars} margin={{ top: 8, right: 16, left: 4, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={formatShortDate}
              tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
              tickLine={false}
              axisLine={{ stroke: '#CBD5E1' }}
              minTickGap={36}
            />
            <YAxis
              yAxisId="price"
              tickFormatter={(val: number) => formatPrice(val, 0)}
              tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
              tickLine={false}
              axisLine={false}
              width={56}
              domain={['auto', 'auto']}
            />
            {effectiveShowVolume && (
              <YAxis
                yAxisId="volume"
                orientation="right"
                hide
                domain={[0, (dataMax: number) => Math.max(dataMax * 4, 1)]}
              />
            )}
            <Tooltip
              content={
                <CustomMaTooltip
                  decimals={meta.tickDecimals}
                  hasOhlc={analysis.hasOhlc}
                  showSma20={showSma20}
                  showSma50={showSma50}
                  showVolume={effectiveShowVolume}
                />
              }
              cursor={{ stroke: '#94A3B8', strokeWidth: 1, strokeDasharray: '3 3' }}
            />
            {effectiveShowVolume && (
              <Bar
                yAxisId="volume"
                dataKey="volumeLots"
                name="成交量（張）"
                fill={MA_COLORS.volume}
                fillOpacity={0.55}
                isAnimationActive={false}
              />
            )}
            <Line
              yAxisId="price"
              type="monotone"
              dataKey="close"
              name="收盤價"
              stroke={MA_COLORS.close}
              strokeWidth={1.8}
              dot={false}
              activeDot={{ r: 3.5, stroke: '#FFFFFF', strokeWidth: 1.5 }}
              isAnimationActive={false}
            />
            {showSma20 && (
              <Line
                yAxisId="price"
                type="monotone"
                dataKey="sma20"
                name="SMA20"
                stroke={MA_COLORS.sma20}
                strokeWidth={1.6}
                dot={false}
                isAnimationActive={false}
                connectNulls={false}
              />
            )}
            {showSma50 && (
              <Line
                yAxisId="price"
                type="monotone"
                dataKey="sma50"
                name="SMA50"
                stroke={MA_COLORS.sma50}
                strokeWidth={1.7}
                strokeDasharray="5 3"
                dot={false}
                isAnimationActive={false}
                connectNulls={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* 教學判讀提示 */}
      <div className="mt-4 pt-3.5 border-t border-slate-100 text-xs leading-relaxed text-slate-600">
        <span className="font-semibold text-slate-800 mr-1.5">均線判讀說明：</span>
        {signalExplanation}
      </div>
    </section>
  );
}
