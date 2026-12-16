"""
Indian statutory payroll rules, kept in one place so they are easy to update.

Verified against public sources in December 2026. Rates and limits change,
so check these values against official notifications before relying on them.
"""
import math
import os

# ---- Provident Fund (EPF) ----
# EPF wage ceiling raised from 15,000 to 25,000 w.e.f. 17 Sep 2026 (S.O. 5109(E)).
PF_WAGE_CEILING = 25_000
PF_EMPLOYEE_RATE = 0.12
PF_EMPLOYER_RATE = 0.12  # 3.67% EPF + 8.33% EPS (EDLI/admin charges not included)
# Labour Codes: if allowances exceed 50% of total pay, the excess counts as wages.
APPLY_50_PERCENT_WAGE_RULE = True

# ---- ESI ----
ESI_WAGE_CEILING = 21_000  # monthly gross; employees above it are not covered
ESI_EMPLOYEE_RATE = 0.0075
ESI_EMPLOYER_RATE = 0.0325

# ---- Professional tax: Andhra Pradesh (monthly, on gross) ----
# (upper limit inclusive, tax); None = no upper limit
PROFESSIONAL_TAX_SLABS = [(15_000, 0), (20_000, 150), (None, 200)]

# ---- Income tax (TDS estimate): new regime, FY 2026-27 ----
STANDARD_DEDUCTION = 75_000
NEW_REGIME_SLABS = [
    (400_000, 0.00),
    (800_000, 0.05),
    (1_200_000, 0.10),
    (1_600_000, 0.15),
    (2_000_000, 0.20),
    (2_400_000, 0.25),
    (None, 0.30),
]
REBATE_INCOME_LIMIT = 1_200_000
REBATE_MAX = 60_000
CESS_RATE = 0.04

# ---- Attendance -> paid days ----
FULL_DAY_HOURS = 6.0  # worked hours (breaks excluded) needed for a full day
HALF_DAY_HOURS = 3.0  # worked hours needed for a half day

_DAY_INDEX = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}
WEEKLY_OFF_DAYS = {
    _DAY_INDEX[d.strip().lower()[:3]]
    for d in os.getenv("WEEKLY_OFF_DAYS", "sat,sun").split(",")
    if d.strip().lower()[:3] in _DAY_INDEX
}


def rupees(value: float) -> int:
    """Round half up to whole rupees."""
    return int(math.floor(value + 0.5))


def day_credit(worked_hours: float) -> float:
    if worked_hours >= FULL_DAY_HOURS:
        return 1.0
    if worked_hours >= HALF_DAY_HOURS:
        return 0.5
    return 0.0


def professional_tax(monthly_gross: float) -> int:
    for limit, tax in PROFESSIONAL_TAX_SLABS:
        if limit is None or monthly_gross <= limit:
            return tax
    return 0


def pf_wages(basic_earned: float, structure_gross_earned: float, on_actual: bool) -> float:
    wages = basic_earned
    if APPLY_50_PERCENT_WAGE_RULE:
        wages = max(wages, 0.5 * structure_gross_earned)
    if not on_actual:
        wages = min(wages, PF_WAGE_CEILING)
    return wages


def esi_amounts(structure_gross: float, gross_earned: float) -> tuple[int, int]:
    """(employee, employer). ESIC rounds contributions up to the next rupee."""
    if structure_gross > ESI_WAGE_CEILING or gross_earned <= 0:
        return 0, 0
    # round(.., 2) first so float noise (135.00000000000003) is not rounded up
    return (
        math.ceil(round(gross_earned * ESI_EMPLOYEE_RATE, 2)),
        math.ceil(round(gross_earned * ESI_EMPLOYER_RATE, 2)),
    )


def annual_income_tax(annual_gross: float) -> int:
    """New-regime tax (incl. cess) on a salaried person's annual gross."""
    taxable = max(annual_gross - STANDARD_DEDUCTION, 0)

    tax = 0.0
    lower = 0.0
    for upper, rate in NEW_REGIME_SLABS:
        top = taxable if upper is None else min(taxable, upper)
        if top > lower:
            tax += (top - lower) * rate
        if upper is None or taxable <= upper:
            break
        lower = upper

    if taxable <= REBATE_INCOME_LIMIT:
        tax = max(tax - REBATE_MAX, 0)
    else:
        # Marginal relief: tax cannot exceed the income above the rebate limit
        tax = min(tax, taxable - REBATE_INCOME_LIMIT)

    return rupees(tax * (1 + CESS_RATE))


def monthly_tds(annual_gross: float) -> int:
    return rupees(annual_income_tax(annual_gross) / 12)
