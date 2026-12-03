const fs = require('fs'), vm = require('vm'), assert = require('assert');
for (const scale of [1, 1.5]) {
 const objects = {}, commands = [];
 let palette, nativeX = 0, nativeY = 0, pressed, normalOrders = 0, updates = 0;
 const object = name => objects[name] ||= {
  caption:'', hidden:false, enabled:true, size:'',
  getComputedSize() {
   if(name === 'paveRoot') return {left:0,top:0,right:1400,bottom:900};
   const a = this.size ? this.size.split(' ').map(Number) : [0,0,0,0];
   return {left:a[0],top:a[1],right:a[2],bottom:a[3]};
  }
 };
 const catalog = JSON.parse(fs.readFileSync('decorate_city/simulation/data/pavements/catalog.json'));
 const context = vm.createContext({
  Engine: {
   ReadJSONFile:()=>catalog, GetGUIObjectByName:object, ConfigDB_GetValue:()=>String(scale),
   GetPlayerID:()=>1, PostNetworkCommand:cmd=>commands.push(cmd),
   GuiInterfaceCall:(name)=> name === 'GetAllBuildableEntities' ? ['structures/athen/paviment'] :
    name === 'PavementState' ? {revision:0,undo:1,villager:true} : {cost:{},valid:true},
   GetTerrainAtScreenPoint:(x,y)=>{
    assert(!palette.containsPointer({x,y}), 'UI click was projected onto the terrain');
    return {x:x/scale,z:y/scale};
   }
  },
  handleInputBeforeGui:()=>false,
  handleInputAfterGui:ev=>{ if(ev.type==='mousebuttondown') ++normalOrders; return false; },
  startBuildingPlacement:()=>{}, onTick:()=>{},
  placementSupport:{Reset(){}}, inputState:0, INPUT_NORMAL:0,
  g_Selection:{toList:()=>[1]}, GetEntityState:()=>({player:1,builder:true}),
  SDL_BUTTON_LEFT:1, SDL_BUTTON_RIGHT:3,
  mouseX:0,mouseY:0,mouseIsOverObject:false
 });
 vm.runInContext(fs.readFileSync('decorate_city/simulation/helpers/PavementBrush.js','utf8'),context);
 vm.runInContext(fs.readFileSync('decorate_city/gui/session/zz_pavement_palette.js','utf8'),context);
 palette = context.g_PavementPalette;
 palette.init(); palette.active = true; palette.entities=[1]; palette.move(100,100);
 const controls = [
  ['Texture[2]',443,76,509,142], ['Erase',99,40,181,70],
  ['round[0]',17,77,62,111], ['Next',886,219,948,245],
  ['Minimize',896,3,925,27], ['Close',929,3,956,27]
 ];
 function hit(x,y) {
  if(!palette.active || !palette.containsPointer({x:x*scale,y:y*scale})) return null;
  const a=x-palette.left,b=y-palette.top;
  const control=controls.find(([,l,t,r,d])=>a>=l&&a<r&&b>=t&&b<d&&(!palette.minimized||t<30));
  return control ? 'pave'+control[0] : 'paveWindow';
 }
 // Match CGUIManager: the before hook sees the PREVIOUS native cursor.
 // Native CGUI updates cursor/buttons only when the before hook returns false.
 function dispatch(type,x,y,button) {
  const ev={type,x:x*scale,y:y*scale,button};
  const previous=hit(nativeX,nativeY);
  if(context.handleInputBeforeGui(ev,previous ? object(previous):null)) {
   assert.notEqual(type,'mousemotion','Native GUI mouse tracking was intercepted');
   return;
  }
  nativeX=x;nativeY=y;++updates;
  const target=hit(x,y);
  if(type==='mousebuttondown' && target && target!=='paveWindow') {pressed=target;return;}
  if(type==='mousebuttonup') {
   const chosen=pressed;pressed=undefined;
   if(chosen && chosen===target) {object(chosen).onPress();return;}
  }
  context.handleInputAfterGui(ev);
 }
 function click(name) {
  const [,l,t,r,b]=controls.find(c=>c[0]===name);
  const x=palette.left+(l+r)/2,y=palette.top+(t+b)/2;
  dispatch('mousemotion',x,y);
  dispatch('mousebuttondown',x,y,1);dispatch('mousebuttonup',x,y,1);
 }
 function stroke() {
  dispatch('mousemotion',20,500);dispatch('mousebuttondown',20,500,1);
  dispatch('mousemotion',70,530);dispatch('mousebuttonup',70,530,1);
 }
 stroke();
 assert.equal(commands.filter(c=>c.type==='pavement-stroke').length,1);
 click('Texture[2]');
 assert.equal(palette.template,catalog[2].template,'Texture did not receive real click');
 click('Erase');assert.equal(palette.tool,'erase');
 click('round[0]');assert.equal(palette.size,0);
 click('Next');assert.equal(palette.page,1);
 assert.equal(commands.filter(c=>c.type==='pavement-stroke').length,1,'Clicking controls painted the game');
 // Delayed down without a motion: before receives a stale palette hover.
 dispatch('mousebuttondown',20,500,1);dispatch('mousebuttonup',20,500,1);
 assert.equal(commands.filter(c=>c.type==='pavement-stroke').length,2);
 click('Minimize');assert(palette.minimized && palette.active);
 click('Minimize');assert(!palette.minimized);
 // Drag the window; motions must still update CGUI's cached pointer.
 dispatch('mousebuttondown',palette.left+300,palette.top+15,1);
 dispatch('mousemotion',palette.left+340,palette.top+55);
 dispatch('mousebuttonup',palette.left+300,palette.top+15,1);
 click('Texture[2]');assert.equal(palette.template,catalog[20].template);
 assert.equal(commands.filter(c=>c.type==='pavement-stroke').length,2);
 assert.equal(normalOrders,0,'Painting leaked into ordinary unit controls');
 assert(updates>0);
 click('Close');assert(!palette.active);
}
console.log('PASSED: world stroke -> real GUI dispatch, texture/tool/size/page clicks, stale-hover fallback, minimize/restore, window drag, no click-through, at GUI scales 1 and 1.5');
