import csv
import hashlib
import io
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, SessionLocal, engine, get_db
from app.models import AuditLog, Debtor, ImportBatch, OfficerReview, RiskAssessment
from app.risk_engine import (
    REQUIRED_COLUMNS,
    RULE_VERSION,
    parse_and_validate_csv,
    run_blueprint_minimum_test_cases,
)
from app.schemas import (
    AuditLogOut,
    DebtorOut,
    ImportBatchOut,
    OfficerReviewCreate,
    OfficerReviewOut,
    PortfolioSummaryOut,
    RiskAssessmentOut,
)
from app.seed import seed_initial_data


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _serialize_debtor(debtor: Debtor, db: Session) -> DebtorOut:
    latest_asm = (
        db.query(RiskAssessment)
        .filter(RiskAssessment.debtor_id == debtor.debtor_id)
        .order_by(desc(RiskAssessment.data_date), desc(RiskAssessment.assessment_timestamp))
        .first()
    )
    reviews = (
        db.query(OfficerReview)
        .filter(OfficerReview.debtor_id == debtor.debtor_id)
        .order_by(desc(OfficerReview.reviewed_at))
        .all()
    )
    return DebtorOut(
        debtor_id=debtor.debtor_id,
        debtor_code=debtor.debtor_code,
        debtor_name=debtor.debtor_name,
        sector=debtor.sector,
        credit_limit=debtor.credit_limit,
        outstanding_balance=debtor.outstanding_balance,
        dpd=debtor.dpd,
        late_payments_3m=debtor.late_payments_3m,
        monthly_income=debtor.monthly_income,
        monthly_cash_inflow=debtor.monthly_cash_inflow,
        monthly_debt_payment=debtor.monthly_debt_payment,
        balance_3m_ago=debtor.balance_3m_ago,
        last_payment_date=debtor.last_payment_date,
        data_date=debtor.data_date,
        latest_assessment=RiskAssessmentOut.model_validate(latest_asm, from_attributes=True)
        if latest_asm
        else None,
        reviews=[OfficerReviewOut.model_validate(r, from_attributes=True) for r in reviews],
    )


@app.get("/health")
def health_check():
    backend_type = "sqlite" if settings.sqlalchemy_database_url.startswith("sqlite") else "postgresql"
    return {
        "status": "ok",
        "environment": settings.app_env,
        "database": backend_type,
        "rule_version": RULE_VERSION,
    }


@app.get("/api/v1/risk-engine/test-cases")
def get_risk_engine_test_cases():
    results = run_blueprint_minimum_test_cases()
    return {
        "rule_version": RULE_VERSION,
        "total": len(results),
        "passed": sum(1 for r in results if r["passed"]),
        "cases": results,
    }


@app.get("/api/v1/debtors", response_model=list[DebtorOut])
def list_debtors(db: Session = Depends(get_db)):
    debtors = db.query(Debtor).order_by(Debtor.debtor_code.asc()).all()
    return [_serialize_debtor(d, db) for d in debtors]


@app.get("/api/v1/debtors/{debtor_id}", response_model=DebtorOut)
def get_debtor(debtor_id: str, db: Session = Depends(get_db)):
    debtor = db.query(Debtor).filter(Debtor.debtor_id == debtor_id).first()
    if not debtor:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลลูกหนี้")
    return _serialize_debtor(debtor, db)


