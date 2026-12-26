# 五山 · 雪风号独立试航

同一艘船提供四款后桅旗面，每次导出只嵌入选中的一款。默认使用打码旗。校园配色供维护者评估，未在校园放置军舰、改写存档或添加游戏入口。

![同机位对照。上排为红旗、白旗，下排为打码、历史旗](flags.jpg)

| 图中位置 | 参数 | 旗面 | 输出目录 |
| --- | --- | --- | --- |
| 左上 | `red` | 华南农业大学军训教官团，红底金字 | 教官团红旗版 |
| 右上 | `white` | 华南农业大学军训教官团，白底绿字 | 教官团白旗版 |
| 左下 | `mosaic` | 独立生成的 9 × 6 色块 | 当前目录 |
| 右下 | `original` | 历史军旗示意 | 原旗版 |

## 复建

在本目录运行。测试环境为 Blender 5.2.2 LTS、Python 3.12、Node.js 26 和 Chrome。需启用 Blender 自带的 glTF 导出器。可用 `--blender` 指定程序路径。重新运行会覆盖相应版本的本地输出。

```sh
# 仅生成打码模型与关节自检，不需要 Node 或外部 Python 扩展
python build.py --model-only

# 生成四份模型和可离线试航的单文件网页
python -m pip install numpy pillow
npm install --no-save --no-package-lock three@0.180.0 esbuild@0.25.10
python build.py --flag all

# 只做白旗版并渲染 3840 × 2160 的航行与后桅特写
python build.py --flag white --preview
```

四版构建完成后，可打开[选择旗面.html](选择旗面.html)对照旗面，并从驾驶座或舰外进入试航。

每个输出目录都有 `雪风号.blend`、`雪风号.glb`，完整构建另有 `雪风号.html`。点击「后桅旗面」检查纹理。只分发打码版时取其成品即可，源码目录另有其他旗面。四版共用船体、甲板通行数据和操作。预览采用 Cycles，优先用可用 GPU，也支持 CPU。加 `--preview` 才会写入 4K 图片。

## 试航

![驾驶座、第三视角和炮位的浏览器实测截图](sea-trial.jpg)

打开单文件网页。屏幕按钮支持触控，拖动画面环视，滚轮调整驾驶视角。默认静音。

| 操作 | 结果 |
| --- | --- |
| 1 或 3，航行中按 C | 坐入操舵室或切换舰外跟随镜头，切换时保留车钟和航速。I 查看仪表 |
| W / S、A / D、X | 调整车钟、打舵、下停车令。松开舵会回正，停车后有滑行。观察航向、横摇和双桨尾迹 |
| 2、WASD、E | 步行，在舱门、梯口、座椅或炮座旁互动，或用「快速到达」选地点 |
| 4、方向键、空格 | 选择单座或编组，设定转角、俯仰和转速。主炮分管发射，防空炮支持长按。升降速度上限为水平转速的 60% |
| M、H、Esc、R | 切换声音、鸣笛、返回模型展台、复位。鸣笛会同时开启声音 |

- 舰体参考 1945 年春的外观，长 118.5 米、型宽约 10.8 米。GLB 以米为单位，Y 向上、舰艏沿 −X，原点在水线。车库载具通常沿 +X，接入前需转换朝向。实测每版 564,702 个三角面，适合单独展示，放入校园前应另做远景简化与性能测量。
- `制作/` 生成船体、材质、布料、舱室和关节。Blender 时间轴有 180 帧动作。GLB 保留 12 扇门、5 个座位、舵轮、舵叶、双桨与 23 座炮的节点，网页驱动交互。旗面节点为 `Ensign`，版本写入 `extras.edition`。
- `前端/` 负责展台、驾驶、步行、声光与海面。海域为独立场景。主炮每秒 6–60°，默认 24°。防空炮每秒 24–180°，默认 90°。转速、后坐、弹迹、着水与航行动力均为游戏演示参数。未模拟命中、损伤、鱼雷发射、人物或完整下层甲板。门扇会更新碰撞，转动炮管的行走边界沿用中立姿态。色调映射和曝光参考[五山载具展台](../../engine/src/view/vehicle/showroom.ts)，海面参考[五山水面材质](../../engine/src/view/water/material.ts)。

## 资产来源

船体和可动部件由脚本生成。外观参考 [田宫 78020](https://tamiya.com/japan/products/78020/index.html) 与 [25218](https://www.tamiya.com/japan/products/25218/index.html) 的模型照片。舱室和设备按通行和展示需要进行估算。历史旗面由脚本绘制，参考[旗帜资料](https://fiav.org/wp-content/uploads/2021/05/18-16Kelly-RemembranceOfWar.pdf)和[雪风号模型](https://webmodelers.com/202401hayashi.html)。

`制作/red.png`、`制作/white.png` 根据投稿者提供的旗面照片提取徽记、题字并平整化。徽章外圈小字受原照片清晰度限制。两款配色为非历史的校园创作提案，未获校方选用确认。徽记和题字的权利归原权利人，正式使用前请另核授权。默认打码版不依赖这两张图或历史旗面文件。

声音为现代录音剪辑与程序合成。没有使用历史舰船原声或配乐。

- `前端/sound/engine.mp3` 和 `stern.mp3` 来自 mrmayo 的 [Freesound 74915](https://freesound.org/people/mrmayo/sounds/74915/) 和 [74916](https://freesound.org/people/mrmayo/sounds/74916/)，标注 CC0。分别取 9–19 秒、23–33 秒，重采样、调整响度并在网页中交叉淡化循环。
- `前端/sound/report.pcm` 来自 Austin Rooney / U.S. Navy 的 [Destroyer live fire footage](https://www.dvidshub.net/video/579272/destroyer-live-fire-footage)，来源标注公有领域。取 5.655–6.625 秒，单声道 24 kHz、16 位小端 PCM，混入合成立体声。The appearance of U.S. Department of Defense (DoD) visual information does not imply or constitute DoD endorsement.
- Three.js 使用 MIT 许可，构建时在页面中保留许可文本。

## 检查

完成 `--flag all` 后运行。测试使用本机 Chrome。四版检查会匹配内嵌 GLB 与对应文件，验证贴图互异和声音、驾驶切换。其他用例以默认版检查主炮和防空炮转速、复位、视线遮挡、舱门通行及触屏尺寸布局。

```sh
npm install --no-save --no-package-lock three@0.180.0 esbuild@0.25.10 playwright@1.57.0
node 前端/editions.cjs
node 前端/build.cjs --check
node 前端/checkDeck.cjs
node 前端/angles.cjs
node 前端/speed.cjs
node 前端/effects.cjs
node 前端/test.cjs --check
node 前端/sailtest.cjs --release
```
