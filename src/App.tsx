import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  FileSearch,
  Home,
  Menu,
  RotateCcw,
  ShieldCheck,
  Upload,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import {
  AppView,
  AuditLog,
  DebtorRecord,
  ImportBatch,
  OfficerReview,
  ReviewStatus,
  RiskLevel,
  ValidationRowResult,
} from './types/ews';
import { createInitialSeedData } from './lib/mockData';
import {
  checkApiHealth,
  fetchAuditLogsFromApi,
  fetchDebtorsFromApi,
  isApiConfigured,
  submitReviewToApi,
  uploadImportRowsToApi,
} from './lib/api';
import { RULE_VERSION } from './lib/riskEngine';
import { DashboardView } from './components/DashboardView';

const MonitoringView = lazy(() =>
  import('./components/MonitoringView').then((m) => ({ default: m.MonitoringView }))
);
const DataImportView = lazy(() =>
  import('./components/DataImportView').then((m) => ({ default: m.DataImportView }))
);
const DebtorProfileView = lazy(() =>
  import('./components/DebtorProfileView').then((m) => ({ default: m.DebtorProfileView }))
);
const OfficerReviewView = lazy(() =>
  import('./components/OfficerReviewView').then((m) => ({ default: m.OfficerReviewView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const BlueprintReviewView = lazy(() =>
  import('./components/BlueprintReviewView').then((m) => ({ default: m.BlueprintReviewView }))
);

const STORAGE_KEY = 'factoring_ews_prototype_v1_2_state';

const SNAPSHOT_MONTHS = [
  { month: '2026-12', label: 'ข้อมูล ณ วันที่ 25 ธ.ค. 2569' },
  { month: '2026-11', label: 'ข้อมูล ณ วันที่ 25 พ.ย. 2569' },
  { month: '2026-10', label: 'ข้อมูล ณ วันที่ 25 ต.ค. 2569' },
  { month: '2026-09', label: 'ข้อมูล ณ วันที่ 25 ก.ย. 2569' },
  { month: '2026-08', label: 'ข้อมูล ณ วันที่ 25 ส.ค. 2569' },
  { month: '2026-07', label: 'ข้อมูล ณ วันที่ 25 ก.ค. 2569' },
];

const USER_PROFILES = [
  { name: 'ธัญพัฒน์ ศรีลอยเมือง', role: 'Credit Review Officer' },
  { name: 'กษิรา วัฒนกุล', role: 'Credit Risk Supervisor' },
];

interface PersistedState {
  debtors: DebtorRecord[];
  auditLogs: AuditLog[];
  importBatches: ImportBatch[];
  checklist: Record<number, boolean>;
}

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (
        Array.isArray(parsed.debtors) &&
        parsed.debtors.length > 0 &&
        (parsed.debtors[0]?.history?.length ?? 0) >= 6
      ) {
        return {
          debtors: parsed.debtors,
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
          importBatches: Array.isArray(parsed.importBatches) ? parsed.importBatches : [],
          checklist: parsed.checklist ?? {},
        };
      }
    }
  } catch {
    // Fallback to clean seed
  }
  const seed = createInitialSeedData();
  return {
    debtors: seed.debtors,
    auditLogs: seed.auditLogs,
    importBatches: seed.importBatches,
    checklist: { 0: true },
  };
}

const NAV_ITEMS: Array<{
  id: Exclude<AppView, 'debtor_detail'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'monitoring', label: 'ทะเบียนลูกหนี้', icon: Users },
  { id: 'review', label: 'ตรวจสอบโดยเจ้าหน้าที่', icon: ClipboardCheck },
  { id: 'import', label: 'นำเข้าข้อมูล CSV', icon: Upload },
  { id: 'reports', label: 'รายงาน', icon: FileBarChart2 },
  { id: 'blueprint', label: 'ตรวจสอบพิมพ์เขียว', icon: FileSearch },
];

