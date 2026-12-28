import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { AnalysisResult, StockSymbol } from '../data/syntheticStocks';
import {
  NOT_AVAILABLE_TEXT,
  formatNullablePercent,
  formatNullableSignedPercent,
  getTwChangeColorClass,
} from '../utils/formatters';

interface RiskReturnChartProps {
  analysis: AnalysisResult;
  activeSymbol: StockSymbol;
  onSelectSymbol: (symbol: StockSymbol) => void;
}

type ReturnAxisMode = 'cumulative' | 'annualized';

interface ScatterPoint {
  symbol: StockSymbol;
  name: string;
  shortLabel: string;
  color: string;
  volatility: number;
  returnVal: number;
  sharpeRatio: number | null;
  maxDrawdownPct: number | null;
  endingNormalizedIndex: number;
  isActive: boolean;
}

function CustomRiskTooltip({
  active,
  payload,
  returnMode,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ScatterPoint }>;
  returnMode: ReturnAxisMode;
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) return null;
  const pt = payload[0].payload;

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-md px-3.5 py-2.5 text-xs min-w-[205px]">
      <div className="flex items-center gap-1.5 font-semibold text-slate-900 pb-1.5 mb-1.5 border-b border-slate-100">
        <span
          className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: pt.color }}
          aria-hidden="true"
        />
        <span className="font-mono tabular-nums">{pt.symbol}</span>
        <span>{pt.name}</span>
      </div>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex justify-between gap-4">
          <span className="font-sans text-slate-600">
            {returnMode === 'cumulative' ? '累積報酬率' : '年化報酬率'}
          </span>
          <span className={`font-semibold ${getTwChangeColorClass(pt.returnVal)}`}>
            {formatNullableSignedPercent(pt.returnVal)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="font-sans text-slate-600">年化波動率</span>
          <span className="text-slate-900">{formatNullablePercent(pt.volatility)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="font-sans text-slate-600">最大回撤 (損失)</span>
          <span className="text-[#15803D]">
            {formatNullablePercent(pt.maxDrawdownPct)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="font-sans text-slate-600">夏普值</span>
          <span className="text-slate-900">
            {pt.sharpeRatio !== null ? pt.sharpeRatio.toFixed(2) : NOT_AVAILABLE_TEXT}
          </span>
        </div>
        <div className="flex justify-between gap-4 pt-1 border-t border-slate-100 text-[11px] text-slate-500">
          <span className="font-sans">期末指數 (=100)</span>
          <span>{pt.endingNormalizedIndex.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}

export function RiskReturnChart({
  analysis,
  activeSymbol,
  onSelectSymbol,
}: RiskReturnChartProps) {
  const [returnMode, setReturnMode] = useState<ReturnAxisMode>('cumulative');
  const [hiddenSymbols, setHiddenSymbols] = useState<Set<StockSymbol>>(new Set());

  const toggleSymbolVisibility = (sym: StockSymbol) => {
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

  const points: ScatterPoint[] = useMemo(() => {
    return analysis.metrics
      .filter((m) => {
        if (hiddenSymbols.has(m.symbol)) return false;
        const retVal =
          returnMode === 'cumulative' ? m.cumulativeReturnPct : m.annualizedReturnPct;
        return m.annualizedVolatilityPct !== null && retVal !== null;
      })
      .map((m) => {
        const retVal =
          returnMode === 'cumulative' ? m.cumulativeReturnPct! : m.annualizedReturnPct!;
        return {
          symbol: m.symbol,
          name: m.name,
          shortLabel: m.symbol,
          color: m.color,
          volatility: Number(m.annualizedVolatilityPct!.toFixed(2)),
          returnVal: Number(retVal.toFixed(2)),
          sharpeRatio: m.sharpeRatio,
          maxDrawdownPct: m.maxDrawdownPct,
          endingNormalizedIndex: m.endingNormalizedIndex,
          isActive: m.symbol === activeSymbol,
        };
      });
  }, [analysis.metrics, hiddenSymbols, returnMode, activeSymbol]);

  const avgVol = useMemo(() => {
    if (points.length === 0) return null;
    return points.reduce((sum, p) => sum + p.volatility, 0) / points.length;
  }, [points]);

  const avgRet = useMemo(() => {
    if (points.length === 0) return null;
    return points.reduce((sum, p) => sum + p.returnVal, 0) / points.length;
  }, [points]);

  const hasEnoughData = points.length > 0;

  return (
    <section
      id="risk-return"
      aria-labelledby="risk-return-title"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col scroll-mt-20"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
        <div>
          <h2 id="risk-return-title" className="text-base sm:text-lg font-semibold text-slate-900">
            報酬與風險比較圖
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            橫軸為年化波動率（樣本標準差 × √252），越靠左上角代表單位波動下報酬較高；點擊圓點可連動個股圖表。
          </p>
        </div>

        <div
          className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg self-start shrink-0"
          role="group"
          aria-label="報酬軸指標切換"
        >
          <button
            type="button"
            onClick={() => setReturnMode('cumulative')}
            aria-pressed={returnMode === 'cumulative'}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              returnMode === 'cumulative'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            累積報酬
          </button>
          <button
            type="button"
            onClick={() => setReturnMode('annualized')}
            aria-pressed={returnMode === 'annualized'}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              returnMode === 'annualized'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            年化報酬
          </button>
        </div>
      </div>

      {/* 可切換圖例 */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {analysis.metrics.map((m) => {
          const hidden = hiddenSymbols.has(m.symbol);
          return (
            <button
              key={m.symbol}
              type="button"
              onClick={() => toggleSymbolVisibility(m.symbol)}
              aria-pressed={!hidden}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-opacity cursor-pointer ${
                hidden
                  ? 'border-slate-200 bg-white text-slate-400 opacity-55 line-through'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: m.color }}
                aria-hidden="true"
              />
              <span className="font-mono tabular-nums">{m.symbol}</span>
            </button>
          );
        })}
      </div>

      {hasEnoughData ? (
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 20, right: 28, left: 6, bottom: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                type="number"
                dataKey="volatility"
                name="年化波動率"
                unit="%"
                domain={['auto', 'auto']}
                tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                tickLine={false}
                axisLine={{ stroke: '#CBD5E1' }}
                label={{
                  value: '年化波動率 (%)',
                  position: 'insideBottom',
                  offset: -10,
                  fill: '#64748B',
                  fontSize: 11,
                }}
              />
              <YAxis
                type="number"
                dataKey="returnVal"
                name="報酬率"
                unit="%"
                domain={['auto', 'auto']}
                tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                tickLine={false}
                axisLine={false}
                width={52}
              />
              <ZAxis range={[130, 130]} />
              <ReferenceLine y={0} stroke="#CBD5E1" strokeDasharray="3 3" />
              {points.length > 1 && avgVol !== null && (
                <ReferenceLine x={avgVol} stroke="#94A3B8" strokeDasharray="4 4" />
              )}
              {points.length > 1 && avgRet !== null && (
                <ReferenceLine y={avgRet} stroke="#94A3B8" strokeDasharray="4 4" />
              )}
              <Tooltip
                cursor={{ strokeDasharray: '3 3', stroke: '#94A3B8' }}
                content={<CustomRiskTooltip returnMode={returnMode} />}
              />
              {points.map((pt) => (
                <Scatter
                  key={pt.symbol}
                  name={pt.symbol}
                  data={[pt]}
                  fill={pt.color}
                  stroke={pt.isActive ? '#0F172A' : '#FFFFFF'}
                  strokeWidth={pt.isActive ? 2.5 : 1.5}
                  onClick={() => onSelectSymbol(pt.symbol)}
                  style={{ cursor: 'pointer' }}
                  isAnimationActive={false}
                >
                  <LabelList
                    dataKey="shortLabel"
                    position="top"
                    offset={8}
                    style={{
                      fill: '#0F172A',
                      fontSize: 11,
                      fontFamily: 'IBM Plex Mono, monospace',
                      fontWeight: pt.isActive ? 700 : 500,
                    }}
                  />
                </Scatter>
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="h-[240px] border border-dashed border-slate-200 rounded-lg flex items-center justify-center text-center px-6">
          <div className="space-y-1">
            <div className="text-sm font-medium text-slate-800">資料不足，無法繪製報酬與風險分布</div>
            <div className="text-xs text-slate-500">
              年化波動率至少需要 3 個共同有效交易日（2 筆日報酬率），目前請放寬日期篩選範圍。
            </div>
          </div>
        </div>
      )}

      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>虛線十字代表目前顯示標的之平均值（波動率與報酬率）</span>
        <span className="font-mono tabular-nums">
          {analysis.sourceLabel} · 共同交易日 {analysis.commonTradingDays} 日
        </span>
      </div>
    </section>
  );
}
