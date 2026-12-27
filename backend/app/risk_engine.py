import csv
import io
import math
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

RULE_VERSION = "v1.0.0"

REQUIRED_COLUMNS = (
    "debtor_code",
    "debtor_name",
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
)

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def is_valid_iso_date(value: str | None) -> bool:
    if not value:
        return False
    trimmed = value.strip()
    if not _ISO_DATE_RE.match(trimmed):
        return False
    try:
        datetime.strptime(trimmed, "%Y-%m-%d")
        return True
    except ValueError:
        return False


def _is_valid_number(val: Any) -> bool:
    if val is None or isinstance(val, bool):
        return False
    try:
        num = float(val)
        return not math.isnan(num) and not math.isinf(num)
    except (TypeError, ValueError):
        return False


def validate_debtor_input(payload: dict[str, Any]) -> list[str]:
    errors: list[str] = []

    if not str(payload.get("debtor_code") or "").strip():
        errors.append("ขาดรหัสลูกหนี้ (debtor_code)")
    if not str(payload.get("debtor_name") or "").strip():
        errors.append("ขาดชื่อลูกหนี้ (debtor_name)")

    non_negative_fields = [
        ("credit_limit", "วงเงินสินเชื่อ (credit_limit)"),
        ("outstanding_balance", "ยอดหนี้คงค้าง (outstanding_balance)"),
        ("dpd", "จำนวนวันค้างชำระ (dpd)"),
        ("late_payments_3m", "จำนวนครั้งจ่ายล่าช้าใน 3 เดือน (late_payments_3m)"),
        ("monthly_income", "รายได้ต่อเดือน (monthly_income)"),
        ("monthly_cash_inflow", "เงินสดรับต่อเดือน (monthly_cash_inflow)"),
        ("monthly_debt_payment", "ภาระชำระหนี้ต่อเดือน (monthly_debt_payment)"),
    ]

    for key, label in non_negative_fields:
        val = payload.get(key)
        if not _is_valid_number(val):
            errors.append(f"ข้อมูลจำเป็นไม่ครบหรือไม่ใช่ตัวเลข: {label}")
        elif float(val) < 0:
            errors.append(f"ค่าต้องไม่ติดลบ: {label} ({val})")

    credit_limit = payload.get("credit_limit")
    if _is_valid_number(credit_limit) and float(credit_limit) == 0:
        errors.append("วงเงินสินเชื่อ (credit_limit) ต้องมากกว่า 0")

    for int_key, int_label in [
        ("dpd", "จำนวนวันค้างชำระ (dpd)"),
        ("late_payments_3m", "จำนวนครั้งจ่ายล่าช้า (late_payments_3m)"),
    ]:
        val = payload.get(int_key)
        if _is_valid_number(val) and not float(val).is_integer():
            errors.append(f"{int_label} ต้องเป็นจำนวนเต็ม ({val})")

    bal_3m = payload.get("balance_3m_ago")
    if bal_3m is not None:
        if not _is_valid_number(bal_3m) or float(bal_3m) < 0:
            errors.append(f"ยอดหนี้ 3 เดือนก่อน (balance_3m_ago) ไม่ถูกต้อง ({bal_3m})")

    last_pay = payload.get("last_payment_date")
    if not is_valid_iso_date(str(last_pay or "")):
        errors.append(
            f"รูปแบบวันที่ชำระล่าสุดไม่ถูกต้อง (last_payment_date: {last_pay or 'ว่าง'}) ต้องเป็น YYYY-MM-DD"
        )

    data_date = payload.get("data_date")
    if not is_valid_iso_date(str(data_date or "")):
        errors.append(
            f"รูปแบบวันที่อ้างอิงข้อมูลไม่ถูกต้อง (data_date: {data_date or 'ว่าง'}) ต้องเป็น YYYY-MM-DD"
        )

    return errors


def classify_risk_level(score: int) -> str:
    if score >= 60:
        return "HIGH"
    if score >= 30:
        return "MEDIUM"
    return "LOW"


def recommended_action_for(level: str, urgent: bool, quality: str) -> str:
    if quality == "DATA_INVALID":
        return "ระงับการคำนวณคะแนน ส่งคืนข้อมูลให้ Data Operator แก้ไขและนำเข้าใหม่"
    if urgent:
        return "เร่งเข้าพบผู้บริหารลูกหนี้ ตรวจสอบเอกสารสิทธิ์ Invoice/Buyer และนำเข้าที่ประชุม Credit Risk เร่งด่วน (DPD > 90 วัน)"
    if level == "HIGH":
        return "เร่งตรวจสอบสาเหตุ ติดตามกระแสเงินสดและเอกสารวางบิล และจัดทำแผนติดตามเชิงรุกภายใน 3 วันทำการ"
    if level == "MEDIUM":
        return "เพิ่มความถี่ในการติดตามการชำระหนี้ ตรวจสอบแนวโน้ม Cash Inflow และติดต่อประสานงานลูกหนี้"
    return "ติดตามตามรอบปกติ (Monitoring Routine)"


