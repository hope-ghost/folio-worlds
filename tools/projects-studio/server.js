import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ensureDirs, imagePaths, labImagePaths, paths, repoRoot } from './lib/paths.js'
import { getTextureEncoder, processLabImage, processProjectImage } from './lib/pipeline.js'
import { formatLab, normalizeLoadedLab, validateLab } from './lib/labWriter.js'
import { formatProjects, normalizeLoadedProject, validateProjects } from './lib/projectsWriter.js'
import { careerColors, getCareerAssets, getIntroAssets, loadKtxManifest } from './lib/ktxManifest.js'
import { applyKtxAsset, applyKtxAssetFromBuffer, readStaticAssetPreview, staticAssetExists } from './lib/ktxPipeline.js'
import { renderAssetPng } from './lib/ktxRenderer.js'
import { linesEqual, loadKtxTextConfig, normalizeLines, saveKtxTextConfig, validateKtxPayload } from './lib/ktxWriter.js'
import { exportAssetToKtxExport, getAiProviders, getDefaultAiPrompt, resolveDefaultAiProvider, runAiImageEdit } from './lib/ktxAiEdit.js'
import dotenv from 'dotenv'

const PORT = Number(process.env.PROJECTS_STUDIO_PORT || 3456)
const toolRoot = path.dirname(fileURLToPath(import.meta.url))

dotenv.config({ path: path.join(repoRoot, 'tools/ktx-localize/.env') })

function sendJson(response, status, data)
{
    response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
    })
    response.end(JSON.stringify(data))
}

async function readBody(request)
{
    const chunks = []

    for await (const chunk of request)
        chunks.push(chunk)

    const raw = Buffer.concat(chunks).toString('utf8')

    if(!raw)
        return null

    return JSON.parse(raw)
}

function contentType(filePath)
{
    if(filePath.endsWith('.html')) return 'text/html; charset=utf-8'
    if(filePath.endsWith('.css')) return 'text/css; charset=utf-8'
    if(filePath.endsWith('.js')) return 'text/javascript; charset=utf-8'
    if(filePath.endsWith('.svg')) return 'image/svg+xml'
    return 'application/octet-stream'
}

async function serveStatic(request, response)
{
    const url = new URL(request.url, `http://${request.headers.host}`)
    let pathname = decodeURIComponent(url.pathname)

    if(pathname === '/')
        pathname = '/index.html'

    const filePath = path.join(paths.public, pathname)

    if(!filePath.startsWith(paths.public + path.sep))
    {
        response.writeHead(403)
        response.end('Forbidden')
        return
    }

    try
    {
        const data = await fs.readFile(filePath)
        response.writeHead(200, { 'Content-Type': contentType(filePath) })
        response.end(data)
    }
    catch
    {
        response.writeHead(404)
        response.end('Not found')
    }
}

async function loadProjectsWithPreviews()
{
    const moduleUrl = pathToFileURL(paths.projectsData).href
    const module = await import(`${moduleUrl}?t=${Date.now()}`)
    const projects = module.default.map(normalizeLoadedProject)

    for(const project of projects)
    {
        project.imageData = []

        for(const ktxKey of project.images)
        {
            const base = ktxKey.replace(/\.ktx$/i, '')
            const pngPath = path.join(paths.imagesDir, `${base}.png`)

            try
            {
                const buffer = await fs.readFile(pngPath)
                project.imageData.push({
                    ktxKey,
                    preview: `data:image/png;base64,${buffer.toString('base64')}`,
                    existing: true,
                })
            }
            catch
            {
                project.imageData.push({
                    ktxKey,
                    preview: null,
                    existing: false,
                })
            }
        }
    }

    return projects
}

