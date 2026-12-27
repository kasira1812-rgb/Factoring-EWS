import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { DebtorRecord } from '../types/ews';
import {
  downloadTextFile,
  escapeCsvCell,
  formatCurrencyTHB,
  formatDateTH,
  reviewStatusLabelTH,
  riskLevelLabelTH,
  riskLevelTextColor,
} from '../lib/format';
import { RULE_VERSION } from '../lib/riskEngine';

interface ReportsViewProps {
  debtors: DebtorRecord[];
  dataDateLabel?: string;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ debtors, dataDateLabel }) => {
  const [mode, setMode] = useState<'PORTFOLIO' | 'INDIVIDUAL'>('PORTFOLIO');
  const [selectedDebtorId, setSelectedDebtorId] = useState<string>(debtors[0]?.debtor_id ?? '');

  const summary = useMemo(() => {
    const needReview = debtors.filter(
      (d) =>
        d.latest_assessment.urgent_review ||
        d.latest_assessment.risk_level === 'HIGH' ||
        d.latest_assessment.risk_level === 'MEDIUM'
    );
    const reviewed = needReview.filter((d) => d.reviews.length > 0);
    const highCount = debtors.filter(
      (d) => (d.latest_assessment.effective_risk_level ?? d.latest_assessment.risk_level) === 'HIGH'
    ).length;
    const medCount = debtors.filter(
      (d) => (d.latest_assessment.effective_risk_level ?? d.latest_assessment.risk_level) === 'MEDIUM'
    ).length;
    const lowCount = debtors.filter(
      (d) => (d.latest_assessment.effective_risk_level ?? d.latest_assessment.risk_level) === 'LOW'
    ).length;
    const totalExposure = debtors.reduce((acc, d) => acc + d.outstanding_balance, 0);
    return {
      total: debtors.length,
      highCount,
      medCount,
      lowCount,
      totalExposure,
      needReviewCount: needReview.length,
      reviewedCount: reviewed.length,
      coveragePct: needReview.length > 0 ? (reviewed.length / needReview.length) * 100 : 100,
    };
  }, [debtors]);

  const activeDebtor = debtors.find((d) => d.debtor_id === selectedDebtorId) ?? debtors[0];

  const handleExportPortfolioCsv = () => {
    const header = [
      'debtor_code',
      'debtor_name',
      'credit_limit',
      'outstanding_balance',
      'dpd',
      'late_payments_3m',
      'cash_flow_coverage',
      'outstanding_growth_pct',
      'risk_score',
      'system_risk_level',
      'effective_risk_level',
      'urgent_review',
      'review_status',
      'reviewer_name',
      'rule_version',
      'alert_reasons',
    ].join(',');
    const rows = debtors.map((d) => {
      const asm = d.latest_assessment;
      const rev = d.reviews[0];
      return [
        escapeCsvCell(d.debtor_code),
        escapeCsvCell(d.debtor_name),
        d.credit_limit,
        d.outstanding_balance,
        d.dpd,
        d.late_payments_3m,
        asm.cash_flow_coverage !== null ? asm.cash_flow_coverage.toFixed(2) : '',
        asm.outstanding_growth_pct !== null ? asm.outstanding_growth_pct.toFixed(1) : '',
        asm.risk_score ?? '',
        escapeCsvCell(asm.risk_level ?? ''),
        escapeCsvCell(asm.effective_risk_level ?? ''),
        asm.urgent_review ? 'true' : 'false',
        escapeCsvCell(rev ? rev.status : 'PENDING'),
        escapeCsvCell(rev ? rev.reviewer_name : ''),
        escapeCsvCell(asm.rule_version),
        escapeCsvCell(asm.alert_reasons.map((r) => r.condition_label).join(' | ')),
      ].join(',');
    });
    downloadTextFile(`ews_portfolio_report_${RULE_VERSION}.csv`, [header, ...rows].join('\n'));
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Reports & Export · พิมพ์เขียวข้อ 10 และ 10.1
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            รายงานภาพรวมและรายงานรายลูกหนี้
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportPortfolioCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-slate-500" />
            <span>ส่งออก CSV</span>
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            <span>พิมพ์ / บันทึก PDF</span>
          </button>
        </div>
      </div>

      {/* Mode Switch */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-200/70 p-1">
          <button
            onClick={() => setMode('PORTFOLIO')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${mode === 'PORTFOLIO' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
          >
            รายงานภาพรวมพอร์ต
          </button>
          <button
            onClick={() => setMode('INDIVIDUAL')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${mode === 'INDIVIDUAL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
          >
            รายงานรายลูกหนี้ (ข้อ 10.1)
          </button>
        </div>

        {mode === 'INDIVIDUAL' && (
          <select
            value={selectedDebtorId}
            onChange={(e) => setSelectedDebtorId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {debtors.map((d) => (
              <option key={d.debtor_id} value={d.debtor_id}>
                {d.debtor_code} — {d.debtor_name} ({d.latest_assessment.effective_risk_level})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Report Document */}
      {mode === 'PORTFOLIO' ? (
        <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                รายงานสรุปความเสี่ยงพอร์ตแฟคเตอริง (Early Warning Summary)
              </h2>
              <p className="text-xs text-slate-500">
                Rule Version: {RULE_VERSION} · {dataDateLabel ?? 'ข้อมูลอ้างอิง ณ วันที่ 25 ธ.ค. 2569'} · ประเภทข้อมูล: ข้อมูลจำลอง Prototype V1.0
              </p>
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              Review Coverage: <span className="font-semibold text-slate-900">{summary.coveragePct.toFixed(1)}%</span> ({summary.reviewedCount}/{summary.needReviewCount} เคส)
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="border-r border-slate-100 pr-4 last:border-r-0">
              <div className="text-xs text-slate-500">จำนวนลูกหนี้ทั้งหมด</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {summary.total}
              </div>
            </div>
            <div className="border-r border-slate-100 pr-4 last:border-r-0">
              <div className="text-xs text-slate-500">ยอดหนี้คงค้างรวม</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {formatCurrencyTHB(summary.totalExposure, true)}
              </div>
            </div>
            <div className="border-r border-slate-100 pr-4 last:border-r-0">
              <div className="text-xs text-slate-500">LOW / MEDIUM / HIGH</div>
              <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
                <span className="text-emerald-700">{summary.lowCount}</span> /{' '}
                <span className="text-amber-700">{summary.medCount}</span> /{' '}
                <span className="text-red-700">{summary.highCount}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Review Coverage (KPI)</div>
              <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-blue-700">
                {summary.coveragePct.toFixed(0)}%
              </div>
              <div className="text-[11px] text-slate-500">เป้าหมายทดลอง 100%</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                  <th className="px-3 py-2">รหัส</th>
                  <th className="px-3 py-2">ชื่อลูกหนี้</th>
                  <th className="px-3 py-2 text-right">คงค้าง</th>
                  <th className="px-3 py-2 text-right">DPD</th>
                  <th className="px-3 py-2 text-right">CF</th>
                  <th className="px-3 py-2 text-right">Score</th>
                  <th className="px-3 py-2">ระดับ (Effective)</th>
                  <th className="px-3 py-2">สถานะทบทวน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...debtors]
                  .sort((a, b) => (b.latest_assessment.risk_score ?? 0) - (a.latest_assessment.risk_score ?? 0))
                  .map((d) => {
                    const asm = d.latest_assessment;
                    const rev = d.reviews[0];
                    return (
                      <tr key={d.debtor_id}>
                        <td className="px-3 py-2 font-mono text-slate-600">{d.debtor_code}</td>
                        <td className="px-3 py-2 text-slate-900">{d.debtor_name}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">
                          {formatCurrencyTHB(d.outstanding_balance)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">
                          {d.dpd}{asm.urgent_review ? '*' : ''}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">
                          {asm.cash_flow_coverage !== null ? `${asm.cash_flow_coverage.toFixed(2)}x` : 'N/A'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900">
                          {asm.risk_score !== null ? asm.risk_score : 'N/A'}
                        </td>
                        <td className={`px-3 py-2 font-semibold ${riskLevelTextColor(asm.effective_risk_level)}`}>
                          {asm.effective_risk_level ?? 'DATA_INVALID'}
                          {asm.risk_level &&
                            asm.effective_risk_level &&
                            asm.effective_risk_level !== asm.risk_level && (
                              <span className="ml-1 text-[10px] font-normal text-slate-500">
                                (เดิม {asm.risk_level})
                              </span>
                            )}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {rev ? reviewStatusLabelTH(rev.status) : 'รอตรวจสอบ'}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            หมายเหตุ: * หมายถึงเข้าเกณฑ์ Urgent Review Trigger (DPD &gt; 90 วัน) · รายงานนี้เป็นเครื่องมือสนับสนุนการตัดสินใจ ไม่ใช่การจัดชั้น NPL อย่างเป็นทางการ
          </p>
        </div>
      ) : activeDebtor ? (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
          <div className="border-b border-slate-200 pb-4">
            <div className="text-xs text-slate-500">
              รายงานวิเคราะห์ความเสี่ยงรายลูกหนี้ · Rule Version {activeDebtor.latest_assessment.rule_version} · วันที่ข้อมูล {formatDateTH(activeDebtor.data_date)}
            </div>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">
              {activeDebtor.debtor_code} — {activeDebtor.debtor_name}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-500">1. Debtor Profile & Credit Exposure</div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-600">กลุ่มธุรกิจ</span>
                <span className="font-medium text-slate-900">{activeDebtor.sector}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-600">วงเงินสินเชื่อ</span>
                <span className="font-mono tabular-nums text-slate-900">{formatCurrencyTHB(activeDebtor.credit_limit)}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-600">ยอดหนี้คงค้าง</span>
                <span className="font-mono tabular-nums text-slate-900">{formatCurrencyTHB(activeDebtor.outstanding_balance)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-600">อัตราการใช้วงเงิน</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {activeDebtor.latest_assessment.utilization_pct !== null
                    ? `${activeDebtor.latest_assessment.utilization_pct.toFixed(1)}%`
                    : 'N/A'}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-500">2. Payment Status & Cash Flow Indicators</div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-600">จำนวนวันค้างชำระ (DPD)</span>
                <span className="font-mono tabular-nums text-slate-900">{activeDebtor.dpd} วัน</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-600">จ่ายล่าช้าใน 3 เดือน</span>
                <span className="font-mono tabular-nums text-slate-900">{activeDebtor.late_payments_3m} ครั้ง</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-1">
                <span className="text-slate-600">Cash Flow Coverage</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {activeDebtor.latest_assessment.cash_flow_coverage?.toFixed(2) ?? 'N/A'}x
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-600">การเติบโตยอดหนี้ (เทียบ 3M)</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {activeDebtor.latest_assessment.outstanding_growth_pct !== null
                    ? `${activeDebtor.latest_assessment.outstanding_growth_pct >= 0 ? '+' : ''}${activeDebtor.latest_assessment.outstanding_growth_pct.toFixed(1)}%`
                    : 'N/A'}
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 text-sm">
            <div className="text-xs font-semibold text-slate-500">3. Risk Score / Alert Reasons / Recommended Action</div>
            <div className="mt-2 flex flex-wrap items-baseline gap-4">
              <span className={`font-mono text-lg font-semibold tabular-nums ${riskLevelTextColor(activeDebtor.latest_assessment.risk_level)}`}>
                {activeDebtor.latest_assessment.risk_score !== null
                  ? `${activeDebtor.latest_assessment.risk_score} / 100`
                  : 'N/A'}{' '}
                · {riskLevelLabelTH(activeDebtor.latest_assessment.risk_level)}
              </span>
              {activeDebtor.latest_assessment.urgent_review && (
                <span className="text-xs font-semibold text-red-700">Urgent Review Flag: ON</span>
              )}
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-700">
              {activeDebtor.latest_assessment.alert_reasons.length === 0 ? (
                <li>ไม่พบเงื่อนไขแจ้งเตือนความเสี่ยง</li>
              ) : (
                activeDebtor.latest_assessment.alert_reasons.map((r, i) => (
                  <li key={`${r.rule_code}-${i}`}>
                    <span className="font-medium text-slate-900">{r.condition_label}</span> ({r.points > 0 ? `+${r.points}` : 'Flag'}) — {r.detail}
                  </li>
                ))
              )}
            </ul>
            <p className="mt-2 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Recommended Action:</span>{' '}
              {activeDebtor.latest_assessment.recommended_action}
            </p>
          </div>

          <div className="border-t border-slate-200 pt-4 text-sm">
            <div className="text-xs font-semibold text-slate-500">4. Officer Decision & Action Plan</div>
            {activeDebtor.reviews[0] ? (
              <div className="mt-2 space-y-1 text-xs text-slate-700">
                <div>
                  <span className="font-medium text-slate-900">สถานะ:</span>{' '}
                  {reviewStatusLabelTH(activeDebtor.reviews[0].status)} (ระดับหลังทบทวน: {activeDebtor.latest_assessment.effective_risk_level})
                </div>
                <div>
                  <span className="font-medium text-slate-900">เหตุผล:</span> {activeDebtor.reviews[0].reason}
                </div>
                <div>
                  <span className="font-medium text-slate-900">Action Plan:</span> {activeDebtor.reviews[0].action_plan}
                </div>
                <div className="text-slate-500">
                  ผู้ตรวจสอบ: {activeDebtor.reviews[0].reviewer_name} ({activeDebtor.reviews[0].reviewer_role}) · วันที่ {formatDateTH(activeDebtor.reviews[0].reviewed_at.slice(0, 10))}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">สถานะ: รอเจ้าหน้าที่ตรวจสอบ (PENDING REVIEW)</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};
