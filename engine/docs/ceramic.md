# 从原材质核对齐缝面砖

`scripts/inspection/garden/garden_mesh.py` 将不同的 Blender 程序材质并入带顶点色的 `garden paint`。原图像材质、UV、金属、玻璃、实例和水平面继续沿用原绘制。启林南 40 栋首层南廊后墙的可见面长 158.88 米、高 5.11 米，模型上本来没有窗洞。这里恢复面砖尺度和板底遮蔽，保留原墙、碰撞与树影。

## 模型与来源

`src/adapters/campusTiles.ts` 用压缩 GLB 的完整 SHA-256 查表。可从 `content/authoring/districts/index.json` 的 `asset` 找到原始 Blender 文件指纹 `sha256`、压缩模型指纹 `glbSHA256` 与原件索引指纹 `digest`。改版后未复核的模型使用导出的原材质。

| 资产 | 通过核对的原件 | 其中近竖直三角面 | 原作坐标旋转（弧度） | 砖缝起伏参数（距离 × 强度） |
| --- | ---: | ---: | ---: | --- |
| qilin37 | 42 | 7,612 | 0.0002626 | 0.52 mm × 0.38 |
| qilin40 | 28 | 15,856 | 0.0075648 | 0.50 mm × 0.36 |

`src/view/ceramic.ts` 以米为单位，在模型自己的坐标内沿用原作的旋转及 X+Y、Z 投影。两栋原作均为 113 × 52 mm 齐缝，灰缝半宽 0.95 mm。合批丢失了各原件的单独原点，同栋采用统一相位。釉面和砂浆使用灰度调制保留原砖的色相，以现有 256² 噪声图近似原节点的 1.14 和 103 两个尺度。微小砖缝按像素覆盖率积分，32–80 米逐渐回到原色。软件渲染跳过此层。

## 核对或增加一组

1. 用 `blender --background --factory-startup --disable-autoexec "$BLEND"` 只读打开已核对指纹的母件。用 Blender Python 遍历 `bpy.data.materials` 内的 `m.node_tree.nodes`，核对 `TEX_BRICK` 的 Brick Width、Row Height、Mortar Size、Scale、offset，以及相连的 `VECTOR_ROTATE`、`TEX_NOISE` 和 `BUMP`。当前算法要求米制、齐缝和共用方向。其它铺法应另行建模。
2. 用下方命令读取 GLB 原始索引、部件名和 16 位线性 RGB。把 `qilin37` 换成要复核的资产。每个颜色必须在同一材质、同一分区的非实例网格中只对应一种原作饰面。颜色涉及灰浆、金属或多个材质槽时排除。35、36 栋已有同色异材质的反例。
3. 在校图配置填入指纹、`material`、`zone`、`inks` 和原始参数。可选的 `decks` 可列最多两组层板的原件 ID，`eaves` 可给一个含 1–5 段挑檐的原件 ID。只认可同一网格中有序、每块 12 个三角面的长方体，8 角及重复间距容差 3 毫米。未确认就省略相应配置。显示时在分区重排索引前核对并读取实物位置，只对间接光作局部衰减。已指明的板件缺失或不符时保留原材质。
4. 扩充 `tests/campus-tiles.test.ts` 的来源断言，逐角检查误选、纹理回退和实测板高。几何、纹理与作者索引均不加入新资源。

```sh
node --input-type=module - qilin37 <<'JS'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Texture} from 'three'
const dir='content/authoring/districts/',asset=process.argv[2]
const site=JSON.parse(readFileSync(dir+'index.json')).sites.find(s=>s.asset===asset)
function unpack(file,expected){
  const raw=readFileSync(file)
  if(createHash('sha256').update(raw).digest('hex')!==expected)throw Error(file)
  return gunzipSync(raw)
}
const page=JSON.parse(unpack(dir+site.id+'.json.gz',site.digest))
const ids=new Map(page.objects.map(o=>[o.id,o]))
const loader=new GLTFLoader().register(()=>({name:'index_only',loadTexture:async()=>new Texture()}))
const raw=unpack('public/models/'+asset+'.glb.gz',site.glbSHA256)
const {scene}=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
console.log(site.sha256,site.glbSHA256)
scene.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh||o.material.map||!o.userData.sourceSpans)return
  const g=o.geometry,c=g.attributes.color?.array
  if(!(c instanceof Uint16Array)||!g.index||g.attributes.uv)return
  for(const [start,n,id] of o.userData.sourceSpans){
    const ink=new Set(),part=ids.get(id)
    for(let i=3*start;i<3*(start+n);i++){
      const j=g.index.getX(i)*3
      ink.add(c[j]+','+c[j+1]+','+c[j+2])
    }
    console.log(o.material.name,o.userData.siteZone,id,part.name,[...ink],part.materials?.map(i=>page.materials[i]))
  }
})
JS
```

## 实机回归

在同一设备上对前后版本分别设置本机地址 `WUSHAN_URL`，使用不同的输出目录。触屏看 `08-landed`，桌面看 `07-peak` 和 `10-settled`。对照砖缝、檐底和移动中的树影。

```sh
node --import tsx --test tests/campus-tiles.test.ts tests/map-site-stream.test.ts tests/range-fog.test.ts
OUTING=1 QA_OUT=local/tiles/pair node scripts/qa/dual-wrist.mjs touch-reverse
OUTING=1 QA_OUT=local/tiles/outing node scripts/qa/sky-crossing.mjs
```

基线 `905a261` 的三个实机镜头在同一浏览器内切换原材质和本层。各自晴、雨各取 192 帧，比较 `wushan.profile().total`（含同步读回），触屏为 Chromium 844×390 触摸模拟，桌面为 1440×810。中位帧耗差 0–0.2 ms，P95 差 −0.1 至 +0.5 ms。三处绘制数、三角形数、几何与纹理对象数相同。只新增材质程序与固定数量的 uniform，显存总字节未直接测量。三个晴天墙面取样区各连续微转 16 帧，每帧 0.00005 弧度，约 480 万次相邻帧 RGB 分量比较，最大变化 2/255。这些是本机回归样本，换设备需重测。
