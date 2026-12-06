// Import coordinates in metres: +Z forward, +X left.
const rollers = (centers, y, r) => centers.map(z => ({ z, y, r }));

export const GERMAN_MODELS = {
    pz2f: {
        gear: {
            track: { x:.975, width:.285, pitch:.103, top:1.08 },
            road: { y:.300, r:.272, z:[-1.50,-.875,-.25,.375,1] },
            idler: { z:-1.99, y:.466, r:.368 },
            sprocket: { z:1.91, y:.551, r:.394 },
            returns: rollers([-1.37,-.68,.01,.70], .925, .112),
            fender: 1.09,
        },
        turret:{z:.30,y:1.39,x:.10,scaleX:.88},
        gun:{x:.205,y:.298,pivotY:.292,z:.61,tubeStart:.151,muzzle:1.258,radius:.047},
    },
    pz3j: {
        gear: {
            track: { x:1.253, width:.384, pitch:.121, top:1.19 },
            road: { y:.323, r:.294, z:[-1.55,-.92,-.29,.34,.97,1.60] },
            idler: { z:-2.28, y:.605, r:.367 },
            sprocket: { z:2.29, y:.736, r:.415 },
            returns: rollers([-1.54,-.035,1.34], 1.028, .125),
            fender: 1.19,
        },
        turret:{z:.24,y:1.60,x:0,scaleX:1},
        gun:{x:.024,y:.332,pivotY:.335,z:.88,tubeStart:.472,muzzle:1.457,radius:.059},
    },
    vk3001h: {
        gear: {
            track: { x:1.313, width:.518, pitch:.153, top:1.38 },
            road: { y:.380, r:.350, z:[-1.43,-.926,-.422,.082,.586,1.09,1.594] },
            idler: { z:-2.407, y:.715, r:.395 },
            sprocket: { z:2.414, y:.885, r:.447 },
            returns: rollers([-1.235,.071,1.298], 1.181, .161),
            fender: 1.38,
        },
        turret:{z:-.035,y:1.83,x:0,scaleX:1},
        gun:{x:.010,y:.333,pivotY:.338,z:.915,tubeStart:.573,muzzle:.949,radius:.085},
    },
};
