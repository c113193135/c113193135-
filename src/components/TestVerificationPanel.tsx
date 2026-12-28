import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  TestCategory,
  TestSuiteRunSummary,
  createNotRunSummary,
  runVerificationSuite,
} from '../tests/verificationSuite';

interface TestVerificationPanelProps {
  onBackToDashboard?: () => void;
  embedded?: boolean;
}

type FilterCategory = 'ALL' | TestCategory;

export function TestVerificationPanel({
  onBackToDashboard,
  embedded = false,
}: TestVerificationPanelProps) {
  const [summary, setSummary] = useState<TestSuiteRunSummary>(() => createNotRunSummary());
  const [category, setCategory] = useState<FilterCategory>('ALL');
  const [runError, setRunError] = useState<string | null>(null);

  const executeSuite = () => {
    try {
      setRunError(null);
      const next = runVerificationSuite();
      setSummary(next);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : String(err));
      setSummary(createNotRunSummary());
    }
  };

  // 掛載時即時執行一次真實測試套件，絕不硬編碼成功狀態
  useEffect(() => {
    executeSuite();
  }, []);

  const handleReset = () => {
    setRunError(null);
    setSummary(createNotRunSummary());
  };

  const filteredResults = useMemo(() => {
    if (category === 'ALL') return summary.results;
    return summary.results.filter((r) => r.category === category);
  }, [summary.results, category]);

  const categories: Array<{ id: FilterCategory; label: string }> = [
    { id: 'ALL', label: `全部（${summary.results.length}）` },
    { id: '指標公式', label: '指標公式' },
    { id: 'CSV 驗證', label: 'CSV 驗證' },
    { id: '邊界與對齊', label: '邊界與對齊' },
  ];

  const renderStatus = (status: TestSuiteRunSummary['results'][number]['status']) => {
    if (status === 'PASS') {
      return (
        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>PASS</span>
        </span>
      );
    }
    if (status === 'FAIL') {
      return (
        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-red-800 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" aria-hidden="true" />
          <span>FAIL</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-slate-500 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
        <span>未執行</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {!embedded && onBackToDashboard && (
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
                自動測試與視覺化驗收面板
              </h1>
              <p className="text-sm text-slate-600 mt-1.5">
                即時呼叫正式環境的金融指標函式與 CSV 驗證器執行固定測試案例，逐筆比對預期值與實際計算值（絕不硬編碼成功結果）。
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
              {summary.executedAt
                ? `最後執行：${summary.executedAt} · 總耗時 ${summary.totalDurationMs.toFixed(2)} ms`
                : '狀態：尚未執行測試'}
            </div>
          </div>
        </div>
      )}

      {/* 統計摘要列 */}
      <section aria-label="測試執行摘要" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500">測試案例總數</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1.5">
            {summary.results.length}
          </div>
        </article>
        <article className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500">通過（PASS）</div>
          <div className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-1.5">
            {summary.passed}
          </div>
        </article>
        <article className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500">失敗（FAIL）</div>
          <div
            className={`font-mono text-2xl font-semibold tabular-nums mt-1.5 ${
              summary.failed > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {summary.failed}
          </div>
        </article>
        <article className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500">未執行</div>
          <div
            className={`font-mono text-2xl font-semibold tabular-nums mt-1.5 ${
              summary.notRun > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {summary.notRun}
          </div>
        </article>
      </section>

      {runError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-xs text-red-900"
        >
          無法執行測試套件：{runError}（已將狀態標示為未執行）
        </div>
      )}

      {/* 控制列與結果表格 */}
      <section
        aria-label="自動測試結果明細"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div
            role="group"
            aria-label="篩選測試類別"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
          >
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                aria-pressed={category === cat.id}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  category === cat.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={executeSuite}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>執行自動測試</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>重設為未執行</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[880px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th scope="col" className="py-3 px-4 text-left whitespace-nowrap">編號</th>
                <th scope="col" className="py-3 px-4 text-left whitespace-nowrap">類別</th>
                <th scope="col" className="py-3 px-4 text-left">測試項目與固定輸入</th>
                <th scope="col" className="py-3 px-4 text-left">預期值</th>
                <th scope="col" className="py-3 px-4 text-left">實際計算值</th>
                <th scope="col" className="py-3 px-4 text-left whitespace-nowrap">狀態</th>
                <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">耗時 (ms)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredResults.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/75 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                    {row.id}
                  </td>
                  <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                    {row.category}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{row.name}</div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      {row.inputSummary}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700 tabular-nums">
                    {row.expectedDisplay}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-900 tabular-nums">
                    <div>{row.actualDisplay}</div>
                    {row.errorMessage && (
                      <div className="text-[11px] text-red-700 mt-0.5">{row.errorMessage}</div>
                    )}
                  </td>
                  <td className="py-3 px-4">{renderStatus(row.status)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {row.durationMs !== null ? row.durationMs.toFixed(3) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
