// Test bark masks and source generation for both Three.js backends without initializing a GPU.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { CONFIG } from '../src/config.ts';

const D=CONFIG.forest.bark.detail, clamp=x=>Math.min(1,Math.max(0,x)), mix=(a,b,t)=>a*(1-t)+b*t;
const smooth=(a,b,v)=>{const x=clamp((v-a)/(b-a));return x*x*(3-2*x);};
// CPU reference of the shader's coverage formula. It is not a GPU execution test.
const mask=(distance,radius,h,ny,noise,crack)=>{
  const close=(1-smooth(...D.distance,distance))*smooth(...D.radius,radius), root=1-smooth(...D.rootHeight,h), up=smooth(-.15,.68,ny);
  return clamp(root*close*(up*.7+.3)*smooth(.40,.68,noise*.68+up*.19+crack*.13)*D.mossCover);
};
assert.ok(D.distance[0]<D.distance[1]&&D.radius[0]<D.radius[1]&&D.rootHeight[0]<D.rootHeight[1]);
assert.ok(D.mossCover>0&&D.mossCover<1&&D.mossShade>=0&&D.mossShade<1);
assert.equal(mask(1,.01,0,1,1,1),0,'twig stays clear');
assert.equal(mask(1,.5,.5,1,1,1),0,'high branches stay clear');
assert.equal(mask(40,.5,0,1,1,1),0,'distant surface returns to original');
assert.ok(mask(1,.5,0,1,.65,.5)>mask(1,.5,0,-1,.65,.5),'upper root has more moss');
assert.ok(mask(1,.5,0,1,.9,.5)>mask(1,.5,0,1,.4,.5),'irregular local growth');
for(const distance of [0,8,18,38,100])for(const radius of [0,.02,.08,.14,2])for(const h of [-.1,0,.1,.21,1])for(const ny of [-1,0,.5,1])for(const noise of [0,.3,.6,1])for(const crack of [0,.5,1]){
  const m=mask(distance,radius,h,ny,noise,crack);
  assert.ok(Number.isFinite(m)&&m>=0&&m<=D.mossCover+1e-10);
  assert.ok(1-m*D.mossShade>0,'never entirely extinguish transmitted light');
  for(const wet of [0,.5,1]){const rough=mix(.12,mix(D.mossRoughness,D.mossWetRoughness,wet),m);assert.ok(rough>=.12&&rough<=.9);}
}
assert.ok(D.mossWetRoughness<D.mossRoughness);
console.log('pass: coverage bounds, low/upward roots, no moss on thin/high/distant wood, wetness and glass transparency');

const shaderSource=query=>{
  const code=`
    import { WebGPURenderer, Mesh, PlaneGeometry, Scene, PerspectiveCamera, BufferAttribute, DataTexture, CompressedArrayTexture, RGBA_S3TC_DXT5_Format } from 'three/webgpu';
    import { vec3,float } from 'three/tsl';
    import { createNoiseTexture } from './src/rendering/noiseTexture.ts';
    import { Wind } from './src/rendering/wind.ts';
    Object.defineProperty(globalThis,'location',{value:{search:${JSON.stringify(query)}}});
    const {createBarkMaterial}=await import('./src/rendering/plantMaterials.ts');
    const {LAYERS}=await import('./src/rendering/groundTextures.ts');
    const report=[];
    for(const refraction of [false,true])for(const forceWebGL of [false,true]){
      const canvas={width:64,height:64,style:{},addEventListener(){},removeEventListener(){},setAttribute(){}};
      const renderer=new WebGPURenderer({canvas,forceWebGL});
      // Source generation only: no bindings manager/device initialized.
      renderer._bindings=undefined;
      const compressed=()=>new CompressedArrayTexture([{data:new Uint8Array(16*LAYERS.length),width:4,height:4}],4,4,LAYERS.length,RGBA_S3TC_DXT5_Format);
      const noise=createNoiseTexture(64),maps={albedoHeight:compressed(),surface:compressed()};
      const material=createBarkMaterial({atmosphere:{verdure:vec3(1),stars:float(0),daylight:float(1),lampDirection:vec3(0,1,0),radiance:()=>vec3(.8)},waves:{within:()=>vec3(0),amount:float(1)},maps,noise,wind:new Wind(noise),field:new DataTexture(new Uint8Array(16),2,2),garden:{}},refraction);
      const geometry=new PlaneGeometry();
      for(const [a,s] of Object.entries({iPlace:4,iForm:4,iMore:4,aAlong:4,aWood:3,aSway:2}))geometry.setAttribute(a,new BufferAttribute(new Float32Array(4*s).fill(.5),s));
      const mesh=new Mesh(geometry,material),builder=renderer.backend.createNodeBuilder(mesh,renderer);
      builder.scene=new Scene();builder.camera=new PerspectiveCamera();builder.build();
      const source=builder.fragmentShader,vertex=builder.vertexShader;
      const samples=(source.match(/\\b(?:textureSample(?:Grad|Level|Bias)?|texture(?:Grad|Lod)?)\\(/g)||[]).length;
      const arrays=(source.match(/\\b(?:texture_2d_array|sampler2DArray)\\b/g)||[]).length;
      report.push({backend:forceWebGL?'GLSL':'WGSL',refraction,samples,arrays,source,vertex});
    }
    console.log(JSON.stringify(report));
  `;
  const r=spawnSync(process.execPath,['--input-type=module','-e',code],{cwd:new URL('../',import.meta.url),encoding:'utf8',maxBuffer:3e6});
  assert.equal(r.status,0,r.stderr);assert.ok(!r.stderr.includes('THREE.'),r.stderr);return JSON.parse(r.stdout);
};
const original=shaderSource('?quality=medium&plainbark'),light=shaderSource('?quality=light'),lightOff=shaderSource('?quality=light&plainbark'),low=shaderSource('?quality=low'),medium=shaderSource('?quality=medium'),high=shaderSource('?quality=high');
for(let i=0;i<original.length;i++){
  const a=original[i];
  assert.equal(a.source,light[i].source,'Light uses original surface shader');
  assert.equal(light[i].source,lightOff[i].source,'Light ignores detail flag');
  assert.equal(a.vertex,light[i].vertex,'Light vertex graph unchanged');
  for(const [mode,b,extra] of [['low',low[i],1],['medium',medium[i],2],['high',high[i],2]]){
    assert.notEqual(a.source,b.source);
    // Fragment bindings are renumbered across the program; compare vertex sampling instead of byte-for-byte declarations.
    const vertexReads=s=>(s.match(/\b(?:textureSample(?:Grad|Level|Bias)?|texture(?:Grad|Lod)?)\(/g)||[]).length;
    assert.equal(vertexReads(a.vertex),vertexReads(b.vertex),'no added vertex texture reads');
    assert.equal(b.samples-a.samples,extra,`${mode} added texture reads`);
    assert.equal(b.arrays,a.arrays,'no added texture array binding');
  }
  console.log(`pass: ${a.backend}, refraction=${a.refraction}; Light unchanged, +1 read Low, +2 Medium/High`);
}
