import * as T from "three";

// Mutable positions belong to one damaged house. The baked facade, UVs, and
// fragment topology are shared by all houses of the same design.
export class FractureView {
    constructor(template, building) {
        this.template = template;
        this.geometry = template.geometry.clone();
        this.mesh = new T.Mesh(this.geometry, template.material);
        this.mesh.position.set(building.x, building.y, building.z);
        this.mesh.rotation.y = -building.a;
        this.mesh.scale.setScalar(building.scale);
        this.mesh.castShadow = this.mesh.receiveShadow = true;
        this.geometry.boundingSphere.radius += 12;
        this.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
        this.geometry.attributes.normal.setUsage(T.DynamicDrawUsage);
        this.moving = [];
        this.seen = new Set();
        this.vertex = new T.Vector3();
        this.turn = new T.Quaternion();
    }

    release(ids, direction, power, budget) {
        const dir = new T.Vector3(...direction).applyAxisAngle(new T.Vector3(0,1,0), -this.mesh.rotation.y);
        for (const id of ids) {
            if (this.seen.has(id)) continue;
            this.seen.add(id);
            for (const part of this.template.byId.get(id) || []) {
                if (power <= 0 || budget <= 0 || this.moving.length >= 64) {
                    this.hide(part);
                    continue;
                }
                budget--;
                if (part.kind === "window") {
                    const {uv,color}=this.geometry.attributes;
                    for (const [start,count] of part.ranges) for(let i=start;i<start+count;i++) {
                        uv.setXY(i,.9,.1);
                        color.setXYZ(i,.46,.73,.77);
                    }
                    uv.needsUpdate=color.needsUpdate=true;
                }
                const random = Math.random;
                const axis = new T.Vector3(random()-.5,random()-.5,random()-.5).normalize();
                const velocity = dir.clone().multiplyScalar(Math.min(power*.36,7)*(.4+.55*random()));
                velocity.add(new T.Vector3(random()-.5,.25+random()*.65,random()-.5));
                const flat = part.kind === "door" ? new T.Quaternion().setFromAxisAngle(
                    part.hinge, Math.PI/2 * (random()<.5 ? -1 : 1)) : null;
                this.moving.push({part, axis, velocity, spin:1+3*random(), age:0, offset:new T.Vector3(),
                    rotation:new T.Quaternion(), flat});
            }
        }
    }

    hide(part) {
        const pos = this.geometry.attributes.position;
        for (const [start,count] of part.ranges) for (let i=start;i<start+count;i++) pos.setXYZ(i,0,0,0);
        pos.needsUpdate = true;
    }

    update(dt) {
        const src = this.template.geometry.attributes, dst = this.geometry.attributes;
        for (let k=this.moving.length-1;k>=0;k--) {
            const body = this.moving[k], {part,velocity,offset,rotation} = body;
            let time = Math.min(dt,.12);
            while (time>0) {
                const step=Math.min(time,1/60);
                time-=step;
                body.age+=step;
                velocity.y-=9.81*step;
                offset.addScaledVector(velocity,step);
                rotation.premultiply(this.turn.setFromAxisAngle(body.axis,body.spin*step));
                let floor=Infinity;
                for (const corner of part.corners) {
                    floor=Math.min(floor,this.vertex.copy(corner).applyQuaternion(rotation).y);
                }
                const bottom=part.center.y+offset.y+floor;
                if (bottom < .012) {
                    offset.y+=.012-bottom;
                    velocity.y=Math.abs(velocity.y)*.15;
                    velocity.x*=.72; velocity.z*=.72; body.spin*=.76;
                    if (body.flat) rotation.rotateTowards(body.flat,5*step);
                }
            }
            for (const [start,count] of part.ranges) for (let i=start;i<start+count;i++) {
                this.vertex.fromBufferAttribute(src.position,i).sub(part.center).applyQuaternion(rotation)
                    .add(part.center).add(offset).toArray(dst.position.array,3*i);
                this.vertex.fromBufferAttribute(src.normal,i).applyQuaternion(rotation).toArray(dst.normal.array,3*i);
            }
            dst.position.needsUpdate = dst.normal.needsUpdate = true;
            if (body.age>8 || (velocity.lengthSq()<.045 && body.spin<.18 &&
                (!body.flat || rotation.angleTo(body.flat)<.015))) this.moving.splice(k,1);
        }
    }

    dispose() {
        this.mesh.removeFromParent();
        this.geometry.dispose();
    }
}
