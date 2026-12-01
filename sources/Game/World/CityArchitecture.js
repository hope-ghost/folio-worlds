import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { attribute, cameraPosition, color, mix, normalWorld, positionWorld, texture, uv, vec2 } from 'three/tsl'
import { alea } from 'seedrandom'
import { buildBlock, buildHighrise, districts, facadeStart, frontageStart, galvanizedSteel, photoStart, roadSignStart, roofStart, signStart, uses } from './CityBlocks.js'
import { buildDistrictBlock } from './DistrictBlocks.js'

// Shared street furniture occupies the first 16 tiles, followed by the building tiles.
const tileSize = 256
const columns = 8
const rows = Math.ceil(photoStart / columns)
const publicFixtures = [
    ['供电', 'GRID', '#ffc076'], ['充电', 'CHARGE', '#89dcb2'],
    ['导览', 'MAP', '#8bd9ef'], ['自助', 'SERVICE', '#bbaae4']
]

function drawBlockTile(ctx, i, rect, text)
{
    const identity = i - signStart
    const use = uses[identity % uses.length]
    const ink = use.color
    if(i < facadeStart)
    {
        // These square cells are displayed on wide fascias in the world.
        const paper = use.kind === 'market' || use.kind === 'transit'
        const letter = paper ? '#1f303a' : ink
        rect(0,0,512,512,paper ? ink : '#121e29')
        rect(8,18,496,14,ink)
        rect(8,50,9,410,ink)
        ctx.save()
        ctx.scale(1,3.7)
        const font = use.kind === 'cinema' || use.kind === 'market' ? 'SimSun, serif' : '"Microsoft YaHei", sans-serif'
        text(use.names[Math.floor(identity/uses.length)],32,90,'bold 98px '+font,letter)
        ctx.restore()
        ctx.save()
        ctx.scale(1,2.3)
        text(use.label,34,199,'bold 32px monospace',paper ? letter : '#dae4dc')
        ctx.restore()
        if(use.kind === 'cinema')
            for(let x=10; x<510; x+=22) rect(x,480,6,15,'#ffd7a1')
        if(use.kind === 'workshop' || use.kind === 'power')
            for(let x=355; x<495; x+=18) rect(x,413,8,44,ink)
        if(use.kind === 'clinic')
        {
            rect(430,404,52,24,ink)
            rect(448,370,16,90,ink)
        }
        return
    }
    if(i >= roofStart)
    {
        rect(0,0,512,512,ink)
        if(use.kind === 'market')
            for(let x=0; x<512; x+=128) rect(x,0,57,512,'#993e32')
        else if(use.kind === 'clinic')
        {
            rect(0,0,512,512,'#35766e')
            rect(198,83,116,346,'#e2ffeb')
            rect(83,198,346,116,'#e2ffeb')
        }
        else
        {
            rect(14,14,484,484,'#33404a')
            for(let y=42; y<490; y+=75) rect(20,y,472,5,'#52616b')
            rect(28,26,456,16,ink)
        }
        return
    }
    const wall = { housing:'#604d47', clinic:'#a2bbc2', market:'#674933', transit:'#30495b',
        workshop:'#4f595e', cinema:'#632f54', office:'#294658', power:'#697067' }[use.kind]
    rect(0,0,512,512,wall)
    switch(use.kind)
    {
        case 'housing':
        case 'office':
        case 'clinic': {
            const rows = use.kind === 'housing' ? 4 : 3
            const cols = use.kind === 'office' ? 7 : 4
            for(let y=0; y<rows; y++)
                for(let x=0; x<cols; x++)
                {
                    const left = (x+0.09)*512/cols, top = (y+0.12)*512/rows
                    rect(left,top,512/cols*0.84,512/rows*0.58,(x*3+y*2)%5 < 2 ? ink : '#233845')
                    rect(left+512/cols*0.42,top,4,512/rows*0.58,wall)
                }
            break
        }
        case 'workshop':
            for(const x of [18,264])
            {
                rect(x,120,228,380,'#293442')
                for(let y=138; y<478; y+=22) rect(x+4,y,220,5,'#748089')
                rect(x,102,228,13,ink)
            }
            break
        case 'market':
            for(let i=0; i<5; i++)
            {
                rect(i*104+6,74,92,360,'#33282b')
                for(let j=0; j<3; j++)
                    rect(i*104+11,152+j*108,82,50,['#c97842','#8b985c','#dfac67'][(i+j)%3])
            }
            break
        case 'cinema':
            for(let n=0; n<3; n++)
            {
                const x=30+n*159
                rect(x,96,133,280,'#eac39c')
                rect(x+7,103,119,264,['#262e50','#943457','#29536a'][n])
                ctx.fillStyle=['#fbb56a','#fec2bf','#57c8cd'][n]
                ctx.beginPath()
                ctx.arc(x+68,188+n*22,43,0,Math.PI*2)
                ctx.fill()
                rect(x+21,323,92,8,'#fff0cb')
            }
            break
        case 'transit':
            rect(16,67,480,346,'#182c39')
            for(let y=0; y<3; y++)
            {
                rect(40,124+y*96,423,9,ink)
                for(let x=0; x<5; x++) rect(49+x*92,117+y*96,18,23,'#f0dcb2')
            }
            break
        case 'power':
            for(let y=48; y<439; y+=32) rect(32,y,448,13,'#2c393e')
            rect(360,402,105,71,ink)
            text('HV',382,455,'bold 47px monospace','#303834')
            break
    }
}

