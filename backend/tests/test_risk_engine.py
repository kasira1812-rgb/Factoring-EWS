from app.risk_engine import run_blueprint_minimum_test_cases


def test_blueprint_minimum_8_cases():
    results = run_blueprint_minimum_test_cases()
    assert len(results) == 8
    for case in results:
        assert case["passed"] is True, f"Case {case['id']} failed: {case}"
