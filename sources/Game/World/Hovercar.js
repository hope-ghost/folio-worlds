import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { HovercarModel, bodywork, hullFinish, jetMaterial } from './HovercarModel.js'

export class Hovercar extends HovercarModel
{
    constructor(skyline)
    {
        super()
        const finish = hullFinish(skyline)
        const ceramic = finish('#a6b5b6', '#e9f6ff', 0.42)
        const graphite = finish('#26313d', '#8593a0', 0.62)
        const copper = finish('#bc5428', '#ffa66a', 0.50)
        const glass = finish('#0b2536', '#9ffaff', 1.25)
        const runningLight = new THREE.MeshBasicMaterial({ color: new THREE.Color('#78f5ff').multiplyScalar(2.1) })
        const tailLight = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff633b').multiplyScalar(2) })
        const exhaust = jetMaterial('#236bff', '#9afffc')

        const plume = new THREE.CylinderGeometry(0.8, 1.05, 1, 20, 1, true).translate(0,-0.5,0)
        const batches = new Map()
        const pose = new THREE.Object3D()
        const plate = (geometry, material, x=0, y=0, z=0, roll=0, yaw=0, pitch=0) => {
            pose.position.set(x,y,z)
            pose.rotation.set(roll,yaw,pitch)
            pose.updateMatrix()
            const part = geometry.index ? geometry.toNonIndexed() : geometry.clone()
            part.deleteAttribute('uv')
            part.applyMatrix4(pose.matrix)
            if(!batches.has(material)) batches.set(material, [])
            batches.get(material).push(part)
        }

        // A narrow pressure hull leaves daylight between the cockpit and the lift ducts.
        plate(bodywork([[-1.53,0.36,-0.23,0.16],[-1.12,0.57,-0.31,0.24],[0.48,0.49,-0.24,0.19],[1.73,0.13,-0.08,0.05]]), graphite)
        plate(bodywork([[-1.32,0.46,0.01,0.27],[-0.69,0.51,0.08,0.34],[0.66,0.46,0.02,0.23],[1.78,0.12,-0.02,0.09]]), ceramic)
        plate(bodywork([[-0.74,0.36,0.27,0.31],[-0.49,0.37,0.26,0.60],[0.27,0.31,0.22,0.55],[0.93,0.18,0.16,0.21]]), glass)
        plate(bodywork([[-0.56,0.37,0.28,0.56],[-0.49,0.382,0.28,0.625],[-0.41,0.369,0.28,0.612]]), graphite)
        plate(bodywork([[0.94,0.09,0.16,0.21],[1.65,0.043,0.075,0.116]]), copper)
        for(let i = 0; i < 4; i++)
            plate(new THREE.BoxGeometry(0.045,0.038,0.46-i*0.032), graphite, -0.85-i*0.12,0.338-i*0.014,0)

        // Open fans have an armoured outer lip, inset blades and a luminous inner rim.
        const duct = new THREE.LatheGeometry([[0.36,-0.13],[0.48,-0.09],[0.5,0.08],[0.46,0.15],
            [0.39,0.15],[0.35,0.08],[0.36,-0.13]].map(([r,h]) => new THREE.Vector2(r,h)), 32)
        const rim = new THREE.TorusGeometry(0.37,0.015,6,36).rotateX(Math.PI/2)
        const blade = bodywork([[0.05,0.025,-0.025,0.025],[0.22,0.062,-0.018,0.024],[0.355,0.034,-0.01,0.01]])
        const blades = []
        for(let i = 0; i < 8; i++)
            blades.push(blade.clone().rotateX(0.34).rotateY(i*Math.PI/4))
        const turbine = mergeGeometries(blades)
        const hub = new THREE.CylinderGeometry(0.065,0.105,0.09,12)
        for(const side of [-1, 1])
        {
            for(const x of [-0.93,0.91])
            {
                const z = side * (x < 0 ? 0.96 : 0.83)
                plate(new THREE.BoxGeometry(0.30,0.12,0.55), graphite, x,0.01,side*0.53,0,side*0.22)
                plate(duct, x < 0 ? copper : ceramic, x,0,z)
                plate(rim, runningLight, x,0.10,z)
                const bumper = new THREE.TorusGeometry(0.485,0.023,6,32).rotateX(Math.PI/2)
                plate(bumper, graphite, x,-0.04,z)
                for(let j = 0; j < 4; j++)
                {
                    const angle = j*Math.PI/2 + 0.4
                    plate(new THREE.BoxGeometry(0.095,0.025,0.09), graphite,
                        x+0.43*Math.cos(angle),0.15,z+0.43*Math.sin(angle),0,-angle)
                }
                plate(hub, ceramic, x,0.064,z)
                const rotor = new THREE.Mesh(turbine, graphite)
                rotor.position.set(x,0.055,z)
                this.add(rotor)
                this.rotors.push(rotor)
                const jet = new THREE.Mesh(plume, exhaust)
                jet.position.set(x,-0.09,z)
                jet.scale.set(0.38,0.48,0.38)
                this.add(jet)
                this.liftPlumes.push(jet)
            }
            // Split tail booms frame the two exhausts in the driving camera.
            const z = side * 0.47
            plate(bodywork([[-1.69,0.19,-0.17,0.18],[-1.41,0.24,-0.18,0.25],[-0.65,0.14,-0.07,0.23]]), graphite,0,0,z)
            plate(bodywork([[-1.70,0.035,0.16,0.49],[-1.50,0.052,0.14,0.53],[-0.95,0.042,0.15,0.22]]), copper,0,0,z,side*0.22)
            plate(new THREE.TorusGeometry(0.14,0.029,8,24).rotateY(Math.PI/2), runningLight,-1.705,0,z)
            plate(new THREE.CylinderGeometry(0.107,0.12,0.025,16).rotateZ(Math.PI/2), graphite,-1.701,0,z)
            for(const y of [-0.052,0,0.052])
                plate(new THREE.BoxGeometry(0.012,0.012,0.136), runningLight,-1.72,y,z)
            plate(new THREE.BoxGeometry(0.045,0.034,0.23), tailLight,-1.54,0.098,side*0.18)
            plate(new THREE.BoxGeometry(0.32,0.028,0.05), runningLight,1.37,0.115,side*0.17,0,side*0.24,-0.09)
            const jet = new THREE.Mesh(plume, exhaust)
            jet.position.set(-1.71,0,z)
            jet.rotation.z = -Math.PI/2
            jet.scale.set(0.15,0.2,0.15)
            this.add(jet)
            this.tailPlumes.push(jet)
        }
        for(const [material, parts] of batches)
            this.add(new THREE.Mesh(mergeGeometries(parts), material))
    }

}
