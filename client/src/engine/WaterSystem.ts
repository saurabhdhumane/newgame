import * as THREE from 'three';
import type { TrackSystem } from './TrackSystem';

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveScale;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    float w1 = sin(wp.x * 0.08 + uTime * 1.45) * cos(wp.z * 0.06 + uTime * 1.05);
    float w2 = sin(wp.x * 0.19 - uTime * 2.1 + wp.z * 0.14);
    float disp = (w1 * 0.38 + w2 * 0.16) * uWaveScale;
    wp.y += disp;
    vWave = disp;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallowColor;
  uniform vec3 uDeepColor;
  uniform vec3 uSkyColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uFlowSpeed;
  uniform float uNightFactor;

  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vec2 flowUv = vWorldPos.xz * 0.045 + vec2(0.0, uTime * uFlowSpeed * 0.15);
    float ripple1 = sin(flowUv.x * 12.0 + uTime * 2.2) * cos(flowUv.y * 10.0 - uTime * 1.8);
    float ripple2 = sin((flowUv.x + flowUv.y) * 18.0 + uTime * 3.1);
    vec3 normal = normalize(vec3(ripple1 * 0.14 + ripple2 * 0.06, 1.0, ripple2 * 0.14 - ripple1 * 0.05));

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.2);

    // Depth blend from edges inward for natural shallow-to-deep water
    float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float depth = smoothstep(0.0, 0.24, edgeDist);
    vec3 baseCol = mix(uShallowColor, uDeepColor, depth);

    // Sky/environment Fresnel reflection
    vec3 col = mix(baseCol, uSkyColor, clamp(fresnel * 0.85, 0.12, 0.88));

    // Specular sun/moon glitter across ripples
    vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
    float spec = pow(max(dot(normal, halfVec), 0.0), mix(96.0, 48.0, uNightFactor));
    col += uSunColor * spec * (1.25 - uNightFactor * 0.45);

    // Shoreline & wave crest foam
    float foam = smoothstep(0.06, 0.0, edgeDist) * (0.55 + 0.45 * ripple1);
    float crestFoam = smoothstep(0.28, 0.48, vWave);
    col = mix(col, vec3(0.92, 0.96, 1.0), clamp(foam * 0.65 + crestFoam * 0.25, 0.0, 0.72));

    float alpha = mix(0.66, 0.9, depth);
    gl_FragColor = vec4(col, alpha);
  }
