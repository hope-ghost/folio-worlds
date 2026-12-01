import { districts, facadeStart, frontageStart, galvanizedSteel, photoStart, roofStart, signStart, uses } from './CityBlocks.js'
export { districts } from './CityBlocks.js'

export function districtAt(x,z)
{
    let best=0, distance=Infinity
    for(const [index,district] of districts.entries())
    {
        const d=(x-district.x)**2+(z-district.z)**2
        if(d<distance) { distance=d; best=index }
    }
    return best
}

// Front doors open on local +Z. Primary structures supply the same solids to rendering and physics.
export function buildDistrictBlock(variant,box,shaft,drum)
{
    const kind=variant%districts.length
    const edition=Math.floor(variant/districts.length)
    const use=districts[kind].uses[0]
    const picture=frontageStart+kind
    const sign=edition===0 || kind===1 || kind===5 ? frontageStart+6+kind : signStart+use+(edition%5)*uses.length
    const glass=photoStart+(kind+edition)%4
    const solid=(x,y,z,w,h,d,tile=13,repeat=false)=>box(x,y,z,w,h,d,tile,repeat,13,true)
    const face=(x,y,z,w,h,tile)=>box(x,y,z,w,h,0.13,[13,13,13,13,tile,13])
    const w=10.4+(edition%3)*0.6
    const lobby=(x,y,z,width,height,tile)=>{
        face(x,y,z,width,height,tile)
        for(const k of [-0.48,-0.17,0.17,0.48])
            box(x+k*width,y,z+0.09,0.09,height,0.12,13)
        box(x,y-height/2,z+0.12,width+0.18,0.13,0.32,12)
    }
    if(kind===0)
    {
        // Covered wholesale hall, clerestory, counters and an open two-bay loading arcade.
        solid(0,3.2,-1,w,6.4,5.2,glass,true)
        shaft(0,6.4,-1,w*0.72,2.4,3.8,0.65,glass)
        solid(0,5.2,2.74,w+0.8,0.32,2.9)
        for(const x of [-w*0.45,0,w*0.45]) solid(x,2.5,3.78,0.23,5,0.25)
        for(const x of [-w*0.25,w*0.25])
        {
            solid(x,0.65,2.7,w*0.4,1.3,1.54,12)
            face(x,1.41,2.98,w*0.38,0.6,x<0 ? picture : facadeStart+2)
            lobby(x,2.95,1.67,w*0.45,2.9,x<0 ? photoStart+12 : picture)
        }
        face(0,5.45,4.25,w*0.73,1.23,sign)
    }
    else if(kind===1)
    {
        // Split research towers above a public computing gallery.
        shaft(0,0,0,w,4.8,7.2,0.75,glass)
        shaft(-w*0.21,4.8,-0.4,w*0.48,18+edition*2,5.9,0.74,photoStart+2)
        shaft(w*0.25,4.8,-0.6,w*0.34,11+edition,5,0.48,glass)
        solid(0,12.5,-0.8,w*0.51,1.5,2.1,glass,true)
        for(let i=0;i<6;i++) box(-w*0.21,7+i*2.7,2.65,w*0.49,0.16,0.52,12)
        lobby(0,1.85,3.62,w*0.82,3.1,picture)
        face(0,4.3,3.71,w*0.72,1.15,sign)
        for(const x of [w*0.17,w*0.32]) drum(x,16.4+edition,-1.2,0.52,1.2,12)
    }
    else if(kind===2)
    {
        // Fly tower behind the hall, recessed ticket lobby and a bank of lit poster cases.
        solid(0,5.3,-0.75,w,10.6,6.2,12,true)
        shaft(-1.1,10.6,-1.35,w*0.61,8+edition,4.4,0.6,glass)
        solid(0,3.45,2.9,w+0.65,0.54,2.9)
        lobby(0,1.65,2.44,w*0.82,2.85,picture)
        for(let i=0;i<3;i++) face((i-1)*w*0.27,7.04,2.45,w*0.24,4.72,photoStart+4+(i*3+edition)%8)
        face(0,3.73,4.43,w*0.88,1.16,sign)
        for(let i=0;i<12;i++) box(-w*0.43+i*w*0.077,3.09,4.22,0.16,0.06,0.11,14,false,14)
    }
    else if(kind===3)
    {
        // Turbine hall with cooling stacks, exposed pipework and a transformer yard.
        solid(-1.8,3.7,-0.35,6.5,7.4,6.5,12,true)
        for(const z of [-2.15,1.35])
        {
            drum(3.55,3.2,z,1.36,6.4,galvanizedSteel)
            drum(3.55,6.5,z,1.41,0.26,13)
            drum(3.55,7.15,z,0.54,1.2,galvanizedSteel)
        }
        for(const x of [-3.55,-1.4]) {
            drum(x,10.7,-1.35,0.45,6.6,galvanizedSteel)
            drum(x,13.64,-1.35,0.48,0.33,roofStart+7)
            box(x,5.2,2.99,0.29,4.0,0.31,13)
        }
        lobby(-1.8,2.6,3.02,5.8,3.7,edition===0 ? picture : photoStart+2)
        for(const x of [3.28,3.81]) box(x,3.4,2.78,0.08,5.9,0.12,galvanizedSteel)
        for(let n=0;n<12;n++) box(3.54,0.88+n*0.46,2.84,0.58,0.065,0.1,galvanizedSteel)
        face(-1.8,6.12,3.07,6.26,1.26,sign)
        for(const y of [4.2,4.72]) box(1.0,y,2.95,5.6,0.21,0.26,13)
    }
    else if(kind===4)
    {
        // Working pits below the glazed race control gallery.
        solid(0,2.1,-0.45,w,4.2,6.5,12,true)
        shaft(-0.7,4.2,-0.7,w*0.83,2.65,5.7,0.72,glass)
        for(let i=-1;i<=1;i++)
        {
            lobby(i*w*0.309,1.68,2.86,w*0.28,2.92,i===0 ? picture : i<0 ? facadeStart+4 : photoStart+12)
            solid(i*w*0.31,3.38,3.55,w*0.295,0.19,1.64)
            box(i*w*0.31,3.23,3.93,w*0.22,0.085,0.12,roofStart+4,false,roofStart+4)
        }
        face(0,4.02,2.9,w*0.72,1.04,sign)
        box(-w*0.3,8.5,-1,0.1,3.35,0.1,13)
        box(-w*0.3,9.3,-1,1.35,0.27,0.31,12)
    }
    else
    {
        // Stepped archive stacks over a colonnaded reading room.
        shaft(0,0,0,w,5.4,7.3,0.55,glass)
        for(let i=0;i<3;i++)
        {
            shaft(-i*0.33,5.4+i*3.8,-i*0.4,w-1-i*1.6,3.8,6.2-i,0.44,photoStart+1)
            box(-i*0.33,9.05+i*3.8,-i*0.4,w-0.85-i*1.6,0.18,6.32-i,13)
        }
        lobby(0,2.07,3.69,w*0.85,3.8,picture)
        solid(0,4.87,3.95,w,0.32,1.6)
        for(const x of [-w*0.43,-w*0.2,w*0.2,w*0.43]) solid(x,2.3,4.49,0.21,4.6,0.26)
        face(0,5.13,4.81,w*0.72,1.06,sign)
    }
}
