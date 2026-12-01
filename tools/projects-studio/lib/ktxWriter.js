import fs from 'node:fs/promises'
import path from 'path'
import { toolRoot } from './paths.js'
import { getCareerAssets, getIntroAssets, loadKtxManifest } from './ktxManifest.js'

export const ktxTextPath = path.join(toolRoot, 'data/ktx-text.json')

/** @typedef {'file' | 'text' | 'upload'} KtxAssetSource */

export function normalizeLines(lines)
{
    return (lines || []).map((line) => String(line).trim()).filter(Boolean)
}

export async function loadKtxTextConfig()
{
    const manifest = await loadKtxManifest()

    let stored = {}

    try
    {
        stored = JSON.parse(await fs.readFile(ktxTextPath, 'utf8'))
    }
    catch
    {
        // first run
    }

    const assets = {}

    for(const asset of [ ...getCareerAssets(manifest), ...getIntroAssets(manifest) ])
    {
        const saved = stored.assets?.[asset.id]
        const defaultLines = asset.defaultLines || []

        assets[asset.id] = {
            lines: saved?.lines?.length ? saved.lines : [ ...defaultLines ],
            source: saved?.source ?? 'file',
            prompt: saved?.prompt ?? '',
        }
    }

    return {
        careerStartYear: manifest.timeline?.startYear ?? 2008,
        careerEndYear: manifest.timeline?.endYear ?? 2025,
        assets,
    }
}

export async function saveKtxTextConfig(config)
{
    await fs.mkdir(path.dirname(ktxTextPath), { recursive: true })

    const assets = {}

    for(const [ id, entry ] of Object.entries(config.assets))
    {
        assets[id] = {
            lines: normalizeLines(entry.lines),
            source: entry.source ?? 'file',
            ...(entry.prompt ? { prompt: String(entry.prompt).trim() } : {}),
        }
    }

    await fs.writeFile(ktxTextPath, `${JSON.stringify({ assets }, null, 2)}\n`, 'utf8')
}

export function validateKtxPayload(manifest, payload)
{
    const errors = []

    if(!payload?.assets || typeof payload.assets !== 'object')
        return [ '缺少 assets 数据' ]

    for(const asset of manifest.assets)
    {
        const entry = payload.assets[asset.id]

        if(!entry)
        {
            errors.push(`缺少 ${asset.id}`)
            continue
        }

        const source = entry.source ?? 'file'

        if(source === 'text')
        {
            const lines = normalizeLines(entry.lines)
            const maxLines = asset.maxLines ?? (asset.height >= 90 ? 3 : 2)

            if(!lines.length)
                errors.push(`${asset.id}（文字模式）至少一行文字`)

            if(lines.length > maxLines)
                errors.push(`${asset.id} 最多 ${maxLines} 行`)
        }
    }

    return errors
}

export function linesEqual(a, b)
{
    return JSON.stringify(normalizeLines(a)) === JSON.stringify(normalizeLines(b))
}
