/* PRISM — kurs 10: Ray tracing w Vulkan */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "raytracing",
    title: "Ray tracing w Vulkan",
    subtitle: "Akceleratory, shadery RT i hybrydowy render.",
    level: "Legenda",
    hours: 4,
    palette: ["#ec4899", "#8b5cf6"],
    motif: "ray",
    icon: "camera",
    description: "Ray tracing w Vulkanie to nie jedna funkcja, a cały zestaw rozszerzeń: struktury akceleracyjne, pipeline RT, shader binding table i kompozycja z rasterem. Ten kurs prowadzi od geometrii do finalnego obrazu.",
    outcomes: [
      "Budujesz BLAS i TLAS oraz aktualizujesz je bez przebudowy całej sceny.",
      "Piszesz shadery ray generation, closest hit i miss z poprawnym payloadem.",
      "Łączysz rasteryzację z ray tracingiem i dokładasz denoiser."
    ],
    modules: [
      {
        title: "Akceleratory",
        lessons: [
          l("v10-01", "VK_KHR_ray_tracing_pipeline i BLAS", 58, 60, "Geometria, scratch i budowa bottom-level.", [
            lead("Ray tracing zaczyna się od struktury akceleracyjnej. GPU musi szybko odpowiadać na pytanie, w który trójkąt trafił promień. BLAS to zbudowana dla jednej geometrii hierarchia, która to umożliwia."),
            h("Rozszerzenia i warunki wstępne"),
            p("Do śledzenia promieni potrzebujesz <code>VK_KHR_acceleration_structure</code> oraz <code>VK_KHR_ray_tracing_pipeline</code>, a do budowy asynchronicznej także <code>VK_KHR_deferred_host_operations</code>. Struktury akceleracyjne adresujesz przez <code>VkDeviceAddress</code>, więc włącz feature <code>bufferDeviceAddress</code>. Shadery RT kompilujesz do SPIR-V 1.4 i nowszego — w <code>glslc</code> ustaw target environment <code>vulkan1.2spv1.4</code> albo nowszy."),
            list(
              "<strong>BLAS</strong> — bottom-level, jedna geometria: wierzchołki, indeksy, opcjonalnie transformacja.",
              "<strong>TLAS</strong> — top-level, lista instancji wskazujących BLAS-y.",
              "<strong>Scratch</strong> — pamięć tymczasowa budowy, zwalniana po zakończeniu.",
              "<strong>Device address</strong> — uchwyt, którym shader i TLAS odwołują się do struktury."
            ),
            p("Geometrię definiujesz jako <code>VkAccelerationStructureGeometryKHR</code> typu trójkątów. Wskaźniki na wierzchołki i indeksy są adresami urządzenia, nie uchwytami buforów. Bufory muszą mieć usage <code>VK_BUFFER_USAGE_ACCELERATION_STRUCTURE_BUILD_INPUT_READ_ONLY_BIT_KHR</code> oraz <code>VK_BUFFER_USAGE_SHADER_DEVICE_ADDRESS_BIT</code>."),
            code("C++", "geometria BLAS i zapytanie o rozmiary", `VkAccelerationStructureGeometryTrianglesDataKHR tris = {};
tris.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_TRIANGLES_DATA_KHR;
tris.vertexFormat = VK_FORMAT_R32G32B32_SFLOAT;
tris.vertexData.deviceAddress = vertexAddress;
tris.vertexStride = sizeof(Vertex);
tris.maxVertex = vertexCount - 1;
tris.indexType = VK_INDEX_TYPE_UINT32;
tris.indexData.deviceAddress = indexAddress;

VkAccelerationStructureGeometryKHR geometry = {};
geometry.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_KHR;
geometry.geometryType = VK_GEOMETRY_TYPE_TRIANGLES_KHR;
geometry.flags = VK_GEOMETRY_OPAQUE_BIT_KHR;
geometry.geometry.triangles = tris;

VkAccelerationStructureBuildGeometryInfoKHR info = {};
info.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_GEOMETRY_INFO_KHR;
info.type = VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR;
info.flags = VK_BUILD_ACCELERATION_STRUCTURE_PREFER_FAST_TRACE_BIT_KHR;
info.mode = VK_BUILD_ACCELERATION_STRUCTURE_MODE_BUILD_KHR;
info.geometryCount = 1;
info.pGeometries = &geometry;

uint32_t primitiveCount = indexCount / 3;
VkAccelerationStructureBuildSizesInfoKHR sizes = {};
sizes.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_SIZES_INFO_KHR;
vkGetAccelerationStructureBuildSizesKHR(device,
  VK_ACCELERATION_STRUCTURE_BUILD_TYPE_DEVICE_KHR,
  &info, &primitiveCount, &sizes);`),
            h("Budowa i pamięć"),
            p("Rozmiar struktury i scratch pochodzą z zapytania o rozmiary. Bufor struktury tworzysz z usage <code>VK_BUFFER_USAGE_ACCELERATION_STRUCTURE_STORAGE_BIT_KHR</code>, a sam obiekt przez <code>vkCreateAccelerationStructureKHR</code>. Scratch najlepiej trzymać w pamięci urządzenia i wyrównać do <code>minAccelerationStructureScratchOffsetAlignment</code> z właściwości urządzenia."),
            p("Sama budowa trafia do command buffera przez <code>vkCmdBuildAccelerationStructuresKHR</code>. Po niej postaw barierę na <code>VK_PIPELINE_STAGE_ACCELERATION_STRUCTURE_BUILD_BIT_KHR</code> z dostępem do odczytu struktury. Jeśli budujesz wiele BLAS-ów, rób to w jednej komendzie — sterownik lepiej zaplanuje pracę."),
            code("C++", "utworzenie i budowa BLAS", `VkAccelerationStructureCreateInfoKHR asci = {};
asci.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_CREATE_INFO_KHR;
asci.buffer = asBuffer;
asci.offset = 0;
asci.size = sizes.accelerationStructureSize;
asci.type = VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR;
vkCreateAccelerationStructureKHR(device, &asci, nullptr, &blas);

info.dstAccelerationStructure = blas;
info.scratchData.deviceAddress = scratchAddress;

VkAccelerationStructureBuildRangeInfoKHR range = {};
range.primitiveCount = primitiveCount;
range.primitiveOffset = 0;
range.firstVertex = 0;
range.transformOffset = 0;

const VkAccelerationStructureBuildRangeInfoKHR* ranges[] = { &range };
vkCmdBuildAccelerationStructuresKHR(cmd, 1, &info, ranges);`),
            tip("Kompaktuj duże BLAS-y", "Po budowie możesz skopiować strukturę do mniejszego bufora przez <code>vkCmdCopyAccelerationStructureKHR</code> z trybem compact. Dla ciężkich siatek oszczędza to sporo pamięci, kosztem jednego dodatkowego przebiegu."),
            warn("Nie modyfikuj buforów wierzchołków i indeksów, dopóki BLAS ich używa, chyba że przebudujesz strukturę. Sterownik nie śledzi zawartości buforów — zmiana danych bez przebudowy daje błędne trafienia."),
            exercise("Pierwszy BLAS", "Zbuduj BLAS dla jednej siatki. Wypisz rozmiar struktury, scratch i adres urządzenia. Sprawdź walidacją, czy bufory mają właściwe flagi usage i czy bariera po budowie jest poprawna.", "BLAS powstaje bez błędu", "Bufory mają flagi build input i device address", "Bariera obejmuje etap budowy")
          ]),
          l("v10-02", "TLAS, instancje i aktualizacja", 54, 60, "Top-level, transformacje i refit.", [
            lead("TLAS nie zawiera geometrii. Zawiera instancje: transformację, maskę, indeks niestandardowy i referencję do BLAS. To on łączy wiele siatek w jedną scenę, którą shader może przeszukać jednym wywołaniem."),
            h("Instancja i transformacja"),
            p("Każda instancja to <code>VkAccelerationStructureInstanceKHR</code>. Transformacja jest macierzą 3 na 4 w układzie wierszowym, bez ostatniego wiersza. Łatwo tu o błąd: transpozycja albo pominięcie skali daje promienie trafiające w zupełnie inne miejsce. Maska 8 bitów pozwala wyłączyć instancję z konkretnych promieni, a <code>instanceCustomIndex</code> przenosi indeks materiału do shadera."),
            p("Dane instancji leżą w buforze z adresem urządzenia. Geometria TLAS ma typ <code>VK_GEOMETRY_TYPE_INSTANCES_KHR</code>, a <code>arrayOfPointers</code> ustawiasz na <code>VK_FALSE</code>, bo instancje są tablicą struktur, nie tablicą wskaźników. Sam TLAS budujesz tak samo jak BLAS, tylko z innym typem."),
            code("C++", "wypełnienie instancji i budowa TLAS", `VkAccelerationStructureInstanceKHR inst = {};
inst.transform = toTransformMatrix(worldMatrix); // 3 wiersze po 4 floaty
inst.instanceCustomIndex = materialIndex & 0xFFFFFF;
inst.mask = 0xFF;
inst.instanceShaderBindingTableRecordOffset = hitGroupIndex;
inst.flags = VK_GEOMETRY_INSTANCE_TRIANGLE_FACING_CULL_DISABLE_BIT_KHR;
inst.accelerationStructureReference = blasAddress;
memcpy(instanceData + i * sizeof(inst), &inst, sizeof(inst));

VkAccelerationStructureGeometryInstancesDataKHR instances = {};
instances.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_INSTANCES_DATA_KHR;
instances.arrayOfPointers = VK_FALSE;
instances.data.deviceAddress = instanceBufferAddress;

VkAccelerationStructureGeometryKHR tlasGeom = {};
tlasGeom.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_KHR;
tlasGeom.geometryType = VK_GEOMETRY_TYPE_INSTANCES_KHR;
tlasGeom.geometry.instances = instances;

VkAccelerationStructureBuildGeometryInfoKHR tlasInfo = {};
tlasInfo.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_GEOMETRY_INFO_KHR;
tlasInfo.type = VK_ACCELERATION_STRUCTURE_TYPE_TOP_LEVEL_KHR;
tlasInfo.mode = VK_BUILD_ACCELERATION_STRUCTURE_MODE_BUILD_KHR;
tlasInfo.geometryCount = 1;
tlasInfo.pGeometries = &tlasGeom;
tlasInfo.dstAccelerationStructure = tlas;`),
            h("Aktualizacja i refit"),
            p("Gdy zmienia się tylko transformacja instancji, nie musisz przebudowywać całego TLAS od zera. Tryb <code>VK_BUILD_ACCELERATION_STRUCTURE_MODE_UPDATE_KHR</code> pozwala zaktualizować istniejącą strukturę, podając ją jako źródło i cel. To znacznie tańsze, ale jakość hierarchii z czasem spada, więc co jakiś czas rób pełną przebudowę. Zmiana liczby instancji zawsze wymaga przebudowy."),
            p("Dla animowanych siatek BLAS również można aktualizować, ale tylko gdy powstał z flagą <code>ALLOW_UPDATE_BIT_KHR</code>. Update nie zmienia topologii — liczba trójkątów i indeksów musi pozostać taka sama. To ograniczenie jest częstym źródłem błędów przy morph targetach."),
            code("C++", "update zamiast pełnej budowy", `tlasInfo.mode = VK_BUILD_ACCELERATION_STRUCTURE_MODE_UPDATE_KHR;
tlasInfo.srcAccelerationStructure = tlas;
tlasInfo.dstAccelerationStructure = tlas;

VkAccelerationStructureBuildRangeInfoKHR range = {};
range.primitiveCount = instanceCount;
range.primitiveOffset = 0;
range.firstVertex = 0;
range.transformOffset = 0;

const VkAccelerationStructureBuildRangeInfoKHR* ranges[] = { &range };
vkCmdBuildAccelerationStructuresKHR(cmd, 1, &tlasInfo, ranges);`),
            tip("Sortuj instancje po BLAS", "Instancje wskazujące ten sam BLAS układaj obok siebie. Poprawia to lokalność pamięci podczas budowy i trafień. Przy dużych scenach różnica bywa zauważalna."),
            warn("Aktualizacja TLAS wymaga tej samej liczby instancji i tego samego bufora danych. Zmiana rozmiaru tablicy bez przebudowy to niezdefiniowane zachowanie, którego walidacja może nie wychwycić."),
            exercise("Scena z instancjami", "Zbuduj TLAS z kilkudziesięciu instancji tej samej siatki, każda z inną transformacją. Następnie animuj je i przełącz na tryb update. Sprawdź, czy promienie trafiają w ruchome obiekty.", "Transformacje są poprawne", "TLAS buduje się i aktualizuje", "Trafienia zgadzają się z rasterem")
          ])
        ]
      },
      {
        title: "Shadery RT",
        lessons: [
          l("v10-03", "Ray generation, closest hit i miss", 58, 60, "Payload, traceRayEXT i atrybuty trafienia.", [
            lead("Shader ray generation jest odpowiednikiem vertex shadera dla promieni. Uruchamia się raz na piksel albo na próbkę, konstruuje promień i wywołuje <code>traceRayEXT</code>. Wynik wraca do niego przez payload."),
            h("Ray generation"),
            p("W GLSL potrzebujesz rozszerzenia <code>GL_EXT_ray_tracing</code>. Pozycję na ekranie bierzesz z <code>gl_LaunchIDEXT</code> i <code>gl_LaunchSizeEXT</code>. Payload deklarujesz przez <code>layout(location = 0) rayPayloadEXT</code>. Czasy <code>tmin</code> i <code>tmax</code> określają zakres poszukiwań — dla cieni często wystarcza krótki przedział, co zmniejsza liczbę testów."),
            p("Flagi promienia mają znaczenie. <code>gl_RayFlagsOpaqueEXT</code> mówi, że nie ma shaderów any-hit, więc implementacja może pominąć ich wywoływanie. Dla cieni użyj <code>gl_RayFlagsTerminateOnFirstHitEXT</code>, bo interesuje Cię tylko fakt przesłonięcia. Maska steruje instancjami, które promień w ogóle rozważa."),
            code("GLSL", "ray generation", `#version 460
#extension GL_EXT_ray_tracing : require

layout(location = 0) rayPayloadEXT vec3 payload;
layout(binding = 0) uniform accelerationStructureEXT topLevelAS;
layout(binding = 1, rgba8) uniform image2D outImage;

layout(push_constant) uniform Push {
  mat4 invViewProj;
  vec3 cameraPos;
} pc;

void main() {
  vec2 uv = (vec2(gl_LaunchIDEXT.xy) + 0.5) / vec2(gl_LaunchSizeEXT.xy);
  vec2 ndc = uv * 2.0 - 1.0;

  vec4 far = pc.invViewProj * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize(far.xyz / far.w - pc.cameraPos);

  payload = vec3(0.0);
  traceRayEXT(topLevelAS,
    gl_RayFlagsOpaqueEXT,
    0xFF,
    0, 0, 0,
    pc.cameraPos, 0.001,
    dir, 10000.0,
    0);

  imageStore(outImage, ivec2(gl_LaunchIDEXT.xy), vec4(payload, 1.0));
}`),
            h("Closest hit i miss"),
            p("Closest hit dostaje atrybuty trafienia. Dla trójkątów są to współrzędne barycentryczne w <code>hitAttributeEXT vec2</code>. Możesz na ich podstawie interpolować normalną i UV, a potem policzyć oświetlenie. Macierze <code>gl_ObjectToWorldEXT</code> i <code>gl_WorldToObjectEXT</code> są dostępne w shaderze, więc nie musisz przekazywać ich ręcznie."),
            p("Miss uruchamia się, gdy promień nie trafi w nic. To naturalne miejsce na kolor tła albo próbkę środowiska. Jeśli miss nie zapisze payloadu, zostanie w nim wartość z poprzedniego wywołania — dlatego zawsze inicjalizuj payload przed śledzeniem."),
            code("GLSL", "closest hit i miss", `#version 460
#extension GL_EXT_ray_tracing : require

// closest hit
layout(location = 0) rayPayloadInEXT vec3 payload;
hitAttributeEXT vec2 bary;

layout(binding = 2) uniform accelerationStructureEXT topLevelAS;
layout(binding = 3) uniform sampler2D albedoTex;

void main() {
  vec3 n = normalize(gl_ObjectToWorldEXT * vec4(0, 1, 0, 0)).xyz;

  vec3 lightDir = normalize(vec3(0.4, 0.8, 0.2));
  float ndl = max(dot(n, lightDir), 0.0);
  payload = vec3(ndl) + vec3(0.05);
}`),
            tip("Trzymaj payload mały", "Payload to rejestry, nie struktura w pamięci. Kilka floatów jest w porządku, duża struktura z teksturami i tablicami potrafi drastycznie obniżyć zajętość. Cięższe dane przekazuj przez bufory i indeksy."),
            warn("Rekurencja w shaderach RT jest ograniczona przez <code>maxPipelineRayRecursionDepth</code>. Zamiast rekurencyjnego path tracera rób iteracje w shaderze ray generation albo ogranicz głębokość do dwóch–trzech poziomów."),
            exercise("Pierwszy promień", "Napisz shader ray generation, który rzuca promień z kamery i zapisuje kolor trafienia. Dodaj closest hit z prostym cieniowaniem i miss z kolorem tła. Uruchom pipeline RT i porównaj sylwetki z rasterem.", "Promienie trafiają w geometrię", "Miss daje tło", "Obraz zgadza się z rasterem")
          ]),
          l("v10-04", "SBT, denoiser i hybrydowy render", 56, 60, "Shader binding table i kompozycja z rasterem.", [
            lead("Shader binding table to tablica rekordów, która mówi GPU, który shader uruchomić dla danego trafienia. To odpowiednik descriptor setów dla ray tracingu — bez niego pipeline nie wie, gdzie szukać kodu."),
            h("SBT i grupy shaderów"),
            p("Pipeline RT tworzysz przez <code>vkCreateRayTracingPipelinesKHR</code>. Grupy definiujesz jako <code>VkRayTracingShaderGroupCreateInfoKHR</code>: general dla ray generation i miss, triangles hit group dla closest hit i any hit. Każda grupa dostaje uchwyt, a uchwyty trafiają do bufora SBT."),
            p("Rozmiar uchwytu pochodzi z <code>VkPhysicalDeviceRayTracingPipelinePropertiesKHR::shaderGroupHandleSize</code>. Poszczególne regiony SBT — ray generation, miss, hit i callable — opisujesz przez <code>VkStridedDeviceAddressRegionKHR</code>. Stratę i wyrównanie licz z właściwości urządzenia, nie z wartości zahardkodowanych."),
            code("C++", "regiony shader binding table", `VkPhysicalDeviceRayTracingPipelinePropertiesKHR rt = {};
rt.sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_RAY_TRACING_PIPELINE_PROPERTIES_KHR;

uint32_t handleSize = rt.shaderGroupHandleSize;
uint32_t handleAlign = rt.shaderGroupHandleAlignment;
uint32_t baseAlign = rt.shaderGroupBaseAlignment;
uint32_t stride = alignUp(handleSize, handleAlign);
uint32_t regionSize = alignUp(stride * groupCount, baseAlign);

VkStridedDeviceAddressRegionKHR raygen = {};
raygen.deviceAddress = sbtAddress;
raygen.stride = stride;
raygen.size = regionSize;

VkStridedDeviceAddressRegionKHR miss = raygen;
miss.deviceAddress = sbtAddress + regionSize;

VkStridedDeviceAddressRegionKHR hit = raygen;
hit.deviceAddress = sbtAddress + 2 * regionSize;

VkStridedDeviceAddressRegionKHR callable = {};
vkCmdTraceRaysKHR(cmd, &raygen, &miss, &hit, &callable,
  width, height, 1);`),
            h("Denoiser i hybryda"),
            p("Jeden promień na piksel daje ziarno. Zamiast liczyć setki próbek na klatkę, renderujesz z niską liczbą próbek i wygładzasz wynik denoiserem. Dobry denoiser potrzebuje wskazówek: normalnych, głębi, wektorów ruchu i albedo. Te dane masz już z G-buffera, więc hybrydowy renderer korzysta z obu światów."),
            p("Hybryda to najpraktyczniejsze podejście. Rasteryzujesz widoczność pierwszego planu, bo jest szybka i stabilna, a ray tracingiem liczysz cienie, odbicia i ambient occlusion. Odbicia rób w połowie rozdzielczości i wygładzaj, bo pełna rozdzielczość rzadko się opłaca. Potem komponujesz warstwy dokładnie tak jak w kursie o nowoczesnym renderze."),
            code("GLSL", "kompozycja odbić RT z rasterem", `#version 450

layout(location = 0) in vec2 vUV;
layout(location = 0) out vec4 outColor;
layout(binding = 0) uniform sampler2D rasterColor;
layout(binding = 1) uniform sampler2D rtReflection;
layout(binding = 2) uniform sampler2D materialTex;

void main() {
  vec3 base = texture(rasterColor, vUV).rgb;
  vec4 mat = texture(materialTex, vUV);
  vec3 reflection = texture(rtReflection, vUV).rgb;

  float fresnel = pow(1.0 - mat.a, 5.0);
  float strength = mix(0.02, 0.6, mat.r) * fresnel;
  vec3 color = base + reflection * strength;
  outColor = vec4(color, 1.0);
}`),
            tip("Zacznij od cieni", "Cienie RT są najprostszym i najbardziej widocznym efektem. Jeden promień na piksel, krótki zakres i flaga terminate on first hit dają miękkie, poprawne przesłonięcia bez denoisera. Odbicia i globalne oświetlenie dołóż później."),
            warn("SBT musi być zbudowane zgodnie z kolejnością grup w pipeline. Pomylenie offsetu grupy hit daje albo brak trafień, albo wywołanie złego shadera — a walidacja nie zawsze to wychwyci."),
            exercise("Hybrydowy render", "Zostaw rasteryzację G-buffera, a ray tracingiem policz cienie i odbicia w połowie rozdzielczości. Nałóż wynik na obraz i dodaj prosty denoiser bilateralny. Porównaj koszt klatki z wersją bez RT.", "Cienie RT są stabilne", "Odbicia nie migoczą", "Czas klatki zmierzony i porównany")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: ray tracing w Vulkan",
      questions: [
        {
          q: "Czym jest BLAS?",
          options: ["Buforem indeksów dla rastera", "Listą instancji sceny", "Tabelą shaderów w pipeline", "Strukturą akceleracyjną dla jednej geometrii"],
          answer: 3,
          explain: "BLAS opisuje pojedynczą geometrię. TLAS przechowuje instancje wskazujące BLAS-y."
        },
        {
          q: "Do czego służy shader binding table?",
          options: ["Do kompilacji GLSL", "Do wskazania shaderów uruchamianych dla promieni i trafień", "Do alokacji pamięci wierzchołków", "Do tonemappingu"],
          answer: 1,
          explain: "SBT mapuje grupy shaderów na rekordy używane przez traceRayEXT."
        },
        {
          q: "Co robi traceRayEXT w shaderze ray generation?",
          options: ["Wysyła promień do struktury akceleracyjnej i zwraca wynik przez payload", "Kompiluje pipeline RT", "Buduje TLAS", "Kopiuje bufor wierzchołków"],
          answer: 0,
          explain: "traceRayEXT uruchamia przeszukiwanie akceleratora; wynik trafienia wraca w payloadzie."
        },
        {
          q: "Po co stosuje się denoiser w ray tracingu?",
          options: ["Aby zwiększyć liczbę próbek na klatkę", "Aby zbudować BLAS szybciej", "Aby wygładzić ziarno przy niskiej liczbie próbek", "Aby zastąpić shader miss"],
          answer: 2,
          explain: "Denoiser wykorzystuje wskazówki z G-buffera, żeby usunąć szum przy ograniczonym budżecie próbek."
        }
      ]
    }
  });
})();
