/* eslint-disable ts-patterns/no-magic-numbers -- оптика: радиусы размытия, число выборок и сила отражений — параметры изображения */
// «Объектив»: мягкие отражения окружения и малая глубина резкости — фон уходит в размытие, персонаж остаётся чётким.
import {useFrame, useThree} from '@react-three/fiber';
import {useLayoutEffect, useMemo} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';

const vertexShader = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Сбор выборок по золотой спирали. Резкие предметы не затекают на размытый фон: вклад выборки ограничен её собственным размытием
const fragmentShader = `
#include <packing>
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float near, far, focus, aperture, maxBlur;

float viewDepth(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far); }
float blurOf(float d) { return clamp(abs(d - focus) / d * aperture, 0.0, 1.0) * maxBlur; }

void main() {
  float centerDepth = viewDepth(vUv);
  float centerBlur = blurOf(centerDepth);
  vec3 color = texture2D(tColor, vUv).rgb;
  float total = 1.0;
  float radius = 0.6;
  for (int i = 0; i < 90; i++) {
    if (radius > maxBlur) break;
    float angle = float(i) * 2.39996323;
    vec2 uv = vUv + vec2(cos(angle), sin(angle)) * texel * radius;
    float d = viewDepth(uv);
    float blur = blurOf(d);
    if (d > centerDepth) blur = min(blur, centerBlur * 2.0);
    float m = smoothstep(radius - 0.6, radius + 0.6, blur);
    color += mix(color / total, min(texture2D(tColor, uv).rgb, vec3(4.0)), m);
    total += 1.0;
    radius += maxBlur * maxBlur / 180.0 / radius;
  }
  gl_FragColor = vec4(color / total, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const MAX_BLUR_SHARE = 0.0085; // наибольший радиус размытия — доля высоты кадра
const SAMPLES = 4;

const makeLens = () => {
  const target = new THREE.WebGLRenderTarget(1, 1, {samples: SAMPLES, type: THREE.HalfFloatType});
  target.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tColor: {value: target.texture},
      tDepth: {value: target.depthTexture},
      texel: {value: new THREE.Vector2()},
      near: {value: 0},
      far: {value: 0},
      focus: {value: 1},
      aperture: {value: 0},
      maxBlur: {value: 1},
    },
  });
  const screen = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  screen.add(quad);
  return {target, material, screen, eye: new THREE.Camera(), size: new THREE.Vector2()};
};

type Props = {focus: number; aperture: number; light: number; reflections: number};

export const Lens = ({focus, aperture, light, reflections}: Props) => {
  const {gl, scene} = useThree();
  const lens = useMemo(makeLens, []);
  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    pmrem.dispose();
    return () => env.dispose();
  }, [gl, scene]);

  // Приоритет 1: кадр рисует этот проход, а не сам холст
  useFrame(({camera}) => {
    const cam = camera as THREE.PerspectiveCamera;
    const u = lens.material.uniforms;
    gl.getDrawingBufferSize(lens.size);
    lens.target.setSize(lens.size.x, lens.size.y);
    u.texel.value.set(1 / lens.size.x, 1 / lens.size.y);
    u.near.value = cam.near;
    u.far.value = cam.far;
    u.focus.value = focus;
    u.aperture.value = aperture;
    u.maxBlur.value = lens.size.y * MAX_BLUR_SHARE;
    scene.environmentIntensity = reflections;
    gl.toneMappingExposure = light;
    gl.setRenderTarget(lens.target);
    gl.render(scene, cam);
    gl.setRenderTarget(null);
    gl.render(lens.screen, lens.eye);
  }, 1);
  return null;
};
