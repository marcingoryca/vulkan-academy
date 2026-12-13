/* PRISM — kurs 03: Zasoby i pamięć */
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "zasoby",
    title: "Zasoby i pamięć",
    subtitle: "Bufory, obrazy, alokacje i transfery bez wycieków.",
    level: "Podstawy+",
    hours: 3,
    palette: ["#0ea5e9", "#8b5cf6"],
    motif: "memory",
    icon: "layers",
    description: "Jawne zarządzanie pamięcią w Vulkanie: wymagania zasobów, typy pamięci, staging, layouty obrazów i VMA. Nauczysz się świadomie wybierać pamięć device-local i bezpiecznie przenosić dane z CPU na GPU.",
    outcomes: [
      "Tworzysz VkBuffer i VkImage oraz dobierasz memory type.",
      "Wykonujesz transfer przez staging buffer z poprawnymi barierami.",
      "Używasz VMA i rozumiesz budżet pamięci."
    ],
    modules: [
      {
        title: "Bufory i pamięć",
        lessons: [
          l("v3-01", "VkBuffer, VkDeviceMemory i wymagania", 54, 60, "vkGetBufferMemoryRequirements i wybór memory type index.", [
            lead("W Vulkanie bufor to tylko opis kształtu i przeznaczenia. Dane leżą w osobnym VkDeviceMemory, które przypisujesz do bufora. Ten rozdział jest fundamentalny: pozwala współdzielić pamięć, ale wymaga zrozumienia wymagań i wyrównania."),
            p("VkBufferCreateInfo określa rozmiar, usage i tryb współdzielenia. Flagi usage są kontraktem: jeśli bufor ma być celem kopiowania, potrzebuje TRANSFER_DST, a jeśli ma go czytać vertex shader — VERTEX_BUFFER. Sterownik może dzięki nim wybrać odpowiedni typ pamięci i optymalny układ. Po utworzeniu bufora nie znasz jeszcze jego wymagań — pytasz o nie przez <code>vkGetBufferMemoryRequirements</code>."),
            h("Wymagania, alignment i typ pamięci"),
            p("VkMemoryRequirements zawiera trzy liczby: size, alignment i memoryTypeBits. size to rzeczywisty rozmiar alokacji, często większy od żądanego. alignment mówi, pod jaki offset możesz podpiąć bufor, jeśli alokujesz wiele zasobów w jednym bloku. memoryTypeBits to maska dozwolonych typów pamięci — nie indeks. Musisz przejść po <code>VkPhysicalDeviceMemoryProperties.memoryTypes</code> i wybrać pierwszy typ, który jest w masce i ma wymagane flagi."),
            p("Dla danych statycznych na GPU chcesz <code>VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT</code>. Dla stagingu — HOST_VISIBLE, najlepiej z HOST_COHERENT, żeby nie trzeba było ręcznie czyścić zakresów. Pamięć device-local bywa też host-visible na kartach zintegrowanych, ale nie zakładaj tego: pytaj o właściwości, nie o nazwę karty."),
            code("C++", "bufor, wymagania i alokacja", `VkBufferCreateInfo info = { VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO };
info.size = size;
info.usage = VK_BUFFER_USAGE_VERTEX_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT;
info.sharingMode = VK_SHARING_MODE_EXCLUSIVE;

VkBuffer buffer = VK_NULL_HANDLE;
vkCreateBuffer(device, &info, nullptr, &buffer);

VkMemoryRequirements req{};
vkGetBufferMemoryRequirements(device, buffer, &req);

VkPhysicalDeviceMemoryProperties memProps{};
vkGetPhysicalDeviceMemoryProperties(physicalDevice, &memProps);

uint32_t typeIndex = UINT32_MAX;
for (uint32_t i = 0; i < memProps.memoryTypeCount; ++i) {
  bool allowed = req.memoryTypeBits & (1u << i);
  bool local = memProps.memoryTypes[i].propertyFlags
             & VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT;
  if (allowed && local) { typeIndex = i; break; }
}
if (typeIndex == UINT32_MAX) {
  // brak pasującego typu — nie kontynuuj
}

VkMemoryAllocateInfo alloc = { VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO };
alloc.allocationSize = req.size;
alloc.memoryTypeIndex = typeIndex;

VkDeviceMemory memory = VK_NULL_HANDLE;
vkAllocateMemory(device, &alloc, nullptr, &memory);
vkBindBufferMemory(device, buffer, memory, 0);`),
            p("Przy wielu buforach w jednej alokacji offset musi być wielokrotnością alignment danego zasobu. Łatwo o błąd, dlatego warto od razu napisać funkcję pomocniczą, która zaokrągla offset w górę. Z drugiej strony każda osobna alokacja ma koszt i ograniczenie liczby obiektów VkDeviceMemory — dlatego duże silniki i VMA grupują zasoby w bloki."),
            tip("Nie zgaduj indeksu pamięci", "Indeks 0 nie jest uniwersalny. Na jednej karcie oznacza device-local, na innej host-visible. Zawsze licz go z memoryTypeBits i propertyFlags, a wynik zaloguj przy starcie — to jedna linia, która oszczędza godziny na innym sprzęcie."),
            warn("memoryTypeBits to maska, nie numer. Sprawdzaj bit przez przesunięcie 1u w lewo o indeks. Porównanie typu z maską bez przesunięcia daje przypadkowe trafienia i alokacje w pamięci, której nie możesz zamapować albo która nie jest widoczna dla GPU."),
            exercise("Alokacja z kontrolą", "W Visual Studio dodaj funkcję tworzącą VkBuffer o zadanym usage, pobierz wymagania i wybierz typ pamięci dla flagi DEVICE_LOCAL. Wypisz size, alignment i memoryTypeBits. Następnie zrób wersję dla HOST_VISIBLE i porównaj wybrane indeksy.", "Buffer i pamięć powstają bez błędu", "Wybór typu jest uzasadniony flagami", "Log pokazuje requirements")
          ]),
          l("v3-02", "Staging, mapowanie i transfery", 50, 60, "Jednorazowe komendy, copy i bariery transferu.", [
            lead("Pamięć device-local jest szybka dla GPU, ale zwykle niewidoczna dla CPU. Dane musisz najpierw zapisać do staging bufferu w pamięci host-visible, a potem skopiować komendą GPU do docelowego zasobu."),
            p("Staging buffer to zwykły VkBuffer z flagą TRANSFER_SRC i pamięcią HOST_VISIBLE. Mapujesz go przez <code>vkMapMemory</code>, kopiujesz bajty przez memcpy i odmapowujesz. Jeśli pamięć nie jest HOST_COHERENT, przed odmapowaniem lub po zapisie musisz wywołać <code>vkFlushMappedMemoryRanges</code>, żeby sterownik zobaczył zmiany. Dla HOST_COHERENT flush nie jest konieczny, ale nie zaszkodzi, jeśli zakres jest poprawny."),
            h("Jednorazowa komenda kopiująca"),
            p("Do transferu nie potrzebujesz pełnej pętli klatki. Utwórz command pool z flagą TRANSIENT, zaalokuj jeden command buffer, rozpocznij go z ONE_TIME_SUBMIT, wywołaj <code>vkCmdCopyBuffer</code> i zakończ. Submituj na kolejce transferowej lub graficznej i poczekaj na fence. Dopiero po zakończeniu możesz zniszczyć staging buffer — GPU nie kopiuje danych natychmiast po wywołaniu funkcji."),
            code("C++", "staging: mapa i memcpy", `VkBufferCreateInfo stagingInfo = { VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO };
stagingInfo.size = size;
stagingInfo.usage = VK_BUFFER_USAGE_TRANSFER_SRC_BIT;
stagingInfo.sharingMode = VK_SHARING_MODE_EXCLUSIVE;
vkCreateBuffer(device, &stagingInfo, nullptr, &staging);

VkMemoryRequirements req{};
vkGetBufferMemoryRequirements(device, staging, &req);
// wybierz typ z HOST_VISIBLE | HOST_COHERENT
VkMemoryAllocateInfo alloc = { VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO };
alloc.allocationSize = req.size;
alloc.memoryTypeIndex = hostVisibleType;
vkAllocateMemory(device, &alloc, nullptr, &stagingMemory);
vkBindBufferMemory(device, staging, stagingMemory, 0);

void* mapped = nullptr;
vkMapMemory(device, stagingMemory, 0, size, 0, &mapped);
std::memcpy(mapped, data, size);
vkUnmapMemory(device, stagingMemory);`),
            h("Bariera po kopiowaniu"),
            p("Po vkCmdCopyBuffer zapis transferowy musi być widoczny dla kolejnego etapu. Wstaw <code>VkBufferMemoryBarrier</code> z srcAccess TRANSFER_WRITE i dstAccess zależnym od przeznaczenia: VERTEX_ATTRIBUTE_READ dla bufora wierzchołków, INDEX_READ dla indeksów, SHADER_READ dla uniformów i storage. Stage źródłowy to TRANSFER, docelowy to VERTEX_INPUT albo SHADER. Bez tej bariery sterownik może wykonać odczyt przed zakończeniem zapisu."),
            code("C++", "copy i bariera do vertex input", `VkCommandBufferBeginInfo begin = { VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO };
begin.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT;
vkBeginCommandBuffer(cmd, &begin);

VkBufferCopy region{};
region.size = size;
vkCmdCopyBuffer(cmd, staging, buffer, 1, &region);

VkBufferMemoryBarrier barrier = { VK_STRUCTURE_TYPE_BUFFER_MEMORY_BARRIER };
barrier.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
barrier.dstAccessMask = VK_ACCESS_VERTEX_ATTRIBUTE_READ_BIT;
barrier.srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
barrier.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
barrier.buffer = buffer;
barrier.offset = 0;
barrier.size = size;

vkCmdPipelineBarrier(cmd,
  VK_PIPELINE_STAGE_TRANSFER_BIT,
  VK_PIPELINE_STAGE_VERTEX_INPUT_BIT,
  0, 0, nullptr, 1, &barrier, 0, nullptr);

vkEndCommandBuffer(cmd);

VkSubmitInfo submit = { VK_STRUCTURE_TYPE_SUBMIT_INFO };
submit.commandBufferCount = 1;
submit.pCommandBuffers = &cmd;
vkQueueSubmit(graphicsQueue, 1, &submit, uploadFence);
vkWaitForFences(device, 1, &uploadFence, VK_TRUE, UINT64_MAX);

vkDestroyBuffer(device, staging, nullptr);
vkFreeMemory(device, stagingMemory, nullptr);`),
            note("Kiedy nie czekać na fence", "Przy dużych transferach nie blokuj CPU od razu. Submituj kopię, zapisz fence i wróć do niego dopiero przed pierwszym użyciem zasobu. W prostym loaderze czekanie jest w porządku, ale w pętli klatki lepiej użyć kolejki transferowej i licznika klatek."),
            tip("Mapuj raz, kopiuj raz", "Dla wielu buforów jednego typu zrób jeden większy staging buffer i kopiuj regiony. Mapowanie i odmapowywanie per obiekt jest kosztowne, a sterownik i tak musi zsynchronizować dostęp do pamięci."),
            warn("Nie zostawiaj staging bufferu zamapowanego na stałe bez powodu, a przede wszystkim nie zwalniaj go, gdy GPU może jeszcze wykonywać kopię. Zniszczenie zasobu w użyciu to klasyczny błąd, który walidacja wyłapie, ale bez niej dostaniesz crash sterownika."),
            exercise("Upload pierwszego bufora", "W Visual Studio napisz funkcję uploadującą dane do bufora vertex przez staging. Użyj jednorazowego command buffera, bariery TRANSFER do VERTEX_INPUT i fence. Sprawdź w walidacji, że nie brakuje żadnej bariery.", "Staging jest HOST_VISIBLE", "Kopia trafia do DEVICE_LOCAL", "Fence zamyka transfer przed użyciem")
          ])
        ]
      },
      {
        title: "Obrazy i alokatory",
        lessons: [
          l("v3-03", "VkImage, layouty i image views", 52, 60, "Tiling, usage, przejścia layoutu i widoki obrazu.", [
            lead("Obraz w Vulkanie ma format, rozmiar i tiling, ale jego dane są dostępne tylko wtedy, gdy ustawisz właściwy layout. Layout to nie kosmetyka — opisuje, jak GPU może czytać i pisać pamięć obrazu."),
            p("VkImageCreateInfo określa typ obrazu, format, extent, liczbę mipmap i warstw, próbkowanie oraz usage. Dla tekstury z pliku wybierzesz TRANSFER_DST i SAMPLED, a dla celu renderowania COLOR_ATTACHMENT. Tiling OPTIMAL pozwala sterownikowi ułożyć dane pod dostęp GPU; LINEAR jest przewidywalny, ale wolniejszy i używany głównie do odczytu na CPU. initialLayout UNDEFINED mówi, że zawartość jest nieistotna i można ją nadpisać."),
            h("Tiling, usage i alokacja"),
            p("Po utworzeniu obrazu pobierasz <code>vkGetImageMemoryRequirements</code>, wybierasz typ pamięci i bindujesz przez <code>vkBindImageMemory</code>. Obraz nie ma własnej pamięci — podobnie jak bufor, musi dostać fragment VkDeviceMemory. Pamiętaj o ograniczeniu rozmiaru obrazu i o tym, że niektóre formaty wymagają sprawdzenia <code>vkGetPhysicalDeviceImageFormatProperties</code>."),
            code("C++", "utworzenie obrazu i podpięcie pamięci", `VkImageCreateInfo info = { VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO };
info.imageType = VK_IMAGE_TYPE_2D;
info.format = VK_FORMAT_R8G8B8A8_SRGB;
info.extent = { width, height, 1 };
info.mipLevels = 1;
info.arrayLayers = 1;
info.samples = VK_SAMPLE_COUNT_1_BIT;
info.tiling = VK_IMAGE_TILING_OPTIMAL;
info.usage = VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_SAMPLED_BIT;
info.sharingMode = VK_SHARING_MODE_EXCLUSIVE;
info.initialLayout = VK_IMAGE_LAYOUT_UNDEFINED;

VkImage image = VK_NULL_HANDLE;
vkCreateImage(device, &info, nullptr, &image);

VkMemoryRequirements req{};
vkGetImageMemoryRequirements(device, image, &req);

VkMemoryAllocateInfo alloc = { VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO };
alloc.allocationSize = req.size;
alloc.memoryTypeIndex = pickDeviceLocal(req.memoryTypeBits);

VkDeviceMemory memory = VK_NULL_HANDLE;
vkAllocateMemory(device, &alloc, nullptr, &memory);
vkBindImageMemory(device, image, memory, 0);`),
            h("Layout to nie format"),
            p("Format opisuje, jak interpretować piksele. Layout opisuje stan dostępu: czy obraz jest celem transferu, czy teksturą do czytania, czy celem koloru. Przejście wykonujesz przez VkImageMemoryBarrier, podając stary i nowy layout, maski dostępu oraz zakres subresource. Dla nowego obrazu możesz przejść z UNDEFINED, ale potem nie wolno już używać UNDEFINED jako źródła — GPU nie musi zachować zawartości."),
            p("Dwie bariery w typowym uploadzie to UNDEFINED do TRANSFER_DST_OPTIMAL przed kopią oraz TRANSFER_DST_OPTIMAL do SHADER_READ_ONLY_OPTIMAL po kopii. Druga musi mieć srcAccess TRANSFER_WRITE i dstAccess SHADER_READ, a stage'e TRANSFER oraz FRAGMENT_SHADER. Jeśli obraz ma wiele mipmap, zakres obejmuje wszystkie poziomy, chyba że przełączasz je osobno."),
            code("C++", "dwie bariery layoutu", `VkImageMemoryBarrier toTransfer = { VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER };
toTransfer.oldLayout = VK_IMAGE_LAYOUT_UNDEFINED;
toTransfer.newLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
toTransfer.srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
toTransfer.dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
toTransfer.image = image;
toTransfer.subresourceRange.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
toTransfer.subresourceRange.levelCount = 1;
toTransfer.subresourceRange.layerCount = 1;
toTransfer.dstAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;

vkCmdPipelineBarrier(cmd,
  VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT,
  VK_PIPELINE_STAGE_TRANSFER_BIT,
  0, 0, nullptr, 0, nullptr, 1, &toTransfer);

// tutaj vkCmdCopyBufferToImage

VkImageMemoryBarrier toShader = toTransfer;
toShader.oldLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
toShader.newLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
toShader.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
toShader.dstAccessMask = VK_ACCESS_SHADER_READ_BIT;

vkCmdPipelineBarrier(cmd,
  VK_PIPELINE_STAGE_TRANSFER_BIT,
  VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
  0, 0, nullptr, 0, nullptr, 1, &toShader);`),
            h("Image view interpretuje obraz"),
            p("VkImageView mówi, jak shader albo framebuffer ma czytać obraz: jako 2D, cube, array, z konkretnym formatem i zakresem mipmap. Ten sam VkImage może mieć kilka widoków — na przykład osobny widok dla każdego poziomu mipmapy. Dla zwykłej tekstury wystarczy VIEW_TYPE_2D, aspekt COLOR i pełny zakres poziomów."),
            code("C++", "image view 2D", `VkImageViewCreateInfo view = { VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO };
view.image = image;
view.viewType = VK_IMAGE_VIEW_TYPE_2D;
view.format = VK_FORMAT_R8G8B8A8_SRGB;
view.components.r = VK_COMPONENT_SWIZZLE_IDENTITY;
view.components.g = VK_COMPONENT_SWIZZLE_IDENTITY;
view.components.b = VK_COMPONENT_SWIZZLE_IDENTITY;
view.components.a = VK_COMPONENT_SWIZZLE_IDENTITY;
view.subresourceRange.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
view.subresourceRange.baseMipLevel = 0;
view.subresourceRange.levelCount = 1;
view.subresourceRange.baseArrayLayer = 0;
view.subresourceRange.layerCount = 1;

VkImageView imageView = VK_NULL_HANDLE;
vkCreateImageView(device, &view, nullptr, &imageView);`),
            tip("Planuj layouty z góry", "Narysuj sobie prosty łańcuch: UNDEFINED, TRANSFER_DST, SHADER_READ. Każde użycie obrazu w innym charakterze wymaga przejścia. Im mniej layoutów, tym mniej barier i mniej miejsc na błąd."),
            warn("UNDEFINED nie znaczy wyzerowany. Obraz w tym layoutcie może zawierać śmieci i sterownik ma prawo je zoptymalizować. Nie czytaj obrazu przed pierwszym przejściem do layoutu, w którym odczyt jest dozwolony."),
            exercise("Tekstura bez treści", "W Visual Studio utwórz VkImage 256 na 256 w formacie R8G8B8A8_SRGB, podepnij pamięć device-local, przejdź do TRANSFER_DST_OPTIMAL i z powrotem do SHADER_READ_ONLY_OPTIMAL. Utwórz image view i sprawdź raport walidacji.", "Obraz i pamięć powstają", "Obie bariery są poprawne", "Image view ma właściwy zakres")
          ]),
          l("v3-04", "VMA i strategie alokacji", 48, 60, "Subalokacje, budżet pamięci i defragmentacja.", [
            lead("Ręczne VkDeviceMemory szybko prowadzi do setek alokacji i fragmentacji. Vulkan Memory Allocator, czyli VMA, grupuje zasoby w większe bloki, śledzi użycie i pomaga reagować, gdy pamięć się kończy."),
            p("VMA nie zastępuje Vulkan API — to biblioteka nagłówkowa, która pod spodem tworzy VkDeviceMemory i binduje zasoby. Ty pracujesz na VmaAllocation, które opisuje fragment bloku. Dzięki subalokacjom tysiące buforów może dzielić kilkanaście alokacji, co zmniejsza narzut sterownika i omija limit <code>maxMemoryAllocationCount</code>, często wynoszący kilka tysięcy."),
            h("Subalokacje zamiast tysiąca alokacji"),
            p("VmaAllocatorCreateInfo wiąże alokator z instance, physical device i device. Przy Vulkanie 1.3 ustaw <code>vulkanApiVersion</code>, żeby VMA mogło korzystać z nowszych funkcji. Do tworzenia zasobu używasz <code>vmaCreateBuffer</code> z VmaAllocationCreateInfo: usage AUTO wybiera typ pamięci na podstawie flag bufora, a flagi takie jak DEDICATED_MEMORY wymuszają osobną alokację dla dużych celów."),
            p("Dla stagingu włącz HOST_ACCESS_SEQUENTIAL_WRITE przy usage AUTO i mapuj przez <code>vmaMapMemory</code>. VMA może wtedy wybrać pamięć host-visible i odpowiednio ją zsynchronizować. Nie zakładaj, że każdy bufor z flagą TRANSFER_SRC wyląduje w tym samym heapie — alokator kieruje się rzeczywistym użyciem i dostępnymi typami."),
            code("C++", "alokator VMA i bufor", `VmaAllocatorCreateInfo allocatorInfo = {};
allocatorInfo.vulkanApiVersion = VK_API_VERSION_1_3;
allocatorInfo.instance = instance;
allocatorInfo.physicalDevice = physicalDevice;
allocatorInfo.device = device;
allocatorInfo.flags = VMA_ALLOCATOR_CREATE_EXT_MEMORY_BUDGET_BIT;

VmaAllocator allocator = VK_NULL_HANDLE;
vmaCreateAllocator(&allocatorInfo, &allocator);

VkBufferCreateInfo bufferInfo = { VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO };
bufferInfo.size = size;
bufferInfo.usage = VK_BUFFER_USAGE_VERTEX_BUFFER_BIT | VK_BUFFER_USAGE_TRANSFER_DST_BIT;

VmaAllocationCreateInfo allocInfo = {};
allocInfo.usage = VMA_MEMORY_USAGE_AUTO;
allocInfo.flags = VMA_ALLOCATION_CREATE_DEDICATED_MEMORY_BIT;

VkBuffer buffer = VK_NULL_HANDLE;
VmaAllocation allocation = VK_NULL_HANDLE;
vmaCreateBuffer(allocator, &bufferInfo, &allocInfo,
  &buffer, &allocation, nullptr);

// zwolnienie: vmaDestroyBuffer(allocator, buffer, allocation);`),
            h("Budżet i defragmentacja"),
            p("VMA potrafi raportować budżet per heap przez <code>vmaGetHeapBudgets</code>. Struktura VmaBudget zawiera usage, budget i statistics. Porównuj usage z budget, a nie z rozmiarem całej pamięci karty — system i inne aplikacje też z niej korzystają. Rozszerzenie <code>VK_EXT_memory_budget</code> daje dokładniejsze dane, a flaga VMA_ALLOCATOR_CREATE_EXT_MEMORY_BUDGET_BIT pozwala VMA z nich korzystać."),
            list(
              "<strong>Dedykowane alokacje</strong> — dla dużych tekstur render targetów i buforów, gdzie subalokacja nic nie daje.",
              "<strong>Bloki liniowe</strong> — dla zasobów o podobnym rozmiarze i czasie życia, na przykład siatek jednego poziomu.",
              "<strong>Staging ring</strong> — kilka buforów host-visible używanych cyklicznie co klatkę.",
              "<strong>Pule</strong> — gdy tworzysz i niszczysz wiele małych zasobów o tej samej charakterystyce."
            ),
            p("Defragmentacja ma sens tylko wtedy, gdy realnie brakuje pamięci i masz wiele małych, ruchomych alokacji. VMA potrafi przesuwać zawartość bloków, ale to operacja kosztowna i wymaga synchronizacji z GPU. Najpierw sprawdź budżet i statystyki, potem decyduj — przedwczesna defragmentacja częściej szkodzi niż pomaga."),
            note("Kiedy nie używać VMA", "W małym prototypie z kilkunastoma zasobami ręczne alokacje są czytelniejsze i łatwiejsze do debugowania. VMA zaczyna zarabiać na siebie, gdy zasobów są setki albo tysiące, a Ty potrzebujesz statystyk i strategii zwalniania."),
            tip("Nazwij alokacje", "VMA pozwala ustawić nazwę alokacji przez VmaAllocationInfo. W połączeniu z debug utils nazwy trafiają do narzędzi i raportów. Przy wycieku od razu widzisz, czy problem dotyczy tekstur, siatek czy stagingu."),
            warn("Nie mieszaj ręcznych alokacji z VMA na tym samym zasobie. Jeśli bindujesz pamięć przez vkBindBufferMemory, nie przekazuj tego bufora do vmaDestroyBuffer. Wybierz jedną strategię dla danego zasobu i trzymaj się jej do końca życia obiektu."),
            exercise("Budżet w praktyce", "W Visual Studio dodaj VMA, utwórz allocator i zaalokuj kilka buforów o różnych rozmiarach. Wypisz vmaGetHeapBudgets przed i po alokacji. Sprawdź, czy małe bufory dzielą blok, a duży z flagą DEDICATED dostaje osobną alokację.", "Allocator powstaje z budżetem", "Bufory mają poprawne usage", "Log pokazuje różnicę usage i budget")
          ])
        ]
      }
    ],
    quiz: {
      title: "Quiz: zasoby i pamięć",
      questions: [
        {
          q: "Jak wybrać memory type index dla nowego bufora?",
          options: [
            "Zawsze użyć indeksu 0",
            "Wziąć indeks z pola size wymagań",
            "Połączyć memoryTypeBits z flagami właściwości i wybrać pasujący typ",
            "Skopiować indeks z pierwszego utworzonego bufora"
          ],
          answer: 2,
          explain: "memoryTypeBits to maska dozwolonych typów. Iterujesz po memoryTypes, sprawdzasz bit i wymagane flagi, takie jak DEVICE_LOCAL lub HOST_VISIBLE."
        },
        {
          q: "Do czego służy staging buffer?",
          options: [
            "Do zapisu danych z CPU w pamięci HOST_VISIBLE i skopiowania ich do zasobu DEVICE_LOCAL",
            "Do bezpośredniego renderowania do okna",
            "Do kompilacji SPIR-V",
            "Do przechowywania stanu pipeline'u"
          ],
          answer: 0,
          explain: "CPU pisze do pamięci host-visible, a GPU kopiuje dane do szybkiej pamięci device-local przez vkCmdCopyBuffer lub vkCmdCopyBufferToImage."
        },
        {
          q: "Co opisuje layout obrazu w Vulkanie?",
          options: [
            "Liczbę kanałów koloru",
            "Format pikseli w pliku źródłowym",
            "Poziom kompresji tekstury",
            "Stan dostępu i sposób użycia pamięci obrazu przez GPU"
          ],
          answer: 3,
          explain: "Layout określa, czy obraz jest celem transferu, teksturą do czytania czy celem koloru. Zmiana wymaga bariery z poprawnymi maskami dostępu."
        },
        {
          q: "Co robi VMA?",
          options: [
            "Kompiluje shadery GLSL do SPIR-V",
            "Subalokuje duże bloki pamięci i zarządza wieloma zasobami oraz budżetem",
            "Zastępuje swapchain",
            "Tworzy surface dla okna"
          ],
          answer: 1,
          explain: "Vulkan Memory Allocator grupuje zasoby w większe VkDeviceMemory, śledzi użycie, raportuje budżet i pomaga ograniczyć fragmentację."
        }
      ]
    }
  });
})();
