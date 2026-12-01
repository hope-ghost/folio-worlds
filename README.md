# Folio Worlds · 可游玩的 3D 个人作品集

[在线试玩 Folio Worlds](https://hope-ghost.github.io/folio-worlds/) · [直接体验赛博城示例](https://hope-ghost.github.io/folio-worlds/#cyber)

Folio Worlds is a playable Three.js portfolio template based on Bruno Simon’s interactive 3D portfolio. Drive between exhibits, add your own world themes and vehicle skins, and cross a rift to switch worlds. The template includes a Chinese localization and Folio Studio, a local visual editor for project screenshots and stone inscriptions.

Bruno Simon 把自己的作品集做成了一个可以开车探索的 3D 世界。想看他做过什么，就把车开到项目展区，停在展板前翻看截图；想了解他的职业经历，就沿着石碑读下去；实验室里还陈列着可以打开体验的互动作品。作品、简历和实验各自占据地图上的一个地点，访客可以自己决定先去哪儿。[体验 Bruno Simon 的原作](https://bruno-simon.com/) · [原作源码](https://github.com/brunosimon/folio-2025)

**Folio Worlds 是可扩展的中文作品集模板。你可以给同一张作品集地图添加自己的世界主题包和载具皮肤。** 玩家双击打开裂隙，驾车穿过去，就会进入下一个已注册的主题。仓库用赛博城演示这套机制：同一个入口可以连到你下一次设计的世界。作品展板、实验室截图和石碑文字则可以直接在随仓库提供的 **Folio Studio** 中编辑。

| 原作 · 驾车探索作品集 | 主题包示例 · 穿过裂隙后的赛博城 |
| --- | --- |
| ![原作中的红色越野车停在木桥旁](static/social/share-image.png) | ![红隼浮空车悬停在赛博城大道上](static/social/share-image.jpg) |

## 扩展世界：让裂隙通往你的主题包

双击鼠标左键会在车前打开裂隙。**穿过去才切换世界**，每穿过一次，便按注册顺序进入下一个主题，最后回到起点。模板自带原世界和赛博城；如果在赛博城之后注册自己的主题，路线就会变成「原世界 → 赛博城 → 自定义主题 → 原世界」。

1. 实现一个主题类。在 `enter(directEntry)` 中布置建筑、灯光、碰撞体或出生点，在 `leave()` 中停用它们并恢复进入前的状态。
2. 把主题 ID 和类加入主题列表。裂隙从同一份列表读取顺序，新增世界时可以直接复用现有穿越逻辑。[主题注册表](sources/Game/World/WorldThemes.js) · [裂隙实现](sources/Game/World/WorldRift.js)
3. 根据主题选择驾驶体验。例如，赛博城声明 `vehicleType = 'hovercar'` 和 `cameraMode = 'chase'`，因此穿过去后能从车后视角驾驶浮空车。它的街道、交通、雾色以及水中穿门的落点都由这个主题自己管理。[赛博城示例](sources/Game/World/CyberCity.js)

### 为载具添加皮肤

「红隼」用四个风扇提供升力，「夜鳐」有后掠三角翼和双尾喷。驾驶浮空车时按 **X** 即可换装，高度、速度和朝向都能延续。也可以在菜单中预选皮肤，下次进入时会记住选择。

添加自己的浮空车时，创建一个外观模型类，再用稳定的 `id`、显示名称 `name` 和模型类 `model` 注册。模型可以复用悬浮、侧倾和喷流动画，飞行控制与碰撞沿用同一辆车。[皮肤注册表](sources/Game/World/VehicleSkins.js) · [共用动画](sources/Game/World/HovercarModel.js) · [夜鳐示例](sources/Game/World/Manta.js)

[观看实机短片：驾驶、换装与升空（约 7 秒）](docs/media/night-flight.mp4) · [查看夜鳐飞行截图](static/projects/night-flight/manta.jpg)

## 定制作品集：用 Folio Studio 编辑内容

**公开版包含可直接运行的 Folio Studio。** 安装下方的项目依赖后，在仓库目录执行：

```sh
npm run folio:studio
```

浏览器打开 `http://127.0.0.1:3456`。编辑器从本地项目读取内容，点击「应用更改」会写回游戏使用的数据和贴图。生成 KTX 贴图需要把 KTX-Software 的 `ktx` 或 `toktx` 加入 PATH。上传、排序、文字排版和预览均可在本地完成。[Studio 源码](tools/projects-studio) · [下载 KTX-Software](https://github.com/KhronosGroup/KTX-Software/releases)

| Studio 面板 | 可以编辑什么 |
| --- | --- |
| Projects | 打开自带的 Night Flight 示例，修改标题和链接、上传截图、拖拽排序。保存后到游戏的项目展板翻看新截图。 |
| Lab | 编辑实验名称和链接，上传一张主图，自动生成展板大图和列表缩略图。 |
| KTX 文字 | 在时间轴上选择石碑，逐行修改刻字，预览排版并生成贴图。同一面板也能编辑键鼠、手柄和触屏的开场提示。 |

![Folio Studio 中可编辑的 Night Flight 示例项目](docs/media/folio-studio.jpg)

## 中文体验

访客可以用中文菜单、操作说明和成就提示探索原作。地图上的「项目」「职业」「实验室」与场景交互提示使用相同的名称。公开版附带中文开场提示和六块可改写的示例石碑，方便替换成自己的职业经历。[中文地图](sources/Game/Map.js) · [石碑与开场文字配置](tools/projects-studio/data/ktx-text.json)

## 本地运行

使用 Node.js 22.12 或更新的 LTS 版本，在仓库目录执行：

```sh
npm ci --force
npm run dev
```

打开终端显示的地址，按 Enter 开始驾驶。首次体验建议从原世界出发，去项目区看展板，再双击穿门。如果想直接试飞，在地址末尾加上 `#cyber`。

| 操作 | 控制 |
| --- | --- |
| 驾驶、加速 | WASD 或方向键，Shift 加速 |
| 往返两个世界 | 双击鼠标左键打开裂隙，驾车穿过 |
| 浮空车升降 | 按住空格升空，按住 Ctrl 下降 |
| 切换浮空车皮肤 | 按 X，或在菜单的「浮空车外观」里选择 |
| 移动跟车镜头 | 按住鼠标拖动，再次驾驶恢复跟车 |

单人体验使用本地静态资源，无需 API 密钥。可将 `.env.example` 复制为 `.env` 以启用压缩资源和背景音乐。运行 `npm run build` 生成 `dist/`，运行 `npm run preview` 预览生产构建。

## 来源与许可

基础世界、原有玩法与美术源自 Bruno Simon 的 *folio-2025*。软件沿用 MIT 许可，音乐及第三方素材按各自条款使用。[上游基线版本](https://github.com/brunosimon/folio-2025/tree/41046b57eeed8d156d9c3fd7fa259900baef7816) · [软件许可](license.md) · [原作音乐许可](static/sounds/musics/license.md) · [赛博城素材来源与许可](static/cyber/credits.txt)
