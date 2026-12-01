import * as labPanel from './lab-panel.js'
import * as ktxPanel from './ktx-panel.js'

const state = {
    projects: [],
    status: null,
    applying: false,
    activeTab: 'projects',
}

const projectsRoot = document.getElementById('projectsRoot')
const projectTemplate = document.getElementById('projectTemplate')
const projectsPanel = document.getElementById('projectsPanel')
const labPanelEl = document.getElementById('labPanel')
const ktxPanelEl = document.getElementById('ktxPanel')
const labRoot = document.getElementById('labRoot')
const labTemplate = document.getElementById('labTemplate')
const statusBadge = document.getElementById('statusBadge')
const subtitleEl = document.getElementById('subtitle')
const addProjectBtn = document.getElementById('addProjectBtn')
const addLabBtn = document.getElementById('addLabBtn')
const applyBtn = document.getElementById('applyBtn')
const toastEl = document.getElementById('toast')
const logDialog = document.getElementById('logDialog')
const logContent = document.getElementById('logContent')
const logWorkflowStep3 = document.getElementById('logWorkflowStep3')
const closeLogDialog = document.getElementById('closeLogDialog')
const tabButtons = document.querySelectorAll('nav.tabs [data-tab]')

let toastTimer = null
let dragSource = null

const subtitles = {
    projects: '上传截图、填写信息，自动缩放 → KTX → 更新 projects.js',
    lab: '上传主图，自动缩放主图与缩略图 → KTX → 更新 lab.js',
    ktx: '编辑职业区与开场文字，可视化时间轴 → 生成 PNG + KTX',
}

function reorderImages(projectIndex, fromIndex, toIndex)
{
    if(fromIndex === toIndex)
        return

    const images = state.projects[projectIndex].imageData
    const [ moved ] = images.splice(fromIndex, 1)
    images.splice(toIndex, 0, moved)
}

function showToast(message, type = 'success')
{
    clearTimeout(toastTimer)
    toastEl.hidden = false
    toastEl.textContent = message
    toastEl.className = `toast toast--${type}`
    toastTimer = setTimeout(() => { toastEl.hidden = true }, 4500)
}

async function api(path, options = {})
{
    const response = await fetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    })

    const data = await response.json()

    if(!response.ok && !data.errors)
        throw new Error(data.error || `请求失败 (${response.status})`)

    return data
}

function readFileAsDataUrl(file)
{
    return new Promise((resolve, reject) =>
    {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
    })
}

function createEmptyProject()
{
    return {
        slug: '',
        title: '',
        titleSmall: [ '', '' ],
        url: '#',
        attributes: {
            role: [ '全栈开发' ],
            with: [ '个人项目' ],
        },
        distinctions: [],
        imageData: [],
    }
}

function updateStatusBadge(status)
{
    if(status.ktxAvailable)
    {
        statusBadge.textContent = `KTX 就绪 · ${status.encoder}`
        statusBadge.className = 'badge badge--ok'
    }
    else
    {
        statusBadge.textContent = '未检测到 ktx — 应用时将失败'
        statusBadge.className = 'badge badge--warn'
    }
}

function switchTab(tab)
{
    if(!tab || !subtitles[tab])
        return

    state.activeTab = tab

    tabButtons.forEach((button) =>
    {
        const active = button.dataset.tab === tab
        button.classList.toggle('tab--active', active)
        button.setAttribute('aria-selected', active ? 'true' : 'false')
    })

    projectsPanel.classList.toggle('panel--active', tab === 'projects')
    labPanelEl.classList.toggle('panel--active', tab === 'lab')
    ktxPanelEl.classList.toggle('panel--active', tab === 'ktx')

    addProjectBtn.hidden = tab !== 'projects'
    addLabBtn.hidden = tab !== 'lab'

    subtitleEl.textContent = subtitles[tab]
    logWorkflowStep3.textContent = tab === 'lab'
        ? '进入游戏实验室区验证'
        : tab === 'ktx'
            ? '进入游戏职业区 / 开场验证文字与时间轴'
            : '进入游戏项目区验证'
}

