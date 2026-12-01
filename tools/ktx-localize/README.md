# ktx-localize

把 folio-2025 里需要汉化的 KTX 源 PNG，从「AI 译图 → 缩放 → 压 KTX → 写入 static/」做成一条命令。

> **推荐**：日常编辑职业经历与开场文字请用 **Folio Studio**（`npm run projects:studio` →「KTX 文字」标签），支持可视化时间轴、逐行编辑与实时预览。本 CLI 适合 AI 批量译图或脚本自动化。

## 目录

| 路径 | 用途 |
|---|---|
| `manifest.json` | 贴图清单（尺寸、preset、输出路径） |
| `export/` | `ktx:export` 导出的英文原图，丢给 AI 编辑 |
| `inbox/` | AI 结果，命名为 `{id}.png` |
| `.cache/` | openai/http 模式 API 缓存 |
| `.env` | 密钥（从 `.env.example` 复制） |

## 推荐流程（copy 模式，配合你现在的 AI 网页编辑）

```bash
# 1. 导出英文原图
npm run ktx:export -- --group intro

# 2. 把 tools/ktx-localize/export/*.png 上传到 AI，提示词例如：
#    「将该图片中的英文文字翻译成简体中文，保持字体、排版、颜色与背景完全一致。」

# 3. 下载 AI 结果，按 id 命名放进 inbox/
#    例如 tools/ktx-localize/inbox/intro.mouseKeyboardLabel.png

# 4. 自动缩放 + 写 static/*.png + 生成 *.ktx
npm run ktx:build -- --group intro

# 5. 验证
npm run dev
```

## 全自动（云雾 API，推荐国内）

云雾为 OpenAI 兼容中转，接口 `POST /v1/images/edits`，与官方图像编辑格式一致。

```bash
cp tools/ktx-localize/.env.example tools/ktx-localize/.env
# 编辑 .env，填写 YUNWU_API_KEY（在 yunwu.ai 控制台获取）

npm run ktx:run -- --group career --provider yunwu
```

可选环境变量：`YUNWU_BASE_URL`（默认 `https://yunwu.ai/v1`）、`YUNWU_IMAGE_MODEL`（默认 `gpt-image-1`，亦可用 `gpt-image-2`）。

## 全自动（OpenAI 图像编辑 API）

```bash
cp tools/ktx-localize/.env.example tools/ktx-localize/.env
# 编辑 .env，填写 OPENAI_API_KEY

npm run ktx:run -- --group intro --provider openai
```

## 命令

| 命令 | 说明 |
|---|---|
| `npm run ktx:list -- --group intro` | 查看清单 |
| `npm run ktx:export -- --group intro` | 导出原图到 export/ |
| `npm run ktx:translate -- --group intro` | 仅 AI 译图 → inbox/ |
| `npm run ktx:build -- --group intro` | inbox/ → static/（PNG+KTX） |
| `npm run ktx:run -- --group career --provider yunwu` | 云雾 API 一步完成 |
| `npm run ktx:run -- --group intro --provider openai` | OpenAI 一步完成 |

## 新增贴图

编辑 `manifest.json`，增加 `id / source / width / height / preset`：

- `introLabel` — 白字黑底，R 通道遮罩（开场 Label）
- `career` — 职业区石碑

## 依赖

- 项目根目录已 `npm install`（sharp、dotenv）
- [KTX-Software](https://github.com/KhronosGroup/KTX-Software/releases) 的 `ktx` 在 PATH 中

## 注意

- **只 build 你改过的 group**，避免误压 `sound.ktx` 等无关文件
- intro Label 标准尺寸 **256×128**；脚本会自动缩放，但源图尽量对齐
- 单张应急仍可用：`npm run compress:file -- static/intro/mouseKeyboardLabel.png`
