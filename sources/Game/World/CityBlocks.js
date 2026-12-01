// The facade, sign and architectural details share a tenant identity.
export const uses = [
    { kind: 'housing', color: '#ffbc86', label: 'RESIDENCES', names: ['南岸公寓','灯巷里舍','月台新村','栖云小筑','河畔人家'] },
    { kind: 'clinic', color: '#71efd6', label: 'MEDICAL', names: ['青桥急诊','安禾医院','东港诊疗','春和门诊','明川医院'] },
    { kind: 'market', color: '#ffc454', label: 'MARKET', names: ['灯市夜集','桥头菜场','南仓鲜市','七街早市','新浦鱼市'] },
    { kind: 'transit', color: '#95d9ff', label: 'METRO', names: ['潮门站','东环站','西堤站','长桥站','南仓站'] },
    { kind: 'workshop', color: '#ff9263', label: 'SERVICE', names: ['北环机修','红炉车厂','码头修造','飞轮工坊','启明汽修'] },
    { kind: 'cinema', color: '#ff91c6', label: 'CINEMA', names: ['银湾影城','长夜剧场','霓虹影院','金帆影厅','新月剧院'] },
    { kind: 'office', color: '#a5baff', label: 'OFFICES', names: ['经纬总部','天衡中心','云帆大厦','汇星商厦','环宇中心'] },
    { kind: 'power', color: '#e4e885', label: 'ENERGY', names: ['东岸储能','港区供电','河西变电','西湾电力','新桥配电'] }
]

export const districts = [
    { name:'南岸商埠', street:'南仓路', latin:'SOUTH QUAY RD', x:36,z:57, uses:[2,0,3], color:'#ffc288' },
    { name:'科研园区', street:'科苑路', latin:'SCIENCE PARK RD', x:27,z:18, uses:[6,1,0], color:'#9cdef1' },
    { name:'银湾剧场街', street:'银湾街', latin:'SILVER BAY ST', x:28,z:-17, uses:[5,3,2], color:'#f7aaca' },
    { name:'东港机务区', street:'机务路', latin:'EAST DOCK RD', x:74,z:3, uses:[7,4,3], color:'#ffba75' },
    { name:'西环维修区', street:'西环路', latin:'WEST LOOP RD', x:-23,z:18, uses:[4,3,6], color:'#c2e4e0' },
    { name:'时序档案区', street:'典藏街', latin:'ARCHIVE ST', x:-54,z:-57, uses:[0,6,1], color:'#c6c6a1' }
]

export const tenantCount = uses.reduce((sum, use) => sum + use.names.length, 0)
export const signStart = 16
export const facadeStart = signStart + tenantCount
export const roofStart = facadeStart + uses.length
export const galvanizedSteel = roofStart + uses.length
export const roadSignStart = galvanizedSteel + 1
export const photoStart = roadSignStart + districts.length
export const frontageStart = photoStart + 16

