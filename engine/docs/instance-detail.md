# 给重复构件加近景细节

适用于同一模型反复出现、玩家能走近的静态物件，例如座椅、路灯或货架。保留一批 `EXT_mesh_gpu_instancing` 变换作为唯一位置来源。相机拉近时，每个可见实例在原网格和细节网格之间选择一个，原有碰撞、交互槽位与存档 ID 保持不变。

## 美术交接

1. 在 Blender 中按米制作原型，应用缩放。原型和细节版使用同一原点、轴向和支撑面。检查坐面高、脚底、扶手、活动件净空。细节版不要带第二套世界坐标。
2. 原型的导出包含实例矩阵。细节版只交付一份原型网格，可在构建时生成或从另一个 GLB 解码。比较两份几何的本地包围盒，把误差记入验收。不要把细节原型再摆进场景。
3. 只使用静态变换和可选的每实例 RGB。自定义逐实例属性、形变和独立运动物体需要相应的动态渲染器。碰撞以内容包为准。

## 接入

在地图视图适配器中，先完成 GLB 的变换，再注册细节，最后只调用一次 `partition(root)`。示例中的 `source` 是 Three.js 的 `InstancedMesh`，`fine` 是同一局部坐标下的静态 `Mesh`。

```ts
import {registerInstanceDetail,sourceInstance} from '../view/partitions'

registerInstanceDetail(source,{
  geometry:fine.geometry,
  material:fine.material,
  enter:compact?3.5:5.5,
  leave:compact?4.25:6.5
})
partition(root)
```

距离按世界空间的原型包围球中心计算，单位为米。进入 `enter` 内使用细节版，退到 `leave` 外才切回。两者之间保持上次选择。软件渲染沿用原网格。若细节资产缺失，跳过注册即可。程序不会自行加载外部文件，也不会执行模型中携带的脚本。

若用 Three.js 拾取渲染实例，将当前帧的 `hit.object` 和 `hit.instanceId` 传入 `sourceInstance`，再按原型节点和返回的序号回查 GLB。命中细节或远景时，节点是原型的子网格。帧间可见顺序会改变，不能直接保存 `hit.instanceId`。长期协作仍使用内容包的稳定实体 ID 和槽位 ID，重新导出后不保证 GLB 序号不变。

## 核验

运行 `node_modules/.bin/tsx --test tests/partitions.test.ts`。测试跨越两条距离边界，核对可见实例数量、原始序号、颜色、父层级世界变换和软件降级。美术检查应在正面、侧面、斜俯视和人物坐下时观察轮廓与接触面，尤其是沿距离边界来回走动。

## 跟随原实例的标牌

如果着色器需要实例身份，注册时传 `sourceOrdinal:true`，细节版顶点着色器可用 `attribute uint sourceOrdinal` 读取从零开始的原始序号。保留这个属性名供系统使用。代价是复制一份细节几何和一个共享当前索引的顶点属性。

华农示例在 `src/view/arena/seating.ts`。原始 Blender 藏有未导出到轻量版的脚板、背撑和空瓷片，近景按原型尺寸恢复。瓷片显示的是该 GLB 节点内的虚拟实例编号。例如 `0196` 对应 `instance-seat.charcoal#196`，仅供游戏和资产定位，不能作为实际场馆座号。近景进入 5.25 米、退出 6.2 米，移动布局分别为 3.6 和 4.4 米。

## 镜中预算

若细节低于反射纹理一个像素，可在注册时传 `reflectOriginal:true`。镜面绘制临时复用原型及其材质，并沿用细节批的矩阵、颜色和序号。完成后恢复细节，交互和主视图拾取仍指向同一实例。若原型和细节轮廓相差明显，保留默认行为。