function renderImageItem(projectIndex, imageIndex, item)
{
    const el = document.createElement('div')
    el.className = 'image-item'
    el.draggable = true
    el.dataset.projectIndex = String(projectIndex)
    el.dataset.imageIndex = String(imageIndex)

    const img = document.createElement('img')
    img.src = item.preview || ''
    img.alt = item.ktxKey || `图片 ${imageIndex + 1}`
    img.loading = 'lazy'
    img.draggable = false

    if(!item.preview)
    {
        img.style.background = '#1a1f2a'
        img.alt = '预览不可用'
    }

    const meta = document.createElement('div')
    meta.className = 'image-item__meta'

    const tag = document.createElement('span')
    tag.className = 'image-item__tag'
    tag.textContent = item.existing ? (item.ktxKey || `#${imageIndex + 1}`) : '新上传'

    const removeBtn = document.createElement('button')
    removeBtn.type = 'button'
    removeBtn.className = 'image-item__remove'
    removeBtn.textContent = '移除'
    removeBtn.addEventListener('click', () =>
    {
        state.projects[projectIndex].imageData.splice(imageIndex, 1)
        renderProjects()
    })

    meta.append(tag, removeBtn)
    el.append(img, meta)

    el.addEventListener('dragstart', (event) =>
    {
        dragSource = { projectIndex, imageIndex }
        el.classList.add('dragging')
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', `${projectIndex}:${imageIndex}`)
    })

    el.addEventListener('dragend', () =>
    {
        dragSource = null
        el.classList.remove('dragging')
    })

    el.addEventListener('dragover', (event) =>
    {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
    })

    el.addEventListener('drop', (event) =>
    {
        event.preventDefault()
        event.stopPropagation()

        if(!dragSource || dragSource.projectIndex !== projectIndex)
            return

        reorderImages(projectIndex, dragSource.imageIndex, imageIndex)
        dragSource = null
        renderProjects()
    })

    return el
}

function setupImagesListDrag(imagesList, projectIndex)
{
    imagesList.addEventListener('dragover', (event) =>
    {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
    })

    imagesList.addEventListener('drop', (event) =>
    {
        if(event.target.closest('.image-item'))
            return

        event.preventDefault()

        if(!dragSource || dragSource.projectIndex !== projectIndex)
            return

        const lastIndex = state.projects[projectIndex].imageData.length - 1

        if(dragSource.imageIndex === lastIndex)
            return

        reorderImages(projectIndex, dragSource.imageIndex, lastIndex)
        dragSource = null
        renderProjects()
    })
}

function bindProjectCard(card, project, index)
{
    card.querySelector('.project-index').textContent = String(index + 1)

    const setField = (name, value) =>
    {
        const input = card.querySelector(`[data-field="${name}"]`)

        if(input && input.value !== value)
            input.value = value ?? ''
    }

    setField('title', project.title)
    setField('slug', project.slug)
    setField('url', project.url)
    setField('titleSmall0', project.titleSmall[0])
    setField('titleSmall1', project.titleSmall[1])
    setField('role', project.attributes.role.join(', '))
    setField('with', project.attributes.with.join(', '))

    card.querySelector('[data-field="title"]').addEventListener('input', (event) =>
    {
        project.title = event.target.value
    })

    card.querySelector('[data-field="slug"]').addEventListener('input', (event) =>
    {
        project.slug = event.target.value.trim().toLowerCase()
    })

    card.querySelector('[data-field="url"]').addEventListener('input', (event) =>
    {
        project.url = event.target.value
    })

    card.querySelector('[data-field="titleSmall0"]').addEventListener('input', (event) =>
    {
        project.titleSmall[0] = event.target.value
    })

    card.querySelector('[data-field="titleSmall1"]').addEventListener('input', (event) =>
    {
        project.titleSmall[1] = event.target.value
    })

    card.querySelector('[data-field="role"]').addEventListener('input', (event) =>
    {
        project.attributes.role = event.target.value.split(',').map((item) => item.trim()).filter(Boolean)
    })

    card.querySelector('[data-field="with"]').addEventListener('input', (event) =>
    {
        project.attributes.with = event.target.value.split(',').map((item) => item.trim()).filter(Boolean)
    })

    card.querySelector('.remove-project').addEventListener('click', () =>
    {
        if(state.projects.length <= 1)
        {
            showToast('至少保留一个项目', 'error')
            return
        }

        if(!confirm(`确定删除「${project.title || `项目 ${index + 1}`}」？`))
            return

        state.projects.splice(index, 1)
        renderProjects()
    })

    const imagesList = card.querySelector('.images-list')
    imagesList.replaceChildren()
    setupImagesListDrag(imagesList, index)

    if(project.imageData.length === 0)
    {
        const empty = document.createElement('p')
        empty.className = 'images-empty'
        empty.textContent = '暂无截图，点击「+ 上传图片」添加'
        imagesList.append(empty)
    }
    else
    {
        project.imageData.forEach((item, imageIndex) =>
        {
            imagesList.append(renderImageItem(index, imageIndex, item))
        })
    }

    const imageInput = card.querySelector('.image-input')
    imageInput.addEventListener('change', async (event) =>
    {
        const files = [ ...event.target.files ]

        if(!files.length)
            return

        for(const file of files)
        {
            const dataUrl = await readFileAsDataUrl(file)
            project.imageData.push({
                preview: dataUrl,
                dataUrl,
                existing: false,
            })
        }

        imageInput.value = ''
        renderProjects()
    })
}

