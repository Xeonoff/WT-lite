import * as THREE from "three";

export function barrelMaterial(source) {
    const material = source.clone();
    material.vertexColors = true;
    return material;
}

// Профиль задан парами [расстояние вдоль +Z, внешний радиус], от основания к срезу.
export function barrelGeometry(profile, boreRadius, segments = 20) {
    const start = profile[0][0], end = profile.at(-1)[0];
    const depth = Math.min(4 * boreRadius, (end - start) * 0.8);
    const positions = [], normals = [], colors = [], uv = [], indices = [];

    function strip([z0, r0], [z1, r1], shade0 = 1, shade1 = shade0) {
        const dr = r1 - r0, dz = z1 - z0, length = Math.hypot(dr, dz);
        const first = positions.length / 3;
        for (let i = 0; i <= segments; i++) {
            const u = i / segments, angle = u * Math.PI * 2;
            const x = Math.cos(angle), y = Math.sin(angle);
            positions.push(r0 * x, r0 * y, z0, r1 * x, r1 * y, z1);
            for (let j = 0; j < 2; j++) normals.push(x * dz / length, y * dz / length, -dr / length);
            colors.push(shade0, shade0, shade0, shade1, shade1, shade1);
            uv.push(u, (z0 - start) / (end - start), u, (z1 - start) / (end - start));
            if (i === segments) break;
            const k = first + i * 2;
            if (r0) indices.push(k, k + 2, k + 1);
            if (r1) indices.push(k + 2, k + 3, k + 1);
        }
    }

    strip([start, 0], profile[0]);
    for (let i = 1; i < profile.length; i++) strip(profile[i - 1], profile[i]);
    const lip = [end, boreRadius], inside = [end - depth, boreRadius];
    strip(profile.at(-1), lip);
    strip(lip, inside, 0.23, 0.018);
    strip(inside, [inside[0], 0], 0.008);

    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return geometry;
}
