/* PRISM — English course: Textures and materials (core) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "tekstury",
    title: "Textures and materials",
    subtitle: "From PNG to sampler, mipmaps and PBR material.",
    level: "Intermediate",
    hours: 4,
    palette: ["#8b5cf6","#ec4899"],
    motif: "texture",
    icon: "image",
    description: "Loading textures, mipmap generation, sampler, descriptor sets and linear space. The course takes you from the first byte in the file to complete material that responds correctly to light.",
    outcomes: [
      "You upload the texture via staging image and layout transitions.",
      "You configure the sampler, mipmaps and anisotropy.",
      "You connect textures via descriptor set and build PBR material."
    ],
    modules: [
        {
          title: "Textures",
          lessons: [
          l("v4-01", "Loading textures and mipmaps", 54, 60, "Decoding, staging, vkCmdBlitImage and full mipmap chain.", [
            lead("A texture in Vulkan is not a file pinned to the material, but a VkImage with the device memory, a VkImageView describing the interpretation and a VkSampler deciding on filtering. Before the shader reads the first pixel, you need to decode the data, send it through staging, pass layouts, and build a mipmap chain. Each of these steps has its own pitfalls and each leaves a trace in the validation."),
            h("Format, usage and number of levels"),
            p("Start by decoding PNG to RGBA8. In a small project, stb_image is enough, in a larger project you will use libpng or your own loader with cache. Choose the target format consciously: <code>VK_FORMAT_R8G8B8A8_SRGB</code> for albedo and <code>VK_FORMAT_R8G8B8A8_UNORM</code> for data maps. Check the support of <code>vkGetPhysicalDeviceFormatProperties</code>, because not every format guarantees both sampling, copying and blitting. Count the number of mipmap levels as floor(log2(max(width, height))) + 1 — for 1024×1024 it is eleven levels."),
            list(
              "<code>TRANSFER_DST</code> — receiving data from staging and blit target.",
              "<code>TRANSFER_SRC</code> — blit source for mipmap generation.",
              "<code>SAMPLED</code> — read in the shader by the image sampler.",
              "<strong>initialLayout</strong> set to <code>UNDEFINED</code>; you will build the first real barrier yourself anyway."
            ),
            h("Staging and first transfer"),
            p("Data from the CPU will not go directly to optimal memory. You create a VkBuffer with usage TRANSFER_SRC and storage HOST_VISIBLE | HOST_COHERENT, you map, copy line by line, unmap. The source line may be wider than width × 4, so do not assume tight packing. The transfer itself consists of two commands: barrier from UNDEFINED to TRANSFER_DST_OPTIMAL and vkCmdCopyBufferToImage with the VkBufferImageCopy region. Leave the bufferRowLength and bufferImageHeight fields at zero only if the data is truly space-free."),
            code("C++", "barrier and copy buffer → image", `VkImageMemoryBarrier toDst{VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER};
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
            h("mipmap chain"),
            p("Level zero is ready. Subsequent levels are created by blitzing the previous one, each time half as large. The source level goes from TRANSFER_DST to TRANSFER_SRC, and then to SHADER_READ_ONLY_OPTIMAL. The new level remains in TRANSFER_DST until it becomes a source itself. The last level has no successor, so close it with a separate barrier — otherwise it will remain in the transfer layout and validation will indicate an incompatible layout when sampling."),
            code("C++", "generating mipmaps with blit", `int32_t w = width, h = height;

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
// last level: TRANSFER_DST → SHADER_READ_ONLY_OPTIMAL`),
            tip("Group transfers", "Load all startup textures into one command buffer ended with a fence. Waiting for vkQueueWaitIdle after each texture is the easiest way to pause for a few seconds when the scene starts."),
            warn("sRGB linear format blit requires the VK_FORMAT_FEATURE_BLIT_SRGB_BIT flag. If the device does not report it, use VK_FILTER_NEAREST or generate mipmaps with compute shader. Ignoring this gives darker levels and a validation error instead of a correct image."),
            exercise("Full texture loader", "In Visual Studio 2022, add a function that loads PNG, creates an image with the full mipmap string and image view. Display the texture on the quad and check in RenderDoc that each level has the correct content.", "The image has usage TRANSFER_SRC, TRANSFER_DST and SAMPLED", "Mipmaps are visible in RenderDoc", "Validation does not report layout errors")
          ]),
          l("v4-02", "Samplers, filtering and addressing", 48, 60, "Anisotropy, address modes and comparison sampler.", [
            lead("Sampler does not belong to a texture. It's an independent, immutable state object that tells the GPU how to read any image: how to filter, how to wrap coordinates, and how to treat the mipmap level. Separating the image and sampler allows you to have one texture and several reading variants without duplicating memory."),
            h("What are you really setting"),
            p("VkSamplerCreateInfo fields are divided into three groups: filtering (min, mag, mipmap), addressing (separately for U, V, W and border color) and level of detail (mipLodBias, minLod, maxLod). The MIN filtering mode determines the appearance of the reduced surface, MAG the appearance of the enlarged one, and mipmapMode determines the interpolation between levels. For most materials you want linear-linear-linear and repeating on both axes."),
            list(
              "<strong>REPEAT</strong> — tiling floors and walls.",
              "<strong>CLAMP_TO_EDGE</strong> — Images, UI, non-tile textures.",
              "<strong>CLAMP_TO_BORDER</strong> — shadow maps with zero outside the area.",
              "<strong>MIRRORED_REPEAT</strong> — symmetrical decorations; less frequently used."
            ),
            h("Anisotropy requires the feature to be enabled"),
            p("Maximum anisotropy is not a magic number 16. It must be in the range of 1 to <code>VkPhysicalDeviceLimits::maxSamplerAnisotropy</code>, and <code>samplerAnisotropy</code> itself must be enabled in <code>VkPhysicalDeviceFeatures</code> when creating the device. If the feature is disabled, set <code>maxAnisotropy = 1.0</code>. Otherwise, the driver may return an error or ignore the field, and you will be left searching for the cause of the blurred floor."),
            code("C++", "linear sampler with anisotropy", `VkSamplerCreateInfo si{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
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
            p("Shadow maps do not ask about the color, but about the comparison result. A sampler with <code>compareEnable = VK_TRUE</code> and the <code>LESS_OR_EQUAL</code> operator returns the shadow as 0 or 1 and allows the hardware to perform percentage filtering. In GLSL we then use the type <code>sampler2DShadow</code> and the function <code>texture</code> with the third coordinate. This is the same mechanism that you will later use in PCF."),
            code("GLSL", "read by sampler2DSadow", `layout(set = 1, binding = 0) uniform sampler2DShadow shadowMap;

float lit(vec2 uv, float depth) {
  // 1.0 = no shadow, 0.0 = full shadow
  return texture(shadowMap, vec3(uv, depth));
}`),
            tip("Cache samplers", "Keep a finite set of configurations (linear repeat, linear clamp, compare, point) in a map and share between materials. Sampler is cheap, but hundreds of identical objects are unnecessary calls and a mess to close."),
            warn("unnormalizedCoordinates imposes restrictions: NEAREST filter, no mipmaps, CLAMP addressing, no comparison and no anisotropy. Only enable them for images that you really address in pixels."),
            exercise("Three samplers", "Build a repeat, point clamp and comparison linear sampler for the shadow map. Provide the index of the sampler via push constant and switch on the fly, observing the differences on the floor and edges of the texture.", "Anisotropy is enabled in the device characteristics", "Three variants make a visible difference", "No validation errors")
          ])
          ]
        },
        {
          title: "Materials",
          lessons: [
          l("v4-03", "Descriptor sets: textures in the shader", 56, 60, "Layout, pool, update and combined image sampler.", [
            lead("The descriptor set is the contract between your C++ and the shader. It tells what set and binding number the image, buffer or sampler is under, and what type of resource the shader should expect. A poorly designed layout comes back later as a pipeline mismatch and a black screen with no message."),
            h("Binding layout"),
            p("Start with one combined image sampler binding. The type combines VkImageView and VkSampler into one declaration, which is convenient for classic materials. stageFlags determines which stages can read the resource — for the albedo texture, a fragment shader is enough. Choose the set number according to the frequency of changes: set 0 for the camera and global data, set 1 for the material, set 2 for the object."),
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
            h("Pool, allocation and recording"),
            p("Descriptor pool reserves space for specific types of descriptors. maxSets specifies the number of sets, and the VkDescriptorPoolSize array specifies how many descriptors of each type can be created. After allocating the set, you save it via vkUpdateDescriptorSets. In VkDescriptorImageInfo you provide the sampler, image view and layout in which the image is currently located — most often SHADER_READ_ONLY_OPTIMAL."),
            code("C++", "pool and writing the descriptor", `VkDescriptorPoolSize size{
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
            h("GLSL website"),
            p("In the shader, the declaration must match the layout in terms of set, binding and type. The set number is part of the contract, not the order of declaration. If you write set 0 in GLSL and connect the layout as set 1 in C++, validation will report a drawing mismatch. For the test, use a simple texture and return its color without lighting."),
            code("GLSL", "texture in the fragment", `#version 450

layout(set = 1, binding = 0) uniform sampler2D albedo;
layout(location = 0) in vec2 vUV;
layout(location = 0) out vec4 outColor;

void main() {
  vec3 c = texture(albedo, vUV).rgb;
  outColor = vec4(c, 1.0);
}`),
            tip("One set per material", "Keep the material set containing albedo, normal and ORM together and assign it to a draw call. Changing the texture then means one vkCmdBindDescriptorSets instead of three separate bindings."),
            warn("Do not update the descriptor set that is used by the command buffer on the fly. Either keep a copy of the set per frame, or enable update-after-bind and synchronize saves with a barrier. Otherwise, the controller will read a mixture of old and new indicators."),
            exercise("Material with two textures", "Add a second texture to the shader (e.g. a mask) under binding 1. Extend the layout, pool and save, then multiply the albedo by the mask. Check if changing the set works without rebinding the pipeline.", "Layout and GLSL have matching numbers", "Pool accommodates both descriptors", "The save does not cause a validation error")
          ]),
          l("v4-04", "Materials, normal maps and sRGB", 52, 60, "TBN, ORM maps and the difference between albedo and data.", [
            lead("A material is a set of maps, each with a different role and different color space requirements. The albedo describes the color, the normal the direction, and the ORM three surface properties. Confusing these roles creates an effect that no amount of light can fix."),
            h("Normal in tangent space"),
            p("The normal map stores vectors relative to the surface, not relative to the world. You need a TBN basis: tangent, bitangent and normal. You take the tangent from the vertex or calculate it from UV, the bitangent is created from the vector product, and its sign is the fourth component of the tangent. After interpolation, normalize all three vectors and orthonormalize the tangent to the normal, otherwise small mesh errors will spoil the lighting."),
            code("GLSL", "normal and TBN decoding", `vec3 N = normalize(vNormal);
vec3 T = normalize(vTangent.xyz - N * dot(N, vTangent.xyz));
vec3 B = cross(N, T) * vTangent.w;
mat3 TBN = mat3(T, B, N);

vec3 n = texture(normalMap, vUV).xyz * 2.0 - 1.0;
n.xy *= normalScale;
N = normalize(TBN * n);`),
            h("sRGB: color is not data"),
            p("Vulkan does not guess texture content. If you create an image in sRGB format, the hardware will convert the color to linear when downsampled. If you use UNORM you will get the raw bytes. Albedo and emission maps are colors, so they belong to sRGB. Normal, roughness, metallic, AO and masks are given — they stay linear. Getting it wrong can change the contrast of the entire scene and make the metal look like plastic."),
            list(
              "Albedo and emission: <code>VK_FORMAT_R8G8B8A8_SRGB</code>.",
              "Normal: linear UNORM, preferably BC5 or R8G8B8A8_UNORM.",
              "ORM: one linear UNORM with R, G, B channels.",
              "Masks and heights: linear R8_UNORM."
            ),
            h("ORM and the green convention"),
            p("ORM packs occlusion in R, roughness in G and metallic in B. One read instead of three saves memory and textures. Be careful with the convention of the green channel in normal maps: tools write it in two opposing orientations, and Vulkan itself does not impose anything. If the light appears vertically inverted, invert the G on import or in the shader — as long as it is consistent throughout the project."),
            code("GLSL", "PBR material with ORM", `vec3 albedo = texture(albedoTex, vUV).rgb;
vec3 orm = texture(ormTex, vUV).rgb;
float ao = orm.r;
float roughness = clamp(orm.g, 0.04, 1.0);
float metallic = orm.b;

// albedo is already linear thanks to the sRGB format
vec3 F0 = mix(vec3(0.04), albedo, metallic);
vec3 diffuse = albedo * (1.0 - metallic);`),
            tip("Visualize maps one by one", "Display only normal, only roughness and only metallic as colors. You can see an error in a channel or color space immediately, instead of having to guess why your material looks bad."),
            warn("Do not mark the normal map as sRGB and do not normalize it after decoding unnecessarily. Gamma conversion will distort directions, and excess normalization can smooth out fine detail."),
            exercise("Complete material", "Build material from sRGB, normal, ORM and constant emission albedo. Compare the version with correct formats and the version with UNORM albedo. Record the differences in your notes and see if the normal responds to the rotation of the light.", "Albedo is sRGB", "Normal and ORM are linear", "The material reacts correctly to light")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: textures and materials",
      questions: [
        {
          q: "Which command would you use to generate level 1 of a mipmap from level 0?",
          options: ["vkCmdCopyImage", "vkCmdResolveImage", "vkCmdBlitImage", "vkCmdClearColorImage"],
          answer: 2,
          explain: "vkCmdBlitImage scales the source image to a smaller target. Requires usage TRANSFER_SRC and TRANSFER_DST and compatible formats."
        },
        {
          q: "What must be turned on when creating a device to set maxAnisotropy greater than 1?",
          options: ["samplerAnisotropy in VkPhysicalDeviceFeatures", "fillModeNonSolid", "wideLines", "depthClamp"],
          answer: 0,
          explain: "Without samplerAnisotropy enabled, the sampler must have maxAnisotropy equal to 1.0, and a value greater than that is invalid."
        },
        {
          q: "Which type of descriptor combines an image and a sampler in one binding?",
          options: ["VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE", "VK_DESCRIPTOR_TYPE_STORAGE_IMAGE", "VK_DESCRIPTOR_TYPE_UNIFORM_TEXEL_BUFFER", "VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER"],
          answer: 3,
          explain: "COMBINED_IMAGE_SAMPLER carries VkImageView and VkSampler simultaneously, as required by the sampler2D declaration in GLSL."
        },
        {
          q: "Why don't we save the normal map in sRGB format?",
          options: ["Because then they take up more memory", "Because they store vectors, and gamma conversion would distort the directions", "Because Vulkan does not support sRGB for 2D textures", "Because sRGB blocks mipmap generation"],
          answer: 1,
          explain: "Normal is vector data, not color. Converting to linear space would change the length and direction of the vector."
        }
      ]
    }
  });
})();