function createAtlas()
{
    const canvas = document.createElement('canvas')
    canvas.width = tileSize * columns
    canvas.height = tileSize * rows
    const ctx = canvas.getContext('2d')
    const random = new alea('night-market-facades')
    const rect = (x, y, w, h, fill) => {
        ctx.fillStyle = fill
        ctx.fillRect(x, y, w, h)
    }
    const text = (s, x, y, font, fill) => {
        ctx.fillStyle = fill
        ctx.font = font
        ctx.fillText(s, x, y)
    }
    for(let i = 0; i < photoStart; i++)
    {
        ctx.save()
        ctx.translate(i % columns * tileSize, Math.floor(i / columns) * tileSize)
        ctx.scale(tileSize/512,tileSize/512)
        ctx.beginPath()
        ctx.rect(0, 0, 512, 512)
        ctx.clip()
        rect(0, 0, 512, 512, '#0a0d14')
        const [name, latin, ink] = publicFixtures[i % 4]
        if(i < 4)
        {
            // Recessed office bays, interior silhouettes, blinds and projecting floor slabs.
            for(let row = 0; row < 5; row++)
            {
                for(let col = 0; col < 6; col++)
                {
                    const x = col * 85 + 4, y = row * 102 + 7
                    const lit = random()
                    const glass = ctx.createLinearGradient(x, y, x + 70, y + 85)
                    // Mostly dark glass with scattered warm and cold lit rooms.
                    glass.addColorStop(0, lit > 0.8 ? '#ffd08a' : lit > 0.62 ? '#5fd8ff' : lit > 0.45 ? '#1d2a44' : '#0c121c')
                    glass.addColorStop(1, lit > 0.8 ? '#c2662e' : lit > 0.62 ? '#1a3a8a' : '#05080d')
                    rect(x, y, 78, 80, glass)
                    rect(x + 2, y + 4, 74, 2, lit > 0.88 ? '#fff2c4' : '#2a3444')
                    rect(x + 34, y, 3, 80, '#10151c')
                    if(lit > 0.5) rect(x + random() * 34, y + 53, 24, 22, '#0b0f16')
                    for(let k = 0; k < Math.floor(lit * 9); k++)
                        rect(x, y + k * 4, 78, 1.5, '#05080ca6')
                    rect(x - 4, y + 83, 85, 3, '#2b3340')
                    rect(x - 4, y + 86, 85, 8, '#07090d')
                }
            }
        }
        else if(i < 8)
        {
            rect(20,20,472,472,'#283544')
            text(name,46,110,'bold 72px "Microsoft YaHei", sans-serif',ink)
            text(latin,258,104,'bold 32px monospace','#cbdadd')
            rect(39,142,434,5,ink)
            if(i === 6)
            {
                // Three rail lines and interchanges on the public wayfinding panel.
                ctx.lineWidth = 9
                for(let line=0; line<3; line++)
                {
                    const y=200+line*78
                    ctx.strokeStyle = ['#dcbd71','#94b8da','#8bc8ac'][line]
                    ctx.beginPath()
                    ctx.moveTo(56,y)
                    ctx.lineTo(190,y)
                    ctx.lineTo(255,y+68)
                    ctx.lineTo(454,y+68)
                    ctx.stroke()
                    for(const x of [110,175,330,430]) rect(x,y+(x>250?59:-9),15,18,'#e0eff1')
                }
            }
            else
            {
                for(let n=0; n<5; n++)
                {
                    rect(48,190+n*42,324-n*17,12,'#718994')
                    rect(415,188+n*42,34,15,n === 0 ? ink : '#425461')
                }
                rect(52,428,140,17,ink)
            }
        }
        else if(i < 12)
        {
            rect(8, 6, 496, 500, ink)
            rect(21, 12, 470, 485, '#07070d')
            rect(38, 20, 8, 458, ink)
            // The canvas tile is mapped to a narrow sign. Compensate for its aspect ratio.
            ctx.save()
            ctx.scale(3.4, 1)
            for(const [line, glyph] of [...name].entries())
                text(glyph, 24, 116 + line * 110, 'bold 103px "Microsoft YaHei", sans-serif', ink)
            ctx.restore()
            text(latin, 60, 485, 'bold 21px monospace', '#eef2e4')
        }
        else if(i < signStart)
        {
            // 12/13: dark metal, 14: cyan neon strip, 15: magenta billboard
            const base = ['#161b23','#232a35','#3ff6ff','#ff4fa3'][i - 12]
            rect(0, 0, 512, 512, base)
            if(i < 14)
            {
                rect(0, 0, 512, 7, '#07090d')
                rect(2, 7, 508, 3, '#3a4452')
                for(let n = 0; n < 17; n++) rect(30, 54 + n * 9, 161, 4, '#0a0f14')
                rect(271, 76, 180, 3, '#ff8a3d')
                text('設備  /  06', 271, 115, '24px monospace', '#7f8ea3')
                for(const x of [10, 496]) for(const y of [15, 490]) rect(x,y,5,5,'#4a5463')
            }
            if(i === 15)
            {
                const glow = ctx.createRadialGradient(325,172,8,354,183,301)
                glow.addColorStop(0,'#ff4fd8')
                glow.addColorStop(0.54,'#6a1fb0')
                glow.addColorStop(1,'#12081f')
                rect(0,0,512,512,glow)
                ctx.strokeStyle = '#ffb3f0'
                ctx.lineWidth = 2
                for(let r=0;r<18;r++)
                {
                    ctx.beginPath()
                    ctx.ellipse(355,174,28+r*6,108+r*2,-0.48,0,Math.PI*2)
                    ctx.stroke()
                }
                text('軌道',28,264,'bold 118px "Microsoft YaHei", sans-serif','#fff1d6')
                text('交通',28,383,'bold 118px "Microsoft YaHei", sans-serif','#fff1d6')
                rect(31,419,444,2,'#ffd0f5')
                text('ORBITAL TRANSIT',31,461,'bold 33px monospace','#ffe0fa')
            }
        }
        else if(i===galvanizedSteel)
        {
            const sheet=ctx.createLinearGradient(0,0,512,0)
            for(const [stop,tone] of [[0,'#414d53'],[0.22,'#849493'],[0.55,'#555f60'],[0.8,'#36464b'],[1,'#414d53']])
                sheet.addColorStop(stop,tone)
            rect(0,0,512,512,sheet)
            for(let j=0;j<900;j++) rect(random()*512,random()*512,1+random()*3,random()*45,'#242e321e')
            for(let y=0;y<512;y+=100)
            {
                rect(0,y,512,4,'#29363b')
                rect(0,y+4,512,2,'#95a8a6')
                for(let x=12;x<512;x+=26) rect(x,y+8,3,3,'#364147')
            }
        }
        else if(i>=roadSignStart)
        {
            const district=districts[i-roadSignStart]
            rect(0,0,512,512,'#24443f')
            ctx.strokeStyle='#c4ceba'
            ctx.lineWidth=6
            ctx.strokeRect(10,17,492,478)
            ctx.save()
            ctx.scale(1,2.75)
            text(district.street,39,105,'bold 94px "Microsoft YaHei", sans-serif','#ecefe5')
            text(district.latin,42,156,'24px sans-serif','#d6dfcf')
            ctx.restore()
        }
        else drawBlockTile(ctx,i,rect,text)
        ctx.restore()
    }
    const atlas = new THREE.CanvasTexture(canvas)
    atlas.colorSpace = THREE.SRGBColorSpace
    atlas.anisotropy = 4
    return atlas
}