const VIEW_HEADERS: Record<AppView, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard ภาพรวมความเสี่ยงลูกหนี้',
    subtitle: 'ติดตามและวิเคราะห์สัญญาณเตือนความเสี่ยงด้านเครดิตสำหรับธุรกิจ Factoring',
  },
  monitoring: {
    title: 'ทะเบียนลูกหนี้และติดตามความเสี่ยง',
    subtitle: 'ค้นหา กรองตามระดับความเสี่ยง DPD และสถานะการทบทวน',
  },
  import: {
    title: 'นำเข้าและตรวจสอบคุณภาพข้อมูล (CSV)',
    subtitle: 'ตรวจสอบความถูกต้องตาม Data Dictionary V1.0 ก่อนส่งเข้า Risk Engine',
  },
  review: {
    title: 'คิวตรวจสอบโดยเจ้าหน้าที่ & Audit Trail',
    subtitle: 'ยืนยัน ปรับระดับความเสี่ยง และบันทึกเหตุผลแบบ Human-in-the-loop',
  },
  reports: {
    title: 'รายงานภาพรวมและรายงานรายลูกหนี้',
    subtitle: 'สรุปพอร์ตความเสี่ยง พร้อมส่งออก CSV และพิมพ์รายงาน PDF',
  },
  blueprint: {
    title: 'ผลศึกษาและตรวจสอบพิมพ์เขียวโครงการ',
    subtitle: 'สรุปข้อค้นพบเชิงเทคนิค ชุดทดสอบกฎขั้นต่ำ 8 กรณี และเช็กลิสต์ภาคผนวก B',
  },
  debtor_detail: {
    title: 'รายละเอียดและประวัติความเสี่ยงลูกหนี้',
    subtitle: 'วิเคราะห์สัญญาณเตือน แนวโน้มกระแสเงินสด และบันทึกผลการตรวจสอบ',
  },
};

