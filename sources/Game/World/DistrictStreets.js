import * as THREE from 'three/webgpu'
import { cameraPosition, color, mix, normalWorld, positionWorld, texture, vec2 } from 'three/tsl'
import { routes, nearestStreet } from './CityArchitecture.js'
import { districtAt, districts } from './DistrictBlocks.js'

// Measure the original course in world space so infill never clips its bends.
export function occupiedFootprints(root)
{
    root.updateWorldMatrix(true,true)
    const cells=new Map(), size=2
    const triangle=new THREE.Triangle(), bounds=new THREE.Box3(), cell=new THREE.Box3()
    root.traverse(mesh=>{
        if(!mesh.isMesh) return
        const geometry=mesh.geometry, positions=geometry.attributes.position, index=geometry.index
        const corners=[triangle.a,triangle.b,triangle.c]
        for(let i=0;i<(index?.count ?? positions.count);i+=3)
        {
            corners.forEach((p,j)=>p.fromBufferAttribute(positions,index?index.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld))
            bounds.setFromPoints(corners)
            for(let x=Math.floor(bounds.min.x/size);x<=Math.floor(bounds.max.x/size);x++)
                for(let z=Math.floor(bounds.min.z/size);z<=Math.floor(bounds.max.z/size);z++)
                {
                    const key=x+','+z
                    if(cells.has(key)) continue
                    cell.min.set(x*size,-5,z*size)
                    cell.max.set((x+1)*size,25,(z+1)*size)
                    if(cell.intersectsTriangle(triangle)) cells.set(key,cell.clone())
                }
        }
    })
    return [...cells.values()]
}

export function frontageLots()
{
    const lots=[]
    for(const route of routes)
    {
        for(let i=1;i<route.length;i++)
        {
            const [ax,az]=route[i-1], [bx,bz]=route[i]
            const length=Math.hypot(bx-ax,bz-az), dx=(bx-ax)/length, dz=(bz-az)/length
            const count=Math.max(1,Math.floor(length/11))
            for(let j=0;j<count;j++)
            {
                const t=(j+0.5)/count
                for(const side of [-1,1])
                    lots.push(new THREE.Vector3(ax+(bx-ax)*t-dz*side*9.6,0,az+(bz-az)*t+dx*side*9.6))
            }
        }
    }
    return lots
}

export function roadClass(geometry,kind)
{
    geometry.setAttribute('streetSurface',new THREE.Float32BufferAttribute(
        new Float32Array(geometry.attributes.position.count).fill(kind),1))
    return geometry
}