@app.post("/api/v1/imports/csv", response_model=ImportBatchOut)
async def import_csv(
    file: UploadFile = File(...),
    uploaded_by: str = Form(default="System Operator"),
    db: Session = Depends(get_db),
):
    raw_bytes = await file.read()
    if len(raw_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="ไฟล์มีขนาดเกิน 10 MB")

    file_hash = hashlib.sha256(raw_bytes).hexdigest()
    existing_batch = db.query(ImportBatch).filter(ImportBatch.file_hash == file_hash).first()
    if existing_batch:
        raise HTTPException(status_code=409, detail="ไฟล์นี้ถูกนำเข้าแล้ว (Duplicate file hash)")

    try:
        csv_text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="ไฟล์ต้องเข้ารหัสเป็น UTF-8")

    headers, row_results = parse_and_validate_csv(csv_text)
    missing_cols = [c for c in REQUIRED_COLUMNS if c not in headers]
    if missing_cols:
        raise HTTPException(
            status_code=400,
            detail=f"ขาดคอลัมน์บังคับใน CSV: {', '.join(missing_cols)}",
        )

    valid_rows = [r for r in row_results if r["status"] == "VALID"]
    invalid_rows = [r for r in row_results if r["status"] == "INVALID"]

    for item in valid_rows:
        parsed = item["parsed"]
        asm_data = item["assessment"]

        debtor = db.query(Debtor).filter(Debtor.debtor_code == parsed["debtor_code"]).first()
        if debtor:
            for field in (
                "debtor_name",
                "sector",
                "credit_limit",
                "outstanding_balance",
                "dpd",
                "late_payments_3m",
                "monthly_income",
                "monthly_cash_inflow",
                "monthly_debt_payment",
                "balance_3m_ago",
                "last_payment_date",
                "data_date",
            ):
                setattr(debtor, field, parsed[field])
        else:
            debtor = Debtor(**parsed)
            db.add(debtor)
            db.flush()

        existing_asm = (
            db.query(RiskAssessment)
            .filter(
                RiskAssessment.debtor_id == debtor.debtor_id,
                RiskAssessment.data_date == asm_data["data_date"],
            )
            .first()
        )
        if existing_asm:
            for k, v in asm_data.items():
                setattr(existing_asm, k, v)
        else:
            db.add(RiskAssessment(debtor_id=debtor.debtor_id, **asm_data))

    total = len(row_results)
    pass_rate = (len(valid_rows) / total * 100.0) if total > 0 else 0.0
    batch = ImportBatch(
        filename=file.filename or "upload.csv",
        file_hash=file_hash,
        source="CSV_UPLOAD",
        uploaded_by=uploaded_by,
        total_rows=total,
        valid_rows=len(valid_rows),
        invalid_rows=len(invalid_rows),
        pass_rate=pass_rate,
        status="COMPLETED" if not invalid_rows else "PARTIAL_WITH_ERRORS",
        errors_preview=[
            {
                "row_number": r["row_number"],
                "debtor_code": r["debtor_code"],
                "errors": r["errors"],
            }
            for r in invalid_rows[:20]
        ],
    )
    db.add(batch)
    db.add(
        AuditLog(
            actor=uploaded_by,
            action="CSV_IMPORT",
            entity="import_batches",
            entity_id=batch.batch_id,
            old_value="",
            new_value=f"valid={len(valid_rows)}, invalid={len(invalid_rows)}",
            reason=f"นำเข้าไฟล์ {batch.filename}",
        )
    )
    db.commit()
    db.refresh(batch)
    return ImportBatchOut.model_validate(batch, from_attributes=True)


@app.post("/api/v1/reviews", response_model=OfficerReviewOut)
def submit_review(payload: OfficerReviewCreate, db: Session = Depends(get_db)):
    debtor = db.query(Debtor).filter(Debtor.debtor_id == payload.debtor_id).first()
    if not debtor:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลลูกหนี้")

    latest_asm = (
        db.query(RiskAssessment)
        .filter(RiskAssessment.debtor_id == debtor.debtor_id)
        .order_by(desc(RiskAssessment.data_date), desc(RiskAssessment.assessment_timestamp))
        .first()
    )
    if not latest_asm:
        raise HTTPException(status_code=400, detail="ยังไม่มีผลการประเมินความเสี่ยงสำหรับลูกหนี้รายนี้")

    old_effective = latest_asm.effective_risk_level or latest_asm.risk_level or ""
    if payload.status == "ADJUSTED":
        if not payload.adjusted_level:
            raise HTTPException(status_code=400, detail="ต้องระบุ adjusted_level เมื่อสถานะเป็น ADJUSTED")
        new_effective = payload.adjusted_level
    else:
        new_effective = latest_asm.risk_level

    latest_asm.effective_risk_level = new_effective

    review = OfficerReview(
        assessment_id=latest_asm.assessment_id,
        debtor_id=debtor.debtor_id,
        debtor_code=debtor.debtor_code,
        status=payload.status,
        original_level=latest_asm.risk_level,
        adjusted_level=payload.adjusted_level,
        reviewer_name=payload.reviewer_name,
        reviewer_role=payload.reviewer_role,
        reason=payload.reason,
        action_plan=payload.action_plan,
    )
    db.add(review)
    db.add(
        AuditLog(
            actor=f"{payload.reviewer_name} ({payload.reviewer_role})",
            action=f"REVIEW_{payload.status}",
            entity="officer_reviews",
            entity_id=debtor.debtor_code,
            old_value=old_effective,
            new_value=new_effective or "",
            reason=payload.reason,
        )
    )
    db.commit()
    db.refresh(review)
    return OfficerReviewOut.model_validate(review, from_attributes=True)


