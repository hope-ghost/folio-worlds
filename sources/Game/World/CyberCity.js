import * as THREE from 'three/webgpu'
import { OBB } from 'three/addons/math/OBB.js'
import { attribute, cameraPosition, color, mix, normalWorld, positionGeometry, positionWorld, screenCoordinate, texture, uniform, vec2, vec3 } from 'three/tsl'
import { alea } from 'seedrandom'
import { cityKit, cityMaterial, nearestStreet } from './CityArchitecture.js'
import { districtAt, districts } from './DistrictBlocks.js'
import { occupiedFootprints, frontageLots } from './DistrictStreets.js'

import { uses } from './CityBlocks.js'
import { avenueArrival, buildBoulevard, inAvenue } from './NightBoulevard.js'
import { loadNightVehicles } from './NightVehicles.js'

export class CyberCity
{
    constructor(game)
    {
        this.game = game
        this.vehicleType = 'hovercar'
        this.cameraMode = 'chase'
        this.riftColor = '#ffb16e'
        this.fogColors = ['#1f1238', '#05060c']
        this.light = { color: '#8f86ff', intensity: 0.4 }
        this.postProcessing = 'night'
        const world = game.world
        const trees = [world.oakTrees, world.birchTrees, world.cherryTrees]
        this.plants = [world.grass.mesh, world.flowers.mesh, world.leaves.mesh, world.bushes.foliage.mesh]
        for(const tree of trees)
            this.plants.push(tree.bodies, tree.leaves.mesh)

        this.buildings = new THREE.Group()
        this.blocks = []
        this.shopLights = []
        this.outerLots = []
        this.parkedCars = []
        this.overpasses = []
        this.swaps = []
        this.carPosition = uniform(new THREE.Vector3())
        this.carHeading = uniform(new THREE.Vector2(1,0))
        this.roadAhead = uniform(new THREE.Vector3())
        this.cameraEye = uniform(new THREE.Vector3())
        this.streetMaterial = cityMaterial()
        this.asphaltTexture = new THREE.TextureLoader().load('cyber/asphalt.webp')
        this.asphaltTexture.wrapS = this.asphaltTexture.wrapT = THREE.RepeatWrapping
        this.asphaltTexture.anisotropy = 8
        this.kits = new Map()
        this.setBuildings(trees.flatMap(tree => tree.references))
        this.setSkyline()
        buildBoulevard(this)
        this.body = this.game.objects.add(null, {type:'fixed', colliders: this.colliders}).physical.body
        this.setStreetProps()
        this.setPavement()
        this.setRain()
        const skyline = new THREE.TextureLoader().load('cyber/night-panorama.webp')
        skyline.colorSpace = THREE.SRGBColorSpace
        skyline.wrapS = THREE.RepeatWrapping
        this.vehicleEnvironment = skyline
        loadNightVehicles(this, skyline)
        game.scene.add(this.buildings)
        this.sightRay = new THREE.Ray()
        this.rayHit = new THREE.Vector3()
        game.ticker.events.on('tick', () => {
            if(this.buildings.visible) this.updateSightline()
        }, 14)
    }

    updateSightline()
    {
        const vehicle = this.game.physicalVehicle
        const eye = this.cameraEye.value.copy(this.game.view.camera.position)
        const car = this.carPosition.value.copy(vehicle.position)
        this.carHeading.value.set(vehicle.forward.x,vehicle.forward.z).normalize()
        this.rain.position.set(Math.floor(car.x/3)*3, 0, Math.floor(car.z/3)*3)
        const ahead = this.roadAhead.value.copy(car).addScaledVector(vehicle.forward, vehicle.goingForward || vehicle.xzSpeed < 1 ? 4 : -4)
        ahead.y = car.y
        const far = eye.distanceTo(car) + 6
        const blocksDrivingView = bounds => {
            if(bounds.distanceToPoint(car) > far) return false
            for(const target of [car, ahead])
            {
                this.sightRay.origin.copy(eye)
                this.sightRay.direction.subVectors(target, eye).normalize()
                const hit = this.sightRay.intersectBox(bounds, this.rayHit)
                if(bounds.containsPoint(eye) || (hit && hit.distanceToSquared(eye) < eye.distanceToSquared(target)))
                    return true
            }
            return false
        }
        const blend = Math.min(1, this.game.ticker.deltaScaled * 5)
        // Faded towers stay faint: their neon strips otherwise stack into a wireframe tangle.
        const faded = 0.08
        for(const {mesh, bounds} of this.blocks)
            this.fadeTo(mesh, blocksDrivingView(bounds) ? faded : 1, blend)
        for(const bridge of this.overpasses)
        {
            const target = bridge.from.userData.opacity.value < 0.9 || bridge.to.userData.opacity.value < 0.9 || blocksDrivingView(bridge.bounds) ? faded : 1
            this.fadeTo(bridge.mesh, target, blend)
        }
    }

