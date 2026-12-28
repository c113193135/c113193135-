import { AnalysisResult } from '../data/syntheticStocks';
import {
  formatNullablePercent,
  formatNullableSignedPercent,
} from '../utils/formatters';

interface RuleBasedInsightsProps {
  analysis: AnalysisResult;
  onSelectSymbol: (symbol: AnalysisResult['symbols'][number]) => void;
}

export function RuleBasedInsights({ analysis, onSelectSymbol }: RuleBasedInsightsProps) {
  const { metrics, portfolioSummary, commonTradingDays, validObservationCount } = analysis;

  // 1. 相對績效規則解讀
  const performanceInsight = (() => {
    const valid = metrics.filter((m) => m.cumulativeReturnPct !== null);
    if (valid.length === 0) {
      return '目前共同有效交易日不足 2 日，無法比較相對績效（不適用）。';
    }
    if (valid.length === 1) {
      const m = valid[0];
      const trendText =
        m.cumulativeReturnPct! > 0
          ? '呈現正報酬'
          : m.cumulativeReturnPct! < 0
          ? '呈現負報酬'
          : '與期初持平';
      return `在 ${commonTradingDays} 個共同交易日內，${m.symbol}（${m.name}）累積報酬為 ${formatNullableSignedPercent(
        m.cumulativeReturnPct,
      )}，期末標準化指數為 ${m.endingNormalizedIndex.toFixed(2)}，整體${trendText}。`;
    }
    const sorted = [...valid].sort((a, b) => b.cumulativeReturnPct! - a.cumulativeReturnPct!);
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    const spread = best.cumulativeReturnPct! - worst.cumulativeReturnPct!;
    return `在 ${commonTradingDays} 個共同交易日內，${best.symbol}（${best.name}）表現相對領先，累積報酬 ${formatNullableSignedPercent(
      best.cumulativeReturnPct,
    )}（期末指數 ${best.endingNormalizedIndex.toFixed(2)}）；${worst.symbol}（${worst.name}）為 ${formatNullableSignedPercent(
      worst.cumulativeReturnPct,
    )}，兩者報酬差距達 ${spread.toFixed(2)} 個百分點。等權重平均報酬為 ${formatNullableSignedPercent(
      portfolioSummary.avgCumulativeReturnPct,
    )}。`;
  })();

  // 2. 波動風險規則解讀
  const volatilityInsight = (() => {
    const valid = metrics.filter((m) => m.annualizedVolatilityPct !== null);
    if (valid.length === 0) {
      return '目前共同有效交易日少於 3 日（不足 2 筆日報酬率），無法計算年化波動率（不適用）。';
    }
    if (valid.length === 1) {
      const m = valid[0];
      const level =
        m.annualizedVolatilityPct! >= 30
          ? '波動幅度相對偏高'
          : m.annualizedVolatilityPct! >= 20
          ? '波動幅度屬於中等水準'
          : '波動幅度相對溫和';
      return `${m.symbol}（${m.name}）年化波動率為 ${formatNullablePercent(
        m.annualizedVolatilityPct,
      )}，以日報酬率樣本標準差年化觀察，${level}。`;
    }
    const sorted = [...valid].sort(
      (a, b) => a.annualizedVolatilityPct! - b.annualizedVolatilityPct!,
    );
    const lowest = sorted[0];
    const highest = sorted[sorted.length - 1];
    const bestSharpe = portfolioSummary.bestSharpeStock;
    const sharpeNote =
      bestSharpe && bestSharpe.sharpeRatio !== null
        ? `若合併考慮風險調整後報酬，區間內以 ${bestSharpe.symbol} 的夏普值（${bestSharpe.sharpeRatio.toFixed(
            2,
          )}）最高。`
        : '';
    return `區間內價格波動最小者為 ${lowest.symbol}（${lowest.name}，年化波動率 ${formatNullablePercent(
      lowest.annualizedVolatilityPct,
    )}），最高者為 ${highest.symbol}（${highest.name}，${formatNullablePercent(
      highest.annualizedVolatilityPct,
    )}）。${sharpeNote}`;
  })();

  // 3. 回撤承受度規則解讀（正的損失幅度）
  const drawdownInsight = (() => {
    const valid = metrics.filter((m) => m.maxDrawdownPct !== null);
    if (valid.length === 0) {
      return '資料不足，無法計算最大回撤損失幅度（不適用）。';
    }
    const sorted = [...valid].sort((a, b) => b.maxDrawdownPct! - a.maxDrawdownPct!);
    const deepest = sorted[0];
    const shallowest = sorted[sorted.length - 1];
    const dateRange =
      deepest.maxDrawdownPeakDate && deepest.maxDrawdownTroughDate
        ? `（${deepest.maxDrawdownPeakDate} 高點至 ${deepest.maxDrawdownTroughDate} 低點）`
        : '';
    if (valid.length === 1) {
      return `${deepest.symbol}（${deepest.name}）相對歷史高點的最大損失幅度為 ${formatNullablePercent(
        deepest.maxDrawdownPct,
      )}${dateRange}，衡量持有期間可能承受的最深帳面拉回。`;
    }
    return `回撤壓力最大者為 ${deepest.symbol}（${deepest.name}），最大損失幅度達 ${formatNullablePercent(
      deepest.maxDrawdownPct,
    )}${dateRange}；最淺者為 ${shallowest.symbol}（${shallowest.name}，${formatNullablePercent(
      shallowest.maxDrawdownPct,
    )}），顯示各標的抗跌特性存在差異。`;
  })();

  // 4. SMA20 / SMA50 結構規則解讀
  const trendInsight = (() => {
    const bullish = metrics.filter((m) => m.maSignal === '多頭排列');
    const bearish = metrics.filter((m) => m.maSignal === '空頭排列');
    const insufficient = metrics.filter((m) => m.maSignal === '資料不足');

    if (insufficient.length === metrics.length) {
      return `目前共同交易日僅 ${commonTradingDays} 日，未達 50 日門檻，所有標的之 SMA20／SMA50 排列狀態皆標示為「資料不足」。`;
    }

    const parts: string[] = [];
    if (bullish.length > 0) {
      parts.push(`SMA20 高於 SMA50（多頭排列）：${bullish.map((m) => m.symbol).join('、')}`);
    }
    if (bearish.length > 0) {
      parts.push(`SMA20 低於 SMA50（空頭排列）：${bearish.map((m) => m.symbol).join('、')}`);
    }
    if (insufficient.length > 0) {
      parts.push(`資料不足：${insufficient.map((m) => m.symbol).join('、')}`);
    }
    return `就區間期末均線結構觀察，${parts.join('；')}。均線排列屬落後統計指標，僅反映歷史價格重心變化。`;
  })();

  return (
    <section
      id="insights"
      aria-labelledby="insights-title"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 scroll-mt-20 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h2 id="insights-title" className="text-base sm:text-lg font-semibold text-slate-900">
            規則式相對績效與風險解讀
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            依確定性量化規則即時彙整分析結果，僅供客觀比較參考，不提供買賣指令或投資建議。
          </p>
        </div>
        <div className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
          {analysis.sourceLabel} · {analysis.startDate} ～ {analysis.endDate} · 有效筆數{' '}
          {validObservationCount} 筆
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed text-slate-700">
        <article className="border border-slate-100 bg-slate-50/70 rounded-lg p-4 space-y-1.5">
          <h3 className="font-semibold text-slate-900">01. 相對績效比較</h3>
          <p>{performanceInsight}</p>
        </article>

        <article className="border border-slate-100 bg-slate-50/70 rounded-lg p-4 space-y-1.5">
          <h3 className="font-semibold text-slate-900">02. 年化波動與風險效率</h3>
          <p>{volatilityInsight}</p>
        </article>

        <article className="border border-slate-100 bg-slate-50/70 rounded-lg p-4 space-y-1.5">
          <h3 className="font-semibold text-slate-900">03. 回撤承受度觀察</h3>
          <p>{drawdownInsight}</p>
        </article>

        <article className="border border-slate-100 bg-slate-50/70 rounded-lg p-4 space-y-1.5">
          <h3 className="font-semibold text-slate-900">04. 均線結構摘要</h3>
          <p>{trendInsight}</p>
        </article>
      </div>

      {/* 快速切換焦點標的列 */}
      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-slate-500">同步切換焦點標的（連動均線與回撤圖）：</span>
          {metrics.map((m) => (
            <button
              key={m.symbol}
              type="button"
              onClick={() => onSelectSymbol(m.symbol)}
              className="font-mono tabular-nums text-blue-700 hover:text-blue-900 hover:underline cursor-pointer"
            >
              {m.symbol} {m.name}
            </button>
          ))}
        </div>
        <span className="text-slate-400">價格調整：{analysis.priceAdjustmentLabel}</span>
      </div>
    </section>
  );
}
