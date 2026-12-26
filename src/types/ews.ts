export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type DataQualityStatus = 'VALID' | 'DATA_INVALID' | 'REVIEW_REQUIRED';

export type ReviewStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'ADJUSTED'
  | 'NOT_CONFIRMED'
  | 'MORE_INFO_REQUIRED';

export interface DebtorInputRecord {
  debtor_code: string;
  debtor_name: string;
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
  sector?: string;
}

export interface AlertReason {
  rule_code: string;
  factor: 'DPD' | 'LATE_PAYMENT' | 'CASH_FLOW_COVERAGE' | 'OUTSTANDING_GROWTH' | 'DATA_QUALITY' | 'URGENT_TRIGGER';
  condition_label: string;
  points: number;
  detail: string;
}

export interface MonthlySnapshot {
  month: string; // e.g. '2026-09'
  label: string; // e.g. 'ก.ย. 69'
  outstanding_balance: number;
  monthly_cash_inflow: number;
  monthly_debt_payment: number;
  dpd: number;
  risk_score: number;
  risk_level: RiskLevel;
}

export interface PaymentHistoryItem {
  payment_id: string;
  debtor_id: string;
  invoice_no: string;
  buyer_name: string;
  due_date: string;
  paid_date: string | null;
  amount: number;
  dpd_days: number;
  status: 'PAID_ON_TIME' | 'PAID_LATE' | 'OVERDUE' | 'CURRENT';
}

export interface RiskAssessment {
  assessment_id: string;
  debtor_id: string;
  debtor_code: string;
  debtor_name: string;
  rule_version: string;
  assessment_timestamp: string;
  data_date: string;
  risk_score: number | null; // null when DATA_INVALID
  risk_level: RiskLevel | null;
  effective_risk_level: RiskLevel | null; // after officer adjustment if any
  alert_reasons: AlertReason[];
  cash_flow_coverage: number | null;
  outstanding_growth_pct: number | null;
  utilization_pct: number | null;
  recommended_action: string;
  urgent_review: boolean;
  data_quality_status: DataQualityStatus;
  data_quality_errors: string[];
  snapshot: DebtorInputRecord;
}

export interface OfficerReview {
  review_id: string;
  assessment_id: string;
  debtor_id: string;
  debtor_code: string;
  status: ReviewStatus;
  original_level: RiskLevel | null;
  adjusted_level: RiskLevel | null;
  reviewer_name: string;
  reviewer_role: string;
  reason: string;
  action_plan: string;
  reviewed_at: string;
}

export interface AuditLog {
  log_id: string;
  actor: string;
  action: string;
  entity: string;
  entity_id: string;
  timestamp: string;
  old_value: string;
  new_value: string;
  reason: string;
}

export interface ValidationRowResult {
  row_number: number;
  raw: Record<string, string>;
  parsed: DebtorInputRecord | null;
  status: 'VALID' | 'INVALID';
  errors: string[];
  assessment?: RiskAssessment;
}

export interface ImportBatch {
  batch_id: string;
  filename: string;
  source: 'CSV_UPLOAD' | 'SAMPLE_BATCH';
  uploaded_at: string;
  uploaded_by: string;
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  pass_rate: number;
  status: 'COMPLETED' | 'PARTIAL_WITH_ERRORS';
  errors_preview: Array<{ row_number: number; debtor_code: string; errors: string[] }>;
}

export interface DebtorRecord {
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
  latest_assessment: RiskAssessment;
  history: MonthlySnapshot[];
  payments: PaymentHistoryItem[];
  reviews: OfficerReview[];
}

export interface RiskRuleTestCase {
  id: string;
  title: string;
  input_summary: string;
  expected: string;
  actual: string;
  passed: boolean;
  score: number | null;
  level: RiskLevel | null;
  urgent: boolean;
  quality: DataQualityStatus;
}

export type AppView =
  | 'dashboard'
  | 'monitoring'
  | 'import'
  | 'review'
  | 'reports'
  | 'blueprint'
  | 'debtor_detail';
