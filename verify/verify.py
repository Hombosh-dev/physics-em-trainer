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


VERIFIERS = {
    "m1-coulomb-scale": verify_m1_coulomb_scale,
    "m1-millikan": verify_m1_millikan,
    "m1-bohr": verify_m1_bohr,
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
        walk_strings(n, f"Note({nid})", errors)

    return {"mcqs": len(mcqs), "equations": len(equations), "notes": len(notes)}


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
        f"банк: {bank_counts['mcqs']} MCQ, {bank_counts['equations']} рівнянь, {bank_counts['notes']} конспектів."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
