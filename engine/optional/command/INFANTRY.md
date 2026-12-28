# R4 步兵地面导航

## 运行边界

全校版的步兵和车辆读取同一份 `campus-all.bin`。旧版湖区仍可使用 `physics.bin` 和 `infantry.bin`。步兵在可通行的地表上使用离线生成的多边形图，车辆继续按车宽、路面和坡度使用原有网格。这里只计算地表一层，未开放屋顶、楼内或楼层之间的道路。破坏墙体不会自动改变建筑内部的禁行格。

`bakeInfantry.mjs` 按地形原来的对角线生成可走三角形，交给 Recast 划分多边形。游戏导出多边形中心点、必要的共享边通道和稀疏补点。补点用于较大的空地及体素腐蚀后消失的窄路。所有连接都需通过通行半径、坡度、地形网格超覆盖以及三条近地碰撞线段的检查。数据按水平 2 厘米精度量化。浏览器和 Node 服务端共用同一实现，运行时不加载 Recast、Detour 或额外的 WASM。

全校地图的 X 轴为 −1600 到 1600 米，Z 轴为 −1152 到 832 米。烘焙时分成 8 × 5 个区块，标准边长 400 米。每个区块向四周额外读取 12 米，按多边形中心所在区块确定归属。分界线与狭窄坡道补点后，再用原场景的碰撞检查跨区连接。启林的两处窄桥还按原版 `roads.meta.crossings` 的 694564812、896046315 两条桥面中线采样，避免把对角方向的过桥路线误删。桥面候选点和连线仍需通过相同的碰撞检查。

本次生成的 `foot-campus.bin` 为 4,207,020 字节，包含 100,252 个节点、325,365 条双向连接和 11,773 个邻近遮挡物的候选点。V2 对坐标、节点编号和邻接表使用 32 位无符号整数。区块内的 Recast 编号各自独立。运行时可同时识别旧版 V1 文件的 16 位存储格式。

`installInfantry(P, bytes)` 检查数据格式、内容校验值、地图边界及离散地面样本。校验失败时原网格仍然可用。运行时的步兵路径先连到附近图节点，按距离、靠近静态遮挡物和本方拥堵代价搜索，再对合并后的路径逐段复查。11 米内符合通行条件且无拥堵的短途可直接走。超过 300 米的路线还会参考主连通区东南侧地标到各节点的实际图距离，减少沿河绕行时对直线距离的依赖。搜索设有访问节点数上限，路线不保证最短。出现断路或超出单次搜索预算时，队列会另计一次网格搜索。两种方法都未找到路时保持原地。

`P.footCover` 在组队目的地附近选择可直接到达、邻近竖向实体的候选点。未指定观察方向时，仅表示附近有实体，无法保证该点挡住所有来向。没有合适位置会返回空值。场景内的修补带和井盖均为装饰，不改变通行判定。

## 复建

测试使用 Node 24。离线烘焙采用 [Isaac Mason 的 recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) 0.44.0，[npm 发行包](https://www.npmjs.com/package/recast-navigation/v/0.44.0) 及其同版本 core、generators、wasm 使用 MIT 许可。底层 [Recast Navigation](https://github.com/recastnavigation/recastnavigation/blob/main/License.txt) 使用 zlib 许可。烘焙配置采用 [rcConfig 的参数单位](https://recastnav.com/structrcConfig.html)。本包只包含自己的脚本和由校园地表生成的数据。

下面的命令在新的临时工具目录执行。将 `$src` 指向解压后的 source 绝对路径，将 `$site` 指向同一版本的 site 目录。只需重新生成数据时才需要安装工具依赖。

```powershell
Set-Content -Encoding utf8 package.json '{"name":"wushan-infantry-bake","private":true}'
npm install --ignore-scripts --save-exact --no-audit --no-fund recast-navigation@0.44.0
node "$src/bakeInfantry.mjs" "$site/campus-all.bin" ./foot-campus.bin
node "$src/verifyInfantry.cjs" "$site/campus-all.bin" ./foot-campus.bin
```

验证通过后，在新的构建目录内将 `foot-campus.bin` 与对应的 `campus-all.bin` 和 `path.bin` 一同放入 site。直接验证交付包可在解压根目录执行 `node source/verifyInfantry.cjs`。验证脚本默认使用 `campusLayout.js`，也可在两个二进制文件参数之后追加布局 JSON 路径。若需要复建旧湖区图，把上述命令中的 `campus-all.bin`、`foot-campus.bin` 分别换成 `physics.bin`、`infantry.bin`。

## 验证范围

- 全校版按步兵半径从双方共 48 个出生位置分别计算到所属战线三个据点的路线。西线对应 A、B、C，中线对应 D、E、F，东线对应 G、H、I。定稿布局的 144 条路径都由步兵图求得，2,855 段通过完整检查。这里把每个出生位置都按步兵来测，实际对局中的车辆仍按其车宽单独寻路。
- 从三教路口至十个片区的开放街道、华山至启林北和泰山、启林南北之间均能生成路线。另对启林两处桥面、紫荆桥及东侧通路检查长度，避免遗漏桥面后绕远。保留旧湖区 36 条固定路线、穿楼阻挡与绕行、拥堵代价、无效数据回退及模拟器下令测试。
- 用固定种子从全校抽取 200 对地面网格连通点，195 对由步兵图直接生成并通过完整检查。余下 5 对由基础网格生成，均符合网格通行和坡度限制。其中 3 对各有一段未通过额外的近地三线检查。实际移动仍需逐步检查碰撞，可能停下或绕行。
- 输出的是 Node 路径查询耗时，不含渲染、网络、其他游戏状态结算或烘焙时间。以上结果验证了路径数据和模拟器的命令入口，未对每条路线做实时行军演示。