@app.get("/api/v1/audit-logs", response_model=list[AuditLogOut])
def list_audit_logs(db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(desc(AuditLog.timestamp)).limit(200).all()
    return [AuditLogOut.model_validate(l, from_attributes=True) for l in logs]


@app.get("/api/v1/reports/portfolio", response_model=PortfolioSummaryOut)
def get_portfolio_report(db: Session = Depends(get_db)):
    debtors = [_serialize_debtor(d, db) for d in db.query(Debtor).order_by(Debtor.debtor_code.asc()).all()]
    high = med = low = invalid = need_review = reviewed = 0
    total_exposure = 0.0

    for d in debtors:
        total_exposure += d.outstanding_balance
        asm = d.latest_assessment
        if not asm:
            continue
        eff = asm.effective_risk_level or asm.risk_level
        if eff == "HIGH":
            high += 1
        elif eff == "MEDIUM":
            med += 1
        elif eff == "LOW":
            low += 1
        else:
            invalid += 1

        if asm.urgent_review or asm.risk_level in ("HIGH", "MEDIUM"):
            need_review += 1
            if d.reviews:
                reviewed += 1

    coverage_pct = (reviewed / need_review * 100.0) if need_review > 0 else 100.0
    return PortfolioSummaryOut(
        total=len(debtors),
        high_count=high,
        medium_count=med,
        low_count=low,
        invalid_count=invalid,
        total_exposure=total_exposure,
        need_review_count=need_review,
        reviewed_count=reviewed,
        coverage_pct=coverage_pct,
        rule_version=RULE_VERSION,
        debtors=debtors,
    )


@app.get("/api/v1/reports/export.csv")
def export_portfolio_csv(db: Session = Depends(get_db)):
    report = get_portfolio_report(db)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "debtor_code",
            "debtor_name",
            "credit_limit",
            "outstanding_balance",
            "dpd",
            "late_payments_3m",
            "cash_flow_coverage",
            "outstanding_growth_pct",
            "risk_score",
            "system_risk_level",
            "effective_risk_level",
            "urgent_review",
            "review_status",
            "reviewer_name",
            "rule_version",
        ]
    )
    for d in report.debtors:
        asm = d.latest_assessment
        rev = d.reviews[0] if d.reviews else None
        writer.writerow(
            [
                d.debtor_code,
                d.debtor_name,
                d.credit_limit,
                d.outstanding_balance,
                d.dpd,
                d.late_payments_3m,
                f"{asm.cash_flow_coverage:.2f}" if asm and asm.cash_flow_coverage is not None else "",
                f"{asm.outstanding_growth_pct:.1f}" if asm and asm.outstanding_growth_pct is not None else "",
                asm.risk_score if asm and asm.risk_score is not None else "",
                asm.risk_level if asm and asm.risk_level else "",
                asm.effective_risk_level if asm and asm.effective_risk_level else "",
                "true" if asm and asm.urgent_review else "false",
                rev.status if rev else "PENDING",
                rev.reviewer_name if rev else "",
                asm.rule_version if asm else RULE_VERSION,
            ]
        )

    csv_bytes = ("\ufeff" + buf.getvalue()).encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="ews_portfolio_report_{RULE_VERSION}.csv"'},
    )
