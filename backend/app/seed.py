from sqlalchemy.orm import Session

from app.models import Debtor, RiskAssessment, User
from app.risk_engine import evaluate_risk_engine


def seed_initial_data(db: Session) -> None:
    if db.query(User).count() == 0:
        db.add_all(
            [
                User(
                    email="thanaphat@factoring.local",
                    full_name="ธัญพัฒน์ ศรีลอยเมือง",
                    role="Credit Review Officer",
                ),
                User(
                    email="kasira@factoring.local",
                    full_name="กษิรา วัฒนกุล",
                    role="Credit Risk Supervisor",
                ),
            ]
        )
        db.commit()

    if db.query(Debtor).count() > 0:
        return

    sample_debtors = [
        {
            "debtor_code": "D001",
            "debtor_name": "บจก. สยามพรีซิชั่น เมทัล",
            "sector": "ผลิตชิ้นส่วนยานยนต์",
            "credit_limit": 8_000_000,
            "outstanding_balance": 7_450_000,
            "dpd": 96,
            "late_payments_3m": 3,
            "monthly_income": 5_200_000,
            "monthly_cash_inflow": 820_000,
            "monthly_debt_payment": 1_150_000,
            "balance_3m_ago": 5_600_000,
            "last_payment_date": "2026-09-20",
            "data_date": "2026-12-25",
        },
        {
            "debtor_code": "D004",
            "debtor_name": "บจก. แพ็คเกจจิ้ง ไทยแลนด์",
            "sector": "บรรจุภัณฑ์อาหาร",
            "credit_limit": 7_000_000,
            "outstanding_balance": 5_850_000,
            "dpd": 44,
            "late_payments_3m": 2,
            "monthly_income": 4_800_000,
            "monthly_cash_inflow": 890_000,
            "monthly_debt_payment": 950_000,
            "balance_3m_ago": 4_400_000,
            "last_payment_date": "2026-11-11",
            "data_date": "2026-12-25",
        },
        {
            "debtor_code": "D019",
            "debtor_name": "บจก. โปรเฟสชั่นแนล คลีนนิ่ง เซอร์วิส",
            "sector": "บริการทำความสะอาดอาคาร",
            "credit_limit": 2_500_000,
            "outstanding_balance": 1_250_000,
            "dpd": 0,
            "late_payments_3m": 0,
            "monthly_income": 2_400_000,
            "monthly_cash_inflow": 610_000,
            "monthly_debt_payment": 320_000,
            "balance_3m_ago": 1_300_000,
            "last_payment_date": "2026-12-22",
            "data_date": "2026-12-25",
        },
    ]

    for item in sample_debtors:
        debtor = Debtor(**item)
        db.add(debtor)
        db.flush()
        eval_res = evaluate_risk_engine(item)
        db.add(RiskAssessment(debtor_id=debtor.debtor_id, **eval_res))

    db.commit()
