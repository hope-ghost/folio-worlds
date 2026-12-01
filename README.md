# Folio Worlds

开一辆越野车探索原世界，双击打开裂口，再开进霓虹街区。在赛博城里，四风扇的「红隼」和三角翼的「夜鳐」共用飞行控制，可以在半空切换。这个中文 Three.js 示例保留了地图、项目展板和实验室，方便你换上自己的世界或载具。

![红隼在赛博城大道悬停](static/social/share-image.jpg)

[观看实机短片，约 7 秒](docs/media/night-flight.mp4) · [查看夜鳐飞行截图](static/projects/night-flight/manta.jpg)

## 本地运行

使用 Node.js 22.12 或更新的 LTS 版本，在仓库目录运行：

```sh
npm ci --force
npm run dev
```

打开终端显示的地址。页面开场后按 Enter 开始驾驶，或者在地址末尾加上 `#cyber` 直接前往赛博城。单人体验使用本地静态资源，无需 API 密钥。可将 `.env.example` 复制为 `.env`，启用压缩资源和背景音乐。运行 `npm run build` 生成 `dist/`，运行 `npm run preview` 预览生产构建。

| 操作 | 控制 |
| --- | --- |
| 驾驶及加速 | WASD / 方向键，Shift 加速 |
| 切换世界 | 鼠标左键双击，然后驾车穿过裂口 |
| 升空及下降 | 赛博城内按住空格 / Ctrl |
| 切换浮空车 | 驾驶时按 X，或在菜单的「浮空车外观」中选择 |
| 平移跟车视角 | 按住鼠标拖动，再次驾驶恢复跟车 |

## 定制

- **载具外观**：在皮肤列表里注册稳定的 ID、名称和模型类。模型在第一次使用时创建，飞行参数与碰撞体由载具管理。参考 [VehicleSkins.js](sources/Game/World/VehicleSkins.js) 和 [Manta.js](sources/Game/World/Manta.js)。
- **地图主题**：在主题列表注册主题类。`enter(directEntry)` 启用场景、设置落点，`leave()` 停用主题碰撞并恢复原世界状态。参考 [WorldThemes.js](sources/Game/World/WorldThemes.js) 和 [CyberCity.js](sources/Game/World/CyberCity.js)。
- **作品展板**：用自己的标题、链接和 KTX2 图片替换虚构的 Night Flight 示例。实验室展示上游公开实验，可单独替换。[项目数据](sources/data/projects.js) · [示例介绍页](static/projects/night-flight/index.html) · [实验室数据](sources/data/lab.js)

## 来源和许可

基础世界、原有玩法与美术源自 Bruno Simon 的 [folio-2025](https://github.com/brunosimon/folio-2025/tree/41046b57eeed8d156d9c3fd7fa259900baef7816)。软件沿用 MIT 许可。保留原作者署名，音乐及第三方素材按各自条款使用。[软件许可](license.md) · [原作音乐许可](static/sounds/musics/license.md) · [赛博城素材来源与许可](static/cyber/credits.txt)
