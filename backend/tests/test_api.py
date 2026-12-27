from fastapi.testclient import TestClient

from app.main import app


def test_health_and_portfolio_and_review_flow():
    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        tc = client.get("/api/v1/risk-engine/test-cases")
        assert tc.status_code == 200
        assert tc.json()["passed"] == 8

        portfolio = client.get("/api/v1/reports/portfolio")
        assert portfolio.status_code == 200
        data = portfolio.json()
        assert data["total"] >= 3
        first_debtor_id = data["debtors"][0]["debtor_id"]

        review = client.post(
            "/api/v1/reviews",
            json={
                "debtor_id": first_debtor_id,
                "status": "ADJUSTED",
                "adjusted_level": "MEDIUM",
                "reviewer_name": "กษิรา วัฒนกุล",
                "reviewer_role": "Credit Risk Supervisor",
                "reason": "ลูกหนี้ชำระบางส่วนแล้วตามแผนปรับโครงสร้าง",
                "action_plan": "ติดตามงวดถัดไปภายใน 7 วัน",
            },
        )
        assert review.status_code == 200
        assert review.json()["status"] == "ADJUSTED"

        csv_res = client.get("/api/v1/reports/export.csv")
        assert csv_res.status_code == 200
        assert "debtor_code" in csv_res.text
