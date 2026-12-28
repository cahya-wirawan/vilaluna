// CPU invariants and actual Three.js shader source generation (no browser or GPU needed).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { CONFIG } from '../src/config.ts';

const D = CONFIG.ground.detail, clamp = (x) => Math.min(1, Math.max(0, x)), mix = (a,b,t) => a*(1-t)+b*t;
// Scalar reference for the equations in groundMaterial.ts, not a GPU execution test.
const weights = (h, near) => {
  const width = mix(D.blendWindow,D.nearWindow,near), peak = Math.max(...h);
  const raw = h.map(x => Math.max(0,x-peak+width));
  const curved = raw.map(x => x*mix(1,clamp(x/width),near*D.edgeCurve));
  const sum = curved.reduce((a,b)=>a+b,0);
  return curved.map(x=>x/sum);
};
const contact = ([a,b,c], near, rocky) => clamp(3*(a*b+b*c+c*a)*near)*(1-rocky);
const wet = (amount, ao, edge, near, rocky) => clamp(amount*mix(1,mix(D.wetDry,D.wetRecess,clamp((1-ao)*D.recessAo+edge*D.recessContact)),near*(1-rocky)));
assert.ok(D.nearWindow > 0 && D.nearWindow < D.blendWindow);
for (let a=0.32;a<=0.83;a+=0.05) for(let b=0;b<=1.5;b+=0.05) for(let c=0;c<=1.55;c+=0.05) {
  const h=[a,b,c];
  for(const near of [0,.5,1]){
    const w=weights(h,near);
    assert.ok(w.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
    assert.ok(Math.abs(w.reduce((s,x)=>s+x,0)-1)<1e-10);
    for (const [i,v] of h.entries()) if (v===0) assert.equal(w[i],0,'unsampled layer stays absent');
    assert.ok(contact(w,near,0)>=0 && contact(w,near,0)<=1);
    if(near===0){const old=h.map(x=>Math.max(0,x-Math.max(...h)+D.blendWindow));const sum=old.reduce((x,y)=>x+y,0);assert.ok(w.every((x,i)=>Math.abs(x-old[i]/sum)<1e-10));}
  }
  const far=weights(h,0), close=weights(h,1);
  assert.ok(Math.max(...close)>=Math.max(...far)-1e-10,'near blend preserves dominant material');
}
assert.equal(contact([1,0,0],1,0),0);assert.equal(contact([.5,.5,0],1,1),0);
assert.equal(wet(0,0,1,1,0),0);assert.equal(wet(.7,0,1,0,0),.7);assert.equal(wet(.7,0,1,1,1),.7);
assert.ok(wet(.7,.1,.4,1,0)>wet(.7,1,0,1,0));
for(const ao of [0,.5,1])for(const amount of [0,.5,1])for(const edge of [0,.5,1])for(const near of [0,.5,1])for(const rocky of [0,.5,1])assert.ok(wet(amount,ao,edge,near,rocky)>=0&&wet(amount,ao,edge,near,rocky)<=1);
// RG normal rotation is the inverse of the UV rotation when the scan's green axis is flipped.
const rotate=([x,y])=>[.8*x-.6*y,.6*x+.8*y];
assert.deepEqual(rotate([1,0]),[.8,.6]);assert.deepEqual(rotate([0,0]),[0,0]);
for(let i=0;i<360;i+=5){const x=Math.cos(i*Math.PI/180),y=Math.sin(i*Math.PI/180);assert.ok(Math.abs(Math.hypot(...rotate([x,y]))-1)<1e-10);}
console.log('pass: normalized, bounded, sharper near-field blends; exact distant reference; contact and wetness bounds; normal rotation');

const shaderSource = (query,kind='terrain') => {
  const code=`
    import { WebGPURenderer, Mesh, PlaneGeometry, Scene, PerspectiveCamera, BufferAttribute, DataTexture, CompressedArrayTexture, RGBA_S3TC_DXT5_Format } from 'three/webgpu';
    import { vec3,float } from 'three/tsl';
    import { createNoiseTexture } from './src/rendering/noiseTexture.ts';
    Object.defineProperty(globalThis,'location',{value:{search:${JSON.stringify(query)}}});
    const {createGroundMaterial}=await import('./src/rendering/groundMaterial.ts');
    const {LAYERS}=await import('./src/rendering/groundTextures.ts');
    const report=[];
    for(const forceWebGL of [false,true]){
      const canvas={width:64,height:64,style:{},addEventListener(){},removeEventListener(){},setAttribute(){}};
      const renderer=new WebGPURenderer({canvas,forceWebGL});
      // Source generation only: no bindings manager/device has been initialized.
      renderer._bindings=undefined;
      const compressed=()=>new CompressedArrayTexture([{data:new Uint8Array(16*LAYERS.length),width:4,height:4}],4,4,LAYERS.length,RGBA_S3TC_DXT5_Format);
      const maps={albedoHeight:compressed(),surface:compressed()};
      const material=createGroundMaterial({atmosphere:{verdure:vec3(1),stars:float(0),daylight:float(1)},waves:{around:()=>vec3(0)},maps,noise:createNoiseTexture(16),field:new DataTexture(new Uint8Array(16),2,2),garden:{}},${JSON.stringify(kind)});
      const geometry=new PlaneGeometry();geometry.setAttribute('color',new BufferAttribute(new Float32Array(16).fill(.5),4));geometry.setAttribute('aSky',new BufferAttribute(new Float32Array(4).fill(1),1));
      const mesh=new Mesh(geometry,material),builder=renderer.backend.createNodeBuilder(mesh,renderer);
      builder.scene=new Scene();builder.camera=new PerspectiveCamera();builder.build();
      const source=builder.fragmentShader;
      const samples=(source.match(/\\b(?:textureSample(?:Grad|Level|Bias)?|texture(?:Grad|Lod)?)\\(/g)||[]).length;
      const arrays=(source.match(/\\b(?:texture_2d_array|sampler2DArray)\\b/g)||[]).length;
      report.push({backend:forceWebGL?'GLSL':'WGSL',samples,arrays,source});
    }
    console.log(JSON.stringify(report));
  `;
  const result=spawnSync(process.execPath,['--input-type=module','-e',code],{cwd:new URL('../',import.meta.url),encoding:'utf8',maxBuffer:2e6});
  assert.equal(result.status,0,result.stderr);assert.ok(!result.stderr.includes('THREE.'),result.stderr);
  return JSON.parse(result.stdout);
};
const original=shaderSource('?quality=medium&plainterrain&plainrock'), improved=shaderSource('?quality=medium&plainrock'), light=shaderSource('?quality=light'), lightOff=shaderSource('?quality=light&plainterrain');
for(let i=0;i<2;i++){
  const a=original[i], b=improved[i];
  assert.notEqual(a.source,b.source,'detail changes shader');
  assert.equal(a.samples,b.samples,'no added sampling instructions');
  assert.equal(a.arrays,b.arrays,'no added texture arrays');
  assert.equal(light[i].source,lightOff[i].source,'light mode has exactly the fallback shader');
  assert.equal(a.source,light[i].source,'original shader graph unchanged in light mode');
  console.log(`pass: ${a.backend} generation, ${a.samples} texture reads in both versions, Light equals original`);
}
const rock=shaderSource('?quality=high','rock'), rockOff=shaderSource('?quality=high&plainterrain','rock');
for(let i=0;i<2;i++)assert.equal(rock[i].source,rockOff[i].source,'special rock shaders unchanged');
console.log('pass: rock material unchanged (including carved and rim rocks)');
