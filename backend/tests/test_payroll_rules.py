import os
from datetime import date, datetime

os.environ.setdefault("AUTH_SECRET", "test-secret")
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")

from app import models, payroll_rules as r
from app.attendance import summarize_day


def test_professional_tax_andhra_pradesh():
    assert r.professional_tax(15_000) == 0
    assert r.professional_tax(15_001) == 150
    assert r.professional_tax(20_000) == 150
    assert r.professional_tax(20_001) == 200


def test_income_tax_new_regime():
    assert r.annual_income_tax(1_275_000) == 0          # 12.75L is tax free for salaried
    assert r.annual_income_tax(1_500_000) == 97_500     # 14.25L taxable + 4% cess
    assert r.annual_income_tax(1_285_000) == 10_400     # marginal relief just above 12L
    assert r.annual_income_tax(2_400_000) == 292_500
    assert r.monthly_tds(1_500_000) == 8_125


def test_pf_wages_ceiling_and_50_percent_rule():
    assert r.pf_wages(20_000, 40_000, on_actual=False) == 20_000
    assert r.pf_wages(10_000, 40_000, on_actual=False) == 20_000   # 50% rule lifts wages
    assert r.pf_wages(30_000, 60_000, on_actual=False) == 25_000   # capped at 25,000
    assert r.pf_wages(30_000, 60_000, on_actual=True) == 30_000    # contribute on actual


def test_esi():
    assert r.esi_amounts(18_000, 18_000) == (135, 585)
    assert r.esi_amounts(21_001, 21_001) == (0, 0)        # above the ceiling
    assert r.esi_amounts(18_000, 17_400) == (131, 566)    # rounded up


def test_day_credit():
    assert r.day_credit(8) == 1
    assert r.day_credit(6) == 1
    assert r.day_credit(4) == 0.5
    assert r.day_credit(2.9) == 0


def test_rupee_rounding_is_half_up():
    assert r.rupees(2.5) == 3
    assert r.rupees(45_833.5) == 45_834


def _session(day, start, end, mode="Office"):
    return models.AttendanceSession(
        employee_id=1,
        work_date=day,
        check_in=datetime.combine(day, start),
        check_out=datetime.combine(day, end) if end else None,
        work_mode=mode,
    )


def test_multiple_sessions_with_breaks():
    from datetime import time
    day = date(2026, 11, 3)
    sessions = [
        _session(day, time(9, 0), time(13, 0)),
        _session(day, time(14, 0), time(17, 30)),
    ]
    summary = summarize_day(sessions, datetime(2026, 12, 15, 10, 0))
    assert summary["worked_hours"] == 7.5
    assert summary["break_minutes"] == 60
    assert summary["session_count"] == 2
    assert summary["first_check_in"] == datetime(2026, 11, 3, 9, 0)
    assert summary["last_check_out"] == datetime(2026, 11, 3, 17, 30)
    assert summary["missed_checkout"] is False


def test_open_session_on_past_day_is_a_missed_checkout():
    from datetime import time
    day = date(2026, 11, 6)
    sessions = [_session(day, time(9, 0), time(11, 0)), _session(day, time(12, 0), None)]
    summary = summarize_day(sessions, datetime(2026, 12, 15, 10, 0))
    assert summary["missed_checkout"] is True
    assert summary["worked_hours"] == 2.0       # open session is not counted
    assert summary["last_check_out"] is None


def test_open_session_today_counts_as_working_now():
    from datetime import time
    day = date(2026, 12, 15)
    sessions = [_session(day, time(9, 0), None)]
    summary = summarize_day(sessions, datetime(2026, 12, 15, 11, 30))
    assert summary["working_now"] is True
    assert summary["worked_hours"] == 2.5
