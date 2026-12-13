import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
const VERSION='1.0.0', CHANNEL='live';
document.getElementById('ver').textContent='v'+VERSION+' · '+CHANNEL;
const EYE=1.7, RADIUS=0.45, WALK=4.2, RUN=7.5;
const touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
if (touch) document.body.classList.add('touch');
const hint=document.getElementById('hint');
hint.textContent = touch ? 'Left stick to move · drag anywhere else to look' : 'Click to look · WASD to move · Shift to run · Esc to release mouse';
setTimeout(()=>{hint.style.opacity=0},6000);
const canvas=document.getElementById('c');
let renderer;
try { renderer=new THREE.WebGLRenderer({canvas,antialias:!touch,powerPreference:'high-performance'}); }
catch(e){ document.getElementById('msg').textContent='This device could not start 3D graphics.'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio||1, touch?1.5:2));
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene(); const SKY=0xa9c9e6;
scene.background=new THREE.Color(SKY); scene.fog=new THREE.Fog(SKY,70,320);
const camera=new THREE.PerspectiveCamera(72,1,0.1,600); camera.rotation.order='YXZ';
scene.add(new THREE.HemisphereLight(0xdfeeff,0x7d8a5a,1.9));
const sun=new THREE.DirectionalLight(0xfff0d8,2.3); sun.position.set(-60,90,40); scene.add(sun);
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
addEventListener('resize',resize); resize();
// ---- world data
let polys=[], bounds=[-1e9,1e9,-1e9,1e9], ready=false;
const S={x:0,z:0,yaw:-Math.PI/2,pitch:0};
const bar=document.querySelector('#bar i'), msg=document.getElementById('msg');
function start(){
  Promise.all([
    fetch('colliders.json').then(r=>r.json()),
    new Promise((res,rej)=>new GLTFLoader().load('walk.glb',res,e=>{ if(e.total) bar.style.width=(100*e.loaded/e.total)+'%'; },rej))
  ]).then(([col,gltf])=>{
    // map data uses x right, y forward(north); three uses z = -y
    bounds=col.bounds; S.x=col.spawn[0]; S.z=-col.spawn[1];
    polys=col.polys.map(p=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;p.forEach(q=>{a=Math.min(a,q[0]);c=Math.max(c,q[0]);b=Math.min(b,q[1]);d=Math.max(d,q[1]);});return {p,bb:[a-RADIUS,b-RADIUS,c+RADIUS,d+RADIUS]};});
    gltf.scene.traverse(o=>{ if(o.isMesh){ o.frustumCulled=true; const m=o.material; (Array.isArray(m)?m:[m]).forEach(mm=>{mm.roughness=1;mm.metalness=0;}); } });
    scene.add(gltf.scene);
    ready=true; const l=document.getElementById('load'); l.style.opacity=0; setTimeout(()=>l.remove(),500);
  }).catch(e=>{ msg.textContent='Could not load the map. Check your connection and reload.'; console.error('load failed',e); });
}
start();
// ---- collision (2D, map coordinates: mx = x, my = -z)
function segDist2(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay;let t=((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1);t=Math.max(0,Math.min(1,t));const x=ax+t*dx-px,y=ay+t*dy-py;return x*x+y*y;}
function inPoly(px,py,p){let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>py)!=(b[1]>py)&&px<(b[0]-a[0])*(py-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
function blocked(x,z){
  const mx=x,my=-z;
  if(mx<bounds[0]||mx>bounds[1]||my<bounds[2]||my>bounds[3]) return true;
  for(const q of polys){const b=q.bb; if(mx<b[0]||mx>b[2]||my<b[1]||my>b[3])continue;
    if(inPoly(mx,my,q.p))return true;
    const p=q.p; for(let i=0,j=p.length-1;i<p.length;j=i++) if(segDist2(mx,my,p[j][0],p[j][1],p[i][0],p[i][1])<RADIUS*RADIUS) return true; }
  return false;
}
function tryMove(dx,dz){ if(!blocked(S.x+dx,S.z))S.x+=dx; if(!blocked(S.x,S.z+dz))S.z+=dz; }
// ---- input
const keys=new Set(); const stickV={x:0,y:0};
addEventListener('keydown',e=>{keys.add(e.code); if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());
function look(dx,dy,k){S.yaw-=dx*k;S.pitch=Math.max(-1.35,Math.min(1.35,S.pitch-dy*k));}
let locked=false;
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===canvas;});
canvas.addEventListener('mousedown',e=>{ if(!touch && !locked && e.pointerType!=='touch') canvas.requestPointerLock?.(); });
document.addEventListener('mousemove',e=>{ if(locked) look(e.movementX,e.movementY,0.0022); });
let lookId=null,lx=0,ly=0;
canvas.addEventListener('pointerdown',e=>{ if(e.pointerType==='mouse')return; if(lookId===null){lookId=e.pointerId;lx=e.clientX;ly=e.clientY;try{canvas.setPointerCapture(e.pointerId);}catch(_){}} });
canvas.addEventListener('pointermove',e=>{ if(e.pointerId!==lookId)return; look(e.clientX-lx,e.clientY-ly,0.0055); lx=e.clientX;ly=e.clientY; });
const endLook=e=>{ if(e.pointerId===lookId) lookId=null; };
canvas.addEventListener('pointerup',endLook); canvas.addEventListener('pointercancel',endLook);
// joystick
const stick=document.getElementById('stick'), knob=document.getElementById('knob'); let stickId=null; const MAXR=46;
function stickMove(e){const r=stick.getBoundingClientRect();let dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);const d=Math.hypot(dx,dy);if(d>MAXR){dx*=MAXR/d;dy*=MAXR/d;}
  knob.style.transform='translate('+dx+'px,'+dy+'px)'; stickV.x=dx/MAXR; stickV.y=dy/MAXR;}
