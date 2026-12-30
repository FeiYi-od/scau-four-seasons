# 五山 · 六一运动场的 53 米巨人

[运行包](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/tiga-play.zip) · [玩法指南](../../docs/play/tiga.md) · [模型生成](model/README.md) · [渲染和高度复核](render/README.md) · [彩蛋提案](SECRET.md) · [来源与许可](NOTICE.md)

在独立校园试玩里使用原有学生、地形、建筑、人物和车辆。拾取神光棒后可变身、换型、跳跃与飞行、使用技能、解除变身。入口独立于主程序，关闭页面即可退出。没有改动公共出生点、联机逻辑或官网资源。当前暂不提供应用空间安装入口。

## 第一次运行

使用本次 PR 的源码，保留完整仓库中的 engine 和校园资源目录。使用 Node.js 26、npm、Python 3 和支持 WebGL 2 的浏览器。把上面的 tiga-play.zip 下载到仓库根目录，或把命令中的文件名替换为实际路径。无需下载渲染全集。

~~~sh
npm --prefix engine ci
python -I models/tiga/setup.py tiga-play.zip
node models/tiga/bundle.cjs
node models/tiga/host.mjs
node models/tiga/serve.cjs
~~~

打开 [本地试玩](http://127.0.0.1:4457/)，按 E 拾取、F 变身、Tab 切换视角。服务监听本机，端口可通过环境变量 PORT 调整。关闭页面，终端按 Ctrl+C 停止。后续无改动时只需再次运行最后一条命令。

- setup.py 固定校验压缩包 SHA-256，取出五项资源到 assets，不执行包内代码。运行包校验值为 `6a0dc7ff7e38b70c24f6f0aa3c4fbe2ef5fd265549f8ab2d65e905cc62a32a1b`。bundle.cjs 从 play/src 编译玩法并复制资源，生成六件运行文件。压缩包内的 main.mjs 属于初版。请用本分支的 bundle.cjs 重新编译，才能包含飞行中退出查看页的按键修复。
- host.mjs 用仓库原有编译器在内存中替换本次构建入口，仅写入 preview。play/campus.ts 复用 World、View、Rapier、Three、GLTFLoader 和校园旅行点 here_-2892_6245_0_0_935。为避免切换远近镜头时分区卸载造成着色器查询异常，仅在这个画布使用同步着色器链接。首次载入或新分区出现时可能停顿。
- 运行时只加载本地构建和本地运行包。图册、影片、参考资料和独立 GLB 不参与加载。若要重建运行资产，可用 [model/build.mjs](model/build.mjs) 生成的 new.glb 作为 assets/tiga.glb。静态 M1 道具由 `blender -b --factory-startup --python-exit-code 1 -P models/tiga/target/static.py` 生成。音效与 Three 许可仍取自运行包。
- 这是高精度原型。约 184 万个三角面、111 个关节、41 段导出动作。运行时使用同源骨架控制器、状态机和特效。单独导入 GLB 可以看模型与动作，完整操作请运行上面的试玩。

## 验收

在试玩服务运行时另开终端。浏览器测试使用 Chromium 或 Chrome，可用 CHROME_PATH 指定程序路径。

~~~sh
node models/tiga/playCheck.cjs
node models/tiga/combatCheck.cjs
cd engine
node --import tsx ../models/tiga/check-route.mjs
~~~

在五山 `534d3bb162eb` 的独立校园入口复测。前两项通过正常输入验收变身、视角、四种视口、近战、护盾、七招、二段跳飞行、空中切换和三种必杀技。步行时按 Q 打开查看页，用 Q 或 Esc 退出。飞行时点击查看按钮打开，按 Q 返回飞行，退出后 Q 恢复下降功能。最后一项独立验证候选藏点到中圈的双向步行。演示用神光棒在出生点旁，北弯小球门是供主游戏接入时采用的方案。测试不代替真机性能评估。

## 成片与资源

[完整版本和所有文件](https://github.com/FeiYi-od/scau-four-seasons/releases/tag/tiga-wushan-v1.0.0) · [校验清单](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/SHA256SUMS.txt) · [三形态 GLB](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/tiga-forms-53m.glb) · [复合型 GLB](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/tiga-multi-53m.glb) · [图册与原像素局部](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/tiga-gallery.zip)

[正交高度对照](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/height.jpg) · [8K 对照原图](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/tiga-scale-8k.png) · [宿舍取景](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/tiga-campus.jpg) · [16K 头部](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/tiga-head-16k.png) · [16K 全身](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/tiga-full-16k.png) · [实机画面](https://github.com/FeiYi-od/scau-four-seasons/releases/download/tiga-wushan-v1.0.0/live-beam.jpg)

影片保留制作过程中的演示，键位、界面与效果以此版本的源码和实机为准。角色按[圆谷档案](https://tsuburaya-prod.com/heroes/ultraman-tiga)设为 53 米。非官方非商业练习，角色形象和第三方素材有独立使用限制，见[署名](NOTICE.md)和[音效记录](FOLEY.md)。
