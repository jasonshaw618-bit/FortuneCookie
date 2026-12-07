// The same projected surface drives the GPU and canvas renderers.
function makePaperStock(border){
  const stock=document.createElement('canvas');
  stock.width=1722;stock.height=222;
  const g=stock.getContext('2d');
  const pixels=g.createImageData(stock.width,stock.height);
  let seed=43;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  for(let y=0;y<stock.height;y++)for(let x=0;x<stock.width;x++){
    const i=4*(y*stock.width+x);
    const grain=(random()-.5)*10+Math.sin(y*.53+x*.006)*.7;
    pixels.data[i]=250+grain;pixels.data[i+1]=248+grain;pixels.data[i+2]=241+grain;pixels.data[i+3]=255;
  }
  g.putImageData(pixels,0,0);
  for(let i=0;i<7200;i++){
    const x=random()*stock.width,y=random()*stock.height;
    g.strokeStyle=i%3?'rgba(127,107,76,.09)':'rgba(255,255,255,.6)';
    g.lineWidth=.5+random();g.beginPath();g.moveTo(x,y);
    g.quadraticCurveTo(x+3,y+1,x+3+random()*10,y+(random()-.5)*6);g.stroke();
  }
  g.globalCompositeOperation='multiply';
  for(let j=0;j<3;j++)for(const y of [1,170])g.drawImage(border,j*574,y,574,51);
  g.globalCompositeOperation='source-over';
  const print=document.createElement('canvas');print.width=stock.width;print.height=stock.height;
  const ink=print.getContext('2d');let previous=null;
  return function printFortune(words){
    if(previous===words)return print;
    previous=words;ink.drawImage(stock,0,0);ink.fillStyle='#17130e';
    ink.textAlign='center';ink.textBaseline='alphabetic';
    ink.font='700 82px "Bona Nova"';
    const size=Math.min(82,82*stock.width*.79/Math.max(1,ink.measureText(words).width));
    ink.font='700 '+size+'px "Bona Nova"';
    const metrics=ink.measureText(words);
    ink.fillText(words,stock.width/2,(stock.height+metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2);
    return print;
  };
}
const ribbonCols=80,ribbonRows=8;
function paperSurface(layout,p,yaw,pitch){
  const {w,spread,sideSize,bob,small}=layout;
  // Anchor the strip inside the photographed hollows, under their front rims.
  function socket(side){
    const left=side<0,az=(left?.18:-.19)*p,ay=yaw+(left?-.22:.20)*p;
    // Bury both ends past the solid near lip. This leaves an actual
    // overlap even when depth and yaw shift the edge of the photograph.
    const u=left?.48:.54,v=left?.315:.285,aspect=left?534/860:468/860;
    const x=(u-.5)*aspect,y=.5-v,z=.10;
    const rx=x*Math.cos(ay)+z*Math.sin(ay),rz=-x*Math.sin(ay)+z*Math.cos(ay);
    const ry=y*Math.cos(pitch)-rz*Math.sin(pitch);
    const scale=sideSize/(1-(y*Math.sin(pitch)+rz*Math.cos(pitch))*.13);
    return [side*spread+(rx*Math.cos(az)-ry*Math.sin(az))*scale,
      side*w*.015*p+bob+(rx*Math.sin(az)+ry*Math.cos(az))*scale];
  }
  const a=socket(-1),b=socket(1),span=b[0]-a[0],height=Math.min(w*(small?.115:.085),86);
  const vertices=new Float32Array((ribbonCols+1)*(ribbonRows+1)*5);
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  const visibleWidth=clamp(span/(w*(small?.73:.635)),.025,1);
  // A soft sag runs between two sharper diagonal creases. Twist narrows the
  // paper at the mouths while the middle stays broad enough to read.
  function point(u,v){
    const t=v-.5,envelope=Math.sin(Math.PI*u);
    const left=Math.exp(-u*9),right=Math.exp(-(1-u)*9);
    const crease=u+.05*t;
    const ridge=Math.exp(-Math.abs(crease-.235)*14)-.77*Math.exp(-Math.abs(crease-.765)*17);
    const twist=.18+left*1.13-right*1.5+.22*Math.sin(2*Math.PI*u)+.42*ridge+pitch*.5;
    const flex=envelope*(.27+.73*p);
    const depth=height*(ridge*.37+Math.sin(2*Math.PI*u)*.11)*flex;
    const inset=Math.min(u,1-u);
    const tuck=Math.exp(-inset*inset/.0032);
    const endWidth=1-.44*tuck;
    const z=depth-t*height*endWidth*Math.sin(twist)-height*.085*tuck;
    const sag=height*flex*(.47+.21*Math.sin(2*Math.PI*u)+.14*ridge);
    return [a[0]+span*u+z*(.16+yaw*.63)*envelope,
      a[1]+(b[1]-a[1])*u-sag-t*height*endWidth*Math.cos(twist)+z*(.24+pitch)*envelope,z];
  }
  for(let j=0;j<=ribbonRows;j++)for(let i=0;i<=ribbonCols;i++){
    const u=i/ribbonCols,v=j/ribbonRows,q=point(u,v),du=point(u+.001,v),dv=point(u,v+.001);
    const ax=du[0]-q[0],ay=du[1]-q[1],az=du[2]-q[2],bx=dv[0]-q[0],by=dv[1]-q[1],bz=dv[2]-q[2];
    const nx=az*by-ay*bz,ny=ax*bz-az*bx,nz=ay*bx-ax*by,length=Math.hypot(nx,ny,nz)||1;
    const diffuse=(-.45*nx+.51*ny+.73*nz)/length;
    const contact=.30*Math.exp(-Math.pow(Math.min(u,1-u)/.065,2));
    const light=clamp(.78+.25*diffuse-contact,.57,1.04);
    vertices.set([q[0],q[1],light,.5+(u-.5)*visibleWidth,v],5*(j*(ribbonCols+1)+i));
  }
  return vertices;
}
function layoutCookie(w,h,p,bob){
  const small=w<=620;
  return {w,h,small,bob,wholeSize:Math.min(h*.72,w*(small?.58:.38)),
    sideSize:Math.min(h*.56,w*(small?.27:.21))*(1+.24*(1-p)),
    spread:w*(.045+(small?.345:.292)*p)};
}
// The masks follow the ragged near edge in the reference photographs.
// Only the rear wall of the cavity can be covered by emerging paper.
function frontRim(photo,left){
  const out=document.createElement('canvas');out.width=photo.width;out.height=photo.height;
  const c=out.getContext('2d');c.drawImage(photo,0,0);
  const path=left?[[.827,0],[.83,.035],[.80,.09],[.779,.15],[.736,.21],[.709,.25],[.718,.285],[.696,.30],[.704,.345],[.72,.39],[.754,.435],[.80,.47],[.874,.501],[.923,.522],[1,.48],[1,0]]:
    [[0,0],[.174,0],[.187,.077],[.20,.13],[.252,.199],[.295,.245],[.322,.301],[.302,.351],[.261,.39],[.214,.423],[.161,.46],[.105,.557],[0,.586]];
  c.globalCompositeOperation='destination-out';c.beginPath();
  path.forEach(([x,y],i)=>i?c.lineTo(x*out.width,y*out.height):c.moveTo(x*out.width,y*out.height));
  c.closePath();c.fill();return out;
}
