import * as THREE from 'three/webgpu'
import { color, mix, positionGeometry, uniform } from 'three/tsl'
import { Player } from '../Player.js'

const halfWidth = 3.2
const halfHeight = 2.7

export class WorldRift
{
    constructor(game)
    {
        this.game = game
        this.autoEnter = game.world.themes.fromHash(location.hash)
        this.normal = new THREE.Vector3()
        this.previous = new THREE.Vector3()
        this.intersection = new THREE.Vector3()
        this.plane = new THREE.Plane()

        const time = game.ticker.elapsedScaledUniform
        this.rimColor = uniform(color('#55edff'))
        const radius = positionGeometry.xy.length()
        const ripple = radius.mul(34).sub(time.mul(3)).add(positionGeometry.y.mul(5).sin()).sin()
        const edge = radius.smoothstep(0.87, 0.99)
        const material = new THREE.MeshBasicNodeMaterial()
        material.colorNode = mix(color('#100b28'), color('#482367'), ripple.mul(0.5).add(0.5).mul(radius))
            .add(this.rimColor.mul(edge.pow(3)).mul(3))
        this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), material)
        this.mesh.visible = false
        game.scene.add(this.mesh)

        game.canvasElement.addEventListener('dblclick', (event) =>
        {
            if(event.button === 0 && this.canDrive())
                this.open()
        })
        game.physicalVehicle.events.on('moveTo', () => { this.mesh.visible = false })
        // Resolve crossings after the vehicle's physics update and before the player and camera follow it.
        game.ticker.events.on('tick', () => this.update(), 5)
    }

    canDrive()
    {
        const filters = this.game.inputs.filters
        return (filters.has('wandering') || filters.has('racing')) && this.game.player.state === Player.STATE_DEFAULT && this.game.overlay.progress.value === 0
    }

    open()
    {
        this.rimColor.value.set(this.game.world.themes.active?.riftColor ?? '#55edff')
        const vehicle = this.game.physicalVehicle
        this.normal.set(vehicle.forward.x, 0, vehicle.forward.z)
        if(this.normal.lengthSq() < 0.001)
            return

        this.normal.normalize()
        const distance = Math.max(7, Math.min(16, vehicle.xzSpeed * 0.65))
        this.mesh.position.copy(vehicle.position).addScaledVector(this.normal, distance)
        this.mesh.position.y += 0.65
        this.mesh.rotation.y = Math.atan2(this.normal.x, this.normal.z)
        this.plane.setFromNormalAndCoplanarPoint(this.normal, this.mesh.position)
        this.previous.copy(vehicle.position)
        this.openedAt = this.game.ticker.elapsedScaled
        this.mesh.scale.set(halfWidth * 0.08, halfHeight, 0.22)
        this.mesh.visible = true
    }

    toggle()
    {
        this.mesh.visible = false
        this.game.world.themes.next()
    }

    update()
    {
        // URL shortcut: index.html#cyber drops the player straight into the city once driving starts.
        if(this.autoEnter && this.canDrive())
        {
            this.game.world.themes.select(this.autoEnter, true)
            this.autoEnter = null
        }

        if(!this.mesh.visible)
            return

        if(!this.canDrive())
        {
            this.mesh.visible = false
            return
        }

        const age = this.game.ticker.elapsedScaled - this.openedAt
        const opening = Math.min(1, 0.08 + age * 4)
        this.mesh.scale.x = halfWidth * opening
        const position = this.game.physicalVehicle.position
        const before = this.plane.distanceToPoint(this.previous)
        const after = this.plane.distanceToPoint(position)
        if(before < 0 && after >= 0)
        {
            // Test the swept segment so a boost can cross the entire rift in one tick.
            this.intersection.lerpVectors(this.previous, position, before / (before - after)).sub(this.mesh.position)
            const lateral = this.intersection.x * this.normal.z - this.intersection.z * this.normal.x
            if((lateral / this.mesh.scale.x) ** 2 + (this.intersection.y / halfHeight) ** 2 <= 1)
                this.toggle()
        }
        this.previous.copy(position)
    }
}