export function cityMaterial()
{
    // Raster interpolation can put a constant 12 just below 12 on a triangle.
    // Snap to its atlas cell before selecting the row and column.
    const tile = attribute('cityTile', 'float').round()
    const origin = vec2(tile.mod(columns), tile.div(columns).floor().negate().add(rows-1))
    const printed = texture(createAtlas(), origin.add(uv().fract().mul(0.984).add(0.008)).div(vec2(columns,rows))).rgb
    const photos = new THREE.TextureLoader().load('cyber/night-facades.webp')
    photos.colorSpace = THREE.SRGBColorSpace
    photos.anisotropy = 8
    const cell = tile.sub(photoStart).max(0)
    const photoUV = vec2(cell.mod(4),cell.div(4).floor().negate().add(3))
        .add(uv().fract().mul(0.994).add(0.003)).div(vec2(4,4))
    const frontages = new THREE.TextureLoader().load('cyber/district-frontages.webp')
    frontages.colorSpace = THREE.SRGBColorSpace
    frontages.anisotropy = 8
    const frontage = tile.sub(frontageStart).max(0)
    const frontageUV = vec2(frontage.mod(3),frontage.div(3).floor().negate().add(3))
        .add(uv().fract().mul(0.994).add(0.003)).div(vec2(3,4))
    const sample = tile.greaterThanEqual(frontageStart).select(texture(frontages,frontageUV).rgb,
        tile.greaterThanEqual(photoStart).select(texture(photos,photoUV).rgb, printed))
    const facing = normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs()
    const glazing = tile.lessThan(4).or(tile.greaterThanEqual(photoStart).and(tile.lessThan(photoStart+4)))
    const glass = color('#496073').mul(facing.oneMinus().pow(3)).mul(glazing)
    const sign = tile.greaterThanEqual(8).and(tile.lessThan(12)).or(tile.greaterThanEqual(14).and(tile.lessThan(facadeStart))).or(tile.greaterThanEqual(photoStart+4).and(tile.lessThan(photoStart+12))).or(tile.greaterThanEqual(frontageStart+6))
    const luminous = sample.mul(sample).mul(sign.select(1.6, 0.85))
    const material = new THREE.MeshBasicNodeMaterial()
    const surface = sample.mul(normalWorld.y.mul(0.18).add(normalWorld.x.mul(0.12)).add(0.8)).add(glass).add(luminous)
    // Distant facades sink into a dark violet haze, but neon keeps most of its punch.
    const haze = positionWorld.distance(cameraPosition).smoothstep(28,150).mul(sign.select(0.42, 0.78))
    material.colorNode = mix(surface,color('#23323d'),haze)
    return material
}

