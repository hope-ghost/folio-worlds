import * as THREE from 'three/webgpu'
import { cameraPosition, color, equirectUV, normalWorld, positionWorld, texture } from 'three/tsl'
import { setTrafficPose, trafficLap } from './NightBoulevard.js'

// A local service runs around two outer blocks. Round each bend within the
// intersection and keep the straight sections in the right-hand lane.
function districtCircuit(grid,xIndex,zIndex)
{
    const left=grid.x+(xIndex-0.5)*grid.spacing+1.15, right=left+grid.spacing*2-2.3
    const top=grid.z+(zIndex-0.5)*grid.spacing+1.15, bottom=top+grid.spacing-2.3
    const path=new THREE.Path(), r=3
    path.moveTo(left+r,top)
    path.lineTo(right-r,top)
    path.quadraticCurveTo(right,top,right,top+r)
    path.lineTo(right,bottom-r)
    path.quadraticCurveTo(right,bottom,right-r,bottom)
    path.lineTo(left+r,bottom)
    path.quadraticCurveTo(left,bottom,left,bottom-r)
    path.lineTo(left,top+r)
    path.quadraticCurveTo(left,top,left+r,top)
    const length=path.getLength()
    const setPose=(pose,distance)=>{
        const t=distance/length, point=path.getPoint(t), heading=path.getTangent(t)
        pose.position.set(point.x,0.14,point.y)
        pose.rotation.y=Math.atan2(-heading.y,heading.x)
        pose.updateMatrix()
    }
    return {length,setPose}
}

export function loadNightVehicles(city, sky)
{
    const view=cameraPosition.sub(positionWorld).normalize()
    const environment=texture(sky,equirectUV(view.negate().reflect(normalWorld))).rgb
    const fresnel=view.dot(normalWorld).abs().oneMinus().pow(3)
    const finishes=new Map()
    function finish(name)
    {
        if(finishes.has(name)) return finishes.get(name)
        const mat=new THREE.MeshBasicNodeMaterial()
        const base={paint:'#333e48',alloy:'#68727a',glass:'#071016',rubber:'#101317',trim:'#20262c'}
        const spec={paint:0.61,alloy:0.55,glass:0.82,rubber:0.035,trim:0.09}
        const lights={lamp:'#f1f6ff',tail:'#ff392d',turn:'#e59839'}
        mat.colorNode=lights[name] ? color(lights[name]).mul(2.2) :
            color(base[name] || '#222832').mul(normalWorld.y.mul(0.35).add(0.64))
                .add(environment.mul(spec[name] ?? 0.2).mul(fresnel.mul(0.8).add(0.34)))
        finishes.set(name,mat)
        return mat
    }
    city.game.resourcesLoader.getLoader('gltf').load('cyber/vehicle.glb',({scene})=>
    {
        scene.rotation.y=Math.PI/2
        const bounds=new THREE.Box3().setFromObject(scene)
        const scale=3.85/(bounds.max.x-bounds.min.x)
        scene.scale.setScalar(scale)
        scene.position.set(-(bounds.max.x+bounds.min.x)*scale/2,-bounds.min.y*scale,
            -(bounds.max.z+bounds.min.z)*scale/2)
        scene.updateMatrixWorld(true)
        // Batch each finish across the parked and moving street traffic.
        const placement=new THREE.Object3D()
        const matrix=new THREE.Matrix4()
        const traffic=[]
        const fleet=[]
        function populate(route,count,pace)
        {
            const line=[]
            for(let i=0;i<count;i++)
            {
                const distance=route.length*i/count+23
                const pose=new THREE.Object3D()
                route.setPose(pose,distance)
                const body=city.game.objects.add(null,{type:'kinematicPositionBased',enabled:city.active,
                    position:pose.position.clone(),rotation:pose.quaternion.clone(),
                    colliders:[{shape:'cuboid',category:'floor',position:{x:0,y:0.55,z:0},parameters:[1.9,0.53,0.8]}]}).physical.body
                line.push({pose,body,route,distance,speed:pace+i*0.31})
            }
            line.forEach((car,i)=>car.next=line[(i+1)%count])
            traffic.push(...line)
        }
        populate({length:trafficLap,setPose:setTrafficPose},5,5)
        populate(districtCircuit(city.outerGrid,19,12),2,3.7)
        populate(districtCircuit(city.outerGrid,5,10),2,3.2)
        city.trafficBodies=traffic.map(car=>car.body)
        scene.traverse(mesh=>{
            if(!mesh.isMesh) return
            mesh.material=finish(mesh.material.name)
            const parked=new THREE.InstancedMesh(mesh.geometry,mesh.material,city.parkedCars.length)
            city.parkedCars.forEach(({x,y=0.29,z,yaw},i)=>{
                placement.position.set(x,y,z)
                placement.rotation.y=yaw
                placement.updateMatrix()
                parked.setMatrixAt(i,matrix.multiplyMatrices(placement.matrix,mesh.matrixWorld))
            })
            parked.computeBoundingSphere()
            city.buildings.add(parked)
            const moving=new THREE.InstancedMesh(mesh.geometry,mesh.material,traffic.length)
            moving.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
            moving.frustumCulled=false
            traffic.forEach(({pose},i)=>moving.setMatrixAt(i,matrix.multiplyMatrices(pose.matrix,mesh.matrixWorld)))
            fleet.push({mesh:moving,local:mesh.matrixWorld.clone()})
            city.buildings.add(moving)
        })
        const offset=new THREE.Vector3()
        city.game.ticker.events.on('tick',()=>{
            if(!city.active) return
            for(const [i,car] of traffic.entries())
            {
                const {route,next}=car
                const gap=(next.distance-car.distance+route.length)%route.length
                offset.copy(city.game.physicalVehicle.position).sub(car.pose.position)
                offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP,-car.pose.rotation.y)
                const following=Math.abs(offset.z)<1.7 && Math.abs(offset.y)<2.2 && offset.x>0
                const room=following ? Math.min(gap,offset.x) : gap
                car.distance=(car.distance+car.speed*city.game.ticker.deltaScaled*THREE.MathUtils.smoothstep(room,4.5,11))%route.length
                route.setPose(car.pose,car.distance)
                car.body.setNextKinematicTranslation(car.pose.position)
                car.body.setNextKinematicRotation(car.pose.quaternion)
                for(const {mesh,local} of fleet) mesh.setMatrixAt(i,matrix.multiplyMatrices(car.pose.matrix,local))
            }
            for(const {mesh} of fleet) mesh.instanceMatrix.needsUpdate=true
        },2)
    })
}
