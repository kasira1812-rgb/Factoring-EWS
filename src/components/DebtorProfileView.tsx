import React, { useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { DebtorRecord, ReviewStatus, RiskLevel } from '../types/ews';
import {
  formatCurrencyTHB,
  formatDateTH,
  formatDateTimeTH,
  reviewStatusColor,
  reviewStatusLabelTH,
  riskLevelLabelTH,
  riskLevelTextColor,
} from '../lib/format';

interface DebtorProfileViewProps {
  debtor: DebtorRecord;
  onBack: () => void;
  onSubmitReview: (payload: {
    debtor_id: string;
    status: ReviewStatus;
    adjusted_level: RiskLevel | null;
    reviewer_name: string;
    reviewer_role: string;
    reason: string;
    action_plan: string;
  }) => void;
}

export const DebtorProfileView: React.FC<DebtorProfileViewProps> = ({
  debtor,
  onBack,
  onSubmitReview,
}) => {
  const asm = debtor.latest_assessment;
  const effectiveLevel = asm.effective_risk_level ?? asm.risk_level;

  const [status, setStatus] = useState<ReviewStatus>('CONFIRMED');
  const [adjustedLevel, setAdjustedLevel] = useState<RiskLevel>(effectiveLevel ?? 'MEDIUM');
  const [reviewerName, setReviewerName] = useState('กษิรา วัฒนกุล');
  const [reviewerRole, setReviewerRole] = useState('Credit Review Officer');
  const [reason, setReason] = useState('');
  const [actionPlan, setActionPlan] = useState(asm.recommended_action);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const chartData = debtor.history.map((h) => ({
    label: h.label,
    ยอดหนี้คงค้าง: Math.round(h.outstanding_balance / 1000) / 1000,
    เงินสดรับ: Math.round(h.monthly_cash_inflow / 1000) / 1000,
    ภาระหนี้รายเดือน: Math.round(h.monthly_debt_payment / 1000) / 1000,
    score: h.risk_score,
  }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!reviewerName.trim()) {
      setErrorMsg('กรุณาระบุชื่อผู้ตรวจสอบ');
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('กรุณาระบุเหตุผลการตรวจสอบ (จำเป็นสำหรับการบันทึก Audit Trail)');
      return;
    }
    onSubmitReview({
      debtor_id: debtor.debtor_id,
      status,
      adjusted_level: status === 'ADJUSTED' ? adjustedLevel : asm.risk_level,
      reviewer_name: reviewerName.trim(),
      reviewer_role: reviewerRole,
      reason: reason.trim(),
      action_plan: actionPlan.trim(),
    });
    setReason('');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3500);
  };

  return (
    <div className="space-y-6">
      <div>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>กลับหน้ารายการติดตามความเสี่ยง</span>
        </button>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs text-slate-500">
              {debtor.debtor_code}
              <span className="mx-1.5 font-sans">·</span>
              <span className="font-sans">{debtor.sector}</span>
              <span className="mx-1.5 font-sans">·</span>
              <span className="font-sans">ข้อมูล ณ {formatDateTH(debtor.data_date)}</span>
              <span className="mx-1.5 font-sans">·</span>
              <span>Rule {asm.rule_version}</span>
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              {debtor.debtor_name}
            </h1>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-xs text-slate-500">ระดับความเสี่ยงปัจจุบัน</div>
            <div className={`font-mono text-xl font-semibold tabular-nums ${riskLevelTextColor(effectiveLevel)}`}>
              {asm.risk_score ?? '—'} / 100 · {riskLevelLabelTH(effectiveLevel)}
            </div>
            {asm.urgent_review && (
              <div className="text-xs font-semibold text-red-800">
                Urgent Review Trigger (DPD &gt; 90 วัน)
              </div>
            )}
            {asm.effective_risk_level !== asm.risk_level && (
              <div className="text-xs text-blue-700">
                ปรับโดยเจ้าหน้าที่จากคะแนนระบบ ({asm.risk_level})
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">วงเงินสินเชื่อ</div>
          <div className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
            {formatCurrencyTHB(debtor.credit_limit, true)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            ใช้งาน {asm.utilization_pct !== null ? `${asm.utilization_pct.toFixed(1)}%` : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">ยอดหนี้คงค้าง</div>
          <div className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
            {formatCurrencyTHB(debtor.outstanding_balance, true)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            เทียบ 3M:{' '}
            {asm.outstanding_growth_pct === null
              ? 'N/A'
              : `${asm.outstanding_growth_pct >= 0 ? '+' : ''}${asm.outstanding_growth_pct.toFixed(1)}%`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">จำนวนวันค้างชำระ (DPD)</div>
          <div className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${debtor.dpd > 30 ? 'text-red-700' : 'text-slate-900'}`}>
            {debtor.dpd} วัน
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            ชำระล่าสุด {formatDateTH(debtor.last_payment_date)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Cash Flow Coverage</div>
          <div
            className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${
              asm.cash_flow_coverage !== null && asm.cash_flow_coverage < 1.0
                ? 'text-red-700'
                : asm.cash_flow_coverage !== null && asm.cash_flow_coverage < 1.2
                  ? 'text-amber-700'
                  : 'text-emerald-700'
            }`}
          >
            {asm.cash_flow_coverage !== null ? `${asm.cash_flow_coverage.toFixed(2)}x` : 'N/A'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {formatCurrencyTHB(debtor.monthly_cash_inflow, true)} / {formatCurrencyTHB(debtor.monthly_debt_payment, true)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">จ่ายล่าช้าใน 3 เดือน</div>
          <div className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
            {debtor.late_payments_3m} ครั้ง
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            รายได้/เดือน {formatCurrencyTHB(debtor.monthly_income, true)}
          </div>
        </div>
      </div>

      {/* Main Split: Explainable Alert Reasons + Officer Review Form */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Alert Reasons */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">
              เหตุผลการแจ้งเตือนและที่มาของคะแนน (Explainable Alert Reasons)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              คำนวณแบบ Rule-based V1.0 · แต่ละช่วง DPD ไม่ทับซ้อนกัน · จำกัดคะแนน 0–100
            </p>

            {asm.alert_reasons.length === 0 ? (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-800">
                ไม่พบเงื่อนไขสัญญาณเตือนความเสี่ยงในรอบข้อมูลนี้ (คะแนนรวม 0 · ระดับ LOW)
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-2 pr-3">รหัสกฎ</th>
                      <th className="px-3 py-2">เงื่อนไขที่เข้าเกณฑ์</th>
                      <th className="py-2 pl-3 text-right">คะแนน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {asm.alert_reasons.map((r, i) => (
                      <tr key={`${r.rule_code}-${i}`}>
                        <td className="py-2.5 pr-3 align-top font-mono text-xs text-slate-500">
                          {r.rule_code}
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <div className="font-medium text-slate-900">{r.condition_label}</div>
                          <div className="text-xs text-slate-600">{r.detail}</div>
                        </td>
                        <td className="py-2.5 pl-3 text-right align-top font-mono font-semibold tabular-nums text-slate-900">
                          {r.points > 0 ? `+${r.points}` : 'Flag'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="text-xs font-medium text-slate-500">แนวทางแนะนำเบื้องต้นจากระบบ (ไม่ใช่คำสั่งอัตโนมัติ)</div>
              <p className="mt-1 text-sm text-slate-800">{asm.recommended_action}</p>
            </div>
          </div>

          {/* 4-Month Trend Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">
              แนวโน้มยอดหนี้และกระแสเงินสด 4 เดือน (ล้านบาท)
            </h2>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value) => [`฿${Number(value).toFixed(2)}M`, '']}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="ยอดหนี้คงค้าง" stroke="#0f172a" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="เงินสดรับ" stroke="#15803d" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="ภาระหนี้รายเดือน" stroke="#dc2626" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right: Officer Review Form + History */}
        <div className="space-y-6 lg:col-span-5">
          <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">
              บันทึกผลการตรวจสอบ (Human-in-the-loop)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              ทุกการบันทึกจะถูกเก็บลง Audit Trail แบบเพิ่มข้อมูลเท่านั้น (ไม่เขียนทับผลเดิม)
            </p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">ผลการทบทวน (Review Decision)</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ReviewStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="CONFIRMED">CONFIRMED — ยืนยันสัญญาณตามระบบ</option>
                  <option value="ADJUSTED">ADJUSTED — ปรับระดับความเสี่ยงพร้อมเหตุผล</option>
                  <option value="NOT_CONFIRMED">NOT_CONFIRMED — ไม่ยืนยันสัญญาณเตือน</option>
                  <option value="MORE_INFO_REQUIRED">MORE_INFO_REQUIRED — ขอข้อมูลเพิ่มเติม</option>
                </select>
              </div>

              {status === 'ADJUSTED' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    ปรับระดับความเสี่ยงใหม่ (จากเดิม {asm.risk_level})
                  </label>
                  <select
                    value={adjustedLevel}
                    onChange={(e) => setAdjustedLevel(e.target.value as RiskLevel)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="LOW">LOW (ต่ำ)</option>
                    <option value="MEDIUM">MEDIUM (ปานกลาง)</option>
                    <option value="HIGH">HIGH (สูง)</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">ชื่อผู้ตรวจสอบ</label>
                  <input
                    type="text"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">บทบาท</label>
                  <select
                    value={reviewerRole}
                    onChange={(e) => setReviewerRole(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Credit Review Officer">Credit Review Officer</option>
                    <option value="Credit Risk Supervisor">Credit Risk Supervisor</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  เหตุผลประกอบการตัดสินใจ <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="เช่น ตรวจสอบกับ Buyer แล้วมีเอกสารยืนยันวันโอนเงิน..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">แผนติดตาม (Action Plan)</label>
                <textarea
                  rows={2}
                  value={actionPlan}
                  onChange={(e) => setActionPlan(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              {errorMsg && <p className="text-xs font-medium text-red-700">{errorMsg}</p>}
              {savedNotice && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>บันทึกผลตรวจสอบและสร้าง Audit Log เรียบร้อยแล้ว</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800"
              >
                บันทึกผลการตรวจสอบ
              </button>
            </div>
          </form>

          {/* Review History */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">
              ประวัติการตรวจสอบลูกหนี้รายนี้ ({debtor.reviews.length})
            </h3>
            {debtor.reviews.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">ยังไม่มีบันทึกการทบทวนโดยเจ้าหน้าที่</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {debtor.reviews.map((rev) => (
                  <div key={rev.review_id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`text-xs font-semibold ${reviewStatusColor(rev.status)}`}>
                        {reviewStatusLabelTH(rev.status)}
                        {rev.status === 'ADJUSTED' && rev.adjusted_level
                          ? ` (${rev.original_level} → ${rev.adjusted_level})`
                          : ''}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500">
                        {formatDateTimeTH(rev.reviewed_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">{rev.reason}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      ผู้ตรวจ: {rev.reviewer_name} · {rev.reviewer_role}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Payment & Invoice History (showing Buyer/Payer hint for Factoring) */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            ประวัติ Invoice และการชำระเงิน (ข้อมูลจำลองรวม Buyer/Payer เพื่อเตรียมต่อยอด V4.0)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="px-5 py-2.5">เลขที่ Invoice</th>
                <th className="px-3 py-2.5">ผู้ซื้อ / Payer (Buyer)</th>
                <th className="px-3 py-2.5 text-right">จำนวนเงิน</th>
                <th className="px-3 py-2.5">ครบกำหนด</th>
                <th className="px-3 py-2.5">วันที่ชำระ</th>
                <th className="px-3 py-2.5 text-right">DPD</th>
                <th className="px-5 py-2.5">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {debtor.payments.map((pay) => (
                <tr key={pay.payment_id}>
                  <td className="px-5 py-2.5 font-mono text-xs text-slate-800">{pay.invoice_no}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-700">{pay.buyer_name}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {formatCurrencyTHB(pay.amount)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs tabular-nums text-slate-600">
                    {formatDateTH(pay.due_date)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs tabular-nums text-slate-600">
                    {pay.paid_date ? formatDateTH(pay.paid_date) : 'ยังไม่ชำระ'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {pay.dpd_days}
                  </td>
                  <td className="px-5 py-2.5 text-xs font-medium">
                    {pay.status === 'OVERDUE' ? (
                      <span className="text-red-700">เกินกำหนดชำระ</span>
                    ) : pay.status === 'PAID_LATE' ? (
                      <span className="text-amber-700">ชำระล่าช้า</span>
                    ) : (
                      <span className="text-emerald-700">ชำระตรงเวลา</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
