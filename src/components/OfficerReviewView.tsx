import React, { useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { AuditLog, DebtorRecord, ReviewStatus, RiskLevel } from '../types/ews';
import {
  formatDateTimeTH,
  reviewStatusColor,
  reviewStatusLabelTH,
  riskLevelTextColor,
} from '../lib/format';

interface OfficerReviewViewProps {
  debtors: DebtorRecord[];
  auditLogs: AuditLog[];
  onSelectDebtor: (debtorId: string) => void;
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

export const OfficerReviewView: React.FC<OfficerReviewViewProps> = ({
  debtors,
  auditLogs,
  onSelectDebtor,
  onSubmitReview,
}) => {
  const [queueFilter, setQueueFilter] = useState<'PENDING' | 'REVIEWED' | 'ALL'>('PENDING');
  const [selectedId, setSelectedId] = useState<string>('');
  const [status, setStatus] = useState<ReviewStatus>('CONFIRMED');
  const [adjustedLevel, setAdjustedLevel] = useState<RiskLevel>('HIGH');
  const [reviewerName, setReviewerName] = useState('กษิรา วัฒนกุล');
  const [reason, setReason] = useState('');
  const [actionPlan, setActionPlan] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const queueItems = useMemo(() => {
    return [...debtors]
      .filter((d) => {
        const hasReview = d.reviews.length > 0;
        const needsAttention =
          d.latest_assessment.urgent_review ||
          d.latest_assessment.risk_level === 'HIGH' ||
          d.latest_assessment.risk_level === 'MEDIUM';
        if (queueFilter === 'PENDING') return !hasReview && needsAttention;
        if (queueFilter === 'REVIEWED') return hasReview;
        return true;
      })
      .sort((a, b) => {
        if (a.latest_assessment.urgent_review !== b.latest_assessment.urgent_review) {
          return a.latest_assessment.urgent_review ? -1 : 1;
        }
        return (b.latest_assessment.risk_score ?? 0) - (a.latest_assessment.risk_score ?? 0);
      });
  }, [debtors, queueFilter]);

  const activeDebtor =
    queueItems.find((d) => d.debtor_id === selectedId) ?? queueItems[0] ?? null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDebtor) return;
    setErrorMsg('');
    if (!reason.trim()) {
      setErrorMsg('กรุณาระบุเหตุผลประกอบการพิจารณา');
      return;
    }
    onSubmitReview({
      debtor_id: activeDebtor.debtor_id,
      status,
      adjusted_level: status === 'ADJUSTED' ? adjustedLevel : activeDebtor.latest_assessment.risk_level,
      reviewer_name: reviewerName.trim() || 'Credit Review Officer',
      reviewer_role: 'Credit Review Officer',
      reason: reason.trim(),
      action_plan: actionPlan.trim() || activeDebtor.latest_assessment.recommended_action,
    });
    setReason('');
    setActionPlan('');
    setNotice(`บันทึกผลการตรวจสอบลูกหนี้ ${activeDebtor.debtor_code} และเพิ่มลง Audit Trail แล้ว`);
    window.setTimeout(() => setNotice(''), 3500);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">
          Human-in-the-loop & Audit Trail · พิมพ์เขียวข้อ 11
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          คิวตรวจสอบโดยเจ้าหน้าที่และประวัติการดำเนินการ
        </h1>
      </div>

      {/* Review Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Queue List */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <span className="text-sm font-semibold text-slate-900">รายการลูกหนี้</span>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs">
              <button
                onClick={() => setQueueFilter('PENDING')}
                className={`rounded-md px-2.5 py-1 font-medium ${queueFilter === 'PENDING' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
              >
                รอตรวจ
              </button>
              <button
                onClick={() => setQueueFilter('REVIEWED')}
                className={`rounded-md px-2.5 py-1 font-medium ${queueFilter === 'REVIEWED' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
              >
                ตรวจแล้ว
              </button>
              <button
                onClick={() => setQueueFilter('ALL')}
                className={`rounded-md px-2.5 py-1 font-medium ${queueFilter === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
              >
                ทั้งหมด
              </button>
            </div>
          </div>

          <div className="max-h-[440px] divide-y divide-slate-100 overflow-y-auto">
            {queueItems.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-slate-500">
                ไม่มีรายการในหมวดหมู่นี้
              </div>
            ) : (
              queueItems.map((d) => {
                const isSelected = activeDebtor?.debtor_id === d.debtor_id;
                const rev = d.reviews[0];
                return (
                  <button
                    key={d.debtor_id}
                    onClick={() => {
                      setSelectedId(d.debtor_id);
                      setAdjustedLevel(d.latest_assessment.risk_level ?? 'MEDIUM');
                    }}
                    className={`w-full px-4 py-3 text-left transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-medium text-slate-900">{d.debtor_name}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {d.debtor_code} · DPD {d.dpd}d
                          {d.latest_assessment.urgent_review ? ' · Urgent' : ''}
                        </div>
                      </div>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${riskLevelTextColor(
                          d.latest_assessment.effective_risk_level
                        )}`}
                      >
                        {d.latest_assessment.risk_score} · {d.latest_assessment.effective_risk_level}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-slate-500">
                      สถานะ:{' '}
                      <span className={rev ? reviewStatusColor(rev.status) : 'text-slate-600'}>
                        {rev ? reviewStatusLabelTH(rev.status) : 'รอตรวจสอบ'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Review Detail Form */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          {!activeDebtor ? (
            <div className="py-12 text-center text-sm text-slate-500">
              เลือกลูกหนี้จากรายการด้านซ้ายเพื่อทำการตรวจสอบ
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="font-mono text-xs text-slate-500">
                    {activeDebtor.debtor_code} · {activeDebtor.sector}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {activeDebtor.debtor_name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectDebtor(activeDebtor.debtor_id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                >
                  <span>เปิดโปรไฟล์เต็ม</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                <div className="font-medium text-slate-900">
                  คะแนนระบบ: {activeDebtor.latest_assessment.risk_score} ({activeDebtor.latest_assessment.risk_level})
                  {activeDebtor.latest_assessment.urgent_review ? ' · Urgent Review Trigger (DPD > 90 วัน)' : ''}
                </div>
                <div className="mt-1">
                  ปัจจัยเตือน:{' '}
                  {activeDebtor.latest_assessment.alert_reasons.map((r) => r.condition_label).join(' · ') || 'ไม่มี'}
                </div>
                <div className="mt-1 text-slate-600">
                  คำแนะนำระบบ: {activeDebtor.latest_assessment.recommended_action}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">การตัดสินใจ</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ReviewStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="CONFIRMED">CONFIRMED — ยืนยันตามระบบ</option>
                    <option value="ADJUSTED">ADJUSTED — ปรับระดับ</option>
                    <option value="NOT_CONFIRMED">NOT_CONFIRMED — ไม่ยืนยันสัญญาณ</option>
                    <option value="MORE_INFO_REQUIRED">MORE_INFO_REQUIRED — ขอข้อมูลเพิ่ม</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">ผู้ตรวจสอบ</label>
                  <input
                    type="text"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {status === 'ADJUSTED' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">ระดับความเสี่ยงใหม่</label>
                  <select
                    value={adjustedLevel}
                    onChange={(e) => setAdjustedLevel(e.target.value as RiskLevel)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  เหตุผลประกอบ (บังคับบันทึกใน Audit Trail) <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="ระบุข้อเท็จจริง เอกสารประกอบ หรือผลการติดต่อลูกหนี้/Buyer..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">แผนติดตาม (Action Plan)</label>
                <input
                  type="text"
                  value={actionPlan}
                  onChange={(e) => setActionPlan(e.target.value)}
                  placeholder={activeDebtor.latest_assessment.recommended_action}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              {errorMsg && <p className="text-xs font-medium text-red-700">{errorMsg}</p>}
              {notice && (
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{notice}</span>
                </div>
              )}

              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
              >
                บันทึกผลการทบทวน
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Immutable Audit Trail */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Audit Trail (บันทึกประวัติแบบแก้ไข/ลบไม่ได้ในระดับผู้ใช้งานทั่วไป)
          </h2>
          <p className="text-xs text-slate-500">
            บันทึก actor · action · entity · timestamp · ค่าเดิม / ค่าใหม่ · เหตุผล
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-600">
                <th className="px-5 py-2.5">วันเวลา</th>
                <th className="px-3 py-2.5">ผู้ดำเนินการ (Actor)</th>
                <th className="px-3 py-2.5">การกระทำ / Entity</th>
                <th className="px-3 py-2.5">ค่าเดิม → ค่าใหม่</th>
                <th className="px-5 py-2.5">เหตุผล</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.log_id}>
                  <td className="whitespace-nowrap px-5 py-2.5 font-mono tabular-nums text-slate-500">
                    {formatDateTimeTH(log.timestamp)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                    {log.actor}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <div className="font-mono text-slate-800">{log.action}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {log.entity} / {log.entity_id}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-700">
                    {log.old_value} → {log.new_value}
                  </td>
                  <td className="px-5 py-2.5 text-slate-600">{log.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
