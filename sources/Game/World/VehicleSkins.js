import { Events } from '../Events.js'
import { Hovercar } from './Hovercar.js'
import { Manta } from './Manta.js'

const skins = [
    { id: 'kestrel', name: '红隼 · 四风扇', model: Hovercar },
    { id: 'manta', name: '夜鳐 · 三角翼', model: Manta },
]

export class VehicleSkins
{
    constructor(game)
    {
        this.game = game
        this.events = new Events()
        const saved = localStorage.getItem('hovercarSkin')
        this.selected = skins.find(skin => skin.id === saved) ?? skins[0]
        this.models = new WeakMap()
        this.theme = null
        this.current = null
        game.inputs.addActions([
            { name: 'cycleHovercarSkin', categories: ['wandering', 'racing'], keys: ['Keyboard.KeyX'] },
        ])
        game.inputs.events.on('cycleHovercarSkin', action => {
            if(action.active && game.world?.themes.flying && game.world.rift.canDrive())
                this.next()
        })
    }

    next()
    {
        this.selected = skins[(skins.indexOf(this.selected) + 1) % skins.length]
        localStorage.setItem('hovercarSkin', this.selected.id)
        this.events.trigger('change', [this.selected])
    }

    update(theme, vehicle, player, ticker)
    {
        if(this.theme !== theme || this.applied !== this.selected)
        {
            this.current?.removeFromParent()
            this.current = null
            this.theme = theme
            this.applied = this.selected
            if(theme)
            {
                if(!this.models.has(theme)) this.models.set(theme, new Map())
                const models = this.models.get(theme)
                if(!models.has(this.selected.id))
                    models.set(this.selected.id, new this.selected.model(theme.vehicleEnvironment))
                this.current = models.get(this.selected.id)
                this.game.scene.add(this.current)
            }
        }
        this.current?.update(vehicle, player, ticker)
    }
}