async function loadLabWithPreviews()
{
    const moduleUrl = pathToFileURL(paths.labData).href
    const module = await import(`${moduleUrl}?t=${Date.now()}`)
    const items = module.default.map(normalizeLoadedLab)

    for(const item of items)
    {
        const base = item.image.replace(/\.ktx$/i, '')
        const mainPng = path.join(paths.labImagesDir, `${base}.png`)
        const miniPng = path.join(paths.labImagesDir, `${base}-mini.png`)

        try
        {
            const buffer = await fs.readFile(mainPng)
            item.imageData = {
                ktxKey: item.image,
                preview: `data:image/png;base64,${buffer.toString('base64')}`,
                existing: true,
            }
        }
        catch
        {
            item.imageData = {
                ktxKey: item.image,
                preview: null,
                existing: false,
            }
        }

        try
        {
            const buffer = await fs.readFile(miniPng)
            item.imageData.miniPreview = `data:image/png;base64,${buffer.toString('base64')}`
        }
        catch
        {
            item.imageData.miniPreview = null
        }
    }

    return items
}

function parseDataUrl(dataUrl)
{
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/)

    if(!match)
        throw new Error('无效的图片数据')

    return Buffer.from(match[2], 'base64')
}

async function applyProjects(payload)
{
    const errors = validateProjects(payload.projects)

    if(errors.length)
        return { ok: false, errors }

    const encoder = await getTextureEncoder()

    if(!encoder)
        return { ok: false, errors: [ '未找到 ktx / toktx。请安装 KTX-Software 并加入 PATH。' ] }

    await ensureDirs()

    const logs = []
    const outputProjects = []

    for(const project of payload.projects)
    {
        const imageKeys = []
        const uploads = project.imageData || []

        if(uploads.length === 0)
            return { ok: false, errors: [ `项目「${project.title}」没有截图` ] }

        // 先读完所有源图再写入，避免重排时覆盖尚未读取的 PNG
        const buffers = []

        for(let index = 0; index < uploads.length; index++)
        {
            const item = uploads[index]

            if(item.dataUrl)
                buffers.push(parseDataUrl(item.dataUrl))
            else if(item.existing)
            {
                const sourceBase = (item.ktxKey || imagePaths(project.slug, index).ktxKey).replace(/\.ktx$/i, '')
                if(!/^[a-z0-9][a-z0-9-]*$/i.test(sourceBase))
                    throw new Error('无效的截图文件名')
                const png = path.join(paths.imagesDir, `${sourceBase}.png`)
                buffers.push(await fs.readFile(png))
            }
            else
                return { ok: false, errors: [ `项目「${project.title}」第 ${index + 1} 张图缺少数据` ] }
        }

        for(let index = 0; index < buffers.length; index++)
        {
            const result = await processProjectImage(project.slug, index, buffers[index])
            imageKeys.push(result.ktxKey)

            logs.push({
                project: project.title,
                image: result.ktxKey,
                resized: result.resizeInfo.resized,
                from: result.resizeInfo.from,
                to: result.resizeInfo.to,
            })
        }

        outputProjects.push({
            title: project.title.trim(),
            titleSmall: [ project.titleSmall[0].trim(), project.titleSmall[1].trim() ],
            url: project.url?.trim() || '#',
            attributes: {
                role: project.attributes.role.map((item) => item.trim()).filter(Boolean),
                with: project.attributes.with.map((item) => item.trim()).filter(Boolean),
            },
            distinctions: (project.distinctions || []).map((item) => item.trim()).filter(Boolean),
            images: imageKeys,
        })
    }

    const content = formatProjects(outputProjects)
    await fs.writeFile(paths.projectsData, content, 'utf8')

    return {
        ok: true,
        logs,
        projectCount: outputProjects.length,
        imageCount: logs.length,
    }
}

