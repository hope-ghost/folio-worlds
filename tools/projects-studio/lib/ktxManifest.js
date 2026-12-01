import fs from 'node:fs/promises'
import path from 'path'
import { repoRoot } from './paths.js'

export const ktxManifestPath = path.join(repoRoot, 'tools/ktx-localize/manifest.json')

export const careerColors = {
    blue: '#5390ff',
    orange: '#ff8039',
    purple: '#b65fff',
    green: '#a2ffab',
}

export async function loadKtxManifest()
{
    const raw = await fs.readFile(ktxManifestPath, 'utf8')
    return JSON.parse(raw)
}

export function resolveKtxSourcePath(relativePath)
{
    return path.join(repoRoot, relativePath.replace(/\//g, path.sep))
}

export function filterKtxAssets(manifest, group)
{
    let assets = manifest.assets

    if(group)
        assets = assets.filter((asset) => asset.group === group)

    return assets
}

export function getCareerAssets(manifest)
{
    return filterKtxAssets(manifest, 'career')
        .slice()
        .sort((a, b) => (a.timeline?.order ?? 0) - (b.timeline?.order ?? 0))
}

export function getIntroAssets(manifest)
{
    return filterKtxAssets(manifest, 'intro')
}
