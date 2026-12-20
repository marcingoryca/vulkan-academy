/* PRISM — English course: Descriptors and pipeline layout (advanced) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "deskryptory",
    title: "Descriptors and pipeline layout",
    subtitle: "Binding model, push constants and barrier-free scale.",
    level: "Advanced",
    hours: 3,
    palette: ["#6366f1","#ec4899"],
    motif: "bindings",
    icon: "grid",
    description: "Descriptors are the contract between shaders and resources. This course shows you how to design layouts, update sets, push small data through push constants, and prepare a larger-scale renderer.",
    outcomes: [
      "You design descriptor set layout, pools and updates without type collisions.",
      "You use push constants and dynamic uniform buffers with correct alignment.",
      "You understand bindless, descriptor indexing and the role of pipeline layout and cache."
    ],
    modules: [
        {
          title: "Binding model",
          lessons: [
          l("v7-01", "Descriptor set layout, pool and update", 52, 60, "Bindings, cardinalities and set allocation.", [
            lead("Shader doesn't see \"C++ objects\". Sees bindings described in a descriptor arrangement. If the layout, pool and descriptor record don't all say the same thing, validation will quickly catch this and the renderer will become brittle."),
            p("The descriptor set layout describes what the shader expects: binding number, descriptor type, number of elements, and stages in which it will be used. Pool is a memory store for descriptors, and descriptor set is a specific set of resource pointers consistent with the layout."),
            h("System elements"),
            list(
              "<strong>binding</strong> — number visible in GLSL, e.g. `layout(set = 0, binding = 1)`.",
              "<strong>descriptorType</strong> — e.g. `VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER` or `VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER`.",
              "<strong>descriptorCount</strong> — Usually 1, but can be an array.",
              "<strong>stageFlags</strong> — Which shader stages read this resource."
            ),
            code("C++", "layout, pool and update", `VkDescriptorSetLayoutBinding ubo{};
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
            code("C++", "allocation and storage", `VkDescriptorPoolSize sizes[2]{};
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
            warn("The pot has hard limits. If you allocate more descriptors or sets than you declared, you will get an allocation error. Plan sizes based on the actual number of materials and frames."),
            tip("Group by change frequency", "Set 0 can hold data per frame, set 1 per material, set 2 per object. This way you don't have to update everything with every draw call."),
            exercise("First set of descriptors", "Build a layout with UBO and texture, create a pool and one descriptor set. Plug them into the command buffer recording and check in validation whether the binding types match the shader.", "The layout corresponds to GLSL", "Pool has sufficient limits", "vkCmdBindDescriptorSets uses the correct layout")
          ]),
          l("v7-02", "Push constants and dynamic uniform buffers", 50, 60, "Little data on draw and alignment offsets.", [
            lead("Not everything requires a separate descriptor updated every frame. Small, frequently changed data is best passed through push constants or dynamic offsets in the uniform buffer."),
            p("Push constants are a small block of data written directly to the command buffer. The size limit depends on the GPU, but the specification guarantees a minimum of 128 bytes. This is the perfect place for an object index, a 4x4 matrix or a few material parameters."),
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
            h("Dynamic uniform buffers"),
            p("Dynamic UBO allows you to use one descriptor and specify an offset at the bind. You can hold multiple object data in one large buffer, but each offset must meet `minUniformBufferOffsetAlignment` of `VkPhysicalDeviceLimits`."),
            code("C++", "dynamic offset", `VkDescriptorSetLayoutBinding dyn{};
dyn.binding = 0;
dyn.descriptorType = VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER_DYNAMIC;
dyn.descriptorCount = 1;
dyn.stageFlags = VK_SHADER_STAGE_VERTEX_BIT;

uint32_t dynamicOffset = objectIndex * alignedUboSize;
vkCmdBindDescriptorSets(cmd, VK_PIPELINE_BIND_POINT_GRAPHICS,
    pipelineLayout, 0, 1, &set, 1, &dynamicOffset);`),
            list(
              "Push constants are fast but small — check `maxPushConstantsSize`.",
              "Dynamic UBO limits the number of descriptors, but requires manual alignment.",
              "For large data per object, storage buffer is better."
            ),
            warn("The most common mistake with dynamic UBOs is ignoring alignment. On one GPU it will \"pass\" and on another you will get incorrect data or a validation error."),
            exercise("Data per object", "Place transformations of several objects in one buffer and select them with dynamic offset. In Visual Studio, add an assertion that the offset is a multiple of the required alignment.", "You calculate alignedUboSize", "Draw calls use different offsets", "No validation errors for dynamic offset")
          ])
          ]
        },
        {
          title: "Scale",
          lessons: [
          l("v7-03", "Bindless, descriptor indexing and update after bind", 56, 60, "Descriptor tables and textures without rebinding.", [
            lead("The classic \"one material — one bind\" model does not scale well with thousands of objects. Bindless and descriptor indexing allow you to hold large arrays of resources and select them by index from scene data."),
            p("Descriptor indexing is a set of Vulkan 1.2 core functions (partially extended previously as `VK_EXT_descriptor_indexing`). It allows, among others, partially linked descriptors, arrays with a variable number of elements and updates after binding the set. In practice, this means less descriptor rebuilding."),
            h("What does bindless give you?"),
            list(
              "Large texture array available under indexes.",
              "Fewer descriptor changes between draw calls.",
              "Easier GPU-driven rendering and multi-material scenes.",
              "Greater responsibility for the correctness of indexes and resource lives."
            ),
            code("GLSL", "texture array", `#version 450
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
            code("C++", "update after bind flags", `VkDescriptorBindingFlags flags =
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
            note("Check support in `VkPhysicalDeviceDeviceDescriptorIndexingFeatures` before use. Just because the code compiles doesn't mean the device provides all the flags."),
            warn("Bindless does not relieve you of resource lifecycle management. If the shader reads the index to the freed texture, the error will be difficult to catch. Keep an explicit slot and generation system."),
            exercise("Texture table", "Enable descriptor indexing, create an array of textures and select one of them via push constant. Test at least two different textures without rebinding a new set.", "You check feature descriptor indexing", "The shader uses nonuniformEXT", "Changing the index selects a different texture")
          ]),
          l("v7-04", "Pipeline layout, compatibility and cache", 48, 60, "Shader and cache pipeline contracts.", [
            lead("Pipeline layout is a signature of the entire drawing stage: what descriptors and push constants are visible. The errors here are subtle, because the pipeline can be created correctly and then the binds do not match the renderer's assumptions."),
            p("A pipeline layout can share the same `VkDescriptorSetLayout` between multiple pipelines. This is important for compatibility: if two pipelines use compatible layouts for a given set, you can leave the set bound and change the pipeline without rebinding."),
            h("Layout compatibility"),
            list(
              "Compatibility applies to the set layout, not to the `VkPipelineLayout` object itself.",
              "The same set layout in the same position usually results in compatibility.",
              "Push constants must be consistent with the scope the shader uses.",
              "Don't accidentally mix up different set orders — it spoils the reuse."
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
// ... remaining fields ...

VkPipeline pipeline = VK_NULL_HANDLE;
vkCreateGraphicsPipelines(device, cache, 1, &pipeInfo, nullptr, &pipeline);

size_t size = 0;
vkGetPipelineCacheData(device, cache, &size, nullptr);
std::vector<uint8_t> data(size);
vkGetPipelineCacheData(device, cache, &size, data.data());`),
            p("`VkPipelineCache` speeds up pipeline creation, but is not portable between different drivers or devices. Treat it as a local cache, versioned with GPU data. Load a blob on startup, save a new one on shutdown."),
            tip("Version cache", "Write down the driver ID, application version, and data format next to the blob. When something changes, just discard the old cache."),
            warn("Pipeline caching does not solve the problem of too many pipelines. It is still worth limiting variants, grouping states and planning layouts so that they can be shared."),
            exercise("Cache and layout", "Add `VkPipelineCache` to create the graphics pipeline. Save the blob to disk after the first run and load it the next time. Measure the start time of the pipeline creation path in Visual Studio.", "Cache is created and destroyed correctly", "The blob is written to disk", "The second start uses initialData")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: descriptors and pipeline layout",
      questions: [
        {
          q: "What happens when the descriptor pool is too small?",
          options: ["Vulkan automatically increases the pool at no additional cost.", "Descriptor allocation fails when the declared limits are exhausted.", "Shader automatically switches to push constants.", "Pool turns into storage buffer."],
          answer: 1,
          explain: "Descriptor pool has fixed limits on types and number of sets; once they are exhausted, the allocation will fail."
        },
        {
          q: "What feature best describes push constants?",
          options: ["These are intended for large texture arrays.", "This is a small block of data passed directly when recording the command buffer.", "Require a separate VkDescriptorPool.", "They only work in compute shaders."],
          answer: 1,
          explain: "Push constants are used to quickly transfer small data and do not use a descriptor pool."
        },
        {
          q: "Why does bindless use descriptor indexing?",
          options: ["To force one fixed image for all draw calls.", "To support larger, flexible arrays of descriptors, e.g. index-selected textures.", "To disable memory validation.", "To replace pipeline layout."],
          answer: 1,
          explain: "Descriptor indexing enables, among others, large descriptor tables and updates after the bind, which is the basis of bindless."
        },
        {
          q: "What are the benefits of pipeline layout compatibility?",
          options: ["Possibility to reuse bound descriptors when changing the pipeline, if the set layout is compatible.", "Automatic shader generation.", "Guarantee that the pipeline cache will work on every GPU.", "Possibility to skip the render pass."],
          answer: 0,
          explain: "Compatible set layout allows maintaining descriptor binds between compatible pipelines."
        }
      ]
    }
  });
})();
