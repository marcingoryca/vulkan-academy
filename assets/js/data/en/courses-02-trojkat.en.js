/* PRISM — English course: First triangle (core) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "pierwszy-trojkat",
    title: "First triangle",
    subtitle: "Swapchain, render pass, SPIR-V and the first frame on the screen.",
    level: "Basics",
    hours: 4,
    palette: ["#3b82f6","#ec4899"],
    motif: "triangle",
    icon: "play",
    description: "From VkDevice and surface to graphic pipeline, command buffers and presentation. This tutorial puts all the pieces together into a working frame: the image goes into the swapchain, render pass clears it, and vkCmdDraw starts the first triangle.",
    outcomes: [
      "You create swapchain and image views for presentation images.",
      "You understand render pass, framebuffers and their relationship with attachments.",
      "You record the commands, submit them and present the frame."
    ],
    modules: [
        {
          title: "Device and presentation",
          lessons: [
          l("v2-01", "Logical device, queues and surfaces", 50, 60, "You connect the selected queues to the surface and create a logical device.", [
            lead("You have an instance and selected GPU. Now you need to connect them to the window: create a surface, designate a queue family that can present, and build VkDevice with the appropriate extensions."),
            p("Surface is an abstraction of a window or other presentation target. On Windows you create it from the HWND and HINSTANCE handle via <code>vkCreateWin32SurfaceKHR</code>, but the extension itself is platform-based. The instance must have <code>VK_KHR_surface</code> and <code>VK_KHR_win32_surface</code> enabled; without them, the call will return an extension error."),
            h("Surface is the bridge between the window and Vulkan"),
            p("After creating the surface, you need to check which queue family supports the presentation. <code>vkGetPhysicalDeviceSurfaceSupportKHR</code> returns VkBool32 for the family-surface pair. You perform this test at the device selection stage, before creating VkDevice, because you cannot change the selected card later."),
            code("C++", "Windows surface and presentation test", `VkWin32SurfaceCreateInfoKHR surfaceInfo = { VK_STRUCTURE_TYPE_WIN32_SURFACE_CREATE_INFO_KHR };
surfaceInfo.hinstance = GetModuleHandle(nullptr);
surfaceInfo.hwnd = hwnd;

VkSurfaceKHR surface = VK_NULL_HANDLE;
VkResult result = vkCreateWin32SurfaceKHR(instance, &surfaceInfo, nullptr, &surface);
if (result != VK_SUCCESS) {
  // no surface means there is nowhere to present it
}

VkBool32 presentSupported = VK_FALSE;
vkGetPhysicalDeviceSurfaceSupportKHR(physicalDevice, familyIndex, surface, &presentSupported);`),
            h("One round or two"),
            p("The simplest variant is one family with a graphic and a gift. When a card has a separate present family, you create two queues and must remember to pass ownership of the swapchain images. Vulkan then requires a different sharing mode or an explicit ownership barrier, so choose the universal family to start with."),
            list(
              "<strong>Queue family</strong> specifies the capabilities of a queue, but not a specific instance of it.",
              "<strong>queueCount</strong>is the number of queues you want to create in the family.",
              "<strong>Priorities</strong> you set when creating the device; the values ​​are normalized by the controller.",
              "<strong>VK_KHR_swapchain</strong> must be enabled on your device, otherwise you will not create a swapchain."
            ),
            p("The queue itself is not an object that you create directly. VkDevice creates them according to VkDeviceQueueCreateInfo, and you download the handles via <code>vkGetDeviceQueue</code>. The queue index must be less than the queueCount declared for the family."),
            code("C++", "a device with graphics and presentation", `const char* deviceExtensions[] = { VK_KHR_SWAPCHAIN_EXTENSION_NAME };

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
            tip("Collect indexes into one structure", "Keep graphicsFamily, presentFamily and selected VkPhysicalDevice in the context structure. Thanks to this, when creating surfaces, swapchains and command pools, you do not copy the same variables throughout the code."),
            warn("If you separate the artwork and the gift, don't forget about ownership of the assets. The swapchain image created in the gift family must be transferred to the art family before first use and turned in before presentation."),
            exercise("Surface and device", "In Visual Studio, add Win32 support, create a surface with HWND, and check presentation support for each queue family. Create a VkDevice with VK_KHR_swapchain and download both VkQueue. Log selected indexes.", "Surface is created without error", "The selected family supports present", "Device and queues are ready for use")
          ]),
          l("v2-02", "Swapchain, image views and present mode", 56, 60, "Formats, presentation modes and images that will appear on the screen.", [
            lead("A swapchain is a set of images that you alternately render and show in a window. Its configuration depends on the capabilities of the surface, so you do not enter a rigid format or size."),
            p("Start with <code>vkGetPhysicalDeviceSurfaceCapabilitiesKHR</code>, <code>vkGetPhysicalDeviceSurfaceFormatsKHR</code> and <code>vkGetPhysicalDeviceSurfacePresentModesKHR</code>. Capabilities list the number of images allowed, the size range, and the supported transformations. Formats determine color and color space, and presentation modes determine how to synchronize with the monitor."),
            h("Presentation formats and modes"),
            p("Most often you will choose <code>VK_FORMAT_B8G8R8A8_SRGB</code> or <code>VK_FORMAT_B8G8R8A8_UNORM</code> depending on whether you want the hardware to perform sRGB conversion. Take the image size from <code>currentExtent</code> if it is not equal to 0xFFFFFFFF; otherwise, use the window size and limit it to <code>minImageExtent</code> and <code>maxImageExtent</code>."),
            list(
              "<strong>FIFO</strong> — images wait in a queue, no tearing, natural synchronization with refresh.",
              "<strong>MAILBOX</strong> — single-element queue, newer frame replaces the pending one, low input lag.",
              "<strong>IMMEDIATE</strong> — presentation without a queue, may cause tearing.",
              "<strong>FIFO_RELAXED</strong> — Like FIFO, but a late frame can be shown immediately."
            ),
            h("Swapchain and image views"),
            p("Set the number of images to <code>minImageCount + 1</code>, but do not exceed <code>maxImageCount</code> if it is greater than zero. Sharing mode, select EXCLUSIVE when graphicsFamily and presentFamily are the same. For different families, use CONCURRENT or plan the transfer of ownership. Finally, download the images via <code>vkGetSwapchainImagesKHR</code> and create a VkImageView for each."),
            code("C++", "swapchain and image views", `VkSwapchainCreateInfoKHR info = { VK_STRUCTURE_TYPE_SWAPCHAIN_CREATE_INFO_KHR };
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
            p("Swapchain is sensitive to window size. When the window changes, surface returns new capabilities and you create a new swapchain and pass the old one in the <code>oldSwapchain</code> field. Don't destroy old image views until the GPU finishes the frame in which it was using them."),
            tip("Keep format and extent together", "Save the selected format, colorSpace and extent in the swapchain structure. Render pass and framebuffers must use exactly the same values ​​- format crossover results in a validation error or a black screen."),
            warn("Handle VK_ERROR_OUT_OF_DATE_KHR and VK_SUBOPTIMAL_KHR. The first means that the swapchain needs to be recreated, the second means that the image is still present, but the configuration is no longer optimal. Ignoring them leads to a hang when resizing the window."),
            exercise("Swapchain in practice", "In Visual Studio, expand the project by selecting the format and presentation mode, creating a swapchain and image views. Enter the number of images and the selected present mode in the console. Resize the window and check what VkResult the presentation returns.", "Format and extent come from surface", "Image views are created for each image", "You know when a swapchain is out of date")
          ])
          ]
        },
        {
          title: "Render pass and draw",
          lessons: [
          l("v2-03", "Render pass, framebuffers and command buffers", 55, 60, "Attachments, subpass and recording the first frame.", [
            lead("Render pass describes the structure of one rendering pass: what images are attachments, how to load and save them, and in what layouts they will be used. Framebuffer associates this description with specific views."),
            p("Render pass does not draw. This is a contract based on which the controller plans work and switches image layouts. Attachment color has a swapchain-compatible format, loadOp CLEAR clears the image before subpass, and storeOp STORE leaves the result for presentation. initialLayout UNDEFINED allows the driver to ignore previous content, and finalLayout PRESENT_SRC_KHR prepares the image for submission to the swapchain."),
            h("Attachments, subpasses and dependencies"),
            p("Subpass declares which attachments it reads and writes to. For a simple triangle, one subpass with one color attachment in the COLOR_ATTACHMENT_OPTIMAL layout is enough. The external dependency specifies that the color record must be visible before the image is next used — without it, validation will report out of sync."),
            code("C++", "render pass with one color", `VkAttachmentDescription color = {};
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
            h("Framebuffers and command buffers"),
            p("Framebuffer is a combination of render pass and specific image views. You need one framebuffer for each swapchain image, because each frame may go to a different image. You record the command buffer once per frame: begin, begin render pass with the selected framebuffer, drawing commands, end render pass, end."),
            p("You create a command pool with the <code>VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT</code> flag if you want to reset individual buffers. For flight cages, a separate pool per cage is more convenient. Note that the command buffer cannot be reset or recorded while the GPU is executing it."),
            code("C++", "framebuffer and frame recording", `VkFramebufferCreateInfo fb = { VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO };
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
// bind pipeline and vkCmdDraw will appear here
vkCmdEndRenderPass(cmd);
vkEndCommandBuffer(cmd);`),
            note("Vulkan 1.3 and dynamic rendering", "Render pass is not the only way. Vulkan 1.3 promotes VK_KHR_dynamic_rendering, where instead of VkRenderPass and framebuffer you describe attachments directly in the command. The classic render pass is still a good learning model because it clearly shows the dependencies."),
            tip("One framebuffer per image", "Don't create one framebuffer and don't change the attachment in it. The number of framebuffers must match the number of swapchain images, otherwise you will use the wrong view when changing the image."),
            warn("finalLayout must match how the image is used. If a render pass ends an image in PRESENT_SRC_KHR, you cannot later read it as a texture without a layout pass. Plan your layout chain in advance."),
            exercise("First clear", "In Visual Studio, add render pass and framebuffers to all swapchain images, then record a command buffer that clears the screen with color. Submit him and present your frame. Check if the color appears steadily.", "Render pass is created without errors", "Framebuffers cover all images", "The screen is cleared with the selected color")
          ]),
          l("v2-04", "SPIR-V, graphics pipeline and first draw", 58, 60, "Shader stages, dynamic viewport and vkCmdDraw.", [
            lead("The shader in Vulkan is the SPIR-V module. The graphics pipeline collects two such modules with a full description of the rasterization state and creates an immutable object that you can bind and draw."),
            p("You compile GLSL 450 to SPIR-V via <code>glslc -fshader-stage=vert triangle.vert -o triangle.vert.spv</code>. The resulting file contains binary intermediate code with a magic header. The driver no longer sees GLSL — it sees SPIR-V and it is responsible for further compilation into GPU instructions. When you create a VkShaderModule, you pass the size in bytes and a pointer to the data read from the file."),
            h("From GLSL to SPIR-V"),
            p("The simplest triangle does not need a vertex buffer. You can derive positions from <code>gl_VertexIndex</code> and assign colors rigidly. Such a shader is a good test of the pipeline because it eliminates the entire data transfer layer and allows you to focus on stages and rasterization."),
            code("GLSL", "triangle.vert and triangle.frag", `// triangle.vert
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
            h("Graphical pipeline"),
            p("VkPipelineShaderStageCreateInfo indicates a module and an input function, typically <code>main</code>. You can leave the vertex input empty because the shader does not read the buffer. Input assembly sets TRIANGLE_LIST, rasterizer fills triangles, and multisample and color blend describe color sampling and recording. Set viewport and scissor as dynamic so as not to create a new pipeline when changing the window size."),
            p("VkPipelineLayout specifies what descriptors and push constants the shader sees. At this stage, the layout is empty, but it must exist — a pipeline without a layout is incomplete. <code>vkCreateGraphicsPipelines</code> itself can be expensive, so create pipelines at startup or in the background, never in the middle of a hot frame loop."),
            code("C++", "sketch of the graphic pipeline", `VkPipelineShaderStageCreateInfo stages[2] = {};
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
            h("First frame"),
            p("The order in the command buffer is short: bind pipeline, set dynamic viewport and scissor, call <code>vkCmdDraw(cmd, 3, 1, 0, 0)</code> inside the render pass. The first three arguments are the number of vertices, instances, and the first vertex. You handle synchronization with semaphores: imageAvailable waits for acquire, renderFinished signals the end of color writing, and fence makes sure that the CPU does not overwrite the command buffer in use."),
            code("C++", "bind, viewport and draw", `vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, pipeline);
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
            tip("Enable dynamic viewport immediately", "Pipeline with a built-in viewport must be recreated after each window size change. The dynamic states VK_DYNAMIC_STATE_VIEWPORT and VK_DYNAMIC_STATE_SCISSOR cost one call per frame and save tens of milliseconds on resize."),
            exercise("Triangle on screen", "In Visual Studio, compile both shaders via glslc, create a VkShaderModule and a graphics pipeline. Record commands with vkCmdDraw, submit with semaphores and present. Run validation and get no warnings.", "SPIR-V loads without error", "Pipeline is created for proper render pass", "The triangle is visible and stable")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: First Triangle",
      questions: [
        {
          q: "Which presentation mode guarantees no tearing and synchronization with the refresh rate?",
          options: ["FIFO", "IMMEDIATE", "MAILBOX", "FIFO_RELAXED"],
          answer: 0,
          explain: "FIFO queues images and shows them according to the monitor's refresh rate. IMMEDIATE may cause tearing, and FIFO_RELAXED allows a late frame."
        },
        {
          q: "What does VkRenderPass describe?",
          options: ["SPIR-V file format", "Number of frames on the fly", "Attachments, subpasses and dependencies of one rendering pass", "Vertex memory allocation method"],
          answer: 2,
          explain: "Render pass is a contract describing attachments, their load/store op, layouts and dependencies between subpasses."
        },
        {
          q: "What is SPIR-V?",
          options: ["A library for handling windows", "The binary shader intermediate format that the driver receives", "Compressed texture format", "Vulkan validation layer"],
          answer: 1,
          explain: "You compile GLSL to SPIR-V, and Vulkan passes this binary code to the driver, which translates it into GPU instructions."
        },
        {
          q: "What is VkFence for in the cage loop?",
          options: ["To signal that the swapchain image is ready", "To change the image layout", "For background shader compilation", "To wait for the CPU to wait until the GPU completes the command buffer"],
          answer: 3,
          explain: "Fence is synchronized by the CPU. You wait for it before re-recording the command buffer so as not to overwrite the work that the GPU is still doing."
        }
      ]
    }
  });
})();
