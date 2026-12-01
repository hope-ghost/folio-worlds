import fs from 'node:fs/promises'
import path from 'path'
import { translateAsset } from '../../ktx-localize/lib/providers.js'
import { loadKtxManifest, resolveKtxSourcePath } from './ktxManifest.js'
import { repoRoot } from './paths.js'

const ktxToolRoot = path.join(repoRoot, 'tools/ktx-localize')
const aiCacheDir = path.join(ktxToolRoot, '.cache')

export function getAiProviders()
{
    return [
        {
            id: 'yunwu',
            label: '云雾 API（推荐国内）',
            available: Boolean(process.env.YUNWU_API_KEY),
        },
        {
            id: 'openai',
            label: 'OpenAI 图像编辑',
            available: Boolean(process.env.OPENAI_API_KEY),
        },
        {
            id: 'http',
            label: '自定义 HTTP',
            available: Boolean(process.env.KTX_LOCALIZE_HTTP_URL),
        },
    ]
}

export function resolveDefaultAiProvider()
{
    const configured = getAiProviders().filter((item) => item.available)

    if(!configured.length)
        return null

    const preferred = process.env.KTX_LOCALIZE_PROVIDER

    if(preferred && configured.some((item) => item.id === preferred))
        return preferred

    if(configured.some((item) => item.id === 'yunwu'))
        return 'yunwu'

    return configured[0].id
}

export async function getDefaultAiPrompt()
{
    const manifest = await loadKtxManifest()
    return process.env.KTX_LOCALIZE_PROMPT || manifest.defaultPrompt || ''
}

export async function resolveAiSourcePng(asset, { input = 'current' } = {})
{
    if(input === 'export')
    {
        const exportFile = path.join(ktxToolRoot, 'export', `${asset.id}.png`)

        try
        {
            await fs.access(exportFile)
            return exportFile
        }
        catch
        {
            // fall through
        }
    }

    return resolveKtxSourcePath(asset.source)
}

export async function runAiImageEdit(assetId, { prompt, provider, force = false, input = 'current' })
{
    const manifest = await loadKtxManifest()
    const asset = manifest.assets.find((item) => item.id === assetId)

    if(!asset)
        throw new Error(`未知贴图: ${assetId}`)

    const providerId = provider || resolveDefaultAiProvider()

    if(!providerId)
        throw new Error('未配置 AI 密钥。请复制 tools/ktx-localize/.env.example → tools/ktx-localize/.env 并填写 YUNWU_API_KEY 或 OPENAI_API_KEY')

    if(!prompt?.trim())
        throw new Error('请填写 AI 提示词')

    const sourcePng = await resolveAiSourcePng(asset, { input })

    try
    {
        await fs.access(sourcePng)
    }
    catch
    {
        throw new Error(`找不到源图: ${path.relative(repoRoot, sourcePng)}`)
    }

    if(force)
        await fs.unlink(path.join(aiCacheDir, `${asset.id}.png`)).catch(() => {})

    await fs.mkdir(aiCacheDir, { recursive: true })

    const resultPath = await translateAsset(asset, sourcePng, prompt.trim(), providerId)
    const buffer = await fs.readFile(resultPath)

    return {
        id: asset.id,
        provider: providerId,
        sourcePng: path.relative(repoRoot, sourcePng),
        preview: `data:image/png;base64,${buffer.toString('base64')}`,
    }
}

export async function exportAssetToKtxExport(assetId)
{
    const manifest = await loadKtxManifest()
    const asset = manifest.assets.find((item) => item.id === assetId)

    if(!asset)
        throw new Error(`未知贴图: ${assetId}`)

    const source = resolveKtxSourcePath(asset.source)
    const exportDir = path.join(ktxToolRoot, 'export')
    const target = path.join(exportDir, `${asset.id}.png`)

    await fs.mkdir(exportDir, { recursive: true })
    await fs.copyFile(source, target)

    return path.relative(repoRoot, target)
}