def evaluate_risk_engine(payload: dict[str, Any]) -> dict[str, Any]:
    errors = validate_debtor_input(payload)
    now_iso = datetime.now(timezone.utc)

    if errors:
        return {
            "rule_version": RULE_VERSION,
            "assessment_timestamp": now_iso,
            "data_date": str(payload.get("data_date") or ""),
            "risk_score": None,
            "risk_level": None,
            "effective_risk_level": None,
            "alert_reasons": [
                {
                    "rule_code": "DQ_INVALID",
                    "factor": "DATA_QUALITY",
                    "condition_label": "ข้อมูลไม่ครบหรือผิดรูปแบบ",
                    "points": 0,
                    "detail": "; ".join(errors),
                }
            ],
            "cash_flow_coverage": None,
            "outstanding_growth_pct": None,
            "utilization_pct": None,
            "recommended_action": recommended_action_for("LOW", False, "DATA_INVALID"),
            "urgent_review": False,
            "data_quality_status": "DATA_INVALID",
            "data_quality_errors": errors,
        }

    dpd = int(float(payload["dpd"]))
    late_3m = int(float(payload["late_payments_3m"]))
    credit_limit = float(payload["credit_limit"])
    outstanding = float(payload["outstanding_balance"])
    inflow = float(payload["monthly_cash_inflow"])
    debt_payment = float(payload["monthly_debt_payment"])
    bal_3m = float(payload["balance_3m_ago"]) if payload.get("balance_3m_ago") is not None else None

    score = 0
    quality_status = "VALID"
    quality_warnings: list[str] = []
    reasons: list[dict[str, Any]] = []

    # 1. DPD — Non-overlapping bands
    if dpd > 60:
        score += 50
        reasons.append({
            "rule_code": "DPD_GT_60",
            "factor": "DPD",
            "condition_label": "DPD > 60 วัน",
            "points": 50,
            "detail": f"ค้างชำระ {dpd} วัน (เกิน 60 วัน)",
        })
    elif dpd >= 31:
        score += 40
        reasons.append({
            "rule_code": "DPD_31_60",
            "factor": "DPD",
            "condition_label": "DPD 31–60 วัน",
            "points": 40,
            "detail": f"ค้างชำระ {dpd} วัน",
        })
    elif dpd >= 8:
        score += 25
        reasons.append({
            "rule_code": "DPD_8_30",
            "factor": "DPD",
            "condition_label": "DPD 8–30 วัน",
            "points": 25,
            "detail": f"ค้างชำระ {dpd} วัน",
        })
    elif dpd >= 1:
        score += 15
        reasons.append({
            "rule_code": "DPD_1_7",
            "factor": "DPD",
            "condition_label": "DPD 1–7 วัน",
            "points": 15,
            "detail": f"ค้างชำระ {dpd} วัน",
        })

    urgent_review = dpd > 90
    if urgent_review:
        reasons.append({
            "rule_code": "URGENT_DPD_GT_90",
            "factor": "URGENT_TRIGGER",
            "condition_label": "DPD > 90 วัน (Urgent Trigger)",
            "points": 0,
            "detail": f"เข้าเกณฑ์ตรวจสอบเร่งด่วนตามนโยบายองค์กร (ค้างชำระ {dpd} วัน)",
        })

    # 2. Late Payment in 3 months
    if late_3m >= 2:
        score += 10
        reasons.append({
            "rule_code": "LATE_GE_2",
            "factor": "LATE_PAYMENT",
            "condition_label": "จ่ายล่าช้า ≥ 2 ครั้งใน 3 เดือน",
            "points": 10,
            "detail": f"พบการชำระล่าช้า {late_3m} ครั้งในรอบ 3 เดือน",
        })
    elif late_3m == 1:
        score += 5
        reasons.append({
            "rule_code": "LATE_EQ_1",
            "factor": "LATE_PAYMENT",
            "condition_label": "จ่ายล่าช้า 1 ครั้งใน 3 เดือน",
            "points": 5,
            "detail": "พบการชำระล่าช้า 1 ครั้งในรอบ 3 เดือน",
        })

    # 3. Cash Flow Coverage
    coverage: float | None = None
    if debt_payment == 0:
        quality_status = "REVIEW_REQUIRED"
        quality_warnings.append("ภาระชำระหนี้ต่อเดือนเท่ากับ 0 จึงไม่สามารถคำนวณ Cash Flow Coverage ได้")
        reasons.append({
            "rule_code": "CF_DIV_ZERO",
            "factor": "DATA_QUALITY",
            "condition_label": "ตรวจสอบภาระหนี้เป็นศูนย์",
            "points": 0,
            "detail": "monthly_debt_payment = 0 ต้องให้เจ้าหน้าที่ตรวจสอบเพิ่มเติม",
        })
    else:
        coverage = inflow / debt_payment
        if coverage < 1.0:
            score += 25
            reasons.append({
                "rule_code": "CF_LT_1",
                "factor": "CASH_FLOW_COVERAGE",
                "condition_label": "Cash Flow Coverage < 1.0",
                "points": 25,
                "detail": f"อัตราส่วน {coverage:.2f}x (เงินสดรับไม่เพียงพอชำระหนี้รายเดือน)",
            })
        elif coverage < 1.2:
            score += 15
            reasons.append({
                "rule_code": "CF_1_TO_1_2",
                "factor": "CASH_FLOW_COVERAGE",
                "condition_label": "Cash Flow Coverage 1.0–1.19",
                "points": 15,
                "detail": f"อัตราส่วน {coverage:.2f}x (สภาพคล่องอยู่ในช่วงเฝ้าระวัง)",
            })

    # 4. Outstanding Growth vs 3 months ago
    growth_pct: float | None = None
    if bal_3m is None or bal_3m == 0:
        if outstanding > 0:
            quality_warnings.append("ไม่มียอดหนี้ 3 เดือนก่อน (0 หรือว่าง) จึงไม่คำนวณอัตราการเติบโตของยอดหนี้")
    else:
        growth_pct = ((outstanding - bal_3m) / bal_3m) * 100.0
        if growth_pct > 20.0:
            score += 10
            reasons.append({
                "rule_code": "GROWTH_GT_20",
                "factor": "OUTSTANDING_GROWTH",
                "condition_label": "ยอดหนี้เพิ่ม > 20% จาก 3 เดือนก่อน",
                "points": 10,
                "detail": f"ยอดหนี้เติบโต +{growth_pct:.1f}%",
            })

    utilization_pct = (outstanding / credit_limit) * 100.0 if credit_limit > 0 else None
    clamped_score = max(0, min(100, round(score)))
    risk_level = classify_risk_level(clamped_score)

    return {
        "rule_version": RULE_VERSION,
        "assessment_timestamp": now_iso,
        "data_date": str(payload["data_date"]).strip(),
        "risk_score": clamped_score,
        "risk_level": risk_level,
        "effective_risk_level": risk_level,
        "alert_reasons": reasons,
        "cash_flow_coverage": coverage,
        "outstanding_growth_pct": growth_pct,
        "utilization_pct": utilization_pct,
        "recommended_action": recommended_action_for(risk_level, urgent_review, quality_status),
        "urgent_review": urgent_review,
        "data_quality_status": quality_status,
        "data_quality_errors": quality_warnings,
    }


