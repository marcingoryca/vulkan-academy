/* PRISM — kurs 04: Tekstury i materiały */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "tekstury",
    title: "Tekstury i materiały",
    subtitle: "Od pliku PNG do samplera, mipmap i materiału PBR.",
    level: "Średni",
    hours: 4,
    palette: ["#8b5cf6", "#ec4899"],
    motif: "texture",
    icon: "image",
    description: "Ładowanie tekstur, generowanie mipmap, sampler, descriptor sets i przestrzeń liniowa. Kurs prowadzi od pierwszego bajtu w pliku do kompletnego materiału, który poprawnie reaguje na światło.",
    outcomes: [
      "Wgrywasz teksturę przez staging image i przejścia layoutu.",
      "Konfigurujesz sampler, mipmapy i anizotropię.",
      "Podłączasz tekstury przez descriptor set i budujesz materiał PBR."
    ],
    modules: [
      {
        title: "Tekstury",
        lessons: [
          l("v4-01", "Ładowanie tekstur i mipmapy", 54, 60, "Dekodowanie, staging, vkCmdBlitImage i pełny łańcuch mipmap.", [
            lead("Tekstura w Vulkanie to nie plik przypięty do materiału, lecz VkImage z pamięcią urządzenia, VkImageView opisujący interpretację oraz VkSampler decydujący o filtrowaniu. Zanim shader odczyta pierwszy piksel, musisz zdekodować dane, przesłać je przez staging, przejść layouty i zbudować łańcuch mipmap. Każdy z tych kroków ma własne pułapki i każdy zostawia ślad w walidacji."),
            h("Format, usage i liczba poziomów"),
            p("Zacznij od zdekodowania PNG do RGBA8. W małym projekcie wystarczy stb_image, w większym sięgniesz po libpng albo własny loader z cache. Format docelowy wybierz świadomie: <code>VK_FORMAT_R8G8B8A8_SRGB</code> dla albedo i <code>VK_FORMAT_R8G8B8A8_UNORM</code> dla map danych. Sprawdź wsparcie przez <code>vkGetPhysicalDeviceFormatProperties</code>, bo nie każdy format gwarantuje jednocześnie próbkowanie, kopiowanie i blit. Liczbę poziomów mipmap policz jako floor(log2(max(width, height))) + 1 — dla 1024×1024 to jedenaście poziomów."),
            list(
              "<code>TRANSFER_DST</code> — odbiór danych ze stagingu oraz cel blitu.",
              "<code>TRANSFER_SRC</code> — źródło blitu przy generowaniu mipmap.",
              "<code>SAMPLED</code> — odczyt w shaderze przez image sampler.",
              "<strong>initialLayout</strong> ustaw na <code>UNDEFINED</code>; pierwszą prawdziwą barierę i tak wykonasz sam."
            ),
            h("Staging i pierwszy transfer"),
            p("Dane z CPU nie trafią bezpośrednio do pamięci optymalnej. Tworzysz VkBuffer z usage TRANSFER_SRC i pamięcią HOST_VISIBLE | HOST_COHERENT, mapujesz, kopiujesz wiersz po wierszu, odmapowujesz. Źródłowy wiersz bywa szerszy niż width × 4, więc nie zakładaj ciasnego upakowania. Sam transfer to dwie komendy: bariera z UNDEFINED do TRANSFER_DST_OPTIMAL oraz vkCmdCopyBufferToImage z regionem VkBufferImageCopy. Pola bufferRowLength i bufferImageHeight zostaw na zerach tylko wtedy, gdy dane naprawdę są upakowane bez odstępów."),
            code("C++", "bariera i copy buffer → image", `VkImageMemoryBarrier toDst{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER};
toDst.oldLayout = VK_IMAGE_LAYOUT_UNDEFINED;
toDst.newLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
toDst.srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
toDst.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
toDst.image = image;
toDst.subresourceRange = { VK_IMAGE_ASPECT_COLOR_BIT, 0, mipLevels, 0, 1 };
toDst.srcAccessMask = 0;
toDst.dstAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;

vkCmdPipelineBarrier(cmd,
  VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT,
  VK_PIPELINE_STAGE_TRANSFER_BIT, 0,
  0, nullptr, 0, nullptr, 1, &toDst);

VkBufferImageCopy region{};
region.imageSubresource = { VK_IMAGE_ASPECT_COLOR_BIT, 0, 0, 1 };
region.imageExtent = { width, height, 1 };

vkCmdCopyBufferToImage(cmd, staging, image,
  VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &region);`),
            h("Łańcuch mipmap"),
            p("Poziom zerowy jest gotowy. Kolejne poziomy powstają przez blit z poprzedniego, za każdym razem o połowę mniejszego. Poziom źródłowy przechodzi z TRANSFER_DST do TRANSFER_SRC, a po blicie do SHADER_READ_ONLY_OPTIMAL. Nowy poziom pozostaje w TRANSFER_DST do momentu, gdy sam stanie się źródłem. Ostatni poziom nie ma następnika, więc domknij go osobną barierą — inaczej zostanie w layoucie transferu i walidacja wskaże niezgodny layout przy próbkowaniu."),
            code("C++", "generowanie mipmap blitem", `int32_t w = width, h = height;

for (uint32_t i = 1; i < mipLevels; ++i) {
  VkImageMemoryBarrier b{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER};
  b.image = image;
  b.subresourceRange = { VK_IMAGE_ASPECT_COLOR_BIT, i - 1, 1, 0, 1 };
  b.oldLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
  b.newLayout = VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL;
  b.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
  b.dstAccessMask = VK_ACCESS_TRANSFER_READ_BIT;

  vkCmdPipelineBarrier(cmd, VK_PIPELINE_STAGE_TRANSFER_BIT,
    VK_PIPELINE_STAGE_TRANSFER_BIT, 0,
    0, nullptr, 0, nullptr, 1, &b);

  VkImageBlit blit{};
  blit.srcSubresource = { VK_IMAGE_ASPECT_COLOR_BIT, i - 1, 0, 1 };
  blit.srcOffsets[1] = { w, h, 1 };
  blit.dstSubresource = { VK_IMAGE_ASPECT_COLOR_BIT, i, 0, 1 };
  blit.dstOffsets[1] = { w > 1 ? w / 2 : 1, h > 1 ? h / 2 : 1, 1 };

  vkCmdBlitImage(cmd, image, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
    image, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1, &blit, VK_FILTER_LINEAR);

  w = w > 1 ? w / 2 : 1;
  h = h > 1 ? h / 2 : 1;
}
// ostatni poziom: TRANSFER_DST → SHADER_READ_ONLY_OPTIMAL`),
            tip("Grupuj transfery", "Wgraj wszystkie tekstury startowe w jednym command bufferze zakończonym fence'em. Czekanie na vkQueueWaitIdle po każdej teksturze to najprostszy sposób na kilkusekundową pauzę przy starcie sceny."),
            warn("Liniowy blit formatu sRGB wymaga flagi VK_FORMAT_FEATURE_BLIT_SRGB_BIT. Jeśli urządzenie jej nie zgłasza, użyj VK_FILTER_NEAREST albo generuj mipmapy compute shaderem. Zignorowanie tego daje ciemniejsze poziomy i błąd walidacji zamiast poprawnego obrazu."),
            exercise("Pełny loader tekstury", "W Visual Studio 2022 dodaj funkcję wczytującą PNG, tworzącą obraz z pełnym łańcuchem mipmap i image view. Wyświetl teksturę na quadzie i sprawdź w RenderDoc, czy każdy poziom ma poprawną zawartość.", "Obraz ma usage TRANSFER_SRC, TRANSFER_DST i SAMPLED", "Mipmapy są widoczne w RenderDoc", "Walidacja nie zgłasza błędów layoutu")
          ]),
          l("v4-02", "Samplery, filtrowanie i adresowanie", 48, 60, "Anizotropia, address modes i comparison sampler.", [
            lead("Sampler nie należy do tekstury. To niezależny, niezmienny obiekt stanu, który mówi GPU, jak czytać dowolny obraz: jak filtrować, jak zawijać współrzędne i jak traktować poziom mipmapy. Rozdzielenie obrazu i samplera pozwala mieć jedną teksturę i kilka wariantów odczytu bez duplikowania pamięci."),
            h("Co naprawdę ustawiasz"),
            p("Pola VkSamplerCreateInfo dzielą się na trzy grupy: filtrowanie (min, mag, mipmap), adresowanie (osobno dla U, V, W oraz kolor obramowania) i poziom szczegółowości (mipLodBias, minLod, maxLod). Tryb filtrowania MIN decyduje o wyglądzie pomniejszonej powierzchni, MAG o powiększonej, a mipmapMode o interpolacji między poziomami. Dla większości materiałów chcesz liniowo-liniowo-liniowo i powtarzanie w obu osiach."),
            list(
              "<strong>REPEAT</strong> — kafelkowanie podłóg i ścian.",
              "<strong>CLAMP_TO_EDGE</strong> — obrazy, UI, tekstury niekafelkowe.",
              "<strong>CLAMP_TO_BORDER</strong> — shadow mapy z zerem poza obszarem.",
              "<strong>MIRRORED_REPEAT</strong> — dekoracje symetryczne; rzadziej używane."
            ),
            h("Anizotropia wymaga włączonego feature"),
            p("Maksymalna anizotropia to nie magiczna liczba 16. Musi mieścić się w zakresie od 1 do <code>VkPhysicalDeviceLimits::maxSamplerAnisotropy</code>, a samo <code>samplerAnisotropy</code> musi być włączone w <code>VkPhysicalDeviceFeatures</code> przy tworzeniu urządzenia. Jeśli feature jest wyłączony, ustaw <code>maxAnisotropy = 1.0</code>. W przeciwnym razie sterownik może zwrócić błąd lub zignorować pole, a Ty będziesz szukać przyczyny rozmytej podłogi."),
            code("C++", "sampler liniowy z anizotropią", `VkSamplerCreateInfo si{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
si.magFilter = VK_FILTER_LINEAR;
si.minFilter = VK_FILTER_LINEAR;
si.mipmapMode = VK_SAMPLER_MIPMAP_MODE_LINEAR;
si.addressModeU = VK_SAMPLER_ADDRESS_MODE_REPEAT;
si.addressModeV = VK_SAMPLER_ADDRESS_MODE_REPEAT;
si.addressModeW = VK_SAMPLER_ADDRESS_MODE_REPEAT;
si.anisotropyEnable = VK_TRUE;
si.maxAnisotropy = 16.0f;
si.compareEnable = VK_FALSE;
si.compareOp = VK_COMPARE_OP_ALWAYS;
si.minLod = 0.0f;
si.maxLod = VK_LOD_CLAMP_NONE;
si.borderColor = VK_BORDER_COLOR_FLOAT_OPAQUE_BLACK;
si.unnormalizedCoordinates = VK_FALSE;

vkCreateSampler(device, &si, nullptr, &linearRepeat);`),
            h("Comparison sampler"),
            p("Shadow mapy nie pytają o kolor, lecz o wynik porównania. Sampler z <code>compareEnable = VK_TRUE</code> i operatorem <code>LESS_OR_EQUAL</code> zwraca cień jako 0 lub 1 i pozwala sprzętowi wykonać filtrowanie procentowe. W GLSL używamy wtedy typu <code>sampler2DShadow</code> i funkcji <code>texture</code> z trzecą współrzędną. To ten sam mechanizm, który później wykorzystasz w PCF."),
            code("GLSL", "odczyt przez sampler2DShadow", `layout(set = 1, binding = 0) uniform sampler2DShadow shadowMap;

float lit(vec2 uv, float depth) {
  // 1.0 = brak cienia, 0.0 = pełny cień
  return texture(shadowMap, vec3(uv, depth));
}`),
            tip("Cache'uj samplery", "Skończony zestaw konfiguracji (liniowy repeat, liniowy clamp, porównanie, point) trzymaj w mapie i współdziel między materiałami. Sampler jest tani, ale setki identycznych obiektów to zbędne wywołania i bałagan w zamykaniu."),
            warn("unnormalizedCoordinates nakłada ograniczenia: filtr NEAREST, brak mipmap, adresowanie CLAMP, brak porównania i anizotropii. Włączaj je tylko dla obrazów, które naprawdę adresujesz w pikselach."),
            exercise("Trzy samplery", "Zbuduj sampler liniowy repeat, point clamp oraz comparison dla shadow mapy. Podaj index samplera przez push constant i przełączaj w locie, obserwując różnice na podłodze i na krawędziach tekstury.", "Anizotropia jest włączona w cechach urządzenia", "Trzy warianty dają widoczną różnicę", "Brak błędów walidacji")
          ])
        ]
      },
      {
        title: "Materiały",
        lessons: [
          l("v4-03", "Descriptor sets: tekstury w shaderze", 56, 60, "Layout, pool, update i combined image sampler.", [
            lead("Descriptor set to kontrakt między Twoim C++ a shaderem. Mówi, pod jakim numerem setu i bindingu leży obraz, bufor albo sampler, i jakiego typu zasobu shader ma się spodziewać. Źle zaprojektowany layout wraca później jako niezgodność pipeline'u i czarny ekran bez komunikatu."),
            h("Layout bindingu"),
            p("Zacznij od jednego bindingu typu combined image sampler. Typ łączy VkImageView i VkSampler w jedną deklarację, co jest wygodne dla klasycznych materiałów. stageFlags określa, które etapy mogą czytać zasób — dla tekstury albedo wystarczy fragment shader. Numer setu dobierz według częstotliwości zmian: set 0 na kamerę i globalne dane, set 1 na materiał, set 2 na obiekt."),
            code("C++", "descriptor set layout", `VkDescriptorSetLayoutBinding binding{};
binding.binding = 0;
binding.descriptorType = VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER;
binding.descriptorCount = 1;
binding.stageFlags = VK_SHADER_STAGE_FRAGMENT_BIT;

VkDescriptorSetLayoutCreateInfo lci{
  VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO};
lci.bindingCount = 1;
lci.pBindings = &binding;
vkCreateDescriptorSetLayout(device, &lci, nullptr, &materialLayout);

VkPipelineLayoutCreateInfo plci{
  VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO};
plci.setLayoutCount = 1;
plci.pSetLayouts = &materialLayout;
vkCreatePipelineLayout(device, &plci, nullptr, &pipelineLayout);`),
            h("Pool, alokacja i zapis"),
            p("Descriptor pool rezerwuje miejsce na konkretne typy deskryptorów. maxSets określa liczbę setów, a tablica VkDescriptorPoolSize — ile deskryptorów każdego typu może powstać. Po alokacji setu zapisujesz go przez vkUpdateDescriptorSets. W VkDescriptorImageInfo podajesz sampler, image view i layout, w jakim obraz aktualnie się znajduje — najczęściej SHADER_READ_ONLY_OPTIMAL."),
            code("C++", "pool i zapis deskryptora", `VkDescriptorPoolSize size{
  VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER, 256};

VkDescriptorPoolCreateInfo pci{
  VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO};
pci.maxSets = 64;
pci.poolSizeCount = 1;
pci.pPoolSizes = &size;
vkCreateDescriptorPool(device, &pci, nullptr, &pool);

VkDescriptorSetAllocateInfo ai{
  VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO};
ai.descriptorPool = pool;
ai.descriptorSetCount = 1;
ai.pSetLayouts = &materialLayout;
vkAllocateDescriptorSets(device, &ai, &set);

VkDescriptorImageInfo ii{ sampler, albedoView,
  VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL };

VkWriteDescriptorSet write{VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET};
write.dstSet = set;
write.dstBinding = 0;
write.descriptorCount = 1;
write.descriptorType = VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER;
write.pImageInfo = &ii;
vkUpdateDescriptorSets(device, 1, &write, 0, nullptr);`),
            h("Strona GLSL"),
            p("W shaderze deklaracja musi zgadzać się z layoutem co do setu, bindingu i typu. Numer setu jest częścią kontraktu, nie kolejnością deklaracji. Jeśli w GLSL napiszesz set 0, a w C++ podłączysz layout jako set 1, walidacja zgłosi niezgodność przy rysowaniu. Do testu użyj prostej tekstury i zwróć jej kolor bez oświetlenia."),
            code("GLSL", "tekstura w fragmencie", `#version 450

layout(set = 1, binding = 0) uniform sampler2D albedo;
layout(location = 0) in vec2 vUV;
layout(location = 0) out vec4 outColor;

void main() {
  vec3 c = texture(albedo, vUV).rgb;
  outColor = vec4(c, 1.0);
}`),
            tip("Jeden set na materiał", "Set materiału zawierający albedo, normalną i ORM trzymaj razem i przypisz do draw calla. Zmiana tekstury to wtedy jedno vkCmdBindDescriptorSets zamiast trzech osobnych bindingów."),
            warn("Nie aktualizuj descriptor setu, który jest używany przez command buffer w locie. Albo trzymaj kopię setu na klatkę, albo włącz update-after-bind i synchronizuj zapisy barierą. Inaczej sterownik odczyta mieszankę starych i nowych wskaźników."),
            exercise("Materiał z dwiema teksturami", "Dodaj do shadera drugą teksturę (np. maskę) pod binding 1. Rozszerz layout, pool i zapis, a następnie pomnóż albedo przez maskę. Sprawdź, czy zmiana setu działa bez rebindowania pipeline'u.", "Layout i GLSL mają zgodne numery", "Pool mieści oba deskryptory", "Zapis nie powoduje błędu walidacji")
          ]),
          l("v4-04", "Materiały, normal mapy i sRGB", 52, 60, "TBN, mapy ORM i różnica między albedo a danymi.", [
            lead("Materiał to zestaw map, z których każda ma inną rolę i inne wymagania dotyczące przestrzeni kolorów. Albedo opisuje kolor, normalna kierunek, a ORM trzy właściwości powierzchni. Pomylenie tych ról daje efekt, którego nie naprawisz żadnym światłem."),
            h("Normalna w przestrzeni stycznej"),
            p("Mapa normalnych przechowuje wektory względem powierzchni, nie względem świata. Potrzebujesz bazy TBN: stycznej, bitangentnej i normalnej. Styczną pobierasz z wierzchołka lub liczysz z UV, bitangentna powstaje z iloczynu wektorowego, a jej znak niesie czwarty składnik stycznej. Po interpolacji znormalizuj wszystkie trzy wektory i ortonormalizuj styczną względem normalnej, inaczej drobne błędy siatki rozjadą oświetlenie."),
            code("GLSL", "dekodowanie normalnej i TBN", `vec3 N = normalize(vNormal);
vec3 T = normalize(vTangent.xyz - N * dot(N, vTangent.xyz));
vec3 B = cross(N, T) * vTangent.w;
mat3 TBN = mat3(T, B, N);

vec3 n = texture(normalMap, vUV).xyz * 2.0 - 1.0;
n.xy *= normalScale;
N = normalize(TBN * n);`),
            h("sRGB: kolor to nie dane"),
            p("Vulkan nie zgaduje zawartości tekstury. Jeśli utworzysz obraz w formacie sRGB, sprzęt zamieni kolor na liniowy przy próbkowaniu. Jeśli użyjesz UNORM, dostaniesz surowe bajty. Albedo i mapy emisji to kolory, więc należą do sRGB. Normalne, roughness, metallic, AO i maski to dane — zostają liniowe. Mylenie tego potrafi zmienić kontrast całej sceny i sprawić, że metal wygląda jak plastik."),
            list(
              "Albedo i emisja: <code>VK_FORMAT_R8G8B8A8_SRGB</code>.",
              "Normalna: liniowy UNORM, najlepiej BC5 lub R8G8B8A8_UNORM.",
              "ORM: jeden liniowy UNORM z kanałami R, G, B.",
              "Maski i wysokości: liniowy R8_UNORM."
            ),
            h("ORM i konwencja zielonego"),
            p("ORM pakuje occlusion w R, roughness w G i metallic w B. Jeden odczyt zamiast trzech oszczędza pamięć i tekstury. Uważaj na konwencję kanału zielonego w mapach normalnych: narzędzia zapisują go w dwóch przeciwstawnych orientacjach, a Vulkan sam z siebie niczego nie narzuca. Jeśli światło wydaje się odwrócone w pionie, odwróć G przy imporcie albo w shaderze — byle konsekwentnie w całym projekcie."),
            code("GLSL", "materiał PBR z ORM", `vec3 albedo = texture(albedoTex, vUV).rgb;
vec3 orm = texture(ormTex, vUV).rgb;
float ao = orm.r;
float roughness = clamp(orm.g, 0.04, 1.0);
float metallic = orm.b;

// albedo jest już liniowe dzięki formatowi sRGB
vec3 F0 = mix(vec3(0.04), albedo, metallic);
vec3 diffuse = albedo * (1.0 - metallic);`),
            tip("Wizualizuj mapy po kolei", "Wyświetl samą normalną, samą roughness i samo metallic jako kolory. Błąd w kanale lub w przestrzeni kolorów widać natychmiast, zamiast zgadywać, czemu materiał wygląda źle."),
            warn("Nie oznaczaj mapy normalnych jako sRGB i nie normalizuj jej po dekodowaniu bez potrzeby. Konwersja gamma zniekształci kierunki, a nadmiar normalizacji potrafi wygładzić drobny detal."),
            exercise("Kompletny materiał", "Zbuduj materiał z albedo sRGB, normalnej, ORM i stałej emisji. Porównaj wersję z poprawnymi formatami i wersję z albedo UNORM. Zapisz różnice w notatkach i sprawdź, czy normalna reaguje na obrót światła.", "Albedo jest sRGB", "Normalna i ORM są liniowe", "Materiał reaguje poprawnie na światło")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: tekstury i materiały",
      questions: [
        {
          q: "Której komendy użyjesz, aby z poziomu 0 wygenerować poziom 1 mipmapy?",
          options: ["vkCmdCopyImage", "vkCmdResolveImage", "vkCmdBlitImage", "vkCmdClearColorImage"],
          answer: 2,
          explain: "vkCmdBlitImage skaluje obraz źródłowy do mniejszego celu. Wymaga usage TRANSFER_SRC i TRANSFER_DST oraz zgodnych formatów."
        },
        {
          q: "Co trzeba włączyć przy tworzeniu urządzenia, aby ustawić maxAnisotropy większe od 1?",
          options: ["samplerAnisotropy w VkPhysicalDeviceFeatures", "fillModeNonSolid", "wideLines", "depthClamp"],
          answer: 0,
          explain: "Bez włączonego samplerAnisotropy sampler musi mieć maxAnisotropy równe 1.0, a wartość większa jest niepoprawna."
        },
        {
          q: "Który typ deskryptora łączy obraz i sampler w jednym bindingu?",
          options: ["VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE", "VK_DESCRIPTOR_TYPE_STORAGE_IMAGE", "VK_DESCRIPTOR_TYPE_UNIFORM_TEXEL_BUFFER", "VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER"],
          answer: 3,
          explain: "COMBINED_IMAGE_SAMPLER przenosi jednocześnie VkImageView i VkSampler, czego wymaga deklaracja sampler2D w GLSL."
        },
        {
          q: "Dlaczego mapy normalnych nie zapisujemy w formacie sRGB?",
          options: ["Bo zajmują wtedy więcej pamięci", "Bo przechowują wektory, a konwersja gamma zniekształciłaby kierunki", "Bo Vulkan nie obsługuje sRGB dla tekstur 2D", "Bo sRGB blokuje generowanie mipmap"],
          answer: 1,
          explain: "Normalna to dane wektorowe, nie kolor. Konwersja do przestrzeni liniowej zmieniłaby długość i kierunek wektora."
        }
      ]
    }
  });
})();
