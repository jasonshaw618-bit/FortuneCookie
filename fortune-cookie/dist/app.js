const stage=document.querySelector('#stage'),action=document.querySelector('#action');
let words='';
const background=new Image();
let lastBob=0;
const save=document.querySelector('#save');
const announce=document.querySelector('#announcement'),canvas=document.querySelector('#surface');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let bag=[],last=-1;
try {
  const saved=JSON.parse(localStorage.getItem('english-cookie-deck-v1'));
  if(saved && Array.isArray(saved.bag) && Number.isInteger(saved.last) && saved.last>=0 && saved.last<fortunes.length &&
    new Set(saved.bag).size===saved.bag.length && saved.bag.every(i=>Number.isInteger(i)&&i>=0&&i<fortunes.length&&i!==saved.last)){
    bag=saved.bag;last=saved.last;
  }
} catch {}
function drawFortune(){
  if(!bag.length){
    bag=fortunes.map((_,i)=>i);
    for(let i=bag.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];
    }
    if(bag.at(-1)===last) [bag[0],bag[bag.length-1]]=[bag.at(-1),bag[0]];
  }
  last=bag.pop();
  try{localStorage.setItem('english-cookie-deck-v1',JSON.stringify({bag,last}));}catch{}
  return fortunes[last];
}
let crumbs;
let draw=null,p=0,target=0,yaw=0,pitch=0,aimX=0,aimY=0,phase='closed',gesture=null;
function open(){
  if(phase!=='closed')return;
  if(!reduced.matches)crumbs.burst();
  words=drawFortune();phase='opening';target=1;action.disabled=true;
}
function updateSlip(){
  save.download='fortune-'+String(last+1).padStart(3,'0')+'.png';
  save.href='#';
  announce.textContent=words;
}
// Composite only artwork layers. Use their layout boxes so CSS cover cropping,
 // scene placement and viewport orientation agree with the displayed page.
function screenPNG(){
  const output=document.createElement('canvas');
  const density=Math.min(window.devicePixelRatio||1,2);
  output.width=Math.round(innerWidth*density);
  output.height=Math.round(innerHeight*density);
  const ctx=output.getContext('2d');
  ctx.scale(density,density);
  const page=document.querySelector('main').getBoundingClientRect();
  const scale=Math.max(page.width/background.naturalWidth,page.height/background.naturalHeight);
  const width=background.naturalWidth*scale,height=background.naturalHeight*scale;
  ctx.drawImage(background,page.left+(page.width-width)/2,page.top+(page.height-height)/2,width,height);
  const shadow=stage.querySelector('.shadow');
  const box=shadow.getBoundingClientRect();
  ctx.save();
  ctx.filter='blur(5px)';
  ctx.globalAlpha=Number(getComputedStyle(shadow).opacity);
  ctx.translate(box.left+box.width/2,box.top+box.height/2);
  ctx.scale(box.width/2,box.height/2);
  const shade=ctx.createRadialGradient(0,0,0,0,0,1);
  shade.addColorStop(0,'#56433544');shade.addColorStop(1,'#56433500');
  ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
  // WebGL may discard a presented drawing buffer. Read it in the same task
  // as the redraw, using the pose from the last animation frame.
  draw(p,reduced.matches?0:yaw,reduced.matches?0:pitch,lastBob,words);
  for(const layer of stage.querySelectorAll('canvas')){
    const rect=layer.getBoundingClientRect();
    ctx.drawImage(layer,rect.left,rect.top,rect.width,rect.height);
  }
  return output.toDataURL('image/png');
}
save.addEventListener('click',()=>{if(phase==='open')save.href=screenPNG()});
action.onclick=()=>{
  if(phase!=='open')return open();
  phase='closed';
  p=target=0;
  yaw=pitch=aimX=aimY=0;
  gesture=null;
  words='';
  crumbs.clear();
  save.hidden=true;
  save.removeAttribute('href');
  announce.textContent='';
  action.textContent='Tap or drag to crack';
  action.classList.remove('draw-again');
};
stage.onpointerdown=e=>{
  if(!draw||!e.isPrimary||e.button!==0||phase!=='closed')return;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY};stage.setPointerCapture(e.pointerId);
};
stage.onpointermove=e=>{
  const r=stage.getBoundingClientRect();
  aimX=((e.clientX-r.left)/r.width-.5)*.85;aimY=(.5-(e.clientY-r.top)/r.height)*.45;
  if(!gesture||e.pointerId!==gesture.id||phase!=='closed')return;
  const delta=Math.abs(e.clientX-gesture.x);
  aimX+=Math.min(.16,delta/stage.clientWidth*.4);
  if(delta>Math.min(66,r.width*.12))open();
};
stage.onpointerup=e=>{
  if(!gesture||e.pointerId!==gesture.id)return;
  if(Math.abs(e.clientY-gesture.y)<42)open();
  if(phase==='closed')target=0;
  gesture=null;
};
stage.onpointercancel=()=>{gesture=null;if(phase==='closed')target=0};
stage.onpointerleave=()=>{aimX=0;aimY=0};
const assetURL=name=>'assets/'+name;
async function initialize(){
  await document.fonts.load('700 20px "Bona Nova"');
  const backgroundStyle=getComputedStyle(document.querySelector('main')).backgroundImage;
  background.src=backgroundStyle.slice(4,-1).replace(/^["']|["']$/g,'');
  await background.decode();
  const photos={};
  await Promise.all(['whole','left','right','border','crumbs'].map(async name=>{
    const photo=new Image();photo.src=assetURL(name==='border'?'key-border.svg':name+'.webp');
    await photo.decode();photos[name]=photo;
  }));
  photos.leftRim=frontRim(photos.left,true);photos.rightRim=frontRim(photos.right,false);
  crumbs=makeCrumbs(document.querySelector('#crumb-layer'),photos.crumbs);
  const print=makePaperStock(photos.border);

  function fallback(){
    const layer=document.createElement('canvas');canvas.replaceWith(layer);
    draw=makeCanvasRenderer(layer,photos,print);
  }
  try{draw=await makeCookieRenderer(canvas,photos,print)}catch{fallback()}
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()},{once:true});
  action.disabled=false;stage.classList.add('ready');requestAnimationFrame(frame);
}
initialize().catch(()=>{announce.textContent='The artwork could not load. Please reload.'});
let prior=0;
function frame(t){
  const dt=Math.min(.05,(t-prior)/1000);prior=t;
  const ease=reduced.matches?1:1-Math.exp(-dt*7);
  p+=(target-p)*ease;yaw+=(aimX-yaw)*ease;pitch+=(aimY-pitch)*ease;
  if(Math.abs(target-p)<.003)p=target;
  stage.style.setProperty('--p',p);
  const bob=reduced.matches?0:Math.sin(t/1650)*2.4;
  lastBob=bob;
  crumbs.draw(t);
  if(draw)draw(p,reduced.matches?0:yaw,reduced.matches?0:pitch,bob,words);
  if(phase==='opening'&&p===1){
    phase='open';
    action.disabled=false;
    action.textContent='Crack a new one';
    action.classList.add('draw-again');
    updateSlip();
    save.hidden=false;
  }
  requestAnimationFrame(frame);
}
