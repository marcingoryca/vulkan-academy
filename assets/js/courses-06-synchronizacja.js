/* PRISM — kurs 06: Synchronizacja i klatki */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "synchronizacja",
    title: "Synchronizacja i klatki",
    subtitle: "Semafory, fence i bariery — bez losowych zacięć.",
    level: "Średni+",
    hours: 3,
    palette: ["#06b6d4", "#6366f1"],
    motif: "frames",
    icon: "refresh",
    description: "Synchronizacja to miejsce, w którym Vulkan przestaje wybaczać zgadywanie. Ten kurs pokazuje, jak bezpiecznie prowadzić klatki w locie, używać barier, przekazywać zasoby między kolejkami i obsługiwać resize okna.",
    outcomes: [
      "Synchronizujesz kilka klatek w locie bez wyścigów o zasoby.",
      "Dobierasz bariery, layouty oraz stage i access masks do realnej pracy.",
      "Obsługujesz resize, minimalizację i transfer między kolejkami bez utraty danych."
    ],
    modules: [
      {
        title: "Klatki w locie",
        lessons: [
          l("v6-01", "Frames in flight, semafory i fence", 56, 60, "Dwa–trzy zestawy zasobów i brak wyścigu o swapchain.", [
            lead("GPU pracuje asynchronicznie. Jeśli CPU nagra kolejną klatkę, zanim poprzednia skończy używać buforów, dostaniesz losowe błędy, zacięcia albo uszkodzone obrazy. Wzorzec frames in flight porządkuje ten wyścig."),
            p("W praktyce trzymasz dwa lub trzy zestawy danych per klatka: command buffer, uniform buffer, deskryptory dynamiczne i prymitywy synchronizacji. Każda klatka używa tylko swojego zestawu, więc CPU może przygotowywać klatkę N+1, gdy GPU wykonuje klatkę N."),
            h("Semafor i fence — różne zadania"),
            list(
              "<strong>VkSemaphore</strong> synchronizuje pracę na GPU: „poczekaj, aż obraz będzie dostępny” albo „poczekaj, aż rendering się skończy”.",
              "<strong>VkFence</strong> synchronizuje CPU z GPU: CPU czeka, aż GPU skończy klatkę.",
              "Semafor nie ma wartości do odczytu po stronie CPU. Fence ma stan signaled/unsignaled i można go odpytać."
            ),
            code("C++", "obiekty synchronizacji per frame", `struct FrameData {
    VkCommandBuffer cmd = VK_NULL_HANDLE;
    VkSemaphore imageAvailable = VK_NULL_HANDLE;
    VkSemaphore renderFinished = VK_NULL_HANDLE;
    VkFence inFlight = VK_NULL_HANDLE;
};

std::vector<FrameData> frames(MAX_FRAMES_IN_FLIGHT);

VkSemaphoreCreateInfo semInfo{};
semInfo.sType = VK_STRUCTURE_TYPE_SEMAPHORE_CREATE_INFO;

VkFenceCreateInfo fenceInfo{};
fenceInfo.sType = VK_STRUCTURE_TYPE_FENCE_CREATE_INFO;
fenceInfo.flags = VK_FENCE_CREATE_SIGNALED_BIT; // pierwsza klatka nie czeka w nieskończoność

for (auto& f : frames) {
    vkCreateSemaphore(device, &semInfo, nullptr, &f.imageAvailable);
    vkCreateSemaphore(device, &semInfo, nullptr, &f.renderFinished);
    vkCreateFence(device, &fenceInfo, nullptr, &f.inFlight);
}`),
            h("Pętla klatki"),
            steps(
              "Czekaj na fence bieżącej klatki i zresetuj go.",
              "Pobierz obraz ze swapchaina, sygnalizując semafor imageAvailable.",
              "Nagraj command buffer i wyślij go do kolejki.",
              "Submit czeka na imageAvailable i sygnalizuje renderFinished oraz fence.",
              "Present czeka na renderFinished."
            ),
            code("C++", "submit i present", `vkWaitForFences(device, 1, &frame.inFlight, VK_TRUE, UINT64_MAX);
vkResetFences(device, 1, &frame.inFlight);

uint32_t imageIndex = 0;
vkAcquireNextImageKHR(device, swapchain, UINT64_MAX,
    frame.imageAvailable, VK_NULL_HANDLE, &imageIndex);

VkPipelineStageFlags waitStage = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
VkSubmitInfo submit{};
submit.sType = VK_STRUCTURE_TYPE_SUBMIT_INFO;
submit.waitSemaphoreCount = 1;
submit.pWaitSemaphores = &frame.imageAvailable;
submit.pWaitDstStageMask = &waitStage;
submit.commandBufferCount = 1;
submit.pCommandBuffers = &frame.cmd;
submit.signalSemaphoreCount = 1;
submit.pSignalSemaphores = &frame.renderFinished;

vkQueueSubmit(graphicsQueue, 1, &submit, frame.inFlight);

VkPresentInfoKHR present{};
present.sType = VK_STRUCTURE_TYPE_PRESENT_INFO_KHR;
present.waitSemaphoreCount = 1;
present.pWaitSemaphores = &frame.renderFinished;
present.swapchainCount = 1;
present.pSwapchains = &swapchain;
present.pImageIndices = &imageIndex;
vkQueuePresentKHR(presentQueue, &present);`),
            warn("Czekanie na semafor po stronie CPU jest złym pomysłem, bo CPU go nie widzi. Do zatrzymania CPU używaj fence. Do kolejności pracy GPU używaj semaforów albo barier."),
            tip("Zacznij od dwóch klatek", "Dwie klatki w locie są łatwe do debugowania. Trzy mogą ukryć problem z opóźnieniem wejścia, ale najpierw upewnij się, że synchronizacja jest poprawna."),
            exercise("Klatki w locie", "Dodaj do swojego renderera tablicę FrameData i przełącz indeks klatki co iterację pętli. Sprawdź w Visual Studio, czy przy resize i zamknięciu aplikacji validation layers nie zgłaszają użycia command buffera w trakcie wykonywania.", "Każda klatka ma własny fence i semafory", "CPU czeka tylko na bieżącą klatkę", "Walidacja nie zgłasza hazardu")
          ]),
          l("v6-02", "Bariery, layouty i dostęp do pamięci", 52, 60, "Pipeline barrier bez kopiowania z tutoriala.", [
            lead("Bariera mówi sterownikowi i GPU, jaki dostęp do zasobu był poprzednio, jaki będzie później i kiedy trzeba wykonać przejście. Zła bariera daje czarny obraz, migotanie albo „działa na moim GPU”."),
            p("W Vulkan 1.3 nadal najczęściej spotkasz klasyczne `vkCmdPipelineBarrier`. Ważne są cztery elementy: skąd i dokąd przechodzi praca (`srcStageMask`, `dstStageMask`), jaki dostęp był i będzie (`srcAccessMask`, `dstAccessMask`) oraz layout obrazu, jeśli dotyczy to `VkImage`."),
            h("Najczęstszy przypadek: prezentacja do renderingu"),
            p("Obraz swapchaina zwykle przychodzi w układzie nieokreślonym albo present, a przed zapisem koloru musi być w `VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL`. Po renderingu przechodzi do `VK_IMAGE_LAYOUT_PRESENT_SRC_KHR`. Te przejścia to nie formalność — to kontrakt pamięci i cache."),
            code("C++", "bariera layoutu obrazu", `VkImageMemoryBarrier barrier{};
barrier.sType = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
barrier.oldLayout = VK_IMAGE_LAYOUT_UNDEFINED;
barrier.newLayout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
barrier.srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
barrier.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
barrier.image = swapchainImages[imageIndex];
barrier.subresourceRange.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
barrier.subresourceRange.baseMipLevel = 0;
barrier.subresourceRange.levelCount = 1;
barrier.subresourceRange.baseArrayLayer = 0;
barrier.subresourceRange.layerCount = 1;
barrier.srcAccessMask = 0;
barrier.dstAccessMask = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT;

vkCmdPipelineBarrier(
    cmd,
    VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT,
    VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT,
    0,
    0, nullptr,
    0, nullptr,
    1, &barrier);`),
            h("Jak dobierać maski"),
            list(
              "Stage mówi, <em>kiedy</em> w potoku wykonujesz operację.",
              "Access mówi, <em>jaki</em> rodzaj dostępu do pamięci jest potrzebny.",
              "Layout mówi, <em>jak</em> obraz jest interpretowany przez sprzęt.",
              "Za szerokie maski są bezpieczniejsze, ale mogą kosztować wydajność."
            ),
            note("Jeśli używasz dynamic rendering z Vulkan 1.3, nadal potrzebujesz barier layoutu. Render pass nie robi tego za Ciebie automagicznie poza własnym zakresem."),
            warn("Nie używaj bezmyślnie `VK_PIPELINE_STAGE_ALL_COMMANDS_BIT` i `VK_ACCESS_MEMORY_READ_BIT | VK_ACCESS_MEMORY_WRITE_BIT` wszędzie. To maskuje błąd, ale zabija sens jawnej synchronizacji i utrudnia profilowanie."),
            exercise("Świadoma bariera", "Zapisz na kartce dla jednego obrazu trzy stany: po acquire, podczas zapisu koloru, przed present. Potem zaimplementuj dwie bariery i sprawdź, czy validation layers akceptują stage/access masks.", "Masz przejście do COLOR_ATTACHMENT_OPTIMAL", "Masz przejście do PRESENT_SRC_KHR", "Maski dostępu odpowiadają operacjom")
          ])
        ]
      },
      {
        title: "Kolejki i okno",
        lessons: [
          l("v6-03", "Kolejki, transfer i ownership", 50, 60, "Współdzielone kolejki i przekazanie własności zasobu.", [
            lead("Nie każdy GPU ma osobną kolejkę transferu, a nawet jeśli ma, użycie jej wymaga świadomego przekazania własności. Ten temat wygląda akademicko, dopóki nie zobaczysz uszkodzonej tekstury po asynchronicznym uploadzie."),
            p("Queue family to grupa kolejek o określonych możliwościach: graphics, compute, transfer, sparse. Czasem ta sama rodzina obsługuje wszystko. Wtedy najprościej wykonywać pracę na jednej kolejce. Osobna kolejka transferu ma sens, gdy naprawdę odciążasz grafikę i umiesz zsynchronizować wynik."),
            h("Dwa tryby współdzielenia"),
            list(
              "<strong>VK_SHARING_MODE_EXCLUSIVE</strong> — zasób należy do jednej rodziny na raz; przekazanie wymaga barrier ownership transfer.",
              "<strong>VK_SHARING_MODE_CONCURRENT</strong> — kilka rodzin może używać zasobu bez transferu ownership, ale sterownik może zastosować kosztowniejszy tryb dostępu.",
              "Dla prostych projektów exclusive na jednej rodzinie jest najczytelniejszy."
            ),
            code("C++", "bariera transferu własności", `VkBufferMemoryBarrier transfer{};
transfer.sType = VK_STRUCTURE_TYPE_BUFFER_MEMORY_BARRIER;
transfer.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
transfer.dstAccessMask = VK_ACCESS_VERTEX_ATTRIBUTE_READ_BIT;
transfer.srcQueueFamilyIndex = transferFamilyIndex;
transfer.dstQueueFamilyIndex = graphicsFamilyIndex;
transfer.buffer = vertexBuffer;
transfer.offset = 0;
transfer.size = VK_WHOLE_SIZE;

// Rekord w kolejce transferu: release
vkCmdPipelineBarrier(transferCmd,
    VK_PIPELINE_STAGE_TRANSFER_BIT,
    VK_PIPELINE_STAGE_BOTTOM_OF_PIPE_BIT,
    0, 0, nullptr, 1, &transfer, 0, nullptr);

// Rekord w kolejce graphics: acquire
vkCmdPipelineBarrier(graphicsCmd,
    VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT,
    VK_PIPELINE_STAGE_VERTEX_INPUT_BIT,
    0, 0, nullptr, 1, &transfer, 0, nullptr);`),
            p("Zwróć uwagę na parę barier. Sama operacja release nic nie daje, jeśli graphics queue nie wykona odpowiadającego acquire. Obie strony muszą opisać ten sam zakres zasobu i te same rodziny kolejek."),
            tip("Najpierw jedna kolejka", "Jeśli dopiero budujesz renderer, rób uploady na kolejce graphics. Osobny transfer włącz, gdy masz już działające pomiary i wiesz, że kopiowanie blokuje klatkę."),
            warn("Błędny ownership transfer potrafi objawiać się dopiero pod obciążeniem. Testuj ścieżkę transferu na większych zasobach i przy włączonych validation layers."),
            exercise("Ścieżka transferu", "Sprawdź w swoim kodzie, ile queue families ma Twoje GPU. Zaimplementuj wariant A: wszystko na graphics. Zaimplementuj wariant B: staging upload na transfer, jeśli jest osobna rodzina. Porównaj złożoność.", "Wypisujesz indeksy rodzin kolejek", "Wariant A działa poprawnie", "Wariant B ma parę release/acquire")
          ]),
          l("v6-04", "Resize, minimize i czyszczenie", 46, 60, "OUT_OF_DATE, zerowy rozmiar i kolejność niszczenia.", [
            lead("Swapchain nie jest wieczny. Zmiana rozmiaru okna, trybu wyświetlania albo minimalizacja potrafią unieważnić całą ścieżkę prezentacji. Renderer produkcyjny musi to potraktować jako normalny scenariusz."),
            p("Po `vkAcquireNextImageKHR` i `vkQueuePresentKHR` możesz dostać `VK_ERROR_OUT_OF_DATE_KHR` albo `VK_SUBOPTIMAL_KHR`. Pierwszy oznacza, że swapchain trzeba odtworzyć. Drugi często pozwala jeszcze zaprezentować klatkę, ale i tak warto zaplanować odtworzenie."),
            h("Bezpieczny resize"),
            steps(
              "Wykryj zmianę rozmiaru lub wynik OUT_OF_DATE/SUBOPTIMAL.",
              "Poczekaj na `vkDeviceWaitIdle` albo na fence'y wszystkich klatek.",
              "Zniszcz framebuffer'y, image views, stare pipeline'y zależne od rozmiaru i swapchain.",
              "Utwórz nowy swapchain, image views, depth buffer i framebuffer'y.",
              "Zaktualizuj viewport, scissor i dane zależne od proporcji."
            ),
            code("C++", "odtworzenie swapchaina", `VkResult result = vkQueuePresentKHR(presentQueue, &present);

if (result == VK_ERROR_OUT_OF_DATE_KHR || result == VK_SUBOPTIMAL_KHR || framebufferResized) {
    framebufferResized = false;
    recreateSwapchain();
    return;
}

void recreateSwapchain() {
    int w = 0;
    int h = 0;
    getFramebufferSize(window, &w, &h);
    while (w == 0 || h == 0) {
        waitForEvents();
        getFramebufferSize(window, &w, &h);
    }

    vkDeviceWaitIdle(device);
    cleanupSwapchain();
    createSwapchain();
    createImageViews();
    createDepthResources();
    createFramebuffers();
}`),
            p("Minimalizacja na Windows często daje rozmiar 0×0. W tym stanie nie twórz swapchaina. Poczekaj na zdarzenie okna i dopiero po powrocie rozmiaru odtwórz zasoby. To eliminuje pętlę błędów przy zminimalizowanej aplikacji."),
            warn("Nigdy nie niszcz swapchaina, gdy GPU może jeszcze używać jego obrazów. `vkDeviceWaitIdle` jest proste i bezpieczne na etapie nauki. Później możesz zoptymalizować synchronizację, ale dopiero gdy rozumiesz pełny cykl życia zasobów."),
            tip("Sprzątaj w jednej funkcji", "Trzymaj parę `createSwapchain` / `cleanupSwapchain`. Każdy zasób zależny od rozmiaru powinien mieć jedno, oczywiste miejsce tworzenia i niszczenia."),
            exercise("Resize pod kontrolą", "Dodaj obsługę minimalizacji i zmiany rozmiaru okna w Visual Studio. Przeciągaj okno, minimalizuj je i wracaj do pulpitu. Renderer nie może crashować ani generować błędów walidacji.", "OUT_OF_DATE jest obsłużone", "Rozmiar 0×0 nie tworzy swapchaina", "Po resize obraz ma poprawne proporcje")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: synchronizacja i klatki",
      questions: [
        {
          q: "Czym różni się VkSemaphore od VkFence w typowej pętli renderowania?",
          options: [
            "VkFence służy tylko do tekstur, a VkSemaphore tylko do buforów.",
            "VkSemaphore synchronizuje pracę GPU-GPU, a VkFence pozwala CPU czekać na GPU.",
            "Oba obiekty są identyczne, ale VkFence działa szybciej.",
            "VkSemaphore jest odczytywany przez CPU przez vkGetSemaphoreCounterValue w każdym backendzie."
          ],
          answer: 1,
          explain: "Semafor porządkuje zależności między operacjami na GPU, natomiast fence sygnalizuje zakończenie pracy do CPU."
        },
        {
          q: "Co opisuje para srcStageMask i dstStageMask w barierze?",
          options: [
            "Format pikseli przed i po renderingu.",
            "Które etapy potoku mają zostać uporządkowane przed i po barierze.",
            "Nazwy shaderów użytych w pipeline.",
            "Rozmiar bufora stagingowego."
          ],
          answer: 1,
          explain: "Stage masks określają punkty potoku, między którymi ma zajść synchronizacja."
        },
        {
          q: "Kiedy potrzebny jest queue ownership transfer?",
          options: [
            "Zawsze, gdy używasz jednego VkDevice.",
            "Gdy zasób w trybie exclusive ma być użyty przez inną queue family.",
            "Tylko przy tworzeniu VkInstance.",
            "Tylko gdy używasz push constants."
          ],
          answer: 1,
          explain: "Transfer ownership jest potrzebny, gdy zasób exclusive przechodzi między różnymi rodzinami kolejek."
        },
        {
          q: "Jak bezpiecznie zareagować na VK_ERROR_OUT_OF_DATE_KHR po prezentacji?",
          options: [
            "Zignorować błąd i kontynuować rysowanie do starego swapchaina.",
            "Zniszczyć VkDevice i utworzyć je od nowa przy każdej klatce.",
            "Poczekać na bezpieczny moment, odtworzyć swapchain i zależne zasoby.",
            "Wyłączyć validation layers, aby ukryć komunikat."
          ],
          answer: 2,
          explain: "OUT_OF_DATE_KHR oznacza, że swapchain jest nieaktualny; trzeba go odtworzyć po upewnieniu się, że GPU nie używa starych zasobów."
        }
      ]
    }
  });
})();