import { CyberCity } from './CyberCity.js'

// A null entry is the base world. The rift visits these entries in order.
const themes = new Map([
    ['day', null],
    ['cyber', CyberCity],
])

export class WorldThemes
{
    constructor(game)
    {
        this.game = game
        this.id = 'day'
        this.active = null
        this.instances = new Map()
    }

    get flying() { return this.active?.vehicleType === 'hovercar' }
    get chaseCamera() { return this.active?.cameraMode === 'chase' }

    fromHash(hash)
    {
        // Also accepts the existing combined shortcuts, such as #skipcyber.
        return [...themes.keys()].find(id => id !== 'day' && hash.toLowerCase().includes(id))
    }

    next()
    {
        const ids = [...themes.keys()]
        this.select(ids[(ids.indexOf(this.id) + 1) % ids.length])
    }

    select(id, directEntry = false)
    {
        if(!themes.has(id) || id === this.id) return
        const wasFlying = this.flying
        this.active?.leave()
        const Theme = themes.get(id)
        if(Theme && !this.instances.has(id))
            this.instances.set(id, new Theme(this.game))
        this.active = this.instances.get(id) ?? null
        this.id = id
        this.active?.enter(directEntry)

        if(this.flying !== wasFlying)
        {
            const vehicle = this.game.physicalVehicle
            const body = vehicle.chassis.physical.body
            if(this.flying) this.drivingGravity = body.gravityScale()
            body.setGravityScale(this.flying ? 0 : this.drivingGravity, true)
            body.setAngvel({ x: 0, y: 0, z: 0 }, true)
            vehicle.flightSpeed = 0
        }
        this.game.view.chaseYaw = null
        this.game.rendering.updatePostProcessing(this.game.quality.level)
        this.game.viewport.events.trigger('throttleChange')
    }
}