export function buildHighrise(variant,box,shaft,drum,onBoulevard)
{
    const kind=variant%8, edition=Math.floor(variant/8)
    const w=12.4+kind%3, d=10+kind%4
    const glass=photoStart+kind%4, ad=photoStart+4+(kind+edition*3)%8
    const height=[38,56,28,68,32,47,61,35][kind]+edition*4
    const fascia=signStart+kind+edition*uses.length
    // A common building line at street level, then setbacks, mechanical floors and crowns.
    shaft(0,0,0,w,5.2,d,0.75,glass)
    const marquee = kind===2 || kind===5
    const awning = marquee ? 2.12 : 0.78
    box(-0.4,3.3,d/2+awning*0.32,w*(marquee?0.94:0.66),0.25,awning,13)
    box(kind%2 ? -w*0.16 : w*0.13,marquee?3.54:2.93,d/2+awning*0.85,
        w*(marquee?0.69:0.46),marquee?0.82:0.58,0.2,[12,12,13,13,fascia,12])
    for(let x=-w/2+1; x<w/2; x+=2.8)
    {
        box(x,1.6,d/2+0.04,0.16,3.2,0.22,13)
        if(marquee) box(x,3.12,d/2+1.48,0.45,0.045,0.07,14,false,14)
    }
    if(kind===2 || kind===4 || kind===7)
        for(const x of [-3.4,0,3.4]) box(x,1.4,d/2+0.13,2.9,2.7,0.18,kind===4?facadeStart+4:12)
    if(kind!==4 && kind!==7)
        box(0,1.5,d/2+0.27,w*0.84,2.68,0.12,[13,13,13,13,photoStart+12+[3,3,0,1,2,2,3,1][kind],13])
    if(kind===1 || kind===3) box(w*0.32,3.9,d/2+0.45,0.9,4.7,0.72,8+kind%4)
    const cut=kind%3===0 ? w*0.24 : 0.65
    shaft(0,5.2,-0.15,w-0.55,height*0.58,d-0.6,cut,glass)
    const belt=5.2+height*0.58
    shaft(0,belt,-0.15,w-0.3,1.3,d-0.45,cut,12)
    const shift=kind%2===0 ? -0.9 : 0.8
    shaft(shift,belt+1.3,-0.6,w-3.1,height*0.42,d-2.1,cut*0.78,glass)
    const crown=height+6.5
    shaft(shift,crown,-0.6,w-3,0.46,d-2,cut*0.78,13)
    shaft(shift,crown+0.46,-0.6,w*0.42,2.0+kind%4,d*0.51,0.45,12)
    if(kind%3===0) drum(shift,crown+4.7,-0.8,0.07,8,13)
    if(kind%3===1)
        for(let i=0;i<4;i++) box(shift-w*0.22+i*1.1,crown+1.8+i*0.5,1,0.17,4+i,0.28,13)
    // Vertical service spines cast a real silhouette against the inset curtain wall.
    for(const side of [-1,1])
    {
        box(side*(w/2-0.46),5.2+height*0.29,-0.65,0.42,height*0.58,d*0.48,12,true)
        for(let j=0;j<3;j++) box(side*(w/2-0.23),5.2+height*0.29,-2.3+j*1.55,0.09,height*0.58,0.14,13)
    }
    if(kind!==4 && kind!==7 && (onBoulevard || marquee || kind===3))
    {
        const aw=kind===0 ? 8.5 : kind%2===0 ? 6.3 : 4.2, ah=aw*1.54
        const y=5.8+ah/2+kind%3
        box(1.15,y,d/2-0.08,aw+0.3,ah+0.34,0.58,12)
        box(1.15,y,d/2+0.24,aw,ah,0.1,[12,12,12,12,ad,12])
        // A second face reads to traffic approaching along the block.
        const side=kind%2===0 ? -1 : 1
        box(side*(w/2+0.05),8,0,0.32,6.1,4.5,12)
        box(side*(w/2+0.24),8,0,0.08,5.82,4.25,[ad,ad,12,12,12,12])
    }
    else if(!onBoulevard && kind===0)
    {
        // Stacked loggias face the street, with a solid parapet and recessed doors.
        for(let floor=0;floor<7;floor++)
            for(const x of [-3.65,2.95])
            {
                const y=6.4+floor*2.6
                box(x,y,d/2+0.18,3.7,0.18,1.52,13)
                box(x,y+0.47,d/2+0.87,3.7,0.83,0.13,12)
                box(x-1.78,y+0.49,d/2+0.2,0.13,0.85,1.32,12)
            }
    }
    else if(!onBoulevard && kind===1)
    {
        box(-2.7,8.7,d/2,1.0,3.7,0.32,roofStart+1,false,roofStart+1)
        box(-2.7,8.7,d/2+0.06,3.55,0.94,0.31,roofStart+1,false,roofStart+1)
    }
    else if(!onBoulevard && kind===6)
    {
        for(const x of [-4.4,-2.2,0,2.2,4.4]) box(x,5.2+height*0.29,d/2-0.18,0.17,height*0.58,0.54,13)
    }
}

