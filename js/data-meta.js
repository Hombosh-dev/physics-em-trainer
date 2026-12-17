(function (root) {
  const EXAM_DATE_ISO = "2026-12-18T16:00:00+02:00";
  const EXAM_DURATION_MIN = 180;
  const MAX_POINTS = 20;

  const MODULES = [
    {
      id: "M1",
      short: "Лекція 1",
      title: "Будова атома, заряд, закон Кулона",
      lecture: "Електрика 1.pdf",
      slides: 12,
      questionNums: [1, 2, 3],
      questions: [
        { num: 1, title: "Основні моделі будови атома. Постулати Бора." },
        { num: 2, title: "Електричний заряд, його квантування та закон збереження. Дослід Міллікена." },
        { num: 3, title: "Закон Кулона. Взаємодія електричних зарядів у вакуумі та діелектричному середовищі." }
      ]
    },
    {
      id: "M2",
      short: "Лекція 2",
      title: "Електричне поле, Гаус і потенціал",
      lecture: "Електрика 2.pdf",
      slides: 10,
      questionNums: [4, 5, 6],
      questions: [
        { num: 4, title: "Напруженість електричного поля. Принцип суперпозиції. Електричний диполь." },
        { num: 5, title: "Потік вектора напруженості електричного поля. Теорема Гауса та її застосування." },
        { num: 6, title: "Робота сил електростатичного поля. Потенціал та його зв'язок із напруженістю електричного поля." }
      ]
    },
    {
      id: "M3",
      short: "Лекція 3",
      title: "Провідники, ємність, постійний струм",
      lecture: "Електрика 3.pdf",
      slides: 11,
      questionNums: [7, 8, 9, 10, 11],
      questions: [
        { num: 7, title: "Провідники в електростатичному полі. Явище електростатичної індукції." },
        { num: 8, title: "Електрична ємність. З'єднання конденсаторів. Енергія та густина енергії електричного поля." },
        { num: 9, title: "Сила та густина електричного струму. Закон Ома в інтегральній та диференціальній формах. Питомий електричний опір." },
        { num: 10, title: "Електрорушійна сила. Закон Ома для повного кола. Правила Кірхгофа." },
        { num: 11, title: "Робота та потужність електричного струму. Закон Джоуля–Ленца." }
      ]
    },
    {
      id: "M4",
      short: "Лекція 4",
      title: "Зонна теорія та напівпровідники",
      lecture: "Електрика 4.pdf",
      slides: 8,
      questionNums: [12, 13],
      questions: [
        { num: 12, title: "Зонна теорія твердих тіл. Класифікація металів, напівпровідників та діелектриків." },
        { num: 13, title: "Власна та домішкова провідність напівпровідників. Утворення та властивості p–n-переходу." }
      ]
    },
    {
      id: "M5",
      short: "Лекція 5",
      title: "Магнітне поле та електромагнітна індукція",
      lecture: "Електрика 5.pdf",
      slides: 12,
      questionNums: [14, 15, 16, 17, 18, 19, 20],
      questions: [
        { num: 14, title: "Магнітне поле. Магнітна індукція, напруженість та магнітний потік. Теорема Гауса для магнітного поля." },
        { num: 15, title: "Закон Біо–Савара–Лапласа. Магнітне поле колового і прямолінійного струму." },
        { num: 16, title: "Циркуляція вектора напруженості магнітного поля. Закон повного струму." },
        { num: 17, title: "Сила Ампера та сила Лоренца. Рух заряджених частинок у магнітному полі." },
        { num: 18, title: "Магнітні властивості речовин. Діамагнетизм, парамагнетизм і феромагнетизм." },
        { num: 19, title: "Явище електромагнітної індукції. Закон Фарадея та правило Ленца." },
        { num: 20, title: "Самоіндукція та взаємоіндукція. Індуктивність. Енергія та густина енергії магнітного поля." }
      ]
    },
    {
      id: "M6",
      short: "Лекція 6",
      title: "Змінний струм, перехідні процеси та коливання",
      lecture: "Електрика 6.pdf",
      slides: 12,
      questionNums: [21, 22, 23, 24, 25, 26, 27, 28],
      questions: [
        { num: 21, title: "Змінний електричний струм. Принцип генерації. Основні характеристики періодичних електричних сигналів." },
        { num: 22, title: "Середні та діючі значення струму й напруги." },
        { num: 23, title: "Робота та потужність змінного струму. Активна, реактивна та повна потужність." },
        { num: 24, title: "Активний, індуктивний та ємнісний опори. Фазові співвідношення між струмом і напругою." },
        { num: 25, title: "Закон Ома для змінного струму. Імпеданс та векторна діаграма послідовного RLC-кола." },
        { num: 26, title: "Перехідні процеси в RC- та RL-колах. Сталі часу електричних кіл." },
        { num: 27, title: "Вільні та загасаючі електромагнітні коливання. Коливальний контур. Формула Томсона." },
        { num: 28, title: "Вимушені електромагнітні коливання. Резонансні явища в RLC-колі." }
      ]
    }
  ];

  const PRESETS = {
    A: {
      id: "A",
      name: "Формат Sample_midTerm (E&M)",
      desc: "4 тести (4 б.) + 3 рівняння (6 б.) + 2 теоретичні питання (10 б.) = 20 б.",
      mcqCount: 4,
      mcqPts: 1,
      eqCount: 3,
      eqPts: 2,
      theoryCount: 2,
      theoryPts: 5
    },
    B: {
      id: "B",
      name: "10 тестів + 1 теоретичне",
      desc: "10 тестів (10 б.) + 1 розгорнуте теоретичне питання (10 б.) = 20 б.",
      mcqCount: 10,
      mcqPts: 1,
      eqCount: 0,
      eqPts: 0,
      theoryCount: 1,
      theoryPts: 10
    }
  };

  const STUDY_PLANS = [
    {
      id: "pareto",
      badge: "80/20",
      title: "Парето 80/20",
      time: "3–4 год",
      targetScore: "13–16 б.",
      level: "З нуля",
      rationale: "Конспекти → Формули → Тести → Пробник: максимум балів за мінімум часу.",
      steps: [
        {
          id: "pareto-1",
          title: "Опорні конспекти M1–M4",
          minutes: 40,
          roi: "+3–4 б.",
          desc: "7 базових питань: виведення та рисунки перед тестами.",
          questionNums: [3, 5, 6, 8, 9, 10, 13],
          action: { label: "Конспект №5", tab: "topics", questionNum: 5 },
          metric: { type: "notes", questionNums: [3, 5, 6, 8, 9, 10, 13], minChecks: 2, target: 4 }
        },
        {
          id: "pareto-2",
          title: "Формули і рівняння M1–M3",
          minutes: 35,
          roi: "+3 б.",
          desc: "Кулон, Гаус, потенціал, конденсатор, Ом і Кірхгоф із СІ.",
          action: { label: "Рівняння M1–M3", tab: "formulas", eqMode: "drill", moduleId: "M1" },
          secondaryAction: { label: "Довідник", tab: "formulas", eqMode: "ref", moduleId: "M1" },
          metric: { type: "equations", modules: ["M1", "M2", "M3"], target: 12, minScore: 1 }
        },
        {
          id: "pareto-3",
          title: "Тести-пастки M1–M4",
          minutes: 35,
          roi: "+3–4 б.",
          desc: "Відпрацюй типові помилки в перших 4 модулях.",
          action: { label: "Тести M1–M4", tab: "tests", moduleId: "M1", testStatus: "unseen" },
          metric: { type: "mcqs", modules: ["M1", "M2", "M3", "M4"], target: 35 }
        },
        {
          id: "pareto-4",
          title: "Конспекти й рівняння M5–M6",
          minutes: 45,
          roi: "+5–6 б.",
          desc: "Лоренц, Фарадей–Ленц, RLC, резонанс + 12 рівнянь СІ.",
          questionNums: [17, 19, 25, 28],
          action: { label: "Конспект №19", tab: "topics", questionNum: 19 },
          secondaryAction: { label: "Рівняння M5–M6", tab: "formulas", eqMode: "drill", moduleId: "M5" },
          metric: { type: "equations", modules: ["M5", "M6"], target: 12, minScore: 1 }
        },
        {
          id: "pareto-5",
          title: "Тести-пастки M5–M6",
          minutes: 35,
          roi: "+3–4 б.",
          desc: "Правила рук, знак у законі Ленца, τ_RL і резонанс.",
          action: { label: "Тести M5–M6", tab: "tests", moduleId: "M5", testStatus: "unseen" },
          metric: { type: "mcqs", modules: ["M5", "M6"], target: 25 }
        },
        {
          id: "pareto-6",
          title: "Пробний іспит і помилки",
          minutes: 30,
          roi: "20 б.",
          desc: "Пресет A на аркуші без підказок + зачистка помилок.",
          action: { label: "Пробник A", tab: "exam", presetId: "A" },
          secondaryAction: { label: "Помилки", tab: "mistakes" },
          metric: { type: "exam", target: 1 }
        }
      ]
    },
    {
      id: "panic",
      badge: "90 хв",
      title: "Експрес: 90 хв",
      time: "90 хв",
      targetScore: "9–12 б.",
      level: "Обмаль часу",
      rationale: "Швидкий каркас по 6 модулях, 15 головних формул і 30 тестів-пасток.",
      steps: [
        {
          id: "panic-1",
          title: "6 опорних конспектів",
          minutes: 25,
          roi: "+3–5 б.",
          desc: "По 1 ключовій темі з кожного модуля для базового каркаса.",
          questionNums: [3, 5, 8, 13, 19, 28],
          action: { label: "Конспект №3", tab: "topics", questionNum: 3 },
          metric: { type: "notes", questionNums: [3, 5, 8, 13, 19, 28], minChecks: 2, target: 4 }
        },
        {
          id: "panic-2",
          title: "15 головних рівнянь СІ",
          minutes: 25,
          roi: "+4–5 б.",
          desc: "Кулон, Гаус, Ом, Біо–Савар, Лоренц, Фарадей, Z, Томсон.",
          action: { label: "Рівняння", tab: "formulas", eqMode: "drill", moduleId: "all" },
          secondaryAction: { label: "Довідник", tab: "formulas", eqMode: "ref", moduleId: "all" },
          metric: { type: "equations", modules: ["M1", "M2", "M3", "M4", "M5", "M6"], target: 15, minScore: 1 }
        },
        {
          id: "panic-3",
          title: "30 швидких тестів",
          minutes: 30,
          roi: "+3–4 б.",
          desc: "Проклікай нові тести й читай лише «Типову помилку».",
          action: { label: "Тести", tab: "tests", moduleId: "all", testStatus: "unseen" },
          metric: { type: "mcqs", modules: ["M1", "M2", "M3", "M4", "M5", "M6"], target: 30 }
        },
        {
          id: "panic-4",
          title: "Зачистка помилок",
          minutes: 10,
          roi: "Фініш",
          desc: "Повтори помилкові тести перед самим іспитом.",
          action: { label: "Помилки", tab: "mistakes" },
          metric: { type: "mistakes_clear" }
        }
      ]
    },
    {
      id: "sprint",
      badge: "Повний",
      title: "Повний спринт M1–M6",
      time: "6–8 год",
      targetScore: "16–18 б.",
      level: "З нуля",
      rationale: "Послідовне проходження M1–M6: у кожному модулі теорія, формули й тести.",
      steps: [
        {
          id: "sprint-1",
          title: "M1 + M2: Електростатика",
          minutes: 75,
          roi: "Пит. 1–6",
          desc: "Конспекти №1–6, теорема Гауса й усі тести M1–M2.",
          questionNums: [1, 2, 3, 4, 5, 6],
          action: { label: "Конспекти M1–M2", tab: "topics", questionNum: 1 },
          secondaryAction: { label: "Тести M1", tab: "tests", moduleId: "M1", testStatus: "all" },
          metric: { type: "mcqs", modules: ["M1", "M2"], target: 22 }
        },
        {
          id: "sprint-2",
          title: "M3: Струм і конденсатори",
          minutes: 75,
          roi: "Пит. 7–11",
          desc: "U=const vs q=const, Ом, Кірхгоф (R=r) і тести M3.",
          questionNums: [7, 8, 9, 10, 11],
          action: { label: "Конспекти M3", tab: "topics", questionNum: 7 },
          secondaryAction: { label: "Тести M3", tab: "tests", moduleId: "M3", testStatus: "all" },
          metric: { type: "mcqs", modules: ["M3"], target: 13 }
        },
        {
          id: "sprint-3",
          title: "M4: Зони та p–n-перехід",
          minutes: 45,
          roi: "Пит. 12–13",
          desc: "Зонна теорія, донори/акцептори, p–n і тести M4.",
          questionNums: [12, 13],
          action: { label: "Конспекти M4", tab: "topics", questionNum: 12 },
          secondaryAction: { label: "Тести M4", tab: "tests", moduleId: "M4", testStatus: "all" },
          metric: { type: "mcqs", modules: ["M4"], target: 8 }
        },
        {
          id: "sprint-4",
          title: "M5: Магнетизм та індукція",
          minutes: 90,
          roi: "Пит. 14–20",
          desc: "B і H, Лоренц, Фарадей–Ленц, індуктивність і тести M5.",
          questionNums: [14, 15, 16, 17, 18, 19, 20],
          action: { label: "Конспекти M5", tab: "topics", questionNum: 14 },
          secondaryAction: { label: "Тести M5", tab: "tests", moduleId: "M5", testStatus: "all" },
          metric: { type: "mcqs", modules: ["M5"], target: 14 }
        },
        {
          id: "sprint-5",
          title: "M6: Змінний струм і RLC",
          minutes: 90,
          roi: "Пит. 21–28",
          desc: "RMS, векторні діаграми, τ_RC/τ_RL, Томсон, резонанс і тести M6.",
          questionNums: [21, 22, 23, 24, 25, 26, 27, 28],
          action: { label: "Конспекти M6", tab: "topics", questionNum: 21 },
          secondaryAction: { label: "Тести M6", tab: "tests", moduleId: "M6", testStatus: "all" },
          metric: { type: "mcqs", modules: ["M6"], target: 16 }
        },
        {
          id: "sprint-6",
          title: "Фінал: помилки + 2 пробники",
          minutes: 60,
          roi: "A і B",
          desc: "Зачисти «Помилки» та пройди обидва пресети пробного іспиту.",
          action: { label: "Пробник A", tab: "exam", presetId: "A" },
          secondaryAction: { label: "Помилки", tab: "mistakes" },
          metric: { type: "exam", target: 2 }
        }
      ]
    },
    {
      id: "mastery",
      badge: "Максимум",
      title: "На 18–20 / 20 б.",
      time: "4–5 год",
      targetScore: "18–20 б.",
      level: "Знаю базу",
      rationale: "Виведення на повний бал, ідеальні рівняння СІ, ручний рахунок і 2 пробники.",
      steps: [
        {
          id: "mastery-1",
          title: "Виведення й уточнення (20+ тем)",
          minutes: 90,
          roi: "9–10/10",
          desc: "Закрий чеклісти конспектів на 4–5/5 разом із виведеннями.",
          action: { label: "Конспекти", tab: "topics", questionNum: 1 },
          metric: {
            type: "notes",
            questionNums: [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28],
            minChecks: 4,
            target: 20
          }
        },
        {
          id: "mastery-2",
          title: "Усі рівняння на 2/2",
          minutes: 60,
          roi: "6/6 б.",
          desc: "Точні одиниці СІ, знаки та межі застосовності кожної формули.",
          action: { label: "Рівняння", tab: "formulas", eqMode: "drill", moduleId: "all" },
          secondaryAction: { label: "Довідник", tab: "formulas", eqMode: "ref", moduleId: "all" },
          metric: { type: "equations", modules: ["M1", "M2", "M3", "M4", "M5", "M6"], target: 40, minScore: 2 }
        },
        {
          id: "mastery-3",
          title: "Ручний рахунок і 0 помилок",
          minutes: 50,
          roi: "100% точність",
          desc: "Прожени кілька seed-задач без калькулятора й обнули «Помилки».",
          action: { label: "Задачі", tab: "calc" },
          secondaryAction: { label: "Помилки", tab: "mistakes" },
          metric: { type: "mistakes_clear" }
        },
        {
          id: "mastery-4",
          title: "Контрольні пробники B і A",
          minutes: 60,
          roi: "18–20 б.",
          desc: "Повна перевірка витривалості на обох екзаменаційних форматах.",
          action: { label: "Пробник B", tab: "exam", presetId: "B" },
          secondaryAction: { label: "Пробник A", tab: "exam", presetId: "A" },
          metric: { type: "exam", target: 2 }
        }
      ]
    }
  ];

  const PHYS_DATA = {
    EXAM_DATE_ISO,
    EXAM_DURATION_MIN,
    MAX_POINTS,
    MODULES,
    PRESETS,
    STUDY_PLANS,
    loadedModules: [],
    mcqs: [],
    equations: [],
    notes: [],
    registerModule(mod) {
      if (!mod || !mod.moduleId) return;
      if (!this.loadedModules.includes(mod.moduleId)) {
        this.loadedModules.push(mod.moduleId);
      }
      if (Array.isArray(mod.mcqs)) this.mcqs.push(...mod.mcqs);
      if (Array.isArray(mod.equations)) this.equations.push(...mod.equations);
      if (Array.isArray(mod.notes)) this.notes.push(...mod.notes);
    }
  };

  root.PHYS_DATA = PHYS_DATA;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = PHYS_DATA;
  }
})(typeof window !== "undefined" ? window : globalThis);
