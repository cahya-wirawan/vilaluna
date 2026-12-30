// Build actual shader graphs with mock geometry and lighting. No GPU or browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const build = query => {
  const result = spawnSync(process.execPath, ['--input-type=module','-e',`
    import { WebGPURenderer, Mesh, PlaneGeometry, Scene, PerspectiveCamera, BufferAttribute, DataTexture, Vector4, CompressedArrayTexture, RGBA_S3TC_DXT5_Format } from 'three/webgpu';
    import { vec3,float,texture,uniform,uniformArray } from 'three/tsl';
    Object.defineProperty(globalThis,'location',{value:{search:${JSON.stringify(query)}}});
    const {createNoiseTexture}=await import('./src/rendering/noiseTexture.ts');
    const {Wind}=await import('./src/rendering/wind.ts');
    const {LAYERS}=await import('./src/rendering/groundTextures.ts');
    const {createGroundMaterial}=await import('./src/rendering/groundMaterial.ts');
    const {CaveLight}=await import('./src/rendering/caveLight.ts');
    const {Underwater}=await import('./src/rendering/underwater.ts');
    const {createSkinMaterial}=await import('./src/rendering/skinMaterial.ts');
    const {createWaterMaterial,createFallMaterial}=await import('./src/rendering/waterMaterials.ts');
    const {createCrystalMaterial,createCaveRootMaterial}=await import('./src/rendering/caveMaterials.ts');
    const {createWeedMaterial,createDeepRootMaterial}=await import('./src/rendering/deepMaterials.ts');
    const {createWhaleMaterial,createWhaleState,createLanternMaterial}=await import('./src/rendering/deepAnimalMaterials.ts');
    const {createStriderMaterial}=await import('./src/rendering/striderMaterial.ts');
    const {createFishMaterial}=await import('./src/rendering/fishMaterial.ts');
    const {createMothMaterial}=await import('./src/rendering/mothMaterial.ts');
    const {createRayMaterial}=await import('./src/rendering/rayMaterial.ts');
    const {createSnailMaterial}=await import('./src/rendering/snailMaterial.ts');
    const {createTumblerMaterial}=await import('./src/rendering/tumblerMaterial.ts');
    const {createBloomtailMaterial}=await import('./src/rendering/bloomtailMaterial.ts');
    const {ROWS}=await import('./src/wildlife/striderBody.ts');
    const noise=createNoiseTexture(32), ripples=noise, clock=uniform(0);
    const atmosphere={verdure:vec3(1),stars:float(0),daylight:float(1),brightness:float(1),enclosed:float(0),fogNode:()=>vec3(.3),lampDirection:vec3(0,1,0),radiance:()=>vec3(.8),cooled:(light)=>light};
    const waves={around:()=>vec3(0),within:()=>vec3(0),amount:float(1)};
    const wind=new Wind(noise);
    const compressed=()=>new CompressedArrayTexture([{data:new Uint8Array(16*LAYERS.length),width:4,height:4}],4,4,LAYERS.length,RGBA_S3TC_DXT5_Format);
    const shading={atmosphere,waves,wind,noise,ripples,clock,maps:{albedoHeight:compressed(),surface:compressed()},field:new DataTexture(new Uint8Array(16),2,2),garden:{floor:()=>float(0)},reflection:{enabled:false},poured:uniform(new Vector4()),rings:uniformArray([new Vector4()]),ringCount:1};
    const report=[];
    for(const forceWebGL of [false,true]){
      const canvas={width:64,height:64,style:{},addEventListener(){},removeEventListener(){},setAttribute(){}};
      const renderer=new WebGPURenderer({canvas,forceWebGL}); renderer._bindings=undefined;
      const water=new Underwater(atmosphere,shading), cave=new CaveLight(1);
      const materials=[
        createFallMaterial(shading), createCrystalMaterial(cave,shading),createCaveRootMaterial(cave,shading,uniform(0),uniform(0)),
        createWeedMaterial(water,noise),createDeepRootMaterial(water,noise),createWhaleMaterial(water,noise,createWhaleState()),createLanternMaterial(water,noise),
        createWaterMaterial(shading), createSkinMaterial(shading),
        createStriderMaterial(shading,uniformArray(Array.from({length:ROWS},()=>new Vector4()))),
        createFishMaterial(shading,texture(noise),4),createMothMaterial(shading,{place:texture(noise),flight:texture(noise),width:4}),
        createRayMaterial(shading),createSnailMaterial(shading),createTumblerMaterial(shading),createBloomtailMaterial(shading),
        createGroundMaterial(shading,'island',{naturalRock:true}),
        createGroundMaterial(shading,'cave',{naturalRock:true,lamps:new CaveLight(1)}),
        createGroundMaterial(shading,'deep',{naturalRock:true,water:new Underwater(atmosphere,shading)})
      ];
      for(const material of materials){
        const geometry=new PlaneGeometry();
        for(const [a,s] of Object.entries({iPlace:4,iForm:4,iMore:4,iTurn:4,iPose:4,iLook:4,iTail:4,iWho:1,aPart:4,aMore:4,aTint:4,aVein:4,aSway:4,aFish:4,aWing:4,color:4,aSky:1,aWater:4,aFlow:2,aFall:4,aSide:4,aRoot:4,iFoot:4,iAxis:4,aEdge:2,iAt:4,iOwn:1,aBody:4,skinIndex:4,skinWeight:4})){
          if(material.name==='crystal' && a==='iMore'){geometry.setAttribute(a,new BufferAttribute(new Float32Array(12).fill(.5),3));continue;}
          geometry.setAttribute(a,new BufferAttribute(a==='skinIndex'?new Uint16Array(4*s):new Float32Array(4*s).fill(.5),s));
        }
        try {
          const builder=renderer.backend.createNodeBuilder(new Mesh(geometry,material),renderer); builder.scene=new Scene();builder.camera=new PerspectiveCamera();builder.build();
          const source=builder.fragmentShader, vertex=builder.vertexShader;
          const reads=s=>(s.match(/\\b(?:textureSample(?:Grad|Level|Bias)?|texture(?:Grad|Lod)?)\\(/g)||[]).length;
          report.push({name:material.name,backend:forceWebGL?'GLSL':'WGSL',samples:reads(source),vertexSamples:reads(vertex),source});
        } catch(e){throw new Error(material.name+': '+e.stack);}
      }
    }
    console.log(JSON.stringify(report));
  `],{cwd:new URL('../',import.meta.url),encoding:'utf8',maxBuffer:12e6});
  assert.equal(result.status,0,result.stderr);
  assert.ok(!result.stderr.includes('THREE.'),result.stderr);
  return JSON.parse(result.stdout);
};
const off='&plainrock&plainwater&plainwildlife&plainskin';
const on=build('?quality=medium'), baseline=build('?quality=medium'+off), light=build('?quality=light'), lightOff=build('?quality=light'+off);
for(let i=0;i<on.length;i++){
  const a=on[i], b=baseline[i];
  assert.equal(a.name,b.name);
  assert.notEqual(a.source,b.source,a.name+' detail changes shader');
  assert.equal(light[i].source,lightOff[i].source,a.name+' Light fallback');
  assert.equal(a.vertexSamples,b.vertexSamples,a.name+' no new vertex reads');
  const extra=['island','cave'].includes(a.name)?2:0;
  assert.equal(a.samples-b.samples,extra,a.name+' fragment read budget');
  console.log(`pass: ${a.name} ${a.backend}: ${b.samples} → ${a.samples} reads, Light fallback unchanged`);
}
