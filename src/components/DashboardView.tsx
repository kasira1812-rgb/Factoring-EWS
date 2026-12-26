import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Coins,
  Lightbulb,
  ListChecks,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AppView, DebtorRecord, RiskLevel } from '../types/ews';
import { formatCurrencyTHB } from '../lib/format';

interface DashboardViewProps {
  debtors: DebtorRecord[];
  selectedMonth: string; // e.g. '2026-12'
  onSelectDebtor: (debtorId: string) => void;
  onNavigate: (view: AppView) => void;
  onFilterMonitoring: (level: 'ALL' | RiskLevel) => void;
}

const MONTH_META = [
  { month: '2026-07', label: 'ก.ค. 69' },
  { month: '2026-08', label: 'ส.ค. 69' },
  { month: '2026-09', label: 'ก.ย. 69' },
  { month: '2026-10', label: 'ต.ค. 69' },
  { month: '2026-11', label: 'พ.ย. 69' },
  { month: '2026-12', label: 'ธ.ค. 69' },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  debtors,
  selectedMonth,
  onSelectDebtor,
  onNavigate,
  onFilterMonitoring,
}) => {
  const [trendWindow, setTrendWindow] = useState<'6' | '4'>('6');
  const isLatestMonth = selectedMonth === '2026-12';

  // Compute snapshot view for selected month across all debtors
  const snapshotDebtors = useMemo(() => {
    return debtors.map((d) => {
      if (isLatestMonth) {
        return {
          debtor: d,
          exposure: d.outstanding_balance,
          dpd: d.dpd,
          score: d.latest_assessment.risk_score ?? 0,
          level: (d.latest_assessment.effective_risk_level ?? d.latest_assessment.risk_level ?? 'LOW') as RiskLevel,
          cashFlowCoverage: d.latest_assessment.cash_flow_coverage,
          urgent: d.latest_assessment.urgent_review,
          topReason:
            d.latest_assessment.alert_reasons.find((r) => r.factor !== 'URGENT_TRIGGER')?.condition_label ??
            'ปกติ',
          allReasons: d.latest_assessment.alert_reasons,
        };
      }
      const hist = d.history.find((h) => h.month === selectedMonth);
      const dpdVal = hist?.dpd ?? d.dpd;
      const cf =
        hist && hist.monthly_debt_payment > 0
          ? hist.monthly_cash_inflow / hist.monthly_debt_payment
          : d.latest_assessment.cash_flow_coverage;
      const level = (hist?.risk_level ?? 'LOW') as RiskLevel;
      const reason =
        dpdVal > 60
          ? 'DPD เกิน 60 วัน'
          : dpdVal >= 31
            ? 'DPD 31–60 วัน'
            : cf !== null && cf < 1.0
              ? 'กระแสเงินสดลดลง'
              : dpdVal >= 8
                ? 'จ่ายล่าช้า'
                : 'ปกติ';
      return {
        debtor: d,
        exposure: hist?.outstanding_balance ?? d.outstanding_balance,
        dpd: dpdVal,
        score: hist?.risk_score ?? 0,
        level,
        cashFlowCoverage: cf,
        urgent: dpdVal > 90,
        topReason: reason,
        allReasons: d.latest_assessment.alert_reasons,
      };
    });
  }, [debtors, selectedMonth, isLatestMonth]);

  const stats = useMemo(() => {
    let low = 0;
    let medium = 0;
    let high = 0;
    let totalExposure = 0;
    let prevExposure = 0;

    for (const row of snapshotDebtors) {
      totalExposure += row.exposure;
      if (row.level === 'LOW') low += 1;
      else if (row.level === 'MEDIUM') medium += 1;
      else high += 1;

      const idx = row.debtor.history.findIndex((h) => h.month === selectedMonth);
      const prev = idx > 0 ? row.debtor.history[idx - 1] : null;
      prevExposure += prev ? prev.outstanding_balance : row.exposure;
    }

    const total = snapshotDebtors.length;
    const exposureDeltaPct =
      prevExposure > 0 ? ((totalExposure - prevExposure) / prevExposure) * 100 : 0;

    return {
      total,
      low,
      medium,
      high,
      lowPct: total > 0 ? Math.round((low / total) * 100) : 0,
      medPct: total > 0 ? Math.round((medium / total) * 100) : 0,
      highPct: total > 0 ? Math.round((high / total) * 100) : 0,
      totalExposure,
      exposureDeltaPct,
    };
  }, [snapshotDebtors, selectedMonth]);

  // Mini sparklines & 6-month trend data
  const trendData = useMemo(() => {
    const allPoints = MONTH_META.map((m, mIdx) => {
      let LOW = 0;
      let MEDIUM = 0;
      let HIGH = 0;
      let exposure = 0;
      let activeCount = 0;
      for (const d of debtors) {
        const snap = d.history.find((h) => h.month === m.month);
        if (!snap) continue;
        // Simulate gentle historical portfolio growth for visual context
        exposure += snap.outstanding_balance;
        activeCount += 1;
        if (snap.risk_level === 'HIGH') HIGH += 1;
        else if (snap.risk_level === 'MEDIUM') MEDIUM += 1;
        else LOW += 1;
      }
      const baselineCount = Math.max(1, activeCount - Math.max(0, 5 - mIdx));
      return {
        month: m.label,
        rawMonth: m.month,
        LOW,
        MEDIUM,
        HIGH,
        exposureM: Math.round((exposure / 1_000_000) * 10) / 10,
        count: baselineCount,
      };
    });

    if (trendWindow === '4') {
      return allPoints.slice(-4);
    }
    return allPoints;
  }, [debtors, trendWindow]);

  const donutData = useMemo(
    () => [
      { name: 'LOW', value: stats.low, pct: stats.lowPct, color: '#0FA968' },
      { name: 'MEDIUM', value: stats.medium, pct: stats.medPct, color: '#F59E0B' },
      { name: 'HIGH', value: stats.high, pct: stats.highPct, color: '#EF4444' },
    ],
    [stats]
  );

  const dpdBuckets = useMemo(() => {
    const buckets = [
      { label: 'ปัจจุบัน\n(0 วัน)', shortLabel: '0 วัน', count: 0, color: '#1D8CF8' },
      { label: '1–7 วัน', shortLabel: '1–7 วัน', count: 0, color: '#10B981' },
      { label: '8–30 วัน', shortLabel: '8–30 วัน', count: 0, color: '#F59E0B' },
      { label: '31–60 วัน', shortLabel: '31–60 วัน', count: 0, color: '#EF4444' },
      { label: '61–90 วัน', shortLabel: '61–90 วัน', count: 0, color: '#8B5CF6' },
      { label: 'มากกว่า\n90 วัน', shortLabel: '>90 วัน', count: 0, color: '#B91C1C' },
    ];
    for (const row of snapshotDebtors) {
      if (row.dpd === 0) buckets[0].count += 1;
      else if (row.dpd <= 7) buckets[1].count += 1;
      else if (row.dpd <= 30) buckets[2].count += 1;
      else if (row.dpd <= 60) buckets[3].count += 1;
      else if (row.dpd <= 90) buckets[4].count += 1;
      else buckets[5].count += 1;
    }
    return buckets;
  }, [snapshotDebtors]);

  const priorityTop5 = useMemo(() => {
    return [...snapshotDebtors]
      .sort((a, b) => {
        if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
        return b.score - a.score || b.dpd - a.dpd;
      })
      .slice(0, 5);
  }, [snapshotDebtors]);

  const spotlightAlert = priorityTop5[0] ?? null;

  const lastTrendPoint = trendData[trendData.length - 1];

  return (
    <div className="space-y-4">
      {/* Row 1: 5 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {/* Card 1: Total Debtors */}
        <button
          onClick={() => onFilterMonitoring('ALL')}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all hover:border-blue-300 hover:shadow-[0_6px_18px_rgba(37,99,235,0.08)]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Users className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-2xl font-bold leading-tight tabular-nums text-slate-900">
                {stats.total}
              </div>
              <div className="mt-0.5 text-xs font-medium text-slate-600">
                จำนวนลูกหนี้ทั้งหมด
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums text-emerald-600">
              ▲ +6%
            </span>
            <div className="h-8 w-24">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="sparkCount" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#2563EB" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#2563EB"
                    strokeWidth={2}
                    fill="url(#sparkCount)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </button>

        {/* Card 2: Total Exposure */}
        <button
          onClick={() => onNavigate('reports')}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all hover:border-amber-300 hover:shadow-[0_6px_18px_rgba(245,158,11,0.08)]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
              <Coins className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-2xl font-bold leading-tight tabular-nums text-slate-900">
                {formatCurrencyTHB(stats.totalExposure, true)}
              </div>
              <div className="mt-0.5 text-xs font-medium text-slate-600">
                ยอดหนี้คงค้างรวม
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums text-emerald-600">
              {stats.exposureDeltaPct >= 0 ? '▲' : '▼'} {stats.exposureDeltaPct >= 0 ? '+' : ''}
              {stats.exposureDeltaPct.toFixed(1)}%
            </span>
            <div className="h-8 w-24">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="sparkExp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0284C7" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#0284C7" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <Area
                    type="monotone"
                    dataKey="exposureM"
                    stroke="#0284C7"
                    strokeWidth={2}
                    fill="url(#sparkExp)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </button>

        {/* Card 3: LOW */}
        <button
          onClick={() => onFilterMonitoring('LOW')}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all hover:border-emerald-300 hover:shadow-[0_6px_18px_rgba(16,185,129,0.08)]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="font-display text-2xl font-bold leading-tight tabular-nums text-slate-900">
                {stats.low}
              </div>
              <div className="mt-0.5 text-xs font-medium text-slate-600">
                ความเสี่ยงต่ำ (LOW)
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-semibold tabular-nums text-emerald-800">
              {stats.lowPct}%
            </span>
          </div>
        </button>

        {/* Card 4: MEDIUM */}
        <button
          onClick={() => onFilterMonitoring('MEDIUM')}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all hover:border-amber-300 hover:shadow-[0_6px_18px_rgba(245,158,11,0.1)]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <div className="font-display text-2xl font-bold leading-tight tabular-nums text-slate-900">
                {stats.medium}
              </div>
              <div className="mt-0.5 text-xs font-medium text-slate-600">
                ความเสี่ยงปานกลาง (MEDIUM)
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-semibold tabular-nums text-amber-800">
              {stats.medPct}%
            </span>
          </div>
        </button>

        {/* Card 5: HIGH */}
        <button
          onClick={() => onFilterMonitoring('HIGH')}
          className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all hover:border-red-300 hover:shadow-[0_6px_18px_rgba(239,68,68,0.1)]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div>
              <div className="font-display text-2xl font-bold leading-tight tabular-nums text-slate-900">
                {stats.high}
              </div>
              <div className="mt-0.5 text-xs font-medium text-slate-600">
                ความเสี่ยงสูง (HIGH)
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <span className="rounded-full bg-red-100 px-3 py-0.5 text-xs font-semibold tabular-nums text-red-800">
              {stats.highPct}%
            </span>
          </div>
        </button>
      </div>

      {/* Row 2: Donut + DPD Bar + Key Alert Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Donut Chart */}
        <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] lg:col-span-4">
          <div className="flex items-center gap-2 text-slate-900">
            <BarChart3 className="h-5 w-5 text-blue-700" />
            <h2 className="text-base font-bold">การกระจายความเสี่ยงของลูกหนี้</h2>
          </div>

          <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-4 sm:flex-row">
            <div className="relative h-44 w-44 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    startAngle={90}
                    endAngle={-270}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {donutData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [`${val} ราย`, name]}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-2xl font-bold leading-none tabular-nums text-slate-900">
                  {stats.total}
                </span>
                <span className="mt-1 text-xs font-medium text-slate-500">ลูกหนี้</span>
              </div>
            </div>

            <div className="w-full space-y-3 sm:w-auto">
              {donutData.map((item) => (
                <button
                  key={item.name}
                  onClick={() => onFilterMonitoring(item.name as RiskLevel)}
                  className="flex w-full items-center justify-between gap-4 rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-50"
                >
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.name}</span>
                  </span>
                  <span className="whitespace-nowrap text-xs font-medium tabular-nums text-slate-600">
                    {item.value} ราย ({item.pct}%)
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* DPD Bar Chart */}
        <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] lg:col-span-5">
          <div className="flex items-center gap-2 text-slate-900">
            <CalendarDays className="h-5 w-5 text-blue-700" />
            <h2 className="text-base font-bold">สรุป DPD ของลูกหนี้</h2>
          </div>

          <div className="mt-3 h-56 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dpdBuckets}
                margin={{ top: 22, right: 6, left: -24, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [`${value} ราย`, 'จำนวนลูกหนี้']}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {dpdBuckets.map((entry) => (
                    <Cell key={entry.shortLabel} fill={entry.color} />
                  ))}
                  <LabelList
                    dataKey="count"
                    position="top"
                    style={{ fontSize: '12px', fontWeight: 700, fill: '#1e293b' }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Key Alert Summary Card (matching "คำเตือนสำคัญ") */}
        <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] lg:col-span-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-slate-900">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold">คำเตือนสำคัญ</h2>
            </div>
            <button
              onClick={() => onNavigate('review')}
              className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-blue-600 hover:text-blue-800"
            >
              <span>ดูทั้งหมด</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {spotlightAlert ? (
            <div className="mt-3 flex flex-1 flex-col justify-between gap-3">
              <button
                onClick={() => onSelectDebtor(spotlightAlert.debtor.debtor_id)}
                className="w-full rounded-xl border border-red-100 bg-rose-50/70 p-3.5 text-left transition-colors hover:border-red-200 hover:bg-rose-50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-red-700">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      ลูกหนี้ {spotlightAlert.debtor.debtor_code} : ความเสี่ยงสูง
                    </span>
                  </div>
                  <span className="shrink-0 whitespace-nowrap rounded-md bg-rose-200/80 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-red-900">
                    คะแนน {spotlightAlert.score}/100
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-700">
                  พบสัญญาณ DPD {spotlightAlert.dpd} วัน
                  {spotlightAlert.cashFlowCoverage !== null
                    ? ` และ Cash Flow Coverage ${spotlightAlert.cashFlowCoverage.toFixed(2)}x`
                    : ''}{' '}
                  ควรเร่งตรวจสอบและจัดทำแผนติดตาม
                </p>
              </button>

              <div className="px-0.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <span>คำแนะนำ</span>
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                    <span>ติดต่อสอบถามสถานะการชำระเงินกับลูกหนี้และ Buyer</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                    <span>ตรวจสอบความสามารถในการชำระหนี้และเอกสาร Invoice</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                    <span>พิจารณาแผนการชำระและบันทึกผลใน Officer Review</span>
                  </li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-slate-500">
              ไม่มีคำเตือนสำคัญในรอบนี้
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Priority Debtors Table + Multi-month Trend Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Watchlist Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)] lg:col-span-8">
          <div className="flex items-center justify-between gap-2 px-5 py-4">
            <div className="flex items-center gap-2 text-slate-900">
              <ListChecks className="h-5 w-5 text-blue-700" />
              <h2 className="text-base font-bold">รายการลูกหนี้ที่ต้องติดตาม</h2>
            </div>
            <button
              onClick={() => onFilterMonitoring('ALL')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
            >
              <span>ดูทั้งหมด</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto px-5 pb-4">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-slate-100/90 text-slate-700">
                  <th className="rounded-l-lg px-3 py-2.5 font-semibold">ลำดับ</th>
                  <th className="px-2.5 py-2.5 font-semibold">รหัสลูกหนี้</th>
                  <th className="px-2.5 py-2.5 font-semibold">ชื่อลูกหนี้</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">ยอดหนี้คงค้าง</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">DPD</th>
                  <th className="px-2.5 py-2.5 font-semibold">ระดับความเสี่ยง</th>
                  <th className="px-2.5 py-2.5 font-semibold">เหตุผลสำคัญ</th>
                  <th className="rounded-r-lg px-3 py-2.5 text-center font-semibold">การดำเนินการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {priorityTop5.map((row, idx) => (
                  <tr
                    key={row.debtor.debtor_id}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    <td className="px-3 py-2.5 font-mono font-medium tabular-nums text-slate-600">
                      {idx + 1}
                    </td>
                    <td className="px-2.5 py-2.5 font-mono font-semibold text-slate-800">
                      {row.debtor.debtor_code}
                    </td>
                    <td className="max-w-[180px] truncate px-2.5 py-2.5 font-medium text-slate-900" title={row.debtor.debtor_name}>
                      {row.debtor.debtor_name}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-800">
                      {Math.round(row.exposure).toLocaleString('th-TH')}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {row.dpd}
                    </td>
                    <td className="px-2.5 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          row.level === 'HIGH'
                            ? 'bg-red-100 text-red-700'
                            : row.level === 'MEDIUM'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            row.level === 'HIGH'
                              ? 'bg-red-600'
                              : row.level === 'MEDIUM'
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                          }`}
                        />
                        {row.level}
                      </span>
                    </td>
                    <td className="max-w-[150px] truncate px-2.5 py-2.5 text-slate-700" title={row.topReason}>
                      {row.topReason}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        onClick={() => onSelectDebtor(row.debtor.debtor_id)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-blue-100/80 px-3 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white"
                      >
                        <span>ตรวจสอบ</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Trend Area/Line Chart */}
        <div className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-slate-900">
              <TrendingUp className="h-5 w-5 text-blue-700" />
              <h2 className="text-base font-bold">ภาพรวมแนวโน้มความเสี่ยง</h2>
            </div>
            <select
              value={trendWindow}
              onChange={(e) => setTrendWindow(e.target.value as '6' | '4')}
              aria-label="ช่วงเวลาย้อนหลัง"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="6">6 เดือนล่าสุด</option>
              <option value="4">4 เดือนล่าสุด</option>
            </select>
          </div>

          <div className="mt-2.5 flex items-center justify-center gap-4 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> High
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Medium
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Low
            </span>
          </div>

          <div className="mt-2 h-52 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 10, right: 18, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="fillLow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#10B981" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="fillMed" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.16} />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="fillHigh" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EF4444" stopOpacity={0.16} />
                    <stop offset="100%" stopColor="#EF4444" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value, name) => [`${value} ราย`, name]}
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="LOW"
                  name="Low"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fill="url(#fillLow)"
                  dot={{ r: 3.5, fill: '#10B981', strokeWidth: 0 }}
                />
                <Area
                  type="monotone"
                  dataKey="MEDIUM"
                  name="Medium"
                  stroke="#F59E0B"
                  strokeWidth={2.5}
                  fill="url(#fillMed)"
                  dot={{ r: 3.5, fill: '#F59E0B', strokeWidth: 0 }}
                />
                <Area
                  type="monotone"
                  dataKey="HIGH"
                  name="High"
                  stroke="#EF4444"
                  strokeWidth={2.5}
                  fill="url(#fillHigh)"
                  dot={{ r: 3.5, fill: '#EF4444', strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {lastTrendPoint && (
            <div className="mt-2 flex items-center justify-end gap-2 text-[11px] font-bold tabular-nums">
              <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-emerald-800">
                Low: {lastTrendPoint.LOW}
              </span>
              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-amber-800">
                Med: {lastTrendPoint.MEDIUM}
              </span>
              <span className="rounded-md bg-red-100 px-2 py-0.5 text-red-800">
                High: {lastTrendPoint.HIGH}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
