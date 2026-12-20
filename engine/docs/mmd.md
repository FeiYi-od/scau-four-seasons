# 把自己的 MMD 角色带进五山

使用自己制作或获准改编的模型和贴图。作者端在本地读取 PMX 2.0、2.1 或 PMD 1.0，输出一份可独立打开的 GLB 2.0。模型和贴图都留在本机。只需项目已有的 Node、tsx 和 Three，运行时仍走原有的 [GLB 导入器](../src/view/avatar/import.ts)。

## 命令行

在 `engine/` 目录执行。先创建目标文件夹，保留贴图相对模型文件的目录结构。目标 GLB 如已存在，另起文件名。

```sh
node --import tsx scripts/avatar/mmd/cli.ts "local/我的角色/角色.pmx" "local/我的角色/试穿.glb" --strict-textures
node --import tsx scripts/avatar/mmd/cli.ts "local/旧工程/角色.pmd" "local/旧工程/试穿.glb" --scale 0.08
```

转换器把报告写到标准输出。`missing` 是没找到的漫反射贴图，`textures` 是成功嵌入的贴图，`mapped` 是游戏能识别的关节，`morphs` 是保留的形态键，`warnings` 记录了简化内容。只想检查造型时可加 `--no-textures`，缺图时默认保留底色。交付前建议加 `--strict-textures`，缺图就停止。两者不能同时使用。

默认把一个源单位换成 0.08 米。可用“希望的身高（米）÷ 原模型高度”计算 `--scale`。点、骨骼、逆绑定矩阵和表情位移使用同一个比例，镜像 Z 并反转三角面绕序，保留原图的 UV 朝向。游戏还会把外来模型统一到角色身高，以便套用现成动作。

## 网页或 Agent

[convert.ts](../scripts/avatar/mmd/convert.ts) 不读文件、不发起请求。只在用户选择导入 MMD 时按需加载。下面以根目录为相对路径起点，`model` 是用户选中的模型文件，`folder` 只包含用户明确提供的贴图。键相对于模型所在文件夹，不能只按文件名匹配，以免两套衣服共用的 `color.png` 串色。

```ts
async function openLocalMmd(model:File,folder:Map<string,File>){
  const {convertMmd,normalizeTexturePath}=await import('./scripts/avatar/mmd/convert')
  const images=new Map<string,File>()
  for(const [relative,file] of folder){
    const key=normalizeTexturePath(relative)
    if(images.has(key))throw Error('贴图路径重复 '+key)
    images.set(key,file)
  }
  if(model.size>64*1024**2)throw Error('模型过大')
  const result=await convertMmd(new Uint8Array(await model.arrayBuffer()),{
    readTexture:async key=>{
      const file=images.get(key)
      if(!file)return null
      if(file.size>24*1024**2)throw Error('贴图过大')
      return new Uint8Array(await file.arrayBuffer())
    }
  })
  const {importModel}=await import('./src/view/avatar/import')
  const actor=await importModel(result.glb.buffer)
  return {actor,...result}
}
```

把返回值中的 `actor` 交给 `mountModel`，再选择 `setModel('custom')`。没有挂载的预览在关闭时要调用 `actor.dispose?.()`。展示文件名、原模型名和警告时使用纯文本。单文件工坊应把转换模块打进工坊自身，避免随主游戏首屏下载。

## 能否跟随动作

[游戏的判断条件](../src/view/avatar/retarget.ts) 是有蒙皮、能找到髋和头，并且左右上臂或左右大腿至少有一对。符合时报告中的 `skinned` 为真，实际加载结果为 `actor.kind === 'skinned'`。缺少这些关节的模型仍保留几何与原骨架，游戏按整体跟随处理。只看达标关节数无法判断抬手、下蹲是否自然，还要检查左右、关节中心和刷权。

| 部位 | 常见源名称 | 引擎关节 |
| --- | --- | --- |
| 髋、脊柱和胸 | 下半身、上半身、上半身２ | hip、spine、thorax |
| 颈和头 | 首、頭 | neck、head |
| 左上肢 | 左肩、左腕、左ひじ、左手首 | shoulderL、armL、sleeveL、handL |
| 左下肢 | 左足、左ひざ、左足首 | thighL、shinL、footL |

右侧同理。也识别常用中文、英文名称。没有明确髋部时才用中心骨。保留辅助骨和原父子关系，未识别的权重在游戏里跟最近的已知关节。GLB 节点的 `extras.mmdName` 和 `extras.mmdEnglish` 供回查原名。

## 保留范围

- 支持 BDEF1、BDEF2、BDEF4。SDEF 和 QDEF 用相同权重做线性蒙皮，弯肘和扭腕会有差异。保留绑定姿势，不播放 VMD、VPD，不运行 MMD 的 IK、追加变换、刚体或软体物理。
- 顶点表情保留为位置形态键。常用的 `まばたき`、`にやり`、`あ` 分别导出为 Blink、Smile、Speak。游戏能直接驱动眨眼和微笑。Speak 留给支持口型的工具。组合、翻转、骨骼、UV、材质和冲量形态不参与转换。
- 保留第一套 UV、漫反射颜色和贴图、双面与透明设置。透明像素默认裁切，材质本身半透明时使用混合。球面图、卡通光照、描边和 MME 效果不会重建。PNG、JPEG 和静态 WebP 直接内嵌。未压缩 24/32 位 BMP、灰度或真彩 TGA（含 RLE）在内存中转为 PNG，沿用 Three 附带的 fflate。其他格式请先转成 PNG，并更改模型内引用。
- 相对路径可含中文、日文、反斜杠。绝对路径、URL、越界段、符号链接及设备文件均不读取。每份源模型、每份 GLB 上限为 64 MiB。最多 64 张漫反射贴图，每张输入上限 24 MiB、单边 8,192、总像素 16,777,216。全部贴图输入合计最多 64 MiB，内嵌合计最多 48 MiB、33,554,432 像素。
- 最多 3,500 根骨、256 份材质、70 万个三角面，按材质拆开后不超过 60 万个顶点。优先保留面部表情，每材质最多 64 个形态，全角色累计最多 150 万个表情顶点。一个表情涉及的多个材质会一起保留或一起略过。

## 复核

```sh
node --import tsx --test --test-concurrency=1 tests/mmd-*.test.ts
```

[原创小邮差样机](../scripts/avatar/mmd/sample.ts) 可以通过 `sampleMmd('pmx20')`、`sampleMmd('pmx21')` 或 `sampleMmd('pmd')` 在内存中重建。三份测试件均有 21 根原始骨、19 个可识别关节和 3 个表情。实测覆盖了连续跑动到抬手、眼睛与嘴角位移、第一人称隐藏头部、贴图方向、错误路径和损坏文件。这组数据可以检验转换流程，不能推算第三方模型的通过率。

格式对照可查 [PMX 全局字段和索引](https://gist.github.com/felixjones/f8a06bd48f9da9a4539f) 及 [PMD 二进制字段](https://github.com/dskjal/OpenMMD/blob/main/docs/specification/pmd-specification.md)。
