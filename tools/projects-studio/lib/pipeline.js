import { spawn } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs/promises'
import sharp from 'sharp'
import { IMAGE_HEIGHT, IMAGE_WIDTH, LAB_MINI_HEIGHT, LAB_MINI_WIDTH, imagePaths, labImagePaths, repoRoot } from './paths.js'

const compressScript = path.join(repoRoot, 'scripts/compress.js')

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

    return null
}

function runCommand(command, args, options = {})
{
    return new Promise((resolve, reject) =>
    {
        const child = spawn(command, args, { stdio: 'pipe', cwd: repoRoot, ...options })
        let stderr = ''

        child.stderr.on('data', (chunk) => { stderr += chunk })

        child.on('error', reject)
        child.on('close', (code) =>
        {
            if(code === 0)
                resolve()
            else
                reject(new Error(`${command} exited with code ${code}${stderr ? `: ${stderr.trim()}` : ''}`))
        })
    })
}

const KTX2_IDENTIFIER = Buffer.from([ 0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A ])

function readKtx2Size(ktxPath)
{
    return fs.readFile(ktxPath).then((buffer) =>
    {
        if(buffer.length < 28 || !buffer.subarray(0, 12).equals(KTX2_IDENTIFIER))
            throw new Error(`无效的 KTX2: ${path.basename(ktxPath)}`)

        return {
            width: buffer.readUInt32LE(20),
            height: buffer.readUInt32LE(24),
            bytes: buffer.length,
        }
    })
}

async function assertKtxSize(ktxPath, width, height)
{
    const size = await readKtx2Size(ktxPath)

    if(size.width !== width || size.height !== height)
    {
        throw new Error(
            `${path.basename(ktxPath)} 尺寸为 ${size.width}×${size.height}，应为 ${width}×${height}`
        )
    }

    return size
}

export async function preparePng(inputBuffer, outputPath, width, height)
{
    const metadata = await sharp(inputBuffer).metadata()

    let pipeline = sharp(inputBuffer)

    if(metadata.width !== width || metadata.height !== height)
        pipeline = pipeline.resize(width, height, { fit: 'fill' })

    // 与游戏 KTX 预设一致：不透明 RGB（上传图常带 alpha，直接压 KTX 会导致 WebGPU 加载异常）
    await pipeline.flatten({ background: '#000000' }).png().toFile(outputPath)

    return {
        resized: metadata.width !== width || metadata.height !== height,
        from: `${metadata.width}x${metadata.height}`,
        to: `${width}x${height}`,
    }
}

export async function prepareProjectPng(inputBuffer, outputPath)
{
    return preparePng(inputBuffer, outputPath, IMAGE_WIDTH, IMAGE_HEIGHT)
}

/** 与 npm run compress:file 相同，保证 KTX 与手动流程一致 */
export async function compressPngFile(pngPath, expectedWidth, expectedHeight)
{
    const relative = path.relative(repoRoot, pngPath).replace(/\\/g, '/')

    if(relative.startsWith('..'))
        throw new Error(`PNG 不在仓库内: ${pngPath}`)

    const ktxPath = pngPath.replace(/\.png$/i, '.ktx')

    await fs.unlink(ktxPath).catch(() => {})

    await runCommand('node', [ compressScript, relative ])

    try
    {
        const size = await assertKtxSize(ktxPath, expectedWidth, expectedHeight)

        if(size.bytes < 1024)
            throw new Error(`${path.basename(ktxPath)} 过小（${size.bytes} 字节），可能压缩失败`)
    }
    catch(error)
    {
        if(error.code === 'ENOENT')
            throw new Error(`未生成 KTX: ${path.basename(ktxPath)}`)

        throw error
    }
}

export async function processProjectImage(slug, index, inputBuffer)
{
    const { png, ktx, ktxKey } = imagePaths(slug, index)
    const resizeInfo = await prepareProjectPng(inputBuffer, png)
    await compressPngFile(png, IMAGE_WIDTH, IMAGE_HEIGHT)

    return {
        ktxKey,
        png,
        ktx,
        resizeInfo,
    }
}

export async function processLabImage(slug, inputBuffer)
{
    const { main, mini } = labImagePaths(slug)

    const mainResize = await preparePng(inputBuffer, main.png, IMAGE_WIDTH, IMAGE_HEIGHT)
    await compressPngFile(main.png, IMAGE_WIDTH, IMAGE_HEIGHT)

    const miniResize = await preparePng(inputBuffer, mini.png, LAB_MINI_WIDTH, LAB_MINI_HEIGHT)
    await compressPngFile(mini.png, LAB_MINI_WIDTH, LAB_MINI_HEIGHT)

    return {
        image: main.ktxKey,
        imageMini: mini.ktxKey,
        mainResize,
        miniResize,
    }
}
