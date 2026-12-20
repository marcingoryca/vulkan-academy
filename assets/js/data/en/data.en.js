/* ============================================================
   PRISM — English data: paths and achievements
   Loaded after data.js and before i18n.js.
   ============================================================ */
window.VULKAN_DATA = window.VULKAN_DATA || {};

window.VULKAN_DATA.enPaths = [
  {
    "id": "core",
    "label": "Track 01",
    "title": "Vulkan — foundations",
    "accent": "indigo",
    "description": "Start with the explicit API model: instance, device, swapchain, render pass and first triangle. Then memory, textures and light — without hiding the timing.",
    "courses": [
      "fundamenty",
      "pierwszy-trojkat",
      "zasoby",
      "tekstury",
      "swiatlo"
    ]
  },
  {
    "id": "advanced",
    "label": "Track 02",
    "title": "Vulkan — Production",
    "accent": "violet",
    "description": "Frames in flight, descriptors, deferred, HDR and compute. Finally, ray tracing in Vulkan and hybrid rendering with rasterization.",
    "courses": [
      "synchronizacja",
      "deskryptory",
      "nowoczesny-render",
      "wydajnosc",
      "raytracing"
    ]
  }
];

window.VULKAN_DATA.enAchievements = [
  {"id": "first-shader", "title": "First shader", "desc": "Complete your first lesson.", "icon": "spark"},
  {"id": "warm-up", "title": "Warm-up", "desc": "Complete 5 lessons.", "icon": "zap"},
  {"id": "half-way", "title": "Halfway there", "desc": "Complete 20 lessons.", "icon": "target"},
  {"id": "course-clear", "title": "Passed", "desc": "Complete any course in its entirety.", "icon": "award"},
  {"id": "perfect", "title": "Flawless", "desc": "Get 100% on the quiz.", "icon": "star"},
  {"id": "triangle", "title": "First triangle", "desc": "Complete the first triangle course.", "icon": "play"},
  {"id": "frames", "title": "Frame by frame", "desc": "Complete the Timing and Frame course.", "icon": "refresh"},
  {"id": "bindless", "title": "No limits", "desc": "Complete the Efficiency and Scale course.", "icon": "layers"},
  {"id": "raytracer", "title": "Ray tracer", "desc": "Complete the ray tracing course.", "icon": "camera"},
  {"id": "streak", "title": "Rhythm", "desc": "Study 3 days in a row.", "icon": "flame"},
  {"id": "collector", "title": "Collector", "desc": "Complete two courses.", "icon": "layers"},
  {"id": "master", "title": "Master of graphics", "desc": "Complete all lessons on the platform.", "icon": "trophy"}
];
