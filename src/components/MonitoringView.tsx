import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { DebtorRecord, ReviewStatus, RiskLevel } from '../types/ews';
import {
  formatCurrencyTHB,
  formatDateTH,
  reviewStatusColor,
  reviewStatusLabelTH,
  riskLevelTextColor,
} from '../lib/format';

interface MonitoringViewProps {
  debtors: DebtorRecord[];
  initialLevelFilter?: 'ALL' | RiskLevel;
  onSelectDebtor: (debtorId: string) => void;
}

type LevelFilter = 'ALL' | RiskLevel | 'URGENT';
type SortOption = 'SCORE_DESC' | 'DPD_DESC' | 'EXPOSURE_DESC' | 'GROWTH_DESC' | 'CODE_ASC';

export const MonitoringView: React.FC<MonitoringViewProps> = ({
  debtors,
  initialLevelFilter = 'ALL',
  onSelectDebtor,
}) => {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<LevelFilter>(initialLevelFilter);
  const [reviewFilter, setReviewFilter] = useState<'ALL' | ReviewStatus>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('SCORE_DESC');

  React.useEffect(() => {
    setLevelFilter(initialLevelFilter);
  }, [initialLevelFilter]);

  const counts = useMemo(() => {
    let high = 0;
    let medium = 0;
    let low = 0;
    let urgent = 0;
    for (const d of debtors) {
      const lv = d.latest_assessment.effective_risk_level ?? d.latest_assessment.risk_level;
      if (lv === 'HIGH') high += 1;
      else if (lv === 'MEDIUM') medium += 1;
      else if (lv === 'LOW') low += 1;
      if (d.latest_assessment.urgent_review) urgent += 1;
    }
    return { all: debtors.length, high, medium, low, urgent };
  }, [debtors]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...debtors]
      .filter((d) => {
        if (q) {
          const match =
            d.debtor_code.toLowerCase().includes(q) ||
            d.debtor_name.toLowerCase().includes(q) ||
            d.sector.toLowerCase().includes(q);
          if (!match) return false;
        }
        const lv = d.latest_assessment.effective_risk_level ?? d.latest_assessment.risk_level;
        if (levelFilter === 'URGENT' && !d.latest_assessment.urgent_review) return false;
        if (levelFilter !== 'ALL' && levelFilter !== 'URGENT' && lv !== levelFilter) return false;

        const revStatus: ReviewStatus = d.reviews[0]?.status ?? 'PENDING';
        if (reviewFilter !== 'ALL' && revStatus !== reviewFilter) return false;
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'SCORE_DESC':
            return (b.latest_assessment.risk_score ?? -1) - (a.latest_assessment.risk_score ?? -1);
          case 'DPD_DESC':
            return b.dpd - a.dpd;
          case 'EXPOSURE_DESC':
            return b.outstanding_balance - a.outstanding_balance;
          case 'GROWTH_DESC':
            return (b.latest_assessment.outstanding_growth_pct ?? -999) - (a.latest_assessment.outstanding_growth_pct ?? -999);
          case 'CODE_ASC':
            return a.debtor_code.localeCompare(b.debtor_code);
        }
      });
  }, [debtors, search, levelFilter, reviewFilter, sortBy]);

  const filterButtons: Array<{ id: LevelFilter; label: string; count: number }> = [
    { id: 'ALL', label: 'ทั้งหมด', count: counts.all },
    { id: 'HIGH', label: 'HIGH', count: counts.high },
    { id: 'MEDIUM', label: 'MEDIUM', count: counts.medium },
    { id: 'LOW', label: 'LOW', count: counts.low },
    { id: 'URGENT', label: 'Urgent >90d', count: counts.urgent },
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium text-slate-500">Risk Monitoring · พิมพ์เขียวข้อ 10</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          ติดตามและคัดกรองความเสี่ยงลูกหนี้
        </h1>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              onClick={() => setLevelFilter(btn.id)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                levelFilter === btn.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {btn.label} <span className="ml-1 font-mono tabular-nums text-slate-400">{btn.count}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารหัส ชื่อลูกหนี้ หรือธุรกิจ..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none sm:w-64"
            />
          </div>

          <select
            value={reviewFilter}
            onChange={(e) => setReviewFilter(e.target.value as 'ALL' | ReviewStatus)}
            aria-label="กรองตามสถานะตรวจสอบ"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">สถานะทบทวน: ทั้งหมด</option>
            <option value="PENDING">รอตรวจสอบ</option>
            <option value="CONFIRMED">ยืนยันตามระบบ</option>
            <option value="ADJUSTED">ปรับระดับความเสี่ยง</option>
            <option value="NOT_CONFIRMED">ไม่ยืนยันสัญญาณ</option>
            <option value="MORE_INFO_REQUIRED">ขอข้อมูลเพิ่มเติม</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="เรียงลำดับ"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="SCORE_DESC">เรียงตามคะแนนสูงสุด</option>
            <option value="DPD_DESC">เรียงตาม DPD มากสุด</option>
            <option value="EXPOSURE_DESC">เรียงตามยอดคงค้าง</option>
            <option value="GROWTH_DESC">เรียงตามการเติบโตหนี้ 3 เดือน</option>
            <option value="CODE_ASC">เรียงตามรหัสลูกหนี้</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="px-5 py-3">รหัส / ลูกหนี้</th>
                <th className="px-3 py-3 text-right">วงเงินสินเชื่อ</th>
                <th className="px-3 py-3 text-right">ยอดคงค้าง</th>
                <th className="px-3 py-3 text-right">DPD</th>
                <th className="px-3 py-3 text-right">จ่ายช้า 3M</th>
                <th className="px-3 py-3 text-right">CF Coverage</th>
                <th className="px-3 py-3 text-right">โตหนี้ 3M</th>
                <th className="px-3 py-3 text-right">คะแนน / ระดับ</th>
                <th className="px-3 py-3">สถานะทบทวน</th>
                <th className="px-5 py-3 text-right">วันที่ข้อมูล</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-5 py-12 text-center text-sm text-slate-500">
                    ไม่พบลูกหนี้ที่ตรงกับเงื่อนไขการค้นหา ลองเปลี่ยนตัวกรองหรือคำค้นหา
                  </td>
                </tr>
              ) : (
                filtered.map((d) => {
                  const asm = d.latest_assessment;
                  const level = asm.effective_risk_level ?? asm.risk_level;
                  const isAdjusted = asm.effective_risk_level !== asm.risk_level;
                  const revStatus: ReviewStatus = d.reviews[0]?.status ?? 'PENDING';
                  return (
                    <tr
                      key={d.debtor_id}
                      onClick={() => onSelectDebtor(d.debtor_id)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="px-5 py-2.5">
                        <div className="font-medium text-slate-900">{d.debtor_name}</div>
                        <div className="font-mono text-xs text-slate-500">
                          {d.debtor_code}
                          <span className="mx-1.5 font-sans">·</span>
                          <span className="font-sans">{d.sector}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {formatCurrencyTHB(d.credit_limit, true)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900">
                        {formatCurrencyTHB(d.outstanding_balance, true)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        <span className={d.dpd > 90 ? 'font-semibold text-red-800' : d.dpd > 30 ? 'text-red-700' : 'text-slate-800'}>
                          {d.dpd}
                        </span>
                        {asm.urgent_review && (
                          <span className="ml-1 font-sans text-[11px] font-medium text-red-700">Urgent</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {d.late_payments_3m}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        <span
                          className={
                            asm.cash_flow_coverage !== null && asm.cash_flow_coverage < 1.0
                              ? 'font-medium text-red-700'
                              : asm.cash_flow_coverage !== null && asm.cash_flow_coverage < 1.2
                                ? 'text-amber-700'
                                : 'text-slate-700'
                          }
                        >
                          {asm.cash_flow_coverage !== null ? `${asm.cash_flow_coverage.toFixed(2)}x` : 'N/A'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {asm.outstanding_growth_pct === null ? (
                          <span className="text-slate-400">N/A</span>
                        ) : (
                          <span className={asm.outstanding_growth_pct > 20 ? 'font-medium text-amber-700' : 'text-slate-700'}>
                            {asm.outstanding_growth_pct >= 0 ? '+' : ''}
                            {asm.outstanding_growth_pct.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        <span className={`font-semibold ${riskLevelTextColor(level)}`}>
                          {asm.risk_score ?? '—'} · {level ?? 'INVALID'}
                        </span>
                        {isAdjusted && (
                          <div className="font-sans text-[11px] text-blue-700">
                            ปรับจาก {asm.risk_level}
                          </div>
                        )}
                      </td>
                      <td className={`px-3 py-2.5 text-xs font-medium ${reviewStatusColor(revStatus)}`}>
                        {reviewStatusLabelTH(revStatus)}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500">
                        {formatDateTH(d.data_date)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-xs text-slate-500 tabular-nums">
          แสดง {filtered.length} จากทั้งหมด {debtors.length} ราย · คลิกที่แถวใดก็ได้เพื่อเปิดหน้า Debtor Profile และบันทึกการตรวจสอบ
        </div>
      </div>
    </div>
  );
};
