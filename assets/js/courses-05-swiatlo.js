/* PRISM — kurs 05: Światło i cienie */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "swiatlo",
    title: "Światło i cienie",
    subtitle: "Fizyka światła, PBR i cienie, które nie migoczą.",
    level: "Średni",
    hours: 4,
    palette: ["#ec4899", "#6366f1"],
    motif: "light",
    icon: "sun",
    description: "Przestrzenie współrzędnych, normalne, model GGX/Fresnel, shadow mapping i kamera z odrzucaniem obiektów. Kurs domyka podstawy renderera, po którym obraz zaczyna wyglądać jak scena, a nie jak kolorowe trójkąty.",
    outcomes: [
      "Liczysz normalne, macierz normalnych i bazę TBN.",
      "Implementujesz oświetlenie PBR w modelu metallic-roughness.",
      "Budujesz shadow mapę z PCF i odrzucasz obiekty poza frustum."
    ],
    modules: [
      {
        title: "Model oświetlenia",
        lessons: [
          l("v5-01", "Przestrzenie współrzędnych, normalne i TBN", 50, 60, "Macierze, normal matrix i odwrócona oś Y w Vulkanie.", [
            lead("Światło liczy się poprawnie tylko wtedy, gdy wszystkie wektory są w tej samej przestrzeni. Najczęstszy błąd to pomieszanie normalnej w przestrzeni modelu z kierunkiem do światła w przestrzeni świata. Zanim napiszesz pierwszy materiał PBR, ustal łańcuch transformacji, sposób liczenia macierzy normalnych i obsługę odwróconej osi Y."),
            h("Łańcuch transformacji i oś Y"),
            p("Pozycja wędruje z przestrzeni modelu do świata, potem do widoku i na końcu do clip space. Vulkan różni się od starszych API dwoma szczegółami: głębokość w NDC należy do zakresu 0..1, a oś Y bufora obrazu rośnie w dół. W GLM zdefiniuj <code>GLM_FORCE_DEPTH_ZERO_TO_ONE</code> przed dołączeniem nagłówków i używaj wariantów RH_ZO. Oś Y odwróć raz, na macierzy projekcji, mnożąc drugą kolumnę przez -1. Alternatywą jest ujemna wysokość viewportu, ale wtedy musisz pilnować tej decyzji w każdym miejscu. Odwrócenie Y zmienia kolejność wierzchołków widzianych przez rasterizer, więc dopasuj <code>frontFace</code> — inaczej culling wyciągnie całą scenę."),
            code("C++", "projekcja i widok", `glm::mat4 proj = glm::perspectiveRH_ZO(
  glm::radians(60.0f), width / float(height), 0.1f, 500.0f);
proj[1][1] *= -1.0f; // Y w Vulkanie rośnie w dół

glm::mat4 view = glm::lookAtRH(eye, target, glm::vec3(0.0f, 1.0f, 0.0f));
glm::mat4 viewProj = proj * view;`),
            h("Macierz normalnych"),
            p("Normalna to kierunek, nie punkt. Nie wolno jej transformować samą macierzą modelu, jeśli zawiera niejednorodne skalowanie — wektory przestaną być prostopadłe do powierzchni. Poprawna macierz to transpozycja odwrotności części 3×3. Przy jednorodnej skali wystarczy mat3(modelu) i normalizacja, ale jednolita ścieżka kodu jest mniej podatna na błędy. Policz macierz raz na obiekt na CPU i wyślij ją jako mat4, bo std140 nie układa mat3 wygodnie."),
            code("GLSL", "vertex shader z normalną", `layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aTangent;

layout(set = 0, binding = 0) uniform Camera {
  mat4 viewProj;
  mat4 model;
  mat4 normalMatrix; // 3x3 w pierwszych trzech kolumnach
} cam;

layout(location = 0) out vec3 vNormal;
layout(location = 1) out vec4 vTangent;
layout(location = 2) out vec2 vUV;

void main() {
  vec4 world = cam.model * vec4(aPos, 1.0);
  vNormal = normalize(mat3(cam.normalMatrix) * aNormal);
  vTangent = vec4(normalize(mat3(cam.model) * aTangent.xyz), aTangent.w);
  gl_Position = cam.viewProj * world;
}`),
            h("Baza TBN"),
            p("Do mapy normalnych potrzebujesz stycznej i bitangentnej. Styczną najlepiej policzyć przy imporcie siatki, na przykład flagą <code>aiProcess_CalcTangentSpace</code> w Assimp. Czwarty składnik stycznej niesie znak bitangentnej i jest potrzebny przy lustrzanych UV. W fragmencie zortogonalizuj styczną względem normalnej metodą Grama-Schmidta, a bitangentną policz jako iloczyn wektorowy pomnożony przez znak. Dopiero tak zbudowana macierz TBN zamienia normalną z mapy na przestrzeń świata."),
            code("GLSL", "ortonormalizacja TBN", `vec3 N = normalize(vNormal);
vec3 T = normalize(vTangent.xyz - N * dot(N, vTangent.xyz));
vec3 B = cross(N, T) * vTangent.w;

mat3 TBN = mat3(T, B, N);
vec3 n = texture(normalMap, vUV).xyz * 2.0 - 1.0;
N = normalize(TBN * n);`),
            tip("Pokaż normalne jako kolor", "W trybie debugowania wypisz N * 0.5 + 0.5. Jeśli ściany mają inny kolor niż oczekujesz, problem jest w transformacji, nie w świetle. To najszybszy test po zmianie modelu lub skali."),
            warn("Nie odwracaj osi Y jednocześnie w projekcji i w viewportcie. Podwójne odwrócenie daje obraz poprawny wizualnie, ale culling i shadow mapy zaczynają działać odwrotnie, co trudno zdiagnozować."),
            exercise("Kontrola przestrzeni", "W Visual Studio dodaj podgląd normalnych w przestrzeni świata oraz test z niejednorodną skalą (np. 1, 2, 1). Sprawdź, czy ściany nadal są oświetlone równomiernie i czy TBN działa po obrocie modelu.", "Normalna jest w przestrzeni świata", "Niejednorodna skala nie psuje świateł", "Culling nie usuwa widocznych ścian")
          ]),
          l("v5-02", "PBR: GGX, Fresnel i energetyka", 56, 60, "Metallic-roughness bez magicznych liczb.", [
            lead("PBR nie jest jednym wzorem, lecz umową: materiał opisujesz liczbami, które mają fizyczny sens, a oświetlenie liczy się w liniowej przestrzeni. Model Cook-Torrance rozbija odbicie na rozproszone i spekularywne, a to drugie na trzy człony: rozkład mikropowierzchni, funkcję geometryczną i Fresnel."),
            h("Trzy człony odbicia"),
            p("Człon D opisuje, jaka część mikropowierzchni jest ustawiona pod kątem połowiącym. Człon G tłumi odbicie przy grazing angles i przy dużym NdotL lub NdotV. Człon F mówi, ile światła odbija się od powierzchni, a ile wnika w materiał. Razem tworzą specular. Część, która nie została odbita, staje się światłem rozproszonym — i to jest cała energetyka modelu."),
            list(
              "<strong>D</strong> — GGX, sterowany przez roughness.",
              "<strong>G</strong> — Smith-Schlick, zapobiega nadmiarowi energii.",
              "<strong>F</strong> — Schlick, F0 dla dielektryków to około 0.04.",
              "<strong>Diffuse</strong> — albedo × (1 - metallic) / PI."
            ),
            h("GGX i Fresnel"),
            p("W praktyce używa się roughness podniesionego do kwadratu jako alpha, bo tak lepiej rozkłada percepcję chropowatości. Uwaga na dzielenie przez zero: dla roughness równego 0 i NdotH równego 1 mianownik D może zniknąć. Ogranicz roughness do około 0.04 i dodaj małą stałą w mianowniku. Fresnel licz na VdotH, nie na NdotV — to najczęstszy błąd przy przepisywaniu wzoru z tutoriala."),
            code("GLSL", "funkcje BRDF", `const float PI = 3.14159265359;

float D_GGX(float NdotH, float a) {
  float a2 = a * a;
  float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d);
}

float G_SchlickGGX(float NdotX, float k) {
  return NdotX / (NdotX * (1.0 - k) + k);
}

float G_Smith(float NdotV, float NdotL, float r) {
  float k = (r + 1.0) * (r + 1.0) / 8.0;
  return G_SchlickGGX(NdotV, k) * G_SchlickGGX(NdotL, k);
}

vec3 F_Schlick(vec3 F0, float VdotH) {
  return F0 + (1.0 - F0) * pow(1.0 - VdotH, 5.0);
}`),
            h("Materiał i wynik końcowy"),
            p("F0 dla metalu to kolor albedo, dla dielektryka około 0.04. Dlatego <code>F0 = mix(vec3(0.04), albedo, metallic)</code>. Rozproszenie mnożysz przez <code>(1 - metallic)</code>, bo metal nie ma dyfuzji. Składową rozproszoną dodatkowo mnożysz przez <code>(1 - F)</code>, żeby nie odbijać więcej energii, niż przyszło. Na końcu wynik przechodzi tonemapping i kodowanie sRGB — ale tylko wtedy, gdy swapchain nie jest w formacie sRGB."),
            code("GLSL", "oświetlenie jednego światła", `vec3 shade(vec3 N, vec3 V, vec3 L, vec3 radiance,
           vec3 albedo, float metallic, float roughness) {
  vec3 H = normalize(V + L);
  float NdotL = max(dot(N, L), 0.0);
  float NdotV = max(dot(N, V), 1e-4);
  float NdotH = max(dot(N, H), 0.0);
  float VdotH = max(dot(V, H), 0.0);

  float a = roughness * roughness;
  vec3 F0 = mix(vec3(0.04), albedo, metallic);
  vec3 F = F_Schlick(F0, VdotH);
  float D = D_GGX(NdotH, max(a, 1e-3));
  float G = G_Smith(NdotV, NdotL, roughness);

  vec3 spec = (D * G * F) / (4.0 * NdotV * NdotL + 1e-4);
  vec3 kD = (1.0 - F) * (1.0 - metallic);
  vec3 diff = kD * albedo / PI;

  return (diff + spec) * radiance * NdotL;
}`),
            tip("Porównaj z referencją", "Zestaw roughness 0.25 i metallic 0 na sferze z jednym światłem kierunkowym. Wynik powinien przypominać standardowe renderery PBR. Jeśli nie, sprawdź, czy roughness nie jest podnoszony do kwadratu dwa razy."),
            warn("Nie stosuj gamma na albedo, które już jest sRGB, i nie koduj sRGB dwa razy na wyjściu. Podwójna konwersja rozjaśnia cienie i wypiera kolory, a wygląda jak „błąd świateł”, którym nie jest."),
            exercise("PBR na sferze", "Zaimplementuj funkcję shade i wyrenderuj sferę z suwakami metallic i roughness. Sprawdź zachowanie przy roughness 0.05 i 0.9 oraz przy metallic 0 i 1. Porównaj z referencyjnym renderem PBR.", "Fresnel liczony na VdotH", "Roughness nie powoduje NaN", "Wynik jest kodowany do sRGB tylko raz")
          ])
        ]
      },
      {
        title: "Cienie i kamera",
        lessons: [
          l("v5-03", "Shadow mapping i PCF", 58, 60, "Depth-only pass, bias i miękkie cienie.", [
            lead("Shadow mapping to dwa przebiegi. Najpierw renderujesz scenę z pozycji światła, zapisując tylko głębokość. Potem, w normalnym przebiegu, porównujesz głębokość fragmentu z głębokością zapisaną w mapie. Jeśli fragment jest dalej, leży w cieniu. Brzmi prosto, ale cała trudność tkwi w biasie i w jakości porównania."),
            h("Pass depth-only"),
            p("Render pass cienia nie ma attachmentu koloru — tylko głębokość w formacie <code>VK_FORMAT_D32_SFLOAT</code> z usage DEPTH_STENCIL_ATTACHMENT i SAMPLED. Pipeline wyłącza zapis koloru i często używa cullingu frontów, żeby ukryć acne od strony odwróconej. Po zakończeniu przebiegu obraz przechodzi w <code>DEPTH_STENCIL_READ_ONLY_OPTIMAL</code> i dopiero wtedy może być próbkowany. Zależność subpassu musi obejmować etap wczesnego testu głębi oraz fragment shader."),
            code("C++", "światło i bias rasteryzacji", `glm::mat4 lightView = glm::lookAtRH(
  lightPos, center, glm::vec3(0.0f, 1.0f, 0.0f));
glm::mat4 lightProj = glm::orthoRH_ZO(
  -extent, extent, -extent, extent, 0.1f, 400.0f);
glm::mat4 lightVP = lightProj * lightView;

VkPipelineRasterizationStateCreateInfo rs{
  VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO};
rs.polygonMode = VK_POLYGON_MODE_FILL;
rs.cullMode = VK_CULL_MODE_FRONT_BIT;
rs.frontFace = VK_FRONT_FACE_COUNTER_CLOCKWISE;
rs.depthBiasEnable = VK_TRUE;
rs.depthBiasConstantFactor = 1.25f;
rs.depthBiasSlopeFactor = 1.75f;
rs.depthBiasClamp = 0.0f;`),
            h("Porównanie i PCF"),
            p("Do porównania potrzebujesz samplera z <code>compareEnable</code> i operatorem LESS_OR_EQUAL oraz deklaracji <code>sampler2DShadow</code>. Pojedyncze próbkowanie daje twardą krawędź. PCF uśrednia kilka próbek wokół pozycji, dzięki czemu cień mięknie. Trzy na trzy wystarcza do startu; większe jądro kosztuje, ale usuwa schodki. Rozmiar texela pobierz przez textureSize, a nie przez stałą — mapa może zmienić rozdzielczość."),
            code("GLSL", "PCF 3×3", `layout(set = 1, binding = 0) uniform sampler2DShadow shadowMap;
layout(set = 0, binding = 0) uniform Light { mat4 lightVP; } light;

float shadowFactor(vec3 worldPos, vec3 N, vec3 L) {
  vec4 clip = light.lightVP * vec4(worldPos + N * 0.03, 1.0);
  vec3 proj = clip.xyz / clip.w;
  vec2 uv = proj.xy * 0.5 + 0.5;

  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0)
    return 1.0;

  float bias = max(0.0025 * (1.0 - dot(N, L)), 0.0005);
  vec2 texel = 1.0 / vec2(textureSize(shadowMap, 0));

  float sum = 0.0;
  for (int x = -1; x <= 1; ++x)
    for (int y = -1; y <= 1; ++y)
      sum += texture(shadowMap,
        vec3(uv + vec2(x, y) * texel, proj.z - bias));

  return sum / 9.0;
}`),
            h("Bias, acne i peter-panning"),
            p("Acne to pasy na oświetlonych powierzchniach: fragment porównuje się z własną głębokością i wypada po ciemnej stronie. Zbyt duży bias odrywa cień od obiektu — to peter-panning. Najlepsze efekty daje połączenie stałego biasu, biasu nachyleniowego i przesunięcia wzdłuż normalnej. Dla sceny kierunkowej warto też dopasować ortograficzny zakres do bryły sceny i przyciąć mapę do potęgi dwójki."),
            list(
              "Bias stały: mały, rzędu 0.0005–0.002 w jednostkach głębokości.",
              "Bias nachyleniowy: rośnie przy powierzchniach równoległych do światła.",
              "Normal offset: przesuwa próbkę w świecie, nie w głębokości.",
              "Kaskady: kilka map dla dużych scen zamiast jednej rozciągniętej."
            ),
            tip("Stabilizuj mapę", "Przy ruchomej kamerze cień potrafi „pływać”, bo mapa przesuwa się o ułamek texela. Przyciągnij środek rzutu światła do siatki texeli — różnica w jakości jest większa niż przy podnoszeniu rozdzielczości."),
            warn("Próbkowanie głębi w layoucie ATTACHMENT_OPTIMAL jest błędem. Obraz musi być w DEPTH_STENCIL_READ_ONLY_OPTIMAL, a dla osobnych głębi i stencilu w DEPTH_READ_ONLY_OPTIMAL. Walidacja wskaże layout, ale objawem bywa też czarny cień na całej scenie."),
            exercise("Miękki cień", "Dodaj drugi render pass z głębią, pipeline z biasem i funkcję PCF. Zestaw scenę z podłogą i kilkoma obiektami, a następnie znajdź minimalny bias bez acne. Sprawdź, czy cień nie odkleja się przy dużym nachyleniu światła.", "Pass cienia nie zapisuje koloru", "Mapa jest próbkowana jako sampler2DShadow", "Bias nie powoduje peter-panningu")
          ]),
          l("v5-04", "Kamera, frustum i culling", 48, 60, "Orbita, płaszczyzny frustum i odrzucanie obiektów.", [
            lead("Kamera to nie tylko macierz widoku. To także decyzja, które obiekty w ogóle trafią do command buffera. Odrzucanie poza frustum jest tanie, a potrafi zdjąć z GPU dziesiątki procent pracy w scenach, w których większość geometrii jest za plecami."),
            h("Kamera orbity"),
            p("Do nauki i inspekcji sceny najlepsza jest kamera orbity: yaw, pitch i odległość od celu. Pozycję liczysz w układzie sferycznym, a widok przez lookAtRH. Pitch ogranicz do około ±1.5 radiana, bo w biegunach wektor up pada i macierz się degeneruje. Kąt poziomy i pionowy przelicz na promienie FOV w macierzy projekcji; nie zakładaj, że pole widzenia jest kwadratowe."),
            code("C++", "orbita i widok", `struct OrbitCamera {
  float yaw = 0.0f;
  float pitch = 0.35f;
  float distance = 12.0f;
  glm::vec3 target{0.0f};

  glm::vec3 position() const {
    float cp = std::cos(pitch), sp = std::sin(pitch);
    return target + distance * glm::vec3(
      cp * std::sin(yaw), sp, cp * std::cos(yaw));
  }

  glm::mat4 view() const {
    return glm::lookAtRH(position(), target, glm::vec3(0.0f, 1.0f, 0.0f));
  }
};

cam.pitch = glm::clamp(cam.pitch, -1.5f, 1.5f);`),
            h("Płaszczyzny frustum"),
            p("Frustum opisuje sześć płaszczyzn: lewą, prawą, dolną, górną, bliską i daleką. Wyciągasz je z macierzy view-projection metodą Gribba-Hartmanna, kombinując jej wiersze. Dla zakresu głębokości 0..1 bliska płaszczyzna to po prostu trzeci wiersz, a daleka to różnica czwartego i trzeciego. Po wyznaczeniu znormalizuj każdą płaszczyznę — bez tego odległości i marginesy nie mają sensu, a test daje losowe wyniki."),
            code("C++", "ekstrakcja płaszczyzn", `struct Plane { glm::vec3 n; float d; };

std::array<Plane, 6> extractPlanes(const glm::mat4& vp) {
  glm::vec4 r[4] = {
    { vp[0][0], vp[1][0], vp[2][0], vp[3][0] },
    { vp[0][1], vp[1][1], vp[2][1], vp[3][1] },
    { vp[0][2], vp[1][2], vp[2][2], vp[3][2] },
    { vp[0][3], vp[1][3], vp[2][3], vp[3][3] }
  };

  glm::vec4 raw[6] = {
    r[3] + r[0], r[3] - r[0],
    r[3] + r[1], r[3] - r[1],
    r[2],        r[3] - r[2]
  };

  std::array<Plane, 6> out;
  for (int i = 0; i < 6; ++i) {
    float len = glm::length(glm::vec3(raw[i]));
    out[i] = { glm::vec3(raw[i]) / len, raw[i].w / len };
  }
  return out;
}`),
            h("Test AABB i pętla"),
            p("Dla każdego obiektu trzymaj bryłę w przestrzeni świata lub przekształć płaszczyzny do jego przestrzeni. Test polega na znalezieniu wierzchołka AABB najbardziej wysuniętego w kierunku normalnej płaszczyzny. Jeśli ten wierzchołek leży po ujemnej stronie choć jednej płaszczyzny, obiekt jest w całości na zewnątrz. Taki test nie daje fałszywych odrzuceń, choć może zachować obiekt, który i tak nie jest widoczny. To bezpieczny kompromis."),
            code("C++", "widoczność AABB", `bool visible(const std::array<Plane, 6>& planes, const AABB& box) {
  for (const Plane& p : planes) {
    glm::vec3 positive(
      p.n.x >= 0.0f ? box.max.x : box.min.x,
      p.n.y >= 0.0f ? box.max.y : box.min.y,
      p.n.z >= 0.0f ? box.max.z : box.min.z);

    if (glm::dot(p.n, positive) + p.d < 0.0f)
      return false;
  }
  return true;
}

for (const Object& o : scene) {
  if (!visible(planes, o.aabb)) continue;
  vkCmdDrawIndexed(cmd, o.indexCount, 1, o.firstIndex, 0, 0);
}`),
            tip("Mierz, ile odrzucasz", "Wyświetl licznik widocznych i odrzuconych obiektów oraz narysuj frustum liniami. Bez tego culling jest wiarą, a nie optymalizacją — łatwo odrzucić coś, co powinno być widoczne, i tego nie zauważyć."),
            warn("Culling po stronie CPU nie zwalnia Cię z poprawnych bounds. Animowane siatki, morfing i instancing potrzebują bryły obejmującej wszystkie możliwe pozycje. Zbyt ciasne AABB daje mignięcia obiektów na krawędzi ekranu."),
            exercise("Culling w praktyce", "Dodaj kamerę orbity, ekstrakcję sześciu płaszczyzn i test AABB. Zestaw scenę z obiektami poza ekranem i porównaj liczbę draw calli przed i po. Narysuj frustum, żeby potwierdzić, że płaszczyzny są poprawnie zorientowane.", "Kamera orbity nie degeneruje się w biegunach", "Płaszczyzny są znormalizowane", "Odrzucenie nie usuwa widocznych obiektów")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: światło i cienie",
      questions: [
        {
          q: "Dlaczego normalną transformujesz transpozycją odwrotności macierzy modelu?",
          options: ["Bo tak jest szybciej niż mnożeniem", "Bo zachowuje prostopadłość przy niejednorodnym skalowaniu", "Bo Vulkan wymaga tego w specyfikacji", "Bo usuwa translację z wektora"],
          answer: 1,
          explain: "Przy niejednorodnej skali zwykła macierz modelu zaburza kierunki normalnych. Transpozycja odwrotności przywraca poprawną orientację."
        },
        {
          q: "Który człon BRDF opisuje rozkład mikropowierzchni?",
          options: ["Fresnel", "Człon geometryczny Smitha", "GGX, czyli funkcja rozkładu normalnych", "Lambert"],
          answer: 2,
          explain: "D, realizowany przez GGX, mówi, jaka część mikropowierzchni jest ustawiona pod kątem połowiącym."
        },
        {
          q: "Po co w shadow mapie stosuje się depth bias?",
          options: ["Aby usunąć acne na oświetlonych powierzchniach", "Aby zwiększyć rozdzielczość mapy", "Aby włączyć filtrowanie PCF", "Aby odwrócić bufor głębi"],
          answer: 0,
          explain: "Bez biasu fragment porównuje się z własną głębokością i wpada w cień. Bias przesuwa porównanie, ale zbyt duży odkleja cień."
        },
        {
          q: "Co jest warunkiem sensownego testu płaszczyzny frustum?",
          options: ["Tylko macierz widoku", "Stałe pole widzenia", "Sortowanie obiektów po odległości", "Znormalizowane płaszczyzny"],
          answer: 3,
          explain: "Bez normalizacji wektor normalny ma dowolną długość, więc znak i wartość testu nie odpowiadają rzeczywistej stronie płaszczyzny."
        }
      ]
    }
  });
})();
