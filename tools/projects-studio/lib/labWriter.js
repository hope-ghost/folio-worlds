function escapeString(value)
{
    return String(value).replace(/\\/g, '\\\\').replace(/'/g, '\\\'')
}

export function formatLab(items)
{
    const entries = items.map((item) =>
    {
        return `    {
        title: '${escapeString(item.title)}',
        url: '${escapeString(item.url || '#')}',
        image: '${escapeString(item.image)}',
        imageMini: '${escapeString(item.imageMini)}'
    }`
    })

    return `export default [\n${entries.join(',\n')}\n]\n`
}

export function validateLabItem(item, index)
{
    const errors = []
    const label = `实验项 ${index + 1}`

    if(!item.slug || !/^[a-z][a-z0-9-]*$/.test(item.slug))
        errors.push(`${label}：标识 slug 须为小写字母开头，仅含 a-z、0-9、连字符`)

    if(!item.title?.trim())
        errors.push(`${label}：请填写标题`)

    const hasImage = item.imageData?.dataUrl || item.imageData?.existing

    if(!hasImage)
        errors.push(`${label}：请上传主图`)

    return errors
}

export function validateLab(items)
{
    if(!Array.isArray(items) || items.length === 0)
        return [ '至少保留一个实验项' ]

    const errors = items.flatMap((item, index) => validateLabItem(item, index))
    const slugs = items.map((item) => item.slug)
    const duplicates = slugs.filter((slug, i) => slugs.indexOf(slug) !== i)

    if(duplicates.length)
        errors.push(`重复的 slug：${[ ...new Set(duplicates) ].join(', ')}`)

    return errors
}

export function slugFromImage(image)
{
    if(!image)
        return ''

    return image.replace(/\.ktx$/i, '').toLowerCase()
}

export function normalizeLoadedLab(item)
{
    return {
        slug: slugFromImage(item.image),
        title: item.title,
        url: item.url || '#',
        image: item.image,
        imageMini: item.imageMini,
        imageData: null,
    }
}
