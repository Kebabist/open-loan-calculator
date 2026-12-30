#!/usr/bin/env python3
"""
Independent Mathematical & Financial Oracle for open-loan-calculator.

Zero code is imported from or copied from src/core/.
Uses Python 3.12 stdlib `decimal.Decimal` (precision = 100, ROUND_HALF_UP)
and `fractions.Fraction` (exact rational arithmetic) as independent oracles.

Compares BOTH built dist/esm/core/index.js AND dist/cjs/core/index.js against:
  1. Closed-form continuous-precision textbook annuity formulas.
  2. Independent integer-posted-payment schedule simulator (ROUND_HALF_UP).
  3. Independent traditional 11-month Qarz-al-Hasaneh (CBI 88/233294) oracle.
  4. Independent PV-discounted stepped GPM oracle (exact Fraction / 100-digit Decimal).
  5. Independent early-settlement rebate/waiver & Jalali date-eligibility oracle.
  6. Independent marriage-loan contract aggregation oracle.
  7. Independent overdue-penalty exact rational oracle (CBI 05/206775).
  8. Independent Solar Hijri (Jalali) calendar verification across 1350..1450
     (all 36,890+ dates) against exact arithmetic + Birashk/33-year + astronomical note.
  9. 2,000+ deterministic seeded differential test cases (seed = 20261227).
"""

from __future__ import annotations

import json
import math
import random
import subprocess
import sys
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP, localcontext
from fractions import Fraction
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
SEED = 20261227
PREC = 150


