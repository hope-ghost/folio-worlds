import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'node:child_process'
import { glob } from 'glob'
import fs from 'node:fs/promises'
import sharp from 'sharp'

const rootDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const inputArgument = process.argv[2]

if(!inputArgument)
{
    console.error('用法: node scripts/compress.js <目录或单个.png文件>')
    console.error('示例: node scripts/compress.js static/intro/mouseKeyboardLabel.png')
    process.exit(1)
}

const inputPath = path.resolve(rootDirectory, inputArgument)
const inputStat = await fs.stat(inputPath)
const isSingleFile = inputStat.isFile()
const targetDirectory = isSingleFile ? path.dirname(inputPath) : inputPath

function globPattern(base, pattern)
{
    return path.join(base, pattern).replace(/\\/g, '/')
}

/**
 * Prefer `ktx create` (KTX-Software v4.3+), fall back to legacy `toktx`.
 */
async function getTextureEncoder()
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

    throw new Error('未找到 ktx 或 toktx。请安装 KTX-Software 并将 bin 目录加入 PATH。\nhttps://github.com/KhronosGroup/KTX-Software/releases')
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

const introLabelSizes = {
    mouseKeyboardLabel: { width: 256, height: 128 },
    gamepadXboxLabel: { width: 256, height: 128 },
    gamepadPlaystationLabel: { width: 256, height: 128 },
    touchLabel: { width: 256, height: 128 },
}

/**
 * Intro label PNGs must be white-on-black, single-channel style (R channel used as mask).
 */
async function prepareIntroLabelPng(inputFile)
{
    const baseName = path.basename(inputFile, path.extname(inputFile))
    const expected = introLabelSizes[baseName]

    if(!expected)
        return inputFile

    const metadata = await sharp(inputFile).metadata()
    let pipeline = sharp(inputFile)

    if(metadata.width !== expected.width || metadata.height !== expected.height)
    {
        console.warn(`[warn] ${baseName}.png 尺寸为 ${metadata.width}x${metadata.height}，将自动缩放为 ${expected.width}x${expected.height}`)
        pipeline = pipeline.resize(expected.width, expected.height, { fit: 'fill' })
    }

    const preparedPath = inputFile.replace(/\.png$/, '.prepared.png')

    await pipeline
        .flatten({ background: '#000000' })
        .toColourspace('b-w')
        .png()
        .toFile(preparedPath)

    return preparedPath
}

/**
 * ktx create presets (KTX-Software v4.3+)
 */
const ktxCreatePresets = [
    [ /whispers\/whisperFlame.png$/,          [ '--format', 'R8_UNORM', '--encode', 'uastc', '--assign-tf', 'linear', '--swizzle', 'r001' ] ],
    [ /achievements\/glyphs.png$/,            [ '--format', 'R8_UNORM', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'linear', '--swizzle', 'r001' ] ],
    [ /areas\/satanStar.png$/,                [ '--format', 'R8_UNORM', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'linear', '--swizzle', 'r001' ] ],
    [ /floor\/slabs.png$/,                    [ '--format', 'R8_UNORM', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'linear', '--swizzle', 'r001' ] ],
    [ /foliage\/foliageSDF.png$/,             [ '--format', 'R8_UNORM', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'linear', '--swizzle', 'r001' ] ],
    [ /interactivePoints\/.+.png$/,           [ '--format', 'R8_UNORM', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'linear', '--swizzle', 'r001' ] ],
    [ /intro\/.+Label\.png$/,                 [ '--format', 'R8_UNORM', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'linear', '--swizzle', 'r001' ] ],
    [ /intro\/sound\.png$/,                   [ '--format', 'R8_UNORM', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'linear', '--swizzle', 'r001' ] ],
    [ /jukebox\/jukeboxMusicNotes.png$/,      [ '--format', 'R8_UNORM', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'linear', '--swizzle', 'r001' ] ],
    [ /overlay\/overlayPattern.png$/,         [ '--format', 'R8G8B8A8_UNORM', '--encode', 'uastc', '--assign-tf', 'linear' ] ],
    [ /palette.png$/,                         [ '--format', 'R8G8B8_SRGB', '--encode', 'uastc', '--generate-mipmap', '--assign-tf', 'srgb' ] ],
    [ /terrain\/terrain.png$/,                [ '--format', 'R8G8B8_SRGB', '--encode', 'uastc', '--generate-mipmap', '--assign-tf', 'linear' ] ],
    [ /career\/.+png$/,                       [ '--format', 'R8G8_SRGB', '--encode', 'uastc', '--assign-tf', 'srgb' ] ],
]

const ktxCreateDefault = [ '--format', 'R8G8B8_SRGB', '--encode', 'basis-lz', '--qlevel', '255', '--assign-tf', 'srgb' ]

/**
 * Legacy toktx presets
 */
