FULL AI GENERATED PLATFORM at the moment

Use with extreme caution and at own risk

Now in Polish and English (PL / EN language switch)

[Polski](README.md) | **English**

# PRISM — Vulkan academy

A Polish-language, fully static platform for learning graphics rendering in Vulkan — from the first `VkInstance` to ray tracing with `VK_KHR_ray_tracing_pipeline`. The project requires no build step, no npm and no external images: it runs from `index.html`.

> **This is a tutorial-only platform.** It contains no compiler, sandbox or in-browser tests. You copy code from lessons into Visual Studio 2022, compile it and debug it in your own project (with the Vulkan SDK). The platform provides theory, code snippets, quizzes, notes and progress.

## How to run

1. Open `index.html` in a browser (double-click or `file:///.../vulkan-academy/index.html`).
2. Click **Start for free** or **Enter the platform**.
3. Progress, quizzes and notes are saved locally in `localStorage` under `prism.v1`.

No local server is needed. All paths are relative and the graphics are SVG/CSS. The only external element is Google Fonts — without internet the browser falls back to system fonts.

## What the platform includes

- **10 courses** and **40 lessons** in two paths:
  - **Vulkan — foundations** — Vulkan foundations, First triangle, Resources and memory, Textures and materials, Light and shadows.
  - **Vulkan — production** — Synchronisation and frames, Descriptors and pipeline layout, Modern rendering, Performance and scale, Ray tracing in Vulkan.
- Lessons with content blocks: theory, steps, C++/GLSL code snippets, tips, warnings and exercises to do in Visual Studio.
- **Quizzes** (4 questions per course) with explanations and best-score saving.
- **Learning dashboard**: progress, day streak, XP, levels, recommendations.
- **Course catalogue** with path and level filters plus search.
- **Cheat sheet** — a static reference: Vulkan objects, frame cycle, synchronisation, formats, validation, debugging checklist and glossary.
- **Badges** (12) and levels from Novice to Legend.
- **Search** (`Ctrl+K` or `/`) across courses and lessons.
- **Notes** for every lesson, saved automatically.
- Full keyboard support in search and hash-based SPA navigation.

## Project structure

```
vulkan-academy/
├── index.html                  # landing
├── platform.html               # SPA app
├── README.md
├── README.en.md
└── assets/
    ├── css/
    │   └── style.css           # design system, landing, platform
    └── js/
        ├── data.js             # data model, paths, badges, helpers
        ├── courses-01-fundamenty.js
        ├── courses-02-trojkat.js
        ├── courses-03-zasoby.js
        ├── courses-04-tekstury.js
        ├── courses-05-swiatlo.js
        ├── courses-06-synchronizacja.js
        ├── courses-07-deskryptory.js
        ├── courses-08-nowoczesny.js
        ├── courses-09-wydajnosc.js
        ├── courses-10-raytracing.js
        ├── data/
        │   └── en/
        │       ├── data.en.js               # paths and badges (EN)
        │       └── courses-*.en.js          # 10 courses (EN)
        ├── i18n.js             # PL / EN: language switcher, UI dictionary, WL()
        ├── icons.js            # SVG icon set
        ├── platform.js         # routing, views, quizzes, progress
        └── landing.js          # landing page rendering
```

Script order matters: `data.js` → PL courses → `data/en/*` → `i18n.js` → `icons.js` → `landing.js` / `platform.js`.

## Language (PL / EN)

- The `PL | EN` switcher is in the landing header and in the platform's top bar.
- The language choice is saved in `localStorage` under **`prism-lang`**; you can also force it with the `?lang=en` or `?lang=pl` query parameter.
- EN course content lives in `assets/js/data/en/` and loads with `window.WIZJA_LANG = "en"`; `data.js` routes them to `VULKAN_DATA.enCourses` / `enPaths` / `enAchievements`, and `i18n.js` swaps the active data sets and translates the static interface.

## Course map

| Path | Course | Lessons |
| --- | --- | --- |
| Vulkan — foundations | Vulkan foundations | 4 |
| Vulkan — foundations | First triangle | 4 |
| Vulkan — foundations | Resources and memory | 4 |
| Vulkan — foundations | Textures and materials | 4 |
| Vulkan — foundations | Light and shadows | 4 |
| Vulkan — production | Synchronisation and frames | 4 |
| Vulkan — production | Descriptors and pipeline layout | 4 |
| Vulkan — production | Modern rendering | 4 |
| Vulkan — production | Performance and scale | 4 |
| Vulkan — production | Ray tracing in Vulkan | 4 |

Total: 10 courses, 40 lessons, about 35 hours of material and 40 quiz questions.

## Adding content

Courses register themselves through helpers from `window.VD`:

```js
(function () {
  const { p, h, lead, list, steps, tip, warn, note, code, exercise, l, c } = window.VD;

  c({
    id: "nowy-kurs",
    title: "New course",
    subtitle: "Short description.",
    level: "Intermediate",
    hours: 3,
    palette: ["#6366f1", "#ec4899"],
    motif: "buffer",
    icon: "layers",
    description: "Course description.",
    outcomes: ["Outcome 1", "Outcome 2", "Outcome 3"],
    modules: [
      {
        title: "Module",
        lessons: [
          l("x1-01", "Lesson title", 40, 60, "Summary.", [
            lead("Introduction."),
            h("Heading"),
            p("Paragraph."),
            code("C++", "label", "// code snippet"),
            exercise("Exercise", "Task in Visual Studio.", "Criterion 1", "Criterion 2")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz",
      questions: [
        { q: "Question?", options: ["A", "B", "C", "D"], answer: 1, explain: "Explanation." }
      ]
    }
  });
})();
```

After adding a file, add a `<script>` tag in `index.html` and `platform.html`. The course identifier must be on the `courses` list of the chosen path in `data.js`.

## Content rules

- Interface and content in Polish (EN in `assets/js/data/en/`), code and API names in English.
- Each lesson: one concrete skill, a code snippet and an exercise to do outside the platform.
- A quiz always has 4 questions, 4 answers and an `explain` field.
- No compiler, sandbox or in-browser tests — a deliberate design decision.
- No external images; illustrations are SVG and CSS.
- Light theme: blue, purple, pink and indigo.