    fadeTo(mesh, target, blend)
    {
        const opacity = mesh.userData.opacity
        opacity.value += (target - opacity.value) * blend
        if(target === 1 && opacity.value > 0.995)
            opacity.value = 1

        // Only fading meshes go through the transparent pass. Opaque ones must write depth,
        // otherwise buildings are ordered by their centers and far ones draw over near ones.
        const transparent = opacity.value < 1
        const material = mesh.material
        if(material.transparent !== transparent)
        {
            material.transparent = transparent
            material.depthWrite = !transparent
            material.needsUpdate = true
        }
    }

    kit(type, variant = 0)
    {
        const key = type + variant
        if(!this.kits.has(key)) this.kits.set(key, cityKit(type, variant))
        return this.kits.get(key)
    }

    addBlockColliders(geometry, matrix, scale, rotation)
    {
        for(const {shape, x,y,z, dimensions} of geometry.userData.colliders)
        {
            const parameters = shape === 'cylinder'
                ? [dimensions[0]*scale.y, dimensions[1]*scale.x]
                : [dimensions[0]*scale.x, dimensions[1]*scale.y, dimensions[2]*scale.z]
            this.colliders.push({shape, category:'floor', quaternion:rotation,
                position:new THREE.Vector3(x,y,z).applyMatrix4(matrix), parameters})
        }
    }

    placeHighrise(x,z,yaw,variant,width,height)
    {
        const geometry=this.kit('boulevardTower',variant)
        const mesh=new THREE.Mesh(geometry,this.streetMaterial)
        mesh.position.set(x,0,z)
        mesh.rotation.y=yaw
        mesh.scale.set(width,height,width)
        mesh.updateMatrixWorld()
        this.buildings.add(mesh)
        this.addBlockColliders(geometry,mesh.matrixWorld,mesh.scale,mesh.quaternion)
        this.shopLights.push({position:new THREE.Vector3(0,0,geometry.boundingBox.max.z).applyMatrix4(mesh.matrixWorld),use:variant%uses.length})
    }

