# 黄河路与粤汉路的近景路面

纹理来自 Poly Haven 的 [Asphalt 01](https://polyhaven.com/a/asphalt_01)，Charlotte Baglioni 摄影，Dario Barresi 处理。[Poly Haven 资产许可](https://polyhaven.com/license)为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。本演示使用公开下载的 1K 版本，保留现有校园道路、地形、标线和车辆碰撞数据。

## 应用范围

原引擎已标为沥青的向上表面，在镜头 24 米以内显示完整近景层，24 到 40 米平滑过渡到原有程序材质。地表采样沿世界坐标固定，以约 2.1 米为基本周期，叠加旋转后的较大尺度以减弱重复感。法线改变光照响应，粗糙度影响反射，接触阴影、修补带和路缘细节沿用原先的计算。图像只在本地读取。将链接参数设为 `surface=0` 可关闭新层，贴图缺失时自动使用原效果。

单张 `assets/asphalt-01-pbr.webp` 为 1024 × 1024 的数据贴图，约 696 KiB。它将漫反射亮度与环境遮蔽混合后存进亮度通道，用色差存储 OpenGL 切线法线 XY 分量，用未预乘的 Alpha 存储粗糙度。色相沿用校园路面。压缩会损失部分细小法线细节。纹理只增加一个采样器，带完整 mip 链时约占 5.33 MiB 显存。材质释放时同步释放贴图。

## 离线复建

游戏运行不需要原始 PNG 或处理工具。要重建贴图，可在新的临时工作目录中使用 Node 24 和 sharp 0.34.5。将 `$src` 设为本包 source 目录的绝对路径。以下文件来自该素材[公开下载列表](https://api.polyhaven.com/files/asphalt_01)。

```powershell
Set-Content -Encoding utf8 package.json '{"name":"wushan-asphalt-tools","private":true}'
npm install --ignore-scripts --save-exact --no-audit --no-fund sharp@0.34.5
foreach ($kind in 'diff','ao','nor_gl','rough') {
  $name = "asphalt_01_${kind}_1k.png"
  Invoke-WebRequest "https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/asphalt_01/$name" -OutFile $name
}
node "$src/packAsphalt.cjs" ./asphalt-01-pbr.webp
```

脚本校验原图尺寸、输出解码长度和主要通道的相关性，只写入新文件。将结果放到新构建的 assets 目录，由站点或选装包的资源清单提供。
