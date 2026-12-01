const SOURCE_LABELS = {
    file: '保留现有贴图',
    ai: 'AI 图像编辑',
    text: '文字自动生成',
    upload: '上传 PNG',
}

const SOURCE_HINTS = {
    file: '不覆盖 static/ 中的 PNG。已满意的贴图请保持此项。',
    ai: '调用云雾 / OpenAI 图像编辑 API，保持风格并改字。需先「AI 生成预览」，再点顶部「应用更改」。',
    text: '程序绘制简单红绿/白字样式；仅文字有改动时才重绘。',
    upload: '手动选择 PNG，应用时缩放并压 KTX。',
}

const state = {
    careerStartYear: 2008,
    careerEndYear: 2025,
    career: [],
    intro: [],
    applying: false,
    activeSection: 'career',
    aiConfig: null,
}

let deps = null
let previewTimers = new Map()

function schedulePreview(item)
{
    if(item.source !== 'text')
        return

    clearTimeout(previewTimers.get(item.id))

    previewTimers.set(item.id, setTimeout(async () =>
    {
        try
        {
            const result = await deps.api('/api/ktx/preview', {
                method: 'POST',
                body: JSON.stringify({
                    id: item.id,
                    lines: item.lines,
                }),
            })

            if(result.ok)
            {
                item.preview = result.preview
                updatePreviewImage(item.id, result.preview)
            }
        }
        catch(error)
        {
            deps.showToast(error.message, 'error')
        }
    }, 220))
}

function updatePreviewImage(id, preview)
{
    const img = document.querySelector(`[data-preview-id="${id}"]`)

    if(img)
        img.src = preview
}

function renderTimeline()
{
    const root = document.getElementById('ktxTimelineRoot')

    if(!root)
        return

    root.replaceChildren()

    const header = document.createElement('div')
    header.className = 'ktx-timeline__header'
    header.innerHTML = `
        <div>
            <h3>职业时间轴 <span class="ktx-readonly-tag">只读 · 由场景固定</span></h3>
            <p class="ktx-timeline__hint">驾驶经过职业区时，年份从 ${state.careerStartYear} 滚动至 ${state.careerEndYear}（由 <code>CareerArea.js</code> 与 3D 场景决定）。每块石碑可单独选择贴图来源；精修图请用 <strong>AI 图像编辑</strong> 或 <strong>保留现有贴图</strong>。</p>
        </div>
        <div class="ktx-timeline__years">
            <div class="ktx-readonly-value">
                <span class="ktx-readonly-label">起始年</span>
                <span class="ktx-readonly-text">${state.careerStartYear}</span>
            </div>
            <div class="ktx-readonly-value">
                <span class="ktx-readonly-label">结束年</span>
                <span class="ktx-readonly-text">${state.careerEndYear}</span>
            </div>
        </div>
    `

    root.append(header)

    const trackWrap = document.createElement('div')
    trackWrap.className = 'ktx-timeline__track-wrap'
    trackWrap.innerHTML = '<div class="ktx-timeline__track" id="ktxTimelineTrack"></div>'
    root.append(trackWrap)

    renderTimelineTrack()
}

