/* PRISM — English course: Ray tracing in Vulkan (advanced) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "raytracing",
    title: "Ray tracing in Vulkan",
    subtitle: "Accelerators, RT shaders and hybrid rendering.",
    level: "Legend",
    hours: 4,
    palette: ["#ec4899","#8b5cf6"],
    motif: "ray",
    icon: "camera",
    description: "Ray tracing in Vulkan is not one function, but a whole set of extensions: acceleration structures, RT pipeline, shader binding table and raster composition. This course takes you from geometry to the final image.",
    outcomes: [
      "You build BLAS and TLAS and update them without rebuilding the entire scene.",
      "You are writing ray generation shaders, closest hit and miss with the correct payload.",
      "You combine rasterization with ray tracing and add a denoiser."
    ],
    modules: [
        {
          title: "Accelerators",
          lessons: [
          l("v10-01", "VK_KHR_ray_tracing_pipeline and BLAS", 58, 60, "Geometry, scratch and bottom-level construction.", [
            lead("Ray tracing starts with an acceleration framework. The GPU must quickly answer the question of which triangle the ray hit. BLAS is a single-geometry hierarchy that makes this possible."),
            h("Extensions and prerequisites"),
            p("For ray tracing you need <code>VK_KHR_acceleration_structure</code> and <code>VK_KHR_ray_tracing_pipeline</code>, and for asynchronous construction you also need <code>VK_KHR_deferred_host_operations</code>. You address acceleration structures with <code>VkDeviceAddress</code>, so enable the <code>bufferDeviceAddress</code> feature. RT shaders are compiled to SPIR-V 1.4 and newer — in <code>glslc</code> set target environment <code>vulkan1.2spv1.4</code> or newer."),
            list(
              "<strong>BLAS</strong> — bottom-level, one geometry: vertices, indexes, optional transformation.",
              "<strong>TLAS</strong> — top-level, list of instances pointing to BLASs.",
              "<strong>Scratch</strong> — construction temporary memory, freed after completion.",
              "<strong>Device address</strong> — the handle that the shader and TLAS use to refer to the structure."
            ),
            p("You define geometry as <code>VkAccelerationStructureGeometryKHR</code> of the triangle type. Vertex and index pointers are device addresses, not buffer handles. Buffers must have the usage <code>VK_BUFFER_USAGE_ACCELERATION_STRUCTURE_BUILD_INPUT_READ_ONLY_BIT_KHR</code> and <code>VK_BUFFER_USAGE_SHADER_DEVICE_ADDRESS_BIT</code>."),
            code("C++", "BLAS geometry and size query", `VkAccelerationStructureGeometryTrianglesDataKHR tris = {};
tris.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_TRIANGLES_DATA_KHR;
tris.vertexFormat = VK_FORMAT_R32G32B32_SFLOAT;
tris.vertexData.deviceAddress = vertexAddress;
tris.vertexStride = sizeof(Vertex);
tris.maxVertex = vertexCount - 1;
tris.indexType = VK_INDEX_TYPE_UINT32;
tris.indexData.deviceAddress = indexAddress;

VkAccelerationStructureGeometryKHR geometry = {};
geometry.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_KHR;
geometry.geometryType = VK_GEOMETRY_TYPE_TRIANGLES_KHR;
geometry.flags = VK_GEOMETRY_OPAQUE_BIT_KHR;
geometry.geometry.triangles = tris;

VkAccelerationStructureBuildGeometryInfoKHR info = {};
info.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_GEOMETRY_INFO_KHR;
info.type = VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR;
info.flags = VK_BUILD_ACCELERATION_STRUCTURE_PREFER_FAST_TRACE_BIT_KHR;
info.mode = VK_BUILD_ACCELERATION_STRUCTURE_MODE_BUILD_KHR;
info.geometryCount = 1;
info.pGeometries = &geometry;

uint32_t primitiveCount = indexCount / 3;
VkAccelerationStructureBuildSizesInfoKHR sizes = {};
sizes.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_SIZES_INFO_KHR;
vkGetAccelerationStructureBuildSizesKHR(device,
  VK_ACCELERATION_STRUCTURE_BUILD_TYPE_DEVICE_KHR,
  &info, &primitiveCount, &sizes);`),
            h("Structure and memory"),
            p("Structure size and scratch come from size query. You create the structure buffer with usage <code>VK_BUFFER_USAGE_ACCELERATION_STRUCTURE_STORAGE_BIT_KHR</code>, and the object itself with <code>vkCreateAccelerationStructureKHR</code>. It is best to keep Scratch in the device's memory and align it to <code>minAccelerationStructureScratchOffsetAlignment</code> from the device properties."),
            p("The build itself goes to the command buffer via <code>vkCmdBuildAccelerationStructuresKHR</code>. After that, place a barrier on <code>VK_PIPELINE_STAGE_ACCELERATION_STRUCTURE_BUILD_BIT_KHR</code> with read access to the structure. If you are building multiple BLASs, do it in one command — the controller will schedule the work better."),
            code("C++", "creation and construction of BLAS", `VkAccelerationStructureCreateInfoKHR asci = {};
asci.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_CREATE_INFO_KHR;
asci.buffer = asBuffer;
asci.offset = 0;
asci.size = sizes.accelerationStructureSize;
asci.type = VK_ACCELERATION_STRUCTURE_TYPE_BOTTOM_LEVEL_KHR;
vkCreateAccelerationStructureKHR(device, &asci, nullptr, &blas);

info.dstAccelerationStructure = blas;
info.scratchData.deviceAddress = scratchAddress;

VkAccelerationStructureBuildRangeInfoKHR range = {};
range.primitiveCount = primitiveCount;
range.primitiveOffset = 0;
range.firstVertex = 0;
range.transformOffset = 0;

const VkAccelerationStructureBuildRangeInfoKHR* ranges[] = { &range };
vkCmdBuildAccelerationStructuresKHR(cmd, 1, &info, ranges);`),
            tip("Compact large BLASs", "After construction, you can copy the structure to a smaller buffer via <code>vkCmdCopyAccelerationStructureKHR</code> with compact mode. For heavy meshes this saves a lot of memory at the cost of one extra pass."),
            warn("Do not modify vertex and index buffers while BLAS uses them, unless you rebuild the structure. The driver does not keep track of the contents of buffers — changing data without rebuilding produces false positives."),
            exercise("First BLAS", "Build BLAS for one mesh. List the structure size, scratch and device address. Check with validation whether the buffers have the correct usage flags and whether the barrier after construction is correct.", "BLAS is created without error", "Buffers have build input and device address flags", "The barrier includes a construction phase")
          ]),
          l("v10-02", "TLAS, instances and updating", 54, 60, "Top-level, transformations and refit.", [
            lead("TLAS does not contain geometry. Contains instances: transform, mask, custom index and BLAS reference. It combines multiple meshes into one scene that the shader can search through in one call."),
            h("Instance and transformation"),
            p("Each instance is <code>VkAccelerationStructureInstanceKHR</code>. The transformation is a 3 by 4 matrix in a row arrangement, without the last row. It's easy to make a mistake here: transposing or omitting the scale results in rays hitting a completely different place. An 8-bit mask allows you to exclude an instance from specific radii, and <code>instanceCustomIndex</code> moves the material index to the shader."),
            p("Instance data lies in a buffer with the device address. The TLAS geometry has the type <code>VK_GEOMETRY_TYPE_INSTANCES_KHR</code>, and you set <code>arrayOfPointers</code> to <code>VK_FALSE</code> because the instances are an array of structures, not an array of pointers. You build TLAS itself in the same way as BLAS, only with a different type."),
            code("C++", "populating the instance and building the TLAS", `VkAccelerationStructureInstanceKHR inst = {};
inst.transform = toTransformMatrix(worldMatrix); // 3 wiersze po 4 floaty
inst.instanceCustomIndex = materialIndex & 0xFFFFFF;
inst.mask = 0xFF;
inst.instanceShaderBindingTableRecordOffset = hitGroupIndex;
inst.flags = VK_GEOMETRY_INSTANCE_TRIANGLE_FACING_CULL_DISABLE_BIT_KHR;
inst.accelerationStructureReference = blasAddress;
memcpy(instanceData + i * sizeof(inst), &inst, sizeof(inst));

VkAccelerationStructureGeometryInstancesDataKHR instances = {};
instances.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_INSTANCES_DATA_KHR;
instances.arrayOfPointers = VK_FALSE;
instances.data.deviceAddress = instanceBufferAddress;

VkAccelerationStructureGeometryKHR tlasGeom = {};
tlasGeom.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_GEOMETRY_KHR;
tlasGeom.geometryType = VK_GEOMETRY_TYPE_INSTANCES_KHR;
tlasGeom.geometry.instances = instances;

VkAccelerationStructureBuildGeometryInfoKHR tlasInfo = {};
tlasInfo.sType = VK_STRUCTURE_TYPE_ACCELERATION_STRUCTURE_BUILD_GEOMETRY_INFO_KHR;
tlasInfo.type = VK_ACCELERATION_STRUCTURE_TYPE_TOP_LEVEL_KHR;
tlasInfo.mode = VK_BUILD_ACCELERATION_STRUCTURE_MODE_BUILD_KHR;
tlasInfo.geometryCount = 1;
tlasInfo.pGeometries = &tlasGeom;
tlasInfo.dstAccelerationStructure = tlas;`),
            h("Update and refit"),
            p("When only the instance transformation changes, you don't have to rebuild the entire TLAS from scratch. The <code>VK_BUILD_ACCELERATION_STRUCTURE_MODE_UPDATE_KHR</code> mode allows you to update an existing structure specifying it as the source and target. It's much cheaper, but the quality of the hierarchy degrades over time, so do a full rebuild every now and then. Changing the number of instances always requires a rebuild."),
            p("For animated meshes, BLAS can also be updated, but only if created with the <code>ALLOW_UPDATE_BIT_KHR</code> flag. The update does not change the topology — the number of triangles and indexes must remain the same. This limitation is a common source of errors with morph targets."),
            code("C++", "update instead of full build", `tlasInfo.mode = VK_BUILD_ACCELERATION_STRUCTURE_MODE_UPDATE_KHR;
tlasInfo.srcAccelerationStructure = tlas;
tlasInfo.dstAccelerationStructure = tlas;

VkAccelerationStructureBuildRangeInfoKHR range = {};
range.primitiveCount = instanceCount;
range.primitiveOffset = 0;
range.firstVertex = 0;
range.transformOffset = 0;

const VkAccelerationStructureBuildRangeInfoKHR* ranges[] = { &range };
vkCmdBuildAccelerationStructuresKHR(cmd, 1, &tlasInfo, ranges);`),
            tip("Sort instances by BLAS", "Place instances pointing to the same BLAS next to each other. This improves memory locality during construction and hits. On large stages the difference can be noticeable."),
            warn("TLAS update requires the same number of instances and the same data buffer. Resizing an array without rebuilding is undefined behavior that validation may not catch."),
            exercise("Instance scene", "Build a TLAS from several dozen instances of the same mesh, each with a different transformation. Then animate them and switch to update mode. Check whether the rays hit moving objects.", "Transformations are correct", "TLAS builds and updates", "Hits match the raster")
          ])
          ]
        },
        {
          title: "RT shaders",
          lessons: [
          l("v10-03", "Ray generation, closest hit and miss", 58, 60, "Payload, traceRayEXT and hit attributes.", [
            lead("The ray generation shader is the equivalent of the vertex shader for rays. It runs once per pixel or per sample, constructs a radius and calls <code>traceRayEXT</code>. The result comes back to him via payload."),
            h("Ray generation"),
            p("In GLSL you need the <code>GL_EXT_ray_tracing</code> extension. You get the position on the screen from <code>gl_LaunchIDEXT</code> and <code>gl_LaunchSizeEXT</code>. You declare payload via <code>layout(location = 0) rayPayloadEXT</code>. The <code>tmin</code> and <code>tmax</code> times determine the search range — a short range is often sufficient for shadows, reducing the number of tests."),
            p("Radius flags matter. <code>gl_RayFlagsOpaqueEXT</code> says there are no any-hit shaders, so the implementation can skip calling them. For shadows, use <code>gl_RayFlagsTerminateOnFirstHitEXT</code> because you are only interested in the fact of the shadow. The mask controls the instances that the ray even considers."),
            code("GLSL", "ray generation", `#version 460
#extension GL_EXT_ray_tracing : require

layout(location = 0) rayPayloadEXT vec3 payload;
layout(binding = 0) uniform accelerationStructureEXT topLevelAS;
layout(binding = 1, rgba8) uniform image2D outImage;

layout(push_constant) uniform Push {
  mat4 invViewProj;
  vec3 cameraPos;
} pc;

void main() {
  vec2 uv = (vec2(gl_LaunchIDEXT.xy) + 0.5) / vec2(gl_LaunchSizeEXT.xy);
  vec2 ndc = uv * 2.0 - 1.0;

  vec4 far = pc.invViewProj * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize(far.xyz / far.w - pc.cameraPos);

  payload = vec3(0.0);
  traceRayEXT(topLevelAS,
    gl_RayFlagsOpaqueEXT,
    0xFF,
    0, 0, 0,
    pc.cameraPos, 0.001,
    dir, 10000.0,
    0);

  imageStore(outImage, ivec2(gl_LaunchIDEXT.xy), vec4(payload, 1.0));
}`),
            h("Closest hit and miss"),
            p("Closest hit gets hit attributes. For triangles, these are the barycentric coordinates in <code>hitAttributeEXT vec2</code>. You can interpolate normal and UV from them and then calculate the illumination. The <code>gl_ObjectToWorldEXT</code> and <code>gl_WorldToObjectEXT</code> matrices are available in the shader, so you don't need to pass them manually."),
            p("Miss triggers when the beam hits nothing. This is a natural place for a background color or environmental sample. If miss does not save the payload, it will retain the value from the previous call — so always initialize the payload before tracking."),
            code("GLSL", "closest hit and miss", `#version 460
#extension GL_EXT_ray_tracing : require

// closest hit
layout(location = 0) rayPayloadInEXT vec3 payload;
hitAttributeEXT vec2 bary;

layout(binding = 2) uniform accelerationStructureEXT topLevelAS;
layout(binding = 3) uniform sampler2D albedoTex;

void main() {
  vec3 n = normalize(gl_ObjectToWorldEXT * vec4(0, 1, 0, 0)).xyz;

  vec3 lightDir = normalize(vec3(0.4, 0.8, 0.2));
  float ndl = max(dot(n, lightDir), 0.0);
  payload = vec3(ndl) + vec3(0.05);
}`),
            tip("Keep the payload small", "Payload is registers, not a structure in memory. A few floats are fine, a large structure with textures and arrays can drastically reduce occupancy. Pass heavier data through buffers and indices."),
            warn("Recursion in RT shaders is limited by <code>maxPipelineRayRecursionDepth</code>. Instead of a recursive path tracer, iterate in the ray generation shader or limit the depth to two or three levels."),
            exercise("First ray", "Write a ray generation shader that casts a ray from a camera and records the color of the hit. Add closest hit with simple shading and miss with background color. Run the RT pipeline and compare the silhouettes with the raster.", "The rays hit the geometry", "Miss gives background", "The image matches the raster")
          ]),
          l("v10-04", "SBT, denoiser i hybrydowy render", 56, 60, "Shader binding table and raster composition.", [
            lead("Shader binding table is an array of records that tells the GPU which shader to run for a given hit. This is the equivalent of descriptor sets for ray tracing — without it, the pipeline doesn't know where to look for code."),
            h("SBT and shader groups"),
            p("You create an RT pipeline with <code>vkCreateRayTracingPipelinesKHR</code>. You define groups as <code>VkRayTracingShaderGroupCreateInfoKHR</code>: general for ray generation and miss, triangles hit group for closest hit and any hit. Each group gets a handle, and the handles go into the SBT buffer."),
            p("The handle size comes from <code>VkPhysicalDeviceRayTracingPipelinePropertiesKHR::shaderGroupHandleSize</code>. You describe the individual SBT regions — ray generation, miss, hit and callable — with <code>VkStridedDeviceAddressRegionKHR</code>. Calculate loss and equalization from device properties, not from hardcoded values."),
            code("C++", "regiony shader binding table", `VkPhysicalDeviceRayTracingPipelinePropertiesKHR rt = {};
rt.sType = VK_STRUCTURE_TYPE_PHYSICAL_DEVICE_RAY_TRACING_PIPELINE_PROPERTIES_KHR;

uint32_t handleSize = rt.shaderGroupHandleSize;
uint32_t handleAlign = rt.shaderGroupHandleAlignment;
uint32_t baseAlign = rt.shaderGroupBaseAlignment;
uint32_t stride = alignUp(handleSize, handleAlign);
uint32_t regionSize = alignUp(stride * groupCount, baseAlign);

VkStridedDeviceAddressRegionKHR raygen = {};
raygen.deviceAddress = sbtAddress;
raygen.stride = stride;
raygen.size = regionSize;

VkStridedDeviceAddressRegionKHR miss = raygen;
miss.deviceAddress = sbtAddress + regionSize;

VkStridedDeviceAddressRegionKHR hit = raygen;
hit.deviceAddress = sbtAddress + 2 * regionSize;

VkStridedDeviceAddressRegionKHR callable = {};
vkCmdTraceRaysKHR(cmd, &raygen, &miss, &hit, &callable,
  width, height, 1);`),
            h("Denoiser i hybryda"),
            p("One ray per pixel produces noise. Instead of counting hundreds of samples per frame, you render with a low sample count and smooth the result with a denoiser. A good denoiser needs cues: normals, depth, motion vectors, and albedo. You already have this data from the G-buffer, so the hybrid renderer gets the best of both worlds."),
            p("Hybrid is the most practical approach. You rasterize the visibility of the foreground because it is fast and stable, and you use ray tracing to count shadows, reflections and ambient occlusion. Make reflections at half resolution and smooth them out, because full resolution is rarely profitable. Then you compose layers exactly as in the modern rendering course."),
            code("GLSL", "RT reflection composition with raster", `#version 450

layout(location = 0) in vec2 vUV;
layout(location = 0) out vec4 outColor;
layout(binding = 0) uniform sampler2D rasterColor;
layout(binding = 1) uniform sampler2D rtReflection;
layout(binding = 2) uniform sampler2D materialTex;

void main() {
  vec3 base = texture(rasterColor, vUV).rgb;
  vec4 mat = texture(materialTex, vUV);
  vec3 reflection = texture(rtReflection, vUV).rgb;

  float fresnel = pow(1.0 - mat.a, 5.0);
  float strength = mix(0.02, 0.6, mat.r) * fresnel;
  vec3 color = base + reflection * strength;
  outColor = vec4(color, 1.0);
}`),
            tip("Start with the shadows", "RT shadows are the simplest and most visible effect. One radius per pixel, short range and the terminate on first hit flag give soft, correct overrides without a denoiser. Add reflections and global illumination later."),
            warn("SBT must be built according to the order of groups in the pipeline. Mixing up the hit group offset results in either no hits or calling the wrong shader — and validation will not always catch it."),
            exercise("Hybrydowy render", "Leave the G-buffer rasterization and use ray tracing to count shadows and reflections at half the resolution. Overlay the result on the image and add a simple bilateral denoiser. Compare the cost of the cage to the non-RT version.", "RT shadows are stable", "Reflections do not flicker", "Frame time measured and compared")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: ray tracing in Vulkan",
      questions: [
        {
          q: "What is BLAS?",
          options: ["Raster index buffer", "A list of scene instances", "Shader table in pipeline", "Acceleration structure for one geometry"],
          answer: 3,
          explain: "BLAS describes a single geometry. TLAS stores instances pointing to BLASs."
        },
        {
          q: "What is the shader binding table for?",
          options: ["For GLSL compilation", "To indicate shaders triggered for rays and hits", "For vertex memory allocation", "For tonemapping"],
          answer: 1,
          explain: "SBT maps shader groups to records used by traceRayEXT."
        },
        {
          q: "Co robi traceRayEXT w shaderze ray generation?",
          options: ["Sends a radius to the acceleration structure and returns the result via payload", "Compiles the RT pipeline", "Builds TLAS", "Copies a vertex buffer"],
          answer: 0,
          explain: "traceRayEXT starts accelerator search; the hit result is returned in the payload."
        },
        {
          q: "Why is a denoiser used in ray tracing?",
          options: ["To increase the number of samples per frame", "To build BLAS faster", "To smooth grain with low sample counts", "To replace shader miss"],
          answer: 2,
          explain: "Denoiser uses G-buffer cues to remove noise within a limited sample budget."
        }
      ]
    }
  });
})();