function BrandShieldIcon() {
  return (
    <svg
      width="44"
      height="48"
      viewBox="0 0 44 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M22 2L4 9V22.5C4 34.4 11.7 42.7 22 46C32.3 42.7 40 34.4 40 22.5V9L22 2Z"
        fill="#1B66E1"
        stroke="#60A5FA"
        strokeWidth="1.5"
      />
      <rect x="13" y="26" width="4" height="9" rx="1" fill="#FFFFFF" />
      <rect x="20" y="21" width="4" height="14" rx="1" fill="#FFFFFF" />
      <rect x="27" y="16" width="4" height="19" rx="1" fill="#FFFFFF" />
      <path
        d="M12.5 21.5L20 15.5L24.5 18L31.5 11.5"
        stroke="#BFDBFE"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M27.5 11.5H31.5V15.5"
        stroke="#BFDBFE"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedDebtorId, setSelectedDebtorId] = useState<string | null>(null);
  const [monitoringFilter, setMonitoringFilter] = useState<'ALL' | RiskLevel>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('2026-12');
  const [userIdx, setUserIdx] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [apiMode, setApiMode] = useState<'local' | 'connected' | 'error'>(
    isApiConfigured() ? 'connected' : 'local'
  );
  const [apiDbLabel, setApiDbLabel] = useState<string>('');

  useEffect(() => {
    if (!isApiConfigured()) return;
    let cancelled = false;
    (async () => {
      try {
        const [health, debtors, logs] = await Promise.all([
          checkApiHealth(),
          fetchDebtorsFromApi(),
          fetchAuditLogsFromApi(),
        ]);
        if (cancelled) return;
        setApiMode('connected');
        setApiDbLabel(health.database);
        setState((prev) => ({
          ...prev,
          debtors: debtors.length > 0 ? debtors : prev.debtors,
          auditLogs: logs,
        }));
      } catch {
        if (!cancelled) {
          setApiMode('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  const currentUser = USER_PROFILES[userIdx];

  const existingCodes = useMemo(
    () => new Set(state.debtors.map((d) => d.debtor_code)),
    [state.debtors]
  );

  const pendingReviewCount = useMemo(() => {
    return state.debtors.filter((d) => {
      const hasRev = d.reviews.length > 0;
      const needs =
        d.latest_assessment.urgent_review ||
        d.latest_assessment.risk_level === 'HIGH' ||
        d.latest_assessment.risk_level === 'MEDIUM';
      return !hasRev && needs;
    }).length;
  }, [state.debtors]);

  const selectedDebtor = useMemo(
    () => state.debtors.find((d) => d.debtor_id === selectedDebtorId) ?? null,
    [state.debtors, selectedDebtorId]
  );

  const handleSelectDebtor = (debtorId: string) => {
    setSelectedDebtorId(debtorId);
    setActiveView('debtor_detail');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleFilterMonitoring = (level: 'ALL' | RiskLevel) => {
    setMonitoringFilter(level);
    setActiveView('monitoring');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleSubmitReview = (payload: {
    debtor_id: string;
    status: ReviewStatus;
    adjusted_level: RiskLevel | null;
    reviewer_name: string;
    reviewer_role: string;
    reason: string;
    action_plan: string;
  }) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.debtors.find((d) => d.debtor_id === payload.debtor_id);
      if (!target) return prev;

      const oldEffective =
        target.latest_assessment.effective_risk_level ?? target.latest_assessment.risk_level;
      const oldRevStatus = target.reviews[0]?.status ?? 'PENDING';
      const newEffective =
        payload.status === 'ADJUSTED' && payload.adjusted_level
          ? payload.adjusted_level
          : target.latest_assessment.risk_level;

      const newReview: OfficerReview = {
        review_id: `rev-${Date.now()}`,
        assessment_id: target.latest_assessment.assessment_id,
        debtor_id: target.debtor_id,
        debtor_code: target.debtor_code,
        status: payload.status,
        original_level: target.latest_assessment.risk_level,
        adjusted_level: newEffective,
        reviewer_name: payload.reviewer_name,
        reviewer_role: payload.reviewer_role,
        reason: payload.reason,
        action_plan: payload.action_plan,
        reviewed_at: nowIso,
      };

      const newAudit: AuditLog = {
        log_id: `log-${Date.now()}`,
        actor: payload.reviewer_name,
        action: `REVIEW_${payload.status}`,
        entity: 'officer_reviews',
        entity_id: target.debtor_code,
        timestamp: nowIso,
        old_value: `${oldRevStatus} (${oldEffective})`,
        new_value: `${payload.status} (${newEffective})`,
        reason: payload.reason,
      };

      return {
        ...prev,
        debtors: prev.debtors.map((d) =>
          d.debtor_id === target.debtor_id
            ? {
                ...d,
                reviews: [newReview, ...d.reviews],
                latest_assessment: {
                  ...d.latest_assessment,
                  effective_risk_level: newEffective,
                },
              }
            : d
        ),
        auditLogs: [newAudit, ...prev.auditLogs],
      };
    });

    if (isApiConfigured()) {
      void (async () => {
        try {
          await submitReviewToApi(payload);
          const [debtors, logs] = await Promise.all([
            fetchDebtorsFromApi(),
            fetchAuditLogsFromApi(),
          ]);
          setApiMode('connected');
          setState((prev) => ({
            ...prev,
            debtors: debtors.length > 0 ? debtors : prev.debtors,
            auditLogs: logs,
          }));
        } catch {
          setApiMode('error');
        }
      })();
    }
  };

  const handleCommitImport = (
    filename: string,
    validRows: ValidationRowResult[],
    invalidRows: ValidationRowResult[]
  ) => {
    const nowIso = new Date().toISOString();
    const total = validRows.length + invalidRows.length;
    const passRate = total > 0 ? (validRows.length / total) * 100 : 0;
    const batchId = `batch-${Date.now().toString().slice(-8)}`;

    const newBatch: ImportBatch = {
      batch_id: batchId,
      filename,
      source: 'CSV_UPLOAD',
      uploaded_at: nowIso,
      uploaded_by: currentUser.name,
      total_rows: total,
      valid_rows: validRows.length,
      invalid_rows: invalidRows.length,
      pass_rate: passRate,
      status: invalidRows.length > 0 ? 'PARTIAL_WITH_ERRORS' : 'COMPLETED',
      errors_preview: invalidRows.slice(0, 10).map((r) => ({
        row_number: r.row_number,
        debtor_code: r.raw.debtor_code || '',
        errors: r.errors,
      })),
    };

    setState((prev) => {
      const updatedDebtors = [...prev.debtors];

      for (const row of validRows) {
        if (!row.parsed || !row.assessment) continue;
        const p = row.parsed;
        const existingIdx = updatedDebtors.findIndex((d) => d.debtor_code === p.debtor_code);

        const baseBal = p.balance_3m_ago ?? p.outstanding_balance;
        const months = [
          { month: '2026-07', label: 'ก.ค. 69', factor: 0.9, dpdMinus: 30 },
          { month: '2026-08', label: 'ส.ค. 69', factor: 0.94, dpdMinus: 24 },
          { month: '2026-09', label: 'ก.ย. 69', factor: 0.98, dpdMinus: 18 },
          { month: '2026-10', label: 'ต.ค. 69', factor: 1.0, dpdMinus: 12 },
          { month: '2026-11', label: 'พ.ย. 69', factor: 1.0, dpdMinus: 5 },
          { month: '2026-12', label: 'ธ.ค. 69', factor: 1.0, dpdMinus: 0 },
        ];

        const newDebtor: DebtorRecord = {
          debtor_id: `debtor-${p.debtor_code}`,
          debtor_code: p.debtor_code,
          debtor_name: p.debtor_name,
          sector: p.sector || 'SME แฟคเตอริง',
          credit_limit: p.credit_limit,
          outstanding_balance: p.outstanding_balance,
          dpd: p.dpd,
          late_payments_3m: p.late_payments_3m,
          monthly_income: p.monthly_income,
          monthly_cash_inflow: p.monthly_cash_inflow,
          monthly_debt_payment: p.monthly_debt_payment,
          balance_3m_ago: p.balance_3m_ago,
          last_payment_date: p.last_payment_date,
          data_date: p.data_date,
          latest_assessment: row.assessment,
          history: months.map((m, idx) => ({
            month: m.month,
            label: m.label,
            outstanding_balance:
              idx === 5 ? p.outstanding_balance : Math.round(baseBal * m.factor),
            monthly_cash_inflow: Math.round(p.monthly_cash_inflow * (1.1 - idx * 0.02)),
            monthly_debt_payment: p.monthly_debt_payment,
            dpd: Math.max(0, p.dpd - m.dpdMinus),
            risk_score:
              idx === 5
                ? (row.assessment?.risk_score ?? 0)
                : Math.max(0, (row.assessment?.risk_score ?? 0) - (5 - idx) * 6),
            risk_level:
              idx === 5
                ? (row.assessment?.risk_level ?? 'LOW')
                : Math.max(0, (row.assessment?.risk_score ?? 0) - (5 - idx) * 6) >= 60
                  ? 'HIGH'
                  : Math.max(0, (row.assessment?.risk_score ?? 0) - (5 - idx) * 6) >= 30
                    ? 'MEDIUM'
                    : 'LOW',
          })),
          payments: [
            {
              payment_id: `pay-${p.debtor_code}-new`,
              debtor_id: `debtor-${p.debtor_code}`,
              invoice_no: `INV-2026-${p.debtor_code.slice(1)}99`,
              buyer_name: 'Buyer (รอระบุในรุ่น V4.0)',
              due_date: p.data_date,
              paid_date: p.dpd > 0 ? null : p.last_payment_date,
              amount: Math.round(p.outstanding_balance * 0.3),
              dpd_days: p.dpd,
              status: p.dpd > 0 ? 'OVERDUE' : 'PAID_ON_TIME',
            },
          ],
          reviews: existingIdx >= 0 ? updatedDebtors[existingIdx].reviews : [],
        };

        if (existingIdx >= 0) {
          updatedDebtors[existingIdx] = newDebtor;
        } else {
          updatedDebtors.unshift(newDebtor);
        }
      }

      const newAudit: AuditLog = {
        log_id: `log-${Date.now()}`,
        actor: currentUser.name,
        action: 'IMPORT_BATCH',
        entity: 'import_batches',
        entity_id: batchId,
        timestamp: nowIso,
        old_value: '-',
        new_value: `${validRows.length}/${total} VALID (${passRate.toFixed(1)}%)`,
        reason: `นำเข้าไฟล์ ${filename} (แยกออก ${invalidRows.length} รายการที่ไม่ผ่าน Validation)`,
      };

      return {
        ...prev,
        debtors: updatedDebtors,
        importBatches: [newBatch, ...prev.importBatches],
        auditLogs: [newAudit, ...prev.auditLogs],
      };
    });

    if (isApiConfigured()) {
      void (async () => {
        try {
          await uploadImportRowsToApi(filename, currentUser.name, [
            ...validRows,
            ...invalidRows,
          ]);
          const [debtors, logs] = await Promise.all([
            fetchDebtorsFromApi(),
            fetchAuditLogsFromApi(),
          ]);
          setApiMode('connected');
          setState((prev) => ({
            ...prev,
            debtors: debtors.length > 0 ? debtors : prev.debtors,
            auditLogs: logs,
          }));
        } catch {
          setApiMode('error');
        }
      })();
    }
  };

  const handleToggleChecklist = (idx: number) => {
    setState((prev) => ({
      ...prev,
      checklist: { ...prev.checklist, [idx]: !prev.checklist[idx] },
    }));
  };

  const handleResetDemo = () => {
    const seed = createInitialSeedData();
    const fresh: PersistedState = {
      debtors: seed.debtors,
      auditLogs: seed.auditLogs,
      importBatches: seed.importBatches,
      checklist: { 0: true },
    };
    setState(fresh);
    setSelectedDebtorId(null);
    setMonitoringFilter('ALL');
    setSelectedMonth('2026-12');
    setActiveView('dashboard');
  };

  const headerInfo = VIEW_HEADERS[activeView];

  const renderSidebarContent = () => (
    <>
      <div className="flex flex-col items-center px-5 pt-6 pb-5 text-center">
        <BrandShieldIcon />
        <div className="mt-3 font-display text-[15px] leading-snug font-bold text-white">
          AI Early Warning
          <br />
          System for NPL
        </div>
        <div className="mt-1 text-xs font-medium text-blue-200/75">Factoring Business</div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeView === item.id ||
            (activeView === 'debtor_detail' && item.id === 'monitoring');
          return (
            <button
              key={item.id}
              onClick={() => {
                if (item.id === 'monitoring') setMonitoringFilter('ALL');
                handleNavigate(item.id);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all ${
                isActive
                  ? 'bg-[#1769E0] text-white shadow-[0_6px_16px_rgba(23,105,224,0.45)]'
                  : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'review' && pendingReviewCount > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white/10 text-blue-200'
                  }`}
                >
                  {pendingReviewCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Info & Mission Box matching Screenshot */}
      <div className="mt-auto space-y-3 p-4">
        <div className="rounded-2xl border border-blue-400/20 bg-gradient-to-b from-[#132E5C] to-[#0E2449] p-4 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/15 text-blue-300">
            <Activity className="h-5 w-5" />
          </div>
          <div className="mt-2.5 text-xs font-semibold text-white">Rule Engine {RULE_VERSION}</div>
          <div className="mt-0.5 text-[11px] text-blue-200/75">Decision Support System</div>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-medium text-blue-100">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiMode === 'connected'
                  ? 'bg-emerald-400'
                  : apiMode === 'error'
                    ? 'bg-amber-400'
                    : 'bg-slate-400'
              }`}
            />
            <span>
              {apiMode === 'connected'
                ? `API Connected${apiDbLabel ? ` (${apiDbLabel})` : ''}`
                : apiMode === 'error'
                  ? 'API Fallback (Local)'
                  : 'Local Prototype Mode'}
            </span>
          </div>
        </div>

        <p className="px-2 text-center text-[11px] leading-relaxed text-blue-100/75">
          “ตรวจพบความเสี่ยงก่อน เพื่อการบริหารความเสี่ยงอย่างมีประสิทธิภาพ”
        </p>

        <button
          onClick={handleResetDemo}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-[11px] font-medium text-blue-100/80 transition-colors hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>รีเซ็ตข้อมูลจำลอง 30 ราย</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-[#EEF3F9] text-slate-900">
      {/* Desktop Navy Sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col bg-gradient-to-b from-[#0C2042] via-[#0B1C3A] to-[#07152C] lg:flex">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-[256px] max-w-[82vw] flex-col bg-gradient-to-b from-[#0C2042] to-[#07152C] shadow-2xl">
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3 right-3 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="ปิดเมนู"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar matching Screenshot */}
        <header className="no-print flex flex-col gap-3 border-b border-slate-200/70 bg-white/80 px-4 py-3.5 backdrop-blur-xs sm:flex-row sm:items-center sm:justify-between lg:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="เปิดเมนู"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                {activeView === 'debtor_detail' && selectedDebtor
                  ? `${selectedDebtor.debtor_code} — ${selectedDebtor.debtor_name}`
                  : headerInfo.title}
              </h1>
              <p className="truncate text-xs text-slate-500">{headerInfo.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Interactive Month Snapshot Picker */}
            <div className="relative flex items-center">
              <CalendarDays className="pointer-events-none absolute left-3 h-4 w-4 text-slate-500" />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="เลือกเดือนอ้างอิงข้อมูล"
                className="rounded-xl border border-slate-200 bg-white py-2 pr-7 pl-9 text-xs font-medium text-slate-800 shadow-xs focus:border-blue-500 focus:outline-none"
              >
                {SNAPSHOT_MONTHS.map((m) => (
                  <option key={m.month} value={m.month}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* User Profile Switcher */}
            <button
              onClick={() => setUserIdx((i) => (i + 1) % USER_PROFILES.length)}
              title="คลิกเพื่อสลับบทบาทผู้ตรวจสอบ"
              className="flex items-center gap-2.5 rounded-xl border border-transparent px-2 py-1 text-left transition-colors hover:border-slate-200 hover:bg-white"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F2A56] text-white">
                <UserCircle2 className="h-5 w-5" />
              </div>
              <div className="leading-tight">
                <div className="whitespace-nowrap text-xs font-bold text-slate-900">
                  {currentUser.name}
                </div>
                <div className="whitespace-nowrap text-[11px] text-slate-500">
                  {currentUser.role}
                </div>
              </div>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-5 lg:p-6">
          <Suspense
            fallback={
              <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
                กำลังโหลดหน้าจอ...
              </div>
            }
          >
            {activeView === 'dashboard' && (
              <DashboardView
                debtors={state.debtors}
                selectedMonth={selectedMonth}
                onSelectDebtor={handleSelectDebtor}
                onNavigate={handleNavigate}
                onFilterMonitoring={handleFilterMonitoring}
              />
            )}

            {activeView === 'monitoring' && (
              <MonitoringView
                debtors={state.debtors}
                initialLevelFilter={monitoringFilter}
                onSelectDebtor={handleSelectDebtor}
              />
            )}

            {activeView === 'import' && (
              <DataImportView
                existingCodes={existingCodes}
                importBatches={state.importBatches}
                onCommitImport={handleCommitImport}
              />
            )}

            {activeView === 'review' && (
              <OfficerReviewView
                debtors={state.debtors}
                auditLogs={state.auditLogs}
                onSelectDebtor={handleSelectDebtor}
                onSubmitReview={handleSubmitReview}
              />
            )}

            {activeView === 'reports' && (
              <ReportsView
                debtors={state.debtors}
                dataDateLabel={
                  SNAPSHOT_MONTHS.find((m) => m.month === selectedMonth)?.label
                }
              />
            )}

            {activeView === 'blueprint' && (
              <BlueprintReviewView
                checklist={state.checklist}
                onToggleChecklist={handleToggleChecklist}
              />
            )}

            {activeView === 'debtor_detail' && selectedDebtor && (
              <DebtorProfileView
                debtor={selectedDebtor}
                onBack={() => handleNavigate('monitoring')}
                onSubmitReview={handleSubmitReview}
              />
            )}
          </Suspense>
        </main>

        {/* Clean Grounding Footer */}
        <footer className="no-print flex flex-col gap-2 border-t border-slate-200/80 bg-white/85 px-4 py-2.5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between lg:px-7">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              ข้อมูลจำลอง Prototype V1.0 · คำนวณด้วย Rule Engine {RULE_VERSION} (Decision Support เท่านั้น ไม่ใช่เกณฑ์จัดชั้น NPL อย่างเป็นทางการ)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-700" />
              Human-in-the-loop
            </span>
            <span className="rounded-full bg-[#1769E0] px-3 py-0.5 text-[11px] font-semibold text-white">
              เวอร์ชั่น 1.0.0
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
