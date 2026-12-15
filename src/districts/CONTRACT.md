# 五山分区协作接口

一地一目录。每区只维护本区的 model.py、status.json、evidence.md、可选站点数据和测试。由总装统一挂入 Blender 和骑行网页。先读校方图、现有网格、地图，确认盯的是同一栋楼同一侧。参考不足处保留缺口。不得靠生图、文字假牌楼或猜整层楼补空。新构件为真实立体面，避免整楼叠加、贴面共面和堵路。优先补沿路在 1.6 米视野里可读的形体。数据来自公开地图、实拍或有来源的设计推定。不得拷入网络照片，链接及页码写在 evidence.md。

## model.py

只需实现 build(m)。运行 Python 3.13，标准库最稳妥。m 为共用收集器。所有几何坐标使用五山局部米制，X 东 Y 北 Z 上。每个站点开头调用一次 m.site，必须给出一处真实可寻的平面点，后续所有几何的 X、Y 是全校坐标，Z 相对该站点的同一水平基面。装配时只整体平移，各站点可独立调整。来自 terrain74/blocks.json 的编号字符串可用于锚定被加强的建筑。取不到有效地坪时保留地表估计。不要改变道路、地面或全校资产。

```python
def build(m):
    m.site('unique-id','中文站点名',(x,y),pad='614119192') # pad=None 时按 (x,y) 地表。每个站点唯一 ID
    m.box('构件',(x,y,z),(长度,宽度,高度),'stone',yaw=0) # 中心坐标，绕 Z 弧度
    m.beam('构件',(x1,y1,z1),(x2,y2,z2),横向宽度,纵面厚度,'steel') # 任意方向
    m.cylinder('构件',(x1,y1,z1),(x2,y2,z2),半径,'steel',sides=12)
    m.mesh('构件',[(x,y,z),...],[(0,1,2),...],'brick') # 带顺序、外法线、三角或简单凸多边形
```

材质键 stone, granite, concrete, plaster, cream, brick, red, tile, green, steel, dark, brass, glass, wood, white, blue, rubber, asphalt, leaf, earth, paint。也可使用 #RRGGBB。每个构件名可重复，按同一用途归组。避免 > 6 万三角面/区域，如确需更多先说明。每区可有多个站点。每区的 model.py 可以在 .py 同级读取 JSON。测试期间可用自己的 mock，统一接口完成后会通知。不要运行全校大模型。

## status.json

每次阶段推进更新，使用 UTF-8。stage 可选 checking / building / built / integrated / checked，后两者由总装登记。links 是参考网址或当前校内依据的短路径。view 是方便现场巡看的 XY 及朝向的 XY，不带高度。需要时可加字段。

```json
{"id":"huashan","name":"华山","owner":"huashan","stage":"checking","focus":"教一与教二","sites":[{"id":"unique-id","name":"站点名","xy":[0,0],"ids":["614119192"],"view":[0,0,1,1],"done":["..."],"todo":["..."],"estimate":["..."],"links":["..."]}],"gaps":["..."]}
```

区域进度只记有依据的完成项。公共参考位置在工作区 scau_studio/newcampus，包括 geo/base.json、geo/research、geo/FIELDS.md、r41/refs/triangle/plan2.pdf、terrain74/{blocks.json,inventory.json,final744/newcampus/terrain74/model/pads.csv}。坐标转换 X=(经度-113.353)*102400，Y=(纬度-23.160)*110750。
