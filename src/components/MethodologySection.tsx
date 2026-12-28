import { RISK_FREE_RATE, SYNTHETIC_SEED } from '../data/syntheticStocks';

export function MethodologySection() {
  return (
    <section
      id="methodology"
      aria-labelledby="methodology-title"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 scroll-mt-20"
    >
      <div className="mb-4">
        <h2 id="methodology-title" className="text-base font-semibold text-slate-900">
          金融分析公式、資料對齊與價格調整說明
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          所有計算已拆分為獨立純函式模組，嚴格以共同有效交易日對齊，樣本不足時顯示「不適用」。
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs leading-relaxed text-slate-600 pt-2 border-t border-slate-100">
        <div>
          <h3 className="font-semibold text-slate-900 mb-1.5">01. 共同交易日對齊與均線</h3>
          <p>
            多股票比較會先取各標的在選取區間內的<strong>共同有效交易日期（交集）</strong>，不進行前向填補或補造缺值。
            起始值 <span className="font-mono">100</span> 標準化績效為{' '}
            <span className="font-mono">(收盤價 ÷ 期初收盤價) × 100</span>；
            <span className="font-mono">SMA20</span> 與 <span className="font-mono">SMA50</span>{' '}
            均嚴格於對齊後的區間內計算，不足 20／50 個交易日即顯示「不適用」。
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-slate-900 mb-1.5">02. 報酬與風險指標公式</h3>
          <ul className="space-y-1">
            <li>
              <span className="font-medium text-slate-800">累積報酬率</span>：（期末 − 期初）÷ 期初（至少 2 日）。
            </li>
            <li>
              <span className="font-medium text-slate-800">年化波動率</span>：日報酬率<strong>樣本標準差（n−1）</strong> ×{' '}
              <span className="font-mono">√252</span>（至少 3 日／2 筆日報酬）。
            </li>
            <li>
              <span className="font-medium text-slate-800">最大回撤（MDD）</span>：（歷史高點 − 當期價格）÷ 歷史高點，以<strong>正的損失幅度</strong>呈現（例如 25.23% 代表最大下跌幅度 25.23%）。
            </li>
            <li>
              <span className="font-medium text-slate-800">夏普值</span>：（年化報酬率 −{' '}
              <span className="font-mono">{(RISK_FREE_RATE * 100).toFixed(2)}%</span>）÷ 年化波動率。
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-semibold text-slate-900 mb-1.5">03. 價格調整狀態與聲明</h3>
          <p>
            模擬資料（<span className="font-mono">Seed #{SYNTHETIC_SEED}</span>）為合成序列，不含真實股利與分割事件。
            上傳 CSV 時預設標示為「<strong>未知（未聲明調整狀態）</strong>」；若檔案係由{' '}
            <span className="font-mono">yfinance</span> 的{' '}
            <span className="font-mono">auto_adjust=True</span> 匯出，可於 CSV 面板切換標示為已還原調整價格。
          </p>
        </div>
      </div>
    </section>
  );
}
