import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    user_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(64), default="Credit Review Officer")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Debtor(Base):
    __tablename__ = "debtors"

    debtor_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    debtor_code: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    debtor_name: Mapped[str] = mapped_column(String(255))
    sector: Mapped[str] = mapped_column(String(255), default="SME ทั่วไป")
    credit_limit: Mapped[float] = mapped_column(Float, default=0.0)
    outstanding_balance: Mapped[float] = mapped_column(Float, default=0.0)
    dpd: Mapped[int] = mapped_column(Integer, default=0)
    late_payments_3m: Mapped[int] = mapped_column(Integer, default=0)
    monthly_income: Mapped[float] = mapped_column(Float, default=0.0)
    monthly_cash_inflow: Mapped[float] = mapped_column(Float, default=0.0)
    monthly_debt_payment: Mapped[float] = mapped_column(Float, default=0.0)
    balance_3m_ago: Mapped[float | None] = mapped_column(Float, nullable=True)
    last_payment_date: Mapped[str] = mapped_column(String(10))
    data_date: Mapped[str] = mapped_column(String(10))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    assessments: Mapped[list["RiskAssessment"]] = relationship(
        back_populates="debtor", cascade="all, delete-orphan"
    )
    reviews: Mapped[list["OfficerReview"]] = relationship(
        back_populates="debtor", cascade="all, delete-orphan"
    )


class ImportBatch(Base):
    __tablename__ = "import_batches"

    batch_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    filename: Mapped[str] = mapped_column(String(255))
    file_hash: Mapped[str] = mapped_column(String(64), index=True)
    source: Mapped[str] = mapped_column(String(32), default="CSV_UPLOAD")
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    uploaded_by: Mapped[str] = mapped_column(String(255))
    total_rows: Mapped[int] = mapped_column(Integer, default=0)
    valid_rows: Mapped[int] = mapped_column(Integer, default=0)
    invalid_rows: Mapped[int] = mapped_column(Integer, default=0)
    pass_rate: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(32), default="COMPLETED")
    errors_preview: Mapped[list] = mapped_column(JSON, default=list)


class RiskAssessment(Base):
    __tablename__ = "risk_assessments"
    __table_args__ = (
        UniqueConstraint("debtor_id", "data_date", name="uq_assessment_debtor_data_date"),
    )

    assessment_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    debtor_id: Mapped[str] = mapped_column(ForeignKey("debtors.debtor_id", ondelete="CASCADE"), index=True)
    rule_version: Mapped[str] = mapped_column(String(32), default="v1.0.0")
    assessment_timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    data_date: Mapped[str] = mapped_column(String(10), index=True)
    risk_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    risk_level: Mapped[str | None] = mapped_column(String(16), nullable=True)
    effective_risk_level: Mapped[str | None] = mapped_column(String(16), nullable=True)
    alert_reasons: Mapped[list] = mapped_column(JSON, default=list)
    cash_flow_coverage: Mapped[float | None] = mapped_column(Float, nullable=True)
    outstanding_growth_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    utilization_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    recommended_action: Mapped[str] = mapped_column(Text)
    urgent_review: Mapped[bool] = mapped_column(Boolean, default=False)
    data_quality_status: Mapped[str] = mapped_column(String(32), default="VALID")
    data_quality_errors: Mapped[list] = mapped_column(JSON, default=list)

    debtor: Mapped["Debtor"] = relationship(back_populates="assessments")


class OfficerReview(Base):
    __tablename__ = "officer_reviews"

    review_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    assessment_id: Mapped[str] = mapped_column(ForeignKey("risk_assessments.assessment_id", ondelete="CASCADE"), index=True)
    debtor_id: Mapped[str] = mapped_column(ForeignKey("debtors.debtor_id", ondelete="CASCADE"), index=True)
    debtor_code: Mapped[str] = mapped_column(String(64), index=True)
    status: Mapped[str] = mapped_column(String(32))
    original_level: Mapped[str | None] = mapped_column(String(16), nullable=True)
    adjusted_level: Mapped[str | None] = mapped_column(String(16), nullable=True)
    reviewer_name: Mapped[str] = mapped_column(String(255))
    reviewer_role: Mapped[str] = mapped_column(String(128))
    reason: Mapped[str] = mapped_column(Text)
    action_plan: Mapped[str] = mapped_column(Text)
    reviewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    debtor: Mapped["Debtor"] = relationship(back_populates="reviews")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    log_id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    actor: Mapped[str] = mapped_column(String(255))
    action: Mapped[str] = mapped_column(String(64))
    entity: Mapped[str] = mapped_column(String(64))
    entity_id: Mapped[str] = mapped_column(String(64), index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    old_value: Mapped[str] = mapped_column(Text, default="")
    new_value: Mapped[str] = mapped_column(Text, default="")
    reason: Mapped[str] = mapped_column(Text, default="")
