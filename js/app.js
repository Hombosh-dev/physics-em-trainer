(() => {
  const DATA = window.PHYS_DATA;
  const GEN = window.PHYS_GEN;
  const STORAGE_KEY = "phys_em_trainer_v1";
  const TABS = ["overview", "plan", "topics", "formulas", "tests", "calc", "exam", "mistakes"];

  const state = loadState();
  let countdownInterval = null;
  let mockInterval = null;

  // UI view state
  let testFilter = { module: "all", status: "all", orderSalt: 0 };
  let testSelections = {}; // { [mcqId]: number[] (original option indices) }
  let testSubmitted = {};  // { [mcqId]: boolean }
  let shuffledOptionsCache = {}; // { [mcqId]: number[] permutation }

  let calcState = {
    genId: GEN.GENERATORS[0]?.id || "",
    seed: 1,
    revealed: false,
    draft: ""
  };

  let formulaState = {
    module: "all",
    mode: "ref", // "ref" | "drill"
    revealed: {} // { [eqId]: boolean }
  };

  let topicState = {
    moduleId: "M1",
    questionNum: 1
  };

  let mockState = {
    presetId: "A",
    ticket: null,
    mcqSelected: {}, // { [idx]: number[] }
    eqRevealed: {},
    eqScores: {},    // { [idx]: 0 | 1 | 2 }
    theoryRevealed: {},
    theoryChecks: {}, // { [idx]: boolean[] }
    submitted: false,
    timerSec: DATA.EXAM_DURATION_MIN * 60,
    timerRunning: false
  };

  function defaultState() {
    return {
      activePlanId: "pareto",
      planDone: {},       // { [stepId]: boolean }
      mcqResults: {},     // { [id]: "ok" | "err" | "no_why" }
      eqResults: {},      // { [id]: 0 | 1 | 2 }
      calcResults: {},    // { [key]: "ok" | "err" }
      theoryChecks: {},   // { [noteId]: boolean[] }
      examHistory: [],    // [{ date, presetId, total, max, breakdown }]
      notes: [
        "Закон Кулона в діелектрику: ε стоїть у знаменнику, і він ≥ 1 для будь-якого середовища.",
        "Постулат Бора: E_n = −13.6/n² еВ (не забувати мінус; випромінювання при переході вниз)."
      ]
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return Object.assign(defaultState(), JSON.parse(raw));
      }
    } catch (_) {}
    return defaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMath(el) {
    if (!el || typeof window.renderMathInElement !== "function") return;
    try {
      window.renderMathInElement(el, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false }
        ],
        throwOnError: false
      });
    } catch (_) {}
  }

  const katexScript = document.getElementById("katex-autorender");
  if (katexScript) {
    katexScript.addEventListener("load", () => renderMath(document.getElementById("app")));
  }

  function activeTabFromHash() {
    const h = (location.hash || "#overview").replace("#", "");
    return TABS.includes(h) ? h : "overview";
  }

  function getModule(id) {
    return DATA.MODULES.find((m) => m.id === id);
  }

  function isModuleLoaded(id) {
    return DATA.loadedModules.includes(id);
  }

  function fisherYates(arr, seed) {
    const copy = arr.slice();
    const rng = GEN.mulberry32(seed);
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getShuffledOrder(q) {
    const cacheKey = `${q.id}:${testFilter.orderSalt}`;
    if (!shuffledOptionsCache[cacheKey]) {
      const indices = q.options.map((_, i) => i);
      let hash = 2166136261;
      for (let i = 0; i < cacheKey.length; i++) {
        hash = Math.imul(hash ^ cacheKey.charCodeAt(i), 16777619);
      }
      shuffledOptionsCache[cacheKey] = fisherYates(indices, hash >>> 0);
    }
    return shuffledOptionsCache[cacheKey];
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(h)}:${pad(m)}:${pad(r)}`;
  }

  function formatCountdown() {
    const target = new Date(DATA.EXAM_DATE_ISO).getTime();
    const diffMs = target - Date.now();
    if (diffMs <= 0) return "Іспит вже розпочався або завершився";
    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return `${days} дн ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }

  function renderHeroStats() {
    const mcqDone = Object.keys(state.mcqResults).length;
    const mcqOk = Object.values(state.mcqResults).filter((v) => v === "ok").length;
    const stats = [
      { val: DATA.mcqs.length, lbl: "тестів" },
      { val: DATA.equations.length, lbl: "рівнянь" },
      { val: DATA.notes.length, lbl: "конспектів" },
      { val: `${mcqOk}/${mcqDone || 0}`, lbl: "тестів вірно" }
    ];
    document.getElementById("hero-stats").innerHTML = stats
      .map(
        (s) => `
        <div class="stat-card">
          <div class="stat-val">${esc(s.val)}</div>
          <div class="stat-lbl">${esc(s.lbl)}</div>
        </div>`
      )
      .join("");
  }

  function getActivePlan() {
    const plans = DATA.STUDY_PLANS || [];
    return plans.find((p) => p.id === state.activePlanId) || plans[0] || null;
  }

  function evalStepProgress(step) {
    const m = step.metric || {};
    if (m.type === "equations") {
      const mods = new Set(m.modules || []);
      const minScore = m.minScore || 1;
      const doneCount = DATA.equations.filter(
        (eq) => mods.has(eq.moduleId) && (state.eqResults[eq.id] || 0) >= minScore
      ).length;
      const target = m.target || 1;
      const pct = Math.min(100, Math.round((doneCount / target) * 100));
      return {
        doneCount,
        target,
        pct,
        label: `Рівняння (≥${minScore}/2 б.): ${doneCount}/${target}`,
        autoDone: doneCount >= target
      };
    }
    if (m.type === "mcqs") {
      const mods = new Set(m.modules || []);
      const doneCount = DATA.mcqs.filter(
        (q) => mods.has(q.moduleId) && state.mcqResults[q.id] === "ok"
      ).length;
      const target = m.target || 1;
      const pct = Math.min(100, Math.round((doneCount / target) * 100));
      return {
        doneCount,
        target,
        pct,
        label: `Вірно пройдено тестів: ${doneCount}/${target}`,
        autoDone: doneCount >= target
      };
    }
    if (m.type === "notes") {
      const qSet = new Set(m.questionNums || []);
      const minChecks = m.minChecks || 3;
      const doneCount = DATA.notes.filter((n) => {
        if (!qSet.has(n.questionNum)) return false;
        const cnt = (state.theoryChecks[n.id] || []).filter(Boolean).length;
        return cnt >= minChecks;
      }).length;
      const target = m.target || 1;
      const pct = Math.min(100, Math.round((doneCount / target) * 100));
      return {
        doneCount,
        target,
        pct,
        label: `Конспекти (≥${minChecks}/5): ${doneCount}/${target}`,
        autoDone: doneCount >= target
      };
    }
    if (m.type === "exam") {
      const doneCount = state.examHistory.length;
      const target = m.target || 1;
      const pct = Math.min(100, Math.round((doneCount / target) * 100));
      return {
        doneCount,
        target,
        pct,
        label: `Пробних іспитів: ${doneCount}/${target}`,
        autoDone: doneCount >= target
      };
    }
    if (m.type === "mistakes_clear") {
      const errMcq = Object.values(state.mcqResults).filter((v) => v === "err" || v === "no_why").length;
      const errEq = Object.values(state.eqResults).filter((v) => v < 2).length;
      const totalTried = Object.keys(state.mcqResults).length;
      const remaining = errMcq + errEq;
      const autoDone = totalTried > 0 && remaining === 0;
      return {
        doneCount: autoDone ? 1 : 0,
        target: 1,
        pct: autoDone ? 100 : 0,
        label: totalTried === 0 ? "Ще немає спроб" : remaining === 0 ? "0 помилок до повторення" : `Залишилось помилок: ${remaining}`,
        autoDone
      };
    }
    return { doneCount: 0, target: 1, pct: 0, label: "", autoDone: false };
  }

  function isStepDone(step) {
    if (state.planDone && state.planDone[step.id]) return true;
    return evalStepProgress(step).autoDone;
  }

  function runPlanAction(action) {
    if (!action || !action.tab) return;
    if (action.tab === "tests") {
      testFilter.module = action.moduleId || "all";
      testFilter.status = action.testStatus || "all";
    } else if (action.tab === "formulas") {
      formulaState.module = action.moduleId || "all";
      formulaState.mode = action.eqMode || "drill";
    } else if (action.tab === "topics" && action.questionNum) {
      const mod = DATA.MODULES.find((m) => m.questionNums.includes(action.questionNum));
      if (mod) {
        topicState.moduleId = mod.id;
        topicState.questionNum = action.questionNum;
      }
    } else if (action.tab === "exam" && action.presetId) {
      if (!mockState.ticket || mockState.presetId !== action.presetId) {
        mockState.presetId = action.presetId;
        mockState.ticket = null;
      }
    }
    const targetHash = `#${action.tab}`;
    if (location.hash === targetHash) {
      render();
    } else {
      location.hash = targetHash;
    }
  }

  /* ================= 1. ОГЛЯД ================= */
  function renderOverview() {
    const loadedLabel = DATA.loadedModules.length
      ? `${DATA.loadedModules.length}/6 модулів (${DATA.loadedModules.join(", ")})`
      : "модулі готуються";
    const plan = getActivePlan();
    const doneSteps = plan ? plan.steps.filter((st) => isStepDone(st)).length : 0;
    const nextStep = plan ? plan.steps.find((st) => !isStepDone(st)) : null;

    return `
      <section class="cta-bar">
        <div>
          <div class="cta-title">Активно ${esc(loadedLabel)} · Іспит 18.12 о 16:00</div>
          <div class="cta-desc">${DATA.mcqs.length} тестів (миттєва перевірка), ${DATA.equations.length} рівнянь, ${DATA.notes.length} розгорнутих конспектів та seed-задачі без калькулятора.</div>
        </div>
        <div class="q-actions" style="margin-top:0;">
          <a href="#plan" class="btn btn-primary">План підготовки (80/20)</a>
          <a href="#exam" class="btn">Пробний іспит</a>
        </div>
      </section>

      ${
        plan
          ? `
        <section class="plan-banner">
          <div>
            <span class="badge badge-accent">${esc(plan.title)} · ${doneSteps}/${plan.steps.length} кроків</span>
            <div style="margin-top:5px; font-size:14px;">
              ${
                nextStep
                  ? `<strong>Наступний крок:</strong> ${esc(nextStep.title)} <span class="muted">(${nextStep.minutes} хв · ${esc(nextStep.roi)})</span>`
                  : `<strong>Усі кроки плану завершено!</strong> Можеш пройти контрольний пробник або зачистити «Мої помилки».`
              }
            </div>
          </div>
          <div class="q-actions" style="margin-top:0;">
            ${
              nextStep
                ? `<button class="btn btn-sm btn-primary" data-plan-action="${esc(plan.id)}:${esc(nextStep.id)}">${esc(nextStep.action.label)}</button>`
                : ""
            }
            <a href="#plan" class="btn btn-sm">Змінити стратегію</a>
          </div>
        </section>`
          : ""
      }

      <div class="overview-grid">
        <section class="panel">
          <span class="eyebrow">Таймер до іспиту</span>
          <h2>П’ятниця, 18 грудня, 16:00</h2>
          <div class="countdown-clock" id="exam-countdown-clock">${esc(formatCountdown())}</div>
          <p class="muted" style="margin:0;">Тривалість: <strong>180 хв (3 години)</strong> · Максимум: <strong>20 балів</strong>.</p>
        </section>

        <section class="panel">
          <span class="eyebrow">Правила та формат білета</span>
          <h2>Що дозволено та як оцінюють</h2>
          <ul class="rules-list">
            <li><strong>Лише папір і ручка:</strong> листок із формулами та калькулятор <strong>заборонені</strong>.</li>
            <li><strong>Тестовий блок:</strong> без часткових балів (<code>0</code> або <code>1</code>), іноді потрібне коротке пояснення «чому».</li>
            <li><strong>Блок рівнянь / теорія:</strong> у рівняннях треба позначити <em>усі</em> величини; за розгорнуте теоретичне нараховуються часткові бали.</li>
            <li><strong>Два пресети у пробнику:</strong> Пресет A (<code>Sample_midTerm</code>: 4 тести + 3 рівняння + 2 теор.) та Пресет B (10 тестів + 1 теор.).</li>
          </ul>
        </section>
      </div>

      <h2 style="font-size:1rem; margin-bottom:12px;">6 модулів курсу · 28 екзаменаційних питань</h2>
      <div class="topic-grid">
        ${DATA.MODULES.map((m) => {
          const loaded = isModuleLoaded(m.id);
          const mMcqs = DATA.mcqs.filter((q) => q.moduleId === m.id);
          const mEqs = DATA.equations.filter((e) => e.moduleId === m.id);
          const dots = loaded
            ? mMcqs
                .slice(0, 15)
                .map((q) => {
                  const res = state.mcqResults[q.id];
                  const cls = res === "ok" ? "dot ok" : res ? "dot err" : "dot";
                  return `<span class="${cls}"></span>`;
                })
                .join("")
            : "";
          return `
            <button class="topic-card ${loaded ? "" : "is-planned"}" data-open-module="${esc(m.id)}">
              <div class="topic-head">
                <span class="topic-title">${esc(m.id)}: ${esc(m.title)}</span>
                <span class="topic-lec">${esc(m.short)}</span>
              </div>
              ${dots ? `<div class="dots" aria-hidden="true">${dots}</div>` : ""}
              <div class="topic-meta">
                Питання №${m.questionNums[0]}–${m.questionNums[m.questionNums.length - 1]} ·
                ${loaded ? `${mMcqs.length} тестів · ${mEqs.length} рівнянь` : "буде у Кроці 3"}
              </div>
            </button>`;
        }).join("")}
      </div>
    `;
  }

  /* ================= 1B. ПЛАН ПІДГОТОВКИ ================= */
  function renderPlan() {
    const plans = DATA.STUDY_PLANS || [];
    const active = getActivePlan();
    if (!active) return `<div class="panel muted">Плани підготовки ще не налаштовані.</div>`;

    const stepInfos = active.steps.map((st) => {
      const prog = evalStepProgress(st);
      const done = Boolean(state.planDone[st.id]) || prog.autoDone;
      return { step: st, prog, done };
    });
    const doneCount = stepInfos.filter((x) => x.done).length;
    const totalMin = active.steps.reduce((s, st) => s + st.minutes, 0);
    const remMin = stepInfos.filter((x) => !x.done).reduce((s, x) => s + x.step.minutes, 0);
    const overallPct = active.steps.length ? Math.round((doneCount / active.steps.length) * 100) : 0;

    return `
      <div class="plan-cards-grid">
        ${plans
          .map(
            (p) => `
          <button class="plan-card ${p.id === active.id ? "is-active" : ""}" data-plan-pick="${esc(p.id)}">
            <span class="badge ${p.id === active.id ? "badge-accent" : ""}">${esc(p.badge)}</span>
            <div class="plan-card-title">${esc(p.title)}</div>
            <div class="plan-card-meta">
              <span class="badge mono">${esc(p.time)}</span>
              <span class="badge badge-ok">${esc(p.targetScore)}</span>
              <span class="badge">${esc(p.level)}</span>
            </div>
          </button>`
          )
          .join("")}
      </div>

      <section class="panel">
        <div class="plan-summary">
          <div style="flex:1 1 360px;">
            <span class="eyebrow">${esc(active.badge)} · ${esc(active.level)}</span>
            <h2>${esc(active.title)}</h2>
            <p class="muted" style="margin:6px 0 0;">${esc(active.rationale)}</p>
          </div>
          <div style="min-width:220px;">
            <div class="kpi-num" style="font-size:1.5rem;">${doneCount}/${active.steps.length} <span class="muted" style="font-size:0.85rem;">кроків (${overallPct}%)</span></div>
            <div class="muted mono" style="font-size:12px; margin-top:4px;">Залишилось орієнтовно: ${remMin} хв з ${totalMin} хв</div>
            <div class="plan-progress-track">
              <div class="plan-progress-fill" style="width:${overallPct}%; background:${overallPct === 100 ? "var(--ok)" : "var(--accent)"};"></div>
            </div>
          </div>
        </div>
      </section>

      <div class="q-list">
        ${stepInfos
          .map(
            ({ step, prog, done }, idx) => `
          <article class="plan-step ${done ? "is-done" : ""}">
            <div class="plan-step-head">
              <label class="plan-step-check">
                <input type="checkbox" data-plan-toggle="${esc(step.id)}" ${done ? "checked" : ""} />
                <div>
                  <div class="plan-step-title">${idx + 1}. ${esc(step.title)}</div>
                  <p class="muted" style="margin:4px 0 0; font-size:13.5px;">${esc(step.desc)}</p>
                </div>
              </label>
              <div class="badges" style="align-items:center;">
                <span class="badge mono">${step.minutes} хв</span>
                <span class="badge badge-warn">${esc(step.roi)}</span>
                <button class="btn btn-sm ${done ? "" : "btn-primary"}" data-plan-action="${esc(active.id)}:${esc(step.id)}">${esc(step.action.label)}</button>
                ${
                  step.secondaryAction
                    ? `<button class="btn btn-sm" data-plan-action2="${esc(active.id)}:${esc(step.id)}">${esc(step.secondaryAction.label)}</button>`
                    : ""
                }
              </div>
            </div>

            ${
              step.questionNums?.length
                ? `<div class="plan-q-pills">
                     ${step.questionNums
                       .map((qn) => {
                         const note = DATA.notes.find((n) => n.questionNum === qn);
                         const chkCnt = note ? (state.theoryChecks[note.id] || []).filter(Boolean).length : 0;
                         return `<button class="btn btn-sm ${chkCnt >= 3 ? "btn-ok" : ""}" data-plan-qnum="${qn}">Пит. №${qn}${chkCnt ? ` (${chkCnt}/5)` : ""}</button>`;
                       })
                       .join("")}
                   </div>`
                : ""
            }

            ${
              prog.label
                ? `<div style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin-top:10px; font-size:12px;" class="muted mono">
                     <span>${esc(prog.label)}</span>
                     <span>${prog.pct}%</span>
                   </div>
                   <div class="plan-progress-track" style="margin-top:4px;">
                     <div class="plan-progress-fill" style="width:${prog.pct}%;"></div>
                   </div>`
                : ""
            }
          </article>`
          )
          .join("")}
      </div>
    `;
  }

  /* ================= 2. ТЕСТИ ================= */
  function getFilteredMcqs() {
    let list = DATA.mcqs.filter((q) => {
      if (testFilter.module !== "all" && q.moduleId !== testFilter.module) return false;
      const res = state.mcqResults[q.id];
      if (testFilter.status === "unseen" && res) return false;
      if (testFilter.status === "wrong" && res !== "err" && res !== "no_why") return false;
      return true;
    });
    if (testFilter.orderSalt > 0) {
      list = fisherYates(list, testFilter.orderSalt);
    }
    return list;
  }

  function renderMcqCard(q, idxLabel, selArr, isSub, opts = {}) {
    const order = getShuffledOrder(q);
    const letters = ["А", "Б", "В", "Г", "Д"];
    const resStatus = opts.showSaved ? state.mcqResults[q.id] : null;
    const isCorrectAll =
      isSub &&
      selArr.length === q.correct.length &&
      q.correct.every((c) => selArr.includes(c));

    return `
      <article class="q-card" data-mcq-id="${esc(q.id)}">
        <div class="q-top">
          <div class="badges">
            <span class="badge badge-accent">${esc(q.moduleId)} · Пит. №${q.questionNum}</span>
            <span class="badge">${q.multi ? "Кілька правильних" : "Одна правильна"}</span>
            ${q.needsWhy ? `<span class="badge badge-warn">Вимога «чому»</span>` : ""}
            ${resStatus === "ok" ? `<span class="badge badge-ok">Зараховано</span>` : ""}
            ${resStatus === "err" ? `<span class="badge badge-err">Помилка</span>` : ""}
            ${resStatus === "no_why" ? `<span class="badge badge-warn">Без пояснення</span>` : ""}
          </div>
          <span class="badge">1 бал</span>
        </div>
        <div class="q-title">${idxLabel ? `<strong>${idxLabel}.</strong> ` : ""}${esc(q.prompt)}</div>
        <div class="mcq-options">
          ${order
            .map((origIdx, dispIdx) => {
              const chosen = selArr.includes(origIdx);
              const right = q.correct.includes(origIdx);
              let cls = "mcq-opt";
              if (!isSub && chosen) cls += " selected";
              if (isSub) {
                if (right && chosen) cls += " is-correct";
                else if (!right && chosen) cls += " is-wrong";
                else if (right && !chosen) cls += " is-missed";
              }
              return `
                <button class="${cls}" ${isSub && !opts.allowRetry ? "disabled" : ""}
                        data-mcq-pick="${esc(q.id)}" data-orig-idx="${origIdx}" data-multi="${q.multi ? "1" : "0"}">
                  <span class="opt-key">${letters[dispIdx] || dispIdx + 1})</span>
                  <span>${esc(q.options[origIdx])}</span>
                </button>`;
            })
            .join("")}
        </div>
        ${
          !opts.hideControls
            ? `
          <div class="q-actions">
            ${
              !isSub
                ? q.multi
                  ? `<button class="btn btn-sm btn-primary" data-mcq-check="${esc(q.id)}" ${selArr.length ? "" : "disabled"}>Перевірити обрані</button>`
                  : `<span class="muted" style="font-size:12.5px;">Клік по варіанту одразу показує відповідь</span>`
                : `<button class="btn btn-sm" data-mcq-reset="${esc(q.id)}">Скинути вибір</button>
                   ${
                     q.needsWhy && isCorrectAll
                       ? `<button class="btn btn-sm btn-warn" data-mcq-nowhy="${esc(q.id)}">Відповів без «чому» (в помилки)</button>`
                       : ""
                   }`
            }
          </div>`
            : ""
        }
        ${
          isSub
            ? `
          <div class="key-box">
            <div class="key-label">${isCorrectAll ? "Вірно" : "Розбір відповіді"}</div>
            <p>${esc(q.why)}</p>
            <div class="pitfall"><strong>Типова помилка:</strong> ${esc(q.pitfall)}</div>
            <p class="muted mono" style="font-size:12px; margin-top:8px;">Джерело: ${esc(q.source)}</p>
          </div>`
            : ""
        }
      </article>
    `;
  }

  function renderTests() {
    const list = getFilteredMcqs();
    return `
      <div class="filter-bar">
        <select id="test-mod-filter">
          <option value="all">Усі завантажені модулі</option>
          ${DATA.MODULES.filter((m) => isModuleLoaded(m.id))
            .map((m) => `<option value="${esc(m.id)}" ${testFilter.module === m.id ? "selected" : ""}>${esc(m.id)}: ${esc(m.title)}</option>`)
            .join("")}
        </select>
        <select id="test-status-filter">
          <option value="all" ${testFilter.status === "all" ? "selected" : ""}>Усі тести</option>
          <option value="unseen" ${testFilter.status === "unseen" ? "selected" : ""}>Ще не пройдені</option>
          <option value="wrong" ${testFilter.status === "wrong" ? "selected" : ""}>Лише з помилками</option>
        </select>
        <button class="btn btn-sm" id="test-shuffle-btn">Перемішати порядок і варіанти</button>
        <span class="muted mono" style="font-size:12.5px; margin-left:auto;">Показано: ${list.length}</span>
      </div>
      <div class="q-list">
        ${
          list.length
            ? list
                .map((q, i) =>
                  renderMcqCard(q, i + 1, testSelections[q.id] || [], Boolean(testSubmitted[q.id]), {
                    showSaved: true
                  })
                )
                .join("")
            : `<div class="panel muted">За вибраними фільтрами тестів немає.</div>`
        }
      </div>
    `;
  }

  /* ================= 3. РОЗРАХУНКОВІ ================= */
  function renderCalc() {
    const gens = GEN.GENERATORS;
    if (!gens.length) return `<div class="panel muted">Генератори ще не додані.</div>`;
    const item = GEN.generateById(calcState.genId, calcState.seed) || gens[0].generate(calcState.seed);
    const key = `${item.id}:${item.seed}`;
    const saved = state.calcResults[key];

    return `
      <div class="filter-bar">
        <select id="calc-gen-select">
          ${gens
            .map((g) => `<option value="${esc(g.id)}" ${g.id === item.id ? "selected" : ""}>${esc(g.moduleId)} · ${esc(g.title)}</option>`)
            .join("")}
        </select>
        <div class="seed-controls">
          <span class="muted mono" style="font-size:12.5px;">seed:</span>
          <button class="btn btn-sm" id="seed-prev" aria-label="Попередній seed">←</button>
          <input type="number" id="seed-input" min="1" max="99999" value="${item.seed}" />
          <button class="btn btn-sm" id="seed-next" aria-label="Наступний seed">→</button>
          <button class="btn btn-sm" id="seed-rand">Випадковий</button>
        </div>
        <span class="badge badge-ok" style="margin-left:auto;">Верифіковано СІ</span>
      </div>

      <article class="q-card">
        <div class="q-top">
          <div class="badges">
            <span class="badge badge-accent">${esc(item.moduleId)} · Пит. №${item.questionNum}</span>
            <span class="badge">Ручний рахунок без калькулятора</span>
            <span class="badge mono">seed #${item.seed}</span>
            ${saved === "ok" ? `<span class="badge badge-ok">Розв'язано</span>` : ""}
            ${saved === "err" ? `<span class="badge badge-err">Потребує уваги</span>` : ""}
          </div>
        </div>
        <div class="q-title">${esc(item.prompt)}</div>
        <textarea class="answer-area" id="calc-draft" placeholder="Чернетка розрахунку і розмірностей (як на папері)...">${esc(calcState.draft)}</textarea>
        <div class="q-actions">
          <button class="btn btn-primary" id="calc-reveal-btn">${calcState.revealed ? "Сховати розв'язок" : "Показати розв'язок і перевірку СІ"}</button>
        </div>
        ${
          calcState.revealed
            ? `
          <div class="key-box">
            <div class="key-label">Відповідь</div>
            <p><strong>${esc(item.answerText)}</strong></p>
            <div class="key-label">Покроковий розв'язок</div>
            <ol class="rules-list">
              ${item.steps.map((s) => `<li>${esc(s)}</li>`).join("")}
            </ol>
            <div class="key-label">Перевірка розмірностей (СІ)</div>
            <p>${esc(item.dimCheck)}</p>
            <div class="pitfall"><strong>Типова помилка:</strong> ${esc(item.pitfall)}</div>
            <div class="grade-row">
              <button class="btn btn-sm btn-ok" data-calc-grade="ok" data-calc-key="${esc(key)}">Розв'язав правильно</button>
              <button class="btn btn-sm btn-err" data-calc-grade="err" data-calc-key="${esc(key)}">Помилився (в помилки)</button>
            </div>
          </div>`
            : ""
        }
      </article>
    `;
  }

  /* ================= 4. ФОРМУЛИ І МЕТОДИ ================= */
  function renderEquationSymbols(eq) {
    return `
      <table class="sym-table">
        <thead>
          <tr><th>Позначення</th><th>Фізичний зміст</th><th>Одиниця СІ</th></tr>
        </thead>
        <tbody>
          ${eq.symbols
            .map(
              (s) => `
            <tr>
              <td class="mono">$${esc(s.sym)}$</td>
              <td>${esc(s.meaning)}</td>
              <td class="mono">${esc(s.unit)}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;
  }

  function renderFormulas() {
    const eqs = DATA.equations.filter((e) => formulaState.module === "all" || e.moduleId === formulaState.module);
    const isDrill = formulaState.mode === "drill";

    return `
      <div class="filter-bar">
        <select id="eq-mod-filter">
          <option value="all">Усі завантажені модулі</option>
          ${DATA.MODULES.filter((m) => isModuleLoaded(m.id))
            .map((m) => `<option value="${esc(m.id)}" ${formulaState.module === m.id ? "selected" : ""}>${esc(m.id)}: ${esc(m.title)}</option>`)
            .join("")}
        </select>
        <button class="btn btn-sm ${!isDrill ? "is-active" : ""}" data-eq-mode="ref">Довідник формул</button>
        <button class="btn btn-sm ${isDrill ? "is-active" : ""}" data-eq-mode="drill">Тренажер «Блок рівнянь» (2 б.)</button>
        <span class="muted mono" style="font-size:12.5px; margin-left:auto;">Рівнянь: ${eqs.length}</span>
      </div>

      <div class="q-list">
        ${eqs
          .map((eq) => {
            const isOpen = !isDrill || Boolean(formulaState.revealed[eq.id]);
            const savedScore = state.eqResults[eq.id];
            return `
              <article class="q-card">
                <div class="q-top">
                  <div class="badges">
                    <span class="badge badge-accent">${esc(eq.moduleId)} · Пит. №${eq.questionNum}</span>
                    <span class="badge">${esc(eq.title)}</span>
                    ${
                      savedScore === 2
                        ? `<span class="badge badge-ok">2/2 б.</span>`
                        : savedScore === 1
                          ? `<span class="badge badge-warn">1/2 б.</span>`
                          : savedScore === 0
                            ? `<span class="badge badge-err">0/2 б.</span>`
                            : ""
                    }
                  </div>
                  <span class="badge">${esc(eq.source)}</span>
                </div>
                <div class="q-title">${esc(eq.prompt)}</div>
                ${
                  isDrill && !isOpen
                    ? `<textarea class="answer-area" placeholder="Запишіть рівняння й розшифровку кожної величини на чернетці..."></textarea>
                       <div class="q-actions">
                         <button class="btn btn-sm btn-primary" data-eq-reveal="${esc(eq.id)}">Показати формулу й позначення</button>
                       </div>`
                    : `<div class="formula-display">$$${esc(eq.formula)}$$</div>
                       ${renderEquationSymbols(eq)}
                       <div class="pitfall"><strong>Типова помилка:</strong> ${esc(eq.pitfall)}</div>
                       ${
                         isDrill
                           ? `<div class="grade-row">
                                <button class="btn btn-sm btn-ok" data-eq-grade="2" data-eq-id="${esc(eq.id)}">Все точно (+2 б.)</button>
                                <button class="btn btn-sm btn-warn" data-eq-grade="1" data-eq-id="${esc(eq.id)}">Забув частину позначень (+1 б.)</button>
                                <button class="btn btn-sm btn-err" data-eq-grade="0" data-eq-id="${esc(eq.id)}">Не згадав (0 б.)</button>
                              </div>`
                           : ""
                       }`
                }
              </article>`;
          })
          .join("")}
      </div>
    `;
  }

  /* ================= 5. ТЕМИ / КОНСПЕКТИ ================= */
  function renderTopics() {
    const mod = getModule(topicState.moduleId) || DATA.MODULES[0];
    if (!mod.questionNums.includes(topicState.questionNum)) {
      topicState.questionNum = mod.questionNums[0];
    }
    const qMeta = mod.questions.find((q) => q.num === topicState.questionNum) || mod.questions[0];
    const note = DATA.notes.find((n) => n.questionNum === qMeta.num);
    const checks = note ? state.theoryChecks[note.id] || note.checklist.map(() => false) : [];
    const checkedCount = checks.filter(Boolean).length;

    return `
      <div class="note-pills">
        ${DATA.MODULES.map(
          (m) => `
          <button class="btn btn-sm ${m.id === mod.id ? "is-active" : ""}" data-topic-mod="${esc(m.id)}">
            ${esc(m.id)} (${m.questionNums[0]}–${m.questionNums[m.questionNums.length - 1]})${isModuleLoaded(m.id) ? "" : " · скоро"}
          </button>`
        ).join("")}
      </div>

      <div class="panel">
        <div class="q-top">
          <div>
            <span class="eyebrow">${esc(mod.short)} · ${esc(mod.lecture)} (${mod.slides} сл.)</span>
            <h2>${esc(mod.title)}</h2>
          </div>
        </div>
        <div class="note-pills" style="margin-top:12px; margin-bottom:0;">
          ${mod.questions
            .map(
              (q) => `
            <button class="btn btn-sm ${q.num === qMeta.num ? "btn-primary" : ""}" data-topic-q="${q.num}">
              Пит. №${q.num}
            </button>`
            )
            .join("")}
        </div>
      </div>

      ${
        note
          ? `
        <div class="note-layout">
          <article class="panel prose-block">
            <div class="q-top">
              <div class="badges">
                <span class="badge badge-accent">Питання №${note.questionNum}</span>
                <span class="badge">${esc(note.source)}</span>
              </div>
              <span class="badge ${checkedCount === 5 ? "badge-ok" : "badge-warn"}">Готовність: ${checkedCount}/5</span>
            </div>
            <h2>${esc(note.title)}</h2>
            <p style="margin-top:8px;">${esc(note.summary)}</p>

            ${note.sections
              .map(
                (s) => `
              <div class="note-section">
                <h3>${esc(s.heading)}</h3>
                <ul>
                  ${s.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}
                </ul>
              </div>`
              )
              .join("")}

            ${
              note.derivation?.length
                ? `
              <div class="note-section">
                <h3>Покрокове виведення (на повний бал)</h3>
                <ol class="rules-list">
                  ${note.derivation.map((step) => `<li>${esc(step)}</li>`).join("")}
                </ol>
              </div>`
                : ""
            }

            ${
              note.examSubQuestions?.length
                ? `
              <div class="note-section">
                <h3>Що ще можуть уточнити в білеті</h3>
                <ul>
                  ${note.examSubQuestions.map((sq) => `<li>${esc(sq)}</li>`).join("")}
                </ul>
              </div>`
                : ""
            }
          </article>

          <aside class="panel note-side">
            <h3 style="font-size:0.95rem; margin-bottom:10px;">Ключові формули, рисунок і чекліст</h3>
            ${note.keyFormulas
              .map(
                (f) => `
              <div style="margin-bottom:8px;">
                <span class="muted" style="font-size:12.5px;">${esc(f.label)}:</span>
                <div class="formula-display">$$${esc(f.tex)}$$</div>
              </div>`
              )
              .join("")}

            ${
              note.diagramHint
                ? `
              <div class="note-section">
                <h3>Що намалювати на іспиті</h3>
                <div class="diagram-box">${esc(note.diagramHint)}</div>
              </div>`
                : ""
            }

            <div class="note-section">
              <h3>Типові пастки</h3>
              ${note.pitfalls.map((p) => `<div class="pitfall">${esc(p)}</div>`).join("")}
            </div>

            <div class="note-section">
              <h3>Чекліст на 5 балів</h3>
              <div class="checklist">
                ${note.checklist
                  .map(
                    (item, i) => `
                  <label class="check-item">
                    <input type="checkbox" data-note-check="${esc(note.id)}" data-check-idx="${i}" ${checks[i] ? "checked" : ""} />
                    <span>${esc(item)}</span>
                  </label>`
                  )
                  .join("")}
              </div>
            </div>
          </aside>
        </div>`
          : `
        <article class="panel prose-block">
          <span class="badge badge-warn">Готується у Кроці 3</span>
          <h2 style="margin-top:10px;">Пит. №${qMeta.num}. ${esc(qMeta.title)}</h2>
          <p class="muted" style="margin-top:8px;">
            Цей модуль готується за слайдами <code>${esc(mod.lecture)}</code> і буде доступний після наступної порції оновлення.
          </p>
        </article>`
      }
    `;
  }

  /* ================= 6. ПРОБНИЙ ІСПИТ ================= */
  function generateMockTicket(presetId) {
    const preset = DATA.PRESETS[presetId] || DATA.PRESETS.A;
    const salt = (Date.now() & 0xffffff) >>> 0;
    const mcqs = fisherYates(DATA.mcqs, salt ^ 0x1111).slice(0, preset.mcqCount);
    const equations = fisherYates(DATA.equations, salt ^ 0x2222).slice(0, preset.eqCount);
    const theories = fisherYates(DATA.notes, salt ^ 0x3333).slice(0, preset.theoryCount);

    mockState.presetId = preset.id;
    mockState.ticket = { preset, mcqs, equations, theories };
    mockState.mcqSelected = {};
    mockState.eqRevealed = {};
    mockState.eqScores = {};
    mockState.theoryRevealed = {};
    mockState.theoryChecks = {};
    mockState.submitted = false;
    mockState.timerSec = DATA.EXAM_DURATION_MIN * 60;
    mockState.timerRunning = false;
    stopMockTimer();
  }

  function computeMockScore() {
    if (!mockState.ticket) return { mcq: 0, eq: 0, theory: 0, total: 0, max: 20 };
    const { preset, mcqs, equations, theories } = mockState.ticket;
    let mcq = 0;
    mcqs.forEach((q, idx) => {
      const sel = mockState.mcqSelected[idx] || [];
      if (sel.length === q.correct.length && q.correct.every((c) => sel.includes(c))) {
        mcq += preset.mcqPts;
      }
    });
    let eq = 0;
    equations.forEach((_, idx) => {
      eq += Number(mockState.eqScores[idx] || 0);
    });
    let theory = 0;
    const perCheck = preset.theoryPts / 5;
    theories.forEach((_, idx) => {
      const checks = mockState.theoryChecks[idx] || [];
      theory += checks.filter(Boolean).length * perCheck;
    });
    const max =
      mcqs.length * preset.mcqPts +
      equations.length * preset.eqPts +
      theories.length * preset.theoryPts;
    return { mcq, eq, theory, total: mcq + eq + theory, max };
  }

  function renderExam() {
    const preset = DATA.PRESETS[mockState.presetId] || DATA.PRESETS.A;
    if (!mockState.ticket) {
      return `
        <div class="panel">
          <span class="eyebrow">Реалістична симуляція білета · 180 хв</span>
          <h2>Пробний іспит</h2>
          <p class="muted" style="margin-top:8px;">Оберіть формат білета (обидва на 20 балів). Поки завантажено пілотний модуль M1, питання формуються з його банку.</p>
          <div class="overview-grid" style="margin-top:14px;">
            ${Object.values(DATA.PRESETS)
              .map(
                (p) => `
              <button class="topic-card ${mockState.presetId === p.id ? "is-active" : ""}"
                      style="${mockState.presetId === p.id ? "border-color: var(--accent);" : ""}"
                      data-preset-pick="${esc(p.id)}">
                <div class="topic-head">
                  <span class="topic-title">Пресет ${esc(p.id)}: ${esc(p.name)}</span>
                  <span class="badge badge-accent">20 б.</span>
                </div>
                <div class="topic-meta">${esc(p.desc)}</div>
              </button>`
              )
              .join("")}
          </div>
          <button class="btn btn-primary" id="mock-start-btn">Згенерувати білет (${esc(preset.id)})</button>
        </div>
      `;
    }

    const t = mockState.ticket;
    const score = computeMockScore();

    return `
      <div class="filter-bar">
        <span class="badge badge-accent">Пресет ${esc(t.preset.id)}</span>
        <span class="muted" style="font-size:13.5px;">${esc(t.preset.desc)}</span>
        <button class="btn btn-sm" id="mock-new-btn" style="margin-left:auto;">Новий білет</button>
      </div>

      <div class="practice-layout">
        <div class="q-list">
          <section class="panel">
            <h2>Частина 1 · Тестовий блок (${t.mcqs.length} × ${t.preset.mcqPts} б.)</h2>
            <p class="muted" style="margin:4px 0 12px;">Без часткових балів. У тестах із кількома варіантами треба обрати всі правильні.</p>
            <div class="q-list">
              ${t.mcqs
                .map((q, idx) =>
                  renderMcqCard(q, idx + 1, mockState.mcqSelected[idx] || [], mockState.submitted, {
                    hideControls: true,
                    mockIdx: idx
                  })
                )
                .join("")}
            </div>
          </section>

          ${
            t.equations.length
              ? `
            <section class="panel">
              <h2>Частина 2 · Блок рівнянь (${t.equations.length} × ${t.preset.eqPts} б.)</h2>
              <p class="muted" style="margin:4px 0 12px;">Запишіть на папері формулу та позначення всіх фізичних величин із одиницями СІ.</p>
              <div class="q-list">
                ${t.equations
                  .map((eq, idx) => {
                    const rev = Boolean(mockState.eqRevealed[idx]);
                    const sc = mockState.eqScores[idx];
                    return `
                      <div class="q-card">
                        <div class="q-top">
                          <span class="badge badge-accent">Рівняння ${idx + 1}</span>
                          <span class="badge">${sc !== undefined ? `${sc}/2 б.` : "2 бали"}</span>
                        </div>
                        <div class="q-title">${esc(eq.prompt)}</div>
                        ${
                          !rev
                            ? `<button class="btn btn-sm btn-primary" data-mock-eq-rev="${idx}">Звірити з еталоном</button>`
                            : `<div class="formula-display">$$${esc(eq.formula)}$$</div>
                               ${renderEquationSymbols(eq)}
                               <div class="grade-row">
                                 <button class="btn btn-sm btn-ok ${sc === 2 ? "is-active" : ""}" data-mock-eq-score="${idx}" data-val="2">2 б. (формула + всі позначення)</button>
                                 <button class="btn btn-sm btn-warn ${sc === 1 ? "is-active" : ""}" data-mock-eq-score="${idx}" data-val="1">1 б. (частково)</button>
                                 <button class="btn btn-sm btn-err ${sc === 0 ? "is-active" : ""}" data-mock-eq-score="${idx}" data-val="0">0 б.</button>
                               </div>`
                        }
                      </div>`;
                  })
                  .join("")}
              </div>
            </section>`
              : ""
          }

          <section class="panel">
            <h2>Частина ${t.equations.length ? "3" : "2"} · Розгорнуті теоретичні питання (${t.theories.length} × ${t.preset.theoryPts} б.)</h2>
            <p class="muted" style="margin:4px 0 12px;">Розпишіть відповідь на папері, потім відкрийте чекліст і виставте частковий бал.</p>
            <div class="q-list">
              ${t.theories
                .map((note, idx) => {
                  const rev = Boolean(mockState.theoryRevealed[idx]);
                  const checks = mockState.theoryChecks[idx] || note.checklist.map(() => false);
                  const ptsEach = t.preset.theoryPts / 5;
                  const pts = checks.filter(Boolean).length * ptsEach;
                  return `
                    <div class="q-card">
                      <div class="q-top">
                        <span class="badge badge-accent">Пит. №${note.questionNum}</span>
                        <span class="badge">${pts}/${t.preset.theoryPts} б.</span>
                      </div>
                      <div class="q-title">${esc(note.title)}</div>
                      ${
                        !rev
                          ? `<button class="btn btn-sm btn-primary" data-mock-th-rev="${idx}">Відкрити ключ і чекліст</button>`
                          : `<div class="key-box">
                               <p>${esc(note.summary)}</p>
                               ${note.keyFormulas.map((f) => `<div class="formula-display">$$${esc(f.tex)}$$</div>`).join("")}
                               ${
                                 note.derivation?.length
                                   ? `<div class="key-label">Ключове виведення</div><ol class="rules-list">${note.derivation.map((st) => `<li>${esc(st)}</li>`).join("")}</ol>`
                                   : ""
                               }
                               ${
                                 note.diagramHint
                                   ? `<div class="diagram-box"><strong>Рисунок / схема:</strong> ${esc(note.diagramHint)}</div>`
                                   : ""
                               }
                               <div class="key-label">Самооцінка (+${ptsEach} б. за пункт)</div>
                               <div class="checklist">
                                 ${note.checklist
                                   .map(
                                     (c, ci) => `
                                   <label class="check-item">
                                     <input type="checkbox" data-mock-th-chk="${idx}" data-ci="${ci}" ${checks[ci] ? "checked" : ""} />
                                     <span>${esc(c)}</span>
                                   </label>`
                                   )
                                   .join("")}
                               </div>
                             </div>`
                      }
                    </div>`;
                })
                .join("")}
            </div>
          </section>
        </div>

        <aside class="score-sidebar">
          <span class="eyebrow">Таймер іспиту</span>
          <div class="score-big" id="mock-timer-val">${esc(formatDuration(mockState.timerSec))}</div>
          <div class="q-actions" style="margin-top:6px; margin-bottom:14px;">
            <button class="btn btn-sm btn-primary" id="mock-timer-toggle">${mockState.timerRunning ? "Пауза" : "Старт"}</button>
            <button class="btn btn-sm" id="mock-timer-reset">Скинути</button>
          </div>
          <span class="eyebrow">Поточний бал</span>
          <div class="score-big">${score.total} <span class="muted" style="font-size:0.9rem;">/ ${score.max}</span></div>
          <p class="muted mono" style="font-size:12px; margin:4px 0 12px;">
            Тести: ${mockState.submitted ? score.mcq : "?"}/${t.mcqs.length * t.preset.mcqPts}<br/>
            ${t.equations.length ? `Рівняння: ${score.eq}/${t.equations.length * t.preset.eqPts}<br/>` : ""}
            Теорія: ${score.theory}/${t.theories.length * t.preset.theoryPts}
          </p>
          ${
            !mockState.submitted
              ? `<button class="btn btn-primary" style="width:100%;" id="mock-submit-btn">Завершити та зберегти</button>`
              : `<div class="badge badge-ok" style="width:100%; text-align:center; padding:6px;">Спробу збережено!</div>`
          }
        </aside>
      </div>
    `;
  }

  /* ================= 7. МОЇ ПОМИЛКИ ================= */
  function renderMistakes() {
    const mcqEntries = Object.entries(state.mcqResults);
    const mcqOk = mcqEntries.filter(([, v]) => v === "ok").length;
    const missedMcqs = mcqEntries
      .filter(([, v]) => v === "err" || v === "no_why")
      .map(([id, v]) => ({ status: v, item: DATA.mcqs.find((q) => q.id === id) }))
      .filter((x) => x.item);

    const missedEqs = Object.entries(state.eqResults)
      .filter(([, score]) => score < 2)
      .map(([id, score]) => ({ score, item: DATA.equations.find((e) => e.id === id) }))
      .filter((x) => x.item);

    const missedCalc = Object.entries(state.calcResults)
      .filter(([, v]) => v === "err")
      .map(([key]) => {
        const [genId, seed] = key.split(":");
        const g = GEN.GENERATORS.find((x) => x.id === genId);
        return { key, genId, seed, title: g ? g.title : genId };
      });

    const acc = mcqEntries.length ? Math.round((mcqOk / mcqEntries.length) * 100) : 0;
    const loadedMods = DATA.MODULES.filter((m) => isModuleLoaded(m.id));
    const weakOtherCount = missedEqs.length + missedCalc.length;

    return `
      <div class="mistakes-header">
        <h2>Мої помилки</h2>
        <span class="badge badge-ok">Прогрес зберігається лише в цьому браузері.</span>
      </div>

      <div class="metrics-4">
        <div>
          <div class="kpi-num">${mcqEntries.length}</div>
          <div class="kpi-lbl">різних тестів пройдено</div>
        </div>
        <div>
          <div class="kpi-num">${acc}%</div>
          <div class="kpi-lbl">правильних відповідей</div>
        </div>
        <div>
          <div class="kpi-num">${missedMcqs.length}</div>
          <div class="kpi-lbl">тестів з помилкою</div>
        </div>
        <div>
          <div class="kpi-num">${weakOtherCount}</div>
          <div class="kpi-lbl">слабких рівнянь / задач</div>
        </div>
      </div>

      <div class="mistakes-grid">
        <div class="mistakes-col">
          <h3>Тести за модулями</h3>
          ${loadedMods
            .map((m) => {
              const modMcqs = DATA.mcqs.filter((q) => q.moduleId === m.id);
              const total = modMcqs.length;
              const errCount = modMcqs.filter((q) => {
                const r = state.mcqResults[q.id];
                return r === "err" || r === "no_why";
              }).length;
              const errPct = total ? Math.round((errCount / total) * 100) : 0;
              return `
                <div class="mod-stat-row">
                  <div class="mod-stat-head">
                    <button class="mod-link" data-mistakes-mod="${esc(m.id)}">${esc(m.short)}. ${esc(m.title)}</button>
                    <span class="muted mono" style="font-size:12px;">${errCount} помил. / ${total}</span>
                  </div>
                  <div class="mod-bar-track">
                    <div class="mod-bar-err" style="width:${errPct}%;"></div>
                  </div>
                </div>`;
            })
            .join("")}
          ${
            missedMcqs.length
              ? `<div style="margin-top:14px;">
                   <button class="btn btn-primary" id="mistakes-drill-tests">Повторити помилкові тести (${missedMcqs.length})</button>
                 </div>`
              : ""
          }
        </div>

        <div class="mistakes-col">
          <h3>Рівняння і задачі, де помилялися</h3>
          ${
            weakOtherCount
              ? `<div class="panel" style="margin-bottom:12px;">
                   ${missedEqs
                     .map(
                       ({ score, item }) => `
                     <div class="err-row">
                       <div>
                         <span class="badge badge-warn">${score}/2 б.</span>
                         <strong style="margin-left:6px;">${esc(item.title)}</strong>
                       </div>
                       <button class="btn btn-sm" data-mistakes-eq="${esc(item.moduleId)}">Повторити</button>
                     </div>`
                     )
                     .join("")}
                   ${missedCalc
                     .map(
                       (c) => `
                     <div class="err-row">
                       <div>
                         <span class="badge badge-err">seed #${esc(c.seed)}</span>
                         <strong style="margin-left:6px;">${esc(c.title)}</strong>
                       </div>
                       <button class="btn btn-sm" data-mistakes-calc="${esc(c.genId)}" data-seed="${esc(c.seed)}">Відкрити</button>
                     </div>`
                     )
                     .join("")}
                 </div>`
              : `<div class="empty-dashed">Немає позначених помилок.</div>`
          }
          <button class="btn btn-warn" id="reset-progress-btn">Скинути весь прогрес</button>
        </div>
      </div>

      <div class="mistakes-grid" style="margin-bottom:0;">
        <section class="panel" style="margin-bottom:0;">
          <h2>Історія пробних іспитів</h2>
          ${
            state.examHistory.length
              ? state.examHistory
                  .map(
                    (h) => `
                <div class="err-row">
                  <span class="mono">${esc(h.date)} · Пресет ${esc(h.presetId)}</span>
                  <span class="badge badge-accent">${h.total} / ${h.max} б.</span>
                </div>`
                  )
                  .join("")
              : `<p class="muted" style="margin:0;">Спроб пробного іспиту ще не було.</p>`
          }
        </section>

        <section class="panel" style="margin-bottom:0;">
          <h2>Мої нотатки про типові пастки</h2>
          <form class="note-form" id="note-form">
            <input type="text" id="note-input" placeholder="Запиши формулу або пастку, щоб не забути..." required />
            <button type="submit" class="btn btn-primary">+ Нотатка</button>
          </form>
          ${state.notes
            .map(
              (n, i) => `
            <div class="note-item">
              <span>${esc(n)}</span>
              <button class="btn btn-sm" data-del-note="${i}">Видалити</button>
            </div>`
            )
            .join("")}
        </section>
      </div>
    `;
  }

  /* ================= TIMERS & EVENTS ================= */
  function stopCountdown() {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
  }

  function startCountdownIfVisible() {
    stopCountdown();
    const el = document.getElementById("exam-countdown-clock");
    if (!el) return;
    countdownInterval = setInterval(() => {
      const target = document.getElementById("exam-countdown-clock");
      if (!target) {
        stopCountdown();
        return;
      }
      target.textContent = formatCountdown();
    }, 1000);
  }

  function stopMockTimer() {
    if (mockInterval) {
      clearInterval(mockInterval);
      mockInterval = null;
    }
  }

  function syncMockTimer() {
    stopMockTimer();
    if (!mockState.timerRunning) return;
    mockInterval = setInterval(() => {
      if (!mockState.timerRunning) {
        stopMockTimer();
        return;
      }
      if (mockState.timerSec > 0) {
        mockState.timerSec -= 1;
      } else {
        mockState.timerRunning = false;
        stopMockTimer();
      }
      const el = document.getElementById("mock-timer-val");
      if (el) el.textContent = formatDuration(mockState.timerSec);
    }, 1000);
  }

  function bindEvents() {
    const app = document.getElementById("app");

    // Overview module cards
    app.querySelectorAll("[data-open-module]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = getModule(btn.dataset.openModule);
        if (mod) {
          topicState.moduleId = mod.id;
          topicState.questionNum = mod.questionNums[0];
          location.hash = "#topics";
        }
      });
    });

    // Plan tab & Overview banner actions
    app.querySelectorAll("[data-plan-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activePlanId = btn.dataset.planPick;
        saveState();
        render();
      });
    });
    app.querySelectorAll("[data-plan-toggle]").forEach((chk) => {
      chk.addEventListener("change", () => {
        state.planDone[chk.dataset.planToggle] = chk.checked;
        saveState();
        render();
      });
    });
    app.querySelectorAll("[data-plan-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [planId, stepId] = btn.dataset.planAction.split(":");
        const plan = (DATA.STUDY_PLANS || []).find((p) => p.id === planId);
        const step = plan?.steps.find((s) => s.id === stepId);
        if (step?.action) runPlanAction(step.action);
      });
    });
    app.querySelectorAll("[data-plan-action2]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [planId, stepId] = btn.dataset.planAction2.split(":");
        const plan = (DATA.STUDY_PLANS || []).find((p) => p.id === planId);
        const step = plan?.steps.find((s) => s.id === stepId);
        if (step?.secondaryAction) runPlanAction(step.secondaryAction);
      });
    });
    app.querySelectorAll("[data-plan-qnum]").forEach((btn) => {
      btn.addEventListener("click", () => {
        runPlanAction({ tab: "topics", questionNum: Number(btn.dataset.planQnum) });
      });
    });

    // Tests filters
    document.getElementById("test-mod-filter")?.addEventListener("change", (e) => {
      testFilter.module = e.target.value;
      render();
    });
    document.getElementById("test-status-filter")?.addEventListener("change", (e) => {
      testFilter.status = e.target.value;
      render();
    });
    document.getElementById("test-shuffle-btn")?.addEventListener("click", () => {
      testFilter.orderSalt = ((Date.now() & 0xfffffff) >>> 0) || 1;
      render();
    });

    // MCQ option picking (both #tests and #exam)
    app.querySelectorAll("[data-mcq-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest("[data-mcq-id]");
        const id = btn.dataset.mcqPick;
        const origIdx = Number(btn.dataset.origIdx);
        const isMulti = btn.dataset.multi === "1";

        if (activeTabFromHash() === "exam" && mockState.ticket && !mockState.submitted) {
          const allCards = Array.from(app.querySelectorAll(".q-list [data-mcq-id]"));
          const mockIdx = allCards.indexOf(card);
          if (mockIdx >= 0) {
            const cur = mockState.mcqSelected[mockIdx] || [];
            if (isMulti) {
              mockState.mcqSelected[mockIdx] = cur.includes(origIdx)
                ? cur.filter((x) => x !== origIdx)
                : [...cur, origIdx];
            } else {
              mockState.mcqSelected[mockIdx] = [origIdx];
            }
            render();
          }
          return;
        }

        const cur = testSelections[id] || [];
        if (isMulti) {
          testSelections[id] = cur.includes(origIdx) ? cur.filter((x) => x !== origIdx) : [...cur, origIdx];
        } else {
          const q = DATA.mcqs.find((x) => x.id === id);
          testSelections[id] = [origIdx];
          if (q) {
            const ok = q.correct.length === 1 && q.correct[0] === origIdx;
            testSubmitted[id] = true;
            state.mcqResults[id] = ok ? "ok" : "err";
            saveState();
          }
        }
        render();
      });
    });

    app.querySelectorAll("[data-mcq-check]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.mcqCheck;
        const q = DATA.mcqs.find((x) => x.id === id);
        const sel = testSelections[id] || [];
        if (!q || !sel.length) return;
        const ok = sel.length === q.correct.length && q.correct.every((c) => sel.includes(c));
        testSubmitted[id] = true;
        state.mcqResults[id] = ok ? "ok" : "err";
        saveState();
        render();
      });
    });

    app.querySelectorAll("[data-mcq-reset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.mcqReset;
        delete testSubmitted[id];
        delete testSelections[id];
        render();
      });
    });

    app.querySelectorAll("[data-mcq-nowhy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.mcqResults[btn.dataset.mcqNowhy] = "no_why";
        saveState();
        render();
      });
    });

    // Calc tab
    document.getElementById("calc-gen-select")?.addEventListener("change", (e) => {
      calcState.genId = e.target.value;
      calcState.revealed = false;
      calcState.draft = "";
      render();
    });
    document.getElementById("seed-input")?.addEventListener("change", (e) => {
      calcState.seed = Math.max(1, Math.floor(Number(e.target.value) || 1));
      calcState.revealed = false;
      render();
    });
    document.getElementById("seed-prev")?.addEventListener("click", () => {
      calcState.seed = Math.max(1, calcState.seed - 1);
      calcState.revealed = false;
      render();
    });
    document.getElementById("seed-next")?.addEventListener("click", () => {
      calcState.seed += 1;
      calcState.revealed = false;
      render();
    });
    document.getElementById("seed-rand")?.addEventListener("click", () => {
      calcState.seed = Math.floor(Math.random() * 900) + 1;
      calcState.revealed = false;
      render();
    });
    document.getElementById("calc-draft")?.addEventListener("input", (e) => {
      calcState.draft = e.target.value;
    });
    document.getElementById("calc-reveal-btn")?.addEventListener("click", () => {
      calcState.revealed = !calcState.revealed;
      render();
    });
    app.querySelectorAll("[data-calc-grade]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.calcResults[btn.dataset.calcKey] = btn.dataset.calcGrade;
        saveState();
        render();
      });
    });

    // Formulas tab
    document.getElementById("eq-mod-filter")?.addEventListener("change", (e) => {
      formulaState.module = e.target.value;
      render();
    });
    app.querySelectorAll("[data-eq-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        formulaState.mode = btn.dataset.eqMode;
        render();
      });
    });
    app.querySelectorAll("[data-eq-reveal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        formulaState.revealed[btn.dataset.eqReveal] = true;
        render();
      });
    });
    app.querySelectorAll("[data-eq-grade]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.eqResults[btn.dataset.eqId] = Number(btn.dataset.eqGrade);
        saveState();
        render();
      });
    });

    // Topics / Conspects tab
    app.querySelectorAll("[data-topic-mod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = getModule(btn.dataset.topicMod);
        if (mod) {
          topicState.moduleId = mod.id;
          topicState.questionNum = mod.questionNums[0];
          render();
        }
      });
    });
    app.querySelectorAll("[data-topic-q]").forEach((btn) => {
      btn.addEventListener("click", () => {
        topicState.questionNum = Number(btn.dataset.topicQ);
        render();
      });
    });
    app.querySelectorAll("[data-note-check]").forEach((chk) => {
      chk.addEventListener("change", () => {
        const noteId = chk.dataset.noteCheck;
        const ci = Number(chk.dataset.checkIdx);
        const note = DATA.notes.find((n) => n.id === noteId);
        if (!note) return;
        const arr = state.theoryChecks[noteId] || note.checklist.map(() => false);
        arr[ci] = chk.checked;
        state.theoryChecks[noteId] = arr;
        saveState();
        render();
      });
    });

    // Mock exam tab
    app.querySelectorAll("[data-preset-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mockState.presetId = btn.dataset.presetPick;
        render();
      });
    });
    document.getElementById("mock-start-btn")?.addEventListener("click", () => {
      generateMockTicket(mockState.presetId);
      render();
    });
    document.getElementById("mock-new-btn")?.addEventListener("click", () => {
      mockState.ticket = null;
      stopMockTimer();
      render();
    });
    document.getElementById("mock-timer-toggle")?.addEventListener("click", () => {
      mockState.timerRunning = !mockState.timerRunning;
      syncMockTimer();
      render();
    });
    document.getElementById("mock-timer-reset")?.addEventListener("click", () => {
      mockState.timerRunning = false;
      mockState.timerSec = DATA.EXAM_DURATION_MIN * 60;
      stopMockTimer();
      render();
    });
    app.querySelectorAll("[data-mock-eq-rev]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mockState.eqRevealed[Number(btn.dataset.mockEqRev)] = true;
        render();
      });
    });
    app.querySelectorAll("[data-mock-eq-score]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mockState.eqScores[Number(btn.dataset.mockEqScore)] = Number(btn.dataset.val);
        render();
      });
    });
    app.querySelectorAll("[data-mock-th-rev]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mockState.theoryRevealed[Number(btn.dataset.mockThRev)] = true;
        render();
      });
    });
    app.querySelectorAll("[data-mock-th-chk]").forEach((chk) => {
      chk.addEventListener("change", () => {
        const ti = Number(chk.dataset.mockThChk);
        const ci = Number(chk.dataset.ci);
        const note = mockState.ticket.theories[ti];
        const arr = mockState.theoryChecks[ti] || note.checklist.map(() => false);
        arr[ci] = chk.checked;
        mockState.theoryChecks[ti] = arr;
        render();
      });
    });
    document.getElementById("mock-submit-btn")?.addEventListener("click", () => {
      if (!mockState.ticket) return;
      mockState.submitted = true;
      mockState.timerRunning = false;
      stopMockTimer();
      mockState.ticket.mcqs.forEach((q, idx) => {
        const sel = mockState.mcqSelected[idx] || [];
        const ok = sel.length === q.correct.length && q.correct.every((c) => sel.includes(c));
        state.mcqResults[q.id] = ok ? "ok" : "err";
      });
      mockState.ticket.equations.forEach((eq, idx) => {
        if (mockState.eqScores[idx] !== undefined) {
          state.eqResults[eq.id] = mockState.eqScores[idx];
        }
      });
      const sc = computeMockScore();
      state.examHistory.unshift({
        date: new Date().toLocaleString("uk-UA", { dateStyle: "short", timeStyle: "short" }),
        presetId: mockState.ticket.preset.id,
        total: sc.total,
        max: sc.max
      });
      saveState();
      render();
    });

    // Mistakes tab
    app.querySelectorAll("[data-mistakes-mod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        testFilter.module = btn.dataset.mistakesMod;
        testFilter.status = "all";
        location.hash = "#tests";
      });
    });
    document.getElementById("mistakes-drill-tests")?.addEventListener("click", () => {
      testFilter.status = "wrong";
      testFilter.module = "all";
      location.hash = "#tests";
    });
    app.querySelectorAll("[data-mistakes-eq]").forEach((btn) => {
      btn.addEventListener("click", () => {
        formulaState.module = btn.dataset.mistakesEq || "all";
        formulaState.mode = "drill";
        location.hash = "#formulas";
      });
    });
    app.querySelectorAll("[data-mistakes-calc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        calcState.genId = btn.dataset.mistakesCalc;
        calcState.seed = Number(btn.dataset.seed) || 1;
        calcState.revealed = false;
        location.hash = "#calc";
      });
    });
    document.getElementById("note-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = document.getElementById("note-input");
      const val = inp.value.trim();
      if (!val) return;
      state.notes.unshift(val);
      saveState();
      render();
    });
    app.querySelectorAll("[data-del-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.notes.splice(Number(btn.dataset.delNote), 1);
        saveState();
        render();
      });
    });
    document.getElementById("reset-progress-btn")?.addEventListener("click", () => {
      if (!window.confirm("Скинути весь збережений прогрес і нотатки?")) return;
      Object.assign(state, defaultState());
      saveState();
      render();
    });
  }

  function render() {
    const tab = activeTabFromHash();
    document.querySelectorAll("#nav-tabs .tab").forEach((el) => {
      el.classList.toggle("active", el.dataset.tab === tab);
    });

    renderHeroStats();
    const app = document.getElementById("app");
    if (tab === "overview") app.innerHTML = renderOverview();
    else if (tab === "plan") app.innerHTML = renderPlan();
    else if (tab === "tests") app.innerHTML = renderTests();
    else if (tab === "calc") app.innerHTML = renderCalc();
    else if (tab === "formulas") app.innerHTML = renderFormulas();
    else if (tab === "topics") app.innerHTML = renderTopics();
    else if (tab === "exam") app.innerHTML = renderExam();
    else app.innerHTML = renderMistakes();

    renderMath(app);
    bindEvents();
    if (tab === "overview") startCountdownIfVisible();
    else stopCountdown();
  }

  window.addEventListener("hashchange", render);
  render();
})();
