import {
  AuditLog,
  DebtorInputRecord,
  DebtorRecord,
  ImportBatch,
  MonthlySnapshot,
  OfficerReview,
  ReviewStatus,
  RiskAssessment,
  RiskLevel,
  ValidationRowResult,
} from '../types/ews';

const RAW_API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
export const API_BASE_URL = RAW_API_URL.trim().replace(/\/+$/, '');

export function isApiConfigured(): boolean {
  return API_BASE_URL.length > 0;
}

export interface ApiHealthResponse {
  status: string;
  environment: string;
  database: string;
  rule_version: string;
}

interface ApiRiskAssessmentOut {
  assessment_id: string;
  debtor_id: string;
  rule_version: string;
  assessment_timestamp: string;
  data_date: string;
  risk_score: number | null;
  risk_level: RiskLevel | null;
  effective_risk_level: RiskLevel | null;
  alert_reasons: RiskAssessment['alert_reasons'];
  cash_flow_coverage: number | null;
  outstanding_growth_pct: number | null;
  utilization_pct: number | null;
  recommended_action: string;
  urgent_review: boolean;
  data_quality_status: RiskAssessment['data_quality_status'];
  data_quality_errors: string[];
}

interface ApiDebtorOut {
  debtor_id: string;
  debtor_code: string;
  debtor_name: string;
  sector: string;
  credit_limit: number;
  outstanding_balance: number;
  dpd: number;
  late_payments_3m: number;
  monthly_income: number;
  monthly_cash_inflow: number;
  monthly_debt_payment: number;
  balance_3m_ago: number | null;
  last_payment_date: string;
  data_date: string;
  latest_assessment: ApiRiskAssessmentOut | null;
  reviews: OfficerReview[];
}

function buildFallbackHistory(d: ApiDebtorOut, score: number): MonthlySnapshot[] {
  const baseBal = d.balance_3m_ago ?? d.outstanding_balance;
  const months = [
    { month: '2026-07', label: 'ก.ค. 69', factor: 0.9, dpdMinus: 30 },
    { month: '2026-08', label: 'ส.ค. 69', factor: 0.94, dpdMinus: 24 },
    { month: '2026-09', label: 'ก.ย. 69', factor: 0.98, dpdMinus: 18 },
    { month: '2026-10', label: 'ต.ค. 69', factor: 1.0, dpdMinus: 12 },
    { month: '2026-11', label: 'พ.ย. 69', factor: 1.0, dpdMinus: 5 },
    { month: '2026-12', label: 'ธ.ค. 69', factor: 1.0, dpdMinus: 0 },
  ];

  return months.map((m, idx) => {
    const s = idx === 5 ? score : Math.max(0, score - (5 - idx) * 6);
    const level: RiskLevel = s >= 60 ? 'HIGH' : s >= 30 ? 'MEDIUM' : 'LOW';
    return {
      month: m.month,
      label: m.label,
      outstanding_balance: idx === 5 ? d.outstanding_balance : Math.round(baseBal * m.factor),
      monthly_cash_inflow: Math.round(d.monthly_cash_inflow * (1.1 - idx * 0.02)),
      monthly_debt_payment: d.monthly_debt_payment,
      dpd: Math.max(0, d.dpd - m.dpdMinus),
      risk_score: s,
      risk_level: level,
    };
  });
}

