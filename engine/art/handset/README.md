# 手机图标

手机桌面和人物手中屏幕共用 `apps.webp`。透明背景，768 × 768，4 行 4 列，每格 192 × 192。顺序与 [appMarks.ts](../../src/ui/appMarks.ts) 中的 `cells` 一致。

| 1 | 2 | 3 | 4 |
|---|---|---|---|
| garage | gear | photo | closet |
| missions | activities | powers | saves |
| shuttle | album | settings | help |
| phone | weather | wallpapers | mail |

原图由本项目使用 Gemini Nano Banana 3 辅助生成，2048 × 2048 RGBA，SHA-256 为 `d1f43d4a92a087cd67ad272899cd98e5fab84fe8a700e1a54c94a7e88831cde3`。各格按可见轮廓中心裁成 440 × 440，不拉伸，四角透明。合并成 1760 × 1760 的 PNG 后一次缩小打包。

```sh
cwebp -q 95 -m 6 -alpha_q 100 -sharp_yuv -resize 768 768 icons.png -o apps.webp
```

更换图标时保留各格四周透明边距。在浅色和深色壁纸、实体机身和应用抽屉内检查裁切、清晰度和透明度。构建脚本内嵌图集，离线版无须单独下载。GitHub 图标单独使用 Octicons，出处及其 MIT 声明保留在源码中。
