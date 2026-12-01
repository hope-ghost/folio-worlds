#!/usr/bin/env node
import dotenv from 'dotenv'
import fs from 'node:fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import {
    dirs,
    ensureDirs,
    exportPath,
    filterAssets,
    inboxPath,
    loadManifest,
    promptForAsset,
    repoRoot,
    resolveRepoPath,
    toolRoot,
} from './lib/paths.js'
import { buildAsset } from './lib/pipeline.js'
import { translateAsset } from './lib/providers.js'

const toolDir = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(toolDir, '.env') })

const [ command, ...rest ] = process.argv.slice(2)
const flags = parseFlags(rest)
const positional = rest.filter((arg) => !arg.startsWith('--'))

function parseFlags(args)
{
    const flags = {}

    for(let i = 0; i < args.length; i++)
    {
        const arg = args[i]

        if(arg === '--group')
            flags.group = args[++i]
        else if(arg === '--id')
            flags.id = args[++i]
        else if(arg === '--provider')
            flags.provider = args[++i]
        else if(arg === '--dry-run')
            flags.dryRun = true
        else if(arg === '--force')
            flags.force = true
    }

    return flags
}

function usage()
{
    console.log(`
KTX 本地化流水线 — tools/ktx-localize

用法:
  node cli.js list [--group intro|career]
  node cli.js export [--group intro]     导出英文原图到 export/，供 AI 批量编辑
  node cli.js translate [--group intro] [--provider copy|openai|yunwu|http]
  node cli.js build [--group intro]      从 inbox/ 缩放 + 写 static/*.png + 生成 *.ktx
  node cli.js run [--group intro]        translate + build 一步完成

copy 模式（推荐起步）:
  1. npm run ktx:export -- --group intro
  2. 用 AI 编辑 export/ 里的图，保存到 inbox/{id}.png
  3. npm run ktx:build -- --group intro

yunwu 模式（云雾 API，OpenAI 兼容）:
  1. 复制 .env.example → .env，填写 YUNWU_API_KEY
  2. npm run ktx:run -- --group career --provider yunwu

openai 模式:
  1. 复制 .env.example → .env，填写 OPENAI_API_KEY
  2. npm run ktx:run -- --group intro --provider openai

manifest: tools/ktx-localize/manifest.json
`)
}

async function main()
{
    if(!command || command === 'help' || command === '-h')
    {
        usage()
        return
    }

    await ensureDirs()
    const manifest = await loadManifest()
    const assets = filterAssets(manifest, flags)

    if(!assets.length)
    {
        console.error('没有匹配的 asset，请检查 --group / --id')
        process.exit(1)
    }

    if(command === 'list')
    {
        console.log(`默认提示词: ${manifest.defaultPrompt}\n`)

        for(const asset of assets)
        {
            const source = resolveRepoPath(asset.source)
            console.log(`${asset.id}`)
            console.log(`  group : ${asset.group}`)
            console.log(`  size  : ${asset.width}x${asset.height}`)
            console.log(`  preset: ${asset.preset}`)
            console.log(`  source: ${asset.source}`)
            console.log(`  inbox : ${path.relative(repoRoot, inboxPath(asset))}`)
            console.log('')
        }

        return
    }

    if(command === 'export')
    {
        for(const asset of assets)
        {
            const source = resolveRepoPath(asset.source)
            const target = exportPath(asset)
            await fs.copyFile(source, target)
            console.log(`${asset.id} → ${path.relative(repoRoot, target)}`)
        }

        console.log('\n将 export/ 中的图送入 AI 编辑，结果保存到 inbox/{id}.png')
        return
    }

    if(command === 'translate')
    {
        for(const asset of assets)
        {
            const source = resolveRepoPath(asset.source)
            const prompt = promptForAsset(manifest, asset)

            console.log(`${asset.id}`)

            if(flags.dryRun)
            {
                console.log(`  provider: ${flags.provider || process.env.KTX_LOCALIZE_PROVIDER || 'copy'}`)
                console.log(`  prompt  : ${prompt}`)
                continue
            }

            const translated = await translateAsset(asset, source, prompt, flags.provider)
            const inbox = inboxPath(asset)
            await fs.copyFile(translated, inbox)
            console.log(`  saved → ${path.relative(repoRoot, inbox)}`)
        }

        return
    }

    if(command === 'build')
    {
        for(const asset of assets)
        {
            const input = inboxPath(asset)

            try
            {
                await fs.access(input)
            }
            catch
            {
                console.warn(`跳过 ${asset.id}：缺少 ${path.relative(repoRoot, input)}`)
                continue
            }

            if(flags.dryRun)
            {
                console.log(`build ${asset.id}`)
                continue
            }

            const targetPng = resolveRepoPath(asset.source)
            const targetKtx = targetPng.replace(/\.png$/i, '.ktx')
            await buildAsset(asset, input, targetPng, targetKtx)
        }

        console.log('\n完成。运行 npm run dev 验证。')
        return
    }

    if(command === 'run')
    {
        for(const asset of assets)
        {
            const source = resolveRepoPath(asset.source)
            const prompt = promptForAsset(manifest, asset)

            console.log(`\n${asset.id}`)

            if(flags.dryRun)
            {
                console.log(`  would translate + build`)
                continue
            }

            const translated = await translateAsset(asset, source, prompt, flags.provider)
            const inbox = inboxPath(asset)
            await fs.copyFile(translated, inbox)

            const targetPng = resolveRepoPath(asset.source)
            const targetKtx = targetPng.replace(/\.png$/i, '.ktx')
            await buildAsset(asset, inbox, targetPng, targetKtx)
        }

        console.log('\n完成。运行 npm run dev 验证。')
        return
    }

    usage()
    process.exit(1)
}

main().catch((error) =>
{
    console.error(`\n[error] ${error.message}`)
    process.exit(1)
})