stick.addEventListener('pointerdown',e=>{ if(stickId!==null)return; stickId=e.pointerId; try{stick.setPointerCapture(e.pointerId);}catch(_){} stickMove(e); e.preventDefault(); });
stick.addEventListener('pointermove',e=>{ if(e.pointerId===stickId) stickMove(e); });
const endStick=e=>{ if(e.pointerId!==stickId)return; stickId=null; knob.style.transform=''; stickV.x=stickV.y=0; };
stick.addEventListener('pointerup',endStick); stick.addEventListener('pointercancel',endStick);
['touchstart','touchmove'].forEach(t=>document.addEventListener(t,e=>{ if(e.cancelable) e.preventDefault(); },{passive:false}));
document.getElementById('reset').addEventListener('click',()=>{ if(!ready)return; S.x=spawnX; S.z=spawnZ; S.yaw=-Math.PI/2; S.pitch=0; });
let spawnX=0,spawnZ=0; const _t=setInterval(()=>{ if(ready){spawnX=S.x;spawnZ=S.z;clearInterval(_t);} },100);
// ---- loop
const clock=new THREE.Clock();
renderer.setAnimationLoop(()=>{
  const dt=Math.min(clock.getDelta(),0.05);
  if(ready){
    let fx=0,fy=0; if(keys.has('KeyW')||keys.has('ArrowUp'))fy-=1; if(keys.has('KeyS')||keys.has('ArrowDown'))fy+=1; if(keys.has('KeyA'))fx-=1; if(keys.has('KeyD'))fx+=1;
    if(keys.has('ArrowLeft'))S.yaw+=1.8*dt; if(keys.has('ArrowRight'))S.yaw-=1.8*dt;
    fx+=stickV.x; fy+=stickV.y; const m=Math.hypot(fx,fy);
    if(m>0.05){ if(m>1){fx/=m;fy/=m;}
      const run=keys.has('ShiftLeft')||keys.has('ShiftRight')||(stickId!==null&&m>0.92);
      const sp=(run?RUN:WALK)*dt, s=Math.sin(S.yaw), c=Math.cos(S.yaw);
      tryMove((fx*c+fy*s)*sp,(fy*c-fx*s)*sp); }
  }
  camera.position.set(S.x,EYE,S.z); camera.rotation.set(S.pitch,S.yaw,0);
  renderer.render(scene,camera);
});
window.__walk={get pos(){return {x:S.x,z:S.z,y:EYE,yaw:S.yaw,pitch:S.pitch};},get ready(){return ready;},bounds:()=>bounds,version:VERSION};
if('serviceWorker' in navigator && location.protocol!=='file:') navigator.serviceWorker.register('sw.js').catch(()=>{});
