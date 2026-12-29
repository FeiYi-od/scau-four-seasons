# 飞行器模型的来源与复建

直-20、UH-1H、F-16C 的建模程序和自绘仪表底图来自 FeiYi-od 的[《飞越五山》PR #75](https://github.com/KevinYoung-Kw/scau-wushan/pull/75)，固定到 [1780737e 的 models/wushan-flight](https://github.com/FeiYi-od/scau-four-seasons/tree/1780737e42964f1e3f78a663d54fb1616080bb72/models/wushan-flight)。建模程序、仪表底图、衍生机体和转换程序沿用 GPL-3.0-only。见 [COPYING](aircraft/COPYING)、[原模型的依据与估算](aircraft/MODELS.md)及 [建模源码](aircraft/modeling/)。

## 兵棋适配

2026-12-27 的适配使用 [export.py](aircraft/export.py) 生成三份 GLB，再由 [bakeAircraft.cjs](bakeAircraft.cjs) 读取以米为单位、Y 轴向上的 glTF 网格。转换时省略部分内舱和机件，合并材质颜色与顶点色，保留直升机主旋翼和尾桨的独立轴心。每架机生成两档网格，位置以毫米量化。[运行时加载器](src/airRenderer.js) 直接读取 `.air`。飞行控制、声音和演习逻辑由兵棋提供。

## 在独立目录重建

普通构建直接使用 `assets/` 中的三份机体。需要重新导出时，使用带 glTF 2.0 导出器的 Blender 和 Node.js 24。上游说明记录的是 Blender 5.2.2 LTS，兵棋适配记录使用 5.3.1。两个版本的导出结果可能有差异。

在已安装引擎依赖的工作树中，从 `engine/optional/command/` 打开 PowerShell 7。将 `$work` 设为仓库外新建的空目录。引擎的 [依赖锁文件](../../package-lock.json) 固定了 Three.js 0.187.0 和 meshoptimizer 1.0.1。仅在建模副本里安装 pngjs。

```powershell
$commandRoot = (Get-Location).Path
$engine = (Resolve-Path ../..).Path
$air = Join-Path $work 'aircraft'
$out = Join-Path $work 'meshes'
Copy-Item -LiteralPath ./aircraft -Destination $air -Recurse
Push-Location $air
try {
    npm install --prefix . --ignore-scripts --no-audit --no-fund --no-save pngjs@7.0.0
    if ($LASTEXITCODE) { throw 'pngjs 安装失败' }
    blender --factory-startup -b --python-exit-code 1 -P export.py
    if ($LASTEXITCODE) { throw 'GLB 导出或校验失败' }
    node "$commandRoot/bakeAircraft.cjs" $air $engine $out
    if ($LASTEXITCODE) { throw '机体转换失败' }
    foreach ($model in 'Z-20','UH-1H','F-16C') {
        Get-FileHash "$out/$model.air","$commandRoot/assets/$model.air" -Algorithm SHA256
    }
} finally {
    Pop-Location
}
```

默认导出命令调用 [validate.py](aircraft/validate.py) 校验 `build/` 下的 GLB，跳过渲染。导出会替换同名 GLB，所以只在副本中运行。转换工具以独占方式新建 `.air`，不要重复使用已有输出目录。

| 文件 | 当前字节数 | 近景三角面 | 远景三角面 |
| --- | ---: | ---: | ---: |
| `assets/Z-20.air` | 999,616 | 42,960 | 2,810 |
| `assets/UH-1H.air` | 904,579 | 39,222 | 2,972 |
| `assets/F-16C.air` | 783,886 | 32,862 | 2,771 |

面数来自各档文件头中所有网格块的索引数之和除以三，包括旋翼。摘要不同应先核对工具版本、输出面数、外观和旋翼轴心，再决定是否更新机体。
