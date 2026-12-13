/* PRISM — kurs 09: Wydajność i skala */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "wydajnosc",
    title: "Wydajność i skala",
    subtitle: "Mierz, zanim zoptymalizujesz. Potem rysuj tysiące obiektów.",
    level: "Zaawansowany",
    hours: 4,
    palette: ["#0ea5e9", "#8b5cf6"],
    motif: "perf",
    icon: "zap",
    description: "Optymalizacja bez pomiaru to zgadywanie. Ten kurs daje narzędzia: walidację i debug utils, RenderDoc, zapytania o czas GPU, rysowanie pośrednie oraz bezpieczną wielowątkowość.",
    outcomes: [
      "Diagnozujesz problemy przez validation layers i debug utils.",
      "Mierzysz czas GPU timestamp queries i czytasz capture w RenderDoc.",
      "Planujesz GPU-driven rendering i nagrywanie komend z wielu wątków."
    ],
    modules: [
      {
        title: "Pomiar",
        lessons: [
          l("v9-01", "Validation layers, debug utils i GPU markers", 48, 60, "Nazwy obiektów i komunikaty, które coś mówią.", [
            lead("Walidacja to kompilator Twojego użycia API. Nie sprawdza, czy obraz wygląda dobrze, ale wychwytuje niezgodne formaty, złe maski dostępu, brakujące bariery i wycieki — zanim zamienią się w losowy czarny ekran."),
            h("Włącz walidację od pierwszego dnia"),
            p("Warstwa <code>VK_LAYER_KHRONOS_validation</code> jest dostarczana z Vulkan SDK. Włączasz ją przy tworzeniu <code>VkInstance</code>, podając nazwę warstwy i rozszerzenie <code>VK_EXT_debug_utils</code>. Samo włączenie warstwy nie wystarczy, żeby zobaczyć komunikaty w konsoli — potrzebny jest jeszcze messenger z funkcją callback."),
            list(
              "<strong>Error</strong> — naruszenie specyfikacji, np. zły layout obrazu w momencie odczytu.",
              "<strong>Warning</strong> — podejrzane, ale legalne użycie, np. nieoptymalny format.",
              "<strong>Performance</strong> — sugestie dotyczące pasma i synchronizacji.",
              "<strong>Verbose</strong> — szczegóły, zwykle wyłączone poza debugowaniem."
            ),
            code("C++", "instancja z walidacją i messengerem", `const char* layers[] = { "VK_LAYER_KHRONOS_validation" };
const char* extensions[] = { VK_EXT_DEBUG_UTILS_EXTENSION_NAME };

VkInstanceCreateInfo ci = {};
ci.sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO;
ci.enabledLayerCount = 1;
ci.ppEnabledLayerNames = layers;
ci.enabledExtensionCount = 1;
ci.ppEnabledExtensionNames = extensions;

VkDebugUtilsMessengerCreateInfoEXT dbg = {};
dbg.sType = VK_STRUCTURE_TYPE_DEBUG_UTILS_MESSENGER_CREATE_INFO_EXT;
dbg.messageSeverity = VK_DEBUG_UTILS_MESSAGE_SEVERITY_WARNING_BIT_EXT
                    | VK_DEBUG_UTILS_MESSAGE_SEVERITY_ERROR_BIT_EXT;
dbg.messageType = VK_DEBUG_UTILS_MESSAGE_TYPE_GENERAL_BIT_EXT
                | VK_DEBUG_UTILS_MESSAGE_TYPE_VALIDATION_BIT_EXT
                | VK_DEBUG_UTILS_MESSAGE_TYPE_PERFORMANCE_BIT_EXT;
dbg.pfnUserCallback = debugCallback;
ci.pNext = &dbg;`),
            h("Nazwy obiektów i znaczniki"),
            p("Anonimowe uchwyty w komunikacie to połowa problemu. Nadaj nazwy urządzeniu, kolejkom, obrazom i pipeline'om przez <code>vkSetDebugUtilsObjectNameEXT</code>. Wtedy walidacja pisze „shadowMap” zamiast losowej liczby, a RenderDoc pokazuje czytelną listę zasobów."),
            p("Do oznaczania zakresu pracy w command bufferze użyj etykiet: <code>vkCmdBeginDebugUtilsLabelEXT</code> i <code>vkCmdEndDebugUtilsLabelEXT</code>. Capture w RenderDoc i profilery pokażą wtedy sekcje „GBuffer”, „Lighting” i „Post”, a nie jedną wielką klatkę. To najtańsza optymalizacja procesu debugowania, jaką możesz zrobić."),
            code("C++", "nazwa obiektu i etykieta zakresu", `VkDebugUtilsObjectNameInfoEXT nameInfo = {};
nameInfo.sType = VK_STRUCTURE_TYPE_DEBUG_UTILS_OBJECT_NAME_INFO_EXT;
nameInfo.objectType = VK_OBJECT_TYPE_IMAGE;
nameInfo.objectHandle = (uint64_t)shadowImage;
nameInfo.pObjectName = "shadowMap";
vkSetDebugUtilsObjectNameEXT(device, &nameInfo);

VkDebugUtilsLabelEXT label = {};
label.sType = VK_STRUCTURE_TYPE_DEBUG_UTILS_LABEL_EXT;
label.pLabelName = "GBuffer";
label.color[0] = 0.4f;
label.color[1] = 0.8f;
label.color[2] = 1.0f;
label.color[3] = 1.0f;
vkCmdBeginDebugUtilsLabelEXT(cmd, &label);
// ... rysowanie geometrii ...
vkCmdEndDebugUtilsLabelEXT(cmd);`),
            tip("Czytaj identyfikator VUID", "Każdy komunikat walidacji ma identyfikator, np. VUID-vkCmdDraw-None-08600. Wpisz go w wyszukiwarce dokumentacji — opis mówi dokładnie, który warunek został złamany."),
            warn("Walidacja jest wolna i nie powinna działać w buildzie produkcyjnym. Włączaj ją flagą kompilacji albo zmienną środowiskową, ale zostaw w kodzie możliwość szybkiego uruchomienia z nią."),
            exercise("Czytelny debug", "Dodaj messenger, nazwij pięć najważniejszych zasobów i opakuj trzy sekcje klatki w etykiety. Uruchom scenę i sprawdź, czy komunikaty wskazują nazwy zamiast uchwytów.", "Messenger odbiera komunikaty", "Zasoby mają nazwy", "Etykiety widać w RenderDoc")
          ]),
          l("v9-02", "RenderDoc i profilowanie GPU", 52, 60, "Capture, timestamp queries i wnioski.", [
            lead("RenderDoc pokazuje klatkę jako listę zdarzeń i pozwala wejść w każdy draw call: zobaczyć shadery, wejścia, wyjścia i stan pipeline'u. To pierwsze narzędzie, po które sięgasz, gdy obraz jest zły, a walidacja milczy."),
            h("Przechwycenie, które coś wnosi"),
            p("Capture rób w momencie, który reprezentuje problem. Klatka z pustą sceną nic nie pokaże. Zamiast klikać po całej klatce, zacznij od pytania: czy geometria trafia do pipeline'u, czy psuje się dopiero w oświetleniu. RenderDoc odpowiada na to w kilku kliknięciach."),
            steps(
              "Otwórz capture i znajdź draw call odpowiadający problematycznemu obiektowi.",
              "Sprawdź mesh viewer — czy wierzchołki i indeksy są poprawne.",
              "Obejrzyj inputy shaderów: bufory, tekstury i uniformy.",
              "Zajrzyj w wyjście etapu, żeby zobaczyć, gdzie wartość przestaje mieć sens.",
              "Porównaj liczbę draw calli i rozmiar zasobów z budżetem klatki."
            ),
            h("Timestamp queries"),
            p("RenderDoc mówi, co się dzieje, ale nie ile to kosztuje. Do pomiaru czasu GPU użyj <code>VK_QUERY_TYPE_TIMESTAMP</code>. Tworzysz pulę zapytań, resetujesz ją na początku command buffera i zapisujesz znaczniki w wybranych miejscach. Wynik odczytujesz asynchronicznie, kilka klatek później, żeby nie zatrzymywać GPU."),
            code("C++", "pomiar czasu sekcji GPU", `VkQueryPoolCreateInfo qp = {};
qp.sType = VK_STRUCTURE_TYPE_QUERY_POOL_CREATE_INFO;
qp.queryType = VK_QUERY_TYPE_TIMESTAMP;
qp.queryCount = 2;
vkCreateQueryPool(device, &qp, nullptr, &queryPool);

vkCmdResetQueryPool(cmd, queryPool, 0, 2);
vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, queryPool, 0);
// ... rendering ...
vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_BOTTOM_OF_PIPE_BIT, queryPool, 1);

// po wykonaniu, kilka klatek później:
uint64_t stamps[2] = {};
vkGetQueryPoolResults(device, queryPool, 0, 2,
  sizeof(stamps), stamps, sizeof(uint64_t),
  VK_QUERY_RESULT_64_BIT | VK_QUERY_RESULT_WITH_AVAILABILITY_BIT);

float period = physicalDeviceProperties.limits.timestampPeriod;
double ms = (stamps[1] - stamps[0]) * period / 1.0e6;`),
            p("Timestamp mierzy czas między etapami potoku, nie czas CPU. Jeśli wynik jest zerowy, znaczniki trafiły w miejsca, które nie zostały jeszcze wykonane, albo odczytujesz je zbyt wcześnie. Sprawdzaj flagę availability zamiast czekać na wynik, bo oczekiwanie zaburza pomiar."),
            tip("Mierz sekcje, nie całą klatkę", "Jeden timestamp na start i koniec klatki niewiele mówi. Postaw znaczniki wokół G-buffera, oświetlenia i postprocessingu. Dopiero różnica między nimi wskazuje, co naprawdę dominuje."),
            warn("Nie porównuj czasów między różnymi GPU bez kontekstu. timestampPeriod bywa inny, a sterownik może zmieniać częstotliwość. Interesuje Cię udział procentowy sekcji i trend, nie pojedyncza liczba."),
            exercise("Profil klatki", "Zrób capture w RenderDoc i znajdź najdroższy draw call. Dodaj timestamp queries wokół trzech sekcji. Zapisz wyniki w tabeli i wskaż sekcję, którą zoptymalizujesz w pierwszej kolejności.", "Capture zawiera całą klatkę", "Trzy sekcje mają zmierzony czas", "Wniosek wskazuje konkretny etap")
          ])
        ]
      },
      {
        title: "Optymalizacja",
        lessons: [
          l("v9-03", "GPU-driven: indirect draw i culling", 56, 60, "VkDrawIndexedIndirectCommand i compute culling.", [
            lead("Draw call to koszt po stronie CPU: przygotowanie argumentów, walidacja i przesłanie polecenia. Przy tysiącach obiektów ta suma zaczyna dominować. Rysowanie pośrednie przenosi część decyzji na GPU i pozwala wysłać wiele obiektów jednym poleceniem."),
            h("Argumenty w pamięci urządzenia"),
            p("Przy draw indirect argumenty leżą w buforze, nie w wywołaniu funkcji. Struktura <code>VkDrawIndexedIndirectCommand</code> zawiera liczbę indeksów, liczbę instancji, pierwszy indeks, offset wierzchołka i pierwszą instancję. Bufor musi mieć usage <code>VK_BUFFER_USAGE_INDIRECT_BUFFER_BIT</code> i najlepiej leżeć w pamięci urządzenia, żeby compute mógł go zapisywać."),
            code("C++", "struktura i wywołanie indirect", `struct DrawCommand {
  uint32_t indexCount;
  uint32_t instanceCount;
  uint32_t firstIndex;
  int32_t  vertexOffset;
  uint32_t firstInstance;
};

vkCmdBindIndexBuffer(cmd, indexBuffer, 0, VK_INDEX_TYPE_UINT32);
vkCmdBindVertexBuffers(cmd, 0, 1, &vertexBuffer, offsets);

vkCmdDrawIndexedIndirect(cmd, commandBuffer,
  0, drawCount, sizeof(DrawCommand));

// wersja z licznikiem zapisanym przez GPU:
vkCmdDrawIndexedIndirectCount(cmd, commandBuffer, 0,
  countBuffer, 0, maxDrawCount, sizeof(DrawCommand));`),
            h("Culling na GPU"),
            p("Mając macierze instancji i płaszczyzny frustum, compute shader może odrzucić obiekty poza kadrem i zapisać tylko widoczne komendy. Licznik trafia do osobnego bufora i jest zwiększany atomowo. Potem wystarczy jedna bariera i jedno wywołanie <code>vkCmdDrawIndexedIndirectCount</code>. CPU nie zna liczby obiektów — zna tylko jej górny limit."),
            p("Uwaga na szczegóły, które kosztują dni. Włącz feature <code>multiDrawIndirect</code> oraz <code>drawIndirectCount</code>, jeśli korzystasz z licznika. Pamiętaj o barierze między zapisem komend w compute a etapem <code>DRAW_INDIRECT</code>. I nie zakładaj, że kolejność obiektów w buforze jest stabilna — sortuj po pipeline i materiale, zanim je zgrupujesz."),
            code("GLSL", "compute: culling i zapis komendy", `#version 450

layout(local_size_x = 64) in;

struct Instance {
  mat4 model;
  vec4 boundingSphere;
  uint indexCount;
  uint firstIndex;
  int  vertexOffset;
};

layout(std430, binding = 0) readonly buffer Instances { Instance instances[]; };
layout(std430, binding = 1) writeonly buffer Commands { uint commands[]; };
layout(std430, binding = 2) buffer Counter { uint drawCount; };

layout(push_constant) uniform Push {
  vec4 frustum[6];
} pc;

bool visible(vec4 sphere, vec4 plane) {
  return dot(plane.xyz, sphere.xyz) + plane.w > -sphere.w;
}

void main() {
  uint i = gl_GlobalInvocationID.x;
  if (i >= instances.length()) return;

  Instance inst = instances[i];
  for (int p = 0; p < 6; ++p) {
    if (!visible(inst.boundingSphere, pc.frustum[p])) return;
  }

  uint slot = atomicAdd(drawCount, 1u);
  uint base = slot * 5u;
  commands[base + 0] = inst.indexCount;
  commands[base + 1] = 1u;
  commands[base + 2] = inst.firstIndex;
  commands[base + 3] = uint(inst.vertexOffset);
  commands[base + 4] = i;
}`),
            tip("Zostaw tryb CPU", "Utrzymuj ścieżkę rysowania bez indirect jako referencję. Gdy obraz się różni, przełączasz się na nią i od razu wiesz, czy problem jest w cullingu, w argumencie, czy w danych instancji."),
            warn("Bariera musi obejmować zarówno bufor komend, jak i licznik. Pominięcie licznika daje efekt ubiegłej klatki albo rysowanie zerowej liczby obiektów — zależnie od sterownika."),
            exercise("Indirect w Visual Studio", "Przenieś rysowanie sceny do bufora komend indirect. Dodaj compute culling po sferze otaczającej i licznik. Porównaj obraz i liczbę draw calli z wersją CPU.", "Feature indirect są włączone", "Culling zapisuje poprawne komendy", "Obraz zgadza się z referencją")
          ]),
          l("v9-04", "Wielowątkowość i pule command bufferów", 54, 60, "Command pool per thread i bezpieczne fronty.", [
            lead("Nagrywanie command bufferów jest kosztowne, ale świetnie się parallelizuje. Kluczowe ograniczenie jest jedno: <code>VkCommandPool</code> nie jest bezpieczny wątkowo. Jeden wątek, jedna pula — to zasada, od której nie ma wyjątków."),
            h("Pule i wtórne bufory"),
            p("Jeśli kilka wątków nagrywa komendy równolegle, każdy powinien mieć własną pulę z flagą <code>VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT</code>, żeby móc resetować pojedyncze bufory bez resetowania całej puli. Pule tworzysz z indeksem rodziny kolejek, do której trafią komendy. Wtórne command buffery pozwalają nagrywać części klatki niezależnie, a potem scalić je w buforze głównym przez <code>vkCmdExecuteCommands</code>."),
            code("C++", "pula i wtórny command buffer", `VkCommandPoolCreateInfo pci = {};
pci.sType = VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO;
pci.flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT
          | VK_COMMAND_POOL_CREATE_TRANSIENT_BIT;
pci.queueFamilyIndex = graphicsFamily;
vkCreateCommandPool(device, &pci, nullptr, &threadPool);

VkCommandBufferInheritanceInfo inherit = {};
inherit.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_INHERITANCE_INFO;
inherit.renderPass = renderPass;
inherit.framebuffer = framebuffer;

VkCommandBufferBeginInfo bi = {};
bi.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO;
bi.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT
         | VK_COMMAND_BUFFER_USAGE_RENDER_PASS_CONTINUE_BIT;
bi.pInheritanceInfo = &inherit;

vkBeginCommandBuffer(secondary, &bi);
// ... nagrywanie części klatki ...
vkEndCommandBuffer(secondary);`),
            h("Kolejność i fronty"),
            p("Po nagraniu buforów w wątkach roboczych musisz ustawić je w deterministycznej kolejności i wysłać z jednego wątku. Kolejność zapisu do listy wynikowej decyduje o kolejności rysowania, więc nie może zależeć od tego, który wątek skończy pierwszy. Najprościej: każdy wątek zapisuje do własnego przedziału indeksów, a scalamy je po zakończeniu całej fali."),
            p("Do synchronizacji CPU z GPU w scenariuszu wielowątkowym wygodne są semafory timeline. Zamiast wielu binarnych semaforów masz jeden obiekt z licznikiem. <code>vkWaitSemaphores</code> czeka na wartość, a <code>vkSignalSemaphore</code> ją podnosi. Dzięki temu wątek może poczekać na konkretną klatkę, nie blokując pozostałych."),
            code("C++", "semaphore timeline", `VkSemaphoreTypeCreateInfo tci = {};
tci.sType = VK_STRUCTURE_TYPE_SEMAPHORE_TYPE_CREATE_INFO;
tci.semaphoreType = VK_SEMAPHORE_TYPE_TIMELINE;
tci.initialValue = 0;

VkSemaphoreCreateInfo sci = {};
sci.sType = VK_STRUCTURE_TYPE_SEMAPHORE_CREATE_INFO;
sci.pNext = &tci;
vkCreateSemaphore(device, &sci, nullptr, &timeline);

VkSemaphoreSubmitInfo signal = {};
signal.sType = VK_STRUCTURE_TYPE_SEMAPHORE_SUBMIT_INFO;
signal.semaphore = timeline;
signal.value = frameIndex + 1;
signal.stageMask = VK_PIPELINE_STAGE_ALL_COMMANDS_BIT;

VkSemaphoreWaitInfo wait = {};
wait.sType = VK_STRUCTURE_TYPE_SEMAPHORE_WAIT_INFO;
wait.semaphoreCount = 1;
wait.pSemaphores = &timeline;
wait.pValues = &targetValue;
vkWaitSemaphores(device, &wait, UINT64_MAX);`),
            tip("Mierz narzut nagrywania", "Zanim dodasz wątki, zmierz czas nagrywania jednego buffera. Jeśli to kilka procent klatki, równoległość może przynieść więcej problemów niż zysku. Skalę wprowadzaj tam, gdzie boli."),
            warn("Nie udostępniaj jednej puli command bufferów wątkom bez własnej synchronizacji. Sterownik nie chroni Cię przed wyścigiem, a objawy bywają rzadkie i mylące."),
            exercise("Nagrywanie równoległe", "Podziel scenę na cztery partie i nagraj każdą w osobnym wątku z własną pulą. Scal bufory w ustalonej kolejności i porównaj obraz oraz czas nagrywania z wersją jednowątkową.", "Każdy wątek ma własną pulę", "Kolejność scalania jest stała", "Obraz identyczny z referencją")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: wydajność i skala",
      questions: [
        {
          q: "Co robi warstwa VK_LAYER_KHRONOS_validation?",
          options: ["Kompresuje shadery do SPIR-V", "Zwiększa liczbę klatek", "Sprawdza poprawność użycia API i zgłasza naruszenia specyfikacji", "Zastępuje sterownik graficzny"],
          answer: 2,
          explain: "Walidacja nie renderuje za Ciebie — wykrywa błędy użycia API, często z identyfikatorem VUID."
        },
        {
          q: "Do czego służą timestamp queries?",
          options: ["Do pomiaru czasu wykonania pracy na GPU między punktami", "Do zapisu klatek do pliku", "Do liczenia draw calli na CPU", "Do kompilacji GLSL"],
          answer: 0,
          explain: "Timestamp zapisuje wartość zegara GPU w danym etapie. Różnica czasów daje czas sekcji."
        },
        {
          q: "Co zawiera VkDrawIndexedIndirectCommand?",
          options: ["Tylko macierz transformacji", "Wyłącznie uchwyt tekstury", "Listę deskryptorów", "Parametry draw: liczbę indeksów, instancji, pierwszy indeks, offset i pierwszą instancję"],
          answer: 3,
          explain: "To struktura argumentów dla rysowania pośredniego, czytana przez GPU z bufora."
        },
        {
          q: "Jak bezpiecznie nagrywać command buffery z wielu wątków?",
          options: ["Wspólną pulą bez blokad", "Osobną pulą command bufferów dla każdego wątku", "Wyłączeniem walidacji", "Jednym buforem bez resetu"],
          answer: 1,
          explain: "VkCommandPool nie jest bezpieczny wątkowo. Podział pul na wątki usuwa wyścig."
        }
      ]
    }
  });
})();
