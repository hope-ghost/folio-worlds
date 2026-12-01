import fs from 'node:fs/promises'
import path from 'path'
import { dirs } from './paths.js'

/**
 * copy 模式：从 inbox/{asset.id}.png 读取（你在 AI 工具里编辑好后丢进来）
 */
export async function translateWithCopy(asset, sourcePng, prompt)
{
    const inboxFile = path.join(dirs.inbox, `${asset.id}.png`)

    try
    {
        await fs.access(inboxFile)
    }
    catch
    {
        throw new Error(`缺少 inbox 文件: ${path.relative(process.cwd(), inboxFile)}\n  请把 AI 编辑后的 PNG 命名为 ${asset.id}.png 放入 tools/ktx-localize/inbox/`)
    }

    console.log(`  copy ${path.basename(inboxFile)}`)
    return inboxFile
}

/**
 * OpenAI 兼容图像编辑 API（OpenAI / 云雾等中转）
 */
async function translateWithImagesEdits(asset, sourcePng, prompt, { apiKey, baseUrl, model, label })
{
    const cacheFile = path.join(dirs.cache, `${asset.id}.png`)

    if(await exists(cacheFile))
    {
        console.log(`  cache hit ${path.basename(cacheFile)}`)
        return cacheFile
    }

    const imageBuffer = await fs.readFile(sourcePng)
    const form = new FormData()
    form.append('model', model)
    form.append('prompt', prompt)
    form.append('image', new Blob([ imageBuffer ], { type: 'image/png' }), path.basename(sourcePng))

    const endpoint = `${baseUrl.replace(/\/$/, '')}/images/edits`
    console.log(`  ${label} ${model} …`)

    const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
        },
        body: form,
    })

    if(!response.ok)
    {
        const text = await response.text()
        throw new Error(`${label} ${response.status}: ${text}`)
    }

    const json = await response.json()
    const item = json?.data?.[0]
    const b64 = item?.b64_json

    if(b64)
    {
        await fs.writeFile(cacheFile, Buffer.from(b64, 'base64'))
        return cacheFile
    }

    const url = item?.url

    if(url)
    {
        const imageResponse = await fetch(url)

        if(!imageResponse.ok)
            throw new Error(`${label} 下载图片失败 ${imageResponse.status}`)

        await fs.writeFile(cacheFile, Buffer.from(await imageResponse.arrayBuffer()))
        return cacheFile
    }

    throw new Error(`${label} 响应缺少 data[0].b64_json 或 data[0].url`)
}

/**
 * OpenAI 图像编辑 API
 */
export async function translateWithOpenai(asset, sourcePng, prompt)
{
    const apiKey = process.env.OPENAI_API_KEY

    if(!apiKey)
        throw new Error('请设置 OPENAI_API_KEY（见 tools/ktx-localize/.env.example）')

    return translateWithImagesEdits(asset, sourcePng, prompt, {
        apiKey,
        baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
        model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1',
        label: 'openai',
    })
}

/**
 * 云雾 API — OpenAI 兼容 /v1/images/edits
 * 文档: https://yunwu.apifox.cn/api-446294920
 */
export async function translateWithYunwu(asset, sourcePng, prompt)
{
    const apiKey = process.env.YUNWU_API_KEY

    if(!apiKey)
        throw new Error('请设置 YUNWU_API_KEY（见 tools/ktx-localize/.env.example）')

    return translateWithImagesEdits(asset, sourcePng, prompt, {
        apiKey,
        baseUrl: process.env.YUNWU_BASE_URL || 'https://yunwu.ai/v1',
        model: process.env.YUNWU_IMAGE_MODEL || 'gpt-image-1',
        label: 'yunwu',
    })
}

/**
 * 自定义 HTTP：POST multipart image+prompt，响应 body 为 PNG
 */
export async function translateWithHttp(asset, sourcePng, prompt)
{
    const url = process.env.KTX_LOCALIZE_HTTP_URL
    if(!url)
        throw new Error('请设置 KTX_LOCALIZE_HTTP_URL')

    const cacheFile = path.join(dirs.cache, `${asset.id}.png`)

    if(await exists(cacheFile))
    {
        console.log(`  cache hit ${path.basename(cacheFile)}`)
        return cacheFile
    }

    const imageBuffer = await fs.readFile(sourcePng)
    const form = new FormData()
    form.append('prompt', prompt)
    form.append('image', new Blob([ imageBuffer ], { type: 'image/png' }), path.basename(sourcePng))

    console.log(`  http ${url} …`)

    const response = await fetch(url, { method: 'POST', body: form })

    if(!response.ok)
    {
        const text = await response.text()
        throw new Error(`HTTP ${response.status}: ${text}`)
    }

    const buffer = Buffer.from(await response.arrayBuffer())
    await fs.writeFile(cacheFile, buffer)
    return cacheFile
}

async function exists(file)
{
    try
    {
        await fs.access(file)
        return true
    }
    catch
    {
        return false
    }
}

export async function translateAsset(asset, sourcePng, prompt, providerName)
{
    const provider = providerName || process.env.KTX_LOCALIZE_PROVIDER || 'copy'

    if(provider === 'copy')
        return translateWithCopy(asset, sourcePng, prompt)

    if(provider === 'openai')
        return translateWithOpenai(asset, sourcePng, prompt)

    if(provider === 'yunwu')
        return translateWithYunwu(asset, sourcePng, prompt)

    if(provider === 'http')
        return translateWithHttp(asset, sourcePng, prompt)

    throw new Error(`未知 provider: ${provider}（可选: copy | openai | yunwu | http）`)
}