def parse_and_validate_csv(csv_text: str) -> tuple[list[str], list[dict[str, Any]]]:
    cleaned = csv_text.lstrip("\ufeff")
    reader = csv.DictReader(io.StringIO(cleaned))
    headers = [h.strip().lower() for h in (reader.fieldnames or [])]
    seen_codes: set[str] = set()
    results: list[dict[str, Any]] = []

    def _parse_req_num(v: str | None) -> float:
        if v is None or v.strip() == "":
            return float("nan")
        try:
            return float(v.replace(",", "").strip())
        except ValueError:
            return float("nan")

    def _parse_opt_num(v: str | None) -> float | None:
        if v is None or v.strip() == "":
            return None
        try:
            return float(v.replace(",", "").strip())
        except ValueError:
            return float("nan")

    for idx, raw_row in enumerate(reader, start=2):
        row = {(k or "").strip().lower(): (v or "").strip() for k, v in raw_row.items()}
        code = row.get("debtor_code", "")
        errors: list[str] = []

        if code and code in seen_codes:
            errors.append(f"พบรหัสลูกหนี้ซ้ำในไฟล์นำเข้าเดียวกัน ({code})")
        if code:
            seen_codes.add(code)

        candidate: dict[str, Any] = {
            "debtor_code": code,
            "debtor_name": row.get("debtor_name", ""),
            "credit_limit": _parse_req_num(row.get("credit_limit")),
            "outstanding_balance": _parse_req_num(row.get("outstanding_balance")),
            "dpd": _parse_req_num(row.get("dpd")),
            "late_payments_3m": _parse_req_num(row.get("late_payments_3m")),
            "monthly_income": _parse_req_num(row.get("monthly_income")),
            "monthly_cash_inflow": _parse_req_num(row.get("monthly_cash_inflow")),
            "monthly_debt_payment": _parse_req_num(row.get("monthly_debt_payment")),
            "balance_3m_ago": _parse_opt_num(row.get("balance_3m_ago")),
            "last_payment_date": row.get("last_payment_date", ""),
            "data_date": row.get("data_date", ""),
            "sector": row.get("sector") or "SME ทั่วไป",
        }

        errors.extend(validate_debtor_input(candidate))
        if errors:
            results.append({
                "row_number": idx,
                "debtor_code": code,
                "status": "INVALID",
                "errors": errors,
                "parsed": None,
                "assessment": None,
            })
        else:
            assessment = evaluate_risk_engine(candidate)
            results.append({
                "row_number": idx,
                "debtor_code": code,
                "status": "VALID",
                "errors": [],
                "parsed": candidate,
                "assessment": assessment,
            })

    return headers, results