function renderTimelineTrack()
{
    const track = document.getElementById('ktxTimelineTrack')

    if(!track)
        return

    track.replaceChildren()

    const span = Math.max(1, state.careerEndYear - state.careerStartYear)

    for(const item of state.career)
    {
        const from = Number(item.timeline?.yearFrom ?? state.careerStartYear)
        const to = Number(item.timeline?.yearTo ?? state.careerEndYear)
        const left = ((from - state.careerStartYear) / span) * 100
        const width = Math.max(((to - from) / span) * 100, 4)
        const color = item.timeline?.colorHex || '#8b95a8'

        const segment = document.createElement('button')
        segment.type = 'button'
        segment.className = 'ktx-timeline__segment'
        segment.style.left = `${left}%`
        segment.style.width = `${width}%`
        segment.style.background = `${color}33`
        segment.style.borderColor = `${color}88`
        segment.title = `${from}–${to} · ${SOURCE_LABELS[item.source] || item.source}`
        segment.innerHTML = `
            <span class="ktx-timeline__segment-years">${from}–${to}</span>
            <span class="ktx-timeline__segment-label">${item.timeline?.label || ''}</span>
        `

        segment.addEventListener('click', () =>
        {
            document.getElementById(`ktx-card-${item.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        })

        track.append(segment)
    }

    const axis = document.createElement('div')
    axis.className = 'ktx-timeline__axis'
    axis.innerHTML = `
        <span>${state.careerStartYear}</span>
        <span>${state.careerEndYear}</span>
    `
    track.append(axis)
}

function renderAiBanner()
{
    const banner = document.getElementById('ktxAiBanner')

    if(!banner)
        return

    const ai = state.aiConfig

    if(!ai)
    {
        banner.hidden = true
        return
    }

    banner.hidden = false

    const available = ai.providers.filter((item) => item.available)
    const statusHtml = available.length
        ? `已配置：${available.map((item) => item.label).join('、')}`
        : `可直接编辑文字或上传图片。如需使用 AI 编辑，复制 <code>${ai.envPath}.example</code> → <code>${ai.envPath}</code> 并填写 YUNWU_API_KEY 或 OPENAI_API_KEY，然后<strong>重启 Studio</strong>`

    banner.innerHTML = `
        <strong>AI 图像编辑</strong>
        <p>${statusHtml}</p>
    `
}

async function runAiPreview(item, card)
{
    const promptInput = card.querySelector('[data-ktx-ai-prompt]')
    const providerSelect = card.querySelector('[data-ktx-ai-provider]')
    const forceInput = card.querySelector('[data-ktx-ai-force]')
    const inputSelect = card.querySelector('[data-ktx-ai-input]')
    const runBtn = card.querySelector('[data-ktx-ai-run]')

    const prompt = promptInput?.value?.trim()

    if(!prompt)
    {
        deps.showToast('请填写 AI 提示词', 'error')
        return
    }

    item.prompt = prompt
    runBtn.disabled = true
    runBtn.textContent = 'AI 生成中…'

    try
    {
        const result = await deps.api('/api/ktx/ai-edit', {
            method: 'POST',
            body: JSON.stringify({
                id: item.id,
                prompt,
                provider: providerSelect?.value,
                force: Boolean(forceInput?.checked),
                input: inputSelect?.value || 'current',
            }),
        })

        if(!result.ok)
            throw new Error(result.error || 'AI 编辑失败')

        item.uploadDataUrl = result.preview
        item.pendingUpload = result.preview
        item.preview = result.preview
        updatePreviewImage(item.id, result.preview)
        deps.showToast(`${item.id} AI 预览已生成，请点「应用更改」写入`, 'success')
    }
    catch(error)
    {
        deps.showToast(error.message, 'error')
    }
    finally
    {
        runBtn.disabled = false
        runBtn.textContent = 'AI 生成预览'
    }
}

function bindSourceControls(card, item)
{
    const sourceSelect = card.querySelector('[data-ktx-source]')
    const sourceHint = card.querySelector('[data-ktx-source-hint]')
    const linesWrap = card.querySelector('.ktx-lines')
    const uploadWrap = card.querySelector('[data-ktx-upload-wrap]')
    const aiPanel = card.querySelector('[data-ktx-ai-panel]')
    const previewHint = card.querySelector('.ktx-preview-hint')
    const uploadInput = card.querySelector('[data-ktx-upload]')
    const providerSelect = card.querySelector('[data-ktx-ai-provider]')

    sourceSelect.value = item.source || 'file'

    if(providerSelect && state.aiConfig)
    {
        providerSelect.replaceChildren()

        for(const provider of state.aiConfig.providers)
        {
            const option = document.createElement('option')
            option.value = provider.id
            option.textContent = provider.available ? provider.label : `${provider.label}（未配置）`
            option.disabled = !provider.available
            providerSelect.append(option)
        }

        providerSelect.value = state.aiConfig.defaultProvider
            && state.aiConfig.providers.find((p) => p.id === state.aiConfig.defaultProvider && p.available)
            ? state.aiConfig.defaultProvider
            : state.aiConfig.providers.find((p) => p.available)?.id || 'yunwu'
    }

    const promptInput = card.querySelector('[data-ktx-ai-prompt]')

    if(promptInput)
        promptInput.value = item.prompt || state.aiConfig?.defaultPrompt || ''

    function refreshSourceUi()
    {
        const source = item.source || 'file'

        sourceHint.textContent = SOURCE_HINTS[source] || ''
        linesWrap.hidden = source !== 'text'
        uploadWrap.hidden = source !== 'upload'
        aiPanel.hidden = source !== 'ai'

        previewHint.textContent = source === 'text'
            ? '文字模式预览 · 应用时仅在本张文字有改动才重绘'
            : source === 'upload'
                ? '上传预览 · 应用时写入 static/ 并压 KTX'
                : source === 'ai'
                    ? 'AI 预览 · 满意后点顶部「应用更改」写入'
                    : '当前 static/ 贴图 · 应用时不会覆盖'

        if(source === 'text')
            schedulePreview(item)
    }

    sourceSelect.addEventListener('change', (event) =>
    {
        const next = event.target.value

        if(next === 'text' && item.source !== 'text' && item.hasStaticFile)
        {
            if(!confirm('「文字自动生成」会用简单程序样式覆盖 static/ 中的 PNG。确定切换？'))
            {
                sourceSelect.value = item.source || 'file'
                return
            }
        }

        item.source = next

        if(next !== 'ai' && next !== 'upload')
        {
            item.pendingUpload = null
            item.uploadDataUrl = null
        }

        if(next === 'text')
            schedulePreview(item)

        refreshSourceUi()
    })

    uploadInput?.addEventListener('change', async (event) =>
    {
        const file = event.target.files?.[0]

        if(!file)
            return

        item.uploadDataUrl = await deps.readFileAsDataUrl(file)
        item.pendingUpload = item.uploadDataUrl
        updatePreviewImage(item.id, item.uploadDataUrl)
        uploadInput.value = ''
    })

    card.querySelector('[data-ktx-ai-prompt]')?.addEventListener('input', (event) =>
    {
        item.prompt = event.target.value
    })

    card.querySelector('[data-ktx-ai-run]')?.addEventListener('click', () => runAiPreview(item, card))

    refreshSourceUi()
}

function sourceSelectHtml()
{
    return `
        <option value="file">保留现有贴图</option>
        <option value="ai">AI 图像编辑</option>
        <option value="text">文字自动生成</option>
        <option value="upload">上传 PNG</option>
    `
}

function aiPanelHtml()
{
    return `
        <div class="ktx-ai-panel" data-ktx-ai-panel hidden>
            <label class="field-group">
                <span>AI 提示词</span>
                <textarea class="field field--textarea" data-ktx-ai-prompt rows="3" placeholder="描述要如何修改图片中的文字与风格…"></textarea>
            </label>
            <div class="grid grid--2">
                <label class="field-group">
                    <span>API 服务商</span>
                    <select class="field" data-ktx-ai-provider></select>
                </label>
                <label class="field-group">
                    <span>输入图</span>
                    <select class="field" data-ktx-ai-input>
                        <option value="current">当前 static 贴图</option>
                        <option value="export">export/ 目录备份</option>
                    </select>
                </label>
            </div>
            <div class="ktx-ai-actions">
                <label class="ktx-ai-force">
                    <input type="checkbox" data-ktx-ai-force>
                    忽略缓存，重新调用 API
                </label>
                <button type="button" class="btn btn--primary btn--small" data-ktx-ai-run>AI 生成预览</button>
            </div>
        </div>
    `
}

function renderLineInputs(container, item)
{
    container.replaceChildren()

    const maxLines = item.maxLines || 2

    for(let index = 0; index < maxLines; index++)
    {
        const label = document.createElement('label')
        label.className = 'field-group'

        const lineLabel = maxLines === 2
            ? (index === 0 ? '标题行（公司/学校）' : '副标题行（职位/描述）')
            : (index === 0 ? '标题行' : index === 1 ? '描述行' : '补充行（数据/成果）')

        label.innerHTML = `<span>第 ${index + 1} 行 · ${lineLabel}</span>`

        const input = document.createElement('input')
        input.type = 'text'
        input.className = 'field'
        input.value = item.lines[index] || ''
        input.placeholder = index === 0 ? '例如：某某科技' : '例如：前端工程师'

        input.addEventListener('input', (event) =>
        {
            while(item.lines.length <= index)
                item.lines.push('')

            item.lines[index] = event.target.value
            schedulePreview(item)
        })

        label.append(input)
        container.append(label)
    }
}

function bindKtxCard(card, item)
{
    renderLineInputs(card.querySelector('.ktx-lines'), item)
    bindSourceControls(card, item)

    const img = card.querySelector('.ktx-preview')

    if(item.preview)
        img.src = item.preview
}

function renderCareerCard(item, index)
{
    const card = document.createElement('article')
    card.className = 'project-card ktx-card'
    card.id = `ktx-card-${item.id}`

    const color = item.timeline?.colorHex || '#8b95a8'
    const yearFrom = item.timeline?.yearFrom
    const yearTo = item.timeline?.yearTo

    card.innerHTML = `
        <div class="project-card__header">
            <div class="project-card__title-row">
                <span class="project-index ktx-color-dot" style="--ktx-color:${color}">${index + 1}</span>
                <div>
                    <div class="ktx-card__title">${item.timeline?.label || '职业阶段'}</div>
                    <div class="ktx-card__meta">${yearFrom} – ${yearTo} · ${item.width}×${item.height} · 最多 ${item.maxLines} 行</div>
                </div>
            </div>
        </div>
        <label class="field-group ktx-source-field">
            <span>贴图来源</span>
            <select class="field" data-ktx-source>${sourceSelectHtml()}</select>
        </label>
        <p class="ktx-source-hint" data-ktx-source-hint></p>
        ${aiPanelHtml()}
        <div class="grid grid--2 ktx-year-grid">
            <div class="ktx-readonly-value">
                <span class="ktx-readonly-label">起始年</span>
                <span class="ktx-readonly-text">${yearFrom}</span>
            </div>
            <div class="ktx-readonly-value">
                <span class="ktx-readonly-label">结束年</span>
                <span class="ktx-readonly-text">${yearTo}</span>
            </div>
        </div>
        <div class="ktx-card__body">
            <div class="ktx-lines"></div>
            <div class="ktx-preview-col">
                <div class="ktx-preview-wrap">
                    <img class="ktx-preview" data-preview-id="${item.id}" alt="预览">
                    <p class="ktx-preview-hint"></p>
                </div>
                <div class="ktx-upload-wrap" data-ktx-upload-wrap hidden>
                    <label class="btn btn--ghost btn--small upload-label">
                        选择 PNG
                        <input type="file" data-ktx-upload accept="image/png,image/webp,image/jpeg" hidden>
                    </label>
                    <p class="ktx-upload-note">建议尺寸 ${item.width}×${item.height}</p>
                </div>
            </div>
        </div>
    `

    bindKtxCard(card, item)

    return card
}

function renderIntroCard(item, index)
{
    const card = document.createElement('article')
    card.className = 'project-card ktx-card'
    card.id = `ktx-card-${item.id}`

    const labels = {
        'intro.mouseKeyboardLabel': '键鼠操作',
        'intro.gamepadXboxLabel': 'Xbox 手柄',
        'intro.gamepadPlaystationLabel': 'PlayStation 手柄',
        'intro.touchLabel': '触屏操作',
    }

    card.innerHTML = `
        <div class="project-card__header">
            <div class="project-card__title-row">
                <span class="project-index">${index + 1}</span>
                <div>
                    <div class="ktx-card__title">${labels[item.id] || item.id}</div>
                    <div class="ktx-card__meta">${item.width}×${item.height} · 白字黑底遮罩</div>
                </div>
            </div>
        </div>
        <label class="field-group ktx-source-field">
            <span>贴图来源</span>
            <select class="field" data-ktx-source>${sourceSelectHtml()}</select>
        </label>
        <p class="ktx-source-hint" data-ktx-source-hint></p>
        ${aiPanelHtml()}
        <div class="ktx-card__body">
            <div class="ktx-lines"></div>
            <div class="ktx-preview-col">
                <div class="ktx-preview-wrap ktx-preview-wrap--intro">
                    <img class="ktx-preview" data-preview-id="${item.id}" alt="预览">
                    <p class="ktx-preview-hint"></p>
                </div>
                <div class="ktx-upload-wrap" data-ktx-upload-wrap hidden>
                    <label class="btn btn--ghost btn--small upload-label">
                        选择 PNG
                        <input type="file" data-ktx-upload accept="image/png,image/webp,image/jpeg" hidden>
                    </label>
                    <p class="ktx-upload-note">建议尺寸 ${item.width}×${item.height}</p>
                </div>
            </div>
        </div>
    `

    bindKtxCard(card, item)

    return card
}

function render()
{
    const careerRoot = document.getElementById('ktxCareerRoot')
    const introRoot = document.getElementById('ktxIntroRoot')
    const careerSection = document.getElementById('ktxCareerSection')
    const introSection = document.getElementById('ktxIntroSection')

    if(!careerRoot || !introRoot)
        return

    renderAiBanner()
    renderTimeline()

    careerRoot.replaceChildren()
    state.career.forEach((item, index) => careerRoot.append(renderCareerCard(item, index)))

    introRoot.replaceChildren()
    state.intro.forEach((item, index) => introRoot.append(renderIntroCard(item, index)))

    const showCareer = state.activeSection === 'career'
    careerSection.hidden = !showCareer
    introSection.hidden = showCareer
}

function switchSection(section)
{
    state.activeSection = section

    document.querySelectorAll('[data-ktx-section]').forEach((button) =>
    {
        button.classList.toggle('subtab--active', button.dataset.ktxSection === section)
    })

    render()
}

function collectPayload()
{
    const assets = {}

    for(const item of [ ...state.career, ...state.intro ])
    {
        assets[item.id] = {
            lines: item.lines.map((line) => line.trim()).filter(Boolean),
            source: item.source || 'file',
            ...(item.prompt ? { prompt: item.prompt.trim() } : {}),
        }

        if((item.source === 'upload' || item.source === 'ai') && item.uploadDataUrl)
            assets[item.id].dataUrl = item.uploadDataUrl
    }

    return { assets }
}

export async function loadKtx()
{
    const data = await deps.api('/api/ktx')

    if(!data.ok)
        throw new Error(data.error || '加载 KTX 数据失败')

    state.careerStartYear = data.careerStartYear
    state.careerEndYear = data.careerEndYear
    state.aiConfig = data.ai
    state.career = data.career.map((item) => ({
        ...item,
        lines: [ ...item.lines ],
        source: item.source || 'file',
        prompt: item.prompt || data.ai?.defaultPrompt || '',
        uploadDataUrl: null,
        pendingUpload: null,
    }))
    state.intro = data.intro.map((item) => ({
        ...item,
        lines: [ ...item.lines ],
        source: item.source || 'file',
        prompt: item.prompt || data.ai?.defaultPrompt || '',
        uploadDataUrl: null,
        pendingUpload: null,
    }))

    render()
}

export async function applyChanges()
{
    if(state.applying)
        return

    state.applying = true
    deps.applyBtn.disabled = true
    deps.applyBtn.textContent = '处理中…'

    try
    {
        const payload = collectPayload()
        const result = await deps.api('/api/apply', {
            method: 'POST',
            body: JSON.stringify({
                target: 'ktx',
                ...payload,
            }),
        })

        if(!result.ok)
        {
            deps.showToast(result.errors?.join('\n') || '应用失败', 'error')
            return
        }

        const processed = (result.logs || []).map((entry) =>
            `✓ ${entry.id} · ${entry.action === 'upload' ? '上传' : '文字'} · ${entry.size}`)
        const skipped = (result.skipped || []).map((entry) => `– ${entry.id} · ${entry.reason}`)

        deps.logContent.textContent = [
            `已处理 ${result.processedCount ?? result.logs?.length ?? 0} 张，跳过 ${result.skippedCount ?? result.skipped?.length ?? 0} 张`,
            `配置已保存至 tools/projects-studio/data/ktx-text.json`,
            '',
            ...(processed.length ? [ '【已写入】', ...processed, '' ] : []),
            ...(skipped.length ? [ '【已跳过】', ...skipped ] : []),
        ].join('\n')

        deps.logDialog.showModal()

        if(result.processedCount > 0)
            deps.showToast(`已更新 ${result.processedCount} 张贴图`, 'success')
        else
            deps.showToast('没有需要重绘的贴图（均已跳过）', 'success')

        await loadKtx()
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

export function initKtxPanel(options)
{
    deps = options

    document.querySelectorAll('[data-ktx-section]').forEach((button) =>
    {
        button.addEventListener('click', () =>
        {
            if(button.dataset.ktxSection === state.activeSection)
                return

            switchSection(button.dataset.ktxSection)
        })
    })
}
