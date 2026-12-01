import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, color, mix, normalWorld, positionWorld, reflector, screenUV, texture, uv, vec2 } from 'three/tsl'
import { streetMarkings, streetMapSpan } from './CityArchitecture.js'
import { buildDistrictStreets, roadClass } from './DistrictStreets.js'

const avenueZ = 100
const startX = -73, endX = 126
export const avenueArrival = new THREE.Vector3(-33,1.2,avenueZ+2.5)
export const inAvenue = (x,z) => x > startX-17 && x < endX+18 && Math.abs(z-avenueZ) < 25

// Outer lanes form a continuous circuit with turning circles in the end plazas.
const turnRadius=5.65, laneStart=-62, laneEnd=94
const laneLength=laneEnd-laneStart, turnLength=Math.PI*turnRadius
export const trafficLap=2*(laneLength+turnLength)
export function setTrafficPose(pose,distance)
{
    let s=distance%trafficLap
    const outbound=s<laneLength+turnLength
    if(!outbound) s-=laneLength+turnLength
    const side=outbound?1:-1
    if(s<laneLength)
    {
        pose.position.set(outbound?laneStart+s:laneEnd-s,0.29,avenueZ+side*turnRadius)
        pose.rotation.y=outbound?0:Math.PI
    }
    else
    {
        const angle=(s-laneLength)/turnRadius
        pose.position.set((outbound?laneEnd:laneStart)+side*turnRadius*Math.sin(angle),0.29,
            avenueZ+side*turnRadius*Math.cos(angle))
        pose.rotation.y=(outbound?0:Math.PI)+angle
    }
    pose.updateMatrix()
}