async function buildKtxAssetPayload(asset, entry)
{
    const source = entry.source ?? 'file'
    let preview = null
    let hasStaticFile = await staticAssetExists(asset)

    if(source === 'text')
    {
        try
        {
            const buffer = await renderAssetPng(asset, entry.lines)
            preview = `data:image/png;base64,${buffer.toString('base64')}`
        }
        catch
        {
            preview = await readStaticAssetPreview(asset)
        }
    }
    else if(entry.pendingUpload)
    {
        preview = entry.pendingUpload
    }
    else
    {
        preview = await readStaticAssetPreview(asset)
    }

    if(!preview && entry.lines?.length)
    {
        try
        {
            const buffer = await renderAssetPng(asset, entry.lines)
            preview = `data:image/png;base64,${buffer.toString('base64')}`
        }
        catch
        {
            // no preview
        }
    }

    return {
        id: asset.id,
        group: asset.group,
        width: asset.width,
        height: asset.height,
        lines: entry.lines,
        source,
        prompt: entry.prompt ?? '',
        hasStaticFile,
        preview,
        yearFrom: asset.timeline?.yearFrom,
        yearTo: asset.timeline?.yearTo,
        timeline: asset.timeline ? {
            ...asset.timeline,
            colorHex: careerColors[asset.timeline.color] || '#8b95a8',
        } : null,
        maxLines: asset.maxLines ?? (asset.height >= 90 ? 3 : 2),
        staticPath: asset.source,
    }
}

async function loadKtxEditorState()
{
    const manifest = await loadKtxManifest()
    const config = await loadKtxTextConfig()
    const career = []
    const intro = []

    for(const asset of getCareerAssets(manifest))
    {
        const entry = config.assets[asset.id]
        career.push(await buildKtxAssetPayload(asset, entry))
    }

    for(const asset of getIntroAssets(manifest))
    {
        const entry = config.assets[asset.id]
        intro.push(await buildKtxAssetPayload(asset, entry))
    }

    return {
        careerStartYear: config.careerStartYear,
        careerEndYear: config.careerEndYear,
        career,
        intro,
        manifestPath: path.relative(repoRoot, paths.ktxTextData),
        ai: {
            providers: getAiProviders(),
            defaultProvider: resolveDefaultAiProvider(),
            defaultPrompt: await getDefaultAiPrompt(),
            envPath: 'tools/ktx-localize/.env',
        },
    }
}

async function applyKtx(payload)
{
    const manifest = await loadKtxManifest()
    const errors = validateKtxPayload(manifest, payload)

    if(errors.length)
        return { ok: false, errors }

    const encoder = await getTextureEncoder()

    if(!encoder)
        return { ok: false, errors: [ '未找到 ktx / toktx。请安装 KTX-Software 并加入 PATH。' ] }

    await ensureDirs()

    const previous = await loadKtxTextConfig()
    const logs = []
    const skipped = []
    const assetsToSave = {}

    for(const asset of manifest.assets)
    {
        const entry = payload.assets[asset.id]
        const source = entry.source ?? 'file'
        const lines = normalizeLines(entry.lines)

        assetsToSave[asset.id] = {
            lines,
            source,
            ...(entry.prompt ? { prompt: String(entry.prompt).trim() } : {}),
        }

        if(source === 'file')
        {
            skipped.push({
                id: asset.id,
                reason: '保留现有贴图',
            })
            continue
        }

        if(source === 'upload' || source === 'ai')
        {
            if(!entry.dataUrl)
            {
                skipped.push({
                    id: asset.id,
                    reason: source === 'ai' ? 'AI 模式需先点「AI 生成预览」' : '上传模式但未选择新 PNG',
                })
                continue
            }

            const buffer = parseDataUrl(entry.dataUrl)
            const result = await applyKtxAssetFromBuffer(asset, buffer)

            logs.push({
                id: asset.id,
                action: source,
                png: path.relative(repoRoot, result.png),
                ktx: path.relative(repoRoot, result.ktx),
                size: `${result.width}x${result.height}`,
            })

            continue
        }

        // text mode — only when lines changed
        const prevLines = previous.assets[asset.id]?.lines

        if(linesEqual(lines, prevLines) && previous.assets[asset.id]?.source === 'text')
        {
            skipped.push({
                id: asset.id,
                reason: '文字未修改',
            })
            continue
        }

        const result = await applyKtxAsset(asset, lines)

        logs.push({
            id: asset.id,
            action: 'text',
            png: path.relative(repoRoot, result.png),
            ktx: path.relative(repoRoot, result.ktx),
            size: `${result.width}x${result.height}`,
        })
    }

    await saveKtxTextConfig({ assets: assetsToSave })

    return {
        ok: true,
        logs,
        skipped,
        processedCount: logs.length,
        skippedCount: skipped.length,
        assetCount: logs.length,
    }
}

