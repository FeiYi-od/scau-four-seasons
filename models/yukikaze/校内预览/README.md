# 在五山引擎中查看舰列

本地构建使用真实的校园渲染器、湖泊与建筑。只改 `engine/local/` 下新生成的开发副本，主线源码、地形、存档和默认游戏入口保持不变。单独浏览湖面或手机触屏查看，推荐用[离线列阵页](../湖上列阵/README.md)。

## 运行

在仓库根目录安装引擎依赖，按[船模说明](../README.md)准备打码版 GLB，按[水面说明](../湖上列阵/README.md)安装几何依赖。

```sh
npm --prefix engine ci
cd models/yukikaze
python build.py --model-only
python 湖上列阵/build.py --layout-only
node 校内预览/preview.mjs
```

脚本接受三个可选的位置参数，依次为 `engine` 目录、`fleet.json`、船模 GLB。它核对地图和船模指纹，再在新的本地目录接入 `Landscape` 的场景和相机更新。每次构建生成一份副本，依赖目录通过链接复用。保留控制台最后打印的预览目录。按输出的 `cd` 和 `node scripts/serve.mjs` 命令启动，退出用 Ctrl+C。

- [各水域自动缩尺](http://127.0.0.1:4187/?yukikaze=all) 在各湖附近展示一排，默认每排 4 艘。
- [原大展示](http://127.0.0.1:4187/?yukikaze=all&size=actual) 仅在排得下的位置摆船。
- 只开一处可将 `all` 换成 `hongze`、`ningyin`、`zhaoyang`、`xihu`、`west`、`north` 或 `marsh`。去掉 `yukikaze` 参数重载以关闭。

沿校园道路到湖边查看。镜头离最近舰位水平距离小于 340 米时才加载共用 GLB，远离后隐藏对应舰列。位置沿用五山米制坐标，舰艏指向局部 −X。只做水面陈列，未加入校园驾驶、登舰、碰撞或武器。近距离多排高模会增加显卡开销。

## 复测

在 `models/yukikaze/` 安装 `playwright@1.57.0` 和上层说明中的依赖，使用本机 Chrome。启动上面的服务器后，在新终端执行。

```sh
node 校内预览/smoke.cjs
```

脚本通过引擎的 `capture` 接口把镜头放到湖上，对照昭阳湖四舰、洪泽湖两艘原大舰和关闭模式。检查默认模式没有船模请求，记录三角面数、资源加载和场景错误，截图写入 `湖上列阵/build`。可向脚本传入不同的 `fleet.json` 路径和本地端口。

![五山引擎中洪泽湖的两艘原大舰](hongze.jpg)

实测基线为五山 `062da711`，引擎开发构建提示远景航拍底图的 `overflight.cpp` 指纹过期，自动跳过该底图。以上画面来自校园三维场景，未复测高空航拍模式。