    setBuildings(references)
    {
        this.colliders = []
        const entrances = [...this.game.respawns.items.values()].map(spawn => spawn.position)
        for(const point of this.game.interactivePoints.items)
            entrances.push(new THREE.Vector3(point.position.x, 0, point.position.y))
        for(const gate of this.game.world.areas.circuit.checkpoints.items)
            entrances.push(gate.respawnPosition)
        this.entrances=entrances
        const protectedLots=occupiedFootprints(this.game.world.scenery.references.items.get('road')[0])
        for(const area of Object.values(this.game.world.areas))
            for(const item of area.objects?.items ?? [])
            {
                const root=item.visual?.object3D
                if(!root) continue
                const bounds=new THREE.Box3().setFromObject(root)
                if(bounds.isEmpty()) continue
                // Long compound meshes (especially the circuit rails) enclose whole
                // districts in their bounding box. Reserve only their occupied cells.
                if(bounds.max.x-bounds.min.x>24 || bounds.max.z-bounds.min.z>24)
                    protectedLots.push(...occupiedFootprints(root))
                else protectedLots.push(bounds)
            }
        this.protectedLots=protectedLots
        const random = new alea('city-tenants')
        const occupied = []
        const counts = uses.map(() => 0)
        const districtCounts=districts.map(()=>0)
        const originalSites=references.map(ref=>new THREE.Vector3().setFromMatrixPosition(ref.matrix))
        this.coreBounds=new THREE.Box3().setFromPoints(originalSites.concat(entrances))
        const sites=frontageLots().concat(originalSites)
        for(let x=this.coreBounds.min.x-6;x<this.coreBounds.max.x+8;x+=9.6)
            for(let z=this.coreBounds.min.z-4;z<this.coreBounds.max.z+8;z+=9.6)
                sites.push(new THREE.Vector3(x+(random()-0.5)*2.8,0,z+(random()-0.5)*2.8))
        for(const base of sites)
        {
            const distance = Math.min(...entrances.map(p => Math.hypot(base.x-p.x, base.z-p.z)))
            const street = nearestStreet(base.x,base.z)
            if(distance < 5.4 || street.distance < 5.2 || inAvenue(base.x,base.z)) continue

            const region=districtAt(base.x,base.z)
            const preferred=districts[region].uses
            const nearby = this.blocks.filter(block => block.mesh.position.distanceTo(base) < 21)
            const scores = uses.map((use,i) => (preferred.includes(i)?0:1.35) + nearby.filter(b => b.use === i).length*1.5 + random())
            const sequence=districtCounts[region]
            const landmark=sequence%3===0
            const use = landmark?preferred[0]:scores.indexOf(Math.min(...scores))
            const tenant = use + (counts[use] % uses[use].names.length)*uses.length
            const tower=!landmark && (sequence%3===1 || street.distance>14) && distance>9 && street.distance>7.2
            const geometry = landmark ? this.kit('district',region+(Math.floor(sequence/3)%5)*districts.length)
                : this.kit(tower?'highrise':'building',tenant)
            const box = geometry.boundingBox
            const radius = Math.hypot(Math.max(-box.min.x,box.max.x),Math.max(-box.min.z,box.max.z))
            const maxScale = Math.min(1,(distance-2.9)/radius,(street.distance-3.35)/radius)
            if(maxScale < 0.53) continue
            const mesh = new THREE.Mesh(geometry,this.streetMaterial)
            mesh.rotation.y = street.angle
            mesh.position.copy(base)
            const rise=0.94+random()*0.19
            let footprint=null
            for(const scale of [maxScale,maxScale*0.80])
            {
                if(scale<0.53) break
                mesh.scale.set(scale,Math.sqrt(scale)*rise,scale)
                mesh.updateMatrixWorld()
                const candidate=new OBB().fromBox3(box).applyMatrix4(mesh.matrixWorld)
                box.getCenter(candidate.center).applyMatrix4(mesh.matrixWorld)
                candidate.halfSize.x+=0.4
                candidate.halfSize.z+=0.4
                if(!occupied.some(other=>candidate.intersectsOBB(other)) &&
                    !protectedLots.some(other=>candidate.intersectsBox3(other)))
                {
                    footprint=candidate
                    break
                }
            }
            if(!footprint) continue
            occupied.push(footprint)
            const bounds = box.clone().applyMatrix4(mesh.matrixWorld)
            counts[use]++
            districtCounts[region]++
            const fade = uniform(1)
            mesh.material = this.streetMaterial.clone()
            mesh.material.opacityNode = fade
            mesh.material.colorNode = this.streetMaterial.colorNode.mul(fade)
            mesh.userData.opacity = fade
            mesh.name = landmark ? districts[region].name : uses[use].names[Math.floor(tenant/uses.length)]
            this.buildings.add(mesh)
            this.blocks.push({mesh, use, region, bounds:bounds.clone().expandByScalar(1.3)})
            this.shopLights.push({position:new THREE.Vector3(0,0,box.max.z).applyMatrix4(mesh.matrixWorld), use})
            this.addBlockColliders(geometry,mesh.matrixWorld,mesh.scale,mesh.quaternion)
        }
        // Short, elevated pedestrian links only between neighbouring blocks.
        const connected = new Set()
        for(const [index, tower] of this.blocks.entries())
        {
            if(connected.has(tower) || tower.bounds.max.y < 10) continue
            let neighbour = null, span = 17
            for(const other of this.blocks.slice(index + 1))
            {
                const distance = other.mesh.position.distanceTo(tower.mesh.position)
                if(other.bounds.max.y >= 10 && !connected.has(other) && distance > 7.5 && distance < span)
                {
                    neighbour = other
                    span = distance
                }
            }
            if(!neighbour) continue
            const from = tower.mesh, to = neighbour.mesh
            const fade = uniform(1)
            const material = this.streetMaterial.clone()
            material.opacityNode = fade
            material.colorNode = this.streetMaterial.colorNode.mul(fade)
            const mesh = new THREE.Mesh(this.kit('bridge', index % 4), material)
            mesh.userData.opacity = fade
            mesh.position.lerpVectors(from.position,to.position,0.5)
            mesh.position.y += 6.3 + index % 3
            mesh.rotation.y = Math.atan2(from.position.z-to.position.z,to.position.x-from.position.x)
            mesh.scale.x = span / 10
            this.buildings.add(mesh)
            connected.add(neighbour)
            connected.add(tower)
            this.colliders.push({shape:'cuboid',category:'floor',position:mesh.position,quaternion:mesh.quaternion,parameters:[span/2,0.59,0.79]})
            mesh.updateMatrixWorld()
            const bounds = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld).expandByScalar(2)
            this.overpasses.push({mesh,from,to,bounds})
        }
    }

    // Screen-door mask for buildings standing between the camera and the car.
    seeThrough()
    {
        const eye = this.cameraEye, segment = this.carPosition.sub(eye)
        const t = positionWorld.sub(eye).dot(segment).div(segment.dot(segment)).clamp(0, 1)
        const distance = positionWorld.sub(eye.add(segment.mul(t))).length()
        const blocking = distance.lessThan(4.5).and(t.lessThan(0.96))
        const dot = screenCoordinate.x.floor().mod(2).equal(0).and(screenCoordinate.y.floor().mod(2).equal(0))
        return blocking.not().or(dot)
    }

    // An outer district so the city keeps going instead of ending in black void.
    setSkyline()
    {
        const core = this.coreBounds
        const inner = core.clone().expandByScalar(8)
        const outer = core.clone().expandByScalar(130)
        const random = new alea('outer-district')
        const spacing = 17
        this.outerGrid = { inner, spacing, x:outer.min.x, z:outer.min.z, endX:outer.max.x,endZ:outer.max.z }
        const placements = new Map()
        // Exhibits near the core edge stay reachable.
        const entrances = [...this.game.respawns.items.values()].map(spawn => [spawn.position.x, spawn.position.z])
        for(const point of this.game.interactivePoints.items)
            entrances.push([point.position.x, point.position.y])
        for(let x = outer.min.x; x <= outer.max.x; x += spacing)
        {
            for(let z = outer.min.z; z <= outer.max.z; z += spacing)
            {
                if(x > inner.min.x && x < inner.max.x && z > inner.min.z && z < inner.max.z) continue
                if(inAvenue(x,z)) continue
                if(entrances.some(([ex, ez]) => Math.hypot(x - ex, z - ez) < 14)) continue
                if(nearestStreet(x,z).distance<10) continue
                if(this.protectedLots.some(b=>x>b.min.x-6 && x<b.max.x+6 && z>b.min.z-6 && z<b.max.z+6)) continue
                if(random() < 0.18) continue
                const region=districtAt(x,z), palette=districts[region].uses
                const use=random()<0.78 ? palette[Math.floor(random()*palette.length)] : Math.floor(random()*uses.length)
                const tenant = use + Math.floor(random()*uses[use].names.length)*uses.length
                const type=use===palette[0] && random()<0.74 ? 'district' : [0,1,6].includes(use)?'highrise':'building'
                const variant=type==='district' ? region+districts.length*(1+Math.floor(random()*4)) : tenant
                const geometry=this.kit(type,variant)
                if(!placements.has(geometry)) placements.set(geometry,[])
                placements.get(geometry).push({
                    x,z,use,
                    scale: (type==='highrise'?0.68:type==='district'?0.82:1)*(0.85+random()*0.17),
                    height: 0.8 + random() * 0.9,
                    turn: Math.floor(random()*4)*Math.PI/2
                })
            }
        }
        const material = this.streetMaterial.clone()
        material.maskNode = this.seeThrough()
        const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3()
        for(const [geometry, items] of placements)
        {
            if(!items.length) continue
            const mesh = new THREE.InstancedMesh(geometry, material, items.length)
            for(const [index, item] of items.entries())
            {
                position.set(item.x, 0.19, item.z)
                rotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, item.turn)
                scale.set(item.scale, item.height, item.scale)
                mesh.setMatrixAt(index, matrix.compose(position, rotation, scale))
                this.outerLots.push({...item,index:this.outerLots.length})
                this.shopLights.push({position:new THREE.Vector3(0,0,mesh.geometry.boundingBox.max.z).applyMatrix4(matrix), use:item.use})
                this.addBlockColliders(mesh.geometry,matrix,scale,rotation.clone())
            }
            mesh.instanceMatrix.needsUpdate = true
            mesh.computeBoundingSphere()
            this.buildings.add(mesh)
        }
    }

    setStreetProps()
    {
        const world = this.game.world
        const palette = this.game.materials.getFromName('palette')
        const cladding = new THREE.MeshBasicNodeMaterial()
        const panels = positionWorld.y.mul(3.2).fract().smoothstep(0,0.08)
        const sheen = normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs().oneMinus().pow(2)
        cladding.colorNode = mix(color('#0b1017'), color('#262f3b'), panels.mul(0.5).add(normalWorld.y.abs().mul(0.35))).add(color('#5a6cff').mul(sheen.mul(0.5)))
        cladding.maskNode = this.streetMaterial.maskNode
        const hidden = new THREE.MeshBasicMaterial({visible:false})
        const replace = (mesh, material, geometry) => {
            this.swaps.push({mesh, material, geometry})
        }
        const fit = (mesh, type, variant) => {
            const original = mesh.geometry
            original.computeBoundingBox()
            const bounds = original.boundingBox
            const rotation = mesh.quaternion.clone()
            const upright = new THREE.Euler().setFromQuaternion(rotation, 'YXZ')
            // Some exported props have a pitched or rolled local basis (e.g. the map kiosk).
            // Fit the new cabinet in a level frame, then transform it back into the mesh.
            upright.x = upright.z = 0
            const correction = new THREE.Quaternion().setFromEuler(upright).invert().multiply(rotation)
            const corrected = bounds.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(correction))
            const size = corrected.getSize(new THREE.Vector3())
            if(Math.min(size.x,size.y,size.z) < 0.015) { replace(mesh, cladding); return }
            const kit = this.kit(type, variant)
            const kitSize = kit.boundingBox.getSize(new THREE.Vector3())
            const center = corrected.getCenter(new THREE.Vector3())
            const geometry = kit.clone()
            geometry.scale(size.x/kitSize.x, size.y/kitSize.y, size.z/kitSize.z)
            geometry.translate(center.x, corrected.min.y, center.z)
            geometry.applyQuaternion(correction.invert())
            replace(mesh, this.streetMaterial, geometry)
        }
        let index = 0
        for(const area of Object.values(world.areas))
        {
            if(!Array.isArray(area.objects?.items)) continue
            for(const object of area.objects.items)
            {
                const root = object.visual?.object3D
                if(!root) continue
                root.traverse(mesh => {
                    if(!mesh.isMesh) return
                    const name = root.name
                    if(/refBonfire(Burn|Hashes)|refGear|refChain|refWood|refCandleFlame|refCarpet|^carpet/.test(name) || /refCandleFlame/.test(mesh.name))
                        replace(mesh, hidden)
                    else if(area === world.areas.landing && name === '009')
                        fit(mesh, 'kiosk', 2)
                    else if(/refLetters|refAirDancers|refOven|refAnvil|blackBoard|cauldron|grinder|blower|gizmo|^phone|^gamepad|quench|sideTable|mainTable|^stool|^couch|^bar\d|^table/.test(name) && mesh.material === palette)
                        fit(mesh, /refLetters|couch|Table|table/.test(name) ? 'barrier' : 'terminal', index++ % 4)
                    else if(mesh.material === palette)
                        replace(mesh, cladding)
                })
            }
        }
        for(const object of this.game.objects.list.values())
        {
            const mesh = object.visual?.object3D
            if(mesh?.isMesh && /basaltRocks/.test(mesh.name))
                fit(mesh, 'terminal', index++ % 4)
            if(mesh?.isMesh && /^bridge\d*$/.test(mesh.name))
                replace(mesh, this.streetMaterial, this.kit('roadBridge'))
            if(mesh?.isMesh && mesh.name === 'slabes')
                replace(mesh, hidden)
        }
        for(const [group, type] of [[world.poleLights,'lamp'],[world.lanterns,'lamp'],[world.benches,'barrier'],[world.fences,'barrier'],[world.explosiveCrates,'terminal'],[world.bricks,'barrier']])
        {
            const meshes = group.instancedGroup.meshes
            // The instance matrices include each source part's local transform. Express the
            // replacement in the first part's space so it still follows moving rigid bodies.
            group.instancedGroup.group.updateMatrixWorld(true)
            const bounds = new THREE.Box3().setFromObject(group.instancedGroup.group)
            const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3())
            const kit = this.kit(type), kitSize = kit.boundingBox.getSize(new THREE.Vector3())
            const geometry = kit.clone()
            geometry.scale(size.x/kitSize.x, size.y/kitSize.y, size.z/kitSize.z)
            geometry.translate(center.x, bounds.min.y, center.z)
            geometry.applyMatrix4(meshes[0].localMatrix.clone().invert())
            replace(meshes[0].instance, this.streetMaterial, geometry)
            for(const part of meshes.slice(1)) replace(part.instance, hidden)
        }

        // Anything else still wearing the daytime palette (fans, cookies, pins, loose props)
        // gets dark cladding. Flat ground decals and the player's own car are left alone.
        const swapped = new Set(this.swaps.map(swap => swap.mesh))
        const skip = new Set()
        world.visualVehicle.parts.chassis.traverse(object => skip.add(object))
        const bounds = new THREE.Box3(), size = new THREE.Vector3()
        this.game.scene.traverse(mesh => {
            if(!mesh.isMesh || mesh.material !== palette || swapped.has(mesh) || skip.has(mesh)) return
            if(bounds.setFromObject(mesh).getSize(size).y < 0.05) return
            replace(mesh, cladding)
        })
    }

    setPavement()
    {
        const game = this.game
        const floor = game.world.floor.mesh
        // Bake the shopfront light once, anchored to its actual entrance. Both water
        // and road can sample it without rendering the scene into its own reflection.
        const lightCanvas = document.createElement('canvas')
        lightCanvas.width = lightCanvas.height = 1024
        const ctx = lightCanvas.getContext('2d')
        const bounds = new THREE.Box3().setFromPoints(this.shopLights.map(light => light.position)).expandByScalar(10)
        const size = bounds.getSize(new THREE.Vector3())
        ctx.fillStyle = '#000'
        ctx.fillRect(0,0,1024,1024)
        ctx.scale(1024/size.x,1024/size.z)
        ctx.translate(-bounds.min.x,-bounds.min.z)
        ctx.globalCompositeOperation = 'lighter'
        for(const {position:{x,z}, use, tint} of this.shopLights)
        {
            const glow = ctx.createRadialGradient(x,z,0,x,z,7)
            const hue=tint ?? uses[use].color
            glow.addColorStop(0,hue)
            glow.addColorStop(1,hue+'00')
            ctx.fillStyle = glow
            ctx.fillRect(x-7,z-7,14,14)
        }
        const lightMap = new THREE.CanvasTexture(lightCanvas)
        lightMap.colorSpace = THREE.SRGBColorSpace
        lightMap.flipY = false
        const lightUV = positionWorld.xz.sub(vec2(bounds.min.x,bounds.min.z)).div(vec2(size.x,size.z))
        const spill = texture(lightMap,lightUV).rgb
        const wet = texture(game.noises.perlin, positionWorld.xz.mul(0.21)).r
        const ripple = texture(game.noises.perlin, positionWorld.xz.mul(vec2(0.72,1.8))).rg
        const grain = texture(this.asphaltTexture,positionWorld.xz.mul(0.19))
        const eye = cameraPosition.sub(positionWorld).normalize()
        const reflectedUV = lightUV.sub(eye.xz.mul(4.8).div(vec2(size.x,size.z)))
        const reflected = texture(lightMap,reflectedUV).rgb.mul(wet.smoothstep(0.32,0.76).mul(0.88).add(0.12))
        const streetLight=reflected.mul(grain.b.mul(0.48).add(0.07)).add(spill.mul(0.08))
        this.roadMaterial.colorNode=this.roadMaterial.colorNode.add(attribute('streetSurface','float').greaterThan(0.5).select(streetLight,vec3(0)))
        const row = positionWorld.z.div(1.05)
        const slabs = vec2(positionWorld.x.div(1.6).add(row.floor().mul(0.5)),row).fract()
        const seam = slabs.min(slabs.oneMinus())
        const paving = mix(color('#303842'),color('#53616c'),seam.x.min(seam.y).smoothstep(0.008,0.045))
            .mul(grain.b.mul(0.3).add(0.7))
        const relative = positionWorld.xz.sub(this.carPosition.xz)
        const along = relative.dot(this.carHeading)
        const across = relative.dot(vec2(this.carHeading.y.negate(),this.carHeading.x))
        const footprint = vec2(along.div(1.9),across.div(1.05)).length().smoothstep(0.45,1.3).oneMinus()
        const underglow = across.abs().sub(0.78).abs().smoothstep(0.03,0.48).oneMinus()
            .mul(along.abs().smoothstep(0.7,1.4).oneMinus())
        const beam = along.smoothstep(0.9,2.3).mul(along.smoothstep(3,10).oneMinus())
            .mul(across.abs().div(along.max(0).mul(0.26).add(0.85)).smoothstep(0.3,1).oneMinus())
        const illumination = reflected.mul(grain.b.mul(0.36).add(0.28)).add(color('#dceef4').mul(beam.mul(0.22)))
            .add(color('#00d5ea').mul(underglow.mul(0.32)))
        const shade = footprint.mul(-0.38).add(1)
        const material = new THREE.MeshBasicNodeMaterial()
        material.positionNode = floor.material.positionNode
        material.colorNode = paving.mul(shade).add(illumination)
        this.swaps.push({mesh:floor, material})

        // The white water plane shows through the floor's river cut-outs and turned lavender
        // under the city light. Make it a black canal that mirrors the neon instead.
        const water = game.world.waterSurface.mesh
        const canal = new THREE.MeshBasicNodeMaterial()
        canal.colorNode = mix(color('#102332'),color('#214455'),ripple.r)
            .add(spill.mul(wet.smoothstep(0.24,0.76).mul(0.65)))
        this.swaps.push({mesh:water, material:canal})
    }

    setRain()
    {
        const positions = []
        for(let i=0; i<360; i++)
        {
            const x = (i*197 % 367)/367 * 30 - 15
            const z = (i*173 % 373)/373 * 30 - 15
            const y = (i*157 % 379)/379 * 13
            positions.push(x,y,z, x+0.05,y-0.32,z+0.025)
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
        const rain = new THREE.LineBasicNodeMaterial({color:'#a5bdc9',transparent:true,opacity:0.18,depthWrite:false})
        const offset = this.game.ticker.elapsedScaledUniform.mul(5).mod(13)
        // Wrap each complete streak as one unit, including when it crosses the ground.
        const base = new Float32Array(positions.length/3)
        for(let i=0;i<base.length;i+=2) base[i]=base[i+1]=positions[i*3+1]
        geometry.setAttribute('rainHeight', new THREE.BufferAttribute(base,1))
        const y = attribute('rainHeight','float')
        rain.positionNode = vec3(positionGeometry.x, y.sub(offset).add(13).mod(13).add(positionGeometry.y.sub(y)),positionGeometry.z)
        this.rain = new THREE.LineSegments(geometry,rain)
        this.rain.frustumCulled = false
        this.buildings.add(this.rain)
    }

    enter(directEntry)
    {
        this.setActive(true)
        const vehicle = this.game.physicalVehicle
        const landing = this.game.respawns.getByName('landing').position
        const waterLevel = this.game.water.surfaceElevation
        const inWater = vehicle.position.y <= waterLevel || vehicle.wheels.items.some(
            wheel => wheel.inContact && wheel.contactPoint?.y <= waterLevel
        )
        if(directEntry || inWater || vehicle.position.distanceTo(landing) < 19)
        {
            this.returnPoint = { position: vehicle.position.clone(), yaw: Math.atan2(-vehicle.forward.z, vehicle.forward.x) }
            vehicle.moveTo(avenueArrival, 0)
        }
    }

    leave()
    {
        this.setActive(false)
        const vehicle = this.game.physicalVehicle
        if(this.returnPoint && inAvenue(vehicle.position.x, vehicle.position.z))
            vehicle.moveTo(this.returnPoint.position, this.returnPoint.yaw)
        this.returnPoint = null
    }

    setActive(active)
    {
        // A repeated call would overwrite the saved daytime camera and bloom values.
        if(this.active === active) return
        this.active = active
        if(active)
        {
            this.courseWasVisible = this.daytimeCourse.visible
            this.plantVisibility = this.plants.map(plant => plant.visible)
            for(const swap of this.swaps)
            {
                swap.originalMaterial = swap.mesh.material
                if(swap.geometry) swap.originalGeometry = swap.mesh.geometry
            }
            this.treeStates = new Map()
            for(const tree of [this.game.world.oakTrees, this.game.world.birchTrees, this.game.world.cherryTrees])
                for(const body of tree.physicalBodies)
                    this.treeStates.set(body, body.isEnabled())
        }
        this.daytimeCourse.visible = active ? false : this.courseWasVisible
        for(const swap of this.swaps)
        {
            swap.mesh.material = active ? swap.material : swap.originalMaterial
            if(swap.geometry) swap.mesh.geometry = active ? swap.geometry : swap.originalGeometry
        }
        this.buildings.visible = active
        const view = this.game.view
        const bloom = this.game.rendering.bloomPass
        if(active)
        {
            this.daytimeFocus = view.focusPoint.isTracking ? null : view.focusPoint.position.clone()
            view.focusPoint.isTracking = true
            this.originalFov = view.camera.fov
            this.originalDefaultFov = view.defaultCamera.fov
            this.originalBloom = { threshold: bloom.threshold.value, strength: bloom.strength.value, radius: bloom.radius.value }
        }
        else
        {
            view.focusPoint.isTracking = !this.daytimeFocus
            if(this.daytimeFocus) view.focusPoint.position.copy(this.daytimeFocus)
        }
        // Neon needs a wide halo; the daytime world keeps its subtle bloom.
        bloom.threshold.value = active ? 0.62 : this.originalBloom.threshold
        bloom.strength.value = active ? 0.48 : this.originalBloom.strength
        bloom.radius.value = active ? 0.55 : this.originalBloom.radius
        view.camera.fov = active ? 64 : this.originalFov
        view.defaultCamera.fov = active ? 64 : this.originalDefaultFov
        view.camera.updateProjectionMatrix()
        view.defaultCamera.updateProjectionMatrix()
        this.body.setEnabled(active)
        this.trainBody.setEnabled(active)
        for(const body of this.trafficBodies ?? []) body.setEnabled(active)
        // Trees are hidden in the city, so their trunks must not block the hovercar
        for(const [body, enabled] of this.treeStates)
            body.setEnabled(active ? false : enabled)
        this.plants.forEach((plant, i) => { plant.visible = active ? false : this.plantVisibility[i] })
    }
}