export function buildBoulevard(city)
{
    const group = city.buildings
    const pose = new THREE.Object3D()
    const batches = new Map()
    const metal = new THREE.MeshBasicNodeMaterial()
    const grazing = normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs().oneMinus()
    metal.colorNode = color('#394450').mul(normalWorld.y.mul(0.32).add(normalWorld.z.mul(0.12)).add(0.55))
        .add(color('#627685').mul(grazing.pow(4).mul(0.5)))
    const charcoal = new THREE.MeshBasicMaterial({color:'#162029'})
    const concrete = new THREE.MeshBasicMaterial({color:'#43494b'})
    const lamp = tint => new THREE.MeshBasicMaterial({color:new THREE.Color(tint).multiplyScalar(3.2)})
    const white=lamp('#fff0c6'), red=lamp('#ff4b37'), ice=lamp('#a0e4ff')
    function part(material,x,y,z,w,h,d,rx=0)
    {
        pose.position.set(x,y,z)
        pose.scale.set(w,h,d)
        pose.rotation.set(rx,0,0)
        pose.updateMatrix()
        if(!batches.has(material)) batches.set(material,[])
        batches.get(material).push(pose.matrix.clone())
    }
    function collider(x,y,z,w,h,d)
    {
        city.colliders.push({shape:'cuboid',category:'floor',position:{x,y,z},parameters:[w/2,h/2,d/2]})
    }

    // Cross streets separate groups of adjoining podiums. The second row closes the skyline.
    const lots = [-65,-49,-29,-13,9,25,48,65,89,106]
    for(const side of [-1,1])
        for(const [i,x] of lots.entries())
        {
            if(i===3 && side===-1)
            {
                city.placeHighrise(x+2,avenueZ-19.4,-1.12,0,1.45,1.12)
                continue
            }
            const variant = (i*(side<0?5:3)+(side>0 ? 11 : 0))%16
            const setback = i===4 || i===7 ? 2.7 : 0
            const yaw=(side>0 ? Math.PI : 0)+(i===4 || i===8 ? -0.52 : 0)
            city.placeHighrise(x,avenueZ+side*(15.6+setback),yaw,variant,1,0.84+((i*7)%8)*0.05)
        }
    city.placeHighrise(118,avenueZ-1,-Math.PI/2,2,1.28,1.28)
    city.placeHighrise(34,avenueZ-28,-0.6,8,1.3,1.2)
    city.placeHighrise(52,avenueZ+29,-2.35,11,1.45,1.22)

    const roadTexture = city.asphaltTexture
    const surface = texture(roadTexture,positionWorld.xz.mul(0.19))
    const fine = texture(roadTexture,positionWorld.xz.mul(0.78)).b
    const water = texture(city.game.noises.perlin,positionWorld.xz.mul(vec2(0.038,0.14))).r.smoothstep(0.28,0.68)
    const mirror = reflector({resolutionScale:0.38,bounces:false})
    const distortion = surface.rg.sub(0.5).mul(vec2(0.075,0.044)).mul(water.mul(-0.58).add(1))
    mirror.uvNode = screenUV.flipX().add(distortion)
    const lateral = positionWorld.z.sub(avenueZ).abs()
    const dash = positionWorld.x.mul(0.115).fract().smoothstep(0.48,0.51)
    const lane = lateral.sub(3.9).abs().smoothstep(0.06,0.105).oneMinus().mul(dash)
    const median = lateral.sub(0.13).abs().smoothstep(0.035,0.075).oneMinus()
    const margin = lateral.sub(7.32).abs().smoothstep(0.055,0.11).oneMinus()
    // Stop bars and worn crossing paint at the two actual breaks in the street wall.
    const junction = positionWorld.x.add(5).abs().min(positionWorld.x.sub(77).abs())
    const bars = positionWorld.z.mul(1.18).fract().smoothstep(0.30,0.37)
    const crossing = junction.smoothstep(0.62,0.7).oneMinus().mul(bars)
    const stop = junction.sub(2.6).abs().smoothstep(0.08,0.14).oneMinus()
    const stripe = lane.max(margin).max(crossing).max(stop).mul(surface.b.mul(0.66).add(0.26))
    const rubber = lateral.sub(2.48).abs().sub(0.8).abs().smoothstep(0.09,0.45).oneMinus()
    const tar = mix(color('#17212a'),color('#4b5054'),surface.b.mul(0.72).add(fine.mul(0.28)))
        .mul(rubber.mul(-0.24).add(1))
    const paint = mix(mix(tar,color('#a6aca4'),stripe),color('#c29452'),median.mul(0.75))
    // All carriageways share one reflective material. Three hides it for the mirror
    // pass, so connecting streets cannot sample the render target being written.
    const kind=attribute('streetSurface','float')
    const markings=texture(streetMarkings(),positionWorld.xz.div(streetMapSpan).add(0.5))
    const grid=city.outerGrid
    const gridUV=positionWorld.xz.sub(vec2(grid.x,grid.z)).div(grid.spacing).fract().sub(0.5).abs().mul(grid.spacing)
    const gridEdge=gridUV.x.min(gridUV.y)
    const gridDash=gridUV.x.max(gridUV.y).mul(0.31).fract().step(0.5)
    const hashed=markings.b.max(gridEdge.smoothstep(0.04,0.12).oneMinus().mul(gridDash).mul(markings.r.oneMinus()))
    const kerb=markings.g.max(gridEdge.sub(2.75).abs().smoothstep(0.04,0.12).oneMinus().mul(markings.r.oneMinus()))
    const wear=surface.b.mul(0.6).add(0.29)
    const streetPaint=mix(mix(tar,color('#bd9a65'),kerb.mul(wear)),color('#d5dcce'),hashed.mul(wear))
    const trackStripe=uv().y.sub(0.5).abs().smoothstep(0.009,0.024).oneMinus().mul(uv().x.mul(120).fract().step(0.52))
    const base=kind.lessThan(0.5).select(paint,kind.lessThan(1.5).select(streetPaint,mix(tar,color('#dad8c4'),trackStripe.mul(wear))))
    const eye = cameraPosition.sub(positionWorld).normalize()
    const fresnel = eye.y.abs().oneMinus().pow(1.5)
    const reflection = mirror.rgb.mul(fresnel.mul(0.78).add(0.1)).mul(water.mul(0.87).add(0.13))
        .mul(fine.mul(0.8).add(0.35))
    const roadMaterial = new THREE.MeshBasicNodeMaterial()
    city.roadMaterial=roadMaterial
    const toCar=positionWorld.xz.sub(city.carPosition.xz)
    const along=toCar.dot(city.carHeading), across=toCar.dot(vec2(city.carHeading.y.negate(),city.carHeading.x))
    const height=city.carPosition.y.sub(1.2).max(0)
    const contact=vec2(along.div(2.15),across.div(1.05)).length().smoothstep(0.4,1.22).oneMinus()
        .mul(height.mul(0.65).add(1).reciprocal())
    const beams=along.smoothstep(1,2.5).mul(along.smoothstep(3.2,13).oneMinus())
        .mul(across.abs().sub(0.78).abs().div(along.max(0).mul(0.11).add(0.5)).smoothstep(0.2,1).oneMinus())
    roadMaterial.colorNode = base.add(reflection).mul(contact.mul(-0.76).add(1))
        .add(color('#c9e5e8').mul(beams.mul(water.mul(0.09).add(0.023))))
    const road = new THREE.Mesh(roadClass(new THREE.PlaneGeometry(endX-startX,17.2),0),roadMaterial)
    road.rotation.x=-Math.PI/2
    road.position.set((startX+endX)/2,0.28,avenueZ)
    road.add(mirror.target)
    group.add(road)
    collider(road.position.x,0.12,avenueZ,endX-startX,0.32,17.2)
    buildDistrictStreets(city,roadMaterial,inAvenue)
    const course=city.game.world.scenery.references.items.get('road')[0]
    course.updateWorldMatrix(true,false)
    // Keep the original shadow caster and its daytime render pipeline independent
    // of the reflective surface, including when the rift opens during a driving tick.
    const nightCourse=new THREE.Mesh(roadClass(course.geometry.clone(),2),roadMaterial)
    nightCourse.applyMatrix4(course.matrixWorld)
    group.add(nightCourse)
    city.daytimeCourse=course

    // Pavement bays, inset drainage slots, canopy lighting and overhead traction beams.
    for(const side of [-1,1])
    {
        for(const x of lots)
        {
            const z=avenueZ+side*9.7
            part(concrete,x,0.24,z,14.8,0.48,2.4)
            collider(x,0.24,z,14.8,0.48,2.4)
            for(let k=-6;k<7;k+=2)
                part(charcoal,x+k,0.485,z,0.035,0.01,2.3)
            part(metal,x,0.31,z-side*1.22,14.75,0.21,0.09)
            for(let k=0;k<4;k++) part(charcoal,x-4+k*0.24,0.49,z-side,0.12,0.025,0.31)
        }
        for(let x=-61;x<116;x+=23)
        {
            const z=avenueZ+side*8.8
            part(metal,x,3.45,z,0.17,6.9,0.18)
            part(metal,x,6.89,z-side*1.3,0.24,0.17,2.8)
            part(white,x,6.78,z-side*2.42,0.27,0.055,0.92)
        }
    }
    const railZ=avenueZ-7.5
    for(const side of [-1,1])
    {
        part(metal,road.position.x,8.4,railZ+side*1.2,endX-startX,0.9,0.38)
        part(charcoal,road.position.x,8.95,railZ+side*0.76,endX-startX,0.18,0.15)
    }
    collider(road.position.x,8.53,railZ,endX-startX,1.13,2.8)
    for(let x=-68;x<123;x+=17)
    {
        part(concrete,x,4.12,railZ-1.65,0.64,8.24,0.84)
        collider(x,4.12,railZ-1.65,0.64,8.24,0.84)
        part(metal,x,7.94,railZ,1.05,0.48,4.4)
        for(let k=0;k<6;k++) part(charcoal,x+k*2.8,8.62,railZ,0.31,0.23,2.7)
    }
    const train=new THREE.Mesh(city.kit('train'),city.streetMaterial)
    group.add(train)
    train.position.set(0,9.2,railZ)
    city.trainBody=city.game.objects.add(null,{type:'kinematicPositionBased',position:train.position.clone(),
        colliders:[{shape:'cuboid',category:'floor',position:{x:0,y:0.86,z:0},parameters:[10.7,0.86,1.02]}]}).physical.body
    city.game.ticker.events.on('tick',()=>{
        if(!city.active) return
        train.position.x=26+83*Math.sin(city.game.ticker.elapsedScaled*0.088-0.16)
        city.trainBody.setNextKinematicTranslation(train.position)
    },2)
    // Enclosed pedestrian crossings with visible diagonal steelwork.
    for(const x of [4,62])
    {
        const bridge=new THREE.Mesh(city.kit('bridge',1),city.streetMaterial)
        bridge.position.set(x,12.2,avenueZ)
        bridge.rotation.y=Math.PI/2
        bridge.scale.set(2.9,2.05,1.75)
        group.add(bridge)
        collider(x,12.2,avenueZ,2.8,2.35,29)
        for(let z=-13;z<14;z+=2.7)
        {
            part(ice,x-1.3,11.25,avenueZ+z,0.07,0.06,1.7)
            part(metal,x,13.43,avenueZ+z,2.82,0.16,0.18)
            part(metal,x-1.44,12.2,avenueZ+z,0.13,3.32,0.12,Math.PI*0.29)
        }
    }
    const board=document.createElement('canvas')
    board.width=768
    board.height=192
    const ctx=board.getContext('2d')
    ctx.fillStyle='#123940'
    ctx.fillRect(0,0,768,192)
    ctx.strokeStyle='#bdd0bf'
    ctx.lineWidth=4
    ctx.strokeRect(7,7,754,178)
    ctx.fillStyle='#e2e7d5'
    ctx.font='bold 69px "Microsoft YaHei", sans-serif'
    ctx.fillText('↰  南岸展区',30,93)
    ctx.font='32px sans-serif'
    ctx.fillText('SOUTH BANK  /  EXHIBITS',112,153)
    const boardTexture=new THREE.CanvasTexture(board)
    boardTexture.colorSpace=THREE.SRGBColorSpace
    const boardFace=new THREE.Mesh(new THREE.PlaneGeometry(4.4,1.1),new THREE.MeshBasicMaterial({map:boardTexture}))
    boardFace.position.set(-6.14,6.86,avenueZ+4.2)
    boardFace.rotation.y=-Math.PI/2
    group.add(boardFace)
    part(metal,-6,6.86,avenueZ+4.2,0.24,1.19,4.48)
    // Parked service cars give the frontage a human scale and leave the driving lanes clear.
    for(const [i,x] of [-52,-15,12,42,73,96].entries())
    {
        const side=i%2 ? -1 : 1, z=avenueZ+side*7.54
        city.parkedCars.push({x,z,yaw:side===1?0:Math.PI})
        collider(x,0.82,z,3.82,1.06,1.61)
    }
    // Signal heads and their brackets sit at the two junctions on the avenue.
    for(const x of [-6,77])
    {
        part(metal,x,3.15,avenueZ+8.38,0.18,6.3,0.18)
        part(metal,x,6.25,avenueZ+5.1,0.16,0.17,6.7)
        for(const offset of [2,5.8])
        {
            part(charcoal,x,5.9,avenueZ+offset,0.29,0.94,0.42)
            part(red,x-0.16,6.14,avenueZ+offset,0.045,0.17,0.19)
        }
    }
    const unit = new THREE.BoxGeometry()
    for(const [material,matrices] of batches)
    {
        const mesh=new THREE.InstancedMesh(unit,material,matrices.length)
        matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
        mesh.computeBoundingSphere()
        group.add(mesh)
    }
}
