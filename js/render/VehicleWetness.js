import * as THREE from "three";
import { hullToWorld } from "../sim/Armor.js";
import { beltTravel } from "../sim/Suspension.js";

const DRY_TIME = 7;
const LENGTH_SAMPLES = 9;
const WIDTH_SAMPLES = 5;
const SAMPLE_COUNT = LENGTH_SAMPLES * WIDTH_SAMPLES;

function wetMaterial(source, uniforms) {
    const material = source.clone();
    material.onBeforeCompile = (shader, renderer) => {
        source.onBeforeCompile(shader, renderer);
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = "varying vec3 wetLocalPosition; uniform mat4 wetToHull;\n" + shader.vertexShader.replace(
            "#include <project_vertex>", `#include <project_vertex>
            vec4 wetPosition = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
                wetPosition = instanceMatrix * wetPosition;
            #endif
            wetLocalPosition = (wetToHull * modelMatrix * wetPosition).xyz;`);
        shader.fragmentShader = `varying vec3 wetLocalPosition;
            uniform vec2 wetSize;
            uniform vec2 wetSamples[${SAMPLE_COUNT}];
            uniform float wetEnabled;
            float wetAt(int index) {
                vec2 mark = wetSamples[index];
                return mark.y * (1.0 - smoothstep(-0.018, 0.025, wetLocalPosition.y - mark.x));
            }
        ` + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
            float wetMask = 0.0;
            if (wetEnabled > 0.5) {
                vec2 wetMax = vec2(${LENGTH_SAMPLES - 1}.0, ${WIDTH_SAMPLES - 1}.0);
                vec2 wetGrid = clamp(wetLocalPosition.xz / wetSize + 0.5, 0.0, 1.0) * wetMax;
                ivec2 wetCell = ivec2(min(floor(wetGrid), wetMax - 1.0));
                vec2 wetMix = wetGrid - vec2(wetCell);
                int wetIndex = wetCell.y * ${LENGTH_SAMPLES} + wetCell.x;
                wetMask = mix(mix(wetAt(wetIndex), wetAt(wetIndex + 1), wetMix.x),
                    mix(wetAt(wetIndex + ${LENGTH_SAMPLES}), wetAt(wetIndex + ${LENGTH_SAMPLES + 1}), wetMix.x), wetMix.y);
            }
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.44, 0.49, 0.54), wetMask);
        `).replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
            roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.44), wetMask);
        `);
    };
    material.customProgramCacheKey = () => source.customProgramCacheKey() + ":wet-grid";
    return material;
}

// Shader state belongs to the individual vehicle, even when base materials are shared.
export class VehicleWetness {
    constructor(root) {
        this.root = root;
        this.amount = 0;
        this.samples = Array.from({length:SAMPLE_COUNT}, () => new THREE.Vector2());
        this.uniforms = {
            wetSamples: { value:this.samples },
            wetToHull: { value:new THREE.Matrix4() },
            wetSize: { value:new THREE.Vector2(1,1) },
            wetEnabled: { value:0 },
        };
        this.materials = new Map();
        this.meshes = new Map();
    }

    update(vehicle, world, dt, surface) {
        const { L, W } = vehicle.def.dims;
        const near = surface.nearSurface(vehicle.x,vehicle.z,Math.hypot(L,W)/2);
        if (!near && !this.amount) return;
        this.amount = 0;
        const state = vehicle.suspension;
        const upY = Math.cos(vehicle.pitch || 0) * Math.cos(vehicle.roll || 0);
        for (let row=0; row<WIDTH_SAMPLES; row++) {
            const across = row/(WIDTH_SAMPLES-1)-.5;
            for (let column=0; column<LENGTH_SAMPLES; column++) {
                const along = (column/(LENGTH_SAMPLES-1)-.5)*L;
                const mark = this.samples[row*LENGTH_SAMPLES+column];
                mark.y = Math.max(0,mark.y-dt/DRY_TIME);
                if (near) {
                    // The center of the vehicle samples the underside of the hull.
                    // Outer rows sample the running gear, including vertical track travel.
                    const outer = Math.abs(across) >= .25;
                    const lane = across < 0 ? 0 : (state?.offsets.length ?? 2)-1;
                    const bottom = outer ? (state ? beltTravel(state,lane,along) : 0) : .27;
                    const [x,y,z] = hullToWorld(vehicle,[along,bottom,across*W]);
                    const ground = world.h(x,z);
                    const base = world.waterLevelAt(x,z,ground);
                    if (base !== null) {
                        const depth = base-ground;
                        const wave = surface.surfaceHeight(x,z,base);
                        const contact = Math.min(Math.max(base,wave)-y,depth*1.35);
                        if (contact > 0) {
                            const splash = .10 * THREE.MathUtils.smoothstep(contact,.04,.26);
                            const top = bottom + (contact+splash)/Math.max(.5,upY);
                            mark.x = mark.y > 0 ? Math.max(top,mark.x-dt*.12) : top;
                            mark.y = Math.max(mark.y,THREE.MathUtils.smoothstep(contact,0,.24));
                        }
                    }
                }
                this.amount = Math.max(this.amount,mark.y);
            }
        }
        this.uniforms.wetEnabled.value = Number(this.amount > 0);
        if (!this.amount) return;
        this.root.updateMatrix();
        this.uniforms.wetToHull.value.copy(this.root.matrix).invert();
        this.uniforms.wetSize.value.set(L,W);
    }

    attach() {
        const replace = source => {
            if (!source.isMeshStandardMaterial) return source;
            if (!this.materials.has(source)) this.materials.set(source,wetMaterial(source,this.uniforms));
            return this.materials.get(source);
        };
        this.root.traverse(mesh => {
            if (!mesh.isMesh) return;
            this.meshes.set(mesh,mesh.material);
            mesh.material = Array.isArray(mesh.material) ? mesh.material.map(replace) : replace(mesh.material);
        });
    }

    dispose() {
        for (const [mesh, material] of this.meshes) mesh.material = material;
        for (const m of this.materials.values()) m.dispose();
        this.meshes.clear();
        this.materials.clear();
        this.amount = 0;
        this.uniforms.wetEnabled.value = 0;
        for (const mark of this.samples) mark.set(0,0);
    }
}
