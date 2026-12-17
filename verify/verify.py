#!/usr/bin/env python3
"""Independent physics & bank integrity verifier for physics-em-trainer."""

from __future__ import annotations

import json
import math
import subprocess
import sys
from fractions import Fraction
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SEEDS = list(range(1, 121))  # 120 seeds per generator


def run_node_dump() -> dict:
    """Load data-meta.js, data-m*.js, and gen.js via Node and return JSON dump."""
    data_files = sorted((ROOT / "js").glob("data-m*.js"))
    data_paths = [str(ROOT / "js" / "data-meta.js")] + [str(p) for p in data_files]
    gen_path = str(ROOT / "js" / "gen.js")

    node_script = """
const dataPaths = JSON.parse(process.argv[1]);
const genPath = process.argv[2];
const seeds = JSON.parse(process.argv[3]);

for (const p of dataPaths) {
  require(p);
}
const GEN = require(genPath);
const DATA = globalThis.PHYS_DATA;

const generated = {};
const determinismOk = {};
for (const g of GEN.GENERATORS) {
  generated[g.id] = seeds.map((s) => g.generate(s));
  const repeat = seeds.map((s) => g.generate(s));
  determinismOk[g.id] = JSON.stringify(generated[g.id]) === JSON.stringify(repeat);
}

console.log(JSON.stringify({
  data: DATA,
  generators: GEN.GENERATORS.map((g) => ({ id: g.id, moduleId: g.moduleId, questionNum: g.questionNum })),
  generated,
  determinismOk,
}));
"""
    proc = subprocess.run(
        ["node", "-e", node_script, json.dumps(data_paths), gen_path, json.dumps(SEEDS)],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


def check_katex_delimiters(text: str, ctx: str, errors: list[str]) -> None:
    """Verify paired $$ and $ delimiters in a string."""
    cleaned = text.replace("\\$", "")
    parts = cleaned.split("$$")
    if len(parts) % 2 == 0:
        errors.append(f"{ctx}: непарні '$$' у тексті: {text[:80]!r}")
        return
    outside_display = " ".join(parts[::2])
    single_count = outside_display.count("$")
    if single_count % 2 != 0:
        errors.append(f"{ctx}: непарні '$' у тексті: {text[:80]!r}")


def walk_strings(obj, ctx: str, errors: list[str]) -> None:
    if isinstance(obj, str):
        check_katex_delimiters(obj, ctx, errors)
    elif isinstance(obj, list):
        for i, item in enumerate(obj):
            walk_strings(item, f"{ctx}[{i}]", errors)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("id", "moduleId", "source", "unit"):
                continue
            walk_strings(v, f"{ctx}.{k}", errors)


def verify_m1_coulomb_scale(item: dict) -> None:
    p = item["params"]
    q1 = Fraction(p["q1_uC"], 1_000_000)
    q2 = Fraction(p["q2_uC"], 1_000_000)
    r = Fraction(p["r_cm"], 100)
    eps = Fraction(p["eps"])
    k0 = Fraction(9_000_000_000)

    assert eps >= 1, f"eps < 1: {eps}"
    assert r > 0, "r <= 0"

    f0_N = k0 * abs(q1 * q2) / (r * r)
    f_N = f0_N / eps
    assert 0 < f_N <= f0_N

    if item["unit"] == "Н":
        expected = float(f_N)
    elif item["unit"] == "мН":
        expected = float(f_N * 1000)
    else:
        raise AssertionError(f"Неочікувана одиниця: {item['unit']}")

    assert math.isfinite(item["answerValue"])
    assert np.isclose(item["answerValue"], expected, rtol=0, atol=1e-9), (
        f"seed {item['seed']}: got {item['answerValue']}, expected {expected}"
    )


def verify_m1_millikan(item: dict) -> None:
    p = item["params"]
    d_m = Fraction(p["d_mm"], 1000)
    u_v = Fraction(p["U_V"])
    m_kg = Fraction(p["m_coeff1e18"], 10**18)
    g = Fraction(10)
    e = Fraction(16, 10**20)  # 1.6e-19 C

    assert Fraction("1e-16") <= m_kg <= Fraction("1e-12"), f"m out of oil-drop range: {m_kg}"
    e_field = u_v / d_m
    assert e_field > 0
    n_exact = (m_kg * g) / (e * e_field)
    assert n_exact.denominator == 1, f"N must be exact integer, got {n_exact}"
    n_int = int(n_exact)
    assert 1 <= n_int <= 100
    assert item["answerValue"] == n_int, f"seed {item['seed']}: {item['answerValue']} != {n_int}"


def verify_m1_bohr(item: dict) -> None:
    p = item["params"]
    n_low = int(p["nLow"])
    n_high = int(p["nHigh"])
    n_start = int(p["nStart"])
    n_end = int(p["nEnd"])

    assert 1 <= n_low < n_high <= 10
    assert {n_start, n_end} == {n_low, n_high}
    assert p["isEmit"] == (n_start > n_end)

    e_low = Fraction(-136, 10 * n_low * n_low)
    e_high = Fraction(-136, 10 * n_high * n_high)
    de = e_high - e_low
    assert Fraction(0) < de < Fraction(136, 10)

    expected_de = float(de)
    assert np.isclose(item["answerValue"], expected_de, rtol=0, atol=1e-9)

    expected_ratio = float(Fraction(n_high * n_high, n_low * n_low))
    assert np.isclose(p["radiusRatio"], expected_ratio, rtol=0, atol=1e-9)
    assert item["unit"] == "еВ"


def verify_m2_gauss_flux(item: dict) -> None:
    p = item["params"]
    eps0 = Fraction(885, 100) * Fraction(1, 10**12)
    q1 = Fraction(round(p["q1_pC"] * 100), 100) * Fraction(1, 10**12)
    q2 = Fraction(round(p["q2_pC"] * 100), 100) * Fraction(1, 10**12)
    flux_exact = (q1 + q2) / eps0
    assert flux_exact.denominator == 1, f"Non-integer flux: {flux_exact}"
    assert int(flux_exact) != 0
    assert item["answerValue"] == int(flux_exact)
    assert item["unit"] == "В·м"


def verify_m2_work_potential(item: dict) -> None:
    p = item["params"]
    k0 = Fraction(9_000_000_000)
    q_src = Fraction(p["Q_nC"], 10**9)
    q_test = Fraction(p["q_nC"], 10**9)
    r1 = Fraction(p["r1_cm"], 100)
    r2 = Fraction(p["r2_cm"], 100)

    phi1 = k0 * q_src / r1
    phi2 = k0 * q_src / r2
    assert phi1.denominator == 1 and phi2.denominator == 1
    assert p["phi1_V"] == int(phi1) and p["phi2_V"] == int(phi2)

    work_uJ = q_test * (phi1 - phi2) * 1_000_000
    assert np.isclose(item["answerValue"], float(work_uJ), rtol=0, atol=1e-9)
    assert item["unit"] == "мкДж"


def verify_m3_capacitor_dielectric(item: dict) -> None:
    p = item["params"]
    c0 = Fraction(p["C0_uF"], 1_000_000)
    u0 = Fraction(p["U0_V"])
    eps = Fraction(p["eps"])
    assert eps >= 2

    w0_mJ = Fraction(1, 2) * c0 * u0 * u0 * 1000
    assert w0_mJ.denominator == 1
    assert p["W0_mJ"] == int(w0_mJ)

    if p["mode"] == "U_const":
        c = eps * c0
        w_mJ = Fraction(1, 2) * c * u0 * u0 * 1000
        assert w_mJ > w0_mJ
    elif p["mode"] == "q_const":
        q = c0 * u0
        c = eps * c0
        w_mJ = (q * q) / (2 * c) * 1000
        assert w_mJ < w0_mJ
    else:
        raise AssertionError(f"Unknown mode: {p['mode']}")

    assert np.isclose(item["answerValue"], float(w_mJ), rtol=0, atol=1e-9)
    assert item["unit"] == "мДж"


def verify_m3_ohm_full(item: dict) -> None:
    p = item["params"]
    e_v = Fraction(p["E_V"])
    r_int = Fraction(p["r"])
    r_ext = Fraction(p["R"])

    i_exact = e_v / (r_ext + r_int)
    assert i_exact.denominator == 1 and int(i_exact) == p["I"]
    u_exact = i_exact * r_ext
    assert int(u_exact) == p["U_V"] and u_exact < e_v
    p_exact = i_exact * i_exact * r_ext
    eta_exact = Fraction(100) * r_ext / (r_ext + r_int)
    assert eta_exact.denominator == 1 and int(eta_exact) == p["etaPct"]
    assert 50 <= int(eta_exact) <= 90
    assert item["answerValue"] == int(p_exact)
    assert item["unit"] == "Вт"


def verify_m4_bandgap_photon(item: dict) -> None:
    p = item["params"]
    eg = Fraction(p["Eg_meV"], 1000)
    hc = Fraction(1240)
    l_max = hc / eg
    assert l_max.denominator == 1 and 400 <= int(l_max) <= 2000
    assert item["answerValue"] == int(l_max)
    assert p["excites"] == (p["lambdaTest_nm"] <= int(l_max))
    assert item["unit"] == "нм"


def verify_m5_straight_wire(item: dict) -> None:
    p = item["params"]
    i_a = Fraction(p["I"])
    r_m = Fraction(p["R_cm"], 100)
    # mu0 / (2*pi) = 2e-7 H/m
    b_t = Fraction(2, 10**7) * i_a / r_m
    b_ut = b_t * 1_000_000
    assert b_ut.denominator == 1 and 5 <= int(b_ut) <= 200
    assert item["answerValue"] == int(b_ut)
    assert item["unit"] == "мкТл"


def verify_m5_lorentz_circle(item: dict) -> None:
    p = item["params"]
    qm = Fraction(p["k"] * 10**7)
    b_t = Fraction(p["B_mT"], 1000)
    v_ms = Fraction(p["v_5"] * 10**5)
    r_m = v_ms / (qm * b_t)
    r_cm = r_m * 100
    assert r_cm.denominator == 1 and 1 <= int(r_cm) <= 50
    assert item["answerValue"] == int(r_cm)
    assert item["unit"] == "см"


def verify_m5_faraday_inductance(item: dict) -> None:
    p = item["params"]
    l_h = Fraction(p["L_mH"], 1000)
    i_a = Fraction(p["I"])
    dt_s = Fraction(p["dt_ms"], 1000)

    es_v = l_h * i_a / dt_s
    wm_mj = Fraction(1, 2) * l_h * i_a * i_a * 1000
    assert es_v.denominator == 1 and int(es_v) == p["Es_V"]
    assert wm_mj.denominator == 1 and int(wm_mj) == p["Wm_mJ"]
    assert item["answerValue"] == int(wm_mj)
    assert item["unit"] == "мДж"


def verify_m6_pwm_rms(item: dict) -> None:
    p = item["params"]
    um = Fraction(p["Um_V"])
    d = Fraction(p["D_pct"], 100)
    uavg = d * um
    urms = Fraction(p["k"], 10) * um
    assert urms * urms == d * um * um
    assert np.isclose(p["Uavg_V"], float(uavg), rtol=0, atol=1e-9)
    assert np.isclose(item["answerValue"], float(urms), rtol=0, atol=1e-9)
    assert item["unit"] == "В"


def verify_m6_rlc_impedance(item: dict) -> None:
    p = item["params"]
    r = Fraction(p["R"])
    xl = Fraction(p["XL"])
    xc = Fraction(p["XC"])
    assert xl > 0 and xc > 0
    z_sq = r * r + (xl - xc) * (xl - xc)
    z = Fraction(p["Z"])
    assert z * z == z_sq
    i_a = Fraction(p["I_A"])
    assert i_a * z == Fraction(p["U_V"])
    p_w = i_a * i_a * r
    assert item["answerValue"] == int(p_w)
    assert p["isInductive"] == (xl > xc)
    assert item["unit"] == "Вт"


def verify_m6_tau_transient(item: dict) -> None:
    p = item["params"]
    if p["kind"] == "RC":
        r = Fraction(p["R_kOhm"] * 1000)
        c = Fraction(p["C_uF"], 1_000_000)
        tau_ms = r * c * 1000
        i0_ma = Fraction(p["U0_V"]) / r * 1000
        assert tau_ms.denominator == 1 and i0_ma.denominator == 1
        assert item["answerValue"] == int(tau_ms)
        assert p["I0_mA"] == int(i0_ma)
    elif p["kind"] == "RL":
        r = Fraction(p["R_Ohm"])
        l_h = Fraction(p["L_mH"], 1000)
        tau_ms = (l_h / r) * 1000
        iinf_a = Fraction(p["U0_V"]) / r
        assert tau_ms.denominator == 1 and iinf_a.denominator == 1
        assert item["answerValue"] == int(tau_ms)
        assert p["Iinf_A"] == int(iinf_a)
    else:
        raise AssertionError(f"Unknown transient kind: {p['kind']}")
    assert item["unit"] == "мс"


def verify_m6_thomson_resonance(item: dict) -> None:
    p = item["params"]
    l_h = Fraction(p["L_mH"], 1000)
    c_f = Fraction(p["C_uF"], 1_000_000)
    r = Fraction(p["R_Ohm"])
    omega0 = Fraction(p["omega0"])
    # Check 1 / (L*C) == omega0^2 exactly!
    assert omega0 * omega0 * l_h * c_f == 1, f"omega0^2 * L * C != 1 for seed {item['seed']}"
    q = (omega0 * l_h) / r
    assert q.denominator == 1 and int(q) == p["Q"]
    assert item["answerValue"] == int(omega0)
    assert item["unit"] == "рад/с"


VERIFIERS = {
    "m1-coulomb-scale": verify_m1_coulomb_scale,
    "m1-millikan": verify_m1_millikan,
    "m1-bohr": verify_m1_bohr,
    "m2-gauss-flux": verify_m2_gauss_flux,
    "m2-work-potential": verify_m2_work_potential,
    "m3-capacitor-dielectric": verify_m3_capacitor_dielectric,
    "m3-ohm-full": verify_m3_ohm_full,
    "m4-bandgap-photon": verify_m4_bandgap_photon,
    "m5-straight-wire": verify_m5_straight_wire,
    "m5-lorentz-circle": verify_m5_lorentz_circle,
    "m5-faraday-inductance": verify_m5_faraday_inductance,
    "m6-pwm-rms": verify_m6_pwm_rms,
    "m6-rlc-impedance": verify_m6_rlc_impedance,
    "m6-tau-transient": verify_m6_tau_transient,
    "m6-thomson-resonance": verify_m6_thomson_resonance,
}


def verify_bank(data: dict, errors: list[str]) -> dict[str, int]:
    modules = {m["id"]: m for m in data["MODULES"]}
    seen_ids: set[str] = set()

    mcqs = data.get("mcqs", [])
    equations = data.get("equations", [])
    notes = data.get("notes", [])

    for q in mcqs:
        qid = q.get("id", "")
        if not qid or qid in seen_ids:
            errors.append(f"Дубль або порожній ID MCQ: {qid!r}")
        seen_ids.add(qid)

        mod = modules.get(q.get("moduleId"))
        if not mod or q.get("questionNum") not in mod["questionNums"]:
            errors.append(f"MCQ {qid}: невалідний moduleId/questionNum")

        opts = q.get("options", [])
        if len(opts) != 4 or len(set(opts)) != 4:
            errors.append(f"MCQ {qid}: очікується 4 унікальні варіанти")

        corr = q.get("correct", [])
        if not isinstance(corr, list) or not corr or any(not (0 <= c < len(opts)) for c in corr):
            errors.append(f"MCQ {qid}: некоректні індекси correct={corr}")
        if q.get("multi") and len(corr) < 2:
            errors.append(f"MCQ {qid}: multi=true має містити >=2 правильних відповідей")
        if not q.get("multi") and len(corr) != 1:
            errors.append(f"MCQ {qid}: single-choice має містити рівно 1 правильну відповідь")

        for field in ("prompt", "why", "pitfall", "source"):
            if not str(q.get(field, "")).strip():
                errors.append(f"MCQ {qid}: порожнє поле {field}")
        walk_strings(q, f"MCQ({qid})", errors)

    for eq in equations:
        eid = eq.get("id", "")
        if not eid or eid in seen_ids:
            errors.append(f"Дубль або порожній ID рівняння: {eid!r}")
        seen_ids.add(eid)

        mod = modules.get(eq.get("moduleId"))
        if not mod or eq.get("questionNum") not in mod["questionNums"]:
            errors.append(f"Equation {eid}: невалідний moduleId/questionNum")

        if not str(eq.get("formula", "")).strip():
            errors.append(f"Equation {eid}: порожня формула")
        syms = eq.get("symbols", [])
        if len(syms) < 2:
            errors.append(f"Equation {eid}: має бути >=2 величин у symbols")
        for s in syms:
            if not s.get("sym") or not s.get("meaning") or not s.get("unit"):
                errors.append(f"Equation {eid}: неповний запис символу {s}")
        for field in ("title", "prompt", "pitfall", "source"):
            if not str(eq.get(field, "")).strip():
                errors.append(f"Equation {eid}: порожнє поле {field}")
        walk_strings(eq, f"Equation({eid})", errors)

    for n in notes:
        nid = n.get("id", "")
        if not nid or nid in seen_ids:
            errors.append(f"Дубль або порожній ID конспекту: {nid!r}")
        seen_ids.add(nid)

        mod = modules.get(n.get("moduleId"))
        if not mod or n.get("questionNum") not in mod["questionNums"]:
            errors.append(f"Note {nid}: невалідний moduleId/questionNum")

        if len(n.get("checklist", [])) != 5:
            errors.append(f"Note {nid}: checklist має містити рівно 5 пунктів")
        if not n.get("sections") or not n.get("keyFormulas") or not n.get("pitfalls"):
            errors.append(f"Note {nid}: відсутні sections / keyFormulas / pitfalls")
        if "derivation" in n and (not isinstance(n["derivation"], list) or not n["derivation"]):
            errors.append(f"Note {nid}: непорожній масив derivation обов'язковий")
        if "diagramHint" in n and not str(n["diagramHint"]).strip():
            errors.append(f"Note {nid}: порожній diagramHint")
        if "examSubQuestions" in n and (not isinstance(n["examSubQuestions"], list) or not n["examSubQuestions"]):
            errors.append(f"Note {nid}: непорожній масив examSubQuestions обов'язковий")
        walk_strings(n, f"Note({nid})", errors)

    # Full 28-question syllabus coverage check when all 6 modules are loaded
    loaded = set(data.get("loadedModules", []))
    if loaded == {"M1", "M2", "M3", "M4", "M5", "M6"}:
        for qnum in range(1, 29):
            if not any(n["questionNum"] == qnum for n in notes):
                errors.append(f"Покриття: відсутній конспект для питання №{qnum}")
            if not any(eq["questionNum"] == qnum for eq in equations):
                errors.append(f"Покриття: відсутнє рівняння для питання №{qnum}")
            if sum(1 for q in mcqs if q["questionNum"] == qnum) < 2:
                errors.append(f"Покриття: менше 2 тестів для питання №{qnum}")

    # Validate STUDY_PLANS
    plans = data.get("STUDY_PLANS", [])
    valid_tabs = {"overview", "plan", "tests", "calc", "formulas", "topics", "exam", "mistakes"}
    valid_metrics = {"equations", "mcqs", "notes", "exam", "mistakes_clear"}
    if not isinstance(plans, list) or len(plans) < 4:
        errors.append("STUDY_PLANS має містити щонайменше 4 плани")
    seen_plan_ids: set[str] = set()
    seen_step_ids: set[str] = set()
    for p in plans:
        pid = p.get("id", "")
        if not pid or pid in seen_plan_ids:
            errors.append(f"Дубль або порожній ID плану: {pid!r}")
        seen_plan_ids.add(pid)
        steps = p.get("steps", [])
        if not steps:
            errors.append(f"План {pid}: порожній список кроків")
        for st in steps:
            sid = st.get("id", "")
            if not sid or sid in seen_step_ids:
                errors.append(f"Дубль або порожній ID кроку плану: {sid!r}")
            seen_step_ids.add(sid)
            if not (isinstance(st.get("minutes"), (int, float)) and st["minutes"] > 0):
                errors.append(f"Крок {sid}: minutes має бути > 0")
            for field in ("title", "roi", "desc"):
                if not str(st.get(field, "")).strip():
                    errors.append(f"Крок {sid}: порожнє поле {field}")
            act = st.get("action", {})
            if act.get("tab") not in valid_tabs:
                errors.append(f"Крок {sid}: невалідний action.tab={act.get('tab')!r}")
            act_mod = act.get("moduleId")
            if act_mod and act_mod != "all" and act_mod not in modules:
                errors.append(f"Крок {sid}: невалідний action.moduleId={act_mod!r}")
            if "questionNum" in act and act["questionNum"] not in range(1, 29):
                errors.append(f"Крок {sid}: невалідний action.questionNum={act['questionNum']}")
            sec = st.get("secondaryAction")
            if sec is not None:
                if sec.get("tab") not in valid_tabs:
                    errors.append(f"Крок {sid}: невалідний secondaryAction.tab={sec.get('tab')!r}")
                sec_mod = sec.get("moduleId")
                if sec_mod and sec_mod != "all" and sec_mod not in modules:
                    errors.append(f"Крок {sid}: невалідний secondaryAction.moduleId={sec_mod!r}")
                if "questionNum" in sec and sec["questionNum"] not in range(1, 29):
                    errors.append(f"Крок {sid}: невалідний secondaryAction.questionNum={sec['questionNum']}")
            for qn in st.get("questionNums", []):
                if qn not in range(1, 29):
                    errors.append(f"Крок {sid}: невалідний questionNums item={qn}")
            met = st.get("metric", {})
            if met.get("type") not in valid_metrics:
                errors.append(f"Крок {sid}: невалідний metric.type={met.get('type')!r}")
            for mod_id in met.get("modules", []):
                if mod_id not in modules:
                    errors.append(f"Крок {sid}: невалідний metric.modules item={mod_id!r}")
            for qn in met.get("questionNums", []):
                if qn not in range(1, 29):
                    errors.append(f"Крок {sid}: невалідний metric.questionNums item={qn}")

    return {"mcqs": len(mcqs), "equations": len(equations), "notes": len(notes), "plans": len(plans)}


def main() -> int:
    dump = run_node_dump()
    errors: list[str] = []

    gen_count = 0
    for g in dump["generators"]:
        gid = g["id"]
        if not dump["determinismOk"].get(gid):
            errors.append(f"Generator {gid}: порушено детермінізм!")
        if gid not in VERIFIERS:
            errors.append(f"Generator {gid}: відсутній незалежний Python-верифікатор")
            continue
        fn = VERIFIERS[gid]
        for item in dump["generated"][gid]:
            try:
                fn(item)
                walk_strings(item, f"Gen({gid},seed={item['seed']})", errors)
                gen_count += 1
            except Exception as exc:
                errors.append(f"Gen({gid}, seed={item.get('seed')}): {type(exc).__name__}: {exc}")

    bank_counts = verify_bank(dump["data"], errors)

    if errors:
        print(f"FAIL: знайдено {len(errors)} помилок:")
        for e in errors[:30]:
            print(" -", e)
        return 1

    print(
        f"OK: {len(dump['generators'])} генераторів × {len(SEEDS)} seeds "
        f"= {gen_count} перевірених варіантів (детермінізм + СІ + точний перерахунок); "
        f"банк: {bank_counts['mcqs']} MCQ, {bank_counts['equations']} рівнянь, {bank_counts['notes']} конспектів, {bank_counts['plans']} планів."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
