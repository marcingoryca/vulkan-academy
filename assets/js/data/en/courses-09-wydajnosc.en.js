/* PRISM — English course: Performance and scale (advanced) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "wydajnosc",
    title: "Performance and scale",
    subtitle: "Measure before you optimize. Then draw thousands of objects.",
    level: "Advanced",
    hours: 4,
    palette: ["#0ea5e9","#8b5cf6"],
    motif: "perf",
    icon: "zap",
    description: "Optimization without measurement is guesswork. This course gives you the tools: validation and debug utils, RenderDoc, GPU time queries, indirect drawing, and safe multithreading.",
    outcomes: [
      "You diagnose problems through validation layers and debug utils.",
      "You time GPU timestamp queries and read the capture in RenderDoc.",
      "You are planning GPU-driven rendering and recording commands from multiple threads."
    ],
    modules: [
        {
          title: "Measurement",
          lessons: [
          l("v9-01", "Validation layers, debug utils and GPU markers", 48, 60, "Object names and messages that say something.", [
            lead("Validation is the compiler of your API usage. It doesn't check if the image looks good, but it catches incompatible formats, bad access masks, missing barriers and leaks — before they turn into a random black screen."),
            h("Enable validation from day one"),
            p("The <code>VK_LAYER_KHRONOS_validation</code> layer ships with the Vulkan SDK. You enable it when creating <code>VkInstance</code>, providing the layer name and extension <code>VK_EXT_debug_utils</code>. Just turning on the layer is not enough to see the messages in the console — you also need a messenger with a callback function."),
            list(
              "<strong>Error</strong> — specification violation, e.g. wrong image layout when reading.",
              "<strong>Warning</strong> — suspicious but legal use, e.g. suboptimal format.",
              "<strong>Performance</strong> — bandwidth and timing suggestions.",
              "<strong>Verbose</strong> — Details, usually disabled outside of debugging."
            ),
            code("C++", "instance with validation and messenger", `const char* layers[] = { "VK_LAYER_KHRONOS_validation" };
const char* extensions[] = { VK_EXT_DEBUG_UTILS_EXTENSION_NAME };

VkInstanceCreateInfo ci = {};
ci.sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO;
ci.enabledLayerCount = 1;
ci.ppEnabledLayerNames = layers;
ci.enabledExtensionCount = 1;
ci.ppEnabledExtensionNames = extensions;

VkDebugUtilsMessengerCreateInfoEXT dbg = {};
dbg.sType = VK_STRUCTURE_TYPE_DEBUG_UTILS_MESSENGER_CREATE_INFO_EXT;
dbg.messageSeverity = VK_DEBUG_UTILS_MESSAGE_SEVERITY_WARNING_BIT_EXT
                    | VK_DEBUG_UTILS_MESSAGE_SEVERITY_ERROR_BIT_EXT;
dbg.messageType = VK_DEBUG_UTILS_MESSAGE_TYPE_GENERAL_BIT_EXT
                | VK_DEBUG_UTILS_MESSAGE_TYPE_VALIDATION_BIT_EXT
                | VK_DEBUG_UTILS_MESSAGE_TYPE_PERFORMANCE_BIT_EXT;
dbg.pfnUserCallback = debugCallback;
ci.pNext = &dbg;`),
            h("Object names and tags"),
            p("Anonymous handles in the message are half the problem. Name your device, queues, images and pipelines with <code>vkSetDebugUtilsObjectNameEXT</code>. Then the validation writes \"shadowMap\" instead of a random number, and RenderDoc shows a clear list of resources."),
            p("To mark the scope of work in the command buffer, use the labels: <code>vkCmdBeginDebugUtilsLabelEXT</code> and <code>vkCmdEndDebugUtilsLabelEXT</code>. Capture in RenderDoc and profilers will then show the \"GBuffer\", \"Lighting\" and \"Post\" sections, not one big frame. This is the cheapest optimization you can make to your debugging process."),
            code("C++", "object name and scope label", `VkDebugUtilsObjectNameInfoEXT nameInfo = {};
nameInfo.sType = VK_STRUCTURE_TYPE_DEBUG_UTILS_OBJECT_NAME_INFO_EXT;
nameInfo.objectType = VK_OBJECT_TYPE_IMAGE;
nameInfo.objectHandle = (uint64_t)shadowImage;
nameInfo.pObjectName = "shadowMap";
vkSetDebugUtilsObjectNameEXT(device, &nameInfo);

VkDebugUtilsLabelEXT label = {};
label.sType = VK_STRUCTURE_TYPE_DEBUG_UTILS_LABEL_EXT;
label.pLabelName = "GBuffer";
label.color[0] = 0.4f;
label.color[1] = 0.8f;
label.color[2] = 1.0f;
label.color[3] = 1.0f;
vkCmdBeginDebugUtilsLabelEXT(cmd, &label);
// ... rysowanie geometrii ...
vkCmdEndDebugUtilsLabelEXT(cmd);`),
            tip("Read VUID", "Each validation message has an ID, e.g. VUID-vkCmdDraw-None-08600. Type it into the documentation search — the description tells you exactly which condition was broken."),
            warn("Validation is slow and should not work in a production build. Enable it with a compilation flag or environment variable, but leave the ability to quickly run with it in the code."),
            exercise("Clear debug", "Add messenger, name your five most important assets, and label three sections of the frame. Run the scene and check that the messages point to names instead of handles.", "Messenger receives messages", "Resources have names", "Labels are visible in RenderDoc")
          ]),
          l("v9-02", "RenderDoc and GPU profiling", 52, 60, "Capture, timestamp queries and requests.", [
            lead("RenderDoc shows the frame as a list of events and allows you to access each draw call: see shaders, inputs, outputs and pipeline status. This is the first tool you reach for when the image is bad and the validation is silent."),
            h("An interception that adds something"),
            p("Capture at the moment that represents the problem. A frame with an empty stage will show nothing. Instead of clicking on the entire frame, start with the question: does the geometry go into the pipeline or does it only break down in lighting? RenderDoc answers this in just a few clicks."),
            steps(
              "Open capture and find the draw call corresponding to the problematic object.",
              "Check mesh viewer — whether vertices and indexes are correct.",
              "View shader inputs: buffers, textures and uniforms.",
              "Look in the output of the stage to see where the value stops making sense.",
              "Compare the number of draw calls and resource size to the frame budget."
            ),
            h("Timestamp queries"),
            p("RenderDoc tells you what's going on, but not how much it costs. For GPU timing, use <code>VK_QUERY_TYPE_TIMESTAMP</code>. You create a query pool, reset it at the beginning of the command buffer and write the tags in the selected places. You read the result asynchronously, a few frames later, so as not to stop the GPU."),
            code("C++", "GPU section timing", `VkQueryPoolCreateInfo qp = {};
qp.sType = VK_STRUCTURE_TYPE_QUERY_POOL_CREATE_INFO;
qp.queryType = VK_QUERY_TYPE_TIMESTAMP;
qp.queryCount = 2;
vkCreateQueryPool(device, &qp, nullptr, &queryPool);

vkCmdResetQueryPool(cmd, queryPool, 0, 2);
vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, queryPool, 0);
// ... rendering ...
vkCmdWriteTimestamp(cmd, VK_PIPELINE_STAGE_BOTTOM_OF_PIPE_BIT, queryPool, 1);

// after execution, a few frames later:
uint64_t stamps[2] = {};
vkGetQueryPoolResults(device, queryPool, 0, 2,
  sizeof(stamps), stamps, sizeof(uint64_t),
  VK_QUERY_RESULT_64_BIT | VK_QUERY_RESULT_WITH_AVAILABILITY_BIT);

float period = physicalDeviceProperties.limits.timestampPeriod;
double ms = (stamps[1] - stamps[0]) * period / 1.0e6;`),
            p("Timestamp measures the time between pipeline stages, not CPU time. If the result is zero, the markers hit places that haven't been done yet, or you're reading them too early. Check the availability flag instead of waiting for the result, because waiting distorts the measurement."),
            tip("Measure sections, not the entire frame", "One timestamp at the start and end of the frame doesn't say much. Place markers around G-buffer, lighting and post-processing. Only the difference between them indicates what really dominates."),
            warn("Don't compare times between different GPUs without context. timestampPeriod varies and the driver may change the frequency. You are interested in a section's percentage and trend, not a single number."),
            exercise("Frame profile", "Do a capture in RenderDoc and find the most expensive draw call. Add timestamp queries around the three sections. Record the results in a table and indicate the section you will optimize first.", "Capture contains the entire frame", "Three sections are timed", "The application indicates a specific stage")
          ])
          ]
        },
        {
          title: "Optimization",
          lessons: [
          l("v9-03", "GPU-driven: indirect draw and culling", 56, 60, "VkDrawIndexedIndirectCommand and compute culling.", [
            lead("Draw call is a cost on the CPU side: preparing arguments, validating and sending the command. With thousands of objects, this sum begins to dominate. Indirect drawing transfers some of the decision-making to the GPU and allows you to send multiple objects with one command."),
            h("Arguments in device memory"),
            p("With draw indirect, the arguments lie in the buffer, not in the function call. The <code>VkDrawIndexedIndirectCommand</code> structure contains the number of indexes, the number of instances, the first index, the vertex offset, and the first instance. The buffer must have usage <code>VK_BUFFER_USAGE_INDIRECT_BUFFER_BIT</code> and preferably be in the device's memory so that compute can save it."),
            code("C++", "structure and indirect call", `struct DrawCommand {
  uint32_t indexCount;
  uint32_t instanceCount;
  uint32_t firstIndex;
  int32_t  vertexOffset;
  uint32_t firstInstance;
};

vkCmdBindIndexBuffer(cmd, indexBuffer, 0, VK_INDEX_TYPE_UINT32);
vkCmdBindVertexBuffers(cmd, 0, 1, &vertexBuffer, offsets);

vkCmdDrawIndexedIndirect(cmd, commandBuffer,
  0, drawCount, sizeof(DrawCommand));

// version with counter saved by GPU:
vkCmdDrawIndexedIndirectCount(cmd, commandBuffer, 0,
  countBuffer, 0, maxDrawCount, sizeof(DrawCommand));`),
            h("Culling on GPU"),
            p("Given instance matrices and frustum planes, the compute shader can discard objects outside the frame and save only visible commands. The counter goes to a separate buffer and is incremented atomically. Then all you need is one barrier and one call to <code>vkCmdDrawIndexedIndirectCount</code>. The CPU does not know the number of objects — it only knows its upper limit."),
            p("Attention to detail that costs days. Enable features <code>multiDrawIndirect</code> and <code>drawIndirectCount</code> if you use a counter. Remember about the barrier between writing commands in compute and the <code>DRAW_INDIRECT</code> step. And don't assume that the order of objects in the buffer is stable — sort by pipeline and material before grouping them."),
            code("GLSL", "compute: culling and writing commands", `#version 450

layout(local_size_x = 64) in;

struct Instance {
  mat4 model;
  vec4 boundingSphere;
  uint indexCount;
  uint firstIndex;
  int  vertexOffset;
};

layout(std430, binding = 0) readonly buffer Instances { Instance instances[]; };
layout(std430, binding = 1) writeonly buffer Commands { uint commands[]; };
layout(std430, binding = 2) buffer Counter { uint drawCount; };

layout(push_constant) uniform Push {
  vec4 frustum[6];
} pc;

bool visible(vec4 sphere, vec4 plane) {
  return dot(plane.xyz, sphere.xyz) + plane.w > -sphere.w;
}

void main() {
  uint i = gl_GlobalInvocationID.x;
  if (i >= instances.length()) return;

  Instance inst = instances[i];
  for (int p = 0; p < 6; ++p) {
    if (!visible(inst.boundingSphere, pc.frustum[p])) return;
  }

  uint slot = atomicAdd(drawCount, 1u);
  uint base = slot * 5u;
  commands[base + 0] = inst.indexCount;
  commands[base + 1] = 1u;
  commands[base + 2] = inst.firstIndex;
  commands[base + 3] = uint(inst.vertexOffset);
  commands[base + 4] = i;
}`),
            tip("Leave CPU mode", "Keep non-indirect drawing path as reference. When the image differs, you switch to it and you immediately know whether the problem is in the culling, in the argument, or in the instance data."),
            warn("The barrier must cover both the command buffer and the counter. Bypassing the counter results in the effect of the last frame or drawing zero objects, depending on the driver."),
            exercise("Indirect in Visual Studio", "Move scene drawing to indirect command buffer. Add compute culling on the surrounding sphere and a counter. Compare the image and number of draw calls with the CPU version.", "Feature indirect are enabled", "Culling writes down the correct commands", "The image matches the reference")
          ]),
          l("v9-04", "Multithreading and command buffer pools", 54, 60, "Command pool per thread and safe fronts.", [
            lead("Recording command buffers is expensive, but parallelizes great. The key limitation is one: <code>VkCommandPool</code> is not thread-safe. One thread, one pool — this is a rule to which there are no exceptions."),
            h("Pools and secondary buffers"),
            p("If several threads record commands in parallel, each should have its own pool with the <code>VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT</code> flag so that it can reset individual buffers without resetting the entire pool. You create pools with the index of the queue family to which the commands will go. Secondary command buffers allow you to record parts of a frame independently and then merge them into the main buffer via <code>vkCmdExecuteCommands</code>."),
            code("C++", "pool and secondary command buffer", `VkCommandPoolCreateInfo pci = {};
pci.sType = VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO;
pci.flags = VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT
          | VK_COMMAND_POOL_CREATE_TRANSIENT_BIT;
pci.queueFamilyIndex = graphicsFamily;
vkCreateCommandPool(device, &pci, nullptr, &threadPool);

VkCommandBufferInheritanceInfo inherit = {};
inherit.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_INHERITANCE_INFO;
inherit.renderPass = renderPass;
inherit.framebuffer = framebuffer;

VkCommandBufferBeginInfo bi = {};
bi.sType = VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO;
bi.flags = VK_COMMAND_BUFFER_USAGE_ONE_TIME_SUBMIT_BIT
         | VK_COMMAND_BUFFER_USAGE_RENDER_PASS_CONTINUE_BIT;
bi.pInheritanceInfo = &inherit;

vkBeginCommandBuffer(secondary, &bi);
// ... recording part of a frame ...
vkEndCommandBuffer(secondary);`),
            h("Order and fronts"),
            p("After recording the buffers on the worker threads, you need to arrange them in a deterministic order and send them from a single thread. The order of writing to the result list determines the drawing order, so it cannot depend on which thread finishes first. The simplest way is: each thread writes to its own index range, and we merge them after the entire wave is completed."),
            p("For synchronizing the CPU with the GPU in a multi-threaded scenario, timeline semaphores are convenient. Instead of multiple binary semaphores, you have one object with a counter. <code>vkWaitSemaphores</code> waits for a value and <code>vkSignalSemaphore</code> picks it up. This allows the thread to wait for a specific frame without blocking the others."),
            code("C++", "semaphore timeline", `VkSemaphoreTypeCreateInfo tci = {};
tci.sType = VK_STRUCTURE_TYPE_SEMAPHORE_TYPE_CREATE_INFO;
tci.semaphoreType = VK_SEMAPHORE_TYPE_TIMELINE;
tci.initialValue = 0;

VkSemaphoreCreateInfo sci = {};
sci.sType = VK_STRUCTURE_TYPE_SEMAPHORE_CREATE_INFO;
sci.pNext = &tci;
vkCreateSemaphore(device, &sci, nullptr, &timeline);

VkSemaphoreSubmitInfo signal = {};
signal.sType = VK_STRUCTURE_TYPE_SEMAPHORE_SUBMIT_INFO;
signal.semaphore = timeline;
signal.value = frameIndex + 1;
signal.stageMask = VK_PIPELINE_STAGE_ALL_COMMANDS_BIT;

VkSemaphoreWaitInfo wait = {};
wait.sType = VK_STRUCTURE_TYPE_SEMAPHORE_WAIT_INFO;
wait.semaphoreCount = 1;
wait.pSemaphores = &timeline;
wait.pValues = &targetValue;
vkWaitSemaphores(device, &wait, UINT64_MAX);`),
            tip("Measure recording overhead", "Before adding threads, measure the recording time of one buffer. If it's a few percent of a frame, parallelism may cause more problems than gain. Use the scale where it hurts."),
            warn("Do not share a single pool of command buffers among threads without their own synchronization. The driver does not protect you from the race, and symptoms can be rare and confusing."),
            exercise("Parallel recording", "Divide the scene into four parts and record each in a separate thread with its own pool. Merge buffers in a fixed order and compare the image and recording time with the single-threaded version.", "Each thread has its own pool", "Merge order is fixed", "Image identical to the reference")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: Performance and Scale",
      questions: [
        {
          q: "What does the VK_LAYER_KHRONOS_validation layer do?",
          options: ["Compresses shaders into SPIR-V", "Increases the frame rate", "Validates API usage and reports specification violations", "Replaces the graphics driver"],
          answer: 2,
          explain: "Validation doesn't render for you — it detects API usage errors, often with a VUID."
        },
        {
          q: "What are timestamp queries used for?",
          options: ["To measure the time it takes to complete work on the GPU between points", "For writing frames to a file", "For counting draw calls on CPU", "For GLSL compilation"],
          answer: 0,
          explain: "Timestamp records the GPU clock value at a given stage. The time difference gives the section time."
        },
        {
          q: "What does VkDrawIndexedIndirectCommand contain?",
          options: ["Transform matrix only", "Texture handle only", "List of descriptors", "Draw parameters: number of indexes, instances, first index, offset and first instance"],
          answer: 3,
          explain: "This is the argument structure for indirect drawing, read by the GPU from the buffer."
        },
        {
          q: "How to safely record command buffers from multiple threads?",
          options: ["A shared pool with no locks", "A separate pool of command buffers for each thread", "Validation disabled", "One buffer without reset"],
          answer: 1,
          explain: "VkCommandPool is not thread safe. Dividing pools into threads removes the race condition."
        }
      ]
    }
  });
})();
