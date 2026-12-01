import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import sharp from 'sharp'

export const presets = {
    introLabel: {
        ktx: [ '--format', 'R8_UNORM', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'linear', '--swizzle', 'r001' ],
        toktx: '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf linear --target_type R --swizzle r001',
        prepare: 'introLabel',
    },
    career: {
        ktx: [ '--format', 'R8G8_SRGB', '--encode', 'uastc', '--assign-tf', 'srgb' ],
        toktx: '--nowarn --2d --t2 --encode uastc --assign_oetf srgb --target_type RG',
        prepare: 'career',
    },
}

export async function getTextureEncoder()
{
    for(const command of [ 'ktx', 'toktx' ])
    {
        const available = await new Promise((resolve) =>
        {
            // Windows 上 `ktx help` 会打开本地 HTML 文档，用 --version 检测即可
            const child = spawn(command, [ '--version' ], { stdio: 'ignore' })
            child.on('error', () => resolve(false))
            child.on('close', (code) => resolve(code === 0))
        })

        if(available)
            return command
    }

    throw new Error('未找到 ktx / toktx。请安装 KTX-Software 并加入 PATH。')
}

function runCommand(command, args)
{
    return new Promise((resolve, reject) =>
    {
        const child = spawn(command, args, { stdio: 'inherit' })
        child.on('error', reject)
        child.on('close', (code) =>
        {
            if(code === 0)
                resolve()
            else
                reject(new Error(`${command} exited with code ${code}`))
        })
    })
}

export async function preparePng(inputFile, outputFile, asset)
{
    const preset = presets[asset.preset]
    if(!preset)
        throw new Error(`Unknown preset: ${asset.preset}`)

    let pipeline = sharp(inputFile)
    const metadata = await pipeline.metadata()

    if(metadata.width !== asset.width || metadata.height !== asset.height)
    {
        console.log(`  resize ${metadata.width}x${metadata.height} → ${asset.width}x${asset.height}`)
        pipeline = sharp(inputFile).resize(asset.width, asset.height, { fit: 'fill' })
    }

    if(preset.prepare === 'introLabel')
    {
        await pipeline
            .flatten({ background: '#000000' })
            .toColourspace('b-w')
            .png()
            .toFile(outputFile)
    }
    else
    {
        await pipeline.png().toFile(outputFile)
    }

    return outputFile
}

export async function pngToKtx(preparedPng, ktxPath, asset)
{
    const preset = presets[asset.preset]
    const encoder = await getTextureEncoder()

    if(encoder === 'ktx')
        await runCommand('ktx', [ 'create', ...preset.ktx, preparedPng, ktxPath ])
    else
        await runCommand('toktx', [ ...preset.toktx.split(' '), ktxPath, preparedPng ])
}

export async function buildAsset(asset, inputPng, targetPng, targetKtx)
{
    const tempPrepared = `${targetPng}.prepared.png`

    console.log(`→ ${asset.id}`)
    await preparePng(inputPng, tempPrepared, asset)
    await fs.copyFile(tempPrepared, targetPng)
    await pngToKtx(tempPrepared, targetKtx, asset)
    await fs.unlink(tempPrepared)

    console.log(`  png: ${targetPng}`)
    console.log(`  ktx: ${targetKtx}`)
}
