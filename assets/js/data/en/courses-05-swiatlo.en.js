/* PRISM — English course: Light and shadows (core) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "swiatlo",
    title: "Light and shadows",
    subtitle: "Light physics, PBR and shadows that don't flicker.",
    level: "Intermediate",
    hours: 4,
    palette: ["#ec4899","#6366f1"],
    motif: "light",
    icon: "sun",
    description: "Coordinate spaces, normals, GGX/Fresnel model, shadow mapping and object rejection camera. The course covers the basics of the renderer, after which the image begins to look like a scene and not like colorful triangles.",
    outcomes: [
      "You count normals, normal matrix and TBN basis.",
      "You are implementing PBR lighting in the metallic-roughness model.",
      "You build a shadow map from the PCF and discard objects outside the frustum."
    ],
    modules: [
        {
          title: "Lighting model",
          lessons: [
          l("v5-01", "Coordinate spaces, normals and TBN", 50, 60, "Matrices, normal matrix and inverted Y axis in Vulkan.", [
            lead("Light only counts correctly if all vectors are in the same space. The most common error is confusing the normal in model space with the direction to light in world space. Before you write your first PBR material, establish the transformation chain, how to calculate normal matrices, and how to handle the inverted Y axis."),
            h("Transform chain and Y axis"),
            p("The item travels from model space to world, then to view, and finally to clip space. Vulkan differs from the older APIs in two details: the depth in NDC is in the range 0..1, and the Y-axis of the image buffer increases downwards. In GLM, define <code>GLM_FORCE_DEPTH_ZERO_TO_ONE</code> before including headers and use the RH_ZO variants. Flip the Y axis once, on the projection matrix, by multiplying the second column by -1. An alternative is to have a negative viewport height, but then you have to keep an eye on this decision everywhere. Flipping Y changes the order of the vertices seen by the rasterizer, so adjust <code>frontFace</code> — otherwise culling will pull out the entire scene."),
            code("C++", "projection and view", `glm::mat4 proj = glm::perspectiveRH_ZO(
  glm::radians(60.0f), width / float(height), 0.1f, 500.0f);
proj[1][1] *= -1.0f; // Y in Vulkan increases downwards

glm::mat4 view = glm::lookAtRH(eye, target, glm::vec3(0.0f, 1.0f, 0.0f));
glm::mat4 viewProj = proj * view;`),
            h("Normal matrix"),
            p("A normal is a direction, not a point. It must not be transformed with the model matrix itself if it contains non-uniform scaling — the vectors will no longer be perpendicular to the surface. The correct matrix is ​​a transpose of the inverse of the 3×3 part. At uniform scale, mat3(model) and normalization are sufficient, but a uniform code path is less error-prone. Calculate the matrix once per object on the CPU and send it as mat4, because std140 does not arrange mat3 conveniently."),
            code("GLSL", "vertex shader with normal", `layout(location = 0) in vec3 aPos;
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
            h("TBN Database"),
            p("For a normal map you need a tangent and a bitangent. It is best to calculate the tangent when importing the mesh, for example with the <code>aiProcess_CalcTangentSpace</code> flag in Assimp. The fourth tangent term carries a bitangent sign and is needed for specular UVs. In the fragment, orthogonalize the tangent with respect to the normal using the Gram-Schmidt method, and calculate the bitangent as a vector product multiplied by the sign. Only the TBN matrix constructed in this way changes the normal from the map to the world space."),
            code("GLSL", "TBN orthonormalization", `vec3 N = normalize(vNormal);
vec3 T = normalize(vTangent.xyz - N * dot(N, vTangent.xyz));
vec3 B = cross(N, T) * vTangent.w;

mat3 TBN = mat3(T, B, N);
vec3 n = texture(normalMap, vUV).xyz * 2.0 - 1.0;
N = normalize(TBN * n);`),
            tip("Show normals as color", "In debug mode, print N * 0.5 + 0.5. If the walls are a different color than you expect, the problem is in the transformation, not the light. This is the fastest test after changing the model or scale."),
            warn("Do not rotate the Y axis in the projection and viewport at the same time. Double inversion gives a visually correct image, but culling and shadow maps start to work in reverse, which is difficult to diagnose."),
            exercise("Space control", "In Visual Studio, add a preview of world space normals and a test with non-uniform scale (e.g. 1, 2, 1). Check that the walls are still illuminated evenly and that TBN works after the model is rotated.", "Normal is in the space of the world", "Non-uniform scale does not spoil the highlights", "Culling does not remove visible walls")
          ]),
          l("v5-02", "PBR: GGX, Fresnel and energy", 56, 60, "Metallic-roughness without magic numbers.", [
            lead("PBR is not one formula, but an agreement: you describe the material with numbers that make physical sense, and lighting counts in a linear space. The Cook-Torrance model breaks reflection into diffuse and speculative, and the latter into three components: microsurface distribution, geometric function and Fresnel."),
            h("Three reflection terms"),
            p("The D component describes what part of the microsurface is set at a bisecting angle. The G term dampens reflection at grazing angles and at large NdotL or NdotV. The F component tells us how much light is reflected from the surface and how much penetrates the material. Together they form specular. The part that was not reflected becomes scattered light — and this is the entire energy of the model."),
            list(
              "<strong>D</strong> — GGX, driven by roughness.",
              "<strong>G</strong> — Smith-Schlick, prevents excess energy.",
              "<strong>F</strong> — Schlick, F0 for dielectrics is about 0.04.",
              "<strong>Diffuse</strong> — albedo × (1 — metallic) / PI."
            ),
            h("GGX and Fresnel"),
            p("In practice, roughness squared as alpha is used because it better distributes the perception of roughness. Note about division by zero: for roughness equal to 0 and NdotH equal to 1, the denominator D may disappear. Limit roughness to about 0.04 and add a small constant in the denominator. Fresnel count on VdotH, not NdotV — this is the most common mistake when copying the pattern from the tutorial."),
            code("GLSL", "BRDF functions", `const float PI = 3.14159265359;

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
            h("Material and final result"),
            p("F0 for a metal is the albedo color, for a dielectric it is about 0.04. Therefore, <code>F0 = mix(vec3(0.04), albedo, metallic)</code>. You multiply the dispersion by <code>(1 — metallic)</code> because metal has no diffusion. You also multiply the distributed component by <code>(1 — F)</code> so as not to reflect more energy than was received. Finally, the result passes tonemapping and sRGB encoding — but only if the swapchain is not in sRGB format."),
            code("GLSL", "single light illumination", `vec3 shade(vec3 N, vec3 V, vec3 L, vec3 radiance,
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
            tip("Compare with reference", "Set of roughness 0.25 and metallic 0 on a sphere with one directional light. The result should resemble standard PBR renderers. If not, check that roughness is not squared twice."),
            warn("Do not apply gamma to an albedo that is already sRGB, and do not encode sRGB twice in the output. Double conversion brightens shadows and displaces colors, and it looks like a \"highlights error\" which it is not."),
            exercise("PBR on the sphere", "Implement the shade function and render the sphere with metallic and roughness sliders. Check the behavior at roughness 0.05 and 0.9 and at metallic 0 and 1. Compare with the reference PBR render.", "Fresnel counted on VdotH", "Roughness does not cause NaN", "The result is encoded to sRGB only once")
          ])
          ]
        },
        {
          title: "Shadows and the camera",
          lessons: [
          l("v5-03", "Shadow mapping and PCF", 58, 60, "Depth-only pass, bias and soft shadows.", [
            lead("Shadow mapping is two passes. First you render the scene from the light position, recording only the depth. Then, as normal, you compare the depth of the section with the depth recorded on the map. If the fragment is further away, it is in shadow. It sounds simple, but the difficulty lies in the bias and the quality of the comparison."),
            h("Pass depth-only"),
            p("Render pass shadow has no color attachment — only depth in <code>VK_FORMAT_D32_SFLOAT</code> format with usage DEPTH_STENCIL_ATTACHMENT and SAMPLED. Pipeline disables color recording and often uses front culling to hide the acne from the reverse side. Once the pass is complete, the image transitions to <code>DEPTH_STENCIL_READ_ONLY_OPTIMAL</code> and only then can it be sampled. The subpass dependency must include an early depth test stage and a fragment shader."),
            code("C++", "light and rasterization bias", `glm::mat4 lightView = glm::lookAtRH(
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
            h("Comparison and PCF"),
            p("For comparison, you need a sampler with <code>compareEnable</code> and the LESS_OR_EQUAL operator and the <code>sampler2DShadow</code> declaration. Single sampling produces a hard edge. PCF averages several samples around the position, making the shadow softer. Three out of three is enough to start; a larger kernel costs money but removes steps. Get the texel size by textureSize, not by constant — the map may change the resolution."),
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
            h("Bias, acne and peter-panning"),
            p("Acne are stripes on illuminated surfaces: the fragment is compared to its own depth and falls on the dark side. Too much bias takes the shadow away from the object — this is peter-panning. The best results are achieved by combining a constant bias, a slope bias and a shift along the normal. For a directional scene, it is also worth adjusting the orthographic range to the shape of the scene and cropping the map to a power of two."),
            list(
              "Fixed bias: small, in the order of 0.0005–0.002 in depth units.",
              "Tilt bias: increases with surfaces parallel to the light.",
              "Normal offset: Shifts the sample in world, not depth.",
              "Cascades: Multiple maps for large scenes instead of one stretched map."
            ),
            tip("Stabilize the map", "With a moving camera, the shadow can \"float\" because the map moves by a fraction of a texel. Snap the center of the light throw to the texel grid — the difference in quality is greater than when you increase the resolution."),
            warn("Depth sampling in the ATTACHMENT_OPTIMAL layout is a bug. The image must be in DEPTH_STENCIL_READ_ONLY_OPTIMAL, and for separate depths and stencils in DEPTH_READ_ONLY_OPTIMAL. Validation will show the layout, but a black shadow over the entire scene may also be a symptom."),
            exercise("Soft shadow", "Add a second render pass with depth, pipeline with bias and PCF function. Set up a scene with a floor and some objects, then find the minimum bias without acne. Check whether the shadow does not peel off when the light is tilted at a high angle.", "Shadow pass does not save color", "The map is sampled as sampler2DSadow", "Bias does not cause peter-panning")
          ]),
          l("v5-04", "Camera, frustum and culling", 48, 60, "Orbit, frustum planes and object rejection.", [
            lead("A camera is not just a view matrix. It is also a decision about which objects will go to the command buffer at all. Out-of-frustum rejection is cheap, and can take tens of percent of the work off the GPU in scenes where most of the geometry is behind the back."),
            h("Orbital Camera"),
            p("For learning and inspecting the scene, an orbital camera is best: yaw, pitch and distance from the target. You count the position in a spherical system, and the view by lookAtRH. Limit the pitch to approximately ±1.5 radians, because at the poles the up vector collapses and the matrix degenerates. Convert the horizontal and vertical angles to FOV radii in the projection matrix; don't assume the field of view is square."),
            code("C++", "orbit and view", `struct OrbitCamera {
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
            h("Frustum planes"),
            p("Frustum describes six planes: left, right, bottom, top, near and far. You extract them from the view-projection matrix using the Gribb-Hartmann method, combining its rows. For the depth range 0..1, the near plane is simply the third row, and the far plane is the difference of the fourth and third. Once determined, normalize each plane — without this, distances and margins make no sense and the test produces random results."),
            code("C++", "plane extraction", `struct Plane { glm::vec3 n; float d; };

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
            h("AABB test and loop"),
            p("For each object, keep a solid in world space or transform planes to its world space. The test is to find the vertex of AABB that is furthest towards the normal plane. If this vertex lies on the negative side of even one plane, the object is entirely outside. Such a test does not give false rejections, although it may retain an object that is not visible anyway. It's a safe compromise."),
            code("C++", "AABB visibility", `bool visible(const std::array<Plane, 6>& planes, const AABB& box) {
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
            tip("Measure how much you discard", "Display the visible and rejected object counter and draw frustum with lines. Without this, culling is a belief, not an optimization — it's easy to throw away something that should be visible and not notice it."),
            warn("Culling on the CPU side does not exempt you from valid bounds. Animated meshes, morphing and instancing need a solid that covers all possible positions. Too tight AABB results in flashes of objects at the edge of the screen."),
            exercise("Culling in practice", "Add orbit camera, six plane extraction and AABB test. Set the scene with off-screen objects and compare the number of draw calls before and after. Draw the frustum to confirm that the planes are oriented correctly.", "The orbital camera does not degenerate at the poles", "Planes are normalized", "Discard does not remove visible objects")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: Light and Shadows",
      questions: [
        {
          q: "Why do you normal transform by transposing the inverse of the model matrix?",
          options: ["Because it's faster than multiplication", "Because it maintains perpendicularity with non-uniform scaling", "Because Vulkan requires it in the specification", "Because it removes the translation from the vector"],
          answer: 1,
          explain: "At non-uniform scales, the regular model matrix distorts the directions of the normals. Transposing the inverse restores the correct orientation."
        },
        {
          q: "Which BRDF term describes the distribution of microsurfaces?",
          options: ["Fresnel", "Smith's geometric term", "GGX, i.e. the normal distribution function", "Lambert"],
          answer: 2,
          explain: "D, implemented by GGX, tells what part of the microsurface is set at a bisecting angle."
        },
        {
          q: "Why is depth bias used in the shadow map?",
          options: ["To remove acne on illuminated surfaces", "To increase the map resolution", "To enable PCF filtering", "To reverse the depth buffer"],
          answer: 0,
          explain: "Without bias, the fragment compares itself to its own depth and falls into shadow. Bias moves the comparison, but too much peels off the shadow."
        },
        {
          q: "What is the condition for a meaningful frustum plane test?",
          options: ["View matrix only", "Fixed field of view", "Sorting objects by distance", "Normalized planes"],
          answer: 3,
          explain: "Without normalization, the normal vector has arbitrary length, so the sign and test value do not correspond to the real side of the plane."
        }
      ]
    }
  });
})();
