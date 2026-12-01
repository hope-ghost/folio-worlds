function escapeString(value)
{
    return String(value).replace(/\\/g, '\\\\').replace(/'/g, '\\\'')
}

function formatStringArray(items, indent)
{
    return items.map((item) => `'${escapeString(item)}'`).join(`,\n${indent}`)
}

export function formatProjects(projects)
{
    const entries = projects.map((project) =>
    {
        const images = project.images
            .map((key) => `            '${escapeString(key)}',`)
            .join('\n')

        const roles = formatStringArray(project.attributes.role, '                ')
        const withItems = formatStringArray(project.attributes.with, '                ')

        const distinctions = project.distinctions?.length
            ? `\n        distinctions:\n        [\n${project.distinctions.map((d) => `            '${escapeString(d)}',`).join('\n')}\n        ],`
            : '\n        distinctions: [],'

        const titleSmall = `titleSmall: [ '${escapeString(project.titleSmall[0])}', '${escapeString(project.titleSmall[1])}' ],`

        return `    {
        title: '${escapeString(project.title)}',
        ${titleSmall}
        url: '${escapeString(project.url || '#')}',
        attributes:
        {
            role: [ ${roles} ],
            with: [ ${withItems} ]
        },${distinctions}
        images:
        [
${images}
        ]
    }`
    })

    return `export default [\n${entries.join(',\n')}\n]\n`
}

export function validateProject(project, index)
{
    const errors = []
    const label = `项目 ${index + 1}`

    if(!project.slug || !/^[a-z][a-z0-9-]*$/.test(project.slug))
        errors.push(`${label}：标识 slug 须为小写字母开头，仅含 a-z、0-9、连字符`)

    if(!project.title?.trim())
        errors.push(`${label}：请填写标题`)

    if(!Array.isArray(project.titleSmall) || project.titleSmall.length !== 2 || !project.titleSmall[0]?.trim() || !project.titleSmall[1]?.trim())
        errors.push(`${label}：请填写两行短标题`)

    const imageCount = project.imageData?.length ?? project.images?.length ?? 0

    if(imageCount === 0)
        errors.push(`${label}：至少上传一张截图`)

    if(!Array.isArray(project.attributes?.role) || !project.attributes.role.length)
        errors.push(`${label}：请填写至少一个 role`)

    if(!Array.isArray(project.attributes?.with) || !project.attributes.with.length)
        errors.push(`${label}：请填写至少一个 with`)

    return errors
}

export function validateProjects(projects)
{
    if(!Array.isArray(projects) || projects.length === 0)
        return [ '至少保留一个项目' ]

    const errors = projects.flatMap((project, index) => validateProject(project, index))
    const slugs = projects.map((p) => p.slug)
    const duplicates = slugs.filter((slug, i) => slugs.indexOf(slug) !== i)

    if(duplicates.length)
        errors.push(`重复的 slug：${[ ...new Set(duplicates) ].join(', ')}`)

    return errors
}

export function slugFromImages(images)
{
    if(!images?.length)
        return ''

    const match = images[0].match(/^([a-z][a-z0-9-]*)-\d+\.ktx$/i)
    return match ? match[1].toLowerCase() : ''
}

export function normalizeLoadedProject(project)
{
    return {
        slug: slugFromImages(project.images),
        title: project.title,
        titleSmall: [ ...project.titleSmall ],
        url: project.url || '#',
        attributes: {
            role: [ ...project.attributes.role ],
            with: [ ...project.attributes.with ],
        },
        distinctions: project.distinctions ? [ ...project.distinctions ] : [],
        images: project.images.map((key) => key),
        imageData: [],
    }
}