`;

interface WaterfallMist {
  points: THREE.Points;
  origin: THREE.Vector3;
  height: number;
}

/**
 * Advanced GLSL water rendering system:
 *  - Flowing alpine river beneath Eagle Gorge Viaduct
 *  - Mirror Alpine Lake alongside Summit Village Station
 *  - Twin cascading waterfall with animated foam sheet & rising mist particles
 *  - Highland Reservoir beneath Highland Canyon Viaduct
 *  - Coastal Ocean Bay flanking the 6.0 km finish sprint
 */
export class WaterSystem {
  public readonly group = new THREE.Group();
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly mistSystems: WaterfallMist[] = [];
  private readonly waterfallStrips: THREE.MeshBasicMaterial[] = [];
  private elapsed = 0;

  constructor(track: TrackSystem) {
    // 1. Eagle Gorge River (under Eagle Gorge Viaduct)
    this.addWaterBody(track, 910, 0, -25.5, 360, 460, 0.9, 1.4, 0x2c8ca8, 0x0d3d56);

    // 2. Mirror Alpine Lake (left flank of Summit Village Station)
    this.addWaterBody(track, 1620, -96, -3.5, 130, 390, 0.35, 0.2, 0x3596a8, 0x11455c);

    // 3. Cascading Twin Waterfall plunging beside the gorge near 2240m
    this.addWaterfall(track, 2260, -58, -1.5, 36);
    this.addWaterfall(track, 2285, -52, -1.5, 30);
    // Splash pond beneath the twin waterfall
    this.addWaterBody(track, 2272, -55, -1.8, 48, 86, 0.55, 0.7, 0x45acc2, 0x14526b);

    // 4. Highland Reservoir (under Highland Canyon Viaduct)
    this.addWaterBody(track, 4830, 0, -25.5, 340, 360, 0.75, 1.0, 0x2d7e9e, 0x0d364d);

    // 5. Azure Coastal Ocean Bay flanking the finish corridor
    this.addWaterBody(track, 5780, 145, -4.2, 240, 760, 1.25, 0.65, 0x2597b5, 0x0b3a59);
  }

  private createWaterMaterial(
    waveScale: number,
    flowSpeed: number,
    shallowHex: number,
    deepHex: number,
  ): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaveScale: { value: waveScale },
        uFlowSpeed: { value: flowSpeed },
        uShallowColor: { value: new THREE.Color(shallowHex) },
        uDeepColor: { value: new THREE.Color(deepHex) },
        uSkyColor: { value: new THREE.Color(0x88b8db) },
        uSunColor: { value: new THREE.Color(0xfff1d4) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.6).normalize() },
        uNightFactor: { value: 0 },
      },
      vertexShader: WATER_VERTEX_SHADER,
      fragmentShader: WATER_FRAGMENT_SHADER,
      transparent: true,
    });
    this.materials.push(mat);
    return mat;
  }

  private addWaterBody(
    track: TrackSystem,
    s: number,
    lat: number,
    yOffset: number,
    width: number,
    length: number,
    waveScale: number,
    flowSpeed: number,
    shallowHex: number,
    deepHex: number,
  ): void {
    const smp = track.sampleTrack(s);
    const geo = new THREE.PlaneGeometry(width, length, 24, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = this.createWaterMaterial(waveScale, flowSpeed, shallowHex, deepHex);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(smp.position).addScaledVector(smp.right, lat).add(new THREE.Vector3(0, yOffset, 0));
    mesh.rotation.y = Math.atan2(smp.right.z, smp.right.x) + Math.PI / 2;
    this.group.add(mesh);

    // Subtle sandy/rocky shoreline collar slightly beneath water edges
    const shoreMat = new THREE.MeshStandardMaterial({ color: 0xa49473, roughness: 0.94 });
    const shoreGeo = new THREE.PlaneGeometry(width + 18, length + 18);
    shoreGeo.rotateX(-Math.PI / 2);
    const shore = new THREE.Mesh(shoreGeo, shoreMat);
    shore.position.copy(mesh.position).add(new THREE.Vector3(0, -1.0, 0));
    shore.rotation.y = mesh.rotation.y;
    this.group.add(shore);
  }

  private addWaterfall(track: TrackSystem, s: number, lat: number, baseYOffset: number, height: number): void {
    const smp = track.sampleTrack(s);
    const basePos = smp.position.clone().addScaledVector(smp.right, lat).add(new THREE.Vector3(0, baseYOffset, 0));

    // Animated cascading white-aqua foam sheet
    const sheetMat = new THREE.MeshBasicMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.waterfallStrips.push(sheetMat);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(8.5, height), sheetMat);
    sheet.position.copy(basePos).add(new THREE.Vector3(0, height * 0.5, 0));
    sheet.rotation.y = Math.atan2(smp.right.z, smp.right.x);
    this.group.add(sheet);

    // Rising spray/mist particle plume at the plunge pool
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 12;
      positions[i * 3 + 1] = Math.random() * 11;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xeaf7ff, size: 1.4, transparent: true, opacity: 0.42, depthWrite: false }),
    );
    points.position.copy(basePos);
    this.group.add(points);
    this.mistSystems.push({ points, origin: basePos, height: 11 });
  }

  public update(
    dt: number,
    skyColor: THREE.Color,
    sunColor: THREE.Color,
    sunDir: THREE.Vector3,
    nightFactor: number,
  ): void {
    this.elapsed += dt;
    for (const mat of this.materials) {
      mat.uniforms.uTime.value = this.elapsed;
      mat.uniforms.uSkyColor.value.copy(skyColor);
      mat.uniforms.uSunColor.value.copy(sunColor);
      mat.uniforms.uSunDir.value.copy(sunDir);
      mat.uniforms.uNightFactor.value = nightFactor;
    }

    for (let i = 0; i < this.waterfallStrips.length; i++) {
      this.waterfallStrips[i].opacity = 0.62 + Math.sin(this.elapsed * 9 + i) * 0.14;
    }

    for (const m of this.mistSystems) {
      const attr = m.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += dt * 4.2;
        if (arr[i + 1] > m.height) arr[i + 1] = 0;
      }
      attr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.materials.forEach((m) => m.dispose());
    this.mistSystems.forEach((m) => m.points.geometry.dispose());
  }
}
