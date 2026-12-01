import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'node:fs/promises'

export const toolRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const repoRoot = path.resolve(toolRoot, '../..')

export const IMAGE_WIDTH = 960
export const IMAGE_HEIGHT = 540
export const LAB_MINI_WIDTH = 240
export const LAB_MINI_HEIGHT = 136

export const paths = {
    projectsData: path.join(repoRoot, 'sources/data/projects.js'),
    imagesDir: path.join(repoRoot, 'static/projects/images'),
    labData: path.join(repoRoot, 'sources/data/lab.js'),
    labImagesDir: path.join(repoRoot, 'static/lab/images'),
    ktxTextData: path.join(toolRoot, 'data/ktx-text.json'),
    inbox: path.join(toolRoot, 'inbox'),
    public: path.join(toolRoot, 'public'),
}

export async function ensureDirs()
{
    await fs.mkdir(paths.imagesDir, { recursive: true })
    await fs.mkdir(paths.labImagesDir, { recursive: true })
    await fs.mkdir(path.dirname(paths.ktxTextData), { recursive: true })
    await fs.mkdir(paths.inbox, { recursive: true })
}

export function imageBaseName(slug, index)
{
    return `${slug}-${index + 1}`
}

export function imagePaths(slug, index)
{
    const base = imageBaseName(slug, index)
    return {
        png: path.join(paths.imagesDir, `${base}.png`),
        ktx: path.join(paths.imagesDir, `${base}.ktx`),
        ktxKey: `${base}.ktx`,
    }
}

export function labImagePaths(slug)
{
    const miniBase = `${slug}-mini`
    return {
        main: {
            png: path.join(paths.labImagesDir, `${slug}.png`),
            ktx: path.join(paths.labImagesDir, `${slug}.ktx`),
            ktxKey: `${slug}.ktx`,
        },
        mini: {
            png: path.join(paths.labImagesDir, `${miniBase}.png`),
            ktx: path.join(paths.labImagesDir, `${miniBase}.ktx`),
            ktxKey: `${miniBase}.ktx`,
        },
    }
}
