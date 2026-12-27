from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

RiskLevel = Literal["LOW", "MEDIUM", "HIGH"]
DataQualityStatus = Literal["VALID", "DATA_INVALID", "REVIEW_REQUIRED"]
ReviewStatus = Literal[
    "PENDING",
    "CONFIRMED",
    "ADJUSTED",
    "NOT_CONFIRMED",
    "MORE_INFO_REQUIRED",
]


class AlertReasonOut(BaseModel):
    rule_code: str
    factor: str
    condition_label: str
    points: int
    detail: str


class RiskAssessmentOut(BaseModel):
    assessment_id: str
    debtor_id: str
    rule_version: str
    assessment_timestamp: datetime
    data_date: str
    risk_score: int | None
    risk_level: RiskLevel | None
    effective_risk_level: RiskLevel | None
    alert_reasons: list[AlertReasonOut]
    cash_flow_coverage: float | None
    outstanding_growth_pct: float | None
    utilization_pct: float | None
    recommended_action: str
    urgent_review: bool
    data_quality_status: DataQualityStatus
    data_quality_errors: list[str]


class OfficerReviewCreate(BaseModel):
    debtor_id: str
    status: ReviewStatus
    adjusted_level: RiskLevel | None = None
    reviewer_name: str = Field(min_length=1)
    reviewer_role: str = Field(default="Credit Review Officer", min_length=1)
    reason: str = Field(min_length=1)
    action_plan: str = Field(default="")


class OfficerReviewOut(BaseModel):
    review_id: str
    assessment_id: str
    debtor_id: str
    debtor_code: str
    status: ReviewStatus
    original_level: RiskLevel | None
    adjusted_level: RiskLevel | None
    reviewer_name: str
    reviewer_role: str
    reason: str
    action_plan: str
    reviewed_at: datetime


class DebtorOut(BaseModel):
    debtor_id: str
    debtor_code: str
    debtor_name: str
    sector: str
    credit_limit: float
    outstanding_balance: float
    dpd: int
    late_payments_3m: int
    monthly_income: float
    monthly_cash_inflow: float
    monthly_debt_payment: float
    balance_3m_ago: float | None
    last_payment_date: str
    data_date: str
    latest_assessment: RiskAssessmentOut | None = None
    reviews: list[OfficerReviewOut] = []


class AuditLogOut(BaseModel):
    log_id: str
    actor: str
    action: str
    entity: str
    entity_id: str
    timestamp: datetime
    old_value: str
    new_value: str
    reason: str


class ImportBatchOut(BaseModel):
    batch_id: str
    filename: str
    file_hash: str
    source: str
    uploaded_at: datetime
    uploaded_by: str
    total_rows: int
    valid_rows: int
    invalid_rows: int
    pass_rate: float
    status: str
    errors_preview: list[dict]


class PortfolioSummaryOut(BaseModel):
    total: int
    high_count: int
    medium_count: int
    low_count: int
    invalid_count: int
    total_exposure: float
    need_review_count: int
    reviewed_count: int
    coverage_pct: float
    rule_version: str
    debtors: list[DebtorOut]
