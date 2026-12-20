/* PRISM — English course: Synchronization and frames (advanced) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "synchronizacja",
    title: "Synchronization and frames",
    subtitle: "Semaphores, fences and barriers — no random jams.",
    level: "Intermediate+",
    hours: 3,
    palette: ["#06b6d4","#6366f1"],
    motif: "frames",
    icon: "refresh",
    description: "Synchronization is where Vulkan stops taking the guesswork out of it. This course shows you how to safely drive frames in flight, use barriers, transfer resources between queues, and handle window resize.",
    outcomes: [
      "You synchronize several frames on the fly without racing for resources.",
      "You select barriers, layouts, stage and access masks for real work.",
      "You support resize, minification and transfer between queues without data loss."
    ],
    modules: [
        {
          title: "Frames in flight",
          lessons: [
          l("v6-01", "Frames in flight, semaphores and fences", 56, 60, "Two-three sets of resources and no swapchain race.", [
            lead("The GPU works asynchronously. If the CPU records another frame before the previous one has finished using the buffers, you will get random errors, stutters, or corrupted images. The frames in flight pattern structures this race."),
            p("In practice you keep two or three sets of data per frame: command buffer, uniform buffer, dynamic descriptors and synchronization primitives. Each frame uses only its own set, so the CPU can prepare frame N+1 while the GPU is executing frame N."),
            h("Semaphore and fence — different tasks"),
            list(
              "<strong>VkSemaphore</strong> synchronizes work on the GPU: \"wait until the image is available\" or \"wait until the rendering is finished\".",
              "<strong>VkFence</strong> synchronizes CPU with GPU: CPU waits for GPU to finish a frame.",
              "The semaphore has no value readable on the CPU side. The Fence has a signaled/unsignaled state and can be queried."
            ),
            code("C++", "per frame synchronization objects", `struct FrameData {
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
fenceInfo.flags = VK_FENCE_CREATE_SIGNALED_BIT; // the first frame does not wait forever

for (auto& f : frames) {
    vkCreateSemaphore(device, &semInfo, nullptr, &f.imageAvailable);
    vkCreateSemaphore(device, &semInfo, nullptr, &f.renderFinished);
    vkCreateFence(device, &fenceInfo, nullptr, &f.inFlight);
}`),
            h("Frame loop"),
            steps(
              "Wait for the fence of the current frame and reset it.",
              "Fetch an image from the swapchain by signaling the imageAvailable semaphore.",
              "Record the command buffer and send it to the queue.",
              "Submit waits for imageAvailable and signals renderFinished and fence.",
              "Present is waiting for renderFinished."
            ),
            code("C++", "submit and present", `vkWaitForFences(device, 1, &frame.inFlight, VK_TRUE, UINT64_MAX);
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
            warn("Waiting for the semaphore on the CPU side is a bad idea because the CPU doesn't see it. Use a fence to stop the CPU. Use semaphores or barriers to order GPU work."),
            tip("Start with two frames", "Two frames in flight are easy to debug. Three can hide an input lag problem, but first make sure the timing is correct."),
            exercise("Frames in flight", "Add a FrameData array to your renderer and switch the frame index every iteration of the loop. Check in Visual Studio if the validation layers do not report command buffer usage during execution when resize and close the application.", "Each cage has its own fence and semaphores", "The CPU waits only for the current frame", "Validation does not report gambling")
          ]),
          l("v6-02", "Barriers, layouts and memory access", 52, 60, "Pipeline barrier without copying from the tutorial.", [
            lead("The barrier tells the driver and GPU what access to the resource was previously, what it will be later, and when the transition needs to be made. A bad barrier gives a black image, flickering or \"running on my GPU\"."),
            p("In Vulkan 1.3 you will still most often encounter the classic `vkCmdPipelineBarrier`. Four elements are important: where the work goes from and to (`srcStageMask`, `dstStageMask`), what access was and will be (`srcAccessMask`, `dstAccessMask`) and the image layout, if it concerns `VkImage`."),
            h("Most common case: presentation for rendering"),
            p("The swapchain image usually comes in an undefined or present layout, and must be in `VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL` before storing the color. After rendering, it goes to `VK_IMAGE_LAYOUT_PRESENT_SRC_KHR`. These transitions are not a formality — they are a memory and cache contract."),
            code("C++", "image layout barrier", `VkImageMemoryBarrier barrier{};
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
            h("How to choose masks"),
            list(
              "Stage tells you<em>when</em> in the pipeline you perform an operation.",
              "Access tells you<em>what</em> type of memory access is needed.",
              "Layout tells<em>how</em> the image is interpreted by the hardware.",
              "Masks that are too wide are safer, but may cost performance."
            ),
            note("If you are using dynamic rendering with Vulkan 1.3, you still need layout barriers. Render pass doesn't automagically do this for you outside of its own scope."),
            warn("Do not mindlessly use `VK_PIPELINE_STAGE_ALL_COMMANDS_BIT` and `VK_ACCESS_MEMORY_READ_BIT | VK_ACCESS_MEMORY_WRITE_BIT` everywhere. This masks the error, but kills the point of explicit synchronization and makes profiling more difficult."),
            exercise("Sentient barrier", "On a piece of paper, write down three states for one image: after acquire, during color recording, before present. Then implement two barriers and check if the validation layers accept stage/access masks.", "You are now taken to COLOR_ATTACHMENT_OPTIMAL", "You are now taken to PRESENT_SRC_KHR", "Access masks correspond to operations")
          ])
          ]
        },
        {
          title: "Queues and window",
          lessons: [
          l("v6-03", "Queues, transfer and ownership", 50, 60, "Shared queues and transfer of resource ownership.", [
            lead("Not every GPU has a separate transfer queue, and even if it does, using it requires conscious transfer of ownership. This topic looks academic until you see a corrupted texture after an asynchronous upload."),
            p("Queue family is a group of queues with specific capabilities: graphics, compute, transfer, sparse. Sometimes the same family runs everything. Then it's easiest to do the work on one queue. A separate transfer queue makes sense when you really reduce the load on the graphics and can synchronize the result."),
            h("Two sharing modes"),
            list(
              "<strong>VK_SHARING_MODE_EXCLUSIVE</strong> — the resource belongs to one family at a time; the transfer requires a barrier ownership transfer.",
              "<strong>VK_SHARING_MODE_CONCURRENT</strong> — several families can use a resource without transferring ownership, but the driver may use a more expensive access mode.",
              "For simple projects, exclusive on one family is the most readable."
            ),
            code("C++", "ownership transfer barrier", `VkBufferMemoryBarrier transfer{};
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
            p("Notice a couple of barriers. The release operation itself does nothing if the graphics queue does not execute the corresponding acquire. Both sides must describe the same resource scope and the same queue families."),
            tip("One round first", "If you are just building a renderer, upload to the graphics queue. Turn on separate transfer when you already have working measurements and you know that copying blocks a frame."),
            warn("Incorrect ownership transfer may only manifest itself under load. Test the transfer path on larger resources and with validation layers enabled."),
            exercise("Transfer path", "Check in your code how many queue families your GPU has. Implement variant A: everything on graphics. Implement option B: staging upload to transfer if there is a separate family. Compare complexity.", "You print the indexes of queue families", "Option A works correctly", "Option B has a release/acquire pair")
          ]),
          l("v6-04", "Resize, minimize and clean", 46, 60, "OUT_OF_DATE, zero size and shred order.", [
            lead("Swapchain doesn't last forever. Changing the window size, display mode or minimization can invalidate the entire presentation path. The production renderer must treat this as a normal scenario."),
            p("After `vkAcquireNextImageKHR` and `vkQueuePresentKHR` you may get `VK_ERROR_OUT_OF_DATE_KHR` or `VK_SUBOPTIMAL_KHR`. The first means that the swapchain needs to be recreated. The second one often allows you to present the frame, but it is still worth planning the playback."),
            h("Safe resize"),
            steps(
              "Detect resizing or OUT_OF_DATE/SUBOPTIMAL result.",
              "Wait for `vkDeviceWaitIdle` or all frame fences.",
              "Destroy framebuffers, image views, old size-sensitive pipelines and swapchains.",
              "Create a new swapchain, image views, depth buffer and framebuffers.",
              "Update viewport, scissor and aspect-dependent data."
            ),
            code("C++", "recreating the swapchain", `VkResult result = vkQueuePresentKHR(presentQueue, &present);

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
            p("Minimization on Windows often results in a size of 0×0. In this state, do not create the swapchain. Wait for the window event and only after the size returns restore the resources. This eliminates the error loop with a minimized application."),
            warn("Never destroy a swapchain while the GPU can still use its images. `vkDeviceWaitIdle` is simple and safe to learn. You can optimize your synchronization later, but only once you understand the full asset lifecycle."),
            tip("Clean in one function", "Hold the `createSwapchain` / `cleanupSwapchain` pair. Each size-dependent resource should have a single, obvious place to create and destroy."),
            exercise("Resize under control", "Add support for window minimization and resizing in Visual Studio. Drag the window, minimize it and return to the desktop. The renderer must not crash or generate validation errors.", "OUT_OF_DATE is supported", "Size 0×0 does not create a swapchain", "After resize, the image has the correct proportions")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: Timing and Frames",
      questions: [
        {
          q: "How does VkSemaphore differ from VkFence in a typical rendering loop?",
          options: ["VkFence is only for textures and VkSemaphore is only for buffers.", "VkSemaphore synchronizes GPU-to-GPU operation, and VkFence allows the CPU to wait for the GPU.", "Both objects are identical, but VkFence works faster.", "VkSemaphore is read by the CPU via vkGetSemaphoreCounterValue in each backend."],
          answer: 1,
          explain: "The semaphore organizes the dependencies between GPU operations, while the fence signals the end of the work to the CPU."
        },
        {
          q: "What does the srcStageMask and dstStageMask pair describe in a barrier?",
          options: ["Pixel format before and after rendering.", "Which pipeline stages should be ordered before and after the barrier.", "Names of shaders used in the pipeline.", "The size of the staging buffer."],
          answer: 1,
          explain: "Stage masks define the points in the pipeline between which synchronization should occur."
        },
        {
          q: "When is queue ownership transfer needed?",
          options: ["Whenever you use one VkDevice.", "When a resource in exclusive mode is to be used by another queue family.", "Only when creating VkInstance.", "Only when using push constants."],
          answer: 1,
          explain: "Transfer ownership is needed when an exclusive resource moves between different queue families."
        },
        {
          q: "How to safely respond to VK_ERROR_OUT_OF_DATE_KHR after a presentation?",
          options: ["Ignore the error and continue drawing to the old swapchain.", "Destroy the VkDevice and recreate it every frame.", "Wait for a safe moment, recreate the swapchain and dependent resources.", "Disable validation layers to hide the message."],
          answer: 2,
          explain: "OUT_OF_DATE_KHR means the swapchain is out of date; it needs to be recreated after making sure the GPU is not using old resources."
        }
      ]
    }
  });
})();
