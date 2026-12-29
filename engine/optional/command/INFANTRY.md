# 校园地形与地面导航

在 `engine/` 运行 `node scripts/build.mjs --community --map=campus` 即可。构建器把本次发布使用的同一个校园对象交给[兵棋编译器](tools/terrain.mjs)，在内存中生成选装包。无需安装额外的建模软件或维护一份独立地图。运行时不访问仓库，不在开局时重算全校导航。

## 从装配到推演

1. [地表采样](tools/surface.mjs) 通过 `surfaceFor(def)` 读取已装配的地形、接触层、树木和道路。按接触页对象去重，加入校园地块的闭合外墙。以路面和桥面为准一次性取高，保留墙面相对高度和水域禁区。平面坐标量化到 2 厘米，高程量化到 1 厘米。全校格网每米一个样本。
2. 对窄墙做腰高相交测试，先收紧步行净空，再生成步行图。树干和可通行路肩分开计算，只对已可通行的格点复核宽度。[部署检查](tools/placements.mjs) 按同一张图检查双方目标、出生区和增援点。重车线路有断口时，仅在已有车道上复核 1.50 至 1.65 米之间的模糊净空。检查水域、高差、32 个方向和三层射线。墙面、地表和不可通行标记均保持原样。
3. 地形切断原位置时，目标仅在 24 米内重定位，部署点仅在 16 米内重定位，保留阵营、部署区及邻近点间距。无有效位置、坐标范围变化、量化越界都会中止打包，并报告原因。[演习障碍](tools/scenery.mjs) 依据新位置、坡度和通行空间重新放置。
4. [编码器](tools/packCampus.mjs) 对原始 WSPH v2 缓冲做无损编码，并执行解码逐字节比对。[分层路网](src/campusRoute.js) 和 [Recast 步行图](tools/bakeInfantry.mjs) 使用同版净空。步行图按 400 米分块，边缘多采样 12 米，再核对跨块连接。运行时仍逐段复核净空和地表。
5. [俯视图和投影轮廓](tools/plate.mjs) 复用主程序校验通过的航拍板，远景使用主程序同步生成的外景数据。开发构建主动省略航拍板时，现场生成标注为「地形简图」的道路与高程图。已声明的航拍板损坏时中止打包。
6. 构建日志的 `Command terrain` 记录地图摘要、校园版本、几何数量、通路、重定位点及复核过的断口。进入时核对宿主版本、几何、基础接触、导航和有序接触层。战局进度按实际推演数据的摘要分开保存。只改外观时可继续兼容的进度，地形改变时保留原槽。

## 范围和验证

地图范围沿用五山校园。桥面与桥下共享平面坐标时，兵棋的单层格网优先选择桥面。室内楼层、屋顶和任意多层通行没有接入这张图。建筑地块仍按演习规则封闭底层。改动地形源文件后，需要先按[地表装配](../../docs/map-assembly.md)完成宿主装配，更新相应的地形和航拍资料，再构建。

在 `engine/` 运行 `node --import tsx --test optional/tests/command.test.ts`。测试会从当前校园重新构建，核对实际高度、四类宽度的双向连通、接触层错版拒绝、存档隔离和窄墙遮挡。换地图后还应按变更地点实测三维场景和双向通行。

## 工具来源

离线生成使用 Isaac Mason 的 [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) [0.44.0](https://www.npmjs.com/package/recast-navigation/v/0.44.0)（MIT）及底层 [Recast Navigation](https://github.com/recastnavigation/recastnavigation/blob/main/License.txt)（zlib）。生成参数见脚本中的 `cfg` 和 [rcConfig 参数单位](https://recastnav.com/structrcConfig.html)。选装包运行时读取生成的数据，无需加载 Recast、Detour 或相应的 WebAssembly。