async function applyLab(payload)
{
    const errors = validateLab(payload.items)

    if(errors.length)
        return { ok: false, errors }

    const encoder = await getTextureEncoder()

    if(!encoder)
        return { ok: false, errors: [ '未找到 ktx / toktx。请安装 KTX-Software 并加入 PATH。' ] }

    await ensureDirs()

    const logs = []
    const outputItems = []

    let imageCount = 0

    for(const item of payload.items)
    {
        const imageData = item.imageData
        const { main, mini } = labImagePaths(item.slug)

        if(imageData?.dataUrl)
        {
            const buffer = parseDataUrl(imageData.dataUrl)
            const result = await processLabImage(item.slug, buffer)

            outputItems.push({
                title: item.title.trim(),
                url: item.url?.trim() || '#',
                image: result.image,
                imageMini: result.imageMini,
            })

            const mainNote = result.mainResize.resized
                ? `（${result.mainResize.from} → ${result.mainResize.to}）`
                : ''
            const miniNote = result.miniResize.resized
                ? `（${result.miniResize.from} → ${result.miniResize.to}）`
                : ''

            logs.push({
                item: item.title,
                image: result.image,
                imageMini: result.imageMini,
                mainNote,
                miniNote,
                processed: true,
            })

            imageCount += 2
        }
        else if(imageData?.existing)
        {
            try
            {
                await fs.access(main.png)
                await fs.access(main.ktx)
                await fs.access(mini.png)
                await fs.access(mini.ktx)
            }
            catch
            {
                return { ok: false, errors: [ `实验项「${item.title}」的截图文件缺失，请重新上传主图` ] }
            }

            outputItems.push({
                title: item.title.trim(),
                url: item.url?.trim() || '#',
                image: main.ktxKey,
                imageMini: mini.ktxKey,
            })

            logs.push({
                item: item.title,
                image: main.ktxKey,
                imageMini: mini.ktxKey,
                mainNote: '（保留原图）',
                miniNote: '',
                processed: false,
            })
        }
        else
        {
            return { ok: false, errors: [ `实验项「${item.title}」缺少主图数据` ] }
        }
    }

    const content = formatLab(outputItems)
    await fs.writeFile(paths.labData, content, 'utf8')

    return {
        ok: true,
        logs,
        itemCount: outputItems.length,
        imageCount,
    }
}