// Local +Z is the public entrance. Dimensions are in world units.
export function buildBlock(tenant, box, drum)
{
    const use = tenant % uses.length
    const edition = Math.floor(tenant / uses.length)
    const facade = facadeStart + use, roof = roofStart + use, sign = signStart + tenant
    const solid = (x,y,z,w,h,d,tile,cap = 13) => box(x,y,z,w,h,d,tile,tile >= photoStart && tile < photoStart+4,cap,true)
    const fascia = (x,y,z,w,h) => box(x,y,z,w,h,0.14,sign,false,13)
    const window = (x,y,z,width,height,tile) => {
        box(x,y,z,width,height,0.14,[13,13,13,13,tile,13])
        for(const side of [-1,1]) box(x+side*width*0.26,y,z+0.09,0.09,height,0.14,13)
        box(x,y+height/2,z+0.08,width+0.2,0.12,0.34,12)
    }
    const w = 6.2 + edition * 0.4

    switch(uses[use].kind)
    {
        case 'housing': {
            const floors = 4 + edition
            solid(0,floors,0,w,floors*2,5.2,photoStart+1)
            solid(-0.45,floors*2+4,0,w-1.3,8,4.9,photoStart+1)
            for(let i = 1; i <= floors; i++)
            {
                for(const side of [-1,1])
                {
                    box(side*w*0.25,i*2-0.6,2.82,w*0.38,0.16,0.8,13)
                    box(side*w*0.25,i*2-0.29,3.13,w*0.38,0.46,0.12,12)
                }
            }
            solid(-1.55,floors*2+8.7,-1.1,2,1.4,2.2,12)
            drum(1.4,floors*2+8.8,-1,0.78,1.6,13)
            window(0,1.05,2.66,w*0.85,1.86,photoStart+13)
            fascia(0,2.4,2.74,3.1,0.75)
            break
        }
        case 'clinic': {
            solid(0,2,0,7.4,4,5.8,photoStart+2,roof)
            const wardHeight = 3.4 + edition * 0.85
            solid(-1.55,4+wardHeight/2,-0.6,4.3,wardHeight,4.6,photoStart+2,roof)
            solid(1.9,2.35,3.35,3.3,0.3,1.5,13)
            box(-1.65,6.4,1.77,1.6,0.48,0.15,roof,false,roof)
            box(-1.65,6.4,1.82,0.48,1.6,0.15,roof,false,roof)
            fascia(1.6,3.1,2.99,3.8,0.9)
            window(1.28,1.08,2.95,4.1,1.99,photoStart+15)
            break
        }
        case 'market': {
            solid(0,1.35,-1.05,8,2.7,3.2,facade)
            for(let i = -1; i <= 1; i++)
            {
                const x = i*2.65
                solid(x,0.57,1.85,2.25,1.14,1.25,facade)
                window(x,1.51,0.64,2.35,2.12,photoStart+12)
                box(x+0.98,1.8,2.2,0.12,1.45,0.12,13)
                solid(x,2.58,1.6,2.55,0.24,3.1,roof,i === 0 ? 13 : roof)
            }
            fascia(0,3.18,0.56,5.1,1.1)
            break
        }
        case 'transit': {
            solid(0,0.2,0,8.4,0.4,4.4,13)
            solid(-2.85,1.48,-0.25,1.9,2.16,3.25,facade)
            for(const x of [-3.15,0,3.15])
                solid(x,1.7,-1.45,0.28,2.6,0.38,13)
            solid(0,3.22,0,8.7,0.45,4.8,13,roof)
            for(const x of [0.3,1.3,2.3])
                solid(x,0.87,0.9,0.3,0.94,1.2,12)
            fascia(-1.65,3.23,2.48,4.2,0.93)
            window(-2.86,1.77,1.43,1.73,1.38,photoStart+13)
            break
        }
        case 'workshop': {
            solid(0,2.1,0,7.8,4.2,5.4,facade)
            for(const x of [-2.5,0,2.5])
            {
                solid(x,4.44,-0.45,1.6,0.48,3.5,0)
                box(x,4.73,-0.4,1.8,0.12,3.8,12)
            }
            if(edition % 2) drum(-2.7,5.9,-1.8,0.32,3.4,12)
            solid(-2.6,2.5,3.12,2.4,0.25,1.05,13,roof)
            fascia(1.5,3.64,2.79,4.35,0.94)
            window(-1.95,1.49,2.78,3.22,2.65,frontageStart+4)
            break
        }
        case 'cinema': {
            const hallHeight = 6.8 + edition*0.45
            solid(0,hallHeight/2,-0.65,7.2,hallHeight,4.8,photoStart+4+(edition+2)%8,13)
            solid(0,1.7,2.1,5.8,3.4,1.6,0)
            solid(0,3.12,2.8,7.7,0.6,2.6,roof,roof)
            fascia(0,3.28,4.17,7.35,1.05)
            window(0,1.39,2.96,5.45,2.41,frontageStart+2)
            for(let i=0; i<3; i++)
                box(-2.66+i*0.27,5.6+i*0.28,1.83,0.14,3.8,0.17,roof,false,roof)
            break
        }
        case 'office': {
            const h = 24 + edition*4
            solid(0,1.65,0,w,3.3,5.8,facade)
            solid(-0.85,3.3+h/2,-0.25,w-2,h,4.9,photoStart+edition%4)
            solid(w/2-0.72,3.3+h*0.32,0.05,1.44,h*0.64,4.2,facade)
            solid(-1.35,h+4.1,-0.5,2.5,1.6,3.25,12,roof)
            for(const x of [-2.65,-1.75,-0.85,0.05,0.95])
                box(x,3.3+h/2,2.23,0.08,h,0.13,13)
            fascia(0,2.6,3,w-0.5,1.1)
            window(0,1.04,2.96,w-0.44,1.88,photoStart+15)
            break
        }
        case 'power': {
            solid(-2.2,2.3,-0.3,2.8,4.6,5.2,facade)
            for(const z of [-1.55,1.35])
            {
                drum(1.45,1.75,z,1.32,3.5,12)
                drum(1.45,3.56,z,1.38,0.24,roof)
                for(const x of [0.88,2.02]) drum(x,4.13,z,0.23,0.92,13)
            }
            fascia(-2.2,3.6,2.38,3.1,0.95)
            window(-2.2,1.54,2.37,2.45,2.28,frontageStart+1)
            break
        }
    }
}
