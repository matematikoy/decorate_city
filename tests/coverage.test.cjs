const fs=require('fs'),vm=require('vm'),assert=require('assert');
const context=vm.createContext({Engine:{}});
vm.runInContext(fs.readFileSync('decorate_city/simulation/helpers/PavementBrush.js','utf8'),context);
const b=context.PavementBrush;
for(let trial=0;trial<500;++trial){
 const record={owner:1,source:b.base,cx:10,cz:11,rotation:trial%24,softness:trial%32};
 const records={};
 for(let z=-1;z<=1;++z)for(let x=-1;x<=1;++x){
  const r={...record,cx:record.cx+x,cz:record.cz+z,mask:Math.floor(Math.random()*33554432)};
  records[b.key(r)]=r;
 }
 const invalid=!!(trial%2),selected=!!(trial%3),rgba=b.encode(record,records,invalid,selected);
 const words=rgba.slice(0,3).map(x=>Math.fround(Math.round(x*65536)/65536)*512);
 for(let z=-1;z<6;++z)for(let x=-1;x<6;++x){
  const dx=Math.floor(x/5),dz=Math.floor(z/5),r=records[b.key(record,record.cx+dx,record.cz+dz)];
  const expected=!!(r.mask & 1<<((z-dz*5)*5+x-dx*5));
  const bit=(z+1)*7+x+1;
  assert.equal(!!(Math.floor(words[Math.floor(bit/24)]/2**(bit%24))%2),expected);
 }
 assert.equal(Math.floor(words[2]/2)%32,record.rotation);
 assert.equal(Math.floor(words[2]/64)%32,record.softness);
 assert.equal(!!(Math.floor(words[2]/2048)%2),invalid);
 assert.equal(!!(Math.floor(words[2]/4096)%2),selected);
}
const brush=(shape,size,points)=>b.raster(b.normalize({shape,size,points}));
for(let size=0;size<5;++size){
 const p=[{x:100,z:100}];
 const round=Object.values(brush('round',size,p)).reduce((n,m)=>n+b.count(m),0);
 const square=Object.values(brush('square',size,p)).reduce((n,m)=>n+b.count(m),0);
 assert(round>0&&round<square,'Round and square brush presets should differ');
}
const long=brush('round',0,[{x:0,z:0},{x:40,z:0}]);
for(let x=0;x<60;++x){
 const cell=Math.floor(x/5),mask=long[cell+',0']||0;
 assert(mask & 1 << (x%5),'Continuous stroke contains an unpainted gap');
}
assert(!b.normalize({points:[{x:NaN,z:1}]}));
console.log('PASSED: 500 native fixed/float mask roundtrips, all 10 brush presets, continuous stroke and invalid input');
