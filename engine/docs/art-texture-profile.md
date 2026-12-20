<!-- SPDX-License-Identifier: MIT -->
# 角色贴图分档与实测

适用于已经审查的单文件 GLB 2.0。离线打包使用 Python 3、Pillow 9.1 以上及其 WebP 编解码器。验收使用仓库已有的 esbuild、Playwright 和 Chromium。游戏端无需新增依赖。当前角色导入器接受 JPEG、PNG、WebP，Three.js 可解析 EXT_texture_webp。KTX2 需要另接转码器和加载器，当前未采用。

## 从同一母版生成

在 `engine/` 目录运行。把有权处理的母版路径填入 SOURCE，每次使用新的输出目录。所有结果留在本地。脚本拒绝覆盖现有文件。

~~~sh
SOURCE=/absolute/path/to/rig.glb
OUT=local/texture-check-01
mkdir -p "$OUT"
node scripts/art/texture-profile.mjs "$SOURCE" "$OUT/balanced.glb" --profile balanced
node scripts/art/texture-profile.mjs "$SOURCE" "$OUT/lite.glb" --profile lite
node scripts/art/check-textures.mjs "$SOURCE" "$OUT/balanced.glb" "$OUT/lite.glb" "$OUT/qa"
node --import tsx --test tests/art-texture-profile.test.ts
~~~

默认把首个带基色贴图的材质视为主材质。角色与服装顺序不同时，两条打包命令均可加 `--primary 2` 指定第三个材质。共用图片只处理一次，优先保留主材质细节。尺寸是长边上限，保持比例且不放大。

| 档位 | 主基色 | 其他颜色 | 法线 | 金属度、粗糙度等 | 全部可缩放辅图合计目标 |
|---|---:|---:|---:|---:|---:|
| balanced | 4096 | 1536 | 1024 | 512 | 32 MiB |
| lite | 2048 | 1024 | 1024 | 512 | 16 MiB |

主图不占辅图额度。衣物较多时按估算显存等比缩小辅图。受保护的图片和兼容回退图保留原件，可能超过预算，检查输出 JSON 中的 keep 字段。每份报告列出源文件和衍生文件的 SHA-256、逐图尺寸与字节数。

工具只重排二进制偏移、替换图片内容，并按需登记 WebP 来源。输出前核对材质索引、骨架、形态、动画、UV、所有非图缓冲区及 JSON 来源字段。带 JPEG 注释或扩展元数据、PNG 文本、WebP EXIF/XMP 等附加块的图按原字节保留。未知的像素级隐形水印无法靠文件结构验证，可重复指定 `--keep-image 0` 等选项，按 images 数组中的索引原样保留已知含此类标记的图片。工具不裁切或擦除标记。

## 同机位验证

在 Apple M5 Max、Chromium 156、ANGLE Metal 上，用项目的 importModel 读取内存中的文件，固定绑定姿态、光照、28° 视场和 640 × 640 画布。正面和侧面距目标 0.72 米，全身 3.96 米。每次先预热，再按六种排列各测一次，以下取两轮共 12 次中位数。首帧从导入开始到同步读回首帧像素，包含解析、解码、骨架处理、上传和渲染，不计网络。未在实体手机上计时。

| 样本 | 档位 | GLB MB | 贴图 MiB | 导入 ms | 首帧 ms | 正脸 SSIM | 侧脸 SSIM | 全身 SSIM |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Lin | 原始 | 9.15 | 256 | 58.0 | 223.5 | 1 | 1 | 1 |
| Lin | balanced | 6.57 | 92 | 54.5 | 187.3 | 0.9967 | 0.9969 | 0.9994 |
| Lin | lite | 3.87 | 28 | 18.2 | 61.1 | 0.9831 | 0.9868 | 0.9989 |
| Qiao | 原始 | 9.30 | 256 | 59.2 | 231.6 | 1 | 1 | 1 |
| Qiao | balanced | 6.70 | 92 | 55.8 | 185.6 | 0.9970 | 0.9968 | 0.9991 |
| Qiao | lite | 3.83 | 28 | 19.0 | 62.5 | 0.9826 | 0.9873 | 0.9985 |

显存按实际加载的材质贴图、RGBA8 与 mip 各层尺寸估算，不含 CPU 副本、帧缓冲和驱动开销。SSIM 在前景内按 8 × 8 亮度窗口计算。报告另列 RGB 峰值信噪比、95 分位通道误差与透明度变化。两人三个机位的透明度变化均为零。

近景优先 balanced，主基色保留原始 JPEG。lite 近看眉毛与发丝偏软，正脸 95 分位通道误差为 5/255，全身为 1/255。手机常规视角优先 lite。试过全 WebP，2K 主图可再省约 0.45 MB，但本机首帧约 81 ms，近脸细节也略逊于 2K JPEG。两档最终只对需缩小的非 JPEG 颜色图和辅助图使用 WebP。
