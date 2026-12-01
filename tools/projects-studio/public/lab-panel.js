const state = {
    items: [],
    applying: false,
}

let deps = null

function createEmptyItem()
{
    return {
        slug: '',
        title: '',
        url: '#',
        imageData: null,
    }
}

function bindLabCard(card, item, index)
{
    card.querySelector('.project-index').textContent = String(index + 1)

    const setField = (name, value) =>
    {
        const input = card.querySelector(`[data-field="${name}"]`)

        if(input && input.value !== value)
            input.value = value ?? ''
    }

    setField('title', item.title)
    setField('slug', item.slug)
    setField('url', item.url)

    card.querySelector('[data-field="title"]').addEventListener('input', (event) =>
    {
        item.title = event.target.value
    })

    card.querySelector('[data-field="slug"]').addEventListener('input', (event) =>
    {
        item.slug = event.target.value.trim().toLowerCase()
    })

    card.querySelector('[data-field="url"]').addEventListener('input', (event) =>
    {
        item.url = event.target.value
    })

    card.querySelector('.remove-project').addEventListener('click', () =>
    {
        if(state.items.length <= 1)
        {
            deps.showToast('至少保留一个实验项', 'error')
            return
        }

        if(!confirm(`确定删除「${item.title || `实验项 ${index + 1}`}」？`))
            return

        state.items.splice(index, 1)
        render()
    })

    const mainImg = card.querySelector('.lab-main-preview')
    const miniImg = card.querySelector('.lab-mini-preview')

    if(item.imageData?.preview)
    {
        mainImg.src = item.imageData.preview
        mainImg.alt = item.imageData.ktxKey || '主图'
    }
    else
    {
        mainImg.removeAttribute('src')
        mainImg.alt = '暂无主图'
    }

    if(item.imageData?.miniPreview)
    {
        miniImg.src = item.imageData.miniPreview
        miniImg.alt = '缩略图'
    }
    else if(item.imageData?.preview)
    {
        miniImg.src = item.imageData.preview
        miniImg.alt = '缩略图预览'
    }
    else
    {
        miniImg.removeAttribute('src')
        miniImg.alt = '缩略图待生成'
    }

    const imageInput = card.querySelector('.image-input')
    imageInput.addEventListener('change', async (event) =>
    {
        const file = event.target.files?.[0]

        if(!file)
            return

        const dataUrl = await deps.readFileAsDataUrl(file)
        item.imageData = {
            preview: dataUrl,
            dataUrl,
            existing: false,
            miniPreview: dataUrl,
        }

        imageInput.value = ''
        render()
    })
}

export function render()
{
    const { labRoot, labTemplate } = deps

    labRoot.replaceChildren()

    state.items.forEach((item, index) =>
    {
        const card = labTemplate.content.firstElementChild.cloneNode(true)
        bindLabCard(card, item, index)
        labRoot.append(card)
    })
}

function collectItemsForApply()
{
    return state.items.map((item) => ({
        slug: item.slug,
        title: item.title,
        url: item.url,
        imageData: item.imageData?.dataUrl
            ? { dataUrl: item.imageData.dataUrl }
            : item.imageData?.existing
                ? { existing: true, ktxKey: item.imageData.ktxKey }
                : null,
    }))
}

export async function loadLab()
{
    const data = await deps.api('/api/lab')

    if(!data.ok)
        throw new Error(data.error || '加载实验室数据失败')

    state.items = data.items
    render()
}

export function addItem()
{
    state.items.push(createEmptyItem())
    render()
    deps.labRoot.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export async function applyChanges()
{
    if(state.applying)
        return

    const items = collectItemsForApply()

    state.applying = true
    deps.applyBtn.disabled = true
    deps.applyBtn.textContent = '处理中…'

    try
    {
        const result = await deps.api('/api/apply', {
            method: 'POST',
            body: JSON.stringify({ target: 'lab', items }),
        })

        if(!result.ok)
        {
            deps.showToast(result.errors?.join('\n') || '应用失败', 'error')
            return
        }

        const lines = result.logs.map((entry) =>
        {
            if(!entry.processed)
                return `✓ ${entry.item} · 文案已更新，截图未改动`

            return [
                `✓ ${entry.item}`,
                `  主图 ${entry.image}${entry.mainNote}`,
                `  缩略图 ${entry.imageMini}${entry.miniNote}`,
            ].join('\n')
        })

        deps.logContent.textContent = [
            `已更新 ${result.itemCount} 个实验项，重新生成 ${result.imageCount} 张截图`,
            '',
            ...lines,
        ].join('\n')

        deps.logDialog.showModal()
        deps.showToast('已写入 lab.js 并生成 KTX', 'success')
        await loadLab()
    }
    catch(error)
    {
        deps.showToast(error.message, 'error')
    }
    finally
    {
        state.applying = false
        deps.applyBtn.disabled = false
        deps.applyBtn.textContent = '应用更改'
    }
}

export function initLabPanel(dependencies)
{
    deps = dependencies
}
