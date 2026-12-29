# 近景道路与车辆环境反射

这两项贴图来自 Poly Haven，以 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布，见 [Poly Haven 资产许可](https://polyhaven.com/license)。选装包已经包含处理后的贴图，游戏运行期间直接读取本地资源。

| 包内文件 | 来源 | 处理方式 |
| --- | --- | --- |
| `assets/asphalt-01-pbr.webp` | [Asphalt 01](https://polyhaven.com/a/asphalt_01)，Charlotte Baglioni 摄影，Dario Barresi 处理 | 将四张 1K PNG 合为 1024 × 1024 的 WebP 数据贴图 |
| `assets/park-parking.hdr` | [Park Parking](https://polyhaven.com/a/park_parking)，Andreas Mischok | 1024 × 512 的 Radiance HDR 环境贴图，供车辆近景反射使用 |

[路面着色器](src/roadsPBR.js) 在已有沥青表面按世界坐标采样，基本周期为 2.1 米。24 米内显示完整近景层，24 至 40 米逐渐淡出。纹理的亮度混合漫反射和环境遮蔽，色差表示 OpenGL 切线法线的 X、Y 分量，Alpha 保存粗糙度。纹理采用有损压缩。地形、车道和碰撞数据保持原样。

[反射模块](src/reflections.js) 用宿主的 HDRLoader 读取环境贴图。需要核对原图时，在 [Park Parking 下载清单](https://api.polyhaven.com/files/park_parking) 中选取 1K HDR，并以包内文件名保存到独立目录。当前文件的 SHA-256 为 `5f9b4c3b59264bfcf3d4b0b31c430cf62519b3840fea6ed206a6ab85d42e9d08`。

## 重建路面贴图

以下使用 PowerShell 7、Node.js 24 和 sharp 0.34.5。先将 `$commandRoot` 设为 `engine/optional/command/` 的绝对路径，再进入仓库外的新空目录。原图文件名来自 [Asphalt 01 下载清单](https://api.polyhaven.com/files/asphalt_01)。已有四张原图时，跳过下载循环。

```powershell
npm install --prefix . --ignore-scripts --no-audit --no-fund --no-save sharp@0.34.5
if ($LASTEXITCODE) { throw 'sharp 安装失败' }
foreach ($kind in 'diff','ao','nor_gl','rough') {
    $name = "asphalt_01_${kind}_1k.png"
    Invoke-WebRequest "https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/asphalt_01/$name" -OutFile $name
}
node "$commandRoot/tools/packAsphalt.cjs" ./asphalt-01-pbr.webp
if ($LASTEXITCODE) { throw '路面贴图生成失败' }
Get-FileHash ./asphalt-01-pbr.webp,"$commandRoot/assets/asphalt-01-pbr.webp" -Algorithm SHA256
```

[转换脚本](tools/packAsphalt.cjs) 从当前目录读取四张 PNG，检查尺寸和解码长度，并计算亮度、法线与粗糙度的相关性。输出文件必须尚不存在。包内 WebP 为 712,266 字节。摘要不一致时先检查原图、sharp 和平台编码库版本，保留当前文件作对照。