export function buildDistrictStreets(city,material,inAvenue)
{
    const positions=[],indices=[]
    const signs=[],lamps=[],quays=[],walks=[],railings=[]
    const pose=new THREE.Object3D()
    const verge=3.34
    const terrain=city.game.world.floor.geometry.attributes.position
    const cells=Math.round(Math.sqrt(terrain.count)), extent=city.game.terrain.size
    const elevations=new Float32Array(cells*cells)
    const cellIndex=v=>THREE.MathUtils.clamp(Math.round((v/extent+0.5)*(cells-1)),0,cells-1)
    for(let i=0;i<terrain.count;i++)
        elevations[cellIndex(terrain.getX(i))+cells*cellIndex(terrain.getZ(i))]=terrain.getY(i)
    const overCanal=(x,z)=>elevations[cellIndex(x)+cells*cellIndex(z)]<city.game.water.surfaceElevation
    function strip(points,halfWidth)
    {
        const first=positions.length/3
        for(const [i,[x,z]] of points.entries())
        {
            const prev=points[Math.max(i-1,0)], next=points[Math.min(i+1,points.length-1)]
            const a=new THREE.Vector2(x-prev[0],z-prev[1]).normalize()
            const b=new THREE.Vector2(next[0]-x,next[1]-z).normalize()
            const bisector=a.clone().add(b).normalize()
            const radius=halfWidth/Math.max(0.6,bisector.dot(i===0?b:a))
            const nx=-bisector.y*radius,nz=bisector.x*radius
            positions.push(x+nx,0.13,z+nz,x-nx,0.13,z-nz)
            if(i>0)
            {
                const k=first+i*2
                indices.push(k-2,k,k-1,k-1,k,k+1)
            }
        }
    }
    // One batch per fixture type. Keep intersections and exhibit forecourts open.
    const open=(x,z,r)=>city.entrances.every(p=>Math.hypot(p.x-x,p.z-z)>r) &&
        !city.protectedLots.some(b=>x>b.min.x-r && x<b.max.x+r && z>b.min.z-r && z<b.max.z+r)
    const lampAt=(x,z,angle,use)=>{
        pose.position.set(x,0.13,z)
        pose.rotation.set(0,angle,0)
        pose.scale.set(1,1,1)
        pose.updateMatrix()
        lamps.push(pose.matrix.clone())
        city.shopLights.push({position:new THREE.Vector3(x,0,z),use,tint:districts[districtAt(x,z)].color})
    }
    for(const [index,route] of routes.entries())
    {
        strip(route,verge)
        let station=6
        for(let i=1;i<route.length;i++)
        {
            const [ax,az]=route[i-1],[bx,bz]=route[i]
            const length=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/length,dz=(bz-az)/length
            const bays=Math.max(1,Math.round(length/3.1)), span=length/bays
            const yaw=Math.atan2(-dz,dx)
            for(let j=0;j<bays;j++)
            {
                const t=(j+0.5)/bays
                for(const side of [-1,1])
                {
                    const x=ax+(bx-ax)*t-dz*side*4.04,z=az+(bz-az)*t+dx*side*4.04
                    if(z>90 || nearestStreet(x,z).distance<3.8 || !open(x,z,0.65)) continue
                    pose.position.set(x,0,z)
                    pose.rotation.set(0,yaw,0)
                    pose.scale.set(span/3,1,1)
                    pose.updateMatrix()
                    walks.push(pose.matrix.clone())
                    city.colliders.push({shape:'cuboid',category:'floor',position:{x,y:-0.61,z},quaternion:pose.quaternion.clone(),parameters:[span/2,0.85,0.71]})
                    if(overCanal(x,z))
                    {
                        pose.position.x-=dz*side*0.6
                        pose.position.z+=dx*side*0.6
                        pose.updateMatrix()
                        railings.push(pose.matrix.clone())
                        city.colliders.push({shape:'cuboid',category:'floor',position:{x:pose.position.x,y:0.67,z:pose.position.z},quaternion:pose.quaternion.clone(),parameters:[span*0.49,0.43,0.08]})
                    }
                }
            }
            while(station<length)
            {
                const x=ax+station*dx,z=az+station*dz,side=(i+index)%2?1:-1
                const lx=x-dz*side*(verge+0.42),lz=z+dx*side*(verge+0.42)
                const region=districtAt(x,z)
                if(lz<88 && nearestStreet(lx,lz).distance>3.45 && open(lx,lz,1))
                {
                    const angle=Math.atan2(dz*side,-dx*side)
                    lampAt(lx,lz,angle,districts[region].uses[0])
                    if(i%3===1)
                    {
                        pose.position.set(lx,0.13,lz)
                        pose.rotation.y=Math.atan2(-dx,-dz)
                        pose.updateMatrix()
                        signs.push({matrix:pose.matrix.clone(),region})
                    }
                }
                station+=13
            }
            station-=length
        }
    }
    // Render the same 17 m street grid that locates the outer blocks. Break it at the
    // original city and boulevard boundaries; the district feeders continue through them.
    const {inner,spacing,x:startX,z:startZ,endX,endZ}=city.outerGrid
    for(const vertical of [false,true])
    {
        const across=vertical?startX:startZ,along=vertical?startZ:startX
        const farAcross=vertical?endX:endZ,farAlong=vertical?endZ:endX
        for(let line=across-spacing/2;line<=farAcross;line+=spacing)
        {
            let run=null
            const point=s=>vertical?[line,s]:[s,line]
            for(let s=along-spacing/2;s<=farAlong+spacing;s+=spacing)
            {
                const [x,z]=point(s+spacing/2)
                const valid=s<farAlong && !(x>inner.min.x && x<inner.max.x && z>inner.min.z && z<inner.max.z) &&
                    !inAvenue(x,z)
                if(valid && run===null) run=s
                if(!valid && run!==null) { strip([point(run),point(s)],3.02); run=null }
            }
        }
    }
    for(const lot of city.outerLots)
    {
        pose.position.set(lot.x,0,lot.z)
        pose.rotation.set(0,0,0)
        pose.scale.set(1,1,1)
        pose.updateMatrix()
        quays.push(pose.matrix.clone())
        city.colliders.push({shape:'cuboid',category:'floor',position:{x:lot.x,y:-0.65,z:lot.z},parameters:[5.55,0.84,5.55]})
        if(lot.index%3===0)
            lampAt(lot.x-4.96,lot.z+4.93,Math.PI*0.75,lot.use)
    }
    // Service bays are part of the lot. Keep the parked car and its support clear
    // of the nearest lane, neighbour, interaction point and original racing course.
    const parkedBounds=[]
    for(const [index,{mesh,use}] of city.blocks.entries())
    {
        const bounds=mesh.geometry.boundingBox,size=bounds.getSize(new THREE.Vector3()).multiply(mesh.scale)
        const center=bounds.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)
        pose.position.set(center.x,0,center.z)
        pose.rotation.copy(mesh.rotation)
        pose.scale.set((size.x+0.35)/11.1,1,(size.z+0.35)/11.1)
        pose.updateMatrix()
        quays.push(pose.matrix.clone())
        city.colliders.push({shape:'cuboid',category:'floor',position:{x:center.x,y:-0.66,z:center.z},
            quaternion:pose.quaternion.clone(),parameters:[(size.x+0.35)/2,0.85,(size.z+0.35)/2]})
        // Carry the entrance paving across the gap between the plinth and the
        // footway. Existing race lanes and exhibit forecourts already have a deck.
        const front=new THREE.Vector3(0,0,bounds.max.z).applyMatrix4(mesh.matrixWorld)
        const depth=nearestStreet(mesh.position.x,mesh.position.z).distance-bounds.max.z*mesh.scale.z-verge
        const width=[2,4,7].includes(use) ? 3.7 : 2.4
        const sections=Math.ceil(depth/3)
        const dx=Math.sin(mesh.rotation.y), dz=Math.cos(mesh.rotation.y)
        for(let n=0;n<sections;n++)
        {
            const length=depth/sections, offset=(n+0.5)*length
            const x=front.x+dx*offset,z=front.z+dz*offset
            if(!open(x,z,width/2) || nearestStreet(x,z).distance<verge) continue
            if(city.blocks.some(b=>b.mesh!==mesh && x>b.bounds.min.x && x<b.bounds.max.x && z>b.bounds.min.z && z<b.bounds.max.z)) continue
            pose.position.set(x,0,z)
            pose.scale.set(width/11.1,1,length/11.1)
            pose.updateMatrix()
            quays.push(pose.matrix.clone())
            city.colliders.push({shape:'cuboid',category:'floor',position:{x,y:-0.66,z},quaternion:pose.quaternion.clone(),parameters:[width/2,0.85,length/2]})
        }
        if(index%4!==1) continue
        const pos=front.clone()
        const alongFront=(index%8===1 ? 1 : -1)*(width/2+2.42)
        pos.x+=dx*1.42+dz*alongFront
        pos.z+=dz*1.42-dx*alongFront
        const bay=new THREE.Box3().setFromCenterAndSize(pos,new THREE.Vector3(4.4,3,4.4))
        if(!open(pos.x,pos.z,2) || nearestStreet(pos.x,pos.z).distance<5.65 ||
            parkedBounds.some(b=>b.intersectsBox(bay)) ||
            city.blocks.some(b=>b.mesh!==mesh && b.bounds.intersectsBox(bay))) continue
        parkedBounds.push(bay)
        city.parkedCars.push({x:pos.x,z:pos.z,y:0.24,yaw:mesh.rotation.y})
        pose.position.set(pos.x,0,pos.z)
        pose.scale.set(4.45/11.1,1,2.6/11.1)
        pose.updateMatrix()
        quays.push(pose.matrix.clone())
        city.colliders.push({shape:'cuboid',category:'floor',position:{x:pos.x,y:0.16,z:pos.z},quaternion:pose.quaternion.clone(),parameters:[2.22,0.09,1.3]})
        city.colliders.push({shape:'cuboid',category:'floor',position:{x:pos.x,y:0.77,z:pos.z},quaternion:pose.quaternion.clone(),parameters:[1.91,0.53,0.82]})
    }
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(positions.length/3*2),2))
    city.buildings.add(new THREE.Mesh(roadClass(geometry,1),material))
    city.colliders.push({shape:'trimesh',category:'floor',parameters:[geometry.attributes.position.array,new Uint32Array(indices)]})
    function batch(geometry,matrices,material=city.streetMaterial)
    {
        if(!matrices.length) return
        const mesh=new THREE.InstancedMesh(geometry,material,matrices.length)
        matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
        mesh.computeBoundingSphere()
        city.buildings.add(mesh)
    }
    batch(city.kit('streetlight'),lamps)
    const stone=new THREE.MeshBasicNodeMaterial()
    const tile=positionWorld.xz.div(vec2(1.1,1.65)).fract()
    const seam=tile.min(tile.oneMinus())
    const grain=texture(city.asphaltTexture,positionWorld.xz.mul(0.37)).b
    const sheen=cameraPosition.sub(positionWorld).normalize().y.abs().oneMinus().pow(4)
    stone.colorNode=mix(color('#252d34'),color('#606d74'),seam.x.min(seam.y).smoothstep(0.008,0.038))
        .mul(grain.mul(0.36).add(0.52)).mul(normalWorld.y.mul(0.4).add(0.62))
        .add(color('#4e666d').mul(sheen.mul(grain).mul(0.21)))
    batch(city.kit('quay'),quays,stone)
    batch(city.kit('sidewalk'),walks,stone)
    batch(city.kit('canalRail'),railings)
    for(const [i] of districts.entries())
        batch(city.kit('fingerpost',i),signs.filter(s=>s.region===i).map(s=>s.matrix))
}
