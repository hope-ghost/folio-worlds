import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { HovercarModel, bodywork, hullFinish, jetMaterial } from './HovercarModel.js'

function wing(points, thickness)
{
    const outline = new THREE.Shape(points.map(([x,z]) => new THREE.Vector2(x,-z)))
    return new THREE.ExtrudeGeometry(outline, {
        depth: thickness, bevelEnabled: true, bevelSegments: 1, bevelThickness: 0.025, bevelSize: 0.02,
    }).rotateX(-Math.PI/2)
}

export class Manta extends HovercarModel
{
    constructor(environment)
    {
        super()
        const finish = hullFinish(environment)
        const armor = finish('#434465', '#a8b8ed', 0.75)
        const silver = finish('#a9b7cb', '#e5f2ff', 0.62)
        const belly = finish('#202439', '#687497', 0.5)
        const canopy = finish('#362448', '#ffb4db', 1.2)
        const rose = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff639e').multiplyScalar(2.1) })
        const exhaust = jetMaterial('#923bfa', '#ffc3df')
        const batches = new Map()
        function panel(geometry, material, x=0, y=0, z=0)
        {
            const part = geometry.index ? geometry.toNonIndexed() : geometry
            part.deleteAttribute('uv')
            part.translate(x,y,z)
            if(!batches.has(material)) batches.set(material, [])
            batches.get(material).push(part)
        }
        panel(bodywork([[-1.46,0.39,-0.24,0.12],[-0.48,0.61,-0.30,0.29],[0.8,0.36,-0.17,0.20],[1.83,0.075,-0.025,0.055]]), armor)
        panel(bodywork([[-0.91,0.22,0.15,0.25],[-0.5,0.31,0.22,0.48],[0.2,0.24,0.20,0.42],[0.96,0.095,0.13,0.17]]), canopy)
        const plume = new THREE.CylinderGeometry(0.7,1,1,14,1,true).translate(0,-0.5,0)
        for(const side of [-1,1])
        {
            const swept = (points, depth) => wing(points.map(([x,z]) => [x,side*z]),depth)
            panel(swept([[1.23,0.16],[-0.98,1.47],[-1.64,1.54],[-1.26,0.75],[-1.48,0.30]],0.09), armor)
            panel(swept([[0.98,0.24],[-1.02,1.42],[-1.53,1.47],[-0.98,1.19]],0.025), silver,0,0.09)
            panel(swept([[-0.19,0.87],[-1.22,1.47],[-1.40,1.48],[-0.38,0.91]],0.016), rose,0,0.13)
            panel(bodywork([[-1.69,0.19,-0.16,0.11],[-1.23,0.22,-0.19,0.21],[-0.37,0.12,-0.08,0.16]]), belly,0,0,side*0.67)
            const fin = bodywork([[-1.47,0.034,0.12,0.49],[-1.28,0.05,0.12,0.52],[-0.62,0.038,0.11,0.18]])
            panel(fin.rotateX(side*0.61),silver,0,0,side*0.67)
            panel(new THREE.BoxGeometry(0.034,0.075,0.30),rose,-1.7,-0.018,side*0.67)
            for(const x of [-0.85,0.34])
            {
                const z = side * (x < 0 ? 0.91 : 0.42)
                panel(new THREE.BoxGeometry(0.48,0.04,0.15),rose,x,-0.05,z)
                const jet = new THREE.Mesh(plume,exhaust)
                jet.position.set(x,-0.08,z)
                jet.scale.set(0.28,0.5,0.11)
                this.liftPlumes.push(jet)
                this.add(jet)
            }
            const tail = new THREE.Mesh(plume,exhaust)
            tail.rotation.z = -Math.PI/2
            tail.position.set(-1.72,-0.018,side*0.67)
            tail.scale.set(0.095,0.15,0.22)
            this.tailPlumes.push(tail)
            this.add(tail)
        }
        for(const [material, parts] of batches)
            this.add(new THREE.Mesh(mergeGeometries(parts),material))
    }
}
