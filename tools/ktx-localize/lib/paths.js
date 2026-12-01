import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'node:fs/promises'

export const toolRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const repoRoot = path.resolve(toolRoot, '../..')

export const dirs = {
    inbox: path.join(toolRoot, 'inbox'),
    outbox: path.join(toolRoot, 'outbox'),
    export: path.join(toolRoot, 'export'),
    cache: path.join(toolRoot, '.cache'),
}

export async function ensureDirs()
{
    for(const dir of Object.values(dirs))
        await fs.mkdir(dir, { recursive: true })
}

export async function loadManifest()
{
    const raw = await fs.readFile(path.join(toolRoot, 'manifest.json'), 'utf8')
    return JSON.parse(raw)
}

export function resolveRepoPath(relativePath)
{
    return path.join(repoRoot, relativePath.replace(/\//g, path.sep))
}

export function filterAssets(manifest, { group, id })
{
    let assets = manifest.assets

    if(group)
        assets = assets.filter((asset) => asset.group === group)

    if(id)
        assets = assets.filter((asset) => asset.id === id)

    return assets
}

export function inboxPath(asset)
{
    return path.join(dirs.inbox, `${asset.id}.png`)
}

export function outboxPngPath(asset)
{
    return path.join(dirs.outbox, `${asset.id}.png`)
}

export function exportPath(asset)
{
    return path.join(dirs.export, `${asset.id}.png`)
}

export function promptForAsset(manifest, asset)
{
    return asset.prompt || process.env.KTX_LOCALIZE_PROMPT || manifest.defaultPrompt
}
