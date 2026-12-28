import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnalysisResult, StockMeta, StockSymbol } from '../data/syntheticStocks';
import {
  formatNullableSignedPercent,
  formatPrice,
  formatShortDate,
  getTwChangeColorClass,
} from '../utils/formatters';

interface PerformanceChartProps {
  analysis: AnalysisResult;
}

type ChartMode = 'index' | 'return';

interface TooltipPayloadItem {
  dataKey?: string;
  value?: number | null;
  payload?: Record<string, number | string>;
}

function CustomPerformanceTooltip({
  active,
  payload,
  label,
  mode,
  symbols,
  catalogMap,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  mode: ChartMode;
  symbols: StockSymbol[];
  catalogMap: Record<StockSymbol, StockMeta>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload ?? {};

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-md px-3.5 py-2.5 text-xs min-w-[206px]">
      <div className="font-mono font-semibold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100 tabular-nums">
        {label}
      </div>
      <div className="space-y-1.5">
        {symbols.map((sym) => {
          const meta = catalogMap[sym];
          if (!meta) return null;
          const rawRet = Number(row[`${sym}_return`] ?? 0);
          const rawIdx = Number(row[`${sym}_index`] ?? 100);
          const rawClose = Number(row[`${sym}_close`] ?? 0);
          return (
            <div key={sym} className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="inline-block w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                />
                <span className="font-medium text-slate-700 whitespace-nowrap">
                  {meta.shortName}
                </span>
                <span className="font-mono text-slate-400 tabular-nums">{sym}</span>
              </div>
              <div className="text-right font-mono tabular-nums whitespace-nowrap">
                {mode === 'index' ? (
                  <>
                    <span className="font-semibold text-slate-900">{rawIdx.toFixed(2)}</span>
                    <span className="text-slate-400 ml-1.5">
                      ({formatPrice(rawClose, meta.tickDecimals)})
                    </span>
                  </>
                ) : (
                  <>
                    <span className={`font-semibold ${getTwChangeColorClass(rawRet)}`}>
                      {formatNullableSignedPercent(rawRet)}
                    </span>
                    <span className="text-slate-400 ml-1.5">
                      ({formatPrice(rawClose, meta.tickDecimals)})
                    </span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PerformanceChart({ analysis }: PerformanceChartProps) {
  // 預設顯示第四階段要求的「起始值 100 標準化績效」
  const [mode, setMode] = useState<ChartMode>('index');
  const [focusedSymbol, setFocusedSymbol] = useState<StockSymbol | null>(null);

  const handleToggleFocus = (symbol: StockSymbol) => {
    setFocusedSymbol((prev) => (prev === symbol ? null : symbol));
  };

  return (
    <section
      id="performance"
      aria-labelledby="performance-chart-title"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 scroll-mt-20"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-5">
        <div>
          <h2
            id="performance-chart-title"
            className="text-base sm:text-lg font-semibold text-slate-900"
          >
            {mode === 'index' ? '標準化績效走勢（起始值 = 100）' : '區間累積報酬率比較'}
          </h2>
          <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono tabular-nums">
              {analysis.startDate} ～ {analysis.endDate}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              共同有效交易日 {analysis.commonTradingDays} 日
            </span>
            {analysis.droppedNonCommonDatesCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 font-medium">
                  已排除 {analysis.droppedNonCommonDatesCount} 個非共同交易日
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-medium text-slate-700">{analysis.sourceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>價格調整：{analysis.priceAdjustmentLabel}</span>
          </p>
        </div>

        <div
          className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg self-start shrink-0"
          role="group"
          aria-label="績效圖顯示模式"
        >
          <button
            type="button"
            onClick={() => setMode('index')}
            aria-pressed={mode === 'index'}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              mode === 'index'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            標準化績效 (=100)
          </button>
          <button
            type="button"
            onClick={() => setMode('return')}
            aria-pressed={mode === 'return'}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              mode === 'return'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            累積報酬率 (%)
          </button>
        </div>
      </div>

      {/* 可點擊圖例，支援單一標的聚焦 */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          {analysis.metrics.map((m) => {
            const isDimmed = focusedSymbol !== null && focusedSymbol !== m.symbol;
            return (
              <button
                key={m.symbol}
                type="button"
                onClick={() => handleToggleFocus(m.symbol)}
                aria-pressed={focusedSymbol === m.symbol}
                className={`inline-flex items-center gap-2 px-2.5 py-1 text-xs rounded-md border transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  focusedSymbol === m.symbol
                    ? 'border-slate-400 bg-slate-50 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
              >
                <span
                  className="inline-block w-3 h-0.5 rounded-full shrink-0"
                  style={{ backgroundColor: m.color }}
                  aria-hidden="true"
                />
                <span className="font-mono font-medium tabular-nums">{m.symbol}</span>
                <span>{m.name}</span>
                {mode === 'index' ? (
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {m.endingNormalizedIndex.toFixed(2)}
                  </span>
                ) : (
                  <span
                    className={`font-mono font-semibold tabular-nums ${getTwChangeColorClass(
                      m.cumulativeReturnPct,
                    )}`}
                  >
                    {formatNullableSignedPercent(m.cumulativeReturnPct)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {focusedSymbol && (
          <button
            type="button"
            onClick={() => setFocusedSymbol(null)}
            className="text-xs text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
          >
            顯示全部線段
          </button>
        )}
      </div>

      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={analysis.performanceRows}
            margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
          >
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
              tickFormatter={(val: number) =>
                mode === 'return' ? `${val > 0 ? '+' : ''}${val.toFixed(0)}%` : val.toFixed(0)
              }
              tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
              tickLine={false}
              axisLine={false}
              width={56}
              domain={['auto', 'auto']}
            />
            <ReferenceLine
              y={mode === 'index' ? 100 : 0}
              stroke="#94A3B8"
              strokeDasharray="4 4"
            />
            <Tooltip
              content={
                <CustomPerformanceTooltip
                  mode={mode}
                  symbols={analysis.symbols}
                  catalogMap={analysis.catalogMap}
                />
              }
              cursor={{ stroke: '#94A3B8', strokeWidth: 1, strokeDasharray: '3 3' }}
            />
            {analysis.symbols.map((sym) => {
              const meta = analysis.catalogMap[sym];
              if (!meta) return null;
              const isDimmed = focusedSymbol !== null && focusedSymbol !== sym;
              const isFocused = focusedSymbol === sym;
              return (
                <Line
                  key={sym}
                  type="monotone"
                  dataKey={mode === 'index' ? `${sym}_index` : `${sym}_return`}
                  name={meta.name}
                  stroke={meta.color}
                  strokeWidth={isFocused ? 2.8 : 2}
                  strokeOpacity={isDimmed ? 0.18 : 1}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: '#FFFFFF' }}
                  isAnimationActive={false}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