const toktxPresets = [
    [ /whispers\/whisperFlame.png$/,          '--nowarn --2d --t2 --encode uastc --qlevel 255 --assign_oetf linear --target_type R --swizzle r001' ],
    [ /achievements\/glyphs.png$/,            '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf linear --target_type R --swizzle r001' ],
    [ /areas\/satanStar.png$/,                '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf linear --target_type R --swizzle r001' ],
    [ /floor\/slabs.png$/,                    '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf linear --target_type R --swizzle r001' ],
    [ /foliage\/foliageSDF.png$/,             '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf linear --target_type R --swizzle r001' ],
    [ /interactivePoints\/.+.png$/,           '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf linear --target_type R --swizzle r001' ],
    [ /intro\/.+Label\.png$/,                 '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf linear --target_type R --swizzle r001' ],
    [ /intro\/sound\.png$/,                   '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf linear --target_type R --swizzle r001' ],
    [ /jukebox\/jukeboxMusicNotes.png$/,      '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf linear --target_type R --swizzle r001' ],
    [ /overlay\/overlayPattern.png$/,         '--nowarn --2d --t2 --encode uastc --assign_oetf linear' ],
    [ /palette.png$/,                         '--nowarn --2d --t2 --encode uastc --genmipmap --assign_oetf srgb --target_type RGB' ],
    [ /terrain\/terrain.png$/,                '--nowarn --2d --t2 --encode uastc --genmipmap --assign_oetf linear --target_type RGB' ],
    [ /career\/.+png$/,                       '--nowarn --2d --t2 --encode uastc --assign_oetf srgb --target_type RG' ],
]

const toktxDefault = '--nowarn --2d --t2 --encode etc1s --qlevel 255 --assign_oetf srgb --target_type RGB'

function findPreset(presets, inputFile)
{
    const normalized = inputFile.replace(/\\/g, '/')
    const match = presets.find(([ pattern ]) => pattern.test(normalized))
    return match ? match[1] : null
}

async function compressTexture(inputFile, textureEncoder)
{
    const preparedFile = await prepareIntroLabelPng(inputFile)
    const ktx2File = inputFile.replace(/\.(png|jpg)$/, '.ktx')

    console.log(`${path.relative(rootDirectory, inputFile)} → ${path.relative(rootDirectory, ktx2File)}`)

    if(textureEncoder === 'ktx')
    {
        const preset = findPreset(ktxCreatePresets, inputFile) || ktxCreateDefault
        await runCommand('ktx', [ 'create', ...preset, preparedFile, ktx2File ])
    }
    else
    {
        const preset = findPreset(toktxPresets, inputFile) || toktxDefault
        await runCommand('toktx', [ ...preset.split(' '), ktx2File, preparedFile ])
    }

    if(preparedFile !== inputFile)
        await fs.unlink(preparedFile)
}

/**
 * Models (optional — requires gltf-transform on PATH, directory mode only)
 */
if(!isSingleFile)
{
    const files = await glob(
        globPattern(targetDirectory, '**/*.glb'),
        {
            ignore:
            {
                ignored: (p) => /-(draco|ktx|compressed).glb$/.test(p.name)
            }
        }
    )

    if(files.length)
    {
        console.log(`\n[glb] ${files.length} file(s)`)

        for(const inputFile of files)
        {
            const ktx2File = inputFile.replace('.glb', '-compressed.glb')

            await runCommand('gltf-transform', [
                'etc1s',
                inputFile,
                ktx2File,
                '--quality', '255',
                '--verbose'
            ])

            await runCommand('gltf-transform', [
                'draco',
                ktx2File,
                ktx2File,
                '--method', 'edgebreaker',
                '--quantization-volume', 'mesh',
                '--quantize-position', 12,
                '--quantize-normal', 6,
                '--quantize-texcoord', 6,
                '--quantize-color', 2,
                '--quantize-generic', 2
            ])
        }
    }
}

/**
 * Textures
 */
{
    const textureEncoder = await getTextureEncoder()
    console.log(`\n[textures] using ${textureEncoder}${textureEncoder === 'ktx' ? ' create' : ''}`)

    let files = []

    if(isSingleFile)
    {
        if(!/\.(png|jpg)$/i.test(inputPath))
            throw new Error('单文件模式仅支持 .png / .jpg')

        files = [ inputPath ]
        console.log(`[textures] single file: ${path.relative(rootDirectory, inputPath)}\n`)
    }
    else
    {
        console.log(`[textures] directory: ${targetDirectory}\n`)
        console.warn('[warn] 目录模式会压缩该目录下全部 PNG。建议只替换单张图时使用：')
        console.warn('       npm run compress:file -- static/intro/mouseKeyboardLabel.png\n')

        files = await glob(
            globPattern(targetDirectory, '**/*.{png,jpg}'),
            {
                ignore: '**/{ui,favicons,social}/**'
            }
        )
    }

    for(const inputFile of files)
        await compressTexture(inputFile, textureEncoder)

    if(!files.length)
        console.log('No PNG/JPG files found.')
}

/**
 * UI images (directory mode only)
 */
if(!isSingleFile)
{
    const files = await glob(globPattern(targetDirectory, 'ui/**/*.{png,jpg}'))

    if(files.length)
    {
        console.log(`\n[ui] ${files.length} file(s)`)

        for(const inputFile of files)
        {
            const webpFile = inputFile.replace(/\.(png|jpg)$/, '.webp')

            await sharp(inputFile)
                .webp({ quality: 80 })
                .toFile(webpFile)
        }
    }
}
