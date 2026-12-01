import sharp from 'sharp'

function escapeXml(text)
{
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

function estimateTextWidth(text, fontSize)
{
    let width = 0

    for(const char of text)
        width += /[\u4e00-\u9fff]/.test(char) ? fontSize : fontSize * 0.58

    return width
}

function fitFontSize(lines, maxWidth, maxHeight, lineCount)
{
    let fontSize = Math.floor(maxHeight / lineCount * 0.72)

    while(fontSize >= 8)
    {
        const fits = lines.every((line) => estimateTextWidth(line, fontSize) <= maxWidth - 12)

        if(fits)
            return fontSize

        fontSize -= 1
    }

    return 8
}

function buildCareerSvg(width, height, lines)
{
    const lineCount = lines.length
    const lineHeight = height / lineCount
    const fontSize = fitFontSize(lines, width, height, lineCount)
    const textColor = '#ff2b2b'
    const barColor = '#4dff4d'

    const body = lines.map((line, index) =>
    {
        const y = index * lineHeight
        const textWidth = estimateTextWidth(line, fontSize)
        const barWidth = Math.min(width, Math.max(textWidth + 16, width * 0.42))
        const textY = y + lineHeight * 0.72

        return `
            <rect x="0" y="${y + 3}" width="${barWidth}" height="${Math.max(lineHeight - 6, 8)}" fill="${barColor}"/>
            <text x="6" y="${textY}" fill="${textColor}" font-family="Arial Black, Segoe UI, sans-serif" font-size="${fontSize}" font-weight="900">${escapeXml(line)}</text>
        `
    }).join('')

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
        <rect width="100%" height="100%" fill="#000000"/>
        ${body}
    </svg>`
}

function buildIntroSvg(width, height, lines)
{
    const fontSize = fitFontSize(lines, width * 0.92, height * 0.88, lines.length)
    const lineHeight = fontSize * 1.18
    const totalHeight = lineHeight * lines.length
    const startY = (height - totalHeight) / 2 + fontSize

    const body = lines.map((line, index) =>
    {
        const y = startY + index * lineHeight

        return `<text x="50%" y="${y}" fill="#ffffff" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="${fontSize}" font-weight="700">${escapeXml(line)}</text>`
    }).join('')

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
        <rect width="100%" height="100%" fill="#000000"/>
        ${body}
    </svg>`
}

export async function renderAssetPng(asset, lines)
{
    const cleaned = lines.map((line) => String(line ?? '').trim()).filter(Boolean)

    if(!cleaned.length)
        throw new Error(`${asset.id} 至少填写一行文字`)

    const maxLines = asset.maxLines ?? (asset.height >= 90 ? 3 : 2)

    if(cleaned.length > maxLines)
        throw new Error(`${asset.id} 最多 ${maxLines} 行`)

    const svg = asset.preset === 'career'
        ? buildCareerSvg(asset.width, asset.height, cleaned)
        : buildIntroSvg(asset.width, asset.height, cleaned)

    let pipeline = sharp(Buffer.from(svg))

    if(asset.preset === 'introLabel')
    {
        pipeline = pipeline
            .flatten({ background: '#000000' })
            .toColourspace('b-w')
    }

    return pipeline.png().toBuffer()
}
