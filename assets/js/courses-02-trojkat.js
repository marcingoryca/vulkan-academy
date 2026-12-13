/* PRISM — kurs 02: Pierwszy trójkąt */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "pierwszy-trojkat",
    title: "Pierwszy trójkąt",
    subtitle: "Swapchain, render pass, SPIR-V i pierwsza klatka na ekranie.",
    level: "Podstawy",
    hours: 4,
    palette: ["#3b82f6", "#ec4899"],
    motif: "triangle",
    icon: "play",
    description: "Od VkDevice i surface po pipeline graficzny, command buffery i prezentację. Ten kurs składa wszystkie elementy w działającą klatkę: obraz trafia do swapchainu, render pass go czyści, a vkCmdDraw uruchamia pierwszy trójkąt.",
    outcomes: [
      "Tworzysz swapchain i image views dla obrazów prezentacji.",
      "Rozumiesz render pass, framebuffery i ich związek z attachmentami.",
      "Nagrywasz komendy, submitujesz je i prezentujesz klatkę."
    ],
    modules: [
      {
        title: "Device i prezentacja",
        lessons: [
          l("v2-01", "Logical device, kolejki i surface", 50, 60, "Łączysz wybrane kolejki z surface i tworzysz logical device.", [
            lead("Masz instance i wybrane GPU. Teraz musisz połączyć je z oknem: utworzyć surface, wskazać rodzinę kolejek, która potrafi prezentować, i zbudować VkDevice z odpowiednimi rozszerzeniami."),
            p("Surface to abstrakcja okna albo innego celu prezentacji. W Windows tworzysz ją z uchwytu HWND i HINSTANCE przez <code>vkCreateWin32SurfaceKHR</code>, ale samo rozszerzenie jest platformowe. Instance musi mieć włączone <code>VK_KHR_surface</code> oraz <code>VK_KHR_win32_surface</code>; bez nich wywołanie zwróci błąd rozszerzenia."),
            h("Surface to most między oknem a Vulkanem"),
            p("Po utworzeniu surface musisz sprawdzić, która rodzina kolejek wspiera prezentację. <code>vkGetPhysicalDeviceSurfaceSupportKHR</code> zwraca VkBool32 dla pary rodzina–surface. To badanie wykonujesz na etapie wyboru urządzenia, przed utworzeniem VkDevice, bo później nie możesz już zmienić wybranej karty."),
            code("C++", "surface Windows i test prezentacji", `VkWin32SurfaceCreateInfoKHR surfaceInfo = { VK_STRUCTURE_TYPE_WIN32_SURFACE_CREATE_INFO_KHR };
surfaceInfo.hinstance = GetModuleHandle(nullptr);
surfaceInfo.hwnd = hwnd;

VkSurfaceKHR surface = VK_NULL_HANDLE;
VkResult result = vkCreateWin32SurfaceKHR(instance, &surfaceInfo, nullptr, &surface);
if (result != VK_SUCCESS) {
  // brak surface oznacza, że nie ma gdzie prezentować
}

VkBool32 presentSupported = VK_FALSE;
vkGetPhysicalDeviceSurfaceSupportKHR(physicalDevice, familyIndex, surface, &presentSupported);`),
            h("Jedna kolejka czy dwie"),
            p("Najprostszy wariant to jedna rodzina z grafiką i prezentem. Gdy karta ma osobną rodzinę present, tworzysz dwie kolejki i musisz pamiętać o przekazaniu własności obrazów swapchainu. Vulkan wymaga wtedy innego trybu współdzielenia albo jawnej bariery ownership, więc na start wybierz rodzinę uniwersalną."),
            list(
              "<strong>Queue family</strong> określa możliwości kolejki, ale nie jej konkretny egzemplarz.",
              "<strong>queueCount</strong> to liczba kolejek, które chcesz utworzyć w rodzinie.",
              "<strong>Priorytety</strong> ustawiasz przy tworzeniu urządzenia; wartości są normalizowane przez sterownik.",
              "<strong>VK_KHR_swapchain</strong> musi być włączone na urządzeniu, inaczej nie utworzysz swapchainu."
            ),
            p("Sama kolejka nie jest obiektem, który tworzysz bezpośrednio. VkDevice tworzy je zgodnie z VkDeviceQueueCreateInfo, a Ty pobierasz uchwyty przez <code>vkGetDeviceQueue</code>. Indeks kolejki musi być mniejszy od queueCount zadeklarowanego dla rodziny."),
            code("C++", "urządzenie z grafiką i prezentacją", `const char* deviceExtensions[] = { VK_KHR_SWAPCHAIN_EXTENSION_NAME };

VkDeviceQueueCreateInfo queues[2] = {};
queues[0].sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO;
queues[0].queueFamilyIndex = graphicsFamily;
queues[0].queueCount = 1;
queues[0].pQueuePriorities = &priority;

uint32_t queueCount = 1;
if (presentFamily != graphicsFamily) {
  queues[1].sType = VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO;
  queues[1].queueFamilyIndex = presentFamily;
  queues[1].queueCount = 1;
  queues[1].pQueuePriorities = &priority;
  queueCount = 2;
}

VkDeviceCreateInfo info = { VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO };
info.queueCreateInfoCount = queueCount;
info.pQueueCreateInfos = queues;
info.enabledExtensionCount = 1;
info.ppEnabledExtensionNames = deviceExtensions;

VkDevice device = VK_NULL_HANDLE;
vkCreateDevice(physicalDevice, &info, nullptr, &device);

vkGetDeviceQueue(device, graphicsFamily, 0, &graphicsQueue);
vkGetDeviceQueue(device, presentFamily, 0, &presentQueue);`),
            tip("Zbierz indeksy w jedną strukturę", "Trzymaj graphicsFamily, presentFamily i wybrany VkPhysicalDevice w strukturze kontekstu. Dzięki temu przy tworzeniu surface, swapchainu i command pooli nie kopiujesz tych samych zmiennych po całym kodzie."),
            warn("Jeśli rozdzielisz grafikę i prezent, nie zapomnij o własności zasobów. Obraz swapchainu utworzony w rodzinie prezentu musi zostać przekazany rodzinie grafiki przed pierwszym użyciem i oddany przed prezentacją."),
            exercise("Surface i device", "W Visual Studio dodaj obsługę Win32, utwórz surface z HWND i sprawdź wsparcie prezentacji dla każdej rodziny kolejek. Utwórz VkDevice z VK_KHR_swapchain i pobierz oba VkQueue. Zaloguj wybrane indeksy.", "Surface powstaje bez błędu", "Wybrana rodzina wspiera present", "Device i kolejki są gotowe do użycia")
          ]),
          l("v2-02", "Swapchain, image views i present mode", 56, 60, "Formaty, tryby prezentacji i obrazy, które trafią na ekran.", [
            lead("Swapchain to zestaw obrazów, które naprzemiennie renderujesz i pokazujesz w oknie. Jego konfiguracja zależy od możliwości surface, więc nie wpisujesz formatu ani rozmiaru na sztywno."),
            p("Zacznij od <code>vkGetPhysicalDeviceSurfaceCapabilitiesKHR</code>, <code>vkGetPhysicalDeviceSurfaceFormatsKHR</code> i <code>vkGetPhysicalDeviceSurfacePresentModesKHR</code>. Capabilities podają dopuszczalną liczbę obrazów, zakres rozmiaru i wspierane transformacje. Formaty określają kolor i przestrzeń barw, a tryby prezentacji — sposób synchronizacji z monitorem."),
            h("Formaty i tryby prezentacji"),
            p("Najczęściej wybierzesz <code>VK_FORMAT_B8G8R8A8_SRGB</code> lub <code>VK_FORMAT_B8G8R8A8_UNORM</code> w zależności od tego, czy chcesz, aby sprzęt wykonał konwersję sRGB. Rozmiar obrazu przyjmij z <code>currentExtent</code>, jeśli nie jest równy 0xFFFFFFFF; w przeciwnym razie użyj rozmiaru okna i ogranicz go do <code>minImageExtent</code> oraz <code>maxImageExtent</code>."),
            list(
              "<strong>FIFO</strong> — obrazy czekają w kolejce, brak tearingu, naturalna synchronizacja z odświeżaniem.",
              "<strong>MAILBOX</strong> — kolejka jednoelementowa, nowsza klatka zastępuje oczekującą, niski input lag.",
              "<strong>IMMEDIATE</strong> — prezentacja bez kolejki, może powodować tearing.",
              "<strong>FIFO_RELAXED</strong> — jak FIFO, ale spóźniona klatka może zostać pokazana od razu."
            ),
            h("Swapchain i image views"),
            p("Liczbę obrazów ustaw jako <code>minImageCount + 1</code>, ale nie przekraczaj <code>maxImageCount</code>, jeśli jest większe od zera. Tryb współdzielenia wybierz EXCLUSIVE, gdy graphicsFamily i presentFamily są takie same. Przy różnych rodzinach użyj CONCURRENT albo zaplanuj przekazywanie własności. Na koniec pobierz obrazy przez <code>vkGetSwapchainImagesKHR</code> i utwórz dla każdego VkImageView."),
            code("C++", "swapchain i widoki obrazów", `VkSwapchainCreateInfoKHR info = { VK_STRUCTURE_TYPE_SWAPCHAIN_CREATE_INFO_KHR };
info.surface = surface;
info.minImageCount = caps.minImageCount + 1;
if (caps.maxImageCount > 0 && info.minImageCount > caps.maxImageCount)
  info.minImageCount = caps.maxImageCount;
info.imageFormat = chosenFormat.format;
info.imageColorSpace = chosenFormat.colorSpace;
info.imageExtent = extent;
info.imageArrayLayers = 1;
info.imageUsage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT;
info.imageSharingMode = VK_SHARING_MODE_EXCLUSIVE;
info.preTransform = caps.currentTransform;
info.compositeAlpha = VK_COMPOSITE_ALPHA_OPAQUE_BIT_KHR;
info.presentMode = presentMode;
info.clipped = VK_TRUE;
info.oldSwapchain = VK_NULL_HANDLE;

VkSwapchainKHR swapchain = VK_NULL_HANDLE;
vkCreateSwapchainKHR(device, &info, nullptr, &swapchain);

uint32_t imageCount = 0;
vkGetSwapchainImagesKHR(device, swapchain, &imageCount, nullptr);
std::vector<VkImage> images(imageCount);
vkGetSwapchainImagesKHR(device, swapchain, &imageCount, images.data());

std::vector<VkImageView> views(imageCount);
for (uint32_t i = 0; i < imageCount; ++i) {
  VkImageViewCreateInfo view = { VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO };
  view.image = images[i];
  view.viewType = VK_IMAGE_VIEW_TYPE_2D;
  view.format = info.imageFormat;
  view.components.r = VK_COMPONENT_SWIZZLE_IDENTITY;
  view.components.g = VK_COMPONENT_SWIZZLE_IDENTITY;
  view.components.b = VK_COMPONENT_SWIZZLE_IDENTITY;
  view.components.a = VK_COMPONENT_SWIZZLE_IDENTITY;
  view.subresourceRange.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
  view.subresourceRange.levelCount = 1;
  view.subresourceRange.layerCount = 1;
  vkCreateImageView(device, &view, nullptr, &views[i]);
}`),
            p("Swapchain jest wrażliwy na rozmiar okna. Gdy okno się zmienia, surface zwraca nowe capabilities, a Ty tworzysz nowy swapchain i przekazujesz stary w polu <code>oldSwapchain</code>. Nie niszcz starych image views, dopóki GPU nie skończy klatki, w której ich używało."),
            tip("Trzymaj format i extent razem", "Zapisz wybrany format, colorSpace i extent w strukturze swapchainu. Render pass i framebuffery muszą używać dokładnie tych samych wartości — rozjazd formatu kończy się błędem walidacji albo czarnym ekranem."),
            warn("Obsłuż VK_ERROR_OUT_OF_DATE_KHR i VK_SUBOPTIMAL_KHR. Pierwszy oznacza, że swapchain trzeba odtworzyć, drugi że obraz nadal się prezentuje, ale konfiguracja przestała być optymalna. Ignorowanie ich prowadzi do zawieszenia przy zmianie rozmiaru okna."),
            exercise("Swapchain w praktyce", "W Visual Studio rozbuduj projekt o wybór formatu i trybu prezentacji, utworzenie swapchainu oraz image views. Wypisz w konsoli liczbę obrazów i wybrany present mode. Zmień rozmiar okna i sprawdź, jaki VkResult zwraca prezentacja.", "Format i extent pochodzą z surface", "Image views powstają dla każdego obrazu", "Wiesz, kiedy swapchain jest nieaktualny")
          ])
        ]
      },
      {
        title: "Render pass i draw",
        lessons: [
          l("v2-03", "Render pass, framebuffery i command buffery", 55, 60, "Attachments, subpass i nagrywanie pierwszej klatki.", [
            lead("Render pass opisuje strukturę jednego przejścia renderowania: jakie obrazy są attachmentami, jak je wczytać i zapisać oraz w jakich layoutach będą używane. Framebuffer wiąże ten opis z konkretnymi widokami."),
            p("Render pass nie wykonuje rysowania. To kontrakt, na podstawie którego sterownik planuje pracę i przełącza layouty obrazów. Attachment color ma format zgodny ze swapchainem, loadOp CLEAR czyści obraz przed subpassem, a storeOp STORE zostawia wynik dla prezentacji. initialLayout UNDEFINED pozwala sterownikowi zignorować poprzednią zawartość, a finalLayout PRESENT_SRC_KHR przygotowuje obraz do oddania do swapchainu."),
            h("Attachmenty, subpass i zależności"),
            p("Subpass deklaruje, które attachmenty czyta i do których pisze. Dla prostego trójkąta wystarczy jeden subpass z jednym color attachmentem w layoutcie COLOR_ATTACHMENT_OPTIMAL. Zależność zewnętrzna ustala, że zapis koloru musi być widoczny przed kolejnym użyciem obrazu — bez niej walidacja zgłosi brak synchronizacji."),
            code("C++", "render pass z jednym kolorem", `VkAttachmentDescription color = {};
color.format = swapchainFormat;
color.samples = VK_SAMPLE_COUNT_1_BIT;
color.loadOp = VK_ATTACHMENT_LOAD_OP_CLEAR;
color.storeOp = VK_ATTACHMENT_STORE_OP_STORE;
color.stencilLoadOp = VK_ATTACHMENT_LOAD_OP_DONT_CARE;
color.stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE;
color.initialLayout = VK_IMAGE_LAYOUT_UNDEFINED;
color.finalLayout = VK_IMAGE_LAYOUT_PRESENT_SRC_KHR;

VkAttachmentReference colorRef = { 0, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL };

VkSubpassDescription subpass = {};
subpass.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS;
subpass.colorAttachmentCount = 1;
subpass.pColorAttachments = &colorRef;

VkSubpassDependency dep = {};
dep.srcSubpass = VK_SUBPASS_EXTERNAL;
dep.dstSubpass = 0;
dep.srcStageMask = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
dep.dstStageMask = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
dep.dstAccessMask = VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT;

VkRenderPassCreateInfo rp = { VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO };
rp.attachmentCount = 1;
rp.pAttachments = &color;
rp.subpassCount = 1;
rp.pSubpasses = &subpass;
rp.dependencyCount = 1;
rp.pDependencies = &dep;

VkRenderPass renderPass = VK_NULL_HANDLE;
vkCreateRenderPass(device, &rp, nullptr, &renderPass);`),
            h("Framebuffery i command buffery"),
            p("Framebuffer to kombinacja render passu i konkretnych image views. Potrzebujesz jednego framebuffera na każdy obraz swapchainu, bo każda klatka może trafić do innego obrazu. Command buffer nagrywasz raz na klatkę: begin, begin render pass z wybranym framebufferem, komendy rysowania, end render pass, end."),
            p("Command pool tworzysz z flagą <code>VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT</code>, jeśli chcesz resetować pojedyncze bufory. Dla klatek w locie wygodniejszy jest osobny pool na klatkę. Pamiętaj, że command buffer nie może być resetowany ani nagrywany, gdy GPU go wykonuje."),
            code("C++", "framebuffer i nagranie klatki", `VkFramebufferCreateInfo fb = { VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO };
fb.renderPass = renderPass;
fb.attachmentCount = 1;
fb.pAttachments = &views[i];
fb.width = extent.width;
fb.height = extent.height;
fb.layers = 1;
vkCreateFramebuffer(device, &fb, nullptr, &framebuffers[i]);

// nagranie jednej klatki
vkResetCommandBuffer(cmd, 0);
VkCommandBufferBeginInfo begin = { VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO };
begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
vkBeginCommandBuffer(cmd, &begin);

VkClearValue clear{};
clear.color = { { 0.05f, 0.07f, 0.12f, 1.0f } };

VkRenderPassBeginInfo pass = { VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO };
pass.renderPass = renderPass;
pass.framebuffer = framebuffers[imageIndex];
pass.renderArea.extent = extent;
pass.clearValueCount = 1;
pass.pClearValues = &clear;

vkCmdBeginRenderPass(cmd, &pass, VK_SUBPASS_CONTENTS_INLINE);
// tutaj pojawi się bind pipeline i vkCmdDraw
vkCmdEndRenderPass(cmd);
vkEndCommandBuffer(cmd);`),
            note("Vulkan 1.3 i dynamic rendering", "Render pass nie jest jedyną drogą. Vulkan 1.3 promuje VK_KHR_dynamic_rendering, gdzie zamiast VkRenderPass i framebuffera opisujesz attachmenty bezpośrednio w komendzie. Klasyczny render pass nadal jest dobrym modelem nauki, bo jasno pokazuje zależności."),
            tip("Jeden framebuffer na obraz", "Nie twórz jednego framebuffera i nie podmieniaj w nim attachmentu. Liczba framebufferów musi odpowiadać liczbie obrazów swapchainu, inaczej przy zmianie obrazu użyjesz niewłaściwego widoku."),
            warn("finalLayout musi pasować do sposobu użycia obrazu. Jeśli render pass kończy obraz w PRESENT_SRC_KHR, nie możesz później czytać go jako tekstury bez przejścia layoutu. Zaplanuj łańcuch layoutów z góry."),
            exercise("Pierwsze clear", "W Visual Studio dodaj render pass i framebuffery dla wszystkich obrazów swapchainu, a następnie nagraj command buffer, który czyści ekran kolorem. Submituj go i zaprezentuj klatkę. Sprawdź, czy kolor pojawia się stabilnie.", "Render pass tworzy się bez błędów", "Framebuffery pokrywają wszystkie obrazy", "Ekran jest czyszczony wybranym kolorem")
          ]),
          l("v2-04", "SPIR-V, graphics pipeline i pierwszy draw", 58, 60, "Shader stages, dynamiczny viewport i vkCmdDraw.", [
            lead("Shader w Vulkanie to moduł SPIR-V. Pipeline graficzny zbiera dwa takie moduły z pełnym opisem stanu rasteryzacji i tworzy niezmienny obiekt, który możesz bindować i rysować."),
            p("GLSL 450 kompilujesz do SPIR-V przez <code>glslc -fshader-stage=vert triangle.vert -o triangle.vert.spv</code>. Plik wynikowy zawiera binarny kod pośredni z nagłówkiem magic. Sterownik nie widzi już GLSL — widzi SPIR-V i to on odpowiada za dalszą kompilację do instrukcji GPU. Tworząc VkShaderModule, przekazujesz rozmiar w bajtach i wskaźnik na dane odczytane z pliku."),
            h("Od GLSL do SPIR-V"),
            p("Najprostszy trójkąt nie potrzebuje bufora wierzchołków. Pozycje możesz wyprowadzić z <code>gl_VertexIndex</code>, a kolory przypisać na sztywno. Taki shader jest dobrym testem pipeline'u, bo eliminuje całą warstwę transferu danych i pozwala skupić się na stage'ach oraz rasteryzacji."),
            code("GLSL", "triangle.vert i triangle.frag", `// triangle.vert
#version 450

vec2 positions[3] = vec2[](
  vec2( 0.0, -0.5),
  vec2( 0.5,  0.5),
  vec2(-0.5,  0.5)
);

void main() {
  gl_Position = vec4(positions[gl_VertexIndex], 0.0, 1.0);
}

// triangle.frag
#version 450
layout(location = 0) out vec4 outColor;

void main() {
  outColor = vec4(0.20, 0.70, 1.00, 1.0);
}`),
            h("Pipeline graficzny"),
            p("VkPipelineShaderStageCreateInfo wskazuje moduł i funkcję wejściową, standardowo <code>main</code>. Vertex input możesz zostawić pusty, bo shader nie czyta bufora. Input assembly ustawia TRIANGLE_LIST, rasterizer wypełnia trójkąty, a multisample i color blend opisują próbkowanie oraz zapis koloru. Viewport i scissor ustaw jako dynamiczne, żeby nie tworzyć nowego pipeline'u przy zmianie rozmiaru okna."),
            p("VkPipelineLayout określa, jakie deskryptory i push constants widzi shader. Na tym etapie layout jest pusty, ale musi istnieć — pipeline bez layoutu jest niepełny. Samo <code>vkCreateGraphicsPipelines</code> może być kosztowne, więc twórz pipeline'y przy starcie albo w tle, nigdy w środku gorącej pętli klatki."),
            code("C++", "szkic pipeline'u graficznego", `VkPipelineShaderStageCreateInfo stages[2] = {};
stages[0].sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
stages[0].stage = VK_SHADER_STAGE_VERTEX_BIT;
stages[0].module = vertModule;
stages[0].pName = "main";
stages[1].sType = VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
stages[1].stage = VK_SHADER_STAGE_FRAGMENT_BIT;
stages[1].module = fragModule;
stages[1].pName = "main";

VkPipelineVertexInputStateCreateInfo vertexInput = { VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO };
VkPipelineInputAssemblyStateCreateInfo assembly = { VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO };
assembly.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;

VkViewport viewport{ 0.0f, 0.0f, (float)extent.width, (float)extent.height, 0.0f, 1.0f };
VkRect2D scissor{ { 0, 0 }, extent };
VkPipelineViewportStateCreateInfo viewportState = { VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO };
viewportState.viewportCount = 1;
viewportState.pViewports = &viewport;
viewportState.scissorCount = 1;
viewportState.pScissors = &scissor;

VkDynamicState dynamicStates[] = { VK_DYNAMIC_STATE_VIEWPORT, VK_DYNAMIC_STATE_SCISSOR };
VkPipelineDynamicStateCreateInfo dynamic = { VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO };
dynamic.dynamicStateCount = 2;
dynamic.pDynamicStates = dynamicStates;

VkPipelineRasterizationStateCreateInfo raster = { VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO };
raster.polygonMode = VK_POLYGON_MODE_FILL;
raster.cullMode = VK_CULL_MODE_NONE;
raster.frontFace = VK_FRONT_FACE_COUNTER_CLOCKWISE;
raster.lineWidth = 1.0f;

VkPipelineMultisampleStateCreateInfo ms = { VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO };
ms.rasterizationSamples = VK_SAMPLE_COUNT_1_BIT;

VkPipelineColorBlendAttachmentState blendAttachment{};
blendAttachment.colorWriteMask = 0xF;
VkPipelineColorBlendStateCreateInfo blend = { VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO };
blend.attachmentCount = 1;
blend.pAttachments = &blendAttachment;

VkGraphicsPipelineCreateInfo pipe = { VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO };
pipe.stageCount = 2;
pipe.pStages = stages;
pipe.pVertexInputState = &vertexInput;
pipe.pInputAssemblyState = &assembly;
pipe.pViewportState = &viewportState;
pipe.pRasterizationState = &raster;
pipe.pMultisampleState = &ms;
pipe.pColorBlendState = &blend;
pipe.pDynamicState = &dynamic;
pipe.layout = pipelineLayout;
pipe.renderPass = renderPass;
pipe.subpass = 0;

VkPipeline pipeline = VK_NULL_HANDLE;
vkCreateGraphicsPipelines(device, VK_NULL_HANDLE, 1, &pipe, nullptr, &pipeline);`),
            h("Pierwsza klatka"),
            p("Kolejność w command bufferze jest krótka: bind pipeline, ustaw dynamiczny viewport i scissor, wywołaj <code>vkCmdDraw(cmd, 3, 1, 0, 0)</code> wewnątrz render passu. Trzy pierwsze argumenty to liczba wierzchołków, instancji i pierwszy wierzchołek. Synchronizację załatwiasz semaforami: imageAvailable czeka na acquire, renderFinished sygnalizuje zakończenie zapisu koloru, a fence pilnuje, żeby CPU nie nadpisał command buffera w użyciu."),
            code("C++", "bind, viewport i draw", `vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
vkCmdSetViewport(cmd, 0, 1, &viewport);
vkCmdSetScissor(cmd, 0, 1, &scissor);
vkCmdDraw(cmd, 3, 1, 0, 0);

VkSubmitInfo submit = { VK_STRUCTURE_TYPE_SUBMIT_INFO };
VkPipelineStageFlags waitStage = VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
submit.waitSemaphoreCount = 1;
submit.pWaitSemaphores = &imageAvailable;
submit.pWaitDstStageMask = &waitStage;
submit.commandBufferCount = 1;
submit.pCommandBuffers = &cmd;
submit.signalSemaphoreCount = 1;
submit.pSignalSemaphores = &renderFinished;
vkQueueSubmit(graphicsQueue, 1, &submit, inFlightFence);`),
            tip("Włącz dynamiczny viewport od razu", "Pipeline z zaszytym viewportem trzeba odtworzyć po każdej zmianie rozmiaru okna. Dynamiczne stany VK_DYNAMIC_STATE_VIEWPORT i VK_DYNAMIC_STATE_SCISSOR kosztują jedno wywołanie na klatkę i oszczędzają dziesiątki milisekund przy resize."),
            exercise("Trójkąt na ekranie", "W Visual Studio skompiluj oba shadery przez glslc, utwórz VkShaderModule i pipeline graficzny. Nagraj komendy z vkCmdDraw, submituj z semaforami i zaprezentuj. Uruchom walidację i doprowadź do braku ostrzeżeń.", "SPIR-V ładuje się bez błędu", "Pipeline powstaje dla poprawnego render passu", "Trójkąt jest widoczny i stabilny")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: pierwszy trójkąt",
      questions: [
        {
          q: "Który tryb prezentacji gwarantuje brak tearingu i synchronizację z odświeżaniem?",
          options: [
            "FIFO",
            "IMMEDIATE",
            "MAILBOX",
            "FIFO_RELAXED"
          ],
          answer: 0,
          explain: "FIFO kolejkuje obrazy i pokazuje je zgodnie z odświeżaniem monitora. IMMEDIATE może powodować tearing, a FIFO_RELAXED dopuszcza spóźnioną klatkę."
        },
        {
          q: "Co opisuje VkRenderPass?",
          options: [
            "Format pliku SPIR-V",
            "Liczbę klatek w locie",
            "Attachmenty, subpassy i zależności jednego przejścia renderowania",
            "Sposób alokacji pamięci wierzchołków"
          ],
          answer: 2,
          explain: "Render pass jest kontraktem opisującym attachmenty, ich load/store op, layouty oraz zależności między subpassami."
        },
        {
          q: "Czym jest SPIR-V?",
          options: [
            "Biblioteką do obsługi okien",
            "Binarnym formatem pośrednim shaderów, który otrzymuje sterownik",
            "Formatem tekstur kompresowanych",
            "Warstwą walidacji Vulkan"
          ],
          answer: 1,
          explain: "GLSL kompilujesz do SPIR-V, a Vulkan przekazuje ten binarny kod sterownikowi, który tłumaczy go na instrukcje GPU."
        },
        {
          q: "Do czego służy VkFence w pętli klatki?",
          options: [
            "Do sygnalizowania gotowości obrazu swapchainu",
            "Do zmiany layoutu obrazu",
            "Do kompilacji shaderów w tle",
            "Do oczekiwania przez CPU, aż GPU zakończy command buffer"
          ],
          answer: 3,
          explain: "Fence jest synchronizowany przez CPU. Czekasz na niego przed ponownym nagraniem command buffera, żeby nie nadpisać pracy, którą GPU nadal wykonuje."
        }
      ]
    }
  });
})();
