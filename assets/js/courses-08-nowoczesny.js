/* PRISM — kurs 08: Nowoczesny render */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "nowoczesny-render",
    title: "Nowoczesny render",
    subtitle: "Deferred, HDR, compute i materiały PBR w praktyce.",
    level: "Zaawansowany",
    hours: 4,
    palette: ["#8b5cf6", "#06b6d4"],
    motif: "render",
    icon: "frame",
    description: "Renderer, który rysuje trójkąt, to dopiero początek. Tutaj budujesz G-buffer, pracujesz w HDR, liczysz efekty w compute i składasz obraz z oświetleniem opartym na środowisku.",
    outcomes: [
      "Budujesz G-buffer z wieloma celami renderowania i czytasz go w drugim przebiegu.",
      "Robisz HDR, ekspozycję i tonemapping ACES bez przepaleń.",
      "Używasz compute shaderów do postprocessingu i łączysz je z IBL."
    ],
    modules: [
      {
        title: "Render targets",
        lessons: [
          l("v8-01", "Deferred shading i G-buffer", 58, 60, "MRT, formaty i koszt pamięci.", [
            lead("Deferred shading odwraca kolejność pracy: najpierw zbierasz geometrię i jej parametry, a dopiero potem liczysz światło. Koszt oświetlenia przestaje zależeć od liczby trójkątów, a zaczyna od liczby pikseli."),
            h("G-buffer: obraz, który nie jest obrazem"),
            p("W klasycznym forward pass każdy fragment od razu dostaje końcowy kolor. W deferred zapisujesz do kilku celów to, co będzie potrzebne później: normalną, albedo, roughness, metalness i głębię. Ten zestaw tekstur nazywa się G-bufferem. Dopiero drugi przebieg, zwykle pełnoekranowy, czyta te dane i liczy oświetlenie."),
            p("Największa korzyść jest architektoniczna. Światło liczysz raz na widoczny piksel, niezależnie od overdraw, a efekty takie jak SSAO, mgła czy odbicia oparte na normalnych dostają gotowe dane wejściowe. Cena to pasmo pamięci: cztery albo pięć tekstur w rozdzielczości ekranu to najdroższy zasób w całym rendererze. Dlatego pakowanie danych ma znaczenie — cztery kanały w jednej teksturze zamiast czterech osobnych to nie mikrooptymalizacja, a realna różnica w czasie klatki przy 4K. Zanim dodasz kolejny attachment, policz, ile bajtów na piksel zapisujesz i odczytujesz w każdej klatce."),
            list(
              "<strong>Albedo</strong> — kolor bazowy w formacie sRGB, bez oświetlenia.",
              "<strong>Normalna</strong> — najlepiej 16-bit float albo upakowany format 10:10:10:2.",
              "<strong>Materiał</strong> — roughness, metalness i ambient occlusion w jednej teksturze.",
              "<strong>Głębia</strong> — <code>VK_FORMAT_D32_SFLOAT</code>, z niej odtwarzasz pozycję świata."
            ),
            p("Nie zapisuj pozycji, jeśli nie musisz. Głębia plus odwrotna macierz projekcji i widoku wystarczą, żeby odtworzyć pozycję w shaderze oświetlenia. Oszczędzasz cały attachment i sporo pasma, kosztem kilku instrukcji na piksel. W praktyce odtwarzanie pozycji wymaga uważności na odwróconą oś Y i odwrotną macierz projekcji — błąd w jednym znaku daje oświetlenie liczone po drugiej stronie kamery, a objaw wygląda jak zepsute normalne."),
            h("Formaty i subpass"),
            p("Wszystkie cele koloru muszą mieć ten sam rozmiar i próbkowanie. Deferred źle znosi MSAA, dlatego najczęściej robi się go bez multisamplingu, a wygładzanie dodaje się później, na przykład FXAA albo TAA. Pamiętaj też o poprawnym <code>loadOp</code>: dla G-buffera używaj <code>VK_ATTACHMENT_LOAD_OP_CLEAR</code> lub <code>DONT_CARE</code>, nigdy <code>LOAD</code> bez powodu. Kanał zapasowy w materiale zostaw na coś, co naprawdę wykorzystasz — grubość skóry, indeks podpowierzchniowego rozpraszania albo maskę warstwy. Puste kanały i tak kosztują pasmo, więc lepiej, żeby miały sens."),
            code("C++", "G-buffer: formaty i referencje attachmentów", `const VkFormat gbufferFormats[3] = {
  VK_FORMAT_R8G8B8A8_SRGB,        // albedo
  VK_FORMAT_R16G16B16A16_SFLOAT,  // normalna + AO
  VK_FORMAT_R8G8B8A8_UNORM        // roughness, metalness, zapas
};

VkAttachmentReference colorRefs[3] = {};
for (uint32_t i = 0; i < 3; ++i) {
  colorRefs[i].attachment = i;
  colorRefs[i].layout = VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL;
}

VkAttachmentReference depthRef = {};
depthRef.attachment = 3;
depthRef.layout = VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL;

VkSubpassDescription subpass = {};
subpass.pipelineBindPoint = VK_PIPELINE_BIND_POINT_GRAPHICS;
subpass.colorAttachmentCount = 3;
subpass.pColorAttachments = colorRefs;
subpass.pDepthStencilAttachment = &depthRef;`),
            code("GLSL", "zapis G-buffera w fragment shaderze", `#version 450

layout(location = 0) in vec3 vNormal;
layout(location = 1) in vec2 vUV;

layout(location = 0) out vec4 outAlbedo;
layout(location = 1) out vec4 outNormal;
layout(location = 2) out vec4 outMaterial;

layout(binding = 0) uniform sampler2D albedoTex;
layout(binding = 1) uniform sampler2D ormTex;

void main() {
  outAlbedo = vec4(texture(albedoTex, vUV).rgb, 1.0);
  outNormal = vec4(normalize(vNormal), 1.0);
  vec3 orm = texture(ormTex, vUV).rgb;
  outMaterial = vec4(orm.r, orm.g, orm.b, 1.0);
}`),
            tip("Sprawdź G-buffer wizualnie", "Dodaj tryb debug, który wypisuje normalne jako kolor, a roughness jako skalę szarości. Jeśli normalne wyglądają płasko albo materiały są losowe, błąd jest w zapisie, nie w oświetleniu."),
            warn("Deferred nie zawsze wygrywa. Na GPU tile-based, typowych dla urządzeń mobilnych, zapis i odczyt G-buffera z pamięci głównej bywa droższy niż forward z kilkoma światłami. Mierz, zanim uznasz deferred za domyślny wybór."),
            exercise("G-buffer w Visual Studio", "Dodaj do swojego renderera drugi render pass z trzema attachmentami koloru i głębią. Zapisz normalne i materiał, a następnie wyświetl normalne jako kolor w pełnoekranowym przebiegu.", "Trzy attachmenty mają poprawne formaty", "Subpass przechodzi walidację", "Podgląd normalnych pokazuje geometrię")
          ]),
          l("v8-02", "HDR, tonemapping i color grading", 52, 60, "Float16, ekspozycja i ACES.", [
            lead("HDR nie polega na tym, że obraz jest jaśniejszy. Polega na tym, że zanim podejmiesz decyzję o mapowaniu na ekran, zachowujesz wartości światła znacznie powyżej 1.0 — i dopiero na końcu decydujesz, jak je pokazać."),
            h("Dlaczego osiem bitów nie wystarcza"),
            p("W formacie <code>VK_FORMAT_R8G8B8A8_UNORM</code> wszystko powyżej 1.0 zostaje obcięte. Słońce, odbicie w metalu i mocny reflektor lądują w tym samym białym punkcie, więc bloom nie ma czego rozświetlić, a przejścia tonalne się przepalają. Format <code>VK_FORMAT_R16G16B16A16_SFLOAT</code> daje zakres i precyzję, których potrzebuje fizycznie liczony obraz."),
            p("Łańcuch jest zawsze ten sam: scena renderowana do HDR, efekty w HDR, na końcu ekspozycja, tonemapping i korekcja gammy. Kolejność ma znaczenie. Jeśli zrobisz tonemapping przed bloomem, efekt będzie liczony na już skompresowanych wartościach i straci sens."),
            h("Ekspozycja i ACES"),
            p("Ekspozycję traktuj jak ustawienie aparatu. Mnożysz kolor przez <code>exp2(exposure)</code>, gdzie exposure to liczba przysłon. Automatyczna ekspozycja mierzy histogram sceny i wygładza wynik w czasie, żeby uniknąć migotania przy zmianie kadru. Do nauki wystarczy suwak, ale już z zakresem od minus kilka do plus kilka EV. W praktyce ekspozycję trzymaj w buforze uniformów, a nie w push constancie na każdy draw — zmienia się raz na klatkę i dotyczy całej sceny."),
            code("GLSL", "ekspozycja i ACES w shaderze kompozycji", `#version 450

layout(location = 0) in vec2 vUV;
layout(location = 0) out vec4 outColor;
layout(binding = 0) uniform sampler2D hdrColor;

layout(push_constant) uniform Push {
  float exposure;
} pc;

// Aproksymacja ACES (Narkowicz)
vec3 aces(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 hdr = texture(hdrColor, vUV).rgb;
  hdr *= exp2(pc.exposure);
  vec3 mapped = aces(hdr);
  outColor = vec4(pow(mapped, vec3(1.0 / 2.2)), 1.0);
}`),
            p("ACES zawęża bardzo jasne wartości w kierunku bieli i delikatnie przesuwa odcienie, dzięki czemu obraz wygląda filmowo. Reinhard jest prostszy, ale spłaszcza kontrast w jasnych partiach. Porównaj oba na tej samej scenie, zanim wybierzesz."),
            p("Bloom i odbicia licz jeszcze przed krzywą tonalną. Próg blasku ustawiaj w jednostkach sceny, nie w zakresie 0–1, bo inaczej po zmianie ekspozycji efekt przestanie reagować. Jeśli planujesz adaptację do jasności, trzymaj osobną teksturę z luminancją i licz ją w compute na małej rozdzielczości — pełna rozdzielczość to strata pasma bez widocznego zysku."),
            p("Color grading robi się po tonemappingu, w przestrzeni display, bo operujesz wtedy na tym, co widzi monitor. Najczęściej to lift, gamma i gain albo tekstura LUT 3D. Nie myl tego z korekcją materiałów — te nadal muszą być w przestrzeni liniowej."),
            tip("Trzymaj jedną walutę", "W całym rendererze licz światło w liniowej przestrzeni. sRGB pojawia się tylko przy zapisie albedo i przy finalnej prezentacji. Każde inne miejsce to źródło błędów, które trudno zauważyć na pojedynczym obiekcie."),
            warn("Nie zapisuj HDR do formatu UNORM, a potem nie licz na cuda. Po konwersji do 8 bitów informacja o jasności jest bezpowrotnie stracona — bloom i refleksy będą wyglądać jak naklejka, nie jak światło."),
            exercise("Tonemapping w Visual Studio", "Dodaj do shadera kompozycji parametr ekspozycji sterowany z klawiatury. Porównaj Reinhard i ACES na scenie z jasnym światłem. Sprawdź, czy przejścia na niebie nie tworzą pasów.", "Ekspozycja zmienia obraz w czasie rzeczywistym", "ACES nie przepala refleksów", "Brak widocznego bandingu")
          ])
        ]
      },
      {
        title: "Efekty i materiały",
        lessons: [
          l("v8-03", "Compute shadery i postprocessing", 54, 60, "Storage images, bariery i bloom.", [
            lead("Compute shader to etap bez rasteryzatora. Uruchamiasz go na dowolnej liczbie grup roboczych i sam decydujesz, co odczytasz i gdzie zapiszesz. Dla postprocessingu to często wygodniejsze niż pełnoekranowy trójkąt, bo możesz łatwo zmniejszać rozdzielczość i łączyć kilka operacji."),
            h("Storage image i dispatch"),
            p("Do zapisu z compute użyj <code>VkImageView</code> z flagą <code>VK_IMAGE_USAGE_STORAGE_BIT</code> i layoutu <code>VK_IMAGE_LAYOUT_GENERAL</code>. Deskryptor typu storage image daje shaderowi bezpośredni dostęp do texeli. Pamiętaj, że zapis przez <code>imageStore</code> nie przechodzi przez rasteryzator, więc nie ma automatycznej synchronizacji z kolejnymi odczytami."),
            p("Rozmiar grupy dobieraj do pracy, nie do mody. Dla operacji na texelach 16 na 16 daje dobre pokrycie i pozwala karcie efektywnie ukrywać opóźnienia pamięci. Jeśli shader używa wspólnej pamięci, zaplanuj ją pod konkretny algorytm — na przykład rozmycie poziome może wczytać wiersz do <code>shared</code> i odczytać sąsiadów bez wielokrotnego sięgania do tekstury."),
            code("C++", "dispatch i bariera po compute", `vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, bloomPipeline);
vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_COMPUTE,
  computeLayout, 0, 1, &bloomSet, 0, nullptr);

const uint32_t gx = (width + 15) / 16;
const uint32_t gy = (height + 15) / 16;
vkCmdDispatch(cmd, gx, gy, 1);

VkImageMemoryBarrier barrier = {};
barrier.sType = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
barrier.oldLayout = VK_IMAGE_LAYOUT_GENERAL;
barrier.newLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
barrier.srcAccessMask = VK_ACCESS_SHADER_WRITE_BIT;
barrier.dstAccessMask = VK_ACCESS_SHADER_READ_BIT;
barrier.image = bloomImage;
barrier.subresourceRange = { VK_IMAGE_ASPECT_COLOR_BIT, 0, 1, 0, 1 };

vkCmdPipelineBarrier(cmd,
  VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
  VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
  0, 0, nullptr, 0, nullptr, 1, &barrier);`),
            h("Bloom w trzech krokach"),
            p("Bloom to nie jedna operacja, a sekwencja. Najpierw progujesz HDR i wybierasz jasne piksele. Potem zmniejszasz rozdzielczość i rozmywasz ją kilkoma przebiegami, zwykle separable, raz w poziomie i raz w pionie. Na końcu dodajesz rozmycie z powrotem do obrazu, często na kilku poziomach mipmap, żeby uzyskać szeroki blask bez ogromnego jądra."),
            p("W praktyce bloom liczysz w połowie albo ćwierci rozdzielczości. Blask i tak jest rozmyty, więc utrata detalu jest niezauważalna, a oszczędność pasma ogromna. Między przebiegami nie zapominaj o barierach: zapis w jednym dispatchu i odczyt w następnym to klasyczny hazard, którego walidacja nie zawsze wskaże tak wprost, jak byś chciał."),
            code("GLSL", "compute: progowanie i downsampling", `#version 450

layout(local_size_x = 16, local_size_y = 16) in;

layout(binding = 0, rgba16f) uniform image2D srcImage;
layout(binding = 1, rgba16f) uniform image2D dstImage;

layout(push_constant) uniform Push {
  vec2 texelSize;
  float threshold;
} pc;

void main() {
  ivec2 dst = ivec2(gl_GlobalInvocationID.xy);
  ivec2 srcSize = imageSize(srcImage);
  if (dst.x >= srcSize.x / 2 || dst.y >= srcSize.y / 2) {
    return;
  }

  vec2 uv = (vec2(dst) + 0.5) * 2.0 * pc.texelSize;
  vec3 c = imageLoad(srcImage, ivec2(uv / pc.texelSize)).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 bright = c * smoothstep(pc.threshold, pc.threshold * 1.5, luma);
  imageStore(dstImage, dst, vec4(bright, 1.0));
}`),
            tip("Ustaw local size pod sprzęt", "Grupa 16 na 16 to bezpieczny start. Jeśli profilowanie pokazuje, że część grup kończy pracę natychmiast, rozważ 8 na 8 albo 32 na 8. Sprawdzaj to pomiarem, nie przeczuciem."),
            warn("Brak bariery po compute to najczęstszy błąd synchronizacji. Walidacja zgłasza wtedy hazard, ale bez warstwy zobaczysz losowe artefakty zależne od sterownika i obciążenia."),
            exercise("Bloom na compute", "Zaimplementuj progowanie, rozmycie poziome i pionowe oraz kompozycję. Użyj osobnych tekstur dla każdego etapu i dodaj bariery. Sprawdź, czy bloom znika po ustawieniu progu powyżej maksimum sceny.", "Każdy etap ma poprawne bariery", "Blask skaluje się z ekspozycją", "Brak smug i przecieków między mipami")
          ]),
          l("v8-04", "IBL, cienie i compositing", 58, 60, "Prefilter środowiska i finalny obraz.", [
            lead("Image based lighting zamienia zdjęcie otoczenia w źródło światła. Zamiast zgadywać kolor ambientu, próbkujesz środowisko — z grubsza dla rozproszenia i z rozmyciem zależnym od roughness dla odbić."),
            h("Prefiltrowane środowisko"),
            p("W modelu split-sum rozdzielasz równanie odbicia na dwie części. Pierwsza to mapa środowiska prefilterowana dla kolejnych poziomów roughness, druga to tablica BRDF zależna od kąta widzenia i chropowatości. Diffuse bierzesz z irradiance map, czyli bardzo rozmytej wersji środowiska. Wszystko pieczesz raz, na starcie albo w compute, i trzymasz w cubemapie."),
            p("Tablicę BRDF generujesz raz i traktujesz jak zasób stały. Uważaj na szew cubemapy i na poziom mip 0 — prefiltr powinien być liczony z pełnego środowiska, nie z już rozmytej wersji, inaczej kolejne poziomy roughness zjadają detal. Przy próbkowaniu cubemapy w shaderze używaj kierunku wektora odbicia, nie pozycji świata."),
            code("GLSL", "odczyt prefiltered environment", `#version 450

layout(location = 0) in vec3 vWorldPos;
layout(location = 1) in vec3 vNormal;
layout(location = 2) in vec3 vViewDir;
layout(location = 0) out vec4 outColor;

layout(binding = 0) uniform samplerCube prefilteredEnv;
layout(binding = 1) uniform sampler2D brdfLUT;
layout(binding = 2) uniform samplerCube irradianceMap;

layout(push_constant) uniform Push {
  vec3 albedo;
  float roughness;
  float metalness;
} pc;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  vec3 R = reflect(-V, N);

  vec3 diffuse = texture(irradianceMap, N).rgb * pc.albedo;
  float maxMip = 5.0;
  vec3 specular = textureLod(prefilteredEnv, R, pc.roughness * maxMip).rgb;
  vec2 ab = texture(brdfLUT, vec2(max(dot(N, V), 0.0), pc.roughness)).rg;

  vec3 F0 = mix(vec3(0.04), pc.albedo, pc.metalness);
  vec3 color = diffuse * (1.0 - pc.metalness)
             + specular * (F0 * ab.x + ab.y);
  outColor = vec4(color, 1.0);
}`),
            h("Compositing"),
            p("Finalny obraz to złożenie wielu warstw: oświetlenia bezpośredniego, IBL, cieni, SSAO i ewentualnych odbić ekranowych. Kolejność ma znaczenie. Cień i ambient occlusion mnożą światło pośrednie, zanim dodasz bloom i tonemapping. Przezroczystość rób po deferred, bo nie ma jej w G-bufferze, i sortuj obiekty od tyłu."),
            p("Cienie w deferred możesz liczyć w drugim przebiegu, próbkując shadow mapę dla każdego piksela. PCF z kilkoma próbkami wystarcza na miękkie krawędzie, a stabilizację uzyskasz, dopasowując rzut shadow mapy do texeli kamery. To temat, który wraca w każdym rendererze, więc warto mieć go w jednym, dobrze nazwanym module."),
            code("GLSL", "kompozycja warstw przed tonemappingiem", `#version 450

layout(location = 0) in vec2 vUV;
layout(location = 0) out vec4 outHDR;
layout(binding = 0) uniform sampler2D directLight;
layout(binding = 1) uniform sampler2D indirectLight;
layout(binding = 2) uniform sampler2D aoTex;
layout(binding = 3) uniform sampler2D shadowTex;
layout(binding = 4) uniform sampler2D bloomTex;

void main() {
  vec3 direct = texture(directLight, vUV).rgb;
  vec3 indirect = texture(indirectLight, vUV).rgb;
  float ao = texture(aoTex, vUV).r;
  float shadow = texture(shadowTex, vUV).r;
  vec3 bloom = texture(bloomTex, vUV).rgb;

  vec3 color = direct * shadow + indirect * ao;
  color += bloom * 0.08;
  outHDR = vec4(color, 1.0);
}`),
            tip("Piecz środowisko w compute", "Prefiltrowanie cubemapy to idealne zadanie dla compute: dla każdego texelu i mipmapy próbkujesz środowisko i całkujesz ważone. Zrób to raz przy ładowaniu sceny, nie w każdej klatce."),
            warn("Nie próbkuj prefiltered environment bez poziomu mip zależnego od roughness. Ostre odbicia na chropowatej powierzchni wyglądają jak lustro i psują całe wrażenie materiału."),
            exercise("IBL i finalny obraz", "Dodaj do sceny prefilterowaną cubemapę, irradiance map i tablicę BRDF. Złóż obraz z cieniem i SSAO, a na końcu nałóż bloom oraz ACES. Sprawdź, czy metal odbija otoczenie, a dielektryk pozostaje matowy.", "Metal odbija środowisko", "Roughness rozmywa odbicie", "Kompozycja przechodzi walidację")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: nowoczesny render",
      questions: [
        {
          q: "Co przechowuje G-buffer?",
          options: ["Finalny kolor po tonemappingu", "Parametry geometrii i materiału potrzebne do oświetlenia", "Wyłącznie bufor głębi", "Siatki w pamięci VRAM"],
          answer: 1,
          explain: "G-buffer to zestaw tekstur z normalną, albedo, materiałem i głębią. Oświetlenie liczy się w drugim przebiegu."
        },
        {
          q: "Dlaczego albedo zapisuje się w formacie sRGB?",
          options: ["Bo jest tańszy od formatu liniowego", "Bo sRGB kompresuje normalne", "Bo albedo jest kolorem i ma być interpretowane w przestrzeni sRGB", "Bo Vulkan nie obsługuje formatów liniowych"],
          answer: 2,
          explain: "Kolor bazowy to dana w przestrzeni sRGB. Normalne i materiał pozostają liniowe."
        },
        {
          q: "Do czego służy krzywa ACES?",
          options: ["Do mapowania HDR na zakres wyświetlacza bez przepaleń", "Do kompresji tekstur", "Do sortowania draw calli", "Do generowania mipmap"],
          answer: 0,
          explain: "ACES to tonemapping: zawęża jasne wartości i porządkuje kontrast przed prezentacją."
        },
        {
          q: "Po co stawiasz barierę po dispatchu compute przed odczytem obrazu?",
          options: ["Aby zwiększyć liczbę grup roboczych", "Aby zmienić format obrazu", "Aby zwolnić deskryptory", "Aby zapewnić widoczność zapisu i przejście layoutu"],
          answer: 3,
          explain: "Bariera ustala kolejność dostępu i zmienia layout na SHADER_READ_ONLY_OPTIMAL."
        }
      ]
    }
  });
})();
