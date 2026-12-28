import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnalysisResult, StockMeta, StockSymbol } from '../data/syntheticStocks';
import { formatPrice, formatShortDate } from '../utils/formatters';

interface DrawdownChartProps {
  analysis: AnalysisResult;
  activeSymbol: StockSymbol;
  onChangeSymbol: (symbol: StockSymbol) => void;
}

type DrawdownViewMode = 'all' | 'single';

interface DrawdownTooltipPayload {
  payload?: Record<string, number | string>;
}

function CustomDrawdownTooltip({
  active,
  payload,
  label,
  symbols,
  catalogMap,
}: {
  active?: boolean;
  payload?: DrawdownTooltipPayload[];
  label?: string;
  symbols: StockSymbol[];
  catalogMap: Record<StockSymbol, StockMeta>;
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const row = payload[0].payload;

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-md px-3.5 py-2.5 text-xs min-w-[220px]">
      <div className="font-mono font-semibold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100 tabular-nums">
        {label}
      </div>
      <div className="space-y-1.5">
        {symbols.map((sym) => {
          const meta = catalogMap[sym];
          if (!meta) return null;
          const ddVal = Number(row[`${sym}_dd`] ?? 0);
          const closeVal = Number(row[`${sym}_close`] ?? 0);
          const peakVal = Number(row[`${sym}_peak`] ?? 0);
          const peakDate = String(row[`${sym}_peakDate`] ?? '');
          return (
            <div key={sym} className="space-y-0.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="inline-block w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-slate-700">{meta.shortName}</span>
                  <span className="font-mono text-slate-400 tabular-nums">{sym}</span>
                </div>
                <span className="font-mono font-semibold tabular-nums text-[#15803D]">
                  {ddVal.toFixed(2)}%
                </span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 flex justify-between gap-2 pl-3.5">
                <span>收盤 {formatPrice(closeVal, meta.tickDecimals)}</span>
                <span>
                  高點 {formatPrice(peakVal, meta.tickDecimals)} ({peakDate.slice(5)})
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DrawdownChart({
  analysis,
  activeSymbol,
  onChangeSymbol,
}: DrawdownChartProps) {
  const [viewMode, setViewMode] = useState<DrawdownViewMode>('all');
  const [hiddenSymbols, setHiddenSymbols] = useState<Set<StockSymbol>>(new Set());

  const safeSymbol = analysis.symbols.includes(activeSymbol)
    ? activeSymbol
    : analysis.symbols[0];

  const toggleSymbol = (sym: StockSymbol) => {
    setHiddenSymbols((prev) => {
      const next = new Set(prev);
      if (next.has(sym)) {
        next.delete(sym);
      } else if (analysis.symbols.length - next.size > 1) {
        next.add(sym);
      }
      return next;
    });
  };

  const visibleSymbols =
    viewMode === 'single'
      ? [safeSymbol]
      : analysis.symbols.filter((sym) => !hiddenSymbols.has(sym));

  const activeMetric = analysis.metrics.find((m) => m.symbol === safeSymbol);

  return (
    <section
      id="drawdown"
      aria-labelledby="drawdown-chart-title"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col scroll-mt-20"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
        <div>
          <h2 id="drawdown-chart-title" className="text-base sm:text-lg font-semibold text-slate-900">
            歷史回撤走勢圖（損失幅度）
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            相對當期歷史高點之正值跌幅：0% 代表位於區間新高，數值越高表示當時承受的回撤壓力越大。
          </p>
        </div>

        <div
          className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg self-start shrink-0"
          role="group"
          aria-label="回撤圖檢視模式"
        >
          <button
            type="button"
            onClick={() => setViewMode('all')}
            aria-pressed={viewMode === 'all'}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            全標的比較
          </button>
          <button
            type="button"
            onClick={() => setViewMode('single')}
            aria-pressed={viewMode === 'single'}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'single'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            單一標的
          </button>
        </div>
      </div>

      {/* 圖例開關或單一標的切換 */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          {analysis.metrics.map((m) => {
            if (viewMode === 'single') {
              const isSelected = m.symbol === safeSymbol;
              return (
                <button
                  key={m.symbol}
                  type="button"
                  onClick={() => onChangeSymbol(m.symbol)}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: isSelected ? '#FFFFFF' : m.color }}
                    aria-hidden="true"
                  />
                  <span className="font-mono tabular-nums">{m.symbol}</span>
                  <span>{m.name}</span>
                </button>
              );
            }

            const hidden = hiddenSymbols.has(m.symbol);
            return (
              <button
                key={m.symbol}
                type="button"
                onClick={() => toggleSymbol(m.symbol)}
                aria-pressed={!hidden}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-opacity cursor-pointer ${
                  hidden
                    ? 'border-slate-200 bg-white text-slate-400 opacity-55 line-through'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  className="w-3 h-0.5 rounded-full shrink-0"
                  style={{ backgroundColor: m.color }}
                  aria-hidden="true"
                />
                <span className="font-mono tabular-nums">{m.symbol}</span>
                <span className="font-mono text-[#15803D] tabular-nums">
                  {m.maxDrawdownPct !== null ? `${m.maxDrawdownPct.toFixed(2)}%` : '不適用'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={analysis.drawdownRows} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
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
              tickFormatter={(val: number) => `${val.toFixed(0)}%`}
              tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
              tickLine={false}
              axisLine={false}
              width={48}
              domain={[0, 'auto']}
            />
            <Tooltip
              content={
                <CustomDrawdownTooltip
                  symbols={visibleSymbols}
                  catalogMap={analysis.catalogMap}
                />
              }
              cursor={{ stroke: '#94A3B8', strokeWidth: 1, strokeDasharray: '3 3' }}
            />
            {visibleSymbols.map((sym) => {
              const meta = analysis.catalogMap[sym];
              if (!meta) return null;
              return (
                <Area
                  key={sym}
                  type="monotone"
                  dataKey={`${sym}_dd`}
                  name={meta.name}
                  stroke={meta.color}
                  strokeWidth={viewMode === 'single' ? 2 : 1.75}
                  fill={meta.color}
                  fillOpacity={viewMode === 'single' ? 0.16 : 0.08}
                  dot={false}
                  activeDot={{ r: 3.5, strokeWidth: 2, stroke: '#FFFFFF' }}
                  isAnimationActive={false}
                />
              );
            })}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        {viewMode === 'single' && activeMetric && activeMetric.maxDrawdownPct !== null ? (
          <span>
            {activeMetric.symbol} 最大損失幅度{' '}
            <span className="font-mono font-semibold text-[#15803D] tabular-nums">
              {activeMetric.maxDrawdownPct.toFixed(2)}%
            </span>
            {activeMetric.maxDrawdownPeakDate && activeMetric.maxDrawdownTroughDate && (
              <span className="font-mono tabular-nums">
                （{activeMetric.maxDrawdownPeakDate} 高點 → {activeMetric.maxDrawdownTroughDate} 低點）
              </span>
            )}
          </span>
        ) : (
          <span>點擊上方圖例可隱藏或顯示各標的回撤曲線</span>
        )}
        <span className="font-mono tabular-nums">
          {analysis.sourceLabel} · 共同交易日 {analysis.commonTradingDays} 日
        </span>
      </div>
    </section>
  );
}