// The same centerlines reserve space for traffic, orient entrances and paint the road.
export const routes = [
    [[4,38],[18,38],[25,40],[37,37],[48,38],[58,36],[67,28],[75,19]],
    [[48,38],[48,27],[46,19],[36,18],[26,19],[17,19],[9,22]],
    [[26,19],[26,8],[28,-2],[26,-15],[32,-26]],
    [[18,38],[16,47],[20,62],[35,67],[50,65],[69,66]],
    [[36,18],[36,9],[41,0],[48,-10],[60,-14],[75,-14]],
    [[77,94],[77,81],[74,72],[69,66],[77,52],[83,37],[84,17],[81,1],[75,-14]],
    [[-39,94],[-39,79],[-31,66],[-21,55],[-16,38],[-14,21],[-14,15]],
    [[-31,66],[-9,67],[8,65],[20,62]],
    [[-16,38],[4,38]],
    [[9,22],[-2,23],[-14,21],[-30,19],[-44,10],[-56,-7],[-63,-25],[-64,-48],[-56,-65]],
    [[-56,-65],[-36,-64],[-16,-59],[7,-51],[28,-42],[32,-26]],
    [[32,-26],[44,-29],[60,-23],[75,-14]],
    [[-56,-65],[-58,-78],[-66,-90],[-71,-100]],
    [[-64,-48],[-80,-47],[-95,-48],[-105,-49]],
    [[75,-14],[86,-17],[99,-15]]
]

