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

  // Exact combinations for M2 & M3 hand-calculation generators:
  const GAUSS_A = [2, 3, 4, 5, 6, 8, -3, -4];
  const GAUSS_B = [-2, -1, 1, 2, 3, -5];
  const GAUSS_C = [4, -6, 7, -9, 10];

  const POT_R_PAIRS = [
    [10, 30],
    [15, 30],
    [10, 20],
    [15, 45],
    [30, 60]
  ];
  const POT_Q_SOURCE = [2, 4, 6, 8, -4, -6];
  const POT_Q_TEST = [1, 2, 3, 5, -2];

  const CAP_COMBOS = [];
  for (const C0_uF of [2, 4, 5, 6, 8, 10, 12]) {
    for (const U0_V of [100, 200, 300]) {
      const W0_mJ = Math.round((C0_uF * U0_V * U0_V) / 2000);
      for (const eps of [2, 3, 4, 5]) {
        if ((W0_mJ * 10) % eps === 0) {
          CAP_COMBOS.push({ C0_uF, U0_V, eps, W0_mJ });
        }
      }
    }
  }

  const OHM_COMBOS = [];
  for (const r of [1, 2, 3, 4]) {
    for (let R = 1; R <= 20; R++) {
      if ((100 * R) % (R + r) === 0) {
        const etaPct = (100 * R) / (R + r);
        if (etaPct >= 50 && etaPct <= 90) {
          for (const I of [1, 2, 3, 4, 5]) {
            OHM_COMBOS.push({ r, R, I, etaPct });
          }
        }
      }
    }
  }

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
    },
    {
      id: "m2-gauss-flux",
      moduleId: "M2",
      questionNum: 5,
      title: "Потік вектора E за теоремою Гауса",
      summary: "Обчислення потоку крізь замкнену поверхню із зовнішнім зарядом-пасткою.",
      generate(seed) {
        const rng = mulberry32((seed >>> 0) ^ 0x2468ace1);
        const a = pick(rng, GAUSS_A);
        const validB = GAUSS_B.filter((x) => a + x !== 0);
        const b = pick(rng, validB);
        const c = pick(rng, GAUSS_C);

        const q1_pC = Math.round(885 * a) / 100;
        const q2_pC = Math.round(885 * b) / 100;
        const q3_pC = Math.round(885 * c) / 100;
        const flux = a + b;

        return {
          id: "m2-gauss-flux",
          seed: Number(seed) || 1,
          moduleId: "M2",
          questionNum: 5,
          title: "Потік вектора E за теоремою Гауса",
          prompt: `Усередині замкненої гаусової поверхні у вакуумі містяться два точкові заряди $q_1 = ${fmtNum(q1_pC)}\\text{ пКл}$ та $q_2 = ${fmtNum(q2_pC)}\\text{ пКл}$, а зовні поверхні розташований третій заряд $q_3 = ${fmtNum(q3_pC)}\\text{ пКл}$. Знайдіть потік $\\Phi_E$ вектора напруженості крізь цю замкнену поверхню ($\\varepsilon_0 = 8.85\\cdot 10^{-12}\\text{ Ф/м}$).`,
          params: { a, b, c, q1_pC, q2_pC, q3_pC, eps0: 8.85e-12 },
          answerValue: flux,
          answerText: `Φ_E = ${flux} В·м`,
          unit: "В·м",
          steps: [
            `За теоремою Гауса потік крізь замкнену поверхню залежить лише від зарядів УСЕРЕДИНІ неї: $\\Phi_E = \\frac{q_1 + q_2}{\\varepsilon_0}$ (зовнішній заряд $q_3$ дає нульовий сумарний потік).`,
            `Сумарний внутрішній заряд: $q_{\\text{внутр}} = (${fmtNum(q1_pC)} + (${fmtNum(q2_pC)}))\\text{ пКл} = ${fmtNum(Math.round(885 * flux) / 100)}\\cdot 10^{-12}\\text{ Кл} = ${flux}\\cdot 8.85\\cdot 10^{-12}\\text{ Кл}$.`,
            `Ділимо на $\\varepsilon_0 = 8.85\\cdot 10^{-12}\\text{ Ф/м}$: $\\Phi_E = ${flux}\\text{ В}\\cdot\\text{м}$.`
          ],
          dimCheck: "$[\\Phi_E] = \\frac{[q]}{[\\varepsilon_0]} = \\frac{\\text{Кл}}{\\text{Ф/м}} = \\text{В}\\cdot\\text{м}$ (або $\\frac{\\text{Н}\\cdot\\text{м}^2}{\\text{Кл}}$).",
          pitfall: "Найчастіше помилково додають зовнішній заряд $q_3$ або беруть суму модулів $|q_1| + |q_2|$ замість алгебраїчної суми."
        };
      }
    },
    {
      id: "m2-work-potential",
      moduleId: "M2",
      questionNum: 6,
      title: "Потенціал і робота в полі точкового заряду",
      summary: "Ручний розрахунок різниці потенціалів та роботи поля (з урахуванням знака).",
      generate(seed) {
        const rng = mulberry32((seed >>> 0) ^ 0x31415926);
        const [rA, rB] = pick(rng, POT_R_PAIRS);
        const swap = rng() >= 0.5;
        const r1_cm = swap ? rB : rA;
        const r2_cm = swap ? rA : rB;
        const Q_nC = pick(rng, POT_Q_SOURCE);
        const q_nC = pick(rng, POT_Q_TEST);

        const phi1_V = (900 * Q_nC) / r1_cm;
        const phi2_V = (900 * Q_nC) / r2_cm;
        const A_nJ = q_nC * (phi1_V - phi2_V);
        const A_uJ = A_nJ / 1000;

        return {
          id: "m2-work-potential",
          seed: Number(seed) || 1,
          moduleId: "M2",
          questionNum: 6,
          title: "Потенціал і робота в полі точкового заряду",
          prompt: `У вакуумі нерухомий точковий заряд $Q = ${Q_nC}\\text{ нКл}$ створює електростатичне поле. Пробний заряд $q = ${q_nC}\\text{ нКл}$ переміщується з точки $1$ на відстані $r_1 = ${r1_cm}\\text{ см}$ від $Q$ у точку $2$ на відстані $r_2 = ${r2_cm}\\text{ см}$. Знайдіть потенціали $\\varphi_1, \\varphi_2$ та роботу сил поля $A_{12}$ у мкДж ($k_0 = 9\\cdot 10^9\\text{ Н}\\cdot\\text{м}^2/\\text{Кл}^2$).`,
          params: { Q_nC, q_nC, r1_cm, r2_cm, phi1_V, phi2_V, A_nJ },
          answerValue: A_uJ,
          answerText: `φ₁ = ${phi1_V} В, φ₂ = ${phi2_V} В, A₁₂ = ${fmtNum(A_uJ)} мкДж`,
          unit: "мкДж",
          steps: [
            `Потенціал точкового заряду: $\\varphi(r) = k_0 \\frac{Q}{r}$. Для $r_1 = ${fmtNum(r1_cm / 100)}\\text{ м}$: $\\varphi_1 = 9\\cdot 10^9 \\cdot \\frac{${Q_nC}\\cdot 10^{-9}}{${fmtNum(r1_cm / 100)}} = ${phi1_V}\\text{ В}$.`,
            `Для $r_2 = ${fmtNum(r2_cm / 100)}\\text{ м}$: $\\varphi_2 = 9\\cdot 10^9 \\cdot \\frac{${Q_nC}\\cdot 10^{-9}}{${fmtNum(r2_cm / 100)}} = ${phi2_V}\\text{ В}$.`,
            `Робота сил поля: $A_{12} = q(\\varphi_1 - \\varphi_2) = ${q_nC}\\cdot 10^{-9}\\cdot (${phi1_V} - (${phi2_V})) = ${A_nJ}\\cdot 10^{-9}\\text{ Дж} = ${fmtNum(A_uJ)}\\text{ мкДж}$.`
          ],
          dimCheck: "$[A] = [q][\\varphi] = \\text{Кл}\\cdot\\text{В} = \\text{Дж}$ ($1\\text{ мкДж} = 10^{-6}\\text{ Дж}$).",
          pitfall: "Переплутують знак роботи: $A_{12} = q(\\varphi_1 - \\varphi_2)$, а не $q(\\varphi_2 - \\varphi_1)$; також не підносьте $r$ до квадрата в формулі потенціалу."
        };
      }
    },
    {
      id: "m3-capacitor-dielectric",
      moduleId: "M3",
      questionNum: 8,
      title: "Конденсатор із діелектриком: два режими",
      summary: "Зміна енергії конденсатора при внесенні діелектрика (U=const vs q=const).",
      generate(seed) {
        const rng = mulberry32((seed >>> 0) ^ 0x77771234);
        const c = pick(rng, CAP_COMBOS);
        const mode = rng() >= 0.5 ? "U_const" : "q_const";
        const W_mJ = mode === "U_const" ? c.W0_mJ * c.eps : c.W0_mJ / c.eps;
        const dW_mJ = W_mJ - c.W0_mJ;
        const modeDesc =
          mode === "U_const"
            ? "конденсатор залишається підключеним до джерела ($U = \\text{const}$)"
            : "конденсатор попередньо від'єднали від джерела ($q = \\text{const}$)";

        return {
          id: "m3-capacitor-dielectric",
          seed: Number(seed) || 1,
          moduleId: "M3",
          questionNum: 8,
          title: "Конденсатор із діелектриком: два режими",
          prompt: `Повітряний плоский конденсатор ємністю $C_0 = ${c.C0_uF}\\text{ мкФ}$ зарядили до напруги $U_0 = ${c.U0_V}\\text{ В}$. У проміжок між пластинами повністю вносять діелектрик із проникністю $\\varepsilon = ${c.eps}$, причому ${modeDesc}. Знайдіть кінцеву енергію поля $W$ та її зміну $\\Delta W = W - W_0$ у мДж.`,
          params: { C0_uF: c.C0_uF, U0_V: c.U0_V, eps: c.eps, mode, W0_mJ: c.W0_mJ, W_mJ },
          answerValue: W_mJ,
          answerText: `W = ${fmtNum(W_mJ)} мДж (W₀ = ${c.W0_mJ} мДж, ΔW = ${dW_mJ >= 0 ? "+" : ""}${fmtNum(dW_mJ)} мДж)`,
          unit: "мДж",
          steps: [
            `Початкова енергія: $W_0 = \\frac{C_0 U_0^2}{2} = \\frac{${c.C0_uF}\\cdot 10^{-6}\\cdot ${c.U0_V}^2}{2} = ${c.W0_mJ}\\text{ мДж}$.`,
            `Після внесення діелектрика ємність зростає в $\\varepsilon = ${c.eps}$ разів: $C = \\varepsilon C_0 = ${c.C0_uF * c.eps}\\text{ мкФ}$.`,
            mode === "U_const"
              ? `Оскільки $U = U_0 = \\text{const}$, маємо $W = \\frac{C U_0^2}{2} = \\varepsilon W_0 = ${c.eps}\\cdot ${c.W0_mJ} = ${fmtNum(W_mJ)}\\text{ мДж}$.`
              : `Оскільки заряд $q = C_0 U_0 = \\text{const}$, маємо $W = \\frac{q^2}{2C} = \\frac{W_0}{\\varepsilon} = \\frac{${c.W0_mJ}}{${c.eps}} = ${fmtNum(W_mJ)}\\text{ мДж}$.`,
            `Зміна енергії: $\\Delta W = W - W_0 = ${dW_mJ >= 0 ? "+" : ""}${fmtNum(dW_mJ)}\\text{ мДж}$.`
          ],
          dimCheck: "$[W] = [C][U^2] = \\text{Ф}\\cdot\\text{В}^2 = \\text{Дж}$ ($1\\text{ мДж} = 10^{-3}\\text{ Дж}$).",
          pitfall: "Обирають не ту формулу енергії: $CU^2/2$ зручна при $U=\\text{const}$, а $q^2/(2C)$ — при $q=\\text{const}$."
        };
      }
    },
    {
      id: "m3-ohm-full",
      moduleId: "M3",
      questionNum: 10,
      title: "Повне коло: струм, напруга, потужність і ККД",
      summary: "Закон Ома для повного кола, корисна потужність на навантаженні та ККД джерела.",
      generate(seed) {
        const rng = mulberry32((seed >>> 0) ^ 0x99887766);
        const c = pick(rng, OHM_COMBOS);
        const E_V = c.I * (c.R + c.r);
        const U_V = c.I * c.R;
        const P_W = c.I * c.I * c.R;

        return {
          id: "m3-ohm-full",
          seed: Number(seed) || 1,
          moduleId: "M3",
          questionNum: 10,
          title: "Повне коло: струм, напруга, потужність і ККД",
          prompt: `Джерело струму з ЕРС $\\mathcal{E} = ${E_V}\\text{ В}$ і внутрішнім опором $r = ${c.r}\\text{ Ом}$ замкнули на зовнішній резистор $R = ${c.R}\\text{ Ом}$. Визначте: силу струму $I$, напругу на клемах $U$, корисну потужність $P$ на резисторі $R$ (у Вт) та ККД джерела $\\eta$.`,
          params: { E_V, r: c.r, R: c.R, I: c.I, U_V, P_W, etaPct: c.etaPct },
          answerValue: P_W,
          answerText: `P = ${P_W} Вт (I = ${c.I} А, U = ${U_V} В, η = ${c.etaPct}%)`,
          unit: "Вт",
          steps: [
            `За законом Ома для повного кола: $I = \\frac{\\mathcal{E}}{R + r} = \\frac{${E_V}}{${c.R} + ${c.r}} = ${c.I}\\text{ А}$.`,
            `Напруга на клемах джерела: $U = IR = ${c.I}\\cdot ${c.R} = ${U_V}\\text{ В}$ (перевірка: $\\mathcal{E} - Ir = ${E_V} - ${c.I * c.r} = ${U_V}\\text{ В}$).`,
            `Корисна потужність на навантаженні: $P = I^2 R = ${c.I}^2\\cdot ${c.R} = ${P_W}\\text{ Вт}$.`,
            `ККД джерела: $\\eta = \\frac{R}{R + r} = \\frac{${c.R}}{${c.R + c.r}} = ${c.etaPct}\\%$.`
          ],
          dimCheck: "$[P] = [I^2][R] = \\text{А}^2\\cdot\\text{Ом} = \\text{Вт}$; ККД $\\eta = R/(R+r)$ безрозмірний.",
          pitfall: "Забувають внутрішній опір $r$ при знаходженні струму або рахують корисну потужність через $\\mathcal{E}^2/R$ замість $U^2/R$."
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
