import * as THREE from 'three/webgpu'
import { cameraPosition, color, equirectUV, mix, normalWorld, positionWorld, texture, uv } from 'three/tsl'

// Each station specifies longitudinal position, half-width, belly and roof height.
export function bodywork(stations)
{
    const vertices = [], indices = []
    for(const [x, width, bottom, top] of stations)
    {
        const shoulder = top - (top - bottom) * 0.32
        const sill = bottom + (top - bottom) * 0.27
        vertices.push(x,top,-width*0.67, x,top,width*0.67, x,shoulder,width, x,sill,width,
            x,bottom,width*0.7, x,bottom,-width*0.7, x,sill,-width, x,shoulder,-width)
    }
    const last = (stations.length - 1) * 8
    for(let i = 0; i < last; i++)
    {
        const next = i % 8 === 7 ? i - 7 : i + 1
        indices.push(i,next,next+8, i,next+8,i+8)
    }
    for(let i = 1; i < 7; i++)
        indices.push(0,i+1,i, last,last+i,last+i+1)

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geometry.setIndex(indices)
    const panels = geometry.toNonIndexed()
    panels.computeVertexNormals()
    return panels
}

export class HovercarModel extends THREE.Group
{
    constructor()
    {
        super()
        this.rotors = []
        this.liftPlumes = []
        this.tailPlumes = []
        this.bank = 0
    }

    update(vehicle, player, ticker)
    {
        const speed = THREE.MathUtils.clamp(vehicle.xzSpeed / vehicle.flight.topSpeed, 0, 1)
        const lift = THREE.MathUtils.clamp(vehicle.flightSpeed / 10, -1, 1)
        const thrust = Math.max(0, player.accelerating) * (1 + player.boosting)
        this.position.copy(vehicle.position)
        this.position.y += 0.12 + Math.sin(ticker.elapsedScaled * 3) * 0.055
        this.bank = THREE.MathUtils.damp(this.bank, -player.steering * speed * 0.19, 5, ticker.deltaScaled)
        this.quaternion.copy(vehicle.quaternion)
        this.rotateX(this.bank)
        for(const [i, rotor] of this.rotors.entries())
            rotor.rotation.y += (i % 2 ? -1 : 1) * ticker.deltaScaled * (12 + lift * 5)
        for(const jet of this.liftPlumes)
            jet.scale.y = 0.52 + lift * 0.24 + 0.025 * Math.sin(ticker.elapsedScaled * 12)
        for(const jet of this.tailPlumes)
            jet.scale.y = 0.12 + thrust * 0.54
    }
}

export function jetMaterial(edge, core)
{
    const jet = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    jet.colorNode = mix(color(edge), color(core), uv().y.pow(3))
    jet.opacityNode = uv().y.pow(2).mul(0.54)
    return jet
}

export function hullFinish(skyline)
{
    const eye = cameraPosition.sub(positionWorld).normalize()
    const rimLight = normalWorld.dot(eye).abs().oneMinus().pow(3)
    const reflection = skyline ? texture(skyline, equirectUV(eye.negate().reflect(normalWorld))).rgb : color('#000000')
    return function finish(base, highlight, gloss)
    {
        const material = new THREE.MeshBasicNodeMaterial()
        material.colorNode = color(base).mul(normalWorld.y.mul(0.36).add(0.54))
            .add(color(highlight).mul(rimLight.mul(0.32)))
            .add(reflection.mul(rimLight.mul(0.7).add(0.3)).mul(gloss))
        return material
    }
}
