# 五山 · 雪风号

## 洪泽湖单舰试航

[下载离线试航页](https://github.com/FeiYi-od/scau-four-seasons/releases/tag/yukikaze-hongze-v1.0.0) · [湖面复建和操控](湖上试航/README.md) · [在五山引擎内从岸边登舰](校内预览/README.md)

洪泽湖里只有一艘 1∶1 的雪风号，使用打码旗。在校内预览中点「登上雪风号」或按 **P** 即可进入。沿初始方向可直航约 55 米，支持打舵、倒车和临岸自动停车。返回岸边后保留本次游览中的位置和朝向。其他水面、默认游戏和存档保持原样。

![洪泽湖单舰试航](湖上试航/hongze.jpg)

## 独立海试与旗面

独立海试提供四款后桅旗面供维护者选择，每次导出只嵌入选中的一款。默认使用打码旗。湖上试航仅接受打码版。

![同机位对照。上排为红旗、白旗，下排为打码、历史旗](flags.jpg)

| 图中位置 | 参数 | 旗面 | 输出目录 |
| --- | --- | --- | --- |
| 左上 | `red` | 华南农业大学军训教官团，红底金字 | 教官团红旗版 |
| 右上 | `white` | 华南农业大学军训教官团，白底绿字 | 教官团白旗版 |
| 左下 | `mosaic` | 独立生成的 9 × 6 色块 | 当前目录 |
| 右下 | `original` | 历史军旗示意 | 原旗版 |

## 复建

在本目录运行。使用稀疏检出时也要保留仓库的 `src/campus/addons/fleet/surfaces.py`。测试环境为 Blender 5.2.2 LTS、Python 3.12、Node.js 26 和 Chrome。需启用 Blender 自带的 glTF 导出器。可用 `--blender` 指定程序路径。重新运行会覆盖相应版本的本地输出。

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
| 2、WASD、E | 步行、互动。面向梯子按住 W 攀爬，途中 S 反向。到顶按 E 原路下梯，也可按住 S 倒退下梯，或转身面向梯口按 W 下梯 |
| 空格或「跳下」 | 在低箱、舱盖边缘或后炮台低处的短梯口朝安全落点跳下。仅允许落差小于 1.75 米，保留栏杆和净空限制 |
| 主炮入座 | 步行到炮门旁，或从「快速到达」选炮旁甲板。E 开门，按住 W 进入，E 坐下。防空炮在炮旁按 E 直接入座 |
| 坐在炮位时 | A / D 回转，W / S 俯仰，右键拖动调整方向，滚轮缩放。左键开火，防空炮可长按连发。1 和 3 切换炮内和炮外视角，Esc 回到甲板 |
| F 或「跟弹」 | 发射后跟随炮弹，查看飞行距离、倒计时和水花。再次按 F 返回炮位。左上方预计射程随当前仰角变化 |
| 小艇与救生圈 | 靠近点按小艇放下，到舷边上艇，E 回母舰，点吊架收回。靠近救生圈取下，回挂架挂回。小艇保留吊索，不能单独驾驶 |
| M、H、Esc、R | 切换声音、鸣笛、返回模型展台、复位。鸣笛会同时开启声音。炮位上按 Esc 会先离座 |

## 试航数据和模型范围

- 参考 1945 年春的外形，长 118.5 米、型宽约 10.8 米。GLB 以米为单位，Y 向上、舰艏沿 −X，原点在水线。车库载具通常沿 +X。每版 924,090 个三角面，适合单独展示，常驻校园前应另做远景简化与性能测量。
- `制作/` 生成船体、材质、舱室和关节。Blender 时间轴有 180 帧动作。保留 12 扇舱门、5 个舱内座位、舵轮、舵叶、双桨、23 座炮、4 艘小艇和 8 个救生圈的节点。旗面节点为 `Ensign`，版本写在 `extras.edition`。
- `前端/` 驱动离线交互。30 条攀爬路线中部分平台和扶手按游戏需要补设。按实物网格提取 42 个低箱与舱盖的支撑面，保留栏杆、较高障碍物和头顶净空限制。两座主炮按当前回转、俯仰和后坐更新底座、炮塔和炮管碰撞。炮门走受控进舱路径。其余炮座仍按初始外廓烘焙。
- 炮位水平转速上限依次为主炮 6°/秒、三联 15°/秒、单装 75°/秒，俯仰速度上限分别为 27、10、65°/秒。参考[《战争雷霆》雪风号页面](https://wiki.warthunder.com/unit/jp_destroyer_yukikaze)，起停带短暂加减速。试航中的 23 座炮不能远程切换。
- 主炮射程参考 [NavWeaps 12.7 cm/50](https://www.navweaps.com/Weapons/WNJAP_5-50_3ns.php) 的 5° 至 45° 数据，按角度平滑插值，45° 对应 18,380 米。轻型炮共用一条简化曲线，参考 [25 mm Type 96](https://www.navweaps.com/Weapons/WNJAP_25mm-60_mg.php) 的 45° 和 50° 数据。水平距离从发射时的炮口算至海面落点。低仰角、飞行秒数、弧线、后坐及声光均为游戏表现。未模拟风、命中、损伤、鱼雷发射、人物或完整下层甲板。
- 皮革、织物和橡胶复用[车库的物理尺度纹理生成器](../../src/campus/addons/fleet/surfaces.py)。另加防滑钢板、拉丝金属、漆皮和木纹法线。表盘和海图为原创示意。色调映射和曝光参考[五山载具展台](../../engine/src/view/vehicle/showroom.ts)，海面参考[五山水面材质](../../engine/src/view/water/material.ts)。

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
node 前端/climbtest.cjs
node 前端/wingtest.cjs
node 前端/steptest.cjs
node 前端/rescuetest.cjs
node 前端/checkDeck.cjs
node 前端/angles.cjs
node 前端/speed.cjs
node 前端/effects.cjs
node 前端/rangetest.cjs
node 前端/test.cjs --check
node 前端/sailtest.cjs --release
```