def run_blueprint_minimum_test_cases() -> list[dict[str, Any]]:
    base = {
        "debtor_code": "TEST",
        "debtor_name": "Test Company",
        "credit_limit": 5_000_000,
        "outstanding_balance": 2_000_000,
        "dpd": 0,
        "late_payments_3m": 0,
        "monthly_income": 3_000_000,
        "monthly_cash_inflow": 800_000,
        "monthly_debt_payment": 500_000,
        "balance_3m_ago": 2_000_000,
        "last_payment_date": "2026-12-20",
        "data_date": "2026-12-25",
    }

    t1 = evaluate_risk_engine({**base, "debtor_code": "TC-01"})
    t2 = evaluate_risk_engine({**base, "debtor_code": "TC-02", "dpd": 15})
    t3 = evaluate_risk_engine({**base, "debtor_code": "TC-03", "monthly_cash_inflow": 400_000, "monthly_debt_payment": 500_000})
    t4 = evaluate_risk_engine({**base, "debtor_code": "TC-04", "outstanding_balance": 2_600_000, "balance_3m_ago": 2_000_000})
    t5 = evaluate_risk_engine({**base, "debtor_code": "TC-05", "debtor_name": "", "credit_limit": float("nan")})
    t6 = evaluate_risk_engine({**base, "debtor_code": "TC-06", "dpd": -5, "outstanding_balance": -100_000})
    t7 = evaluate_risk_engine({**base, "debtor_code": "TC-07", "dpd": 95})
    t8 = evaluate_risk_engine({**base, "debtor_code": "TC-08", "dpd": 35, "monthly_cash_inflow": 420_000})

    return [
        {
            "id": "TC-01",
            "passed": t1["risk_score"] == 0 and t1["risk_level"] == "LOW" and len(t1["alert_reasons"]) == 0,
            "score": t1["risk_score"],
            "level": t1["risk_level"],
            "urgent": t1["urgent_review"],
            "quality": t1["data_quality_status"],
        },
        {
            "id": "TC-02",
            "passed": t2["risk_score"] == 25 and sum(1 for r in t2["alert_reasons"] if r["factor"] == "DPD") == 1,
            "score": t2["risk_score"],
            "level": t2["risk_level"],
            "urgent": t2["urgent_review"],
            "quality": t2["data_quality_status"],
        },
        {
            "id": "TC-03",
            "passed": t3["risk_score"] == 25 and any(r["rule_code"] == "CF_LT_1" for r in t3["alert_reasons"]),
            "score": t3["risk_score"],
            "level": t3["risk_level"],
            "urgent": t3["urgent_review"],
            "quality": t3["data_quality_status"],
        },
        {
            "id": "TC-04",
            "passed": t4["risk_score"] == 10 and any(r["rule_code"] == "GROWTH_GT_20" for r in t4["alert_reasons"]),
            "score": t4["risk_score"],
            "level": t4["risk_level"],
            "urgent": t4["urgent_review"],
            "quality": t4["data_quality_status"],
        },
        {
            "id": "TC-05",
            "passed": t5["risk_score"] is None and t5["data_quality_status"] == "DATA_INVALID",
            "score": t5["risk_score"],
            "level": t5["risk_level"],
            "urgent": t5["urgent_review"],
            "quality": t5["data_quality_status"],
        },
        {
            "id": "TC-06",
            "passed": t6["data_quality_status"] == "DATA_INVALID" and len(t6["data_quality_errors"]) >= 2,
            "score": t6["risk_score"],
            "level": t6["risk_level"],
            "urgent": t6["urgent_review"],
            "quality": t6["data_quality_status"],
        },
        {
            "id": "TC-07",
            "passed": t7["risk_score"] == 50 and t7["urgent_review"] is True,
            "score": t7["risk_score"],
            "level": t7["risk_level"],
            "urgent": t7["urgent_review"],
            "quality": t7["data_quality_status"],
        },
        {
            "id": "TC-08",
            "passed": t8["risk_score"] == 65 and t8["risk_level"] == "HIGH" and len(t8["recommended_action"]) > 0,
            "score": t8["risk_score"],
            "level": t8["risk_level"],
            "urgent": t8["urgent_review"],
            "quality": t8["data_quality_status"],
        },
    ]
