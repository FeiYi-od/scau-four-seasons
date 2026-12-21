<!-- SPDX-License-Identifier: MIT -->
# 光影与建模的现场验收

在引擎目录执行 `npm ci && npm run build && npm start`。浏览器默认打开的[广场](http://127.0.0.1:4187/)支持初次入学和普通游玩。右下或右上角的手机入口随屏幕尺寸调整。电脑可用 P 打开手机，M 打开地图，Z 切换小地图，C 切换视角。入口地址和建模检查地址分开，`?capture` 只供测量。

## 从一处细节追到源文件

| 到哪里看 | 观察重点 | 维护位置 |
| --- | --- | --- |
| [华山中庭](http://127.0.0.1:4187/#campus.hs.yard) | 树枝末端的叶群、树冠投影与风 | [树冠标定](../scripts/inspection/sitefit/sprays.py)与[锚点](../src/adapters/siteSprays.json) |
| [信息楼](http://127.0.0.1:4187/#district.infobldg.gallery) | 花槽压顶、土壤和叶尖，沿曲面外窗走动时看天色反射 | [花槽](../scripts/inspection/sitefit/plantings.py)与[窗格](../scripts/inspection/sitefit/apertures.py) |
| [泰山创客空间](http://127.0.0.1:4187/#district.maker18.door) | 傍晚从门廊进门，核对字标、版画、座面、花盆和室内灯光 | [展陈绑定](../src/adapters/exhibits.json)与[灯光接入说明](practical-lighting.md) |
| [启林南](http://127.0.0.1:4187/#district.qilin36.gallery) | 晚间沿连廊走，检查灯下的墙、顶、门和人物亮度 | [照明数据](../content/lighting/) |
| [湖边](http://127.0.0.1:4187/#campus.lake) | 面向湖面看水和倒影，回头看周边楼体，横移检查层线 | [背景立面检查](../scripts/inspection/skyline-bays.ts) |
| [紫荆路](http://127.0.0.1:4187/#campus.avenue) | 低太阳角时沿林荫道前进，切到阴天或入夜检查光线收敛 | [日光散射](../src/view/lighting/sunbeams.ts) |

楼体绑定依赖真实资源摘要与节点。上游模型换版后，先在临时目录重新提取并核对源面号，确认新模型是否已经包含这些细节。需要已经建好的校园原始模型时，按[校园美术库](campus-art.md)取得对应修订。其他地图可以独立构建，不需要安装那份建模工作区。

[美术库的现场样片](../scripts/inspection/library/plates/index.json)对应展陈、窗面、灯具和背景楼体。每张样片附有拍摄点、相机、时刻、模拟帧与文件摘要。更换模型后，用下节的 `QA_PANES=1` 重新采集桌面画面，按 `key` 核对样片与 `report.json`。用于建模的准确尺寸应从源模型中读取。

## 背景楼体的边界

`facade.context` 是非实测的外观层。它只处理编号为 1 且使用原始 ctx1、ctx2、ctx3 色板的周边简化楼体。编译工具跨块配对梯形外墙，检查封闭轮廓、坡差及其他细节带里的邻近构件。只要一个角点归属有歧义，或附近已有模型细节，就让原模型继续显示。没有新增可进入的门、物理碰撞或调查记录。

本次通过筛选的 370 个闭合轮廓共 2,057 面墙，其中 759 面墙的两个三角形跨块。两端使用统一楼层基准，窗框、窗台和百叶在材质里表现。48,538 个窗格是渲染布局数，不能用它统计房间、建筑或实体数。可在游戏网址加入 `?skylineBays=0` 检查原版。换了地图摘要会自动停用旧绑定。

```sh
printf '%s\n' '{"schema":1,"id":"facade.context"}' | node --import tsx scripts/agent.ts campus art
node --import tsx scripts/inspection/skyline-bays.ts
node --import tsx --test tests/skyline-bays.test.ts tests/map-art.test.ts
```

第一条命令查询材质、编译脚本与地图摘要。第二条从分卷重新计算并比对现有结果。只有在复核上游改版后，才给第二条命令加 `--write` 更新 [skylineBays.json](../src/adapters/skylineBays.json)。新作者要提供可进入建筑，请按[地表装配](map-assembly.md)走正常的 Blender、碰撞和实体接入流程。

## 验收画面与性能

全质量路径用场景深度估计接触阴影、邻近表面反光和局部色彩反射。低角度日光直接读取当前阴影贴图。紧凑模式、软件渲染和低分辨率模式优先保留可见物体与基本光照，体积光依赖桌面端高质量合成通道。窗后光源随画面移动产生的视差仅用于封闭幕墙。对玻璃后面本来有真实空间的模型，保留透明通道。水面遮挡通过异步深度查询判断，移动到开阔处再更新反射，避免遮住水面时重复绘制整个场景。

在另一个终端运行以下命令。Chrome 或 Chromium 可通过 `CHROME_PATH` 指定。对照两版时，在相同分辨率和相同机位顺序下使用不同的输出目录。

```sh
export WUSHAN_URL=http://127.0.0.1:4187/
QA_OUT=local/plates QA_PANES=1 node scripts/qa/exterior.mjs
QA_OUT=local/portrait MOBILE=1 QA_PANES=1 node scripts/qa/exterior.mjs
QA_OUT=local/profile LIVE_FRAMES=48 SAMPLES=15 node scripts/qa/photometry.mjs
QA_OUT=local/light-route node scripts/qa/light-route.mjs --proof
```

给第二次桌面验收加 `QA_COMPARE=local/plates`，会校验机位、时刻、天气、视口和逻辑帧。性能脚本先固定姿态，给 GPU 查询留出返回时间，再读绘制计数。最后的同步读回包含等待时间，不能直接换算成游戏 FPS。若有两个构建目录，可用 `node scripts/qa/alternating.mjs /old/index.html /new/index.html`，每组调换标签页顺序，在批次末读回一个像素，结果写入 `local/alternating/report.json`。

选择两次完整的桌面和竖屏采集，生成可双击打开的离线对照页。下面的 `before` 存放上一版，`after` 存放新版，每个目录里各有 `desktop` 和 `portrait`。按顺序原样跑完同一组机位，不要在不同批次里拼凑取景。若只传前两个目录，输出单视口版本。

```sh
node scripts/qa/light-table.mjs local/before/desktop local/after/desktop local/before/portrait local/after/portrait
node scripts/qa/light-table-check.mjs local/light-table/index.html
```

发布到静态站时，在生成命令末尾加 `--web`，用 `QA_OUT` 指向一个新的目录。输出的 `index.html` 按内容哈希引用同目录的原图，未重压缩。把整个目录放到 `studies/` 即可，游戏启动时不请求这些文件。验收命令也可以直接传入部署后的网址。

拖动分界线或切换「原版」「新版」查看整张图。在图片之外按左右键切换机位，滑块获得焦点后按左右键微调分界线。验收脚本对完整双视口版本检查九种窗口尺寸，竖屏用浏览器的触摸事件。

光影巡览使用十段指定相机路径。去掉 `--proof` 会用 FFmpeg 将逐帧渲染的画面编成视频。要看实际玩家交互，请使用下面的测试。找车和进出门厅用正常的界面输入推进固定时钟，真实时间下的操作由 `immersion.mjs` 覆盖。触屏一组为浏览器模拟，仍需在实体手机上验温升、耗电和显存。

```sh
QA_OUT=local/walk FILM=1 FPS=30 node scripts/qa/ride-story.mjs
QA_OUT=local/portal node scripts/qa/threshold.mjs
QA_OUT=local/device node scripts/qa/immersion.mjs
QA_OUT=local/water node scripts/qa/water.mjs
QA_OUT=local/hearing node scripts/qa/soundscape.mjs
QA_OUT=local/ball node --import tsx scripts/qa/freedom.ts
node --import tsx scripts/qa/journey.ts fleet.blue local/outing
node --import tsx scripts/qa/journey.ts fleet.yellow local/outing
```

## 在没有校园数据的目录里验证创作

```sh
QA_OUT=local/haven node --import tsx scripts/qa/new-world.mjs --keep
QA_OUT=local/landing node --import tsx scripts/qa/blender.mjs --keep
QA_OUT=local/tide node --import tsx scripts/qa/event-author.mjs --keep
```

每项各建一个空白工程。第一项验证 JSON 世界与来源查询。第二项需要 Blender，包含导出、检查链接、局部替换与重建。第三项验证双作者的事件依赖、预览、冲突、模拟和游戏端实际交互。输出目录的 `report.json` 与 `project/dist/五山引擎.html` 可用于复核。具体命令见[创作指南](authoring.md)。
