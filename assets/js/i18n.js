/* ============================================================
   PRISM — i18n: PL / EN
   - resolves language from ?lang=en|pl or localStorage("prism-lang")
   - swaps VULKAN_DATA PL / EN bundles (Polish canonical vs English bundle)
   - translates static DOM strings (exact text nodes + attributes)
   - exposes WL(pl, en) for dynamic UI strings in platform.js / landing.js
   ============================================================ */
(function () {
  "use strict";

  var KEY = "prism-lang";
  var query = "";
  try { query = new URLSearchParams(location.search).get("lang") || ""; } catch (e) {}
  var saved = "";
  try { saved = localStorage.getItem(KEY) || ""; } catch (e) {}
  var lang = query === "en" || query === "pl" ? query : (saved === "en" ? "en" : "pl");
  var en = lang === "en";

  window.WIZJA_LANG = lang;
  window.PRISM_I18N = { lang: lang, en: en };
  window.WL = function (pl, enText) { return en ? enText : pl; };

  /* ---------- swap data bundles ---------- */
  var D = window.VULKAN_DATA;
  if (D) {
    if (en) {
      if (Array.isArray(D.enCourses)) D.courses = D.enCourses;
      if (Array.isArray(D.enPaths)) D.paths = D.enPaths;
      if (Array.isArray(D.enAchievements)) D.achievements = D.enAchievements;
    }
  }

  document.documentElement.setAttribute("lang", lang);

  var TITLE = {
    landing: { pl: "PRISM — akademia Vulkan", en: "PRISM — Vulkan academy" },
    platform: { pl: "Platforma — PRISM", en: "Platform — PRISM" }
  };
  var DESC = {
    landing: {
      pl: "Naucz się Vulkan od podstaw do zaawansowanego renderu: instance, swapchain, render pass, deskryptory, synchronizacja, compute i ray tracing. Praktyczne tutoriale po polsku.",
      en: "Learn Vulkan from the basics to advanced rendering: instance, swapchain, render pass, descriptors, synchronization, compute and ray tracing. Practical tutorials in English."
    },
    platform: {
      pl: "Platforma nauki Vulkan: instance, swapchain, render pass, deskryptory, synchronizacja, compute i ray tracing. Lekcje i quizy po polsku — kod piszesz w Visual Studio.",
      en: "A Vulkan learning platform: instance, swapchain, render pass, descriptors, synchronization, compute and ray tracing. Lessons and quizzes in English — you write the code in Visual Studio."
    }
  };

  /* ---------- PL -> EN dictionary (static DOM) ---------- */
  var DICT = {
  "PRISM — akademia Vulkan": "PRISM — Vulkan academy",
  "akademia Vulkan": "Vulkan academy",
  "Ścieżki": "Paths",
  "Metoda": "Method",
  "Wejdź do platformy": "Enter the platform",
  "Zacznij naukę": "Start learning",
  "Akademia Vulkan · po polsku": "Vulkan academy · in English",
  "Od pierwszego trójkąta do": "From the first triangle to",
  "pełnej kontroli.": "full control.",
  "Vulkan od absolutnych podstaw po ray tracing. Instance, swapchain, render pass, deskryptory, synchronizacja, compute i promienie — bez kolekcjonowania tutoriali i bez kompilatora w przeglądarce.": "Vulkan from the absolute basics to ray tracing. Instance, swapchain, render pass, descriptors, synchronization, compute and rays — without collecting tutorials and without a compiler in the browser.",
  "Zacznij za darmo": "Start for free",
  "Zobacz program": "See the program",
  "kursów": "courses",
  "lekcji": "lessons",
  "ścieżki": "paths",
  "po polsku": "in English",
  "5 zdarzeń": "5 events",
  "40 lekcji": "40 lessons",
  "· od instancji do ray tracingu": "· from instance to ray tracing",
  "Dwie ścieżki": "Two paths",
  "Jeden interfejs. Dwie": "One interface. Two",
  "drogi.": "paths.",
  "Fundamenty prowadzą od pierwszego `VkInstance` do świateł i tekstur. Produkcja wchodzi tam, gdzie liczą się klatki, deskryptory, pomiar i promienie.": "Foundations lead from the first `VkInstance` to lights and textures. Production comes in where frames, descriptors, measurement and rays count.",
  "Dziesięć kursów.": "Ten courses.",
  "Zero lania wody.": "Zero fluff.",
  "Każda lekcja to konkretny krok pracy GPU. Kod piszesz i uruchamiasz w Visual Studio — platforma daje teorię, którą od razu wykorzystasz.": "Each lesson is a specific step of GPU work. You write the code and run it in Visual Studio — the platform gives you theory that you can use right away.",
  "Uczysz się": "You learn by",
  "rozumieniem,": "understanding,",
  "nie kopiowaniem.": "not copying.",
  "Zamiast godzin teorii dostajesz krótką dawkę wiedzy, quiz i zadanie do wykonania w Visual Studio. Platforma nie kompiluje kodu — Ty masz pełną kontrolę.": "Instead of hours of theory, you get a short dose of knowledge, a quiz and a task to complete in Visual Studio. The platform doesn't compile the code — you have full control.",
  "Czytasz zwięźle": "Read concisely",
  "Każda lekcja to jedna konkretna umiejętność, fragment kodu i typowe błędy. Bez zbędnej teorii.": "Each lesson includes one specific skill, a piece of code and common mistakes. No unnecessary theory.",
  "Piszesz w Visual Studio": "Write in Visual Studio",
  "Kod z lekcji przenosisz do własnego projektu C++. Kompilujesz, uruchamiasz i debugujesz po swojemu.": "You transfer the code from the lesson to your own C++ project. You compile, run and debug your way.",
  "Utrwalasz quizem": "Reinforce with a quiz",
  "Krótki test sprawdza, czy rozumiesz pojęcia. Postęp, notatki i wyniki zapisują się lokalnie.": "A short test checks your understanding of the concepts. Progress, notes and results are saved locally.",
  "Vulkan · jedna klatka": "Vulkan · one frame",
  "warstwy + rozszerzenia": "layers + extensions",
  "GPU i kolejki": "GPU and queues",
  "obrazy prezentacji": "presentation images",
  "attachmenty": "attachments",
  "SPIR-V + stany": "SPIR-V + states",
  "semafory + fence": "semaphores + fence",
  "CPU nagrywa": "CPU records",
  "GPU wykonuje": "GPU executes",
  "Present pokazuje": "Present displays",
  "Ścieżka 02": "Track 02",
  "Od": "From",
  "promienia": "ray",
  "do obrazu.": "to the image.",
  "Nie uczymy kopiowania presetów. Uczymy jawnego modelu: akceleratory, shadery ray generation, closest hit i miss, shader binding table, denoiser i hybrydowy render z rasteryzacją.": "We do not teach copying presets. We teach an explicit model: accelerators, ray generation shaders, closest hit and miss, shader binding table, denoiser and hybrid render with rasterization.",
  "Wejdź w ścieżkę produkcji": "Enter the production path",
  "Formaty": "Formats",
  "Zanim": "Before",
  "zaczniemy.": "we begin.",
  "Najczęstsze pytania osób, które chcą nauczyć się Vulkan świadomie, a nie kolekcjonować tutoriale.": "Frequently asked questions by people who want to learn Vulkan consciously and not collect tutorials.",
  "Czy kurs jest dla zupełnie początkujących?": "Is the course for complete beginners?",
  "W grafice — tak. Zaczynamy od modelu API i pierwszego trójkąta. Zakładamy jednak podstawy C++: zmienne, funkcje, wskaźniki, klasy i RAII. Jeśli ich nie masz, najpierw ogarnij C++ — Vulkan będzie wtedy znacznie prostszy.": "In graphics — yes. We start with the API model and the first triangle. However, we assume the basics of C++: variables, functions, pointers, classes and RAII. If you don't have them, learn C++ first — Vulkan will be much easier.",
  "Czy platforma kompiluje mój kod?": "Does the platform compile my code?",
  "Nie i to celowe. Nie ma tu kompilatora ani playgroundu. Kod z lekcji przenosisz do Visual Studio 2022, kompilujesz i debugujesz we własnym projekcie. Platforma daje teorię, fragmenty kodu, quizy i notatki.": "No, and that's on purpose. There is no compiler or playground here. You transfer the code from the lesson to Visual Studio 2022, compile and debug it in your own project. The platform gives you theory, code snippets, quizzes and notes.",
  "Czego potrzebuję do nauki?": "What do I need to learn?",
  "Windows 10/11, Visual Studio 2022 z workloadem C++ oraz Vulkan SDK. Przyda się GPU ze sterownikiem wspierającym Vulkan 1.3. Ray tracing wymaga rozszerzeń `VK_KHR_ray_tracing_pipeline` i `VK_KHR_acceleration_structure`, ale pierwsze kursy uruchomisz na większości kart.": "Windows 10/11, Visual Studio 2022 with C++ workload and Vulkan SDK. A GPU with a driver supporting Vulkan 1.3 will be useful. Ray tracing requires the `VK_KHR_ray_tracing_pipeline` and `VK_KHR_acceleration_structure` extensions, but you can run the first courses on most cards.",
  "Ile czasu zajmie cała ścieżka?": "How long will the entire path take?",
  "Łącznie to około 36 godzin lekcji i drugie tyle praktyki w Visual Studio. W tempie jednej lekcji dziennie — miesiąc do solidnych podstaw, dwa–trzy do świadomego renderu i ray tracingu. Tempo zależy od Ciebie; platforma pamięta postęp.": "In total, it's about 36 hours of lessons and the same amount of practice in Visual Studio. At the rate of one lesson a day — a month to solid foundations, two-three to conscious rendering and ray tracing. The pace is up to you; the platform remembers progress.",
  "Czy dostanę certyfikat?": "Will I get a certificate?",
  "Platforma zapisuje ukończone lekcje, wyniki quizów, poziom XP i odznaki. To wersja demonstracyjna — generowanie certyfikatów PDF nie jest częścią tego wydania.": "The platform records completed lessons, quiz scores, XP level, and badges. This is a demo version — generating PDF certificates is not part of this release.",
  "Otwórz Visual Studio.": "Open Visual Studio.",
  "I": "And",
  "zacznij.": "begin.",
  "Bez rejestracji, bez karty. Postęp zapisuje się w Twojej przeglądarce, a każdą lekcję możesz wrócić w dowolnym momencie.": "No registration, no card. Your progress is saved in your browser, and you can return to each lesson at any time.",
  "Przejdź do platformy": "Go to the platform",
  "Najpierw program": "First the program",
  "Niezbędnik warsztatowy dla osób, które chcą zrozumieć grafikę. Vulkan, shadery i render bez zbędnych ozdobników.": "A workshop essential for people who want to understand graphics. Vulkan, shaders and render without unnecessary decorations.",
  "Platforma": "Platform",
  "Panel nauki": "Learning panel",
  "Katalog kursów": "Course catalog",
  "Ściągawka": "Cheat Sheet",
  "Odznaki": "Badges",
  "Vulkan — fundamenty": "Vulkan — foundations",
  "Vulkan — produkcja": "Vulkan — production",
  "Fundamenty": "Foundations",
  "Pierwszy trójkąt": "First triangle",
  "Informacje": "Information",
  "Dokumentacja": "Documentation",
  "© 2026 PRISM · akademia Vulkan": "© 2026 PRISM · Vulkan academy",
  "Wersja demonstracyjna — postęp zapisuje się lokalnie w przeglądarce": "Demo version — progress saved locally in the browser",
  "Platforma — PRISM": "Platform — PRISM",
  "Strona główna": "Home",
  "Szukaj…": "Search…",
  "Platforma wymaga włączonego JavaScriptu. Włącz go w przeglądarce, aby korzystać z lekcji i zapisu postępów.": "The platform requires JavaScript to be enabled. Enable it in your browser to use the lessons and record your progress."
};

  var ATTR_DICT = {
  "Paleta kolorów": "Color palette",
  "Kopiuj #6366f1": "Copy #6366f1",
  "Kopiuj #8b5cf6": "Copy #8b5cf6",
  "Kopiuj #ec4899": "Copy #ec4899",
  "Kopiuj #22d3ee": "Copy #22d3ee",
  "Kopiuj #f7f8fd": "Copy #f7f8fd",
  "Nawigacja platformy": "Platform navigation",
  "Otwórz menu": "Open menu",
  "Szukaj. Ctrl K": "Search. Ctrl K",
  "Wyszukiwarka platformy": "Platform search",
  "Szukaj kursu, lekcji, tematu…": "Search courses, lessons, topics…",
  "Szukaj": "Search",
  "Zamknij wyszukiwarkę": "Close search"
};

  function normKey(s) {
    return String(s).replace(/\s+/g, " ").trim();
  }

  function translateTextValue(raw) {
    if (!raw) return raw;
    var trimmed = raw.trim();
    if (!trimmed) return raw;
    var key = normKey(trimmed);
    if (!Object.prototype.hasOwnProperty.call(DICT, key)) return raw;
    var trans = DICT[key];
    if (trimmed === raw) return trans;
    var lead = raw.match(/^\s*/)[0];
    var trail = raw.match(/\s*$/)[0];
    return lead + trans + trail;
  }

  function translateDom(root) {
    if (!en || !root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var node;
    while ((node = walker.nextNode())) {
      var parent = node.parentNode;
      if (!parent) continue;
      var tag = parent.nodeName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA" || tag === "NOSCRIPT") continue;
      var next = translateTextValue(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
    }
    var attrs = ["placeholder", "aria-label", "title", "alt"];
    Array.prototype.forEach.call(root.querySelectorAll("[placeholder],[aria-label],[title],[alt]"), function (el) {
      attrs.forEach(function (a) {
        var val = el.getAttribute(a);
        if (!val) return;
        var key = normKey(val);
        if (ATTR_DICT[key]) el.setAttribute(a, ATTR_DICT[key]);
      });
    });
  }

  /* ---------- meta / title ---------- */
  function applyMeta() {
    var isPlatform = !!document.getElementById("view");
    var t = TITLE[isPlatform ? "platform" : "landing"];
    document.title = t[lang];
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", DESC[isPlatform ? "platform" : "landing"][lang]);
  }

  /* ---------- lang switch ---------- */
  function syncSwitch() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-lang-btn]"), function (btn) {
      var active = btn.getAttribute("data-lang-btn") === lang;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function setLang(next) {
    var target = next === "en" ? "en" : "pl";
    try { localStorage.setItem(KEY, target); } catch (e) {}
    try {
      var url = new URL(location.href);
      url.searchParams.set("lang", target);
      location.href = url.toString();
    } catch (e) {
      location.reload();
    }
  }

  document.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-lang-btn]") : null;
    if (!btn) return;
    var next = btn.getAttribute("data-lang-btn");
    if (next && next !== lang) setLang(next);
  });

  /* ---------- run ---------- */
  if (en) {
    translateDom(document.body);
    applyMeta();
  }
  syncSwitch();

  window.PRISM_TRANSLATE = translateDom;
  window.PRISM_SYNC_LANG = syncSwitch;
})();
