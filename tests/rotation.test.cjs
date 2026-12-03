const fs=require('fs'),vm=require('vm'),assert=require('assert');
const context=vm.createContext({Engine:{}});
vm.runInContext(fs.readFileSync('decorate_city/simulation/helpers/PavementBrush.js','utf8'),context);
const brush=context.PavementBrush;
const raster=(shape,rotation)=>brush.raster(brush.normalize({shape,rotation,size:2,points:[{x:100.425,z:100.425}]}));
const pixels=cells=>{
 const set=new Set();
 for(const [key,mask] of Object.entries(cells)){
  const [cx,cz]=key.split(',').map(Number);
  for(let bit=0;bit<25;++bit)if(mask&1<<bit)set.add((cx*5+bit%5)+','+(cz*5+Math.floor(bit/5)));
 }
 return [...set].sort();
};
const initial=pixels(raster('square',0)),turned=pixels(raster('square',3));
assert.notDeepEqual(initial,turned,'45 degrees only changed the texture; square footprint stayed unchanged');
assert.deepEqual(initial,pixels(raster('square',6)),'A square rotated 90 degrees should have the same footprint');
assert.deepEqual(pixels(raster('round',0)),pixels(raster('round',3)),'Rotating a round brush changed its circular outline');
const hit=(rotation,x,z)=>{
 const set=new Set(pixels(raster('square',rotation)));
 return set.has(Math.floor(x/brush.unit)+','+Math.floor(z/brush.unit));
};
assert(!hit(0,108.8,100.4)&&hit(3,108.8,100.4),'Turned square was clipped to its old bounding box');
assert(hit(0,106,106)&&!hit(3,106,106),'Old square corner remained painted at 45 degrees');
assert(Math.abs(initial.length-turned.length)/initial.length<0.1,'Rotation changed the area excessively');
console.log('PASSED: rotated square geometry, unclipped corners, 90-degree symmetry, circular brush invariance and area consistency');
