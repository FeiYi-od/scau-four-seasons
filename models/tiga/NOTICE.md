# 署名与素材边界

本作品由 FeiYi-od 使用建模和编程工具制作，属非官方、非商业的角色与校园互动练习，未取得圆谷官方背书。角色形象及名称的权利属于原权利人。合入前请单独复核形象、音效和使用场景。代码许可不授予角色商品化或素材再许可权。

- 角色依据投稿人提供的正面、侧面、抬臂和不同形态图片生成网格。比例及关节名称参考 Extrazhang / Max Zhang 的 [BlendSwap 26877](https://blendswap.com/blend/26877)，依交接资料保留 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) 署名和非商业限制。改动包括重做几何、表面、材质、骨骼绑定、动作及形态切换。没有附上参考照片、原始模型或原视频。角色身高见[圆谷档案](https://tsuburaya-prod.com/heroes/ultraman-tiga)。
- [举棒与换型](https://www.bilibili.com/video/BV1LQBNBqEij/)和[光线起手](https://www.bilibili.com/video/BV1Dt5mzzEtz/)只作动作参考。三种形态共用网格，动作由本模块按关节生成。技能数值与飞行上限是玩法设定。
- 神光棒见 play/src/lens.mjs、gesture.mjs、awakening.mjs。M1 是投稿人本地建模的静态练习对象，target/ 仅含这个道具的生成脚本，不含另一套驾驶玩法。学生、地标、地表、树木与其他载具由本仓引擎按本地构建加载。
- 音效见 [FOLEY.md](FOLEY.md)。变身与战斗使用 Sound 生成的非音乐音效和程序合成，部分动作拟音复用本项目音库。只随本项目演示提供剪辑成品，未附带剧集音轨。Three.js 的 MIT 声明随运行包保留。
- 建筑模型取自 KevinYoung-Kw/scau-wushan 534d3bb1。华山 12、13 栋和天河区国家档案馆取自 Qiongkura 的分区，燕山研究生宿舍 8 栋取自 long45343 的分区，启林南 36 栋取自主仓启林南分区。启林南导入提交 dac6beb9 的提交者为 KevinYoung-Kw，未以此认定建筑的独立原作者。原分区的署名及许可适用。地图含 © OpenStreetMap contributors，ODbL。各图的取景为独立场景，旧组作品另含十五号楼、启林南运动场和黑山背巷。
- 天空使用 Poly Haven 的 [Kloofendal 48d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)，CC0。渲染脚本需要自行提供同名环境文件，发布包不重复收录底图、天空或宿舍工程。
- 引擎和工具的自有程序沿用项目 MIT，Blender 建模脚本按文件中的 GPL-3.0-only 声明。代码、素材与输出应用不同的许可边界，详见 [五山引擎许可说明](../../engine/LICENSING.md) 和 [素材记录](../../engine/art/NOTICE.md)。
