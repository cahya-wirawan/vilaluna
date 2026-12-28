// Offline shader generation for both renderer backends. Does not execute a GPU.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const shaderSource = (query,kind='terrain',naturalRock=false) => {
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
      const material=createGroundMaterial({atmosphere:{verdure:vec3(1),stars:float(0),daylight:float(1)},waves:{around:()=>vec3(0)},maps,noise:createNoiseTexture(16),field:new DataTexture(new Uint8Array(16),2,2),garden:{}},${JSON.stringify(kind)}, {naturalRock:${JSON.stringify(naturalRock)}});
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

for (const [kind,natural] of [['terrain',false],['rock',true],['rock',false]]) {
  const on=shaderSource('?quality=medium&plainterrain',kind,natural);
  const off=shaderSource('?quality=medium&plainterrain&plainrock',kind,natural);
  const light=shaderSource('?quality=light&plainterrain',kind,natural);
  for(let i=0;i<2;i++){
    const a=on[i], b=off[i], enabled=kind==='terrain'||natural;
    assert.equal(a.source!==b.source,enabled);
    assert.equal(a.samples-b.samples,enabled?2:0,'bounded sampling overhead');
    assert.equal(a.arrays,b.arrays,'no additional texture arrays');
    assert.equal(light[i].source,b.source,'Light uses baseline shader');
    console.log(`pass: ${kind} (natural=${natural}) ${a.backend}: ${b.samples} → ${a.samples} reads, no extra arrays, Light uses baseline`);
  }
}
