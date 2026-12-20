/* PRISM — English course: Modern render (advanced) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "nowoczesny-render",
    title: "Modern render",
    subtitle: "Deferred, HDR, compute and PBR materials in practice.",
    level: "Advanced",
    hours: 4,
    palette: ["#8b5cf6","#06b6d4"],
    motif: "render",
    icon: "frame",
    description: "A renderer that draws a triangle is just the beginning. Here you build a G-buffer, work in HDR, count effects in compute and assemble the image with environment-based lighting.",
    outcomes: [
      "You build a G-buffer with multiple render targets and read it in a second pass.",
      "You do HDR, exposure and ACES tonemapping without burnouts.",
      "You use compute shaders for post-processing and combine them with IBL."
    ],
    modules: [
        {
          title: "Render targets",
          lessons: [
          l("v8-01", "Deferred shading and G-buffer", 58, 60, "MRT, formats and memory cost.", [
            lead("Deferred shading reverses the order of work: first you collect the geometry and its parameters, and only then you count the light. The cost of lighting stops depending on the number of triangles and starts on the number of pixels."),
            h("G-buffer: an image that is not an image"),
            p("In the classic forward pass, each fragment immediately receives the final color. In deferred you save for several purposes what you will need later: normal, albedo, roughness, metalness and depth. This set of textures is called G-buffer. Only the second pass, usually full screen, reads this data and counts the illumination."),
            p("The biggest benefit is architectural. You count light once per visible pixel, regardless of overdraw, and effects like SSAO, fog, and normal-based reflections get ready-made input. Price is memory bandwidth: four or five textures at screen resolution is the most expensive resource in the entire renderer. That's why data packing matters — four channels in one texture instead of four separate ones is not a micro-optimization, but a real difference in frame time at 4K. Before you add another attachment, count how many bytes per pixel you write and read in each frame."),
            list(
              "<strong>Albedo</strong> — base color in sRGB format, without lighting.",
              "<strong>Normal</strong> — preferably 16-bit float or packed 10:10:10:2 format.",
              "<strong>Material</strong> — roughness, metalness and ambient occlusion in one texture.",
              "<strong>Depth</strong> — <code>VK_FORMAT_D32_SFLOAT</code>, from it you recreate the position of the world."
            ),
            p("Don't save items if you don't have to. Depth plus the inverse projection and view matrix is ​​enough to recreate the position in the lighting shader. You save the entire attachment and a lot of bandwidth, at the cost of a few instructions per pixel. In practice, position reproduction requires attention to the inverted Y-axis and inverse projection matrix — an error in one sign results in counted illumination on the other side of the camera, and the symptom looks like a broken normal."),
            h("Formats and subpass"),
            p("All color targets must have the same size and sampling. Deferred does not tolerate MSAA well, so it is most often made without multisampling, and smoothing is added later, for example FXAA or TAA. Also remember the correct <code>loadOp</code>: for G-buffer use <code>VK_ATTACHMENT_LOAD_OP_CLEAR</code> or <code>DONT_CARE</code>, never <code>LOAD</code> without a reason. Save the spare channel in the material for something you'll actually use — skin thickness, subsurface scattering index, or layer mask. Empty channels cost bandwidth anyway, so they better make sense."),
            code("C++", "G-buffer: attachment formats and references", `const VkFormat gbufferFormats[3] = {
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
            code("GLSL", "saving G-buffer in fragment shader", `#version 450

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
            tip("Check the G-buffer visually", "Add a debug mode that outputs normals as color and roughness as grayscale. If the normals look flat or the materials are random, the error is in the recording, not the lighting."),
            warn("Deferred doesn't always win. On tile-based GPUs, typical of mobile devices, writing and reading G-buffer from main memory tends to be more expensive than forwarding with several lights. Measure before making deferred the default choice."),
            exercise("G-buffer in Visual Studio", "Add a second render pass with three color attachments and a depth to your renderer. Save normals and material, then display normals as color in a full-screen waveform.", "Three attachments have the correct formats", "Subpass is undergoing validation", "Normal preview shows geometry")
          ]),
          l("v8-02", "HDR, tonemapping and color grading", 52, 60, "Float16, exposure and ACES.", [
            lead("HDR is not about making the image brighter. The idea is that before you decide to map to the screen, you keep the light values ​​well above 1.0 — and only at the end decide how to show them."),
            h("Why eight bits are not enough"),
            p("In the <code>VK_FORMAT_R8G8B8A8_UNORM</code> format, anything above 1.0 is truncated. The sun, the reflection in the metal and a strong reflector all land on the same white point, so the bloom has nothing to illuminate and the tonal transitions burn out. The <code>VK_FORMAT_R16G16B16A16_SFLOAT</code> format gives the scope and precision that a physically counted image needs."),
            p("The chain is always the same: scene rendered to HDR, effects in HDR, finally exposure, tonemapping and gamma correction. The order matters. If you do tonemapping before bloom, the effect will be calculated on already compressed values ​​and will lose its meaning."),
            h("Exposure and ACES"),
            p("Treat exposure like camera setting. You multiply the color by <code>exp2(exposure)</code>, where exposure is the number of apertures. Automatic exposure measures the histogram of the scene and smoothes the result over time to avoid flickering when changing frames. To learn, all you need is a slider, but with a range from minus a few to plus a few EV. In practice, keep the exposure in the uniform buffer, not in the push constant for each draw — it changes once per frame and applies to the entire scene."),
            code("GLSL", "exposure and ACES in the composition shader", `#version 450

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
            p("ACES narrows very bright values towards white and slightly shifts hues, giving the image a cinematic look. Reinhard is simpler, but flattens the contrast in bright parts. Compare both on the same stage before you choose."),
            p("Calculate bloom and reflections before the tone curve. Set the glow threshold in scene units, not in the range 0-1, otherwise the effect will stop responding when you change the exposure. If you plan to adapt to brightness, keep a separate texture with luminance and calculate it in compute at a low resolution — full resolution is a waste of bandwidth with no visible gain."),
            p("Color grading is done after tonemapping, in the display space, because you then operate on what the monitor sees. Most often these are lift, gamma and gain or a 3D LUT texture. Don't confuse this with material correction — these still need to be in linear space."),
            tip("Keep one currency", "Throughout the renderer, count light in linear space. sRGB appears only when recording albedo and in the final presentation. Any other place is a source of errors that are difficult to notice in a single object."),
            warn("Don't save HDR to UNORM format and then don't expect miracles. After conversion to 8 bits, the brightness information is irretrievably lost — bloom and reflections will look like a sticker, not like light."),
            exercise("Tonemapping in Visual Studio", "Add a keyboard-controlled exposure parameter to the composition shader. Compare Reinhard and ACES on stage with bright lights. Check for sky transitions that do not form stripes.", "Exposure changes the image in real time", "ACES does not burn out reflections", "No visible banding")
          ])
          ]
        },
        {
          title: "Effects and materials",
          lessons: [
          l("v8-03", "Compute shaders and postprocessing", 54, 60, "Storage images, barriers and bloom.", [
            lead("Compute shader is a stage without a rasterizer. You run it on any number of workgroups and decide what you read and where you save it. For post-processing, it is often more convenient than the full-screen triangle, because you can easily reduce the resolution and combine several operations."),
            h("Storage image and dispatch"),
            p("To write from compute, use <code>VkImageView</code> with the <code>VK_IMAGE_USAGE_STORAGE_BIT</code> flag and the layout <code>VK_IMAGE_LAYOUT_GENERAL</code>. The storage image descriptor gives the shader direct access to texels. Remember that writing via <code>imageStore</code> does not go through the rasterizer, so there is no automatic synchronization with subsequent readings."),
            p("Choose your group size based on work, not fashion. For Texel operations, 16 by 16 provides good coverage and allows the card to effectively hide memory latencies. If the shader uses shared memory, schedule it for a specific algorithm — for example, horizontal blur can read a line into <code>shared</code> and read its neighbors without repeatedly accessing the texture."),
            code("C++", "dispatch and barrier after compute", `vkCmdBindPipeline(cmd, VK_PIPELINE_BIND_POINT_COMPUTE, bloomPipeline);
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
            h("Bloom in three steps"),
            p("Bloom is not one operation, but a sequence. First, you threshold HDR and select bright pixels. Then you reduce the resolution and blur it with several passes, usually separable, once horizontally and once vertically. Finally, you add the blur back to the image, often at several levels of mipmaps, to give you a broad glow without a huge kernel."),
            p("In practice, you count bloom in half or quarter of the resolution. The shine is blurred anyway, so the loss of detail is imperceptible and the bandwidth saving is huge. Between runs, don't forget about barriers: writing in one dispatch and reading in the next is a classic gamble, the validation of which will not always be as direct as you would like."),
            code("GLSL", "compute: thresholding and downsampling", `#version 450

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
            tip("Set local size to the hardware", "A group of 16 out of 16 is a safe start. If profiling shows that some groups finish immediately, consider 8 by 8 or 32 by 8. Use measurement, not gut feeling."),
            warn("Lack of barrier after compute is the most common synchronization error. Validation then reports hazard, but without the layer you will see random artifacts depending on the driver and load."),
            exercise("Bloom on compute", "Implement thresholding, horizontal and vertical blur, and compositing. Use separate textures for each stage and add barriers. Check if the bloom disappears when you set the threshold above the scene maximum.", "Each stage has the correct barriers", "Glow scales with exposure", "No streaks or leaks between mips")
          ]),
          l("v8-04", "IBL, shadows and compositing", 58, 60, "Environment prefilter and final image.", [
            lead("Image based lighting turns a photo of the surroundings into a light source. Instead of guessing the ambient color, you sample the environment — roughly for dispersion and with roughness-dependent blur for reflections."),
            h("Pre-filtered environment"),
            p("In the split-sum model, you split the reflection equation into two parts. The first is an environment map prefiltered for subsequent roughness levels, the second is a BRDF table depending on the viewing angle and roughness. You take the diffuse from the irradiance map, which is a very blurry version of the environment. You bake everything once, at startup or in compute, and store it in a cubemap."),
            p("You generate the BRDF table once and treat it as a permanent resource. Be careful about the cubemap seam and the mip level 0 — the prefilter should be calculated from the full environment, not from the already blurred version, otherwise subsequent levels of roughness eat away the detail. When sampling a cubemap in the shader, use the direction of the reflection vector, not the position of the world."),
            code("GLSL", "read prefiltered environment", `#version 450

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
            p("The final image is a composite of many layers: direct lighting, IBL, shadows, SSAO and possible screen reflections. The order matters. Shadow and ambient occlusion multiply indirect light before adding bloom and tonemapping. Make transparency deferred, because it is not available in G-buffer, and sort the objects backwards."),
            p("You can count shadows in deferred in a second pass by sampling the shadow map for each pixel. PCF with a few samples is enough for soft edges, and you can achieve stabilization by adjusting the shadow map projection to the camera texels. This is a topic that comes back in every renderer, so it's worth having it in one, well-named module."),
            code("GLSL", "layer composition before tonemapping", `#version 450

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
            tip("Bake the environment in compute", "Prefiltering a cubemap is an ideal task for compute: for each texel and mipmap, you sample the environment and integrate weighted. Do this once when loading the scene, not every frame."),
            warn("Do not sample a prefiltered environment without a roughness dependent mip level. Sharp reflections on a rough surface look like a mirror and spoil the entire impression of the material."),
            exercise("IBL and final image", "Add a prefiltered cubemap, irradiance map and BRDF table to the scene. Composite the image with shadow and SSAO, and finally apply bloom and ACES. Check that the metal reflects its surroundings and the dielectric remains matte.", "Metal reflects the environment", "Roughness blurs the reflection", "The composition is undergoing validation")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: Modern Render",
      questions: [
        {
          q: "What does G-buffer store?",
          options: ["Final color after tonemapping", "Geometry and material parameters needed for lighting", "Depth buffer only", "Grids in VRAM"],
          answer: 1,
          explain: "G-buffer is a set of textures with normal, albedo, material and depth. Lighting counts in the second pass."
        },
        {
          q: "Why is albedo saved in sRGB format?",
          options: ["Because it is cheaper than the linear format", "Because sRGB compresses normal ones", "Because albedo is a color and is to be interpreted in the sRGB space", "Because Vulkan does not support linear formats"],
          answer: 2,
          explain: "The base color is a given value in the sRGB space. Normal and material remain linear."
        },
        {
          q: "What is the ACES curve used for?",
          options: ["For mapping HDR to the display range without burn-in", "For texture compression", "For sorting draw calls", "To generate mipmaps"],
          answer: 0,
          explain: "ACES is tonemapping: narrows down bright values and tidies up contrast before presentation."
        },
        {
          q: "Why do you put a barrier after compute dispatch before reading the image?",
          options: ["To increase the number of workgroups", "To change the image format", "To free descriptors", "To ensure write visibility and layout transition"],
          answer: 3,
          explain: "The barrier sets the access order and changes the layout to SHADER_READ_ONLY_OPTIMAL."
        }
      ]
    }
  });
})();
