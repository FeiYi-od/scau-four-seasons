# 启林南运动场西侧主席台

[模型源码与试装方法](https://github.com/FeiYi-od/scau-four-seasons/tree/7655746c7521535a03c20c820e379074376201d4/engine/scripts/inspection/qilinstand) · [定位与尺寸依据](https://github.com/FeiYi-od/scau-four-seasons/blob/7655746c7521535a03c20c820e379074376201d4/docs/model-deviations/qilin-south-stand.md) · [投稿进度](../PROGRESS.md)

手持录像《启林南运动场一圈》约 00:59–01:10 能看到西直道紫红色校训墙、两边的蓝色台阶和金属栏杆。依照这些细节做了西直道中段约 40 米，保留对面原有东看台。下图均为本地校园源码构建截图。该试装尚未进入正式地图。

## 沿跑道向南看

[上游 5e8b930](https://github.com/KevinYoung-Kw/scau-wushan/commit/5e8b9301c2a8aa9f55ef833655bbe7aabaf9b2fa) 的西直道外缘为草坡，部分草坡盖住了边线。

![试装前，跑道外缘与草坡](before.jpg)

同机位、同时间复拍。新铺地让出了跑道边线，窄梯连通前沿和平台。

![试装后，西侧主席台及两翼看台](after.jpg)

## 从跑道面向主席台

![看台与主席台斜视](hero.jpg)

![正面校训墙、护栏、两端登台踏步](front.jpg)

八个金字有独立轮廓和厚度。圆徽取自项目内的校徽矢量图。书法字形为近似。

![金底绿徽及立体校训近景](relief.jpg)

## 试装落点

[主仓投稿 #74](https://github.com/KevinYoung-Kw/scau-wushan/pull/74) 的试装副本中，桌面和 Chrome 横屏触屏模拟均从西直道进入。下图使用游戏现有角色，视线正对校训墙。

![横屏触屏模拟下的初始位置](touch.jpg)

## 台阶和两端接坡

试装落点为 `district.qilinstand.track`。南梯上、北梯下及反方向都已步行通过。验证过墙体、护栏阻挡，以及校道双向各约 52 米的骑行。正式装配时仍需对照测绘高程，复核两端草地纹理过渡。跑道沿用底本红色，录像中的蓝色跑道留待全场核对。

![窄梯与看台踏面](steps.jpg)

![北端贴坡与沿线围网](edge.jpg)

![南端贴坡及校道](edgeSouth.jpg)