function renderProjects()
{
    projectsRoot.replaceChildren()

    state.projects.forEach((project, index) =>
    {
        const card = projectTemplate.content.firstElementChild.cloneNode(true)
        bindProjectCard(card, project, index)
        projectsRoot.append(card)
    })
}

function collectProjectsForApply()
{
    return state.projects.map((project) => ({
        slug: project.slug,
        title: project.title,
        titleSmall: [ ...project.titleSmall ],
        url: project.url,
        attributes: {
            role: [ ...project.attributes.role ],
            with: [ ...project.attributes.with ],
        },
        distinctions: project.distinctions ? [ ...project.distinctions ] : [],
        imageData: project.imageData.map((item) =>
        {
            if(item.dataUrl)
                return { dataUrl: item.dataUrl }

            if(item.existing)
                return { existing: true, ktxKey: item.ktxKey }

            return item
        }),
    }))
}

async function loadStatus()
{
    state.status = await api('/api/status')
    updateStatusBadge(state.status)
}

async function loadProjects()
{
    const data = await api('/api/projects')

    if(!data.ok)
        throw new Error(data.error || '加载项目失败')

    state.projects = data.projects
    renderProjects()
}

async function applyProjects()
{
    if(state.applying)
        return

    const projects = collectProjectsForApply()

    state.applying = true
    applyBtn.disabled = true
    applyBtn.textContent = '处理中…'

    try
    {
        const result = await api('/api/apply', {
            method: 'POST',
            body: JSON.stringify({ target: 'projects', projects }),
        })

        if(!result.ok)
        {
            showToast(result.errors?.join('\n') || '应用失败', 'error')
            return
        }

        const lines = result.logs.map((entry) =>
        {
            const resizeNote = entry.resized ? `（${entry.from} → ${entry.to}）` : ''
            return `✓ ${entry.project} · ${entry.image}${resizeNote}`
        })

        logContent.textContent = [
            `已更新 ${result.projectCount} 个项目，${result.imageCount} 张截图`,
            '',
            ...lines,
        ].join('\n')

        logDialog.showModal()
        showToast('已写入 projects.js 并生成 KTX', 'success')
        await loadProjects()
    }
    catch(error)
    {
        showToast(error.message, 'error')
    }
    finally
    {
        state.applying = false
        applyBtn.disabled = false
        applyBtn.textContent = '应用更改'
    }
}

async function applyChanges()
{
    if(state.activeTab === 'lab')
        await labPanel.applyChanges()
    else if(state.activeTab === 'ktx')
        await ktxPanel.applyChanges()
    else
        await applyProjects()
}

tabButtons.forEach((button) =>
{
    button.addEventListener('click', () =>
    {
        const tab = button.dataset.tab

        if(!tab || tab === state.activeTab)
            return

        switchTab(tab)
    })
})

addProjectBtn.addEventListener('click', () =>
{
    state.projects.push(createEmptyProject())
    renderProjects()
    projectsRoot.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'start' })
})

addLabBtn.addEventListener('click', () => labPanel.addItem())

applyBtn.addEventListener('click', applyChanges)

closeLogDialog.addEventListener('click', () => logDialog.close())

logDialog.addEventListener('click', (event) =>
{
    const rect = logDialog.getBoundingClientRect()

    if(
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
    )
        logDialog.close()
})

async function init()
{
    labPanel.initLabPanel({
        api,
        showToast,
        readFileAsDataUrl,
        applyBtn,
        logDialog,
        logContent,
        labRoot,
        labTemplate,
    })

    ktxPanel.initKtxPanel({
        api,
        showToast,
        readFileAsDataUrl,
        applyBtn,
        logDialog,
        logContent,
    })

    try
    {
        await loadStatus()
        await Promise.all([
            loadProjects(),
            labPanel.loadLab(),
            ktxPanel.loadKtx(),
        ])
    }
    catch(error)
    {
        statusBadge.textContent = '加载失败'
        statusBadge.className = 'badge badge--warn'
        showToast(error.message, 'error')
    }
}

init()
