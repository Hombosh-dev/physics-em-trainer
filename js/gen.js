(function (root) {
  function mulberry32(seed) {
    let a = (Number(seed) >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function fmtNum(val) {
    const rounded = Math.round(val * 10000) / 10000;
    return String(rounded).replace(/\.0+$/, "");
  }

  // Exact integer combinations for hand calculation:
  // F0(mN) = 90000 * q1_uC * q2_uC / (r_cm^2)
  const COULOMB_R_CM = [3, 6, 10, 15, 30];
  const COULOMB_EPS = [2, 3, 4, 5, 6, 9];
  const COULOMB_Q = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12];

  const COULOMB_COMBOS = [];
  for (const r_cm of COULOMB_R_CM) {
    for (const eps of COULOMB_EPS) {
      for (const q1_uC of COULOMB_Q) {
        for (const q2_uC of COULOMB_Q) {
          const num = 90000 * q1_uC * q2_uC;
          const den = r_cm * r_cm * eps;
          if (num % den === 0) {
            const F_mN = num / den;
            if (F_mN >= 50 && F_mN <= 100000) {
              COULOMB_COMBOS.push({ r_cm, eps, q1_uC, q2_uC, F_mN });
            }
          }
        }
      }
    }
  }

  // Exact combinations for Millikan experiment without calculator:
  // E = E_kVm * 1e3 V/m, U = E_kVm * d_mm V, m = (16 * N * E_kVm) * 1e-18 kg
  const MILLIKAN_N = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20];
  const MILLIKAN_D_MM = [5, 10, 20];
  const MILLIKAN_E_KVM = [10, 20, 25, 40, 50];

  const BOHR_PAIRS = [
    [1, 2],
    [1, 4],
    [2, 4],
    [1, 5],
    [2, 5],
    [4, 5]
  ];

  const GENERATORS = [
    {
      id: "m1-coulomb-scale",
      moduleId: "M1",
      questionNum: 3,
      title: "Закон Кулона у вакуумі та діелектрику",
      summary: "Ручний розрахунок сили взаємодії точкових зарядів і перерахунок через ε.",
      generate(seed) {
        const rng = mulberry32((seed >>> 0) ^ 0x1a2b3c4d);
        const c = pick(rng, COULOMB_COMBOS);
        const useN = c.F_mN >= 1000 && c.F_mN % 100 === 0;
        const unit = useN ? "Н" : "мН";
        const F0_mN = (90000 * c.q1_uC * c.q2_uC) / (c.r_cm * c.r_cm);
        const F0 = useN ? F0_mN / 1000 : F0_mN;
        const F = useN ? c.F_mN / 1000 : c.F_mN;
        const r_m = c.r_cm / 100;

        return {
          id: "m1-coulomb-scale",
          seed: Number(seed) || 1,
          moduleId: "M1",
          questionNum: 3,
          title: "Закон Кулона у вакуумі та діелектрику",
          prompt: `Два точкові заряди $q_1 = ${c.q1_uC}\\text{ мкКл}$ та $q_2 = ${c.q2_uC}\\text{ мкКл}$ розташовані на відстані $r = ${c.r_cm}\\text{ см}$ один від одного в однорідному діелектрику з відносною проникністю $\\varepsilon = ${c.eps}$. Знайдіть силу взаємодії $F$ між зарядами (прийміть $k_0 = \\frac{1}{4\\pi\\varepsilon_0} = 9\\cdot 10^9\\text{ Н}\\cdot\\text{м}^2/\\text{Кл}^2$).`,
          params: {
            q1_uC: c.q1_uC,
            q2_uC: c.q2_uC,
            r_cm: c.r_cm,
            r_m,
            eps: c.eps,
            k0: 9e9,
            F0_mN,
            F_mN: c.F_mN
          },
          answerValue: F,
          answerText: `F = ${fmtNum(F)} ${unit} (у вакуумі F₀ = ${fmtNum(F0)} ${unit})`,
          unit,
          steps: [
            `Переводимо в СІ: $q_1 = ${c.q1_uC}\\cdot 10^{-6}\\text{ Кл}$, $q_2 = ${c.q2_uC}\\cdot 10^{-6}\\text{ Кл}$, $r = ${fmtNum(r_m)}\\text{ м}$.`,
            `Спочатку знайдемо силу у вакуумі: $F_0 = k_0 \\frac{|q_1 q_2|}{r^2} = 9\\cdot 10^9 \\cdot \\frac{${c.q1_uC}\\cdot ${c.q2_uC}\\cdot 10^{-12}}{(${fmtNum(r_m)})^2} = ${fmtNum(F0_mN / 1000)}\\text{ Н}$.`,
            `Діелектрик послаблює взаємодію в $\\varepsilon = ${c.eps}$ разів: $F = \\frac{F_0}{\\varepsilon} = \\frac{${fmtNum(F0_mN / 1000)}}{${c.eps}} = ${fmtNum(c.F_mN / 1000)}\\text{ Н} = ${fmtNum(F)}\\text{ ${unit}}$.`
          ],
          dimCheck: "$[F] = \\frac{\\text{Н}\\cdot\\text{м}^2}{\\text{Кл}^2} \\cdot \\frac{\\text{Кл}^2}{\\text{м}^2} = \\text{Н}$ (величина $\\varepsilon$ безрозмірна).",
          pitfall: "Не забудьте перевести сантиметри в метри і піднести $r$ до квадрата, а $\\varepsilon$ поставити в знаменник."
        };
      }
    },
    {
      id: "m1-millikan",
      moduleId: "M1",
      questionNum: 2,
      title: "Дослід Міллікена: квантування заряду краплі",
      summary: "Визначення цілого числа елементарних зарядів на завислій краплі олії.",
      generate(seed) {
        const rng = mulberry32((seed >>> 0) ^ 0x5f3759df);
        const N = pick(rng, MILLIKAN_N);
        const d_mm = pick(rng, MILLIKAN_D_MM);
        const E_kVm = pick(rng, MILLIKAN_E_KVM);
        const U_V = E_kVm * d_mm;
        const coeff1e18 = 16 * N * E_kVm;

        let dispMantissa;
        let dispExp;
        if (coeff1e18 % 1000 === 0) {
          dispMantissa = coeff1e18 / 1000;
          dispExp = -15;
        } else if (coeff1e18 % 100 === 0) {
          dispMantissa = coeff1e18 / 100;
          dispExp = -16;
        } else if (coeff1e18 % 10 === 0) {
          dispMantissa = coeff1e18 / 10;
          dispExp = -17;
        } else {
          dispMantissa = coeff1e18;
          dispExp = -18;
        }

        const q_1e19 = (16 * N) / 10;

        return {
          id: "m1-millikan",
          seed: Number(seed) || 1,
          moduleId: "M1",
          questionNum: 2,
          title: "Дослід Міллікена: квантування заряду краплі",
          prompt: `У досліді Міллікена заряджена крапля олії масою $m = ${fmtNum(dispMantissa)}\\cdot 10^{${dispExp}}\\text{ кг}$ зависла нерухомо між горизонтальними пластинами, відстань між якими $d = ${d_mm}\\text{ мм}$, при напрузі $U = ${U_V}\\text{ В}$. Визначте число елементарних зарядів $N$ на краплі ($e = 1.6\\cdot 10^{-19}\\text{ Кл}$, $g = 10\\text{ м/с}^2$).`,
          params: {
            N,
            d_mm,
            E_kVm,
            U_V,
            m_coeff1e18: coeff1e18,
            dispMantissa,
            dispExp,
            e: 1.6e-19,
            g: 10
          },
          answerValue: N,
          answerText: `N = ${N} (заряд |q| = ${fmtNum(q_1e19)}·10⁻¹⁹ Кл)`,
          unit: "шт. (безрозмірна)",
          steps: [
            `Знайдемо напруженість поля між пластинами: $E = \\frac{U}{d} = \\frac{${U_V}\\text{ В}}{${d_mm}\\cdot 10^{-3}\\text{ м}} = ${E_kVm}\\cdot 10^3\\text{ В/м}$.`,
            `За умовою рівноваги $|q| E = mg \\implies |q| = \\frac{mg}{E} = \\frac{mgd}{U}$.`,
            `Підставимо: $|q| = \\frac{${fmtNum(dispMantissa)}\\cdot 10^{${dispExp}} \\cdot 10}{${E_kVm}\\cdot 10^3} = ${fmtNum(q_1e19)}\\cdot 10^{-19}\\text{ Кл}$.`,
            `Число елементарних зарядів: $N = \\frac{|q|}{e} = \\frac{${fmtNum(q_1e19)}\\cdot 10^{-19}}{1.6\\cdot 10^{-19}} = ${N}$.`
          ],
          dimCheck: "$[N] = \\frac{[m][g][d]}{[e][U]} = \\frac{\\text{кг}\\cdot(\\text{м}/\\text{с}^2)\\cdot\\text{м}}{\\text{Кл}\\cdot\\text{В}} = \\frac{\\text{Дж}}{\\text{Дж}} = 1$.",
          pitfall: "Втрачають міліметри при переводі $d$ у метри або ділять $U$ на $d$ у зворотному порядку."
        };
      }
    },
    {
      id: "m1-bohr",
      moduleId: "M1",
      questionNum: 1,
      title: "Переходи в атомі водню за Бором",
      summary: "Енергія фотона при переході між рівнями, випромінювання/поглинання та зміна радіуса орбіти.",
      generate(seed) {
        const rng = mulberry32((seed >>> 0) ^ 0x9e3779b9);
        const [nLow, nHigh] = pick(rng, BOHR_PAIRS);
        const isEmit = rng() >= 0.5;
        const nStart = isEmit ? nHigh : nLow;
        const nEnd = isEmit ? nLow : nHigh;
        const process = isEmit ? "випромінюється" : "поглинається";

        const E_low_meV = Math.round(13600 / (nLow * nLow));
        const E_high_meV = Math.round(13600 / (nHigh * nHigh));
        const dE_meV = E_low_meV - E_high_meV;
        const dE = dE_meV / 1000;
        const E_low = -E_low_meV / 1000;
        const E_high = -E_high_meV / 1000;
        const radiusRatio = (nHigh * nHigh) / (nLow * nLow);

        return {
          id: "m1-bohr",
          seed: Number(seed) || 1,
          moduleId: "M1",
          questionNum: 1,
          title: "Переходи в атомі водню за Бором",
          prompt: `Електрон в атомі водню переходить зі стаціонарної орбіти $n_1 = ${nStart}$ на орбіту $n_2 = ${nEnd}$ ($E_n = -\\frac{13.6}{n^2}\\text{ еВ}$, $r_n = a_0 n^2$). Визначте: (а) фотон випромінюється чи поглинається; (б) енергію фотона $\\Delta E$ в еВ; (в) відношення більшого радіуса орбіти до меншого $r_{\\max}/r_{\\min}$.`,
          params: {
            nStart,
            nEnd,
            nLow,
            nHigh,
            isEmit,
            E1_eV: -13.6,
            dE_meV,
            radiusRatio
          },
          answerValue: dE,
          answerText: `Фотон ${process}, ΔE = ${fmtNum(dE)} еВ, r_max/r_min = ${fmtNum(radiusRatio)}`,
          unit: "еВ",
          steps: [
            `Оскільки $n_1 = ${nStart} ${isEmit ? ">" : "<"} n_2 = ${nEnd}$, енергія атома ${isEmit ? "зменшується, тому фотон випромінюється" : "зростає, тому фотон поглинається"}.`,
            `Енергії рівнів: $E_{${nLow}} = -\\frac{13.6}{${nLow}^2} = ${fmtNum(E_low)}\\text{ еВ}$, $E_{${nHigh}} = -\\frac{13.6}{${nHigh}^2} = ${fmtNum(E_high)}\\text{ еВ}$.`,
            `За 2-м постулатом Бора: $\\Delta E = |E_{${nEnd}} - E_{${nStart}}| = ${fmtNum(dE)}\\text{ еВ}$.`,
            `Радіуси пропорційні $n^2$: $\\frac{r_{${nHigh}}}{r_{${nLow}}} = \\left(\\frac{${nHigh}}{${nLow}}\\right)^2 = ${fmtNum(radiusRatio)}$.`
          ],
          dimCheck: "$[\\Delta E] = \\text{еВ}$ ($1\\text{ еВ} = 1.6\\cdot 10^{-19}\\text{ Дж}$); відношення радіусів $r_{\\max}/r_{\\min}$ безрозмірне.",
          pitfall: "Через знак «мінус» в $E_n = -13.6/n^2$ рівень з більшим $n$ лежить вище за енергією ($E_4 > E_1$), тобто перехід $1 \\to 4$ потребує поглинання фотона."
        };
      }
    }
  ];

  function generateById(id, seed) {
    const g = GENERATORS.find((x) => x.id === id);
    return g ? g.generate(seed) : null;
  }

  function listByModule(moduleId) {
    if (!moduleId || moduleId === "all") return GENERATORS;
    return GENERATORS.filter((g) => g.moduleId === moduleId);
  }

  const API = { mulberry32, GENERATORS, generateById, listByModule };
  root.PHYS_GEN = API;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = API;
  }
})(typeof window !== "undefined" ? window : globalThis);
