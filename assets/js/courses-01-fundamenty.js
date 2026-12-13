/* PRISM — kurs 01: Fundamenty Vulkan */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "fundamenty",
    title: "Fundamenty Vulkan",
    subtitle: "Jak myśli GPU, czym naprawdę jest Vulkan i od czego zacząć w Visual Studio.",
    level: "Podstawy",
    hours: 3,
    palette: ["#6366f1", "#22d3ee"],
    motif: "pipeline",
    icon: "compass",
    description: "Model mentalny, jawne API, kolejki, walidacja, pierwszy VkInstance i wybór urządzenia. Kurs prowadzi od pojęć do działającego projektu w Visual Studio 2022, bez ukrywania kosztów, które Vulkan przenosi na programistę.",
    outcomes: [
      "Rozumiesz różnicę między Vulkanem, loaderem i sterownikiem.",
      "Znasz model instance, device i queue oraz ich zależności.",
      "Konfigurujesz projekt C++ i czytasz komunikaty walidacji."
    ],
    modules: [
      {
        title: "Model mentalny",
        lessons: [
          l("v1-01", "Czym jest Vulkan i jak myśli GPU", 50, 60, "Jawne API, brak globalnego stanu i odpowiedzialność za synchronizację.", [
            lead("Vulkan to kontrakt, nie framework. Specyfikacja opisuje obiekty i reguły ich użycia, a odpowiedzialność za kolejność, pamięć i synchronizację przenosi w całości na Ciebie."),
            p("Wiele API graficznych ukrywa przed programistą część pracy: sterownik pilnuje, kiedy zasób jest gotowy, sam przełącza stany i sam decyduje o alokacjach. Vulkan tego nie robi. Każdy obiekt tworzysz jawnie, każdą zależność między operacjami wyrażasz barierą albo semaforem, a błąd w tej układance potrafi objawić się dopiero po kilku klatkach jako migotanie albo zawieszony GPU."),
            p("To wygląda jak cofnięcie względem wygody, ale jest świadomą wymianą. Płacisz złożonością, dostajesz przewidywalność: wiesz, ile wątków nagrywa komendy, ile pamięci zajmują zasoby i co dokładnie dzieje się między klatkami. Duże silniki właśnie dlatego opierają się na Vulkanie — mogą projektować własne strategie zamiast dopasowywać się do ukrytych decyzji sterownika."),
            h("Jawne API, jawne obowiązki"),
            list(
              "<strong>Obiekt to uchwyt.</strong> VkInstance, VkDevice, VkBuffer czy VkPipeline nie zwalniają się same — każde zniszczenie jest osobnym wywołaniem.",
              "<strong>Nie ma globalnego stanu.</strong> Stan trafia do command bufferów i pipeline'ów, więc dwie klatki możesz nagrywać równolegle.",
              "<strong>Synchronizacja należy do Ciebie.</strong> Semafory, fence i bariery to fundament poprawności, nie opcjonalny dodatek."
            ),
            h("GPU nie jest szybkim CPU"),
            p("GPU osiąga wydajność dzięki tysiącom wątków, które ukrywają opóźnienia pamięci. Jeden wątek jest wolny, ale setki tysięcy równoległych zadań utrzymują jednostki zajęte. Dlatego liczy się nie pojedyncze polecenie, lecz przepustowość: spójny dostęp do pamięci, duże grupy robocze i brak rozgałęzień, które rozbijają falę."),
            p("W praktyce oznacza to, że nie optymalizujesz pojedynczego draw calla, tylko całą klatkę. Sortuj obiekty po pipeline i materiale, łącz siatki, unikaj odczytu wyników GPU na CPU w środku klatki. Każde zatrzymanie potoku kosztuje więcej niż kilka dodatkowych trójkątów."),
            h("Klatka to graf zależności"),
            code("C++", "szkielet jednej klatki — Vulkan 1.3", `vkWaitForFences(device, 1, &inFlightFence, VK_TRUE, UINT64_MAX);
vkResetFences(device, 1, &inFlightFence);

uint32_t imageIndex = 0;
vkAcquireNextImageKHR(device, swapchain, UINT64_MAX,
  imageAvailable, VK_NULL_HANDLE, &imageIndex);

VkCommandBuffer cmd = commandBuffers[frame];
vkResetCommandBuffer(cmd, 0);
recordFrame(cmd, imageIndex);

VkSubmitInfo submit = { VK_STRUCTURE_TYPE_SUBMIT_INFO };
VkPipelineStageFlags waitStage = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
submit.waitSemaphoreCount = 1;
submit.pWaitSemaphores = &imageAvailable;
submit.pWaitDstStageMask = &waitStage;
submit.commandBufferCount = 1;
submit.pCommandBuffers = &cmd;
submit.signalSemaphoreCount = 1;
submit.pSignalSemaphores = &renderFinished;
vkQueueSubmit(graphicsQueue, 1, &submit, inFlightFence);

VkPresentInfoKHR present = { VK_STRUCTURE_TYPE_PRESENT_INFO_KHR };
present.waitSemaphoreCount = 1;
present.pWaitSemaphores = &renderFinished;
present.swapchainCount = 1;
present.pSwapchains = &swapchain;
present.pImageIndices = &imageIndex;
vkQueuePresentKHR(presentQueue, &present);`),
            tip("Myśl kategoriami obiektów", "Zamiast „narysuj scenę” myśl: „zaktualizuj uniform buffer, zbinduj descriptor set, ustaw viewport, wywołaj draw”. GPU nie zna pojęcia sceny — zna zasoby i polecenia."),
            warn("Vulkan nie wybacza improwizacji. Jeśli pominiesz barierę albo zniszczysz obraz, do którego GPU nadal pisze, walidacja zgłosi błąd, ale bez walidacji zobaczysz losowe artefakty i crashe sterownika."),
            exercise("Mapa zależności", "W Visual Studio 2022 utwórz notatkę w projekcie i opisz własnymi słowami, kto odpowiada za pamięć, synchronizację i kolejność komend w Vulkanie. Wypisz pięć obiektów, które pojawią się w pierwszym rendererze.", "Wymieniasz instance, device, queue i swapchain", "Wyjaśniasz, czego Vulkan nie robi za Ciebie", "Opisujesz rolę fence i semafora")
          ]),
          l("v1-02", "Ekosystem: loader, validation layers i Vulkan SDK", 55, 60, "Co instalujesz, co ładuje vulkan-1.dll i po co włączyć walidację.", [
            lead("Vulkan SDK to zestaw narzędzi, nie biblioteka graficzna. W czasie działania aplikacja rozmawia z loaderem, a loader wybiera sterownik konkretnego GPU i przekazuje mu wywołania."),
            p("Na Windowsie aplikacja linkuje się z <code>vulkan-1.lib</code>, a uruchomiona proces ładuje <code>vulkan-1.dll</code>. To loader. Jego zadaniem jest odczytanie manifestów zainstalowanych sterowników ICD, przygotowanie tabeli funkcji i przekierowanie każdego wywołania do właściwej implementacji. Ta sama aplikacja działa więc na kartach różnych producentów bez rekompilacji."),
            h("Loader i ICD: kto naprawdę rysuje"),
            p("Sterownik dostarcza tak zwany ICD — installable client driver — wraz z manifestem JSON i wpisem w rejestrze. Loader zbiera te wpisy, wczytuje biblioteki i tworzy listę dostępnych urządzeń. Warstwy walidacji i debugowania wpinają się w ten sam łańcuch, dlatego kolejność ich włączania ma znaczenie."),
            list(
              "<strong>Vulkan SDK</strong> daje nagłówki, biblioteki, glslc, vkconfig i warstwy walidacji.",
              "<strong>Sterownik GPU</strong> daje właściwą implementację Vulkan i manifest ICD.",
              "<strong>Loader</strong> łączy oba światy i udostępnia aplikacji jednolite API."
            ),
            h("Validation layers: tani błąd zamiast drogiego"),
            p("Warstwa <code>VK_LAYER_KHRONOS_validation</code> przechwytuje wywołania i sprawdza je względem specyfikacji: czy uchwyt jest poprawny, czy layout obrazu się zgadza, czy nie brakuje bariery, czy obiekt nie został zniszczony zbyt wcześnie. Komunikaty trafiają do debug messengera i potrafią wskazać konkretną linię w Twoim kodzie."),
            p("Włączaj walidację od pierwszego uruchomienia i traktuj każde ostrzeżenie jak błąd do wyjaśnienia. Warstwy działają jednak w kodzie CPU, więc w buildzie produkcyjnym są wyłączone — nie zastępują poprawnego projektu, tylko skracają czas diagnozy."),
            code("C++", "instance z walidacją w buildzie debug", `const char* layers[] = { "VK_LAYER_KHRONOS_validation" };
const char* extensions[] = { VK_EXT_DEBUG_UTILS_EXTENSION_NAME };

VkApplicationInfo app = { VK_STRUCTURE_TYPE_APPLICATION_INFO };
app.apiVersion = VK_API_VERSION_1_3;

VkInstanceCreateInfo info = { VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO };
info.pApplicationInfo = &app;
#ifdef _DEBUG
info.enabledLayerCount = 1;
info.ppEnabledLayerNames = layers;
info.enabledExtensionCount = 1;
info.ppEnabledExtensionNames = extensions;
#endif

VkInstance instance = VK_NULL_HANDLE;
VkResult result = vkCreateInstance(&info, nullptr, &instance);
if (result != VK_SUCCESS) {
  // zaloguj kod i przerwij, zanim użyjesz instance
}`),
            note("Sprawdź, zanim włączysz", "Zarówno warstwy, jak i rozszerzenia trzeba najpierw wylistować przez vkEnumerateInstanceLayerProperties i vkEnumerateInstanceExtensionProperties. Włączenie nazwy, której nie ma, kończy się błędem VK_ERROR_LAYER_NOT_PRESENT."),
            tip("vkconfig zamiast ręcznego żonglowania", "Narzędzie vkconfig z SDK pozwala wymusić warstwy i ich ustawienia dla całego systemu, bez zmian w kodzie. Przydaje się, gdy chcesz sprawdzić aplikację uruchomioną poza debuggerem."),
            warn("Nie zostawiaj walidacji włączonej w release przez przypadek. Poza kosztem wydajności zmienia zachowanie alokatora i potrafi maskować prawdziwe problemy, które pojawią się dopiero u użytkownika."),
            exercise("Pierwszy komunikat walidacji", "W Visual Studio utwórz minimalny projekt konsolowy, utwórz VkInstance z warstwą walidacji i celowo przekaż błędny wskaźnik do vkDestroyInstance. Sprawdź treść komunikatu w Output.", "Instance powstaje poprawnie", "Walidacja zgłasza błąd", "Rozumiesz, który obiekt jest niepoprawny")
          ])
        ]
      },
      {
        title: "Pierwsze obiekty",
        lessons: [
          l("v1-03", "Projekt C++ i pierwszy VkInstance", 52, 60, "Visual Studio, linker, rozszerzenia i poprawna obsługa VkResult.", [
            lead("Pierwszy prawdziwy obiekt w Vulkanie to VkInstance. Zanim go utworzysz, musisz przygotować projekt tak, żeby kompilator widział nagłówki, a linker bibliotekę loadera."),
            h("Projekt w Visual Studio 2022"),
            p("Utwórz pusty projekt C++ dla systemu Windows. Dodaj katalog include z Vulkan SDK do <strong>Additional Include Directories</strong> i katalog lib do <strong>Additional Library Directories</strong>. W zmiennej środowiskowej <code>VULKAN_SDK</code> SDK trzyma ścieżkę wersji, więc nie wpisuj jej na sztywno w ustawieniach projektu."),
            list(
              "Dołącz <code>&lt;vulkan/vulkan.h&gt;</code> — to jedyny nagłówek potrzebny na start.",
              "Zlinkuj <code>vulkan-1.lib</code>, żeby loader był dostępny w czasie działania.",
              "Ustaw <code>_DEBUG</code> dla konfiguracji Debug i sprawdź, czy makro faktycznie jest widoczne.",
              "Włącz poziom ostrzeżeń <code>/W4</code> — Vulkan ma dużo struktur, w których łatwo pominąć pole."
            ),
            code("C++", "linkowanie bez kreatora", `// Project Properties → Linker → Input → Additional Dependencies
// vulkan-1.lib

// albo bezpośrednio w kodzie:
#pragma comment(lib, "vulkan-1.lib")

#include <vulkan/vulkan.h>
#include <vector>
#include <cstdio>`),
            h("VkInstance krok po kroku"),
            p("VkApplicationInfo opisuje aplikację i wersję API, z której chcesz korzystać. VkInstanceCreateInfo zbiera tę informację wraz z listą warstw i rozszerzeń. Samo wywołanie jest tanie, ale musi się udać — bez instance nie ma sensu iść dalej."),
            p("Dla Vulkan 1.3 ustaw <code>VK_API_VERSION_1_3</code>, ale najpierw sprawdź <code>vkEnumerateInstanceVersion</code>. Starszy loader lub sterownik może zwrócić niższą wersję i wtedy żądanie 1.3 zakończy się błędem. W kodzie produkcyjnym wybieraj minimum tego, czego naprawdę używasz."),
            code("C++", "tworzenie VkInstance", `uint32_t loaderVersion = 0;
vkEnumerateInstanceVersion(&loaderVersion);

VkApplicationInfo app = { VK_STRUCTURE_TYPE_APPLICATION_INFO };
app.pApplicationName = "Vulkan Academy";
app.applicationVersion = VK_MAKE_VERSION(1, 0, 0);
app.pEngineName = "Prism";
app.engineVersion = VK_MAKE_VERSION(1, 0, 0);
app.apiVersion = VK_API_VERSION_1_3;

VkInstanceCreateInfo info = { VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO };
info.pApplicationInfo = &app;
// tutaj warstwy i rozszerzenia z poprzedniej lekcji

VkInstance instance = VK_NULL_HANDLE;
VkResult result = vkCreateInstance(&info, nullptr, &instance);
if (result != VK_SUCCESS) {
  std::printf("vkCreateInstance: %d\\n", static_cast<int>(result));
  return 1;
}`),
            h("VkResult to nie sugestia"),
            p("Prawie każda funkcja Vulkan zwraca VkResult. <code>VK_SUCCESS</code> oznacza sukces, ale <code>VK_NOT_READY</code> i <code>VK_TIMEOUT</code> nie są błędami — informują o stanie operacji. Błędy mają własne kody: <code>VK_ERROR_OUT_OF_DEVICE_MEMORY</code>, <code>VK_ERROR_INITIALIZATION_FAILED</code>, <code>VK_ERROR_EXTENSION_NOT_PRESENT</code>. Loguj kod i nazwę wywołania, bo sam numer niewiele mówi."),
            tip("Zawieś debugger na błędzie", "W Visual Studio ustaw warunkowy breakpoint na funkcji logującej błędy albo użyj __debugbreak po sprawdzeniu VkResult. Zatrzymasz się dokładnie w miejscu, w którym API odmówiło współpracy."),
            warn("Nie twórz instance bez sprawdzenia rozszerzeń. Jeśli żądasz VK_EXT_debug_utils na maszynie bez tej warstwy, dostaniesz błąd inicjalizacji i będziesz szukał problemu w sterowniku, a nie w liście rozszerzeń."),
            exercise("Instance w konsoli", "Zbuduj projekt w Visual Studio, utwórz VkInstance, wypisz wersję loadera i zniszcz instancję przez vkDestroyInstance. Uruchom w Debug i sprawdź, czy walidacja milczy.", "Projekt kompiluje się i linkuje", "Instance powstaje i jest niszczona", "Brak komunikatów walidacji")
          ]),
          l("v1-04", "Physical device, kolejki i logical device", 50, 60, "Jak wybrać GPU i queue family bez zgadywania.", [
            lead("VkInstance widzi system, ale nie jest jeszcze urządzeniem graficznym. Musisz wybrać fizyczną kartę, znaleźć rodzinę kolejek i dopiero z niej utworzyć VkDevice — logiczne urządzenie, przez które będziesz pracować."),
            p("VkPhysicalDevice to uchwyt do karty widzianej przez Vulkan. Może ich być kilka: zintegrowana grafika, dedykowany GPU, czasem software'owy implementacja. Wybór nie powinien opierać się na nazwie, tylko na właściwościach: typie urządzenia, wersji API, dostępnych kolejkach i funkcjach, których potrzebujesz."),
            h("VkPhysicalDevice to karta, nie kontekst"),
            p("Zacznij od dwukrotnego wywołania <code>vkEnumeratePhysicalDevices</code> — pierwsze pobiera liczbę, drugie wypełnia wektor. Potem dla każdego urządzenia odczytaj <code>VkPhysicalDeviceProperties</code> i oceń, czy spełnia minimum: wspiera Vulkan 1.3, ma kolejkę graficzną i potrafi prezentować do Twojego surface, co sprawdzisz później przez <code>vkGetPhysicalDeviceSurfaceSupportKHR</code>."),
            code("C++", "lista urządzeń i rodzin kolejek", `uint32_t count = 0;
vkEnumeratePhysicalDevices(instance, &count, nullptr);
std::vector<VkPhysicalDevice> devices(count);
vkEnumeratePhysicalDevices(instance, &count, devices.data());

for (VkPhysicalDevice dev : devices) {
  VkPhysicalDeviceProperties props{};
  vkGetPhysicalDeviceProperties(dev, &props);
  if (props.apiVersion < VK_API_VERSION_1_3) continue;

  uint32_t familyCount = 0;
  vkGetPhysicalDeviceQueueFamilyProperties(dev, &familyCount, nullptr);
  std::vector<VkQueueFamilyProperties> families(familyCount);
  vkGetPhysicalDeviceQueueFamilyProperties(dev, &familyCount, families.data());

  for (uint32_t i = 0; i < familyCount; ++i) {
    if (families[i].queueFlags & VK_QUEUE_GRAPHICS_BIT) {
      // zapamiętaj dev i numer rodziny
    }
  }
}`),
            h("Queue family: dopasuj, nie zgaduj"),
            p("Kolejki są grupowane w rodziny. Rodzina deklaruje, jakie operacje obsługuje: grafikę, compute, transfer, sparse binding. Liczba kolejek w rodzinie też jest ograniczona, a priorytety ustalasz przy tworzeniu urządzenia. Present nie jest flagą rodziny — to zdolność sprawdzana względem konkretnego surface."),
            list(
              "<strong>Grafika</strong> — potrzebna do render passów i draw calli.",
              "<strong>Compute</strong> — osobna rodzina bywa szybsza dla zadań niezależnych od rasteryzacji.",
              "<strong>Transfer</strong> — dedykowana kolejka pozwala kopiować dane równolegle z rysowaniem.",
              "<strong>Present</strong> — sprawdzasz przez vkGetPhysicalDeviceSurfaceSupportKHR, nie przez flagę."
            ),
            p("W prostym rendererze wystarczy jedna rodzina z grafiką i presentem. Gdy ich rozdzielisz, musisz pamiętać o przekazaniu własności zasobów między rodzinami. Na start wybierz prostszy wariant i wróć do tematu, gdy profilowanie pokaże realną potrzebę."),
            code("C++", "logical device i uchwyt kolejki", `float priority = 1.0f;
VkDeviceQueueCreateInfo queueInfo = { VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO };
queueInfo.queueFamilyIndex = graphicsFamily;
queueInfo.queueCount = 1;
queueInfo.pQueuePriorities = &priority;

VkPhysicalDeviceFeatures features{};
VkDeviceCreateInfo deviceInfo = { VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO };
deviceInfo.queueCreateInfoCount = 1;
deviceInfo.pQueueCreateInfos = &queueInfo;
deviceInfo.pEnabledFeatures = &features;

VkDevice device = VK_NULL_HANDLE;
if (vkCreateDevice(physicalDevice, &deviceInfo, nullptr, &device) != VK_SUCCESS) {
  // brak urządzenia to koniec, nie ostrzeżenie
}

VkQueue graphicsQueue = VK_NULL_HANDLE;
vkGetDeviceQueue(device, graphicsFamily, 0, &graphicsQueue);`),
            tip("Pytaj o właściwości, nie o nazwę", "Nie zakładaj, że karta o konkretnej nazwie albo numerze 0 jest najlepsza. Zbierz kandydatów, oceń typ, wersję API i kolejki, a wynik wyboru zaloguj — wrócisz do tego logu przy każdym dziwnym zachowaniu na innym komputerze."),
            warn("VkPhysicalDeviceFeatures nie jest opcjonalne. Jeśli nie włączysz funkcji, której używa shader lub pipeline, tworzenie obiektu się nie powiedzie. Sprawdzaj vkGetPhysicalDeviceFeatures i włączaj tylko to, czego naprawdę potrzebujesz."),
            exercise("Wybór karty", "W Visual Studio rozbuduj projekt o listowanie wszystkich VkPhysicalDevice z nazwą, typem i wersją API. Wybierz pierwszą kartę z kolejką graficzną, utwórz VkDevice i pobierz VkQueue. Wypisz wynik w konsoli.", "Lista urządzeń trafia do logu", "Wybór jest uzasadniony właściwościami", "VkDevice i VkQueue powstają bez błędu")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: fundamenty Vulkan",
      questions: [
        {
          q: "Za co odpowiada loader vulkan-1.dll?",
          options: [
            "Kompiluje shadery GLSL do SPIR-V",
            "Rysuje ramki w oknie aplikacji",
            "Odnajduje sterowniki ICD i przekazuje im wywołania API",
            "Zarządza pamięcią karty graficznej"
          ],
          answer: 2,
          explain: "Loader zbiera manifesty ICD, ładuje sterowniki i tworzy tabelę funkcji, przez którą aplikacja rozmawia z właściwą implementacją."
        },
        {
          q: "Po co włączasz validation layers?",
          options: [
            "Sprawdzają poprawność użycia API i pomagają znaleźć błędy przed sterownikiem",
            "Zwiększają liczbę klatek na sekundę",
            "Kompilują shadery w czasie działania",
            "Zastępują sterownik graficzny"
          ],
          answer: 0,
          explain: "Warstwy walidacji przechwytują wywołania i weryfikują je względem specyfikacji, raportując brakujące bariery, złe layouty czy niepoprawne uchwyty."
        },
        {
          q: "Czym jest VkInstance?",
          options: [
            "Buforem wierzchołków",
            "Pojedynczą klatką renderowania",
            "Kolejką prezentacji obrazu",
            "Kontekstem aplikacji łączącym ją z loaderem i dostępnymi GPU"
          ],
          answer: 3,
          explain: "VkInstance inicjalizuje połączenie z loaderem, wybiera warstwy i rozszerzenia oraz udostępnia listę fizycznych urządzeń."
        },
        {
          q: "Co opisuje queue family?",
          options: [
            "Format obrazów swapchainu",
            "Zestaw operacji, które dana kolejka obsługuje",
            "Liczbę klatek w locie",
            "Priorytet okna w systemie"
          ],
          answer: 1,
          explain: "Rodzina kolejek deklaruje flagi takie jak grafika, compute i transfer oraz liczbę dostępnych kolejek. Present sprawdzasz osobno względem surface."
        }
      ]
    }
  });
})();