export const streetMapSpan = 240

export function nearestStreet(x,z)
{
    let nearest = { distance: Infinity }
    for(const route of routes)
        for(let i=1; i<route.length; i++)
        {
            const [ax,az] = route[i-1], [bx,bz] = route[i]
            const dx=bx-ax, dz=bz-az
            const t=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1)
            const toX=ax+t*dx-x, toZ=az+t*dz-z
            const distance=Math.hypot(toX,toZ)
            if(distance < nearest.distance) nearest = { distance, angle: Math.atan2(toX,toZ) }
        }
    return nearest
}

export function streetMarkings()
{
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 2048
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#000'
    ctx.fillRect(0,0,2048,2048)
    ctx.translate(1024,1024)
    ctx.scale(canvas.width/streetMapSpan,canvas.height/streetMapSpan)
    ctx.lineJoin = ctx.lineCap = 'round'
    // Red is carriageway, green is curb paint, blue is lane and crossing paint.
    // Stroke all routes at each width so junctions share one open carriageway.
    function stroke(width, ink, dash = [])
    {
        ctx.lineWidth = width
        ctx.strokeStyle = ink
        ctx.setLineDash(dash)
        for(const route of routes)
        {
            ctx.beginPath()
            route.forEach(([x,z],i) => i ? ctx.lineTo(x,z) : ctx.moveTo(x,z))
            ctx.stroke()
        }
    }
    stroke(6.0,'#ffff00')
    stroke(5.62,'#ff0000')
    stroke(0.18,'#ff00ff',[1.25,1.8])
    ctx.fillStyle = '#ff00ff'
    for(const [x,z,a] of [[41,37.4,-0.13],[48,34,1.55],[24,19,0],[26,9,1.56],[20,38,0],[52,37,-0.15]])
    {
        ctx.save()
        ctx.translate(x,z)
        ctx.rotate(a)
        for(let i=-3; i<=3; i++) ctx.fillRect(-0.72,i*0.67-0.17,1.44,0.34)
        ctx.restore()
    }
    // Cast-iron storm grates sit just outside the curb, aligned with each approach.
    ctx.fillStyle = '#008000'
    for(const route of routes)
        for(let i=1; i<route.length; i++)
        {
            const [ax,az] = route[i-1], [bx,bz] = route[i]
            const angle = Math.atan2(bz-az,bx-ax)
            for(let t=3; t<Math.hypot(bx-ax,bz-az)-1; t+=8)
            {
                const x=ax+t*Math.cos(angle)-3.35*Math.sin(angle)
                const z=az+t*Math.sin(angle)+3.35*Math.cos(angle)
                if(nearestStreet(x,z).distance < 3.3) continue
                ctx.save()
                ctx.translate(x,z)
                ctx.rotate(angle)
                ctx.fillRect(-0.62,-0.21,1.24,0.42)
                ctx.fillStyle = '#000'
                for(let n=0; n<6; n++) ctx.fillRect(-0.5+n*0.19,-0.13,0.08,0.26)
                ctx.restore()
            }
        }
    const map = new THREE.CanvasTexture(canvas)
    map.flipY = false
    return map
}

