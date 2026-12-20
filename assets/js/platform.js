/* ============================================================
   PRISM — logika platformy (SPA, hash routing)
   ============================================================ */
(function () {
  const L = window.WL || ((pl) => pl);
  const D = window.VULKAN_DATA;
  const lessonsLabel = window.VD.lessonsLabel;
  const coursesLabel = window.VD.coursesLabel;
  const questionsLabel = window.VD.questionsLabel;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const WI = window.WI;
  const KEY = "prism.v1";

  /* ---------- indeksy ---------- */
  const lessonById = {};
  const courseById = {};
  const pathById = {};
  const allLessons = [];
  D.courses.forEach((course, ci) => {
    course.index = ci;
    courseById[course.id] = course;
    course.lessonOrder.forEach((lesson) => {
      lesson.courseId = course.id;
      lessonById[lesson.id] = lesson;
      allLessons.push(lesson);
    });
  });
  allLessons.forEach((lesson, i) => { lesson.globalIndex = i; });
  D.paths.forEach((path) => { pathById[path.id] = path; });

  const LEVELS = [
    { min: 0, name: L("Nowicjusz", "Novice") },
    { min: 200, name: "Adept" },
    { min: 500, name: L("Praktyk", "Practitioner") },
    { min: 900, name: L("Rzemieślnik", "Artisan") },
    { min: 1400, name: L("Twórca", "Creator") },
    { min: 1900, name: L("Mistrz", "Master") },
    { min: 2500, name: L("Legenda", "Legend") }
  ];

  /* ---------- stan ---------- */
  let state = {
    completed: [],
    quizzes: {},
    notes: {},
    lastLesson: null,
    days: []
  };

  function loadState() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { raw = null; }
    if (!raw || typeof raw !== "object") return;
    state.completed = Array.isArray(raw.completed) ? raw.completed.filter((id) => lessonById[id]) : [];
    state.quizzes = raw.quizzes && typeof raw.quizzes === "object" ? raw.quizzes : {};
    state.notes = raw.notes && typeof raw.notes === "object" ? raw.notes : {};
    state.lastLesson = lessonById[raw.lastLesson] ? raw.lastLesson : null;
    state.days = Array.isArray(raw.days) ? raw.days.filter((d) => typeof d === "string") : [];
  }

  function saveState() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function isDone(id) { return state.completed.indexOf(id) !== -1; }

  function dateKey(d) {
    const y = d.getFullYear();
    const m = ("0" + (d.getMonth() + 1)).slice(-2);
    const day = ("0" + d.getDate()).slice(-2);
    return y + "-" + m + "-" + day;
  }

  function markToday() {
    const key = dateKey(new Date());
    if (state.days.indexOf(key) === -1) {
      state.days.push(key);
      if (state.days.length > 180) state.days = state.days.slice(-180);
    }
  }

  function calcStreak() {
    const set = new Set(state.days);
    const d = new Date();
    if (!set.has(dateKey(d))) {
      d.setDate(d.getDate() - 1);
      if (!set.has(dateKey(d))) return 0;
    }
    let n = 0;
    while (set.has(dateKey(d))) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }

  function courseStats(course) {
    const total = course.lessonOrder.length;
    let done = 0;
    course.lessonOrder.forEach((lesson) => { if (isDone(lesson.id)) done++; });
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  function pathStats(path) {
    let done = 0, total = 0;
    path.courses.forEach((id) => {
      const course = courseById[id];
      if (!course) return;
      const s = courseStats(course);
      done += s.done;
      total += s.total;
    });
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  function computeXP() {
    let xp = 0;
    allLessons.forEach((lesson) => { if (isDone(lesson.id)) xp += lesson.xp; });
    D.courses.forEach((course) => {
      const q = state.quizzes[course.id];
      if (q) xp += (q.correct || 0) * 15;
    });
    return xp;
  }

  function levelInfo(xp) {
    let i = 0;
    for (let k = 0; k < LEVELS.length; k++) {
      if (xp >= LEVELS[k].min) i = k;
    }
    const cur = LEVELS[i];
    const next = LEVELS[i + 1];
    const span = next ? next.min - cur.min : 1;
    return {
      index: i,
      name: cur.name,
      min: cur.min,
      next: next ? next.min : null,
      progress: next ? Math.max(0, Math.min(1, (xp - cur.min) / span)) : 1,
      toNext: next ? Math.max(0, next.min - xp) : 0
    };
  }

  function completedCourses() {
    return D.courses.filter((c) => courseStats(c).done === c.lessonOrder.length).length;
  }

  function quizPerfect() {
    return D.courses.some((c) => {
      const q = state.quizzes[c.id];
      return q && q.total > 0 && q.correct === q.total;
    });
  }

  function courseLessonsDone(id) {
    const c = courseById[id];
    if (!c) return 0;
    return c.lessonOrder.filter((l) => isDone(l.id)).length;
  }

  function courseComplete(id) {
    const c = courseById[id];
    return !!c && c.lessonOrder.length > 0 && courseStats(c).done === c.lessonOrder.length;
  }

  const ACHIEVEMENT_TESTS = {
    "first-shader": () => state.completed.length >= 1,
    "warm-up": () => state.completed.length >= 5,
    "half-way": () => state.completed.length >= 20,
    "course-clear": () => completedCourses() >= 1,
    "perfect": quizPerfect,
    "triangle": () => courseLessonsDone(L("pierwszy-trojkat", "first-triangle")) >= 4,
    "frames": () => courseComplete("synchronizacja"),
    "bindless": () => courseComplete("wydajnosc"),
    "raytracer": () => courseComplete("raytracing"),
    "streak": () => calcStreak() >= 3,
    "collector": () => completedCourses() >= 2,
    "master": () => state.completed.length >= allLessons.length
  };

  function isUnlocked(a) {
    const fn = ACHIEVEMENT_TESTS[a.id];
    return fn ? !!fn() : false;
  }

  function unlockedSet() {
    const set = new Set();
    D.achievements.forEach((a) => { if (isUnlocked(a)) set.add(a.id); });
    return set;
  }

  loadState();

  /* ---------- chrome ---------- */
  const appEl = document.getElementById("app");
  const viewEl = document.getElementById("view");
  const crumbsEl = document.getElementById("crumbs");

  function setCrumbs(items) {
    crumbsEl.innerHTML = items.map((it, i) => {
      const sep = i ? '<span class="sep">/</span>' : "";
      const inner = it.href
        ? '<a href="' + it.href + '">' + it.label + "</a>"
        : "<span>" + it.label + "</span>";
      return sep + inner;
    }).join("");
  }

  function updateChrome() {
    const xp = computeXP();
    const lvl = levelInfo(xp);
    const xpPill = document.getElementById("xpPill");
    if (xpPill) {
      xpPill.innerHTML = '<span class="spark">' + WI("spark") + "</span><strong>" + xp + L("</strong> XP", "</strong>XP");
    }
    const prof = document.getElementById("sideProfile");
    if (prof) {
      prof.innerHTML =
        '<span class="avatar">V</span>' +
        L('<span class="who"><strong>Grafik</strong><span>', "<span class=\"who\"><strong>Artist</strong><span>") + lvl.name + " · " + xp + ' XP</span></span>' +
        '<span class="lvl">LVL ' + (lvl.index + 1) + "</span>";
    }
    const catCount = document.querySelector('.side-link[data-section="courses"] .count');
    if (catCount) catCount.textContent = D.courses.length;
  }

  function setActiveNav(section) {
    $$(".side-link").forEach((a) => {
      a.classList.toggle("is-active", a.dataset.section === section);
    });
  }

  /* ---------- toast ---------- */
  function toast(html) {
    const stack = document.getElementById("toastStack");
    if (!stack) return;
    const t = document.createElement("div");
    t.className = "toast";
    t.innerHTML = '<span class="toast-icon">' + WI("check") + "</span><span>" + html + "</span>";
    stack.appendChild(t);
    setTimeout(() => {
      t.classList.add("is-out");
      setTimeout(() => t.remove(), 260);
    }, 2600);
  }

  function celebrate(beforeAch, beforeLevel) {
    const afterAch = unlockedSet();
    const afterLevel = levelInfo(computeXP());
    const fresh = D.achievements.filter((a) => afterAch.has(a.id) && !beforeAch.has(a.id));
    fresh.forEach((a, i) => {
      setTimeout(() => toast(L("Odznaka: <strong>", "Badge: <strong>") + a.title + "</strong>"), 350 + i * 250);
    });
    if (afterLevel.index > beforeLevel) {
      setTimeout(() => toast(L("Nowy poziom: <strong>", "New level: <strong>") + afterLevel.name + "</strong>"), 200);
    }
  }

  /* ---------- helpers ---------- */
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, L("&amp;", "&")).replace(/</g, L("&lt;", "<")).replace(/>/g, L("&gt;", ">")).replace(/"/g, L("&quot;", "\""));
  const pad2 = (n) => ("0" + n).slice(-2);
  const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  function courseNumber(course) { return pad2(course.index + 1); }

  function courseCard(course, withProgress) {
    const stats = courseStats(course);
    const num = courseNumber(course);
    const tag = course.path === "advanced" ? "VK PRO" : "VK CORE";
    return (
      '<a class="course-card" href="#/course/' + course.id + '">' +
        '<div class="course-art motif-' + course.motif + '" style="--a:' + course.palette[0] + ';--b:' + course.palette[1] + '">' +
          '<span class="art-shape art-shape--one"></span>' +
          '<span class="art-shape art-shape--two"></span>' +
          '<span class="art-stroke"></span>' +
          '<span class="art-chip chip chip--level">' + course.level + "</span>" +
          '<span class="art-tag">' + tag + " · " + num + "</span>" +
          '<span class="art-index">' + num + "</span>" +
        "</div>" +
        '<div class="course-body">' +
          "<h3>" + course.title + "</h3>" +
          "<p>" + course.subtitle + "</p>" +
          '<div class="course-meta">' +
            "<span>" + WI("book") + lessonsLabel(course.lessonOrder.length) + "</span>" +
            "<span>" + WI("clock") + course.hours + " h</span>" +
            L('<span class="course-go">Otwórz ', "<span class=\"course-go\">Open ") + WI("arrowRight") + "</span>" +
          "</div>" +
        "</div>" +
        (withProgress
          ? L('<div class="card-progress"><div class="cp-top"><span>Postęp</span><span>', "<div class=\"card-progress\"><div class=\"cp-top\"><span>Progress</span><span>") + stats.done + "/" + stats.total + " · " + stats.pct + '%</span></div><div class="progress"><span style="width:' + stats.pct + '%"></span></div></div>'
          : "") +
      "</a>"
    );
  }

  function courseSection(course) { return course.path; }

  /* ============================================================
     DASHBOARD
     ============================================================ */
  function renderDashboard() {
    setCrumbs([{ label: L("Panel nauki", "Learning panel") }]);
    const xp = computeXP();
    const lvl = levelInfo(xp);
    const streak = calcStreak();
    const doneCount = state.completed.filter((id) => lessonById[id]).length;
    const cc = completedCourses();

    let target = state.lastLesson ? lessonById[state.lastLesson] : null;
    if (!target || isDone(target.id)) {
      target = allLessons.filter((l) => !isDone(l.id))[0] || target || allLessons[0];
    }
    const targetCourse = courseById[target.courseId];
    const targetStats = courseStats(targetCourse);
    const isTargetDone = isDone(target.id);

    const hour = new Date().getHours();
    const greeting = hour < 12 ? L("Dzień dobry", "Good morning") : hour < 18 ? L("Dobry dzień", "Good day") : L("Dobry wieczór", "Good evening");

    const nextInCourses = [];
    D.courses.forEach((c) => {
      const lesson = c.lessonOrder.filter((l) => !isDone(l.id))[0];
      if (lesson) nextInCourses.push(lesson);
    });
    const recommended = nextInCourses.slice(0, 3);

    const nextPathCourse = function (path) {
      const ids = path.courses;
      for (let i = 0; i < ids.length; i++) {
        const c = courseById[ids[i]];
        if (c && courseStats(c).done < c.lessonOrder.length) return c;
      }
      return courseById[ids[0]];
    };

    const ringC = 2 * Math.PI * 26;
    const ringOffset = ringC * (1 - lvl.progress);

    const unlocked = D.achievements.filter((a) => isUnlocked(a));

    viewEl.innerHTML =
      '<div class="page-head">' +
        '<div>' +
          '<div class="eyebrow" style="margin-bottom:14px">' + L("Twoja pracownia", "Your workshop") + "</div>" +
          "<h1>" + greeting + L(', <em>Grafiku.</em></h1>', ", <em>Artist.</em></h1>") +
          '<p>' + (doneCount === 0
            ? L("Zaczynasz od zera — dokładnie tak, jak trzeba. Pierwsza lekcja czeka poniżej.", "You start from scratch — exactly as you should. The first lesson is below.")
            : L("Masz ", "You have ") + doneCount + L(" z ", " of ") + allLessons.length + L(" lekcji za sobą. Warsztat nabiera kształtu.", " lessons behind you. The workshop is taking shape.")) + "</p>" +
        "</div>" +
        '<div class="head-actions">' +
          L('<a class="btn btn--ghost" href="#/courses">Katalog kursów</a>', "<a class=\"btn btn--ghost\" href=\"#/courses\">Course catalog</a>") +
          '<a class="btn btn--primary" href="#/lesson/' + target.id + L('">Kontynuuj naukę ', "\">Continue learning ") + WI("arrowRight") + "</a>" +
        "</div>" +
      "</div>" +

      '<div class="dash-grid">' +
        '<div class="dash-col">' +
          '<div class="continue-card" style="--a:' + targetCourse.palette[0] + ";--b:" + targetCourse.palette[1] + '">' +
            '<div class="cc-art"></div>' +
            '<div class="cc-num">' + courseNumber(targetCourse) + "</div>" +
            '<div class="cc-top"><span class="chip">' + (isTargetDone ? L("Powtórka", "Review") : L("Kontynuuj naukę", "Continue learning")) + "</span><span class=\"chip\">" + targetCourse.level + "</span></div>" +
            "<h2>" + target.title + "</h2>" +
            "<p>" + target.summary + "</p>" +
            '<div class="continue-foot">' +
              '<div class="mini-progress">' +
                '<div class="lbl"><span>' + targetCourse.title + "</span><span>" + targetStats.pct + "%</span></div>" +
                '<div class="progress"><span style="width:' + targetStats.pct + '%"></span></div>' +
              "</div>" +
              '<a class="btn btn--primary btn--sm" href="#/lesson/' + target.id + '">' + (isTargetDone ? L("Powtórz lekcję", "Repeat the lesson") : L("Otwórz lekcję", "Open the lesson")) + " " + WI("play") + "</a>" +
            "</div>" +
          "</div>" +

          '<div class="stat-row">' +
            '<div class="stat-card"><div class="stat-top">' + WI("spark") + "<span>XP</span></div><strong>" + xp + "</strong><small>" + lvl.name + "</small></div>" +
            '<div class="stat-card"><div class="stat-top">' + WI("flame") + L("<span>Seria</span></div><strong>", "<span>Streak</span></div><strong>") + streak + "</strong><small>" + (streak === 1 ? L("dzień z rzędu", "day in a row") : L("dni z rzędu", "days in a row")) + "</small></div>" +
            '<div class="stat-card"><div class="stat-top">' + WI("book") + L("<span>Lekcje</span></div><strong>", "<span>Lessons</span></div><strong>") + doneCount + "/" + allLessons.length + L("</strong><small>ukończone</small></div>", "</strong><small>finished</small></div>") +
            '<div class="stat-card"><div class="stat-top">' + WI("award") + L("<span>Kursy</span></div><strong>", "<span>Courses</span></div><strong>") + cc + "/" + D.courses.length + L("</strong><small>zaliczone</small></div>", "</strong><small>passed</small></div>") +
          "</div>" +

          '<div class="panel">' +
            L('<div class="panel-head"><h3>Polecane dalej</h3><a class="panel-link" href="#/courses">Cały katalog ', "<div class=\"panel-head\"><h3>Recommended next</h3><a class=\"panel-link\" href=\"#/courses\">Entire catalog ") + WI("arrowRight") + "</a></div>" +
            '<div class="panel-body"><div class="recommended-list">' +
              (recommended.length
                ? recommended.map((lesson) => {
                    const course = courseById[lesson.courseId];
                    return (
                      '<a class="rec-item" href="#/lesson/' + lesson.id + '">' +
                        '<span class="rec-thumb" style="--a:' + course.palette[0] + ";--b:" + course.palette[1] + '"></span>' +
                        '<span class="rec-info"><strong>' + lesson.title + "</strong><span>" + course.title + "</span></span>" +
                        '<span class="rec-time">' + lesson.minutes + " min · +" + lesson.xp + " XP</span>" +
                      "</a>"
                    );
                  }).join("")
                : L('<div class="tool-help" style="padding:12px 0">Wszystkie lekcje ukończone. Czas na powtórki, własne projekty i quizy — wróć do dowolnego kursu.</div>', "<div class=\"tool-help\" style=\"padding:12px 0\">All lessons completed. Time for revision, your own projects and quizzes — return to any course.</div>")) +
            "</div></div>" +
          "</div>" +
        "</div>" +

        '<div class="dash-col">' +
          '<div class="level-card">' +
            '<div class="level-top">' +
              '<div class="level-ring">' +
                '<svg viewBox="0 0 60 60"><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#34d399"/></linearGradient></defs>' +
                  '<circle class="ring-bg" cx="30" cy="30" r="26"></circle>' +
                  '<circle class="ring-fill" cx="30" cy="30" r="26" stroke-dasharray="' + ringC.toFixed(1) + '" stroke-dashoffset="' + ringOffset.toFixed(1) + '"></circle>' +
                "</svg>" +
                '<span class="ring-label">' + (lvl.index + 1) + "</span>" +
              "</div>" +
              '<div class="level-info"><strong>' + lvl.name + L("</strong><span>Poziom ", "</strong><span>Level ") + (lvl.index + 1) + L(" z ", " of ") + LEVELS.length + " · " + xp + " XP</span></div>" +
            "</div>" +
            '<div class="level-bar progress"><span style="width:' + (lvl.progress * 100).toFixed(1) + '%"></span></div>' +
            '<div class="level-foot"><span>' + (lvl.next ? L("Do awansu", "To be promoted") : L("Maksymalny poziom", "Maximum level")) + "</span><span>" + (lvl.next ? lvl.toNext + " XP" : "—") + "</span></div>" +
          "</div>" +

          '<div class="panel">' +
            L('<div class="panel-head"><h3>Twoje ścieżki</h3><a class="panel-link" href="#/courses">Program</a></div>', "<div class=\"panel-head\"><h3>Your paths</h3><a class=\"panel-link\" href=\"#/courses\">Program</a></div>") +
            '<div class="panel-body"><div class="path-progress">' +
              D.paths.map((path) => {
                const ps = pathStats(path);
                const nextCourse = nextPathCourse(path);
                return (
                  '<div class="path-progress-item">' +
                    '<div class="pp-top"><span class="pp-title"><span class="pip ' + (path.id === "core" ? "pip--warm" : "") + '"></span>' + path.title + '</span><span class="pp-pct">' + ps.pct + "%</span></div>" +
                    '<div class="progress"><span style="width:' + ps.pct + '%"></span></div>' +
                    '<div class="pp-sub"><span>' + ps.done + "/" + ps.total + L(" lekcji</span>", " lessons</span>") +
                    '<a href="#/course/' + nextCourse.id + '">' + nextCourse.title + " " + WI("arrowRight") + "</a></div>" +
                  "</div>"
                );
              }).join("") +
            "</div></div>" +
          "</div>" +

          '<div class="panel">' +
            L('<div class="panel-head"><h3>Odznaki</h3><a class="panel-link" href="#/badges">', "<div class=\"panel-head\"><h3>Badges</h3><a class=\"panel-link\" href=\"#/badges\">") + unlocked.length + "/" + D.achievements.length + "</a></div>" +
            '<div class="panel-body"><div class="badge-row">' +
              D.achievements.slice(0, 6).map((a) => (
                '<span class="badge-mini ' + (isUnlocked(a) ? "is-unlocked" : "") + '" title="' + esc(a.title) + '">' + WI(a.icon) + "</span>"
              )).join("") +
            "</div></div>" +
          "</div>" +
        "</div>" +
      "</div>";
  }

  /* ============================================================
     KATALOG
     ============================================================ */
  const catalogState = { path: "all", level: "all", q: "" };

  function filteredCourses() {
    const q = norm(catalogState.q.trim());
    return D.courses.filter((c) => {
      if (catalogState.path !== "all" && c.path !== catalogState.path) return false;
      if (catalogState.level !== "all" && c.level !== catalogState.level) return false;
      if (q) {
        const hay = norm(c.title + " " + c.subtitle + " " + c.description + " " + c.level);
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  let catalogMounted = false;

  function paintCatalogBody() {
    const body = document.getElementById("catalogBody");
    if (!body) return;
    const list = filteredCourses();
    const count = document.getElementById("catCount");
    if (count) count.textContent = list.length + " / " + D.courses.length + L(" kursów", " courses");

    if (!list.length) {
      body.innerHTML =
        '<div class="empty-state">' + WI("search") +
          L("<h3>Nic nie znaleziono</h3><p>Spróbuj innego hasła lub zmień filtr poziomu.</p>", "<h3>Nothing found</h3><p>Try a different password or change the level filter.</p>") +
          L('<button class="btn btn--ghost btn--sm" data-action="clear-filters">Wyczyść filtry</button>', "<button class=\"btn btn--ghost btn--sm\" data-action=\"clear-filters\">Clear filters</button>") +
        "</div>";
      return;
    }

    const paths = catalogState.path === "all" ? D.paths : D.paths.filter((p) => p.id === catalogState.path);
    body.innerHTML = paths.map((path) => {
      const courses = list.filter((c) => c.path === path.id);
      if (!courses.length) return "";
      return (
        '<div class="catalog-section">' +
          '<div class="catalog-section-head"><span class="pip ' + (path.id === "core" ? "pip--warm" : "") + '"></span><h2>' + path.title + '</h2><span class="line"></span><span class="n">' + coursesLabel(courses.length) + "</span></div>" +
          '<div class="course-grid">' + courses.map((c) => courseCard(c, true)).join("") + "</div>" +
        "</div>"
      );
    }).join("");
  }

  function renderCatalog() {
    setCrumbs([{ label: L("Katalog kursów", "Course catalog") }]);
    const levels = [L("Podstawy", "Basics"), L("Podstawy+", "Basics+"), L("Średni", "Intermediate"), L("Zaawansowany", "Advanced")];
    viewEl.innerHTML =
      '<div class="page-head">' +
        "<div><div class=\"eyebrow\" style=\"margin-bottom:14px\">Program</div>" +
        L("<h1>Katalog <em>kursów.</em></h1>", "<h1>Directory of <em>courses.</em></h1>") +
        L("<p>Dziesięć kursów w dwóch ścieżkach. Możesz zacząć od fundamentów albo wejść od razu w temat, który jest Ci potrzebny.</p></div>", "<p>Ten courses in two paths. You can start with the foundations or go straight to the topic you need.</p></div>") +
      "</div>" +
      '<div class="catalog-toolbar">' +
        '<div class="filter-group" data-filter="path">' +
          '<button class="filter-btn ' + (catalogState.path === "all" ? "is-active" : "") + L('" data-path="all">Wszystkie</button>', "\" data-path=\"all\">All</button>") +
          D.paths.map((p) => '<button class="filter-btn ' + (catalogState.path === p.id ? "is-active" : "") + '" data-path="' + p.id + '">' + p.title + "</button>").join("") +
        "</div>" +
        '<div class="filter-group">' +
          '<button class="filter-btn ' + (catalogState.level === "all" ? "is-active" : "") + L('" data-level="all">Każdy poziom</button>', "\" data-level=\"all\">Any level</button>") +
          levels.map((lv) => '<button class="filter-btn ' + (catalogState.level === lv ? "is-active" : "") + '" data-level="' + lv + '">' + lv + "</button>").join("") +
        "</div>" +
        L('<input class="catalog-search" type="search" placeholder="Szukaj kursu…" value="', "<input class=\"catalog-search\" type=\"search\" placeholder=\"Search for a course...\" value=\"") + esc(catalogState.q) + L('" aria-label="Szukaj kursu">', "\" aria-label=\"Search for course\">") +
        '<span class="result-count" id="catCount"></span>' +
      "</div>" +
      '<div id="catalogBody"></div>';

    paintCatalogBody();

    $$("[data-path]").forEach((btn) => {
      btn.addEventListener("click", () => {
        catalogState.path = btn.dataset.path;
        $$("[data-path]").forEach((b) => b.classList.toggle("is-active", b === btn));
        paintCatalogBody();
      });
    });
    $$("[data-level]").forEach((btn) => {
      btn.addEventListener("click", () => {
        catalogState.level = btn.dataset.level;
        $$("[data-level]").forEach((b) => b.classList.toggle("is-active", b === btn));
        paintCatalogBody();
      });
    });
    const search = $(".catalog-search");
    if (search) {
      search.addEventListener("input", () => {
        catalogState.q = search.value;
        paintCatalogBody();
      });
    }
  }

  function renderPath(param) {
    const path = pathById[param];
    if (!path) return renderNotFound();
    const ps = pathStats(path);
    const courses = path.courses.map((id) => courseById[id]).filter(Boolean);
    setCrumbs([{ label: L("Katalog", "Catalog"), href: "#/courses" }, { label: path.title }]);
    const nextCourse = courses.filter((c) => courseStats(c).done < c.lessonOrder.length)[0] || courses[0];
    const nextLesson = nextCourse.lessonOrder.filter((l) => !isDone(l.id))[0] || nextCourse.lessonOrder[0];

    viewEl.innerHTML =
      '<div class="course-hero" style="--a:' + (path.id === "advanced" ? "#8b5cf6" : "#ec4899") + ";--b:" + (path.id === "advanced" ? "#6366f1" : "#0ea5e9") + '">' +
        '<div class="ch-eyebrow"><span class="chip">' + path.label + '</span><span class="chip chip--level">' + coursesLabel(courses.length) + "</span></div>" +
        "<h1>" + path.title + L(' <em style="font-style:italic;color:var(--warm)">— ścieżka</em></h1>', " <em style=\"font-style:italic;color:var(--warm)\">— path</em></h1>") +
        "<p>" + path.description + "</p>" +
        '<div class="ch-meta"><span>' + WI("book") + lessonsLabel(ps.total) + '</span><span>' + WI("clock") + " ok. " + Math.round(courses.reduce((s, c) => s + c.hours, 0)) + ' h</span><span>' + WI("target") + ps.pct + L("% ukończone</span></div>", "% complete</span></div>") +
        '<div class="ch-actions"><a class="btn btn--primary" href="#/lesson/' + nextLesson.id + '">' + (ps.done ? L("Kontynuuj ścieżkę", "Continue along the path") : L("Zacznij ścieżkę", "Start the path")) + " " + WI("arrowRight") + L('</a><a class="btn btn--ghost" href="#/courses">Wszystkie kursy</a></div>', "</a><a class=\"btn btn--ghost\" href=\"#/courses\">All courses</a></div>") +
      "</div>" +
      '<div class="outcomes-grid">' +
        '<div class="outcome">' + WI("check") + "<span>" + ps.done + L(" z ", " of ") + ps.total + L(" lekcji ukończonych</span></div>", " lessons completed</span></div>") +
        '<div class="outcome">' + WI("check") + L("<span>Następny krok: ", "<span>Next step: ") + nextCourse.title + "</span></div>" +
      "</div>" +
      '<div class="catalog-section-head" style="margin-top:30px"><span class="pip ' + (path.id === "core" ? "pip--warm" : "") + L('"></span><h2>Kursy w ścieżce</h2><span class="line"></span></div>', "\"></span><h2>Courses in the track</h2><span class=\"line\"></span></div>") +
      '<div class="course-grid">' + courses.map((c) => courseCard(c, true)).join("") + "</div>";
  }

  /* ============================================================
     KURS
     ============================================================ */
  function renderCourse(param) {
    const course = courseById[param];
    if (!course) return renderNotFound();
    const stats = courseStats(course);
    const best = state.quizzes[course.id];
    const path = pathById[course.path];
    const nextLesson = course.lessonOrder.filter((l) => !isDone(l.id))[0] || course.lessonOrder[0];
    setCrumbs([{ label: L("Katalog", "Catalog"), href: "#/courses" }, { label: course.title }]);
    document.title = course.title + L(" — PRISM", " - PRISM");

    viewEl.innerHTML =
      '<div class="course-hero" style="--a:' + course.palette[0] + ";--b:" + course.palette[1] + '">' +
        '<div class="course-status"><div class="cs-num"><strong>' + stats.pct + '%</strong>' + stats.done + " / " + stats.total + L(" lekcji", " lessons") + '</div><div class="progress" style="width:120px"><span style="width:' + stats.pct + '%"></span></div></div>' +
        '<div class="ch-eyebrow"><span class="chip">' + path.title + '</span><span class="chip chip--level">' + course.level + '</span><span class="chip">' + lessonsLabel(course.lessonOrder.length) + "</span></div>" +
        "<h1>" + course.title + "</h1>" +
        "<p>" + course.description + "</p>" +
        '<div class="ch-meta"><span>' + WI("clock") + " " + course.hours + " h</span><span>" + WI("book") + " " + lessonsLabel(course.lessonOrder.length) + '</span><span>' + WI("spark") + " " + course.lessonOrder.reduce((s, l) => s + l.xp, 0) + ' XP</span></div>' +
        '<div class="ch-actions"><a class="btn btn--primary" href="#/lesson/' + nextLesson.id + '">' + (stats.done === 0 ? L("Zacznij kurs", "Start the course") : stats.done === stats.total ? L("Powtórz kurs", "Repeat the course") : L("Kontynuuj kurs", "Continue the course")) + " " + WI("arrowRight") + '</a><a class="btn btn--ghost" href="#/quiz/' + course.id + '">' + (best ? L("Popraw quiz", "Improve the quiz") : L("Rozwiąż quiz", "Take the quiz")) + "</a></div>" +
      "</div>" +

      '<div class="outcomes-grid">' +
        course.outcomes.map((o) => '<div class="outcome">' + WI("check") + "<span>" + o + "</span></div>").join("") +
      "</div>" +

      '<div class="module-list">' +
        course.modules.map((mod, mi) => (
          '<div class="module">' +
            '<div class="module-head"><span class="mod-num">' + pad2(mi + 1) + '</span><h2>' + mod.title + '</h2><span class="mod-meta">' + lessonsLabel(mod.lessons.length) + "</span></div>" +
            mod.lessons.map((lesson, li) => {
              const done = isDone(lesson.id);
              const current = state.lastLesson === lesson.id;
              return (
                '<div class="lesson-row ' + (done ? "is-done " : "") + (current ? "is-current" : "") + '">' +
                  '<button class="lesson-check ' + (done ? "is-done" : "") + '" data-action="toggle-lesson" data-lesson="' + lesson.id + '" aria-label="' + (done ? L("Oznacz jako nieukończoną", "Mark as incomplete") : L("Oznacz jako ukończoną", "Mark complete")) + '">' + WI("check") + "</button>" +
                  '<span class="lr-num">' + pad2(li + 1) + "</span>" +
                  '<a class="lr-title" href="#/lesson/' + lesson.id + '"><strong>' + lesson.title + "</strong><span>" + lesson.summary + "</span></a>" +
                  '<span class="lr-time">' + lesson.minutes + " min</span>" +
                  '<a class="lr-play" href="#/lesson/' + lesson.id + L('" aria-label="Otwórz lekcję">', "\" aria-label=\"Open lesson\">") + WI("play") + "</a>" +
                "</div>"
              );
            }).join("") +
          "</div>"
        )).join("") +
      "</div>" +

      '<div class="quiz-banner">' +
        '<div class="qb-icon">' + WI("target") + "</div>" +
        '<div class="qb-info"><strong>' + course.quiz.title + "</strong><span>" + questionsLabel(course.quiz.questions.length) + L(" · sprawdź, co zostało w głowie", " · check what's left in your head") + (best ? L(' · <span class="qb-score">najlepszy wynik ', " · <span class=\"qb-score\">best score ") + best.correct + "/" + best.total + "</span>" : "") + "</span></div>" +
        '<a class="btn btn--ghost btn--sm" href="#/quiz/' + course.id + '">' + (best ? L("Popraw wynik", "Improve the score") : L("Zacznij quiz", "Start the quiz")) + " " + WI("arrowRight") + "</a>" +
      "</div>";
  }

  /* ============================================================
     LEKCJA
     ============================================================ */
  function renderKeys(combo) {
    return String(combo).split(/\s*\+\s*/).map((part, i) => (
      (i ? '<span class="key-plus">+</span>' : "") + '<span class="kbd kbd--sm">' + esc(part) + "</span>"
    )).join("");
  }

  function callout(kind, icon, title, text) {
    return (
      '<div class="callout callout--' + kind + '"><div class="co-icon">' + WI(icon) + "</div><div>" +
        (title ? '<strong class="co-title">' + title + "</strong>" : "") +
        "<div>" + text + "</div>" +
      "</div></div>"
    );
  }

  function renderBlock(b) {
    switch (b.type) {
      case "lead": return '<p class="lead">' + b.text + "</p>";
      case "h": return "<h2>" + b.text + "</h2>";
      case "p": return "<p>" + b.text + "</p>";
      case "list":
        return '<ul class="clean-list">' + b.items.map((i) => "<li>" + i + "</li>").join("") + "</ul>";
      case "steps":
        return '<ol class="step-list">' + b.items.map((i) => "<li>" + i + "</li>").join("") + "</ol>";
      case "tip": return callout("tip", "bulb", b.title || "Pro tip", b.text);
      case "warn": return callout("warn", "alert", L("Częsty błąd", "A common error"), b.text);
      case "note": return callout("note", "info", b.title || L("Warto wiedzieć", "Worth knowing"), b.text);
      case "keys":
        return '<div class="shortcut-table">' + b.items.map((item) => (
          '<div class="shortcut-row"><span>' + item[1] + '</span><div class="keys">' + renderKeys(item[0]) + "</div></div>"
        )).join("") + "</div>";
      case "quote":
        return "<blockquote>" + b.text + (b.author ? "<cite>" + b.author + "</cite>" : "") + "</blockquote>";
      case "code":
        return (
          '<figure class="code-block">' +
            '<figcaption><span class="cb-lang">' + esc(b.lang || "C++") + "</span><span class=\"cb-label\">" + esc(b.label || "") + "</span></figcaption>" +
            "<pre><code>" + esc(b.text) + "</code></pre>" +
          "</figure>"
        );
      case "exercise":
        return (
          '<div class="exercise-box">' +
            L('<div class="ex-top"><span class="ex-badge">Ćwiczenie</span><span class="ex-badge" style="color:var(--warm);border-color:rgba(245,158,74,.3)">Visual Studio</span></div>', "<div class=\"ex-top\"><span class=\"ex-badge\">Exercise</span><span class=\"ex-badge\" style=\"color:var(--warm);border-color:rgba(245,158,74,.3)\">Visual Studio</span></div>") +
            "<h3>" + b.title + "</h3>" +
            "<p>" + b.text + "</p>" +
            (b.checklist && b.checklist.length ? '<ul class="exercise-list">' + b.checklist.map((c) => '<li><span class="box"></span><span>' + c + "</span></li>").join("") + "</ul>" : "") +
          "</div>"
        );
      default:
        return "";
    }
  }

  function renderLesson(param) {
    const lesson = lessonById[param];
    if (!lesson) return renderNotFound();
    const course = courseById[lesson.courseId];
    const idx = lesson.globalIndex;
    const ci = course.lessonOrder.map((l) => l.id).indexOf(lesson.id);
    const prev = ci > 0 ? course.lessonOrder[ci - 1] : null;
    const next = ci < course.lessonOrder.length - 1 ? course.lessonOrder[ci + 1] : null;
    const done = isDone(lesson.id);
    const stats = courseStats(course);
    let moduleTitle = "";
    course.modules.forEach((m) => {
      if (m.lessons.some((l) => l.id === lesson.id)) moduleTitle = m.title;
    });

    if (state.lastLesson !== lesson.id) {
      state.lastLesson = lesson.id;
      saveState();
    }

    setCrumbs([
      { label: L("Katalog", "Catalog"), href: "#/courses" },
      { label: course.title, href: "#/course/" + course.id },
      { label: lesson.title }
    ]);
    document.title = lesson.title + L(" — PRISM", " - PRISM");

    viewEl.innerHTML =
      '<div class="lesson-shell">' +
        '<div class="lesson-main">' +
          L('<div class="lesson-crumbs"><a href="#/courses">Katalog</a><span>/</span><a href="#/course/', "<div class=\"lesson-crumbs\"><a href=\"#/courses\">Catalog</a><span>/</span><a href=\"#/course/") + course.id + '">' + course.title + "</a><span>/</span><span>" + moduleTitle + "</span></div>" +
          '<div class="lesson-header">' +
            "<h1>" + lesson.title + "</h1>" +
            '<p class="lesson-sub">' + lesson.summary + "</p>" +
            '<div class="lesson-meta"><span>' + WI("clock") + lesson.minutes + ' min</span><span>' + WI("spark") + "+" + lesson.xp + ' XP</span><span>' + WI("target") + course.level + "</span></div>" +
          "</div>" +
          '<div class="lesson-body">' + lesson.blocks.map(renderBlock).join("") + "</div>" +
          '<div class="lesson-footer">' +
            '<div class="lesson-nav">' +
              (prev ? '<a href="#/lesson/' + prev.id + '">' + WI("arrowLeft") + L(" Poprzednia</a>", " Previous</a>") : "") +
              (next ? '<a href="#/lesson/' + next.id + L('">Następna ', "\">Next ") + WI("arrowRight") + "</a>" : "") +
            "</div>" +
            '<button class="btn btn--primary complete-btn ' + (done ? "is-done" : "") + '" data-action="toggle-lesson" data-lesson="' + lesson.id + '">' + (done ? WI("check") + L(" Ukończona", " Completed") : L("Oznacz jako ukończoną", "Mark complete")) + "</button>" +
          "</div>" +
        "</div>" +

        '<aside class="lesson-aside">' +
          '<div class="aside-card">' +
            L('<div class="ac-head"><span>Kurs</span><strong>', "<div class=\"ac-head\"><span>Course</span><strong>") + stats.done + "/" + stats.total + "</strong></div>" +
            '<div class="aside-lessons">' +
              course.lessonOrder.map((l, i) => (
                '<a class="aside-lesson ' + (l.id === lesson.id ? "is-active " : "") + ' ' + (isDone(l.id) ? "is-done" : "") + '" href="#/lesson/' + l.id + '">' +
                  '<span class="al-num">' + pad2(i + 1) + '</span><span class="al-dot"></span><span class="al-title">' + l.title + '</span><span class="al-xp">' + l.minutes + " min</span>" +
                "</a>"
              )).join("") +
            "</div>" +
          "</div>" +
          '<div class="aside-card notes-card">' +
            L('<div class="ac-head"><span>Twoje notatki</span><strong>lokalnie</strong></div>', "<div class=\"ac-head\"><span>Your notes</span><strong>local</strong></div>") +
            L('<textarea data-role="notes" placeholder="Zapisuj skróty, ustawienia, własne wnioski…">', "<textarea data-role=\"notes\" placeholder=\"Save shortcuts, settings, your own conclusions…\">") + esc(state.notes[lesson.id] || "") + "</textarea>" +
            L('<div class="notes-status"><span>Zapis automatyczny</span><span class="saved" data-role="saved">Zapisano</span></div>', "<div class=\"notes-status\"><span>Auto-save</span><span class=\"saved\" data-role=\"saved\">Saved</span></div>") +
          "</div>" +
        "</aside>" +
      "</div>";

    const notes = viewEl.querySelector('[data-role="notes"]');
    if (notes) {
      const saved = viewEl.querySelector('[data-role="saved"]');
      let timer = null;
      notes.addEventListener("input", () => {
        saved.classList.remove("is-visible");
        clearTimeout(timer);
        timer = setTimeout(() => {
          state.notes[lesson.id] = notes.value;
          saveState();
          saved.classList.add("is-visible");
          setTimeout(() => saved.classList.remove("is-visible"), 1600);
        }, 450);
      });
    }

    const asideHead = viewEl.querySelector(".aside-card .ac-head");
    if (asideHead) {
      asideHead.addEventListener("click", () => {
        asideHead.parentElement.classList.toggle("is-open");
      });
    }
  }

  /* ============================================================
     QUIZ
     ============================================================ */
  let lastQuizAttempt = null;

  function quizResultLabel(pct) {
    if (pct === 100) return L("Bezbłędnie. Ten materiał masz w palcach.", "Flawlessly. This material is in your fingertips.");
    if (pct >= 75) return L("Dobra robota. Zostało kilka drobnych luk.", "Good job. There are a few small gaps left.");
    if (pct >= 50) return L("Podstawa jest. Wróć do tematów, które sprawiły trudność.", "The basis is there. Go back to the topics that were difficult.");
    return L("Spokojnie — to dopiero początek. Przeczytaj lekcje jeszcze raz i spróbuj ponownie.", "Don't worry — this is just the beginning. Read the lessons again and try again.");
  }

  function renderQuiz(param) {
    const course = courseById[param];
    if (!course) return renderNotFound();
    const quiz = course.quiz;
    const answered = lastQuizAttempt && lastQuizAttempt.courseId === course.id;
    setCrumbs([
      { label: L("Katalog", "Catalog"), href: "#/courses" },
      { label: course.title, href: "#/course/" + course.id },
      { label: "Quiz" }
    ]);
    document.title = L("Quiz — ", "Quiz - ") + course.title + L(" — PRISM", " - PRISM");

    if (answered) {
      const answers = lastQuizAttempt.answers;
      let correct = 0;
      quiz.questions.forEach((q, qi) => { if (answers[qi] === q.answer) correct++; });
      const pct = Math.round((correct / quiz.questions.length) * 100);
      const best = state.quizzes[course.id];

      viewEl.innerHTML =
        '<div class="quiz-shell">' +
          '<div class="lesson-crumbs"><a href="#/course/' + course.id + '">' + course.title + L('</a><span>/</span><span>Wynik quizu</span></div>', "</a><span>/</span><span>Quiz result</span></div>") +
          '<div class="quiz-result">' +
            '<div class="eyebrow" style="justify-content:center;margin-bottom:18px">' + quiz.title + "</div>" +
            '<div class="qr-score">' + correct + "<span>/" + quiz.questions.length + "</span></div>" +
            "<h2>" + (pct >= 75 ? L("Mocny wynik.", "Strong result.") : pct >= 50 ? L("Jest dobrze.", "It's good.") : L("Jeszcze raz.", "Once again.")) + "</h2>" +
            "<p>" + quizResultLabel(pct) + L(" Najlepszy wynik: ", " Highest score: ") + (best ? best.correct + "/" + best.total : correct + "/" + quiz.questions.length) + " · +" + correct * 15 + L(" XP w tej próbie.</p>", " XP in this attempt.</p>") +
            '<div class="qr-actions">' +
              L('<button class="btn btn--primary" data-action="quiz-retry">Spróbuj ponownie</button>', "<button class=\"btn btn--primary\" data-action=\"quiz-retry\">Try again</button>") +
              '<a class="btn btn--ghost" href="#/course/' + course.id + L('">Wróć do kursu</a>', "\">Back to course</a>") +
            "</div>" +
          "</div>" +
          L('<div style="margin-top:28px"><div class="catalog-section-head"><h2>Przegląd odpowiedzi</h2><span class="line"></span><span class="n">', "<div style=\"margin-top:28px\"><div class=\"catalog-section-head\"><h2>Answer overview</h2><span class=\"line\"></span><span class=\"n\">") + correct + " / " + quiz.questions.length + "</span></div>" +
            quiz.questions.map((q, qi) => {
              const chosen = answers[qi];
              return (
                '<div class="quiz-question">' +
                  L('<div class="qq-num">Pytanie ', "<div class=\"qq-num\">Question ") + pad2(qi + 1) + " · " + (chosen === q.answer ? L('<span style="color:var(--mint)">poprawna</span>', "<span style=\"color:var(--mint)\">correct</span>") : L('<span style="color:var(--red)">błędna</span>', "<span style=\"color:var(--red)\">incorrect</span>")) + "</div>" +
                  "<h2>" + q.q + "</h2>" +
                  '<div class="quiz-options">' +
                    q.options.map((opt, oi) => {
                      let cls = "";
                      if (oi === q.answer) cls = "is-correct";
                      else if (oi === chosen) cls = "is-wrong";
                      return '<div class="quiz-option ' + cls + '"><span class="qo-mark">' + String.fromCharCode(65 + oi) + "</span><span>" + opt + "</span></div>";
                    }).join("") +
                  "</div>" +
                  L('<div class="quiz-explain"><strong>Dlaczego:</strong> ', "<div class=\"quiz-explain\"><strong>Why:</strong> ") + q.explain + "</div>" +
                "</div>"
              );
            }).join("") +
          "</div>" +
        "</div>";
      return;
    }

    viewEl.innerHTML =
      '<div class="quiz-shell">' +
        '<div class="lesson-crumbs"><a href="#/course/' + course.id + '">' + course.title + '</a><span>/</span><span>Quiz</span></div>' +
        '<div class="page-head" style="margin-bottom:20px">' +
          L('<div><div class="eyebrow" style="margin-bottom:12px">Sprawdzenie wiedzy</div>', "<div><div class=\"eyebrow\" style=\"margin-bottom:12px\">Knowledge Check</div>") +
          "<h1>" + quiz.title + "</h1>" +
          "<p>" + questionsLabel(quiz.questions.length) + L(" · jedna poprawna odpowiedź · bez limitu czasu. Możesz wracać do quizu wielokrotnie.</p></div>", " · one correct answer · no time limit. You can return to the quiz multiple times.</p></div>") +
        "</div>" +
        '<div class="quiz-progress-bar"><span data-role="qbar" style="width:0%"></span></div>' +
        '<form id="quizForm" data-course="' + course.id + '">' +
          quiz.questions.map((q, qi) => (
            '<div class="quiz-question">' +
              L('<div class="qq-num">Pytanie ', "<div class=\"qq-num\">Question ") + pad2(qi + 1) + L(" z ", " of ") + pad2(quiz.questions.length) + "</div>" +
              "<h2>" + q.q + "</h2>" +
              '<div class="quiz-options">' +
                q.options.map((opt, oi) => (
                  '<label class="quiz-option"><input type="radio" name="q' + qi + '" value="' + oi + '"><span class="qo-mark">' + String.fromCharCode(65 + oi) + "</span><span>" + opt + "</span></label>"
                )).join("") +
              "</div>" +
            "</div>"
          )).join("") +
          '<div class="quiz-actions">' +
            '<span class="qa-count" data-role="qcount">0 / ' + quiz.questions.length + L(" odpowiedzi</span>", " answered</span>") +
            L('<button type="submit" class="btn btn--primary">Sprawdź odpowiedzi ', "<button type=\"submit\" class=\"btn btn--primary\">Check answers ") + WI("arrowRight") + "</button>" +
          "</div>" +
        "</form>" +
      "</div>";

    const form = document.getElementById("quizForm");
    const bar = viewEl.querySelector('[data-role="qbar"]');
    const count = viewEl.querySelector('[data-role="qcount"]');
    form.addEventListener("change", () => {
      const n = quiz.questions.filter((_, i) => form.querySelector('input[name="q' + i + '"]:checked')).length;
      bar.style.width = Math.round((n / quiz.questions.length) * 100) + "%";
      count.textContent = n + " / " + quiz.questions.length + L(" odpowiedzi", " answered");
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const answers = quiz.questions.map((_, i) => {
        const v = fd.get("q" + i);
        return v === null ? null : Number(v);
      });
      const missing = answers.indexOf(null);
      if (missing !== -1) {
        toast(L("Odpowiedz na wszystkie pytania.", "Answer all questions."));
        const target = form.querySelectorAll(".quiz-question")[missing];
        if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      let correct = 0;
      answers.forEach((a, i) => { if (a === quiz.questions[i].answer) correct++; });
      const beforeAch = unlockedSet();
      const beforeLvl = levelInfo(computeXP()).index;
      const prev = state.quizzes[course.id] || { correct: 0, total: quiz.questions.length, attempts: 0 };
      state.quizzes[course.id] = {
        correct: Math.max(prev.correct || 0, correct),
        total: quiz.questions.length,
        date: dateKey(new Date()),
        attempts: (prev.attempts || 0) + 1
      };
      markToday();
      saveState();
      updateChrome();
      celebrate(beforeAch, beforeLvl);
      toast(L("Quiz ukończony · ", "Quiz Complete · ") + correct + "/" + quiz.questions.length + " · +" + correct * 15 + " XP");
      lastQuizAttempt = { courseId: course.id, answers: answers };
      renderQuiz(course.id);
      window.scrollTo(0, 0);
    });
  }

  /* ============================================================
     ŚCIĄGAWKA
     ============================================================ */
  function renderCheatsheet() {
    setCrumbs([{ label: L("Ściągawka", "Cheat Sheet") }]);
    viewEl.innerHTML =
      '<div class="page-head">' +
        L("<div><div class=\"eyebrow\" style=\"margin-bottom:14px\">Referencja</div>", "<div><div class=\"eyebrow\" style=\"margin-bottom:14px\">Reference</div>") +
        L("<h1>Ściągawka <em>Vulkan.</em></h1>", "<h1>The <em>Vulkan cheat sheet.</em></h1>") +
        L("<p>Najważniejsze obiekty, formaty i etapy pipeline'u w jednym miejscu. To materiał do czytania i notowania — kod piszesz i uruchamiasz w Visual Studio.</p></div>", "<p>The most important objects, formats and pipeline stages in one place. It's material for reading and taking notes — you write the code and run it in Visual Studio.</p></div>") +
      "</div>" +

      '<div class="cheat-grid">' +
        '<div class="panel">' +
          L('<div class="panel-head"><h2>Pipeline graficzny</h2><span class="panel-link">kolejność</span></div>', "<div class=\"panel-head\"><h2>Graphic pipeline</h2><span class=\"panel-link\">order</span></div>") +
          '<div class="panel-body"><ol class="step-list">' +
            L("<li><strong>Input assembly</strong> — binding descriptions i atrybuty wierzchołków.</li>", "<li><strong>Input assembly</strong> — binding descriptions and vertex attributes.</li>") +
            L("<li><strong>Vertex shader</strong> — SPIR-V, pozycja do clip space, normalne, UV.</li>", "<li><strong>Vertex shader</strong> — SPIR-V, clip space position, normal, UV.</li>") +
            L("<li><strong>Tessellation / geometry</strong> — etapy opcjonalne, własne pipeline'y.</li>", "<li><strong>Tessellation / geometry</strong> — optional stages, own pipelines.</li>") +
            L("<li><strong>Rasterizer</strong> — trójkąty na fragmenty, culling, viewport.</li>", "<li><strong>Rasterizer</strong> — triangles into fragments, culling, viewport.</li>") +
            L("<li><strong>Fragment shader</strong> — kolor, światło, tekstury i materiały.</li>", "<li><strong>Fragment shader</strong> — color, light, textures and materials.</li>") +
            L("<li><strong>Color / depth</strong> — blend, test głębi i zapis do attachmentów.</li>", "<li><strong>Color / depth</strong> — blend, depth test and saving to attachments.</li>") +
          "</ol></div>" +
        "</div>" +

        '<div class="panel">' +
          L('<div class="panel-head"><h2>Formaty, które warto znać</h2><span class="panel-link">VkFormat</span></div>', "<div class=\"panel-head\"><h2>Formats worth knowing</h2><span class=\"panel-link\">VkFormat</span></div>") +
          '<div class="panel-body"><div class="shortcut-table">' +
            L('<div class="shortcut-row"><span>R8G8B8A8_UNORM</span><div class="keys">dane liniowe</div></div>', "<div class=\"shortcut-row\"><span>R8G8B8A8_UNORM</span><div class=\"keys\">linear data</div></div>") +
            '<div class="shortcut-row"><span>R8G8B8A8_SRGB</span><div class="keys">albedo</div></div>' +
            '<div class="shortcut-row"><span>R16G16B16A16_SFLOAT</span><div class="keys">HDR</div></div>' +
            L('<div class="shortcut-row"><span>D32_SFLOAT</span><div class="keys">głębia</div></div>', "<div class=\"shortcut-row\"><span>D32_SFLOAT</span><div class=\"keys\">depth</div></div>") +
            L('<div class="shortcut-row"><span>BC7_UNORM_BLOCK</span><div class="keys">kolor</div></div>', "<div class=\"shortcut-row\"><span>BC7_UNORM_BLOCK</span><div class=\"keys\">color</div></div>") +
            L('<div class="shortcut-row"><span>BC5_UNORM_BLOCK</span><div class="keys">normalne</div></div>', "<div class=\"shortcut-row\"><span>BC5_UNORM_BLOCK</span><div class=\"keys\">normal</div></div>") +
          "</div></div>" +
        "</div>" +

        '<div class="panel">' +
          L('<div class="panel-head"><h2>VkResult i walidacja</h2><span class="panel-link">C++</span></div>', "<div class=\"panel-head\"><h2>VkResult and validation</h2><span class=\"panel-link\">C++</span></div>") +
          '<div class="panel-body"><ul class="clean-list">' +
            L("<li><code>VK_SUCCESS</code> — sukces; każdy inny kod obsłuż jawnie.</li>", "<li><code>VK_SUCCESS</code> — success; handle any other code explicitly.</li>") +
            L("<li><code>VK_ERROR_DEVICE_LOST</code> — GPU reset; odtwórz device i zasoby.</li>", "<li><code>VK_ERROR_DEVICE_LOST</code> — GPU reset; restore device and resources.</li>") +
            L("<li><code>VK_ERROR_OUT_OF_DATE_KHR</code> — odtwórz swapchain.</li>", "<li><code>VK_ERROR_OUT_OF_DATE_KHR</code> — recreate swapchain.</li>") +
            L("<li><code>VK_LAYER_KHRONOS_validation</code> — włącz na etapie debugowania.</li>", "<li><code>VK_LAYER_KHRONOS_validation</code> — enable during debugging stage.</li>") +
            L("<li><code>vkDebugUtilsMessengerEXT</code> — komunikaty z nazwami obiektów.</li>", "<li><code>vkDebugUtilsMessengerEXT</code> — messages with object names.</li>") +
          "</ul></div>" +
        "</div>" +

        '<div class="panel">' +
          L('<div class="panel-head"><h2>Layouty obrazów</h2><span class="panel-link">bariery</span></div>', "<div class=\"panel-head\"><h2>Image layouts</h2><span class=\"panel-link\">barriers</span></div>") +
          '<div class="panel-body"><ul class="clean-list">' +
            L("<li><code>UNDEFINED</code> — zawartość nieistotna; tylko na start.</li>", "<li><code>UNDEFINED</code> — irrelevant content; just for starters.</li>") +
            L("<li><code>COLOR_ATTACHMENT_OPTIMAL</code> — zapis koloru.</li>", "<li><code>COLOR_ATTACHMENT_OPTIMAL</code> — color save.</li>") +
            L("<li><code>DEPTH_STENCIL_ATTACHMENT_OPTIMAL</code> — głębia.</li>", "<li><code>DEPTH_STENCIL_ATTACHMENT_OPTIMAL</code> — depth.</li>") +
            L("<li><code>SHADER_READ_ONLY_OPTIMAL</code> — tekstura w shaderze.</li>", "<li><code>SHADER_READ_ONLY_OPTIMAL</code> — texture in shader.</li>") +
            L("<li><code>TRANSFER_DST_OPTIMAL</code> — transfer danych.</li>", "<li><code>TRANSFER_DST_OPTIMAL</code> — data transfer.</li>") +
            L("<li><code>PRESENT_SRC_KHR</code> — gotowe do prezentacji.</li>", "<li><code>PRESENT_SRC_KHR</code> — ready for presentation.</li>") +
          "</ul></div>" +
        "</div>" +

        '<div class="panel">' +
          L('<div class="panel-head"><h2>Debug checklist</h2><span class="panel-link">zanim zgadniesz</span></div>', "<div class=\"panel-head\"><h2>Debug checklist</h2><span class=\"panel-link\">before you guess</span></div>") +
          '<div class="panel-body"><ul class="clean-list">' +
            L("<li>Włącz validation layers i best practices.</li>", "<li>Enable validation layers and best practices.</li>") +
            L("<li>Sprawdź każdy <code>VkResult</code> — nie tylko ostatni.</li>", "<li>Check every <code>VkResult</code> — not just the last one.</li>") +
            L("<li>Nazwij obiekty przez <code>VK_EXT_debug_utils</code>.</li>", "<li>Name objects with <code>VK_EXT_debug_utils</code>.</li>") +
            L("<li>Dopasuj stage i access mask w barierze.</li>", "<li>Adjust stage and access mask in barrier.</li>") +
            L("<li>Zweryfikuj layout obrazu przed odczytem.</li>", "<li>Verify image layout before reading.</li>") +
            L("<li>Ustaw viewport i scissor po resize.</li>", "<li>Set viewport and scissor after resize.</li>") +
          "</ul></div>" +
        "</div>" +

        '<div class="panel">' +
          L('<div class="panel-head"><h2>Słownik</h2><span class="panel-link">pojęcia</span></div>', "<div class=\"panel-head\"><h2>Dictionary</h2><span class=\"panel-link\">concepts</span></div>") +
          '<div class="panel-body"><ul class="clean-list">' +
            L("<li><strong>Instance</strong> — kontekst aplikacji, warstw i rozszerzeń.</li>", "<li><strong>Instance</strong> — context of applications, layers and extensions.</li>") +
            L("<li><strong>Physical device</strong> — konkretne GPU w systemie.</li>", "<li><strong>Physical device</strong> — specific GPU in the system.</li>") +
            L("<li><strong>Logical device</strong> — interfejs, przez który nagrywasz pracę.</li>", "<li><strong>Logical device</strong> — the interface through which you record your work.</li>") +
            L("<li><strong>Swapchain</strong> — obrazy prezentowane na ekranie.</li>", "<li><strong>Swapchain</strong> — images presented on the screen.</li>") +
            L("<li><strong>Descriptor set</strong> — zestaw bindingów dla shaderów.</li>", "<li><strong>Descriptor set</strong> — a set of bindings for shaders.</li>") +
            L("<li><strong>BLAS / TLAS</strong> — akceleratory promieni w ray tracingu.</li>", "<li><strong>BLAS / TLAS</strong> — ray accelerators in ray tracing.</li>") +
          "</ul></div>" +
        "</div>" +
      "</div>";
  }

  /* ============================================================
     ODZNAKI
     ============================================================ */
  function renderBadges() {
    setCrumbs([{ label: L("Odznaki", "Badges") }]);
    const xp = computeXP();
    const lvl = levelInfo(xp);
    const unlocked = D.achievements.filter((a) => isUnlocked(a));

    viewEl.innerHTML =
      '<div class="page-head">' +
        L("<div><div class=\"eyebrow\" style=\"margin-bottom:14px\">Postęp</div>", "<div><div class=\"eyebrow\" style=\"margin-bottom:14px\">Progress</div>") +
        L("<h1>Odznaki i <em>poziomy.</em></h1>", "<h1>Badges and <em>levels.</em></h1>") +
        L("<p>Postęp zapisuje się lokalnie w przeglądarce. Wracasz w każdej chwili — na tym samym urządzeniu.</p></div>", "<p>Progress is saved locally in the browser. Come back anytime — on the same device.</p></div>") +
        '<div class="head-actions"><span class="chip">' + unlocked.length + " / " + D.achievements.length + L(" odznak</span></div>", " badges</span></div>") +
      "</div>" +

      '<div class="panel" style="margin-bottom:22px">' +
        L('<div class="panel-head"><h2>Drabinka poziomów</h2><span class="panel-link">', "<div class=\"panel-head\"><h2>Level Ladder</h2><span class=\"panel-link\">") + xp + " XP</span></div>" +
        '<div class="panel-body"><div class="level-ladder">' +
          LEVELS.map((l, i) => {
            const reached = xp >= l.min;
            return (
              '<div class="ladder-item ' + (i === lvl.index ? "is-current" : "") + " " + (reached ? "is-reached" : "") + '">' +
                '<span class="ladder-dot">' + (reached ? WI("check") : pad2(i + 1)) + "</span>" +
                '<span class="ladder-name">' + l.name + "</span>" +
                '<span class="ladder-xp">' + l.min + " XP</span>" +
              "</div>"
            );
          }).join("") +
        "</div></div>" +
      "</div>" +

      '<div class="badge-grid">' +
        D.achievements.map((a) => {
          const open = isUnlocked(a);
          return (
            '<div class="badge-card ' + (open ? "is-unlocked" : "is-locked") + '">' +
              '<div class="badge-icon">' + WI(open ? a.icon : "lock") + "</div>" +
              "<h3>" + a.title + "</h3>" +
              "<p>" + a.desc + "</p>" +
              '<div class="badge-state">' + (open ? WI("check") + L(" Zdobyta", " Earned") : L("Do zdobycia", "Obtainable")) + "</div>" +
            "</div>"
          );
        }).join("") +
      "</div>";
  }

  /* ============================================================
     ROUTER
     ============================================================ */
  function renderNotFound() {
    setCrumbs([{ label: L("Nie znaleziono", "Not found") }]);
    viewEl.innerHTML =
      '<div class="empty-state" style="margin-top:60px">' + WI("compass") +
        L("<h3>Ten plik jeszcze nie istnieje</h3><p>Wygląda na to, że adres prowadzi donikąd. Wróć do panelu nauki.</p>", "<h3>This file does not exist yet</h3><p>The address appears to lead nowhere. Return to the science panel.</p>") +
        L('<a class="btn btn--primary" href="#/dashboard">Wróć do dashboardu</a>', "<a class=\"btn btn--primary\" href=\"#/dashboard\">Go back to dashboard</a>") +
      "</div>";
  }

  function parseRoute() {
    const raw = location.hash.replace(/^#\/?/, "");
    const parts = raw.split("/").filter(Boolean);
    return { view: parts[0] || "dashboard", param: parts[1] || "" };
  }

  function render(preserveScroll) {
    if (!viewEl) return;
    const y = window.scrollY;
    const route = parseRoute();
    if (route.view !== "quiz") lastQuizAttempt = null;
    appEl.classList.remove("is-menu-open");
    window.scrollTo(0, 0);

    switch (route.view) {
      case "dashboard": renderDashboard(); break;
      case "courses": renderCatalog(); break;
      case "path": renderPath(route.param); break;
      case "course": renderCourse(route.param); break;
      case "lesson": renderLesson(route.param); break;
      case "quiz": renderQuiz(route.param); break;
      case "cheatsheet": renderCheatsheet(); break;
      case "badges": renderBadges(); break;
      default: renderNotFound();
    }

    const sectionMap = {
      dashboard: "dashboard", courses: "courses", course: "courses", lesson: "courses",
      quiz: "courses", path: "courses", cheatsheet: "cheatsheet", badges: "badges"
    };
    setActiveNav(sectionMap[route.view] || "dashboard");
    updateChrome();

    const staticTitles = {
      dashboard: L("Panel nauki — PRISM", "Learning Panel — PRISM"),
      courses: L("Katalog kursów — PRISM", "Course Catalog — PRISM"),
      cheatsheet: L("Ściągawka — PRISM", "Cheat Sheet — PRISM"),
      badges: L("Odznaki — PRISM", "Badges — PRISM")
    };
    if (staticTitles[route.view]) {
      document.title = staticTitles[route.view];
    } else if (route.view === "path") {
      const path = pathById[route.param];
      document.title = path ? path.title + L(" — ścieżka — PRISM", " - path — PRISM") : L("Nie znaleziono — PRISM", "Not found — PRISM");
    } else if (!/^(course|lesson|quiz)$/.test(route.view)) {
      document.title = L("Nie znaleziono — PRISM", "Not found — PRISM");
    }

    if (preserveScroll) {
      window.scrollTo(0, y);
    } else {
      window.scrollTo(0, 0);
    }
  }

  /* ============================================================
     AKCJE
     ============================================================ */
  function toggleLessonCompletion(id) {
    const lesson = lessonById[id];
    if (!lesson) return;
    const beforeAch = unlockedSet();
    const beforeLvl = levelInfo(computeXP()).index;
    const course = courseById[lesson.courseId];
    const idx = state.completed.indexOf(id);
    const nowDone = idx === -1;
    if (nowDone) {
      state.completed.push(id);
      markToday();
    } else {
      state.completed.splice(idx, 1);
    }
    saveState();
    toast(nowDone
      ? "+" + lesson.xp + L(" XP · Ukończono: <strong>", " XP · Completed: <strong>") + lesson.title + "</strong>"
      : L("Cofnięto ukończenie lekcji", "Lesson completion undone"));
    if (nowDone && courseStats(course).done === course.lessonOrder.length) {
      setTimeout(() => toast(L("Kurs ukończony: <strong>", "Course completed: <strong>") + course.title + "</strong>"), 520);
    }
    updateChrome();
    celebrate(beforeAch, beforeLvl);
    render(true);
  }

  document.addEventListener("click", (e) => {
    const menuBtn = e.target.closest('[data-action="menu"]');
    if (menuBtn) {
      appEl.classList.toggle("is-menu-open");
      return;
    }
    if (e.target.closest(".app-overlay")) {
      appEl.classList.remove("is-menu-open");
      return;
    }
    const toggle = e.target.closest('[data-action="toggle-lesson"]');
    if (toggle) {
      e.preventDefault();
      toggleLessonCompletion(toggle.dataset.lesson);
      return;
    }
    if (e.target.closest('[data-action="quiz-retry"]')) {
      lastQuizAttempt = null;
      render();
      return;
    }
    if (e.target.closest('[data-action="clear-filters"]')) {
      catalogState.path = "all";
      catalogState.level = "all";
      catalogState.q = "";
      render();
      return;
    }
    if (e.target.closest('[data-action="open-search"]')) {
      openPalette();
      return;
    }
    if (e.target.closest(".sidebar a")) {
      appEl.classList.remove("is-menu-open");
    }
    if (e.target.closest('[data-action="close-search"]') || e.target === paletteEl) {
      closePalette();
    }
  });

  /* ============================================================
     PALETA WYSZUKIWANIA
     ============================================================ */
  const paletteEl = document.getElementById("palette");
  const paletteInput = document.getElementById("paletteInput");
  const paletteResults = document.getElementById("paletteResults");
  let paletteItems = [];
  let paletteIndex = 0;

  function buildPalette(query) {
    const q = norm(query.trim());
    const items = [];
    D.courses.forEach((c) => {
      const hay = norm(c.title + " " + c.subtitle + " " + c.level);
      if (!q || hay.indexOf(q) !== -1) {
        items.push({ kind: L("Kurs", "Course"), label: c.title, meta: c.level + " · " + lessonsLabel(c.lessonOrder.length), href: "#/course/" + c.id, icon: "book" });
      }
    });
    allLessons.forEach((l) => {
      const course = courseById[l.courseId];
      const hay = norm(l.title + " " + l.summary + " " + course.title);
      if (!q || hay.indexOf(q) !== -1) {
        items.push({ kind: L("Lekcja", "Lesson"), label: l.title, meta: course.title + " · " + l.minutes + " min", href: "#/lesson/" + l.id, icon: "play" });
      }
    });
    return items.slice(0, 18);
  }

  function renderPalette(query) {
    paletteItems = buildPalette(query);
    paletteIndex = 0;
    if (!paletteItems.length) {
      paletteResults.innerHTML = L('<div class="palette-empty">Brak wyników. Spróbuj „shader”, „tekstury” albo „ray tracing”.</div>', "<div class=\"palette-empty\">No results. Try 'shader', 'texture' or 'ray tracing'.</div>");
      return;
    }
    paletteResults.innerHTML = paletteItems.map((item, i) => (
      '<a class="palette-item ' + (i === 0 ? "is-selected" : "") + '" data-palette-index="' + i + '" href="' + item.href + '">' +
        '<span class="pi-icon">' + WI(item.icon) + "</span>" +
        "<span>" + item.label + "</span>" +
        '<span class="pi-meta">' + item.kind + " · " + item.meta + "</span>" +
      "</a>"
    )).join("");
  }

  function setPaletteSelection(index) {
    const items = $$(".palette-item", paletteResults);
    if (!items.length) return;
    paletteIndex = (index + items.length) % items.length;
    items.forEach((el, i) => el.classList.toggle("is-selected", i === paletteIndex));
    items[paletteIndex].scrollIntoView({ block: "nearest" });
  }

  function openPalette() {
    if (!paletteEl) return;
    paletteEl.classList.add("is-open");
    paletteInput.value = "";
    renderPalette("");
    setTimeout(() => paletteInput.focus(), 30);
  }

  function closePalette() {
    if (!paletteEl) return;
    paletteEl.classList.remove("is-open");
  }

  if (paletteInput) {
    paletteInput.addEventListener("input", () => renderPalette(paletteInput.value));
    paletteInput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setPaletteSelection(paletteIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setPaletteSelection(paletteIndex - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (paletteItems[paletteIndex]) {
          location.hash = paletteItems[paletteIndex].href.replace(/^#/, "");
          closePalette();
        }
      }
    });
  }

  if (paletteResults) {
    paletteResults.addEventListener("click", (e) => {
      if (e.target.closest(".palette-item")) closePalette();
    });
  }

  document.addEventListener("keydown", (e) => {
    const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
    const typing = tag === "input" || tag === "textarea" || tag === "select";
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (paletteEl.classList.contains("is-open")) closePalette();
      else openPalette();
      return;
    }
    if (e.key === "/" && !typing && !paletteEl.classList.contains("is-open")) {
      e.preventDefault();
      openPalette();
      return;
    }
    if (e.key === "Escape") {
      closePalette();
      appEl.classList.remove("is-menu-open");
    }
  });

  /* ============================================================
     START
     ============================================================ */
  $$("[data-icon]").forEach((el) => { el.innerHTML = WI(el.dataset.icon); });
  if (!location.hash) {
    try { history.replaceState(null, "", "#/dashboard"); } catch (err) { location.hash = "#/dashboard"; }
  }
  window.addEventListener("hashchange", () => render());
  render();

})();