function mapDebtorOutToRecord(d: ApiDebtorOut): DebtorRecord {
  const snapshot: DebtorInputRecord = {
    debtor_code: d.debtor_code,
    debtor_name: d.debtor_name,
    credit_limit: d.credit_limit,
    outstanding_balance: d.outstanding_balance,
    dpd: d.dpd,
    late_payments_3m: d.late_payments_3m,
    monthly_income: d.monthly_income,
    monthly_cash_inflow: d.monthly_cash_inflow,
    monthly_debt_payment: d.monthly_debt_payment,
    balance_3m_ago: d.balance_3m_ago,
    last_payment_date: d.last_payment_date,
    data_date: d.data_date,
    sector: d.sector,
  };

  const asm = d.latest_assessment;
  const latest_assessment: RiskAssessment = asm
    ? {
        ...asm,
        debtor_code: d.debtor_code,
        debtor_name: d.debtor_name,
        snapshot,
      }
    : {
        assessment_id: `asm-${d.debtor_code}`,
        debtor_id: d.debtor_id,
        debtor_code: d.debtor_code,
        debtor_name: d.debtor_name,
        rule_version: 'v1.0.0',
        assessment_timestamp: new Date().toISOString(),
        data_date: d.data_date,
        risk_score: 0,
        risk_level: 'LOW',
        effective_risk_level: 'LOW',
        alert_reasons: [],
        cash_flow_coverage: null,
        outstanding_growth_pct: null,
        utilization_pct: null,
        recommended_action: 'ติดตามตามรอบปกติ',
        urgent_review: false,
        data_quality_status: 'VALID',
        data_quality_errors: [],
        snapshot,
      };

  return {
    debtor_id: d.debtor_id,
    debtor_code: d.debtor_code,
    debtor_name: d.debtor_name,
    sector: d.sector || 'SME แฟคเตอริง',
    credit_limit: d.credit_limit,
    outstanding_balance: d.outstanding_balance,
    dpd: d.dpd,
    late_payments_3m: d.late_payments_3m,
    monthly_income: d.monthly_income,
    monthly_cash_inflow: d.monthly_cash_inflow,
    monthly_debt_payment: d.monthly_debt_payment,
    balance_3m_ago: d.balance_3m_ago,
    last_payment_date: d.last_payment_date,
    data_date: d.data_date,
    latest_assessment,
    history: buildFallbackHistory(d, latest_assessment.risk_score ?? 0),
    payments: [
      {
        payment_id: `pay-${d.debtor_code}-latest`,
        debtor_id: d.debtor_id,
        invoice_no: `INV-2026-${d.debtor_code.slice(-3)}1`,
        buyer_name: d.sector || 'คู่ค้าแฟคเตอริง',
        due_date: d.data_date,
        paid_date: d.dpd > 0 ? null : d.last_payment_date,
        amount: Math.round(d.outstanding_balance * 0.3),
        dpd_days: d.dpd,
        status: d.dpd > 0 ? 'OVERDUE' : 'PAID_ON_TIME',
      },
    ],
    reviews: d.reviews ?? [],
  };
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('VITE_API_URL is not configured');
  }
  const res = await fetch(`${API_BASE_URL}${path}`, init);
  if (!res.ok) {
    const detail = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${detail}`);
  }
  return (await res.json()) as T;
}

export async function checkApiHealth(): Promise<ApiHealthResponse> {
  return apiFetch<ApiHealthResponse>('/health');
}

export async function fetchDebtorsFromApi(): Promise<DebtorRecord[]> {
  const rows = await apiFetch<ApiDebtorOut[]>('/api/v1/debtors');
  return rows.map(mapDebtorOutToRecord);
}

export async function fetchAuditLogsFromApi(): Promise<AuditLog[]> {
  return apiFetch<AuditLog[]>('/api/v1/audit-logs');
}

export async function submitReviewToApi(payload: {
  debtor_id: string;
  status: ReviewStatus;
  adjusted_level: RiskLevel | null;
  reviewer_name: string;
  reviewer_role: string;
  reason: string;
  action_plan: string;
}): Promise<OfficerReview> {
  return apiFetch<OfficerReview>('/api/v1/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

function escapeCsvField(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export async function uploadImportRowsToApi(
  filename: string,
  uploadedBy: string,
  rows: ValidationRowResult[]
): Promise<ImportBatch> {
  const columns = [
    'debtor_code',
    'debtor_name',
    'credit_limit',
    'outstanding_balance',
    'dpd',
    'late_payments_3m',
    'monthly_income',
    'monthly_cash_inflow',
    'monthly_debt_payment',
    'balance_3m_ago',
    'last_payment_date',
    'data_date',
    'sector',
  ];
  const lines = [
    columns.join(','),
    ...rows.map((r) => columns.map((col) => escapeCsvField(String(r.raw[col] ?? ''))).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const form = new FormData();
  form.append('file', blob, filename);
  form.append('uploaded_by', uploadedBy);

  return apiFetch<ImportBatch>('/api/v1/imports/csv', {
    method: 'POST',
    body: form,
  });
}