async function handleApi(request, response)
{
    const url = new URL(request.url, `http://${request.headers.host}`)

    if(url.pathname === '/api/status' && request.method === 'GET')
    {
        const encoder = await getTextureEncoder()
        sendJson(response, 200, {
            ok: true,
            ktxAvailable: Boolean(encoder),
            encoder,
            imageSize: '960x540',
            labMiniSize: '240x136',
            projectsData: path.relative(repoRoot, paths.projectsData),
            imagesDir: path.relative(repoRoot, paths.imagesDir),
            labData: path.relative(repoRoot, paths.labData),
            labImagesDir: path.relative(repoRoot, paths.labImagesDir),
            ktxTextData: path.relative(repoRoot, paths.ktxTextData),
        })
        return
    }

    if(url.pathname === '/api/ktx' && request.method === 'GET')
    {
        try
        {
            const data = await loadKtxEditorState()
            sendJson(response, 200, { ok: true, ...data })
        }
        catch(error)
        {
            sendJson(response, 500, { ok: false, error: error.message })
        }

        return
    }

    if(url.pathname === '/api/ktx/preview' && request.method === 'POST')
    {
        try
        {
            const body = await readBody(request)
            const manifest = await loadKtxManifest()
            const asset = manifest.assets.find((item) => item.id === body?.id)

            if(!asset)
            {
                sendJson(response, 400, { ok: false, error: '未知 asset id' })
                return
            }

            const buffer = await renderAssetPng(asset, body.lines || [])
            sendJson(response, 200, {
                ok: true,
                preview: `data:image/png;base64,${buffer.toString('base64')}`,
            })
        }
        catch(error)
        {
            sendJson(response, 400, { ok: false, error: error.message })
        }

        return
    }

    if(url.pathname === '/api/projects' && request.method === 'GET')
    {
        try
        {
            const projects = await loadProjectsWithPreviews()
            sendJson(response, 200, { ok: true, projects })
        }
        catch(error)
        {
            sendJson(response, 500, { ok: false, error: error.message })
        }

        return
    }

    if(url.pathname === '/api/lab' && request.method === 'GET')
    {
        try
        {
            const items = await loadLabWithPreviews()
            sendJson(response, 200, { ok: true, items })
        }
        catch(error)
        {
            sendJson(response, 500, { ok: false, error: error.message })
        }

        return
    }

    if(url.pathname === '/api/ktx/ai-edit' && request.method === 'POST')
    {
        try
        {
            const body = await readBody(request)
            const result = await runAiImageEdit(body?.id, {
                prompt: body?.prompt,
                provider: body?.provider,
                force: Boolean(body?.force),
                input: body?.input === 'export' ? 'export' : 'current',
            })
            sendJson(response, 200, { ok: true, ...result })
        }
        catch(error)
        {
            sendJson(response, 400, { ok: false, error: error.message })
        }

        return
    }

    if(url.pathname === '/api/apply' && request.method === 'POST')
    {
        try
        {
            const body = await readBody(request)
            const result = body?.target === 'lab'
                ? await applyLab(body)
                : body?.target === 'ktx'
                    ? await applyKtx(body)
                    : await applyProjects(body)
            sendJson(response, result.ok ? 200 : 400, result)
        }
        catch(error)
        {
            sendJson(response, 500, { ok: false, error: error.message })
        }

        return
    }

    response.writeHead(404)
    response.end('Not found')
}

const server = http.createServer(async (request, response) =>
{
    try
    {
        const host = request.headers.host
        if(![`127.0.0.1:${PORT}`, `localhost:${PORT}`].includes(host) ||
            (request.headers.origin && request.headers.origin !== `http://${host}`))
        {
            sendJson(response, 403, { ok: false, error: '请从本地 Studio 打开编辑器' })
            return
        }
        if(request.url.startsWith('/api/'))
            await handleApi(request, response)
        else
            await serveStatic(request, response)
    }
    catch(error)
    {
        sendJson(response, 500, { ok: false, error: error.message })
    }
})

await ensureDirs()

server.on('error', (error) =>
{
    if(error.code === 'EADDRINUSE')
    {
        console.error(`\n  端口 ${PORT} 已被占用（可能已有 Projects Studio 在运行）。\n`)
        console.error(`  · 直接打开: http://127.0.0.1:${PORT}`)
        console.error(`  · 或换端口: set PROJECTS_STUDIO_PORT=3457 && npm run projects:studio`)
        console.error(`  · 或结束进程: netstat -ano | findstr :${PORT}  →  taskkill /PID <pid> /F\n`)
        process.exit(1)
    }

    throw error
})

server.listen(PORT, '127.0.0.1', () =>
{
    console.log(`\n  Folio Studio — Projects · Lab · KTX\n`)
    console.log(`  打开浏览器: http://127.0.0.1:${PORT}\n`)
    console.log(`  Projects  : ${path.relative(repoRoot, paths.projectsData)}`)
    console.log(`            ${path.relative(repoRoot, paths.imagesDir)}`)
    console.log(`  Lab       : ${path.relative(repoRoot, paths.labData)}`)
    console.log(`            ${path.relative(repoRoot, paths.labImagesDir)}`)
    console.log(`  KTX 文字  : ${path.relative(repoRoot, paths.ktxTextData)}\n`)
})