// Each kit is a single draw geometry, including signs, shop interiors and rooftop equipment.
export function cityKit(type, variant = 0)
{
    const parts = []
    const colliders = []
    const box = (x,y,z,w,h,d,tile, repeat = false, top = 13, solid = false) =>
    {
        const geometry = new THREE.BoxGeometry(w,h,d)
        geometry.translate(x,y,z)
        const coords = geometry.attributes.uv
        const tiles = new Float32Array(coords.count)
        for(let i = 0; i < coords.count; i++)
        {
            const face = Math.floor(i / 4)
            const cap = face === 2 || face === 3
            tiles[i] = cap ? top : Array.isArray(tile) ? tile[face] : tile
            if(repeat && !cap)
                coords.setXY(i, coords.getX(i) * (face < 2 ? d : w) / 5, coords.getY(i) * h / 4)
        }
        geometry.setAttribute('cityTile', new THREE.BufferAttribute(tiles, 1))
        parts.push(geometry)
        if(solid) colliders.push({shape:'cuboid', x,y,z, dimensions:[w/2,h/2,d/2]})
    }
    const drum = (x,y,z,r,h,tile) => {
        const geometry = new THREE.CylinderGeometry(r,r,h,16)
        geometry.translate(x,y,z)
        geometry.setAttribute('cityTile', new THREE.Float32BufferAttribute(
            new Float32Array(geometry.attributes.position.count).fill(tile), 1))
        parts.push(geometry)
        colliders.push({shape:'cylinder', x,y,z, dimensions:[h/2,r]})
    }
    function shaft(x,base,z,w,h,d,cut,tile)
    {
        const a=w/2, b=d/2
        const outline=[[-a+cut,b],[a-cut,b],[a,b-cut],[a,-b+cut],[a-cut,-b],[-a+cut,-b],[-a,-b+cut],[-a,b-cut]]
        const pos=[], tex=[], indices=[], tiles=[]
        for(let i=0; i<outline.length; i++)
        {
            const [ax,az]=outline[i], [bx,bz]=outline[(i+1)%outline.length]
            const width=Math.hypot(ax-bx,az-bz)/8
            const n=pos.length/3
            pos.push(x+ax,base,z+az,x+bx,base,z+bz,x+bx,base+h,z+bz,x+ax,base+h,z+az)
            tex.push(0,0,width,0,width,h/9,0,h/9)
            tiles.push(tile,tile,tile,tile)
            indices.push(n,n+1,n+2,n,n+2,n+3)
        }
        const cap=pos.length/3
        for(const [px,pz] of outline) { pos.push(x+px,base+h,z+pz); tex.push(px/w+0.5,pz/d+0.5); tiles.push(13) }
        for(let i=1;i<outline.length-1;i++) indices.push(cap,cap+i,cap+i+1)
        const geo=new THREE.BufferGeometry()
        geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
        geo.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2))
        geo.setAttribute('cityTile',new THREE.Float32BufferAttribute(tiles,1))
        geo.setIndex(indices)
        geo.computeVertexNormals()
        parts.push(geo)
        // Crossed prisms keep the cut-away corners clear.
        for(const [hw,hd] of [[a-cut,b],[a,b-cut]])
            colliders.push({shape:'cuboid',x,y:base+h/2,z,dimensions:[hw,h/2,hd]})
    }
    if(type === 'district') buildDistrictBlock(variant,box,shaft,drum)
    else if(type === 'highrise' || type === 'boulevardTower') buildHighrise(variant,box,shaft,drum,type === 'boulevardTower')
    else if(type === 'building') buildBlock(variant, box, drum)
    else if(type === 'sidewalk')
    {
        box(0,-0.62,0,3,1.72,1.42,13)
        box(0,0.25,0,2.96,0.04,1.36,12)
    }
    else if(type === 'canalRail')
    {
        for(const x of [-1.23,1.23]) box(x,0.67,0,0.13,0.84,0.14,12)
        box(0,1.08,0,3.02,0.12,0.15,13)
        box(0,0.62,0,3.01,0.075,0.09,13)
        box(0,0.98,0,0.42,0.035,0.13,14,false,14)
    }
    else if(type === 'quay')
    {
        box(0,-0.65,0,11.1,1.66,11.1,12,true)
        for(const side of [-1,1])
        {
            box(side*5.49,0.12,0,0.12,0.18,11.1,13)
            box(0,0.12,side*5.49,11.1,0.18,0.12,13)
        }
        for(let n=-4;n<=4;n+=2) box(n,0.194,4.8,0.04,0.018,1.2,12)
    }
    else if(type === 'streetlight')
    {
        box(0,0.16,0,0.42,0.32,0.46,12)
        box(0,2.92,0,0.15,5.6,0.16,13)
        box(0,5.8,0.64,0.22,0.19,1.54,12)
        box(0,5.68,1.11,0.22,0.057,0.65,14,false,14)
        box(0,1.07,0,0.22,0.83,0.23,12)
    }
    else if(type === 'fingerpost')
    {
        box(0,3.92,0,2.5,0.85,0.23,13)
        box(0,3.92,0,2.43,0.78,0.26,[12,12,13,13,roadSignStart+variant,roadSignStart+variant])
    }
    else if(type === 'roadBridge')
    {
        // Mount the deck and rails on the three existing bridge colliders (local coordinates).
        box(0,0.04,-3.10,3.96,0.32,10.30,12)
        for(const side of [-1,1])
        {
            box(side*2.09,0.82,-3.41,0.28,0.85,8.60,13)
            box(side*2.09,1.26,-3.41,0.31,0.055,8.60,14)
            for(let n=0;n<4;n++) box(side*2.09,0.37,-6.7+n*2.2,0.34,0.76,0.26,12)
        }
    }
    else if(type === 'train')
    {
        for(const x of [-7.2,0,7.2])
        {
            box(x,0.42,0,7.04,0.64,2.06,13)
            box(x,1.12,0,6.87,0.82,2.04,photoStart+1,true)
            box(x,1.65,0,6.94,0.22,2.13,12)
            box(x,0.73,0,6.92,0.047,2.09,14)
            for(const end of [-2.3,2.3]) box(x+end,0.95,0,0.34,1.23,2.08,13)
        }
    }
    else if(type === 'bridge')
    {
        box(0,0,0,10,0.92,1.42,photoStart+variant%4,true)
        box(0,-0.53,0,10,0.14,1.54,12)
        box(0,0.52,0,10,0.12,1.58,13)
        box(0,0.38,0,10,0.055,1.46,14)
        for(let x=-4; x<=4; x+=2) box(x,0,0,0.12,1.0,1.53,13)
    }
    else if(type === 'kiosk')
    {
        box(0,0.14,0,3.55,0.28,1.28,12)
        box(0,1.22,0,3.23,1.92,0.98,13)
        box(0,1.24,0.51,2.96,1.68,0.07,6)
        box(0,2.23,0,3.76,0.12,1.52,13)
        box(0,2.35,0,3.86,0.16,1.63,13)
        box(-1.49,2.73,0,0.62,0.62,0.3,10)
    }
    else if(type === 'lamp')
    {
        box(0,0.18,0,0.48,0.36,0.48,12)
        box(0,1.77,0,0.19,3.2,0.23,13)
        box(0.36,3.38,0,0.9,0.15,0.32,12)
        box(0.55,3.29,0,0.55,0.06,0.29,14)
        box(-0.28,2.93,0,0.63,0.12,0.28,13)
        box(-0.46,2.85,0,0.26,0.045,0.25,14)
    }
    else if(type === 'terminal')
    {
        box(0,0.12,0,1.50,0.24,0.84,12)
        box(-0.1,0.78,0,1.15,1.10,0.57,13)
        box(0,1.60,0,1.68,0.66,0.72,12)
        box(0,1.59,0.38,1.49,0.56,0.06,4+variant%4)
        box(0,1.99,0,1.74,0.09,0.79,13)
    }
    else if(type === 'barrier')
    {
        box(0,0.44,0,2.15,0.8,0.49,12)
        box(0,0.85,0,2.03,0.12,0.38,13)
        for(const x of [-0.8,0.8]) box(x,0.65,0,0.16,0.08,0.51,14)
    }
    const merged = mergeGeometries(parts)
    for(const part of parts) part.dispose()
    merged.userData.colliders = colliders
    merged.computeBoundingBox()
    return merged
}
