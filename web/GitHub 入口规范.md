# 五山来信 · GitHub 入口规范

玩家先看见校园全景和两种玩法。共建者从同一屏找到[源工程、建模进度和参与方式](https://github.com/KevinYoung-Kw/scau-four-seasons)。仓库链接只打开项目，是否 Star 或 Watch 由访客自己决定。

## 封面、校园和手记

- 封面两枚异形标记分别负责全景地图和骑行漫游。校名、标题和主要操作直接放在四季镜头上。右上角设置提供画质、模型加载量和离线版入口。
- 封面下沿用 GitHub 标志和「GitHub 共建」链接，宽屏再加一句参与提示。两条路径都保留在建模手记里，既可以补齐校园细节，也可以用模型演绎自己的作品。
- 四季影集展示项目渲染。建模手记展示行政楼和荷花的制作过程，并解释封面影片与实时画面的区别。
- 进入校园后，桌面版保留标题右边的 GitHub 关注。标题按钮返回行政楼，仓库链接与它分开，间距 12–16 px。窄屏先收起「关注」，再只显示图标。小屏骑行和无界面拍摄跟随标题一起隐藏。在作品介绍里另留链接。

## 图标和操作

复用 [Octicons 的 mark-github-24](https://github.com/primer/octicons/blob/main/icons/mark-github-24.svg) 与[原 MIT 许可](https://github.com/primer/octicons/blob/main/LICENSE)。文档只定义一次 `#githubMark`，用 `<use href="#githubMark"/>` 等比显示，图标不单独获取焦点。深背景用白色，浅色手记用墨绿。封面宽屏使用 20 px，校园栏使用 20 px。

首屏 `#repository` 与校园 `#campusRepo` 均使用原生链接、新标签页和 `rel="noopener noreferrer"`。可见的键盘焦点、明确的目的地、不会误触游戏操作，三者都需要保留。弹窗打开后，底层入口和快捷键暂停。

## 每次更新检查

运行 `python3 cover_qa.py` 复核桌面、横竖屏、图片解码、画册翻页和首次访问的网络请求，再用 `python3 routes_qa.py` 逐一进入四季起点和原有深链接。窄屏重点看校名、地图和小蓝剪影、季节文字和共建入口是否同时可见。离线版不显示下载链接，访问仓库需要网络。
