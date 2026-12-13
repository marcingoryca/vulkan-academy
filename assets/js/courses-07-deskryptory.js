/* PRISM — kurs 07: Deskryptory i pipeline layout */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "deskryptory",
    title: "Deskryptory i pipeline layout",
    subtitle: "Binding model, push constants i skala bez barier.",
    level: "Zaawansowany",
    hours: 3,
    palette: ["#6366f1", "#ec4899"],
    motif: "bindings",
    icon: "grid",
    description: "Deskryptory to kontrakt między shaderami a zasobami. Ten kurs pokazuje, jak projektować layouty, aktualizować zestawy, przekazywać małe dane przez push constants i przygotować renderer na większą skalę.",
    outcomes: [
      "Projektujesz descriptor set layout, pool i aktualizacje bez kolizji typów.",
      "Używasz push constants i dynamicznych uniform bufferów z poprawnym alignmentem.",
      "Rozumiesz bindless, descriptor indexing i rolę pipeline layout oraz cache."
    ],
    modules: [
      {
        title: "Model bindingu",
        lessons: [
          l("v7-01", "Descriptor set layout, pool i update", 52, 60, "Bindingi, liczności i alokacja setów.", [
            lead("Shader nie widzi „obiektów C++”. Widzi bindingi opisane w układzie deskryptorów. Jeśli layout, pula i zapis deskryptora nie mówią tego samego, walidacja szybko to wychwyci, a renderer stanie się kruchy."),
            p("Descriptor set layout opisuje, czego shader oczekuje: numer bindingu, typ deskryptora, liczbę elementów i etapy, w których będzie używany. Pool jest magazynem pamięci na deskryptory, a descriptor set to konkretny zestaw wskaźników do zasobów zgodny z layoutem."),
            h("Elementy układu"),
            list(
              "<strong>binding</strong> — numer widoczny w GLSL, np. `layout(set = 0, binding = 1)`.",
              "<strong>descriptorType</strong> — np. `VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER` albo `VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER`.",
              "<strong>descriptorCount</strong> — zwykle 1, ale może być tablicą.",
              "<strong>stageFlags</strong> — które etapy shadera czytają ten zasób."
            ),
            code("C++", "layout, pool i update", `VkDescriptorSetLayoutBinding ubo{};
ubo.binding = 0;
ubo.descriptorType = VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER;
ubo.descriptorCount = 1;
ubo.stageFlags = VK_SHADER_STAGE_VERTEX_BIT;

VkDescriptorSetLayoutBinding sampler{};
sampler.binding = 1;
sampler.descriptorType = VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER;
sampler.descriptorCount = 1;
sampler.stageFlags = VK_SHADER_STAGE_FRAGMENT_BIT;

VkDescriptorSetLayoutBinding bindings[] = { ubo, sampler };
VkDescriptorSetLayoutCreateInfo layoutInfo{};
layoutInfo.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO;
layoutInfo.bindingCount = 2;
layoutInfo.pBindings = bindings;

VkDescriptorSetLayout setLayout = VK_NULL_HANDLE;
vkCreateDescriptorSetLayout(device, &layoutInfo, nullptr, &setLayout);`),
            code("C++", "alokacja i zapis", `VkDescriptorPoolSize sizes[2]{};
sizes[0].type = VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER;
sizes[0].descriptorCount = MAX_FRAMES_IN_FLIGHT;
sizes[1].type = VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER;
sizes[1].descriptorCount = MAX_FRAMES_IN_FLIGHT;

VkDescriptorPoolCreateInfo poolInfo{};
poolInfo.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO;
poolInfo.maxSets = MAX_FRAMES_IN_FLIGHT;
poolInfo.poolSizeCount = 2;
poolInfo.pPoolSizes = sizes;

VkDescriptorPool pool = VK_NULL_HANDLE;
vkCreateDescriptorPool(device, &poolInfo, nullptr, &pool);

VkDescriptorSetAllocateInfo alloc{};
alloc.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO;
alloc.descriptorPool = pool;
alloc.descriptorSetCount = 1;
alloc.pSetLayouts = &setLayout;

VkDescriptorSet set = VK_NULL_HANDLE;
vkAllocateDescriptorSets(device, &alloc, &set);

VkWriteDescriptorSet write{};
write.sType = VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET;
write.dstSet = set;
write.dstBinding = 0;
write.descriptorType = VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER;
write.descriptorCount = 1;
write.pBufferInfo = &bufferInfo;
vkUpdateDescriptorSets(device, 1, &write, 0, nullptr);`),
            warn("Pula ma twarde limity. Jeśli alokujesz więcej deskryptorów lub setów niż zadeklarowałeś, dostaniesz błąd alokacji. Planuj rozmiary na podstawie realnej liczby materiałów i klatek."),
            tip("Grupuj po częstotliwości zmian", "Set 0 może trzymać dane per frame, set 1 per materiał, set 2 per obiekt. Dzięki temu nie aktualizujesz wszystkiego przy każdym draw callu."),
            exercise("Pierwszy zestaw deskryptorów", "Zbuduj layout z UBO i teksturą, utwórz pool i jeden descriptor set. Podepnij je w nagrywaniu command buffera i sprawdź w walidacji, czy typy bindingów zgadzają się ze shaderem.", "Layout odpowiada GLSL", "Pool ma wystarczające limity", "vkCmdBindDescriptorSets używa właściwego layoutu")
          ]),
          l("v7-02", "Push constants i dynamiczne uniform buffery", 50, 60, "Małe dane co draw i alignment offsetów.", [
            lead("Nie wszystko wymaga osobnego deskryptora aktualizowanego co klatkę. Małe, często zmieniane dane najlepiej przekazać przez push constants albo dynamiczny offset w uniform bufferze."),
            p("Push constants to niewielki blok danych zapisany bezpośrednio w command bufferze. Limit rozmiaru zależy od GPU, ale specyfikacja gwarantuje minimum 128 bajtów. To idealne miejsce na indeks obiektu, macierz 4×4 albo kilka parametrów materiału."),
            code("C++", "push constants", `VkPushConstantRange range{};
range.stageFlags = VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT;
range.offset = 0;
range.size = sizeof(DrawPush);

VkPipelineLayoutCreateInfo layoutInfo{};
layoutInfo.sType = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO;
layoutInfo.setLayoutCount = 1;
layoutInfo.pSetLayouts = &setLayout;
layoutInfo.pushConstantRangeCount = 1;
layoutInfo.pPushConstantRanges = &range;

VkPipelineLayout pipelineLayout = VK_NULL_HANDLE;
vkCreatePipelineLayout(device, &layoutInfo, nullptr, &pipelineLayout);

DrawPush push{};
push.model = modelMatrix;
push.materialIndex = materialId;
vkCmdPushConstants(cmd, pipelineLayout,
    VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT,
    0, sizeof(DrawPush), &push);`),
            h("Dynamiczne uniform buffery"),
            p("Dynamiczny UBO pozwala użyć jednego deskryptora i podawać offset przy bindzie. W jednym dużym buforze możesz trzymać dane wielu obiektów, ale każdy offset musi spełniać `minUniformBufferOffsetAlignment` z `VkPhysicalDeviceLimits`."),
            code("C++", "dynamic offset", `VkDescriptorSetLayoutBinding dyn{};
dyn.binding = 0;
dyn.descriptorType = VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER_DYNAMIC;
dyn.descriptorCount = 1;
dyn.stageFlags = VK_SHADER_STAGE_VERTEX_BIT;

uint32_t dynamicOffset = objectIndex * alignedUboSize;
vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS,
    pipelineLayout, 0, 1, &set, 1, &dynamicOffset);`),
            list(
              "Push constants są szybkie, ale małe — sprawdź `maxPushConstantsSize`.",
              "Dynamiczny UBO ogranicza liczbę deskryptorów, ale wymaga ręcznego alignmentu.",
              "Dla dużych danych per obiekt lepszy bywa storage buffer."
            ),
            warn("Najczęstszy błąd przy dynamicznych UBO to ignorowanie alignmentu. Na jednym GPU „przejdzie”, a na innym dostaniesz błędne dane lub błąd walidacji."),
            exercise("Dane per obiekt", "Umieść transformacje kilku obiektów w jednym buforze i wybieraj je dynamicznym offsetem. W Visual Studio dodaj asercję, że offset jest wielokrotnością wymaganego alignmentu.", "Wyliczasz alignedUboSize", "Draw calle używają różnych offsetów", "Brak błędów walidacji dla dynamic offset")
          ])
        ]
      },
      {
        title: "Skala",
        lessons: [
          l("v7-03", "Bindless, descriptor indexing i update after bind", 56, 60, "Tablice deskryptorów i tekstury bez rebindowania.", [
            lead("Klasyczny model „jeden materiał — jeden bind” nie skaluje się dobrze przy tysiącach obiektów. Bindless i descriptor indexing pozwalają trzymać duże tablice zasobów i wybierać je indeksami z danych sceny."),
            p("Descriptor indexing to zestaw funkcji Vulkan 1.2 core (częściowo rozszerzanych wcześniej jako `VK_EXT_descriptor_indexing`). Umożliwia m.in. częściowo powiązane deskryptory, tablice o zmiennej liczbie elementów i aktualizacje po zbindowaniu setu. W praktyce oznacza to mniej przebudowywania deskryptorów."),
            h("Co daje bindless"),
            list(
              "Duża tablica tekstur dostępna pod indeksami.",
              "Mniej zmian deskryptorów między draw callami.",
              "Łatwiejszy GPU-driven rendering i sceny z wieloma materiałami.",
              "Większa odpowiedzialność za poprawność indeksów i życia zasobów."
            ),
            code("GLSL", "tablica tekstur", `#version 450
#extension GL_EXT_nonuniform_qualifier : require

layout(set = 0, binding = 0) uniform sampler2D textures[];

layout(push_constant) uniform Push {
    uint materialIndex;
} push;

layout(location = 0) in vec2 uv;
layout(location = 0) out vec4 outColor;

void main() {
    vec4 albedo = texture(textures[nonuniformEXT(push.materialIndex)], uv);
    outColor = albedo;
}`),
            code("C++", "flagi update after bind", `VkDescriptorBindingFlags flags =
    VK_DESCRIPTOR_BINDING_PARTIALLY_BOUND_BIT |
    VK_DESCRIPTOR_BINDING_UPDATE_AFTER_BIND_BIT;

VkDescriptorSetLayoutBindingFlagsCreateInfo flagsInfo{};
flagsInfo.sType = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_BINDING_FLAGS_CREATE_INFO;
flagsInfo.bindingCount = 1;
flagsInfo.pBindingFlags = &flags;

VkDescriptorSetLayoutBinding bind{};
bind.binding = 0;
bind.descriptorType = VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER;
bind.descriptorCount = 1024;
bind.stageFlags = VK_SHADER_STAGE_FRAGMENT_BIT;`),
            note("Przed użyciem sprawdź wsparcie w `VkPhysicalDeviceDescriptorIndexingFeatures`. Sam fakt, że kod się kompiluje, nie oznacza, że urządzenie udostępnia wszystkie flagi."),
            warn("Bindless nie zwalnia z zarządzania czasem życia zasobów. Jeśli shader odczyta indeks do zwolnionej tekstury, błąd będzie trudny do złapania. Trzymaj jawny system slotów i generacji."),
            exercise("Tablica tekstur", "Włącz descriptor indexing, utwórz tablicę tekstur i wybieraj jedną z nich przez push constant. Przetestuj co najmniej dwie różne tekstury bez rebindowania nowego setu.", "Sprawdzasz feature descriptor indexing", "Shader używa nonuniformEXT", "Zmiana indeksu wybiera inną teksturę")
          ]),
          l("v7-04", "Pipeline layout, kompatybilność i cache", 48, 60, "Kontrakt shadera i cache pipeline'ów.", [
            lead("Pipeline layout to podpis całego etapu rysowania: jakie deskryptory i push constants są widoczne. Błędy tutaj są subtelne, bo pipeline może się tworzyć poprawnie, a potem bindy nie pasują do założeń renderera."),
            p("Layout pipeline'u może współdzielić te same `VkDescriptorSetLayout` między wieloma pipeline'ami. To ważne dla kompatybilności: jeśli dwa pipeline'y używają zgodnych layoutów dla danego zestawu, możesz zostawić zbindowany set i zmienić pipeline bez ponownego bindowania."),
            h("Kompatybilność layoutów"),
            list(
              "Kompatybilność dotyczy układu setów, nie samego obiektu `VkPipelineLayout`.",
              "Ten sam set layout w tej samej pozycji zwykle daje kompatybilność.",
              "Push constants muszą być spójne z zakresem, którego używa shader.",
              "Nie mieszaj przypadkowo różnych kolejności setów — to psuje reuse."
            ),
            code("C++", "pipeline cache", `VkPipelineCacheCreateInfo cacheInfo{};
cacheInfo.sType = VK_STRUCTURE_TYPE_PIPELINE_CACHE_CREATE_INFO;
cacheInfo.initialDataSize = cacheBlob.size();
cacheInfo.pInitialData = cacheBlob.empty() ? nullptr : cacheBlob.data();

VkPipelineCache cache = VK_NULL_HANDLE;
vkCreatePipelineCache(device, &cacheInfo, nullptr, &cache);

VkGraphicsPipelineCreateInfo pipeInfo{};
pipeInfo.sType = VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO;
pipeInfo.layout = pipelineLayout;
// ... pozostałe pola ...

VkPipeline pipeline = VK_NULL_HANDLE;
vkCreateGraphicsPipelines(device, cache, 1, &pipeInfo, nullptr, &pipeline);

size_t size = 0;
vkGetPipelineCacheData(device, cache, &size, nullptr);
std::vector<uint8_t> data(size);
vkGetPipelineCacheData(device, cache, &size, data.data());`),
            p("`VkPipelineCache` przyspiesza tworzenie pipeline'ów, ale nie jest przenośny między różnymi sterownikami lub urządzeniami. Traktuj go jako lokalny cache, wersjonowany razem z danymi GPU. Przy starcie ładuj blob, przy zamknięciu zapisuj nowy."),
            tip("Wersjonuj cache", "Zapisz obok blobu identyfikator sterownika, wersję aplikacji i format danych. Gdy coś się zmienia, po prostu odrzuć stary cache."),
            warn("Cache pipeline'ów nie rozwiązuje problemu zbyt wielu pipeline'ów. Nadal warto ograniczać warianty, grupować stany i planować layouty tak, aby dało się je współdzielić."),
            exercise("Cache i layout", "Dodaj `VkPipelineCache` do tworzenia pipeline'u graficznego. Zapisz blob na dysk po pierwszym uruchomieniu i wczytaj go przy kolejnym. Zmierz w Visual Studio czas startu ścieżki tworzenia pipeline'u.", "Cache jest tworzony i niszczony poprawnie", "Blob jest zapisywany na dysku", "Drugi start używa initialData")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: deskryptory i pipeline layout",
      questions: [
        {
          q: "Co dzieje się, gdy pula deskryptorów jest za mała?",
          options: [
            "Vulkan automatycznie zwiększa pulę bez dodatkowych kosztów.",
            "Alokacja deskryptorów kończy się błędem, gdy wyczerpią się zadeklarowane limity.",
            "Shader sam przełącza się na push constants.",
            "Pool zamienia się w storage buffer."
          ],
          answer: 1,
          explain: "Descriptor pool ma stałe limity typów i liczby setów; po ich wyczerpaniu alokacja nie powiedzie się."
        },
        {
          q: "Jaka cecha najlepiej opisuje push constants?",
          options: [
            "Są przeznaczone na duże tablice tekstur.",
            "To mały blok danych przekazywany bezpośrednio przy nagrywaniu command buffera.",
            "Wymagają osobnego VkDescriptorPool.",
            "Działają tylko w compute shaderach."
          ],
          answer: 1,
          explain: "Push constants służą do szybkiego przekazywania małych danych i nie używają descriptor pool."
        },
        {
          q: "Po co w bindless używa się descriptor indexing?",
          options: [
            "Aby wymusić jeden stały obraz na wszystkie draw calle.",
            "Aby obsługiwać większe, elastyczne tablice deskryptorów, np. tekstur wybieranych indeksem.",
            "Aby wyłączyć walidację pamięci.",
            "Aby zastąpić pipeline layout."
          ],
          answer: 1,
          explain: "Descriptor indexing umożliwia m.in. duże tablice deskryptorów i aktualizacje po bindzie, co jest podstawą bindless."
        },
        {
          q: "Co daje kompatybilność pipeline layoutów?",
          options: [
            "Możliwość ponownego użycia zbindowanych deskryptorów przy zmianie pipeline'u, jeśli układ setów jest zgodny.",
            "Automatyczne generowanie shaderów.",
            "Gwarancję, że pipeline cache zadziała na każdym GPU.",
            "Możliwość pominięcia render passa."
          ],
          answer: 0,
          explain: "Zgodny układ setów pozwala zachować bindy deskryptorów między kompatybilnymi pipeline'ami."
        }
      ]
    }
  });
})();