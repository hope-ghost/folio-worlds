import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'path'
import { buildAsset } from '../../ktx-localize/lib/pipeline.js'
import { resolveKtxSourcePath } from './ktxManifest.js'
import { renderAssetPng } from './ktxRenderer.js'
import { compressPngFile, preparePng } from './pipeline.js'

export async function applyKtxAssetFromBuffer(asset, inputBuffer)
{
    const targetPng = resolveKtxSourcePath(asset.source)
    const targetKtx = targetPng.replace(/\.png$/i, '.ktx')
    const tempInput = path.join(os.tmpdir(), `folio-ktx-${asset.id.replace(/[^\w.-]+/g, '_')}.png`)

    await fs.writeFile(tempInput, inputBuffer)

    try
    {
        if(asset.preset === 'introLabel')
            await buildAsset(asset, tempInput, targetPng, targetKtx)
        else
        {
            await preparePng(inputBuffer, targetPng, asset.width, asset.height)
            await compressPngFile(targetPng, asset.width, asset.height)
        }
    }
    finally
    {
        await fs.unlink(tempInput).catch(() => {})
    }

    return {
        id: asset.id,
        png: targetPng,
        ktx: targetKtx,
        width: asset.width,
        height: asset.height,
    }
}

export async function applyKtxAsset(asset, lines)
{
    const pngBuffer = await renderAssetPng(asset, lines)
    return applyKtxAssetFromBuffer(asset, pngBuffer)
}

export async function readStaticAssetPreview(asset)
{
    const pngPath = resolveKtxSourcePath(asset.source)

    try
    {
        const buffer = await fs.readFile(pngPath)
        return `data:image/png;base64,${buffer.toString('base64')}`
    }
    catch
    {
        return null
    }
}

export async function staticAssetExists(asset)
{
    try
    {
        await fs.access(resolveKtxSourcePath(asset.source))
        return true
    }
    catch
    {
        return false
    }
}
