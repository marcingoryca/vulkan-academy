/* PRISM — English course: Resources and memory (core) */
window.WIZJA_LANG = "en";
(function () {
  const { p, h, lead, list, steps, tip, warn, note, keys, quote, code, exercise, l, c } = window.VD;

  c({
    id: "zasoby",
    title: "Resources and memory",
    subtitle: "Leak-free buffers, images, allocations and transfers.",
    level: "Basics+",
    hours: 3,
    palette: ["#0ea5e9","#8b5cf6"],
    motif: "memory",
    icon: "layers",
    description: "Explicit memory management in Vulkan: resource requirements, memory types, staging, image layouts and VMA. You will learn to consciously choose device-local memory and safely transfer data from the CPU to the GPU.",
    outcomes: [
      "You create VkBuffer and VkImage and select the memory type.",
      "You are transferring through the staging buffer with the correct barriers.",
      "You use VMA and understand your memory budget."
    ],
    modules: [
        {
          title: "Buffers and memory",
          lessons: [
          l("v3-01", "VkBuffer, VkDeviceMemory and requirements", 54, 60, "vkGetBufferMemoryRequirements and selecting memory type index.", [
            lead("In Vulkan, a buffer is just a description of its shape and purpose. The data is in a separate VkDeviceMemory, which you assign to the buffer. This separation is fundamental: it allows you to share memory, but requires understanding the requirements and alignment."),
            p("VkBufferCreateInfo specifies the size, usage and sharing mode. The usage flags are a contract: if the buffer is to be copied, it needs TRANSFER_DST, and if the vertex shader is to read it, it needs VERTEX_BUFFER. Thanks to them, the controller can select the appropriate type of memory and the optimal layout. After you create a buffer, you don't know its requirements yet — you query them with <code>vkGetBufferMemoryRequirements</code>."),
            h("Requirements, alignment and memory type"),
            p("VkMemoryRequirements contains three numbers: size, alignment and memoryTypeBits. size is the actual allocation size, often larger than requested. alignment tells you what offset you can attach the buffer to if you allocate many resources in one block. memoryTypeBits is a mask of allowed memory types — not an index. You need to go through <code>VkPhysicalDeviceMemoryProperties.memoryTypes</code> and select the first type that is in the mask and has the required flags."),
            p("For static data on the GPU you want <code>VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT</code>. For staging — HOST_VISIBLE, preferably with HOST_COHERENT so you don't have to manually clear the ranges. Device-local memory is also host-visible on integrated cards, but don't assume this: ask about the properties, not the card name."),
            code("C++", "buffer, requirements and allocation", `VkBufferCreateInfo info = { VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO };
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
  // no matching type — do not continue
}

VkMemoryAllocateInfo alloc = { VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO };
alloc.allocationSize = req.size;
alloc.memoryTypeIndex = typeIndex;

VkDeviceMemory memory = VK_NULL_HANDLE;
vkAllocateMemory(device, &alloc, nullptr, &memory);
vkBindBufferMemory(device, buffer, memory, 0);`),
            p("With multiple buffers in one allocation, the offset must be a multiple of the alignment of the given resource. It's easy to make an error, so it's worth writing an auxiliary function that rounds the offset up. On the other hand, each separate allocation has a cost and a limit on the number of VkDeviceMemory objects — which is why large engines and VMAs group resources into blocks."),
            tip("Don't guess the memory index", "Index 0 is not universal. On one tab it means device-local, on another it means host-visible. Always count it against memoryTypeBits and propertyFlags and log the result at startup — that's one line that saves hours on other hardware."),
            warn("memoryTypeBits is a mask, not a number. Check the bit by shifting 1u left by index. Comparing type with a mask without offset gives you random hits and allocations in memory that you can't map or that isn't visible to the GPU."),
            exercise("Allocation with control", "In Visual Studio, add a function that creates a VkBuffer with the given usage, get the requirements and select the memory type for the DEVICE_LOCAL flag. List size, alignment and memoryTypeBits. Then make a version for HOST_VISIBLE and compare the selected indexes.", "Buffer and memory are created without error", "The type selection is justified by flags", "Log shows requirements")
          ]),
          l("v3-02", "Staging, mapping and transfers", 50, 60, "One-time commands, copy and transfer barriers.", [
            lead("Device-local memory is fast for the GPU, but usually invisible to the CPU. You must first save the data to the staging buffer in the host-visible memory and then copy it to the target resource using the GPU command."),
            p("Staging buffer is a regular VkBuffer with TRANSFER_SRC flag and HOST_VISIBLE memory. You map it via <code>vkMapMemory</code>, copy the bytes via memcpy and unmap it. If the memory is not HOST_COHERENT, you must call <code>vkFlushMappedMemoryRanges</code> before unmapping or after saving for the driver to see the changes. For HOST_COHERENT flush is not necessary, but it won't hurt if the scope is correct."),
            h("One-time copy command"),
            p("You don't need a full frame loop for transfer. Create a command pool with the TRANSIENT flag, allocate one command buffer, start it with ONE_TIME_SUBMIT, call <code>vkCmdCopyBuffer</code> and end it. Submit on the transfer or graphics queue and wait for the fence. Only when finished can you destroy the staging buffer — the GPU does not copy data immediately after calling the function."),
            code("C++", "staging: map and memcpy", `VkBufferCreateInfo stagingInfo = { VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO };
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
            h("Post-copy barrier"),
            p("After vkCmdCopyBuffer, the transfer record must be visible to the next stage. Insert <code>VkBufferMemoryBarrier</code> with srcAccess TRANSFER_WRITE and dstAccess depending on the purpose: VERTEX_ATTRIBUTE_READ for vertex buffer, INDEX_READ for indexes, SHADER_READ for uniforms and storage. The source stage is TRANSFER, the destination stage is VERTEX_INPUT or SHADER. Without this barrier, the controller may perform a read before the write is completed."),
            code("C++", "copy and barrier to vertex input", `VkCommandBufferBeginInfo begin = { VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO };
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
            note("When not to wait for the fence", "For large transfers, do not block the CPU immediately. Submit a copy, save the fence, and return to it only before using the resource for the first time. In a simple loader waiting is fine, but in a frame loop it's better to use a transfer queue and a frame counter."),
            tip("Map once, copy once", "For multiple buffers of one type, create one larger staging buffer and copy the regions. Mapping and unmapping per object is expensive, and the driver still needs to synchronize memory access."),
            warn("Don't leave the staging buffer permanently mapped for no reason, and especially don't free it while the GPU can still make a copy. Destroying a resource in use is a classic error that validation will catch, but without it you'll get a driver crash."),
            exercise("Upload the first buffer", "In Visual Studio, write a function that uploads data to the vertex buffer via staging. Use a one-time command buffer, a TRANSFER barrier to VERTEX_INPUT and a fence. Check in validation that no barrier is missing.", "Staging is HOST_VISIBLE", "The copy goes to DEVICE_LOCAL", "Fence closes the transfer before use")
          ])
          ]
        },
        {
          title: "Images and allocators",
          lessons: [
          l("v3-03", "VkImage, layouts and image views", 52, 60, "Tiling, usage, layout transitions and image views.", [
            lead("An image in Vulkan has format, size and tiling, but its data is only available if you set the correct layout. Layout is not cosmetic — it describes how the GPU can read and write image memory."),
            p("VkImageCreateInfo specifies the image type, format, extent, number of mipmaps and layers, sampling and usage. For the texture from the file you will select TRANSFER_DST and SAMPLED, and for the render target COLOR_ATTACHMENT. OPTIMAL tiling allows the driver to arrange data for GPU access; LINEAR is predictable but slower and mainly used for reading on the CPU. initialLayout UNDEFINED says the content is irrelevant and can be overwritten."),
            h("Tiling, usage and allocation"),
            p("After creating the image, you download <code>vkGetImageMemoryRequirements</code>, select the memory type and bind with <code>vkBindImageMemory</code>. The image does not have its own memory — just like the buffer, it must get a fragment of VkDeviceMemory. Please note image size limitations and that some formats require <code>vkGetPhysicalDeviceImageFormatProperties</code> to be checked."),
            code("C++", "creating an image and connecting memory", `VkImageCreateInfo info = { VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO };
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
            h("Layout is not a format"),
            p("Format describes how to interpret pixels. The layout describes the access state: whether the image is a transfer target, a reading texture, or a color target. You perform the transition through VkImageMemoryBarrier, specifying the old and new layout, access masks and subresource scope. For a new image you can go with UNDEFINED, but after that you are no longer allowed to use UNDEFINED as a source — the GPU doesn't have to keep the contents."),
            p("The two barriers in a typical upload are UNDEFINED to TRANSFER_DST_OPTIMAL before the copy and TRANSFER_DST_OPTIMAL to SHADER_READ_ONLY_OPTIMAL after the copy. The second one must have srcAccess TRANSFER_WRITE and dstAccess SHADER_READ, and the stages must have TRANSFER and FRAGMENT_SHADER. If an image has multiple mipmaps, the scope includes all levels unless you switch them separately."),
            code("C++", "two layout barriers", `VkImageMemoryBarrier toTransfer = { VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER };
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

// here vkCmdCopyBufferToImage

VkImageMemoryBarrier toShader = toTransfer;
toShader.oldLayout = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
toShader.newLayout = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
toShader.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
toShader.dstAccessMask = VK_ACCESS_SHADER_READ_BIT;

vkCmdPipelineBarrier(cmd,
  VK_PIPELINE_STAGE_TRANSFER_BIT,
  VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
  0, 0, nullptr, 0, nullptr, 1, &toShader);`),
            h("Image view interprets the image"),
            p("VkImageView tells how the shader or framebuffer should read the image: as 2D, cube, array, with a specific format and mipmap range. The same VkImage can have several views — for example, a separate view for each mipmap level. For a regular texture, VIEW_TYPE_2D, the COLOR aspect, and the full range of levels are enough."),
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
            tip("Plan layouts in advance", "Draw a simple string: UNDEFINED, TRANSFER_DST, SHADER_READ. Any use of the image in a different capacity requires a transition. The fewer layouts, the fewer barriers and less room for error."),
            warn("UNDEFINED does not mean zeroed. The image in this layout may contain junk and the driver has the right to optimize it. Do not read an image before first navigating to a layout where reading is allowed."),
            exercise("Texture without substance", "In Visual Studio, create a 256 by 256 VkImage in the R8G8B8A8_SRGB format, connect the device-local memory, go to TRANSFER_DST_OPTIMAL and back to SHADER_READ_ONLY_OPTIMAL. Create an image view and check the validation report.", "Image and memory are created", "Both barriers are correct", "Image view has the correct scope")
          ]),
          l("v3-04", "VMA and allocation strategies", 48, 60, "Suballocations, memory budget and defragmentation.", [
            lead("Manual VkDeviceMemory quickly leads to hundreds of allocations and fragmentation. Vulkan Memory Allocator, or VMA, groups resources into larger blocks, tracks usage, and helps you respond when memory is running low."),
            p("VMA does not replace the Vulkan API — it is a header library that creates VkDeviceMemory and binds resources underneath. You work with VmaAllocation, which describes a fragment of a block. With suballocations, thousands of buffers can share a dozen allocations, which reduces driver overhead and bypasses the <code>maxMemoryAllocationCount</code> limit, which is often several thousand."),
            h("Suballocations instead of thousand allocations"),
            p("VmaAllocatorCreateInfo binds the allocator to instance, physical device and device. With Vulkan 1.3, set <code>vulkanApiVersion</code> so that VMA can use the newer features. To create a resource you use <code>vmaCreateBuffer</code> with VmaAllocationCreateInfo: usage AUTO selects the memory type based on buffer flags, and flags such as DEDICATED_MEMORY force separate allocation for large targets."),
            p("For staging, enable HOST_ACCESS_SEQUENTIAL_WRITE with usage AUTO and map with <code>vmaMapMemory</code>. VMA can then select the host-visible memory and synchronize it accordingly. Don't assume that every buffer with the TRANSFER_SRC flag will end up in the same heap — the allocator is guided by actual usage and available types."),
            code("C++", "VMA allocator and buffer", `VmaAllocatorCreateInfo allocatorInfo = {};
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
            h("Budget and defragmentation"),
            p("VMA can report budget per heap via <code>vmaGetHeapBudgets</code>. The VmaBudget structure contains usage, budget and statistics. Compare usage with budget, not with the size of the entire card memory — the system and other applications also use it. The <code>VK_EXT_memory_budget</code> extension gives more accurate data, and the VMA_ALLOCATOR_CREATE_EXT_MEMORY_BUDGET_BIT flag allows VMA to use it."),
            list(
              "<strong>Dedicated allocations</strong> — for large textures, render targets and buffers, where suballocation does not help.",
              "<strong>Linear Blocks</strong> — For resources of similar size and lifetime, such as single-level meshes.",
              "<strong>Staging ring</strong> — several host-visible buffers used cyclically every frame.",
              "<strong>Pools</strong> — When you create and destroy many small resources with the same characteristics."
            ),
            p("Defragmentation only makes sense when you're really short of memory and you have a lot of small, floating allocations. VMA can move the contents of blocks, but this is an expensive operation and requires synchronization with the GPU. Check your budget and statistics first, then decide — premature defragmentation does more harm than good."),
            note("When not to use VMA", "In a small prototype with a dozen or so resources, manual allocations are more readable and easier to debug. VMA starts earning money when there are hundreds or thousands of resources and you need statistics and a release strategy."),
            tip("Name the allocations", "VMA allows you to set the allocation name via VmaAllocationInfo. When combined with debug utils, the names go to tools and reports. When there is a leak, you immediately see whether the problem is with textures, meshes or staging."),
            warn("Do not mix manual allocations with VMA on the same resource. If you bind memory via vkBindBufferMemory, do not pass this buffer to vmaDestroyBuffer. Choose one strategy for a given asset and stick to it for the rest of the object's life."),
            exercise("Budget in practice", "In Visual Studio, add a VMA, create an allocator and allocate several buffers of different sizes. Print vmaGetHeapBudgets before and after allocation. Check that the small buffers share a block and the large one with the DEDICATED flag gets a separate allocation.", "Allocator is created with a budget", "Buffers have correct usage", "The log shows the difference between usage and budget")
          ])
          ]
        }
    ],
    quiz: {
      title: "Quiz: Resources and Memory",
      questions: [
        {
          q: "How to choose memory type index for a new buffer?",
          options: ["Always use index 0", "Take the index from the size field of the requirements", "Combine memoryTypeBits with the property flags and select the matching type", "Copy the index from the first buffer created"],
          answer: 2,
          explain: "memoryTypeBits is a mask of allowed types. You iterate over memoryTypes, check the bit and the required flags such as DEVICE_LOCAL or HOST_VISIBLE."
        },
        {
          q: "What is the staging buffer used for?",
          options: ["To write data from the CPU to the HOST_VISIBLE memory and copy it to the DEVICE_LOCAL resource", "For direct rendering to window", "For SPIR-V compilation", "To store pipeline state"],
          answer: 0,
          explain: "The CPU writes to host-visible memory and the GPU copies the data to fast device-local memory via vkCmdCopyBuffer or vkCmdCopyBufferToImage."
        },
        {
          q: "What does image layout describe in Vulkan?",
          options: ["The number of color channels", "Pixel format in the source file", "Texture compression level", "Access status and image memory usage by the GPU"],
          answer: 3,
          explain: "Layout determines whether the image is a transfer target, a reading texture, or a color target. The change requires a barrier with the correct access masks."
        },
        {
          q: "What does the VMA do?",
          options: ["Compiles GLSL shaders into SPIR-V", "Suballocates large blocks of memory and manages multiple resources and budget", "Replaces swapchain", "Creates a surface for a window"],
          answer: 1,
          explain: "Vulkan Memory Allocator groups resources into larger VkDeviceMemory, tracks usage, reports budget and helps reduce fragmentation."
        }
      ]
    }
  });
})();
