/* PRISM — English course: Vulkan Foundations (core) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "fundamenty",
    title: "Vulkan Foundations",
    subtitle: "How the GPU thinks, what Vulkan really is, and where to start in Visual Studio.",
    level: "Basics",
    hours: 3,
    palette: ["#6366f1","#22d3ee"],
    motif: "pipeline",
    icon: "compass",
    description: "Mental model, explicit API, queues, validation, first VkInstance and device selection. The course takes you from concepts to a working project in Visual Studio 2022, without hiding the costs that Vulkan passes on to the developer.",
    outcomes: [
      "You understand the difference between Vulkan, loader and driver.",
      "You know the instance, device and queue models and their dependencies.",
      "You configure the C++ project and read the validation messages."
    ],
    modules: [
        {
          title: "Mental model",
          lessons: [
          l("v1-01", "What is Vulkan and how does the GPU think?", 50, 60, "Explicit API, no global state and synchronization responsibility.", [
            lead("Vulkan is a contract, not a framework. The specification describes the objects and the rules for their use, and puts the responsibility for order, memory and synchronization entirely on you."),
            p("Many graphics APIs hide part of the work from the programmer: the driver monitors when the resource is ready, switches states itself, and decides about allocations itself. Vulkan doesn't do this. You create every object explicitly, you express every dependency between operations with a barrier or semaphore, and an error in this puzzle may manifest itself only after a few frames as flickering or a GPU freeze."),
            p("This looks like a step back from convenience, but it's a conscious trade-off. You pay for complexity, you get predictability: you know how many threads are recording commands, how much memory is taking up resources, and what exactly is happening between frames. This is why large engines rely on Vulkan — they can design their own strategies rather than adapting to hidden controller decisions."),
            h("Explicit API, explicit responsibilities"),
            list(
              "<strong>An object is a handle.</strong> VkInstance, VkDevice, VkBuffer, or VkPipeline do not unload themselves — each destruction is a separate call.",
              "<strong>There is no global state.</strong> The state goes to command buffers and pipelines, so you can record two frames in parallel.",
              "<strong>Synchronization is up to you.</strong> Semaphores, fences and barriers are the foundation of correctness, not an optional extra."
            ),
            h("GPU is not a fast CPU"),
            p("GPU achieves performance with thousands of threads that hide memory latency. One thread is slow, but hundreds of thousands of parallel tasks keep the units busy. That's why it's not the single command that counts, but throughput: consistent memory access, large workgroups, and no branches that break up the wave."),
            p("In practice, this means that you are not optimizing a single draw call, but the entire frame. Sort objects by pipeline and material, combine meshes, avoid reading GPU results on CPU in the middle of the frame. Each stop in the flow costs more than a few extra triangles."),
            h("A frame is a dependency graph"),
            code("C++", "single frame skeleton — Vulkan 1.3", `vkWaitForFences(device, 1, &inFlightFence, VK_TRUE, UINT64_MAX);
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
            tip("Think in terms of objects", "Instead of \"draw scene\", think: \"update uniform buffer, bind descriptor set, set viewport, call draw\". The GPU doesn't know the concept of a scene — it knows resources and commands."),
            warn("Vulkan does not forgive improvisation. If you bypass a barrier or destroy an image that the GPU is still writing to, validation will throw an error, but without validation you will see random artifacts and driver crashes."),
            exercise("Dependency map", "In Visual Studio 2022, create a note in the project and describe in your own words who is responsible for memory, synchronization and command order in Vulkan. List the five objects that will appear in the first renderer.", "You mention instance, device, queue and swapchain", "You explain what Vulkan doesn't do for you", "You describe the role of fence and semaphore")
          ]),
          l("v1-02", "Ecosystem: loader, validation layers and Vulkan SDK", 55, 60, "What do you install, what loads vulkan-1.dll and why enable validation.", [
            lead("Vulkan SDK is a toolkit, not a graphics library. While the application is running, it talks to the loader, and the loader selects a specific GPU driver and forwards calls to it."),
            p("On Windows, the application links to <code>vulkan-1.lib</code>, and the running process loads <code>vulkan-1.dll</code>. It's a loader. Its task is to read the manifests of installed ICD drivers, prepare a table of functions and redirect each call to the appropriate implementation. The same application works on cards from different manufacturers without recompilation."),
            h("Loader and ICD: who really draws"),
            p("The driver provides a so-called ICD — installable client driver — along with a JSON manifest and a registry entry. The Loader collects these entries, loads the libraries and creates a list of available devices. The validation and debugging layers are connected to the same chain, so the order in which they are turned on is important."),
            list(
              "<strong>Vulkan SDK</strong>gives you headers, libraries, glslc, vkconfig and validation layers.",
              "<strong>GPU Driver</strong> gives proper Vulkan implementation and ICD manifest.",
              "<strong>Loader</strong> combines both worlds and provides the application with a uniform API."
            ),
            h("Validation layers: cheap bug instead of expensive one"),
            p("The <code>VK_LAYER_KHRONOS_validation</code> layer intercepts calls and checks them against the specifications: whether the handle is correct, whether the image layout is correct, whether a barrier is missing, whether the object was not destroyed too early. The messages go to debug messenger and can point to a specific line in your code."),
            p("Enable validation from the first run and treat every warning as an error to be resolved. However, layers operate in CPU code, so they are disabled in the production build — they do not replace the correct design, they only shorten the diagnosis time."),
            code("C++", "instance with validation in debug build", `const char* layers[] = { "VK_LAYER_KHRONOS_validation" };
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
  // log the code and break before using instance
}`),
            note("Check before turning on", "Both layers and extensions must first be listed via vkEnumerateInstanceLayerProperties and vkEnumerateInstanceExtensionProperties. Including a name that does not exist results in a VK_ERROR_LAYER_NOT_PRESENT error."),
            tip("vkconfig instead of manually juggling", "The vkconfig tool from the SDK allows you to force layers and their settings for the entire system, without changes to the code. This is useful when you want to check an application running outside the debugger."),
            warn("Don't leave validation enabled in release by accident. In addition to the performance cost, it changes the behavior of the allocator and can mask real problems that will only appear for the user."),
            exercise("First validation message", "In Visual Studio, create a minimal console project, create a VkInstance with a validation layer, and intentionally pass a bad pointer to vkDestroyInstance. Check the message content in Output.", "The instance is created correctly", "Validation reports an error", "You understand which object is invalid")
          ])
          ]
        },
        {
          title: "First objects",
          lessons: [
          l("v1-03", "C++ project and the first VkInstance", 52, 60, "Visual Studio, linker, extensions and correct VkResult support.", [
            lead("The first real object in Vulkan is VkInstance. Before you create it, you need to prepare the project so that the compiler can see the headers and the linker can see the loader library."),
            h("Project in Visual Studio 2022"),
            p("Create an empty C++ project for Windows. Add the include directory from the Vulkan SDK to <strong>Additional Include Directories</strong> and the lib directory to <strong>Additional Library Directories</strong>. The SDK keeps the version path in the <code>VULKAN_SDK</code> environment variable, so don't hard-code it in the project settings."),
            list(
              "Include <code>&lt;vulkan/vulkan.h&gt;</code> — this is the only header needed to start.",
              "Link <code>vulkan-1.lib</code> to make the loader available during runtime.",
              "Set <code>_DEBUG</code> for the Debug configuration and verify that the macro is actually visible.",
              "Enable warning level <code>/W4</code> — Vulkan has a lot of structures where it's easy to miss a field."
            ),
            code("C++", "linking without a wizard", `// Project Properties → Linker → Input → Additional Dependencies
// vulkan-1.lib

// or directly in the code:
#pragma comment(lib, "vulkan-1.lib")

#include <vulkan/vulkan.h>
#include <vector>
#include <cstdio>`),
            h("VkInstance step by step"),
            p("VkApplicationInfo describes the application and API version you want to use. VkInstanceCreateInfo collects this information along with a list of layers and extensions. The call itself is cheap, but it has to succeed — without an instance there is no point in going further."),
            p("For Vulkan 1.3, set <code>VK_API_VERSION_1_3</code>, but check <code>vkEnumerateInstanceVersion</code> first. An older loader or driver may return a lower version and then the 1.3 request will fail. In production code, choose the minimum of what you actually use."),
            code("C++", "creating VkInstance", `uint32_t loaderVersion = 0;
vkEnumerateInstanceVersion(&loaderVersion);

VkApplicationInfo app = { VK_STRUCTURE_TYPE_APPLICATION_INFO };
app.pApplicationName = "Vulkan Academy";
app.applicationVersion = VK_MAKE_VERSION(1, 0, 0);
app.pEngineName = "Prism";
app.engineVersion = VK_MAKE_VERSION(1, 0, 0);
app.apiVersion = VK_API_VERSION_1_3;

VkInstanceCreateInfo info = { VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO };
info.pApplicationInfo = &app;
// here the layers and extensions from the previous lesson

VkInstance instance = VK_NULL_HANDLE;
VkResult result = vkCreateInstance(&info, nullptr, &instance);
if (result != VK_SUCCESS) {
  std::printf("vkCreateInstance: %d\\n", static_cast<int>(result));
  return 1;
}`),
            h("VkResult is not a suggestion"),
            p("Almost every Vulkan function returns a VkResult. <code>VK_SUCCESS</code> indicates success, but <code>VK_NOT_READY</code> and <code>VK_TIMEOUT</code> are not errors — they report the status of the operation. Errors have their own codes: <code>VK_ERROR_OUT_OF_DEVICE_MEMORY</code>, <code>VK_ERROR_INITIALIZATION_FAILED</code>, <code>VK_ERROR_EXTENSION_NOT_PRESENT</code>. Log the code and name of the call, because the number itself doesn't mean much."),
            tip("Hang the debugger on the error", "In Visual Studio, set a conditional breakpoint on the error logging function or use __debugbreak after checking VkResult. You will stop exactly at the point where the API refused to cooperate."),
            warn("Don't create an instance without checking the extensions. If you request VK_EXT_debug_utils on a machine without this layer, you will get an initialization error and look for the problem in the driver, not in the extension list."),
            exercise("Instance in the console", "Build the project in Visual Studio, create a VkInstance, list the loader version and destroy the instance with vkDestroyInstance. Run in Debug and check if the validation is silent.", "The project is compiled and linked", "An instance is created and destroyed", "No validation messages")
          ]),
          l("v1-04", "Physical device, queues and logical device", 50, 60, "How to choose GPU and queue family without guessing.", [
            lead("VkInstance sees the system, but is not yet a graphics device. You need to select a physical card, find a queue family and then create a VkDevice from it — a logical device through which you will work."),
            p("VkPhysicalDevice is the holder for the card seen by Vulkan. There may be several of them: integrated graphics, dedicated GPU, sometimes software implementation. The choice should not be based on name, but on properties: device type, API version, available queues and the features you need."),
            h("VkPhysicalDevice is a tab, not a context"),
            p("Start by calling <code>vkEnumeratePhysicalDevices</code> twice — the first one gets a number, the second one fills the vector. Then, for each device, read <code>VkPhysicalDeviceProperties</code> and check whether it meets the minimum: it supports Vulkan 1.3, has a graphics queue and can present to your surface, which you can check later with <code>vkGetPhysicalDeviceSurfaceSupportKHR</code>."),
            code("C++", "list of devices and queue families", `uint32_t count = 0;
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
      // remember dev and family number
    }
  }
}`),
            h("Queue family: match, don't guess"),
            p("Queues are grouped into families. The family declares what operations it supports: graphics, compute, transfer, sparse binding. The number of queues in a family is also limited, and you set priorities when creating a device. Present is not a family flag — it is an ability checked against a specific surface."),
            list(
              "<strong>Graphics</strong> — needed for render passes and draw calls.",
              "<strong>Compute</strong> — a separate family may be faster for rasterization-independent tasks.",
              "<strong>Transfer</strong> — a dedicated queue allows you to copy data in parallel with drawing.",
              "<strong>Present</strong> — you check via vkGetPhysicalDeviceSurfaceSupportKHR, not via the flag."
            ),
            p("In a simple renderer, one family with graphics and present is enough. When you separate them, you must remember to transfer ownership of resources between families. To start, choose the simpler variant and return to the topic when profiling shows a real need."),
            code("C++", "logical device and queue handle", `float priority = 1.0f;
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
  // missing a device is the end, not a warning
}

VkQueue graphicsQueue = VK_NULL_HANDLE;
vkGetDeviceQueue(device, graphicsFamily, 0, &graphicsQueue);`),
            tip("Ask for properties, not names", "Don't assume that a card with a specific name or number 0 is the best. Collect the candidates, evaluate the type, API version and queues, and log the selection result — you will return to this log whenever there is strange behavior on another computer."),
            warn("VkPhysicalDeviceFeatures is not optional. If you do not enable a function that the shader or pipeline uses, object creation will fail. Check vkGetPhysicalDeviceFeatures and enable only what you really need."),
            exercise("Card selection", "In Visual Studio, extend the project by listing all VkPhysicalDevices with name, type and API version. Select the first tab with your graphics queue, create a VkDevice and download VkQueue. Print the result to the console.", "The list of devices goes to the log", "The choice is justified by its properties", "VkDevice and VkQueue are created without error")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: Vulkan Foundations",
      questions: [
        {
          q: "What is the vulkan-1.dll loader responsible for?",
          options: ["Compiles GLSL shaders into SPIR-V", "Draws frames in the application window", "Finds ICD drivers and passes API calls to them", "Manages graphics card memory"],
          answer: 2,
          explain: "Loader collects ICD manifests, loads drivers, and creates a function table through which the application talks to the correct implementation."
        },
        {
          q: "Why do you enable validation layers?",
          options: ["They check the correct use of the API and help find errors before the driver", "Increase frame rate", "Compile shaders at runtime", "Replaces the graphics driver"],
          answer: 0,
          explain: "Validation layers intercept calls and verify them against the specifications, reporting missing barriers, bad layouts, or incorrect handles."
        },
        {
          q: "What is VkInstance?",
          options: ["Vertex buffer", "Single frame rendering", "Image presentation queue", "The context of the application connecting it to the loader and available GPUs"],
          answer: 3,
          explain: "VkInstance initializes the connection to the loader, selects layers and extensions, and provides a list of physical devices."
        },
        {
          q: "What does queue family describe?",
          options: ["Swapchain image format", "The set of operations that a given queue supports", "Number of frames on the fly", "Window priority in the system"],
          answer: 1,
          explain: "The queue family declares flags such as graphics, compute and transfer, and the number of available queues. You check present separately against surface."
        }
      ]
    }
  });
})();