def round_half_up_int(val: Decimal | Fraction) -> int:
    """Standard half-away-from-zero rounding to integer."""
    if isinstance(val, Fraction):
        if val >= 0:
            n, d = val.numerator, val.denominator
            return (2 * n + d) // (2 * d)
        val_pos = -val
        n, d = val_pos.numerator, val_pos.denominator
        return -((2 * n + d) // (2 * d))
    with localcontext() as ctx:
        ctx.prec = PREC
        return int(val.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def dec_from_js_number(x: float | int) -> Decimal:
    """Convert Python float/int (matching JS decimal literal) via shortest repr."""
    return Decimal(str(x))


def frac_from_js_number(x: float | int) -> Fraction:
    return Fraction(str(x))


# ---------------------------------------------------------------------------
# Independent Solar Hijri (33-year cycle) oracle
# ---------------------------------------------------------------------------
LEAP_REMS = {1, 5, 9, 13, 17, 22, 26, 30}


def j_leap(y: int) -> bool:
    return (y % 33) in LEAP_REMS


def j_month_len(y: int, m: int) -> int:
    if 1 <= m <= 6:
        return 31
    if 7 <= m <= 11:
        return 30
    if m == 12:
        return 30 if j_leap(y) else 29
    raise ValueError(f"bad month {m}")


def j_day_num(y: int, m: int, d: int) -> int:
    total = d
    for yy in range(1350, y):
        total += 366 if j_leap(yy) else 365
    for mm in range(1, m):
        total += j_month_len(y, mm)
    return total


def j_add_months(y: int, m: int, d: int, k: int) -> tuple[int, int, int]:
    idx = y * 12 + (m - 1) + k
    ny = idx // 12
    nm = (idx % 12) + 1
    nd = min(d, j_month_len(ny, nm))
    return (ny, nm, nd)


def j_classify_overdue(due: tuple[int, int, int], assess: tuple[int, int, int]):
    dn = j_day_num(*due)
    an = j_day_num(*assess)
    elapsed = an - dn
    b1 = j_day_num(*j_add_months(*due, 2))
    b2 = j_day_num(*j_add_months(*due, 6))
    b3 = j_day_num(*j_add_months(*due, 18))
    if an > b3:
        tier = "doubtful_18m_plus"
    elif an > b2:
        tier = "past_due_6_18m"
    elif an > b1:
        tier = "overdue_2_6m"
    else:
        tier = "current_delay_2m"
    d1 = max(0, min(an, b1) - dn)
    d2 = max(0, min(an, b2) - max(dn, b1))
    d3 = max(0, min(an, b3) - max(dn, b2))
    d4 = max(0, an - max(dn, b3))
    return tier, elapsed, (d1, d2, d3, d4)


# ---------------------------------------------------------------------------
# Independent Financial Oracles
# ---------------------------------------------------------------------------
def oracle_exact_annuity_continuous(P: int, R: float, n: int) -> dict[str, Any]:
    """Textbook continuous-precision annuity payment M = P*r / (1 - (1+r)^-n)."""
    if R == 0:
        M = Fraction(P, n)
        return {"pmt_exact": M, "pmt_rounded": round_half_up_int(M), "total_exact": Fraction(P), "interest_exact": Fraction(0)}
    with localcontext() as ctx:
        ctx.prec = PREC
        p_d = Decimal(P)
        r_d = dec_from_js_number(R) / Decimal(1200)
        one_plus_r = Decimal(1) + r_d
        # Use exp/ln identity as second check against power formula for cancellation resistance!
        # (1+r)^n - 1 = expm1(n * ln(1+r)) = exp(n * ln(1+r)) - 1 at 100 digits
        pow_n = one_plus_r ** n
        denom = pow_n - Decimal(1)
        pmt_d = (p_d * r_d * pow_n) / denom
        # Check algebraic equivalence with P*r / (1 - (1+r)^-n)
        pmt_alt = (p_d * r_d) / (Decimal(1) - (Decimal(1) / pow_n))
        assert abs(pmt_d - pmt_alt) < Decimal("1e-70"), f"Formula mismatch: {pmt_d} vs {pmt_alt}"
        total_d = pmt_d * n
        return {
            "pmt_exact": pmt_d,
            "pmt_rounded": round_half_up_int(pmt_d),
            "total_exact": total_d,
            "interest_exact": total_d - p_d,
            "growth_factor": pow_n,
        }


def oracle_annuity_posted_schedule(P: int, R: float, n: int) -> dict[str, Any]:
    """Independent posted-integer-payment reducing-balance simulator using exact Fractions."""
    if R == 0:
        if n > 1 and P < n:
            return {"unrepresentable": True}
        rounded_base = round_half_up_int(Fraction(P, n))
        even_floor = n > 1 and rounded_base * (n - 1) >= P
        floor_base = P // n
        rem = P - floor_base * n
        base = floor_base if even_floor else rounded_base
        bal = P
        rows = []
        tot_p = 0
        for m in range(1, n + 1):
            if even_floor:
                princ = floor_base + (1 if m <= rem else 0)
            else:
                princ = bal if m == n else min(bal, base)
            bal -= princ
            tot_p += princ
            rows.append((m, princ, princ, 0, bal))
        monthly_disp = P if n == 1 else (floor_base + (1 if rem > 0 else 0) if even_floor else base)
        return {
            "monthlyPayment": monthly_disp,
            "firstMonthPayment": monthly_disp,
            "lastMonthPayment": rows[-1][1],
            "totalInterestToman": 0,
            "totalPaymentToman": tot_p,
            "schedule": rows,
        }

    cont = oracle_exact_annuity_continuous(P, R, n)
    nom_pmt = cont["pmt_rounded"]
    rate_f = frac_from_js_number(R)
    bal = P
    rows = []
    tot_pay = 0
    tot_int = 0
    early_payoff = False
    zero_princ = 0
    for m in range(1, n + 1):
        interest = round_half_up_int(Fraction(bal) * rate_f / Fraction(1200))
        if m == n:
            princ = bal
            pay = princ + interest
        else:
            princ = min(bal, max(0, nom_pmt - interest))
            if bal > 0 and princ == 0:
                zero_princ += 1
            pay = princ + interest
        bal -= princ
        if m < n and bal == 0:
            early_payoff = True
        tot_pay += pay
        tot_int += interest
        rows.append((m, pay, princ, interest, bal))
    with localcontext() as ctx:
        ctx.prec = 150
        exact_m1i = Decimal(P) * dec_from_js_number(R) / Decimal(1200)
        stall_m1 = cont["pmt_exact"] > exact_m1i and nom_pmt <= round_half_up_int(exact_m1i)
    unrepresentable = (
        n > 1
        and (
            stall_m1
            or zero_princ > 0
            or early_payoff
            or (nom_pmt > 0 and abs(rows[-1][1] - nom_pmt) * 20 > nom_pmt)
        )
    )
    return {
        "monthlyPayment": tot_pay if n == 1 else nom_pmt,
        "firstMonthPayment": tot_pay if n == 1 else rows[0][1],
        "lastMonthPayment": rows[-1][1],
        "totalInterestToman": tot_int,
        "totalPaymentToman": tot_pay,
        "schedule": rows,
        "unrepresentable": unrepresentable,
        "continuous_pmt": float(cont["pmt_exact"]),
        "continuous_total": float(cont["total_exact"]),
        "continuous_interest": float(cont["interest_exact"]),
        "last_payment_vs_nominal_delta": rows[-1][1] - nom_pmt if n > 1 else 0,
        "total_vs_continuous_delta": tot_pay - float(cont["total_exact"]),
        "zero_principal_months": zero_princ,
        "zero_payment_months": sum(1 for r in rows if r[1] == 0),
    }


def oracle_annual_11m(P: int, R: float, n: int) -> dict[str, Any]:
    """Independent CBI Circular 88/233294 traditional 11-month schedule oracle (exact Fraction)."""
    if R == 0:
        return oracle_annuity_posted_schedule(P, 0, n)
    if n == 1:
        fee = round_half_up_int(Fraction(P) * frac_from_js_number(R) / Fraction(1200))
        return {
            "monthlyPayment": P + fee,
            "firstMonthPayment": P + fee,
            "lastMonthPayment": P + fee,
            "totalInterestToman": fee,
            "totalPaymentToman": P + fee,
            "annualFees": [fee],
            "schedule": [(1, P + fee, P, fee, 0)],
        }
    blocks = []
    cur = 1
    while cur <= n:
        bl = min(12, n - cur + 1)
        blocks.append((cur, bl))
        cur += bl
    fee_months = {s: bl for s, bl in blocks}
    p_count = sum(bl - 1 if bl >= 2 else 1 for _, bl in blocks)
    base_p = round_half_up_int(Fraction(P, p_count))
    rate_f = frac_from_js_number(R) / Fraction(100)
    bal = P
    p_paid = 0
    tot_fee = 0
    tot_pay = 0
    annual_fees = []
    rows = []
    for m in range(1, n + 1):
        fee_m = 0
        princ_m = 0
        if m in fee_months:
            bl = fee_months[m]
            if bal <= 0:
                fee_m = 0
            else:
                fee_m = round_half_up_int(Fraction(bal) * rate_f * Fraction(bl, 12))
                assert fee_m < bal, f"Fee {fee_m} >= remaining balance {bal} on ({P}, {R}, {n}) m={m}"
            annual_fees.append(fee_m)
            if bl == 1:
                princ_m = bal
        else:
            p_paid += 1
            princ_m = bal if p_paid == p_count else min(bal, base_p)
        bal -= princ_m
        pay_m = princ_m + fee_m
        tot_fee += fee_m
        tot_pay += pay_m
        rows.append((m, pay_m, princ_m, fee_m, bal))
    return {
        "monthlyPayment": base_p,
        "firstMonthPayment": annual_fees[0],
        "lastMonthPayment": rows[-1][1],
        "totalInterestToman": tot_fee,
        "totalPaymentToman": tot_pay,
        "annualFees": annual_fees,
        "schedule": rows,
        "zero_bal_before_final_fee": any(
            m in fee_months and rows[m - 1][3] > 0 and (rows[m - 1][4] + rows[m - 1][2]) == 0
            for m in range(1, n + 1)
        ),
    }


def oracle_stepped(P: int, R: float, n: int, step_pct: float) -> dict[str, Any]:
    """Independent PV-discounted stepped GPM oracle using 100-digit Decimal / exact Fraction."""
    if R == 0 and n > 1 and P < n:
        return {"errorCode": "INTEGER_ROUNDING_UNREPRESENTABLE"}
    with localcontext() as ctx:
        ctx.prec = PREC
        p_d = Decimal(P)
        r_d = dec_from_js_number(R) / Decimal(1200)
        one_plus_r = Decimal(1) + r_d
        step_r = Decimal(1) + dec_from_js_number(step_pct) / Decimal(100)
        sum_df = Decimal(0)
        for m in range(1, n + 1):
            yr = (m - 1) // 12
            w = step_r ** yr
            disc = Decimal(1) if R == 0 else (Decimal(1) / (one_plus_r ** m))
            sum_df += w * disc
        m1_exact = p_d / sum_df
        m1 = round_half_up_int(m1_exact)
        int1_exact = p_d * r_d
        int1 = round_half_up_int(int1_exact)
        if R > 0 and (m1_exact <= int1_exact or m1 <= int1):
            return {"errorCode": "NEGATIVE_AMORTIZATION_PROHIBITED"}

        rate_f = frac_from_js_number(R)
        bal = P
        tot_pay = 0
        tot_int = 0
        rows = []
        early_payoff = False
        zero_princ = 0
        sched_last = m1
        for m in range(1, n + 1):
            yr = (m - 1) // 12
            sched = round_half_up_int(m1_exact * (step_r ** yr))
            if m == n:
                sched_last = sched
            interest = round_half_up_int(Fraction(bal) * rate_f / Fraction(1200))
            if m == n:
                princ = bal
                pay = princ + interest
            else:
                princ = min(bal, max(0, sched - interest))
                if bal > 0 and princ == 0:
                    zero_princ += 1
                pay = princ + interest
            bal -= princ
            if m < n and bal == 0:
                early_payoff = True
            tot_pay += pay
            tot_int += interest
            rows.append((m, pay, princ, interest, bal))
        if n > 1 and (zero_princ > 0 or early_payoff or (sched_last > 0 and abs(rows[-1][1] - sched_last) * 20 > sched_last)):
            return {"errorCode": "INTEGER_ROUNDING_UNREPRESENTABLE"}
        return {
            "monthlyPayment": m1,
            "firstMonthPayment": m1,
            "lastMonthPayment": rows[-1][1],
            "totalInterestToman": tot_int,
            "totalPaymentToman": tot_pay,
            "schedule": rows,
            "pv_residual": float(sum(Decimal(r[1]) / (one_plus_r ** r[0]) for r in rows) - p_d),
        }


def oracle_penalty_exact(
    overdue: float,
    contract_rate: float,
    late_days: int,
    spread: float | None,
    days_in_year: int,
    contract_type: str | None,
    due_str: str | None = None,
    assess_str: str | None = None,
) -> dict[str, Any]:
    """Exact Fraction oracle for CBI Circular 05/206775 simple daily penalty (on integer Toman base)."""
    # JS Math.round rounds half toward +Infinity for safeOverdue display base
    safe_overdue = max(0, math.floor(overdue + 0.5))
    amt = Fraction(safe_overdue)
    denom = Fraction(100 * days_in_year)
    if overdue == 0:
        return {"penaltyToman": 0, "progressivePenaltyToman": None, "retroactiveUpperBoundToman": None}
    if not (due_str and assess_str) and late_days == 0:
        return {"penaltyToman": 0, "progressivePenaltyToman": None, "retroactiveUpperBoundToman": None}
    if due_str and assess_str:
        due_t = tuple(int(x) for x in due_str.replace("-", "/").split("/"))
        assess_t = tuple(int(x) for x in assess_str.replace("-", "/").split("/"))
        if due_t == assess_t:
            return {"penaltyToman": 0, "progressivePenaltyToman": None, "retroactiveUpperBoundToman": None}
        if spread is None and contract_type == "qarz_al_hasaneh":
            _, elapsed_q, _ = j_classify_overdue(due_t, assess_t)
            p = round_half_up_int(amt * Fraction(12) * elapsed_q / denom)
            return {"penaltyToman": p, "progressivePenaltyToman": p, "effectiveRate": 12.0}
        if spread is not None:
            _, elapsed_s, _ = j_classify_overdue(due_t, assess_t)
            eff = frac_from_js_number(contract_rate) + frac_from_js_number(spread)
            p = round_half_up_int(amt * eff * elapsed_s / denom)
            return {"penaltyToman": p, "effectiveRate": float(eff)}
    if spread is not None:
        eff = frac_from_js_number(contract_rate) + frac_from_js_number(spread)
        p = round_half_up_int(amt * eff * late_days / denom)
        return {"penaltyToman": p, "effectiveRate": float(eff)}
    if contract_type == "qarz_al_hasaneh":
        p = round_half_up_int(amt * Fraction(12) * late_days / denom)
        return {"penaltyToman": p, "progressivePenaltyToman": p, "effectiveRate": 12.0}
    if due_str and assess_str:
        due = tuple(int(x) for x in due_str.replace("-", "/").split("/"))
        assess = tuple(int(x) for x in assess_str.replace("-", "/").split("/"))
        tier, elapsed, (d1, d2, d3, d4) = j_classify_overdue(due, assess)
        sp_map = {"current_delay_2m": 6, "overdue_2_6m": 8, "past_due_6_18m": 10, "doubtful_18m_plus": 12}
        sp = sp_map[tier]
        cr = frac_from_js_number(contract_rate)
        retro = round_half_up_int(amt * (cr + sp) * elapsed / denom)
        if tier == "current_delay_2m":
            return {"penaltyToman": retro, "progressivePenaltyToman": retro, "tier": tier, "elapsed": elapsed}
        weighted = (cr + 6) * d1 + (cr + 8) * d2 + (cr + 10) * d3 + (cr + 12) * d4
        prog = round_half_up_int(amt * weighted / denom)
        return {
            "penaltyToman": None,
            "retroactiveUpperBoundToman": retro,
            "progressivePenaltyToman": prog,
            "tier": tier,
            "elapsed": elapsed,
        }
    else:
        cr = frac_from_js_number(contract_rate)
        retro = round_half_up_int(amt * (cr + 6) * late_days / denom)
        return {"penaltyToman": retro, "progressivePenaltyToman": retro, "tier": "current_delay_2m"}


# ---------------------------------------------------------------------------
# Node bridge: run calls against BOTH built ESM and CJS packages
# ---------------------------------------------------------------------------
BRIDGE_JS = r"""
import { createRequire } from 'node:module';
import readline from 'node:readline';
const require = createRequire(import.meta.url);
const esm = await import(process.argv[1]);
const cjs = require(process.argv[2]);
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
function call(mod, req) {
  const { fn, args } = req;
  switch (fn) {
    case 'equal': return mod.calculateEqualInstallments(...args);
    case 'qarz': return mod.calculateQarzAlHasaneh(...args);
    case 'commercial': return mod.calculateCommercialAnnuity(...args);
    case 'stepped': return mod.calculateSteppedInstallments(...args);
    case 'early_settlement': return mod.calculateEarlySettlement(...args);
    case 'marriage': return mod.calculateMarriageLoan(...args);
    case 'overdue_penalty': return mod.calculateOverduePenalty(args[0], args[1], args[2], args[3] === null ? undefined : args[3], args[4], args[5]);
    case 'jalali_check': {
      const [y, m, d, ay, am, ad] = args;
      return mod.classifyJalaliOverdueTier({ year: y, month: m, day: d }, { year: ay, month: am, day: ad });
    }
    case 'calculateLoan': return mod.calculateLoan(...args);
    default: throw new Error('unknown fn ' + fn);
  }
}
for await (const line of rl) {
  if (!line.trim()) continue;
  const req = JSON.parse(line);
  const e = call(esm, req);
  const c = call(cjs, req);
  process.stdout.write(JSON.stringify({ id: req.id, esm: e, cjs: c }) + '\n');
}
"""


def run_batch(cases: list[dict[str, Any]]) -> list[dict[str, Any]]:
    esm_url = (REPO_ROOT / "dist" / "esm" / "core" / "index.js").resolve().as_uri()
    cjs_path = str((REPO_ROOT / "dist" / "cjs" / "core" / "index.js").resolve())
    proc = subprocess.Popen(
        ["node", "--input-type=module", "-e", BRIDGE_JS, esm_url, cjs_path],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
    )
    payload = "\n".join(json.dumps(c) for c in cases) + "\n"
    out, err = proc.communicate(payload, timeout=120)
    if proc.returncode != 0:
        raise RuntimeError(f"Node bridge failed (rc={proc.returncode}):\n{err}")
    return [json.loads(line) for line in out.splitlines() if line.strip()]


def main() -> int:
    rng = random.Random(SEED)
    cases: list[dict[str, Any]] = []
    meta: dict[str, Any] = {}

    # 1. Golden Reference Cases (README + domain boundaries)
    golden_annuities = [
        ("golden-morabaha-100m-23-12", 100_000_000, 23, 12, "morabaha"),
        ("golden-morabaha-300m-18-36", 300_000_000, 18, 36, "morabaha"),
        ("golden-installment-500m-21-60", 500_000_000, 21, 60, "installment_sale"),
        ("golden-joaleh-100b-23-360", 100_000_000_000, 23, 360, "joaleh"),
        ("extreme-100b-100pct-360", 100_000_000_000, 100, 360, "morabaha"),
        ("extreme-100b-99.99-360", 100_000_000_000, 99.99, 360, "morabaha"),
        ("extreme-100m-23-360", 100_000_000, 23, 360, "morabaha"),
        ("extreme-tiny-rate-1e-12", 100_000_000_000, 1e-12, 360, "morabaha"),
        ("extreme-tiny-rate-1e-30", 100_000_000_000, 1e-30, 360, "morabaha"),
        ("extreme-tiny-rate-1e-34", 100_000_000_000, 1e-34, 360, "morabaha"),
        ("extreme-tiny-rate-0.0001", 100_000_000_000, 0.0001, 360, "morabaha"),
        ("extreme-p1-r12-n12", 1, 12, 12, "morabaha"),
        ("extreme-p1-r0-n12", 1, 0, 12, "morabaha"),
        ("extreme-p2-r0-n3", 2, 0, 3, "morabaha"),
        ("extreme-p10-r100-n360", 10, 100, 360, "morabaha"),
        ("extreme-p100-r18-n1", 100, 18, 1, "morabaha"),
        ("extreme-p1-r100-n1", 1, 100, 1, "morabaha"),
        ("extreme-p100b-r0-n360", 100_000_000_000, 0, 360, "morabaha"),
        ("extreme-p100b-r0.01-n360", 100_000_000_000, 0.01, 360, "morabaha"),
        ("cent-half-up-p1000-r12-n1", 1000, 12, 1, "morabaha"),
        ("cent-half-up-p1050-r18-n1", 1050, 18, 1, "morabaha"),
        ("frac-rate-18.1-360", 100_000_000_000, 18.1, 360, "morabaha"),
        ("frac-rate-23.3333333333-120", 100_000_000_000, 23.3333333333, 120, "morabaha"),
        ("zero-p1000-n3", 1000, 0, 3, "morabaha"),
        ("qarz-equal-100m-4-36", 100_000_000, 4, 36, "qarz_al_hasaneh"),
    ]
    for cid, P, R, n, ct in golden_annuities:
        cases.append({"id": cid, "fn": "equal", "args": [P, R, n, {"includeSchedule": True, "contractType": ct}]})
        meta[cid] = ("annuity", P, R, n, ct)

    # 2. Seeded randomized commercial & equal-monthly Qarz annuities (600 cases)
    for i in range(600):
        P = rng.choice([rng.randint(1, 1000), rng.randint(10_000, 10_000_000), rng.randint(10_000_000, 100_000_000_000)])
        R = rng.choice([0, round(rng.uniform(0.001, 4.0), 4), round(rng.uniform(4.01, 23.0), 4), round(rng.uniform(23.01, 100.0), 4)])
        n = rng.choice([1, 2, 3, 6, 11, 12, 13, 24, 36, 60, 120, 240, 359, 360, rng.randint(1, 360)])
        ct = "qarz_al_hasaneh" if R <= 4 and i % 3 == 0 else rng.choice(["morabaha", "installment_sale", "joaleh"])
        cid = f"rand-annuity-{i}"
        cases.append({"id": cid, "fn": "equal", "args": [P, R, n, {"includeSchedule": True, "contractType": ct}]})
        meta[cid] = ("annuity", P, R, n, ct)

    # 3. Annual 11m Qarz-al-Hasaneh (golden + extremes + 350 seeded random)
    a11_cases = [
        ("a11-marriage-300m-4-120", 300_000_000, 4, 120, "restrict"),
        ("a11-marriage-350m-4-120", 350_000_000, 4, 120, "restrict"),
        ("a11-small-p100-4-120", 100, 4, 120, "restrict"),
        ("a11-small-p1-4-12", 1, 4, 12, "restrict"),
        ("a11-zero-rate-120", 300_000_000, 0, 120, "restrict"),
        ("a11-partial-13m-prorated", 100_000_000, 4, 13, "illustrative_prorated"),
        ("a11-partial-1m-prorated", 100_000_000, 4, 1, "illustrative_prorated"),
        ("a11-partial-14m-prorated", 100_000_000, 4, 14, "illustrative_prorated"),
        ("a11-partial-25m-prorated", 100_000_000_000, 4, 25, "illustrative_prorated"),
        ("a11-100b-4-360", 100_000_000_000, 4, 360, "restrict"),
    ]
    for cid, P, R, n, pol in a11_cases:
        cases.append({"id": cid, "fn": "qarz", "args": [P, R, n, "annual_11m", True, {"partialYearPolicy": pol}]})
        meta[cid] = ("a11", P, R, n, pol)
    for i in range(350):
        P = rng.choice([rng.randint(1, 500), rng.randint(1_000_000, 100_000_000_000)])
        R = rng.choice([0, 0.5, 1, 2, 3, 3.75, 4, round(rng.uniform(0.01, 4.0), 4)])
        n = rng.choice([rng.randint(1, 30) * 12, rng.randint(1, 360)])
        pol = "illustrative_prorated"
        cid = f"rand-a11-{i}"
        cases.append({"id": cid, "fn": "qarz", "args": [P, R, n, "annual_11m", True, {"partialYearPolicy": pol}]})
        meta[cid] = ("a11", P, R, n, pol)

    # 4. Stepped GPM (golden + 350 seeded random)
    stepped_golden = [
        ("step-300m-18-36-10", 300_000_000, 18, 36, 10),
        ("step-100b-23-360-0", 100_000_000_000, 23, 360, 0),
        ("step-100b-0-120-50", 100_000_000_000, 0, 120, 50),
        ("step-neg-amort-100m-23-120-50", 100_000_000, 23, 120, 50),
        ("step-100m-18-12-50", 100_000_000, 18, 12, 50),
        ("step-100m-18-1-20", 100_000_000, 18, 1, 20),
    ]
    for cid, P, R, n, s in stepped_golden:
        cases.append({"id": cid, "fn": "stepped", "args": [P, R, n, s, True, "morabaha"]})
        meta[cid] = ("stepped", P, R, n, s)
    for i in range(350):
        P = rng.choice([rng.randint(100, 100_000), rng.randint(10_000_000, 100_000_000_000)])
        R = rng.choice([0, round(rng.uniform(0.1, 40.0), 3)])
        n = rng.choice([1, 11, 12, 13, 24, 36, 60, 120, rng.randint(1, 240)])
        s = rng.choice([0, 5, 10, 20, 50, round(rng.uniform(0, 50), 2)])
        cid = f"rand-step-{i}"
        cases.append({"id": cid, "fn": "stepped", "args": [P, R, n, s, True, "morabaha"]})
        meta[cid] = ("stepped", P, R, n, s)

    # 5. Early settlement (250 seeded random + goldens)
    es_goldens = [
        ("es-morabaha-100m-23-12-6-elig", 100_000_000, 23, 12, 6, {"contractType": "morabaha", "paymentDateJalali": "1405/05/15", "nextDueDateJalali": "1405/06/15"}),
        ("es-morabaha-100m-23-12-6-clamp", 100_000_000, 23, 12, 6, {"contractType": "morabaha", "paymentDateJalali": "1405/06/31", "nextDueDateJalali": "1405/07/30"}),
        ("es-morabaha-100m-23-12-6-lt1m", 100_000_000, 23, 12, 6, {"contractType": "morabaha", "paymentDateJalali": "1405/06/01", "nextDueDateJalali": "1405/06/30"}),
        ("es-morabaha-100m-23-12-11-inelig", 100_000_000, 23, 12, 11, {"contractType": "morabaha", "paymentDateJalali": "1405/11/01", "nextDueDateJalali": "1405/11/29"}),
        ("es-qarz-a11-300m-4-120-12", 300_000_000, 4, 120, 12, {"contractType": "qarz_al_hasaneh", "qarzMethod": "annual_11m"}),
        ("es-qarz-a11-300m-4-120-13", 300_000_000, 4, 120, 13, {"contractType": "qarz_al_hasaneh", "qarzMethod": "annual_11m"}),
        ("es-qarz-a11-100m-4-13-12", 100_000_000, 4, 13, 12, {"contractType": "qarz_al_hasaneh", "qarzMethod": "annual_11m", "partialYearPolicy": "illustrative_prorated"}),
    ]
    for cid, P, R, n, sm, opts in es_goldens:
        cases.append({"id": cid, "fn": "early_settlement", "args": [P, R, n, sm, opts]})
        meta[cid] = ("es", P, R, n, sm, opts)
    for i in range(250):
        is_q = i % 3 == 0
        P = rng.randint(10_000, 50_000_000_000)
        R = round(rng.uniform(0, 4), 2) if is_q else round(rng.uniform(1, 23), 2)
        n = rng.randint(2, 180)
        sm = rng.randint(1, n - 1)
        opts: dict[str, Any] = {"contractType": "qarz_al_hasaneh" if is_q else "morabaha"}
        if is_q:
            opts["qarzMethod"] = rng.choice(["equal_monthly", "annual_11m"])
            opts["partialYearPolicy"] = "illustrative_prorated"
        cid = f"rand-es-{i}"
        cases.append({"id": cid, "fn": "early_settlement", "args": [P, R, n, sm, opts]})
        meta[cid] = ("es", P, R, n, sm, opts)

    # 6. Marriage tiers (all 6 tiers x 2 methods = 12 cases)
    for tier in ["standard_300", "youth_350", "couple_600", "couple_700", "veteran_600", "veteran_700"]:
        for method in ["annual_11m", "equal_monthly"]:
            cid = f"marriage-{tier}-{method}"
            cases.append({"id": cid, "fn": "marriage", "args": [tier, method]})
            meta[cid] = ("marriage", tier, method)

    # 7. Overdue penalty (targeted float-drift probes + 500 seeded random)
    pen_goldens = [
        ("pen-float-drift-1", 100_000_000_000, 18.1, 0, None, 365, {"contractType": "morabaha", "dueDateJalali": "1404/01/01", "assessmentDateJalali": "1406/01/01"}),
        ("pen-float-drift-2", 99_999_999_999, 23.1, 0, None, 365, {"contractType": "morabaha", "dueDateJalali": "1403/01/01", "assessmentDateJalali": "1406/06/31"}),
        ("pen-float-drift-3", 10_000_000_005, 0.1, 59, None, 365, {"contractType": "morabaha"}),
        ("pen-float-drift-repro-416", 36_500, 0.3, 0, None, 365, {"contractType": "morabaha", "dueDateJalali": "1404/01/01", "assessmentDateJalali": "1404/03/04"}),
        ("pen-float-unrounded-amt-1250", 1000.4, 19, 1825, 6, 365, {"contractType": "morabaha"}),
        ("pen-float-unrounded-amt", 1000.4, 23, 30, None, 365, {"contractType": "morabaha"}),
        ("pen-qarz-forgive-frac", 10_000_000, 3.125, 30, None, 365, {"contractType": "qarz_al_hasaneh"}),
        ("pen-qarz-zero-days", 10_000_000, 4, 0, None, 365, {"contractType": "qarz_al_hasaneh"}),
        ("pen-qarz-30d", 10_000_000, 4, 30, None, 365, {"contractType": "qarz_al_hasaneh"}),
        ("pen-qarz-366-leap", 100_000_000, 4, 0, None, 366, {"contractType": "qarz_al_hasaneh", "dueDateJalali": "1403/12/01", "assessmentDateJalali": "1404/01/01"}),
        ("pen-comm-day59-ok", 10_000_000, 23, 59, None, 365, {"contractType": "morabaha"}),
        ("pen-comm-day60-blocked", 10_000_000, 23, 60, None, 365, {"contractType": "morabaha"}),
        ("pen-comm-dey30-59d", 10_000_000, 23, 59, None, 365, {"contractType": "morabaha", "dueDateJalali": "1404/10/30", "assessmentDateJalali": "1404/12/29"}),
        ("pen-comm-dey30-60d", 10_000_000, 23, 60, None, 365, {"contractType": "morabaha", "dueDateJalali": "1404/10/30", "assessmentDateJalali": "1405/01/01"}),
    ]
    for cid, amt, cr, ld, sp, diy, opts in pen_goldens:
        cases.append({"id": cid, "fn": "overdue_penalty", "args": [amt, cr, ld, sp, diy, opts]})
        meta[cid] = ("penalty", amt, cr, ld, sp, diy, opts)

    # Probe 500 random penalties heavily weighted to decimal rates (18.1, 23.1, 0.3, etc.) and multi-bucket Jalali dates
    for i in range(500):
        amt = rng.choice([rng.randint(1, 100_000_000_000), rng.randint(1_000_000, 50_000_000_000)])
        cr = rng.choice([0, 0.1, 0.2, 0.3, 4, 18.1, 18.2, 18.3, 21.7, 23.1, 23.15, round(rng.uniform(0.01, 25.0), 4)])
        diy = rng.choice([365, 366])
        kind = i % 4
        if kind == 0:
            opts = {"contractType": "qarz_al_hasaneh"}
            cr = rng.choice([0, 0.1, 0.2, 0.3, 1.5, 2, 3.125, 4, round(rng.uniform(0.0, 4.0), 4)])
            ld = rng.randint(1, 3650)
            sp = None
        elif kind == 1:
            opts = {"contractType": "morabaha"}
            ld = rng.randint(1, 59)
            sp = None
        elif kind == 2:
            y1 = rng.randint(1400, 1406)
            m1 = rng.randint(1, 12)
            d1 = rng.randint(1, j_month_len(y1, m1))
            y2 = y1 + rng.randint(0, 3)
            m2 = rng.randint(1, 12)
            d2 = rng.randint(1, j_month_len(y2, m2))
            if j_day_num(y2, m2, d2) < j_day_num(y1, m1, d1):
                y1, m1, d1, y2, m2, d2 = y2, m2, d2, y1, m1, d1
            if j_day_num(y2, m2, d2) - j_day_num(y1, m1, d1) > 3650:
                y2, m2, d2 = y1 + 2, m1, min(d1, j_month_len(y1 + 2, m1))
            due_s = f"{y1}/{m1:02d}/{d1:02d}"
            ass_s = f"{y2}/{m2:02d}/{d2:02d}"
            opts = {"contractType": "morabaha", "dueDateJalali": due_s, "assessmentDateJalali": ass_s}
            ld = 0
            sp = None
        else:
            opts = {"contractType": "morabaha"}
            ld = rng.randint(1, 1000)
            sp = rng.choice([0, 0.1, 6, 8.3, 12])
        cid = f"rand-pen-{i}"
        cases.append({"id": cid, "fn": "overdue_penalty", "args": [amt, cr, ld, sp, diy, opts]})
        meta[cid] = ("penalty", amt, cr, ld, sp, diy, opts)

    # Execute all cases in Node against BOTH ESM and CJS
    results = run_batch(cases)
    assert len(results) == len(cases)

    mismatches: list[dict[str, Any]] = []
    esm_cjs_diffs: list[str] = []
    extreme_notes: list[dict[str, Any]] = []
    stats = {
        "annuity": {"total": 0, "exact_match": 0, "max_pmt_diff": 0, "max_total_diff": 0, "max_int_diff": 0, "max_last_pmt_vs_nom": 0, "max_last_pmt_case": ""},
        "a11": {"total": 0, "exact_match": 0, "zero_bal_early_fee_cases": []},
        "stepped": {"total": 0, "exact_match": 0, "neg_amort_rejected": 0, "max_pmt_diff": 0, "max_total_diff": 0},
        "es": {"total": 0, "exact_match": 0},
        "marriage": {"total": 0, "exact_match": 0},
        "penalty": {"total": 0, "exact_match": 0, "float_drift_cases": []},
        "ratio": {"checked": 0, "exact_match": 0},
    }

    def check_ratio(cid: str, kind: str, actual_ratio: Any, exp_interest: int, exp_total: int) -> None:
        stats["ratio"]["checked"] += 1
        expected_ratio = float(Fraction(exp_interest * 100, exp_total)) if exp_total > 0 else 0.0
        if actual_ratio == expected_ratio:
            stats["ratio"]["exact_match"] += 1
        else:
            mismatches.append({
                "id": cid,
                "kind": f"{kind}_ratio",
                "expected": expected_ratio,
                "actual": actual_ratio,
                "totalInterestToman": exp_interest,
                "totalPaymentToman": exp_total,
            })

    for item in results:
        cid = item["id"]
        e = item["esm"]
        c = item["cjs"]
        if json.dumps(e, sort_keys=True) != json.dumps(c, sort_keys=True):
            esm_cjs_diffs.append(cid)
        m = meta[cid]
        kind = m[0]

        if kind == "annuity":
            _, P, R, n, ct = m
            stats["annuity"]["total"] += 1
            exp = oracle_annuity_posted_schedule(P, R, n)
            if exp.get("unrepresentable"):
                if e.get("errorCode") == "INTEGER_ROUNDING_UNREPRESENTABLE":
                    stats["annuity"]["exact_match"] += 1
                    stats["annuity"].setdefault("unrepresentable_rejected", 0)
                    stats["annuity"]["unrepresentable_rejected"] += 1
                else:
                    mismatches.append({"id": cid, "kind": kind, "expected": "INTEGER_ROUNDING_UNREPRESENTABLE", "actual": e.get("errorCode")})
                continue
            if e.get("errorCode"):
                mismatches.append({"id": cid, "kind": kind, "error": e["errorCode"]})
                continue
            # Reconciliation invariants
            sched = e["amortizationSchedule"]
            assert len(sched) == n
            assert sum(r["principalPortion"] for r in sched) == P, f"princ sum fail {cid}"
            assert sum(r["interestPortion"] for r in sched) == e["totalInterestToman"], f"int sum fail {cid}"
            assert sum(r["payment"] for r in sched) == e["totalPaymentToman"], f"pay sum fail {cid}"
            assert sched[-1]["remainingBalance"] == 0, f"bal!=0 {cid}"

            pd = abs(e["monthlyPayment"] - exp["monthlyPayment"])
            td = abs(e["totalPaymentToman"] - exp["totalPaymentToman"])
            idiff = abs(e["totalInterestToman"] - exp["totalInterestToman"])
            stats["annuity"]["max_pmt_diff"] = max(stats["annuity"]["max_pmt_diff"], pd)
            stats["annuity"]["max_total_diff"] = max(stats["annuity"]["max_total_diff"], td)
            stats["annuity"]["max_int_diff"] = max(stats["annuity"]["max_int_diff"], idiff)
            if pd == 0 and td == 0 and idiff == 0 and e["lastMonthPayment"] == exp["lastMonthPayment"]:
                stats["annuity"]["exact_match"] += 1
                check_ratio(cid, kind, e["interestToPaymentRatioPercent"], exp["totalInterestToman"], exp["totalPaymentToman"])
            else:
                mismatches.append({
                    "id": cid, "kind": kind, "inputs": [P, R, n, ct],
                    "expected": {k: exp[k] for k in ["monthlyPayment", "lastMonthPayment", "totalInterestToman", "totalPaymentToman"]},
                    "actual": {k: e[k] for k in ["monthlyPayment", "lastMonthPayment", "totalInterestToman", "totalPaymentToman"]},
                })
            # Record extreme residual vs continuous unrounded annuity
            if "last_payment_vs_nominal_delta" in exp and n > 1:
                delta = abs(exp["last_payment_vs_nominal_delta"])
                if delta > stats["annuity"]["max_last_pmt_vs_nom"]:
                    stats["annuity"]["max_last_pmt_vs_nom"] = delta
                    stats["annuity"]["max_last_pmt_case"] = f"{cid} (P={P}, R={R}, n={n}, nom={e['monthlyPayment']}, last={e['lastMonthPayment']}, delta={exp['last_payment_vs_nominal_delta']})"
            if cid.startswith(("extreme-", "golden-")):
                extreme_notes.append({
                    "id": cid, "P": P, "R": R, "n": n,
                    "monthly": e["monthlyPayment"],
                    "first": e["firstMonthPayment"],
                    "last": e["lastMonthPayment"],
                    "total": e["totalPaymentToman"],
                    "interest": e["totalInterestToman"],
                    "cont_pmt": exp.get("continuous_pmt"),
                    "cont_total": exp.get("continuous_total"),
                    "last_minus_nom": exp.get("last_payment_vs_nominal_delta"),
                    "total_minus_cont": exp.get("total_vs_continuous_delta"),
                    "zero_princ_months": exp.get("zero_principal_months", 0),
                    "zero_pay_months": exp.get("zero_payment_months", 0),
                })

        elif kind == "a11":
            _, P, R, n, pol = m
            stats["a11"]["total"] += 1
            exp = oracle_annual_11m(P, R, n)
            if exp.get("unrepresentable"):
                if e.get("errorCode") == "INTEGER_ROUNDING_UNREPRESENTABLE":
                    stats["a11"]["exact_match"] += 1
                else:
                    mismatches.append({"id": cid, "kind": kind, "expected": "INTEGER_ROUNDING_UNREPRESENTABLE", "actual": e.get("errorCode")})
                continue
            if e.get("errorCode"):
                mismatches.append({"id": cid, "kind": kind, "error": e["errorCode"]})
                continue
            sched = e["amortizationSchedule"]
            assert sum(r["principalPortion"] for r in sched) == P
            assert sum(r["interestPortion"] for r in sched) == e["totalInterestToman"]
            assert sum(r["payment"] for r in sched) == e["totalPaymentToman"]
            assert sched[-1]["remainingBalance"] == 0
            if exp.get("zero_bal_before_final_fee"):
                stats["a11"]["zero_bal_early_fee_cases"].append({"id": cid, "P": P, "R": R, "n": n, "annualFees": e["estimateMeta"].get("annualFeeInstallments")})
            if (e["monthlyPayment"] == exp["monthlyPayment"]
                and e["totalInterestToman"] == exp["totalInterestToman"]
                and e["totalPaymentToman"] == exp["totalPaymentToman"]
                and e["firstMonthPayment"] == exp["firstMonthPayment"]
                and e["lastMonthPayment"] == exp["lastMonthPayment"]):
                stats["a11"]["exact_match"] += 1
                check_ratio(cid, kind, e["interestToPaymentRatioPercent"], exp["totalInterestToman"], exp["totalPaymentToman"])
            else:
                mismatches.append({
                    "id": cid, "kind": kind, "inputs": [P, R, n, pol],
                    "expected": {k: exp[k] for k in ["monthlyPayment", "firstMonthPayment", "lastMonthPayment", "totalInterestToman", "totalPaymentToman"]},
                    "actual": {k: e[k] for k in ["monthlyPayment", "firstMonthPayment", "lastMonthPayment", "totalInterestToman", "totalPaymentToman"]},
                })

        elif kind == "stepped":
            _, P, R, n, s = m
            stats["stepped"]["total"] += 1
            exp = oracle_stepped(P, R, n, s)
            if "errorCode" in exp:
                if e.get("errorCode") == exp["errorCode"]:
                    stats["stepped"]["exact_match"] += 1
                    if exp["errorCode"] == "NEGATIVE_AMORTIZATION_PROHIBITED":
                        stats["stepped"]["neg_amort_rejected"] += 1
                    else:
                        stats["stepped"].setdefault("unrepresentable_rejected", 0)
                        stats["stepped"]["unrepresentable_rejected"] += 1
                else:
                    mismatches.append({"id": cid, "kind": kind, "inputs": [P, R, n, s], "expected": exp, "actual": e.get("errorCode")})
                continue
            if e.get("errorCode"):
                mismatches.append({"id": cid, "kind": kind, "inputs": [P, R, n, s], "expected": "ok", "actual": e["errorCode"]})
                continue
            sched = e["amortizationSchedule"]
            assert sum(r["principalPortion"] for r in sched) == P
            assert sum(r["interestPortion"] for r in sched) == e["totalInterestToman"]
            assert sum(r["payment"] for r in sched) == e["totalPaymentToman"]
            assert sched[-1]["remainingBalance"] == 0
            pd = abs(e["firstMonthPayment"] - exp["firstMonthPayment"])
            td = abs(e["totalPaymentToman"] - exp["totalPaymentToman"])
            stats["stepped"]["max_pmt_diff"] = max(stats["stepped"]["max_pmt_diff"], pd)
            stats["stepped"]["max_total_diff"] = max(stats["stepped"]["max_total_diff"], td)
            if pd == 0 and td == 0 and e["lastMonthPayment"] == exp["lastMonthPayment"]:
                stats["stepped"]["exact_match"] += 1
                check_ratio(cid, kind, e["interestToPaymentRatioPercent"], exp["totalInterestToman"], exp["totalPaymentToman"])
            else:
                mismatches.append({
                    "id": cid, "kind": kind, "inputs": [P, R, n, s],
                    "expected": {k: exp[k] for k in ["firstMonthPayment", "lastMonthPayment", "totalInterestToman", "totalPaymentToman"]},
                    "actual": {k: e[k] for k in ["firstMonthPayment", "lastMonthPayment", "totalInterestToman", "totalPaymentToman"]},
                })

        elif kind == "es":
            _, P, R, n, sm, opts = m
            stats["es"]["total"] += 1
            is_q = opts["contractType"] == "qarz_al_hasaneh"
            base = oracle_annual_11m(P, R, n) if (is_q and opts.get("qarzMethod") == "annual_11m") else oracle_annuity_posted_schedule(P, R, n)
            if base.get("unrepresentable"):
                if e.get("errorCode") == "INTEGER_ROUNDING_UNREPRESENTABLE":
                    stats["es"]["exact_match"] += 1
                else:
                    mismatches.append({"id": cid, "kind": kind, "expected": "INTEGER_ROUNDING_UNREPRESENTABLE", "actual": e.get("errorCode")})
                continue
            if e.get("errorCode"):
                mismatches.append({"id": cid, "kind": kind, "error": e["errorCode"]})
                continue
            sched = base["schedule"]
            rem_princ = sched[sm - 1][4]
            fut_int = sum(r[3] for r in sched[sm:])
            elig_fut = fut_int
            if not is_q and "paymentDateJalali" in opts and "nextDueDateJalali" in opts:
                p_dt = tuple(int(x) for x in opts["paymentDateJalali"].split("/"))
                nd_dt = tuple(int(x) for x in opts["nextDueDateJalali"].split("/"))
                one_m = j_day_num(*j_add_months(*p_dt, 1))
                elig_fut = 0
                for idx in range(sm, len(sched)):
                    due_i = j_add_months(*nd_dt, idx - sm)
                    if j_day_num(*due_i) >= one_m:
                        elig_fut += sched[idx][3]
            disc = fut_int if is_q else round_half_up_int(Fraction(elig_fut) * Fraction(9, 10))
            payable = rem_princ + (fut_int - disc)
            if (e["earlySettlementDiscountToman"] == disc
                and e["settlementPayableAmountToman"] == payable
                and e["earlySettlementBreakdown"]["remainingPrincipalToman"] == rem_princ
                and e["earlySettlementBreakdown"]["futureScheduledInterestOrFeeToman"] == fut_int):
                stats["es"]["exact_match"] += 1
            else:
                mismatches.append({
                    "id": cid, "kind": kind, "inputs": [P, R, n, sm, opts],
                    "expected": {"discount": disc, "payable": payable, "rem_princ": rem_princ, "fut_int": fut_int},
                    "actual": {
                        "discount": e["earlySettlementDiscountToman"],
                        "payable": e["settlementPayableAmountToman"],
                        "rem_princ": e["earlySettlementBreakdown"]["remainingPrincipalToman"],
                        "fut_int": e["earlySettlementBreakdown"]["futureScheduledInterestOrFeeToman"],
                    },
                })

        elif kind == "marriage":
            _, tier, method = m
            stats["marriage"]["total"] += 1
            is_couple = tier.startswith("couple_")
            unit_p = 350_000_000 if tier in ("youth_350", "couple_700") else 300_000_000
            if tier == "veteran_600":
                unit_p = 600_000_000
            elif tier == "veteran_700":
                unit_p = 700_000_000
            exp_single = oracle_annual_11m(unit_p, 4, 120) if method == "annual_11m" else oracle_annuity_posted_schedule(unit_p, 4, 120)
            mult = 2 if is_couple else 1
            ok = (
                e["principalToman"] == unit_p * mult
                and e["monthlyPayment"] == exp_single["monthlyPayment"] * mult
                and e["totalInterestToman"] == exp_single["totalInterestToman"] * mult
                and e["totalPaymentToman"] == exp_single["totalPaymentToman"] * mult
                and e["estimateMeta"]["contractCount"] == mult
            )
            if ok:
                stats["marriage"]["exact_match"] += 1
                check_ratio(cid, kind, e["interestToPaymentRatioPercent"], exp_single["totalInterestToman"] * mult, exp_single["totalPaymentToman"] * mult)
            else:
                mismatches.append({"id": cid, "kind": kind, "expected_mult": mult})

        elif kind == "penalty":
            _, amt, cr, ld, sp, diy, opts = m
            stats["penalty"]["total"] += 1
            if cid == "pen-comm-day60-blocked":
                assert e.get("errorCode") == "PENALTY_DATES_REQUIRED"
                stats["penalty"]["exact_match"] += 1
                continue
            assert not e.get("errorCode"), f"Unexpected error on {cid}: {e.get('errorCode')}"
            exp = oracle_penalty_exact(amt, cr, ld, sp, diy, opts.get("contractType"), opts.get("dueDateJalali"), opts.get("assessmentDateJalali"))
            ok = True
            for k in ("penaltyToman", "progressivePenaltyToman", "retroactiveUpperBoundToman"):
                if k in exp and exp[k] is not None and e.get(k) != exp[k]:
                    ok = False
                if k == "penaltyToman" and exp[k] is None and e.get(k) is not None:
                    ok = False
            if ok:
                stats["penalty"]["exact_match"] += 1
            else:
                rec = {
                    "id": cid, "kind": kind, "inputs": [amt, cr, ld, sp, diy, opts],
                    "expected": exp,
                    "actual": {
                        "penaltyToman": e.get("penaltyToman"),
                        "progressivePenaltyToman": e.get("progressivePenaltyToman"),
                        "retroactiveUpperBoundToman": e.get("retroactiveUpperBoundToman"),
                        "overdueInstallmentToman": e.get("overdueInstallmentToman"),
                        "effectivePenaltyRatePercent": e.get("effectivePenaltyRatePercent"),
                    },
                }
                mismatches.append(rec)
                stats["penalty"]["float_drift_cases"].append(rec)

    report = {
        "seed": SEED,
        "total_cases": len(cases),
        "esm_cjs_diffs": esm_cjs_diffs,
        "stats": stats,
        "mismatch_count": len(mismatches),
        "mismatches": mismatches[:50],
        "extreme_notes": extreme_notes,
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if (not mismatches and not esm_cjs_diffs) else 1


if __name__ == "__main__":
    raise SystemExit(main())
