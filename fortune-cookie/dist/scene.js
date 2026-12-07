// Front and back surfaces follow the photographed outline. Their depth comes
// from the distance to the silhouette and the photographed fold.
async function makeCookieRenderer(canvas,photos,print) {
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
  if(!gl) return makeCanvasRenderer(canvas,photos,print);
  function shader(type,source){
    const obj=gl.createShader(type);gl.shaderSource(obj,source);gl.compileShader(obj);
    if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(obj));
    return obj;
  }
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`
    attribute vec3 pos;attribute vec2 uv;varying vec2 texcoord;varying float light;
    uniform bool paperMode;uniform vec2 resolution,center;uniform vec3 angle;uniform float size;
    void main(){
      if(paperMode){
        gl_Position=vec4(pos.xy*2./resolution,0.,1.);
        texcoord=uv;light=pos.z;return;
      }
      vec3 c=cos(angle),s=sin(angle);
      vec3 p=vec3(pos.x*c.y+pos.z*s.y,pos.y,-pos.x*s.y+pos.z*c.y);
      p=vec3(p.x,p.y*c.x-p.z*s.x,p.y*s.x+p.z*c.x);
      p.xy=mat2(c.z,s.z,-s.z,c.z)*p.xy;
      p.xy*=size/(1.-p.z*.13);
      gl_Position=vec4((p.xy+center)*2./resolution,-p.z*.5,1.);
      texcoord=uv;light=clamp(.99+sin(angle.y)*pos.x*.26+min(pos.z,0.)*.40,.78,1.07);
    }`));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
    precision mediump float;uniform sampler2D photo;uniform float fade;
    varying vec2 texcoord;varying float light;
    void main(){vec4 c=texture2D(photo,texcoord);if(c.a<.12)discard;float a=c.a*fade;gl_FragColor=vec4(c.rgb*light*a,a);}
  `));
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('WebGL link failed');
  gl.useProgram(program);
  const uniforms=Object.fromEntries(['paperMode','resolution','center','angle','size','fade'].map(n=>[n,gl.getUniformLocation(program,n)]));
  const position=gl.getAttribLocation(program,'pos'),uv=gl.getAttribLocation(program,'uv');
  gl.enableVertexAttribArray(position);gl.enableVertexAttribArray(uv);gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  async function load(name){
    const img=photos[name];
    const cols=96,rows=Math.round(cols*img.height/img.width),stride=cols+1,total=stride*(rows+1);
    const sample=document.createElement('canvas');sample.width=stride;sample.height=rows+1;
    const ctx=sample.getContext('2d');ctx.drawImage(img,0,0,stride,rows+1);
    const pixels=ctx.getImageData(0,0,stride,rows+1).data;
    const distance=new Float32Array(total);
    for(let i=0;i<total;i++) distance[i]=pixels[i*4+3]>100?Math.min(i%stride,cols-i%stride,Math.floor(i/stride),rows-Math.floor(i/stride)):0;
    for(let i=stride+1;i<total;i++)distance[i]=Math.min(distance[i],1+distance[i-1],1+distance[i-stride]);
    for(let i=total-stride-2;i>=0;i--)distance[i]=Math.min(distance[i],1+distance[i+1],1+distance[i+stride]);
    const vertices=[],indices=[];
    // The photograph already contains the rear wall inside each opening.
    // Duplicating that wall on a second depth surface closes the cavity at
    // oblique angles, especially when the front rim is drawn over the paper.
    const surfaces=name==='whole'?[1,-1]:[1];
    for(const side of surfaces)for(let i=0;i<total;i++){
      const u=(i%stride)/cols,v=Math.floor(i/stride)/rows;
      const thickness=Math.sqrt(distance[i]/cols)*(.38+.24*pixels[4*i+1]/255);
      const depth=name==='whole'?side*thickness:thickness*.50;
      vertices.push((u-.5)*img.width/img.height,.5-v,depth,u,v);
    }
    for(let face=0;face<surfaces.length;face++){
      const offset=face*total;
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
        const i=offset+y*stride+x;
        indices.push(i,i+1,i+stride,i+1,i+stride+1,i+stride);
      }
    }
    const vertex=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vertex);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    const index=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    function texture(image){
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);return tex;
    }
    const tex=texture(img),rim=name==='whole'?null:texture(photos[name+'Rim']);
    return {vertex,index,tex,rim,length:indices.length};
  }
  const [whole,left,right]=await Promise.all(['whole','left','right'].map(load));
  const ribbonVertex=gl.createBuffer(),ribbonIndex=gl.createBuffer(),paperTex=gl.createTexture();
  const faces=[],stride=ribbonCols+1;
  for(let y=0;y<ribbonRows;y++)for(let x=0;x<ribbonCols;x++){
    const i=y*stride+x;faces.push(i,i+1,i+stride,i+1,i+stride+1,i+stride);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ribbonIndex);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(faces),gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D,paperTex);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  for(const mode of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,mode,gl.LINEAR);
  let printed=null;
  return function draw(p,yaw,pitch,bob,words){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
    gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(uniforms.resolution,w,h);
    function piece(mesh,x,y,size,az,ay,fade,lip=false){
      if(fade<=0)return;
      gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertex);gl.vertexAttribPointer(position,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,20,12);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.index);gl.bindTexture(gl.TEXTURE_2D,lip?mesh.rim:mesh.tex);
      gl.uniform2f(uniforms.center,x,y);gl.uniform1f(uniforms.size,size);gl.uniform1f(uniforms.fade,fade);
      gl.uniform3f(uniforms.angle,pitch,ay,az);gl.drawElements(gl.TRIANGLES,mesh.length,gl.UNSIGNED_SHORT,0);
    }
    const layout=layoutCookie(w,h,p,bob);
    const {wholeSize,sideSize,spread}=layout;
    gl.uniform1i(uniforms.paperMode,0);gl.enable(gl.DEPTH_TEST);
    piece(whole,0,bob,wholeSize,-.14-.07*p,yaw,Math.max(0,1-p*9));
    if(p===0)return;
    const alpha=Math.min(1,p*9);
    function halves(lip){
      piece(left,-spread,-w*.015*p+bob,sideSize,.18*p,yaw-.22*p,alpha,lip);
      piece(right,spread,w*.015*p+bob,sideSize,-.19*p,yaw+.2*p,alpha,lip);
    }
    halves(false);
    if(p<.10 || !words)return;
    gl.disable(gl.DEPTH_TEST);gl.uniform1i(uniforms.paperMode,1);
    gl.uniform1f(uniforms.fade,Math.min(1,(p-.1)*9));
    gl.bindTexture(gl.TEXTURE_2D,paperTex);
    if(words!==printed){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,print(words));printed=words;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,ribbonVertex);
    gl.bufferData(gl.ARRAY_BUFFER,paperSurface(layout,p,yaw,pitch),gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(position,3,gl.FLOAT,false,20,0);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,20,12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ribbonIndex);gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_SHORT,0);
    gl.uniform1i(uniforms.paperMode,0);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
    halves(true);
  };
}
function makeCanvasRenderer(canvas,photos,print){
  const g=canvas.getContext('2d');
  return (p,yaw,pitch,bob,words)=>{
    const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
    g.setTransform(d,0,0,d,canvas.width/2,canvas.height/2);g.clearRect(-w/2,-h/2,w,h);
    const layout=layoutCookie(w,h,p,bob);
    function shell(image,x,y,height,angle,alpha){
      const width=height*image.width/image.height;
      g.save();g.translate(x,-y);g.rotate(-angle);g.globalAlpha=alpha;g.drawImage(image,-width/2,-height/2,width,height);g.restore();
    }
    shell(photos.whole,0,bob,layout.wholeSize,-.14+yaw*.1,Math.max(0,1-p*9));
    if(!p)return;
    const halves=lip=>{
      for(const [direction,name,angle] of [[-1,'left',.18],[1,'right',-.19]]){
        shell(photos[name+(lip?'Rim':'')],direction*layout.spread,direction*w*.015*p+bob,layout.sideSize,angle*p,Math.min(1,p*9));
      }
    };
    halves(false);
    if(p<=.1||!words)return;
    const sheet=paperSurface(layout,p,yaw,pitch),stock=print(words),bottom=ribbonRows*(ribbonCols+1)*5;
    g.save();g.globalAlpha=Math.min(1,(p-.1)*9);
    for(let i=0;i<ribbonCols;i++){
      const a=i*5,b=a+5,topX=sheet[a],topY=-sheet[a+1],dx=sheet[b]-topX,dy=-sheet[b+1]-topY;
      const sx=sheet[a+3]*stock.width,sw=(sheet[b+3]-sheet[a+3])*stock.width;
      g.save();g.transform(dx,dy,sheet[bottom+a]-topX,-sheet[bottom+a+1]-topY,topX,topY);
      g.drawImage(stock,sx,0,sw,stock.height,0,0,1.02,1);
      g.fillStyle='rgba(45,34,19,'+Math.max(0,1-sheet[a+2])+')';g.fillRect(0,0,1.02,1);g.restore();
    }
    g.restore();halves(true);
  };
}
