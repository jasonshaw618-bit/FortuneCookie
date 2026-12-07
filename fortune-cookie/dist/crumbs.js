// Distances are fractions of the stage height, and velocities use seconds.
function makeCrumbs(canvas, atlas) {
  const ctx = canvas.getContext('2d');
  let pieces = [];
  let started = 0;
  let previousTime = 0;
  const random = (low, high) => low + Math.random() * (high - low);
  function burst() {
    started = performance.now();
    previousTime = started;
    const size = Math.min(1, canvas.clientWidth / canvas.clientHeight);
    pieces = Array.from({length: 19}, (_, i) => ({
      tile: Math.floor(random(0, 6)),
      x: random(-.035, .035), y: random(.43, .53), z: random(-.025, .025),
      vx: random(-.61, .61), vy: random(-.24, .10), vz: random(-.15, .15),
      angle: random(0, 6.28), spin: random(-9, 9), tilt: random(0, 3),
      width: (i < 5 ? random(.027, .046) : random(.006, .021)) * size,
      release: random(0, .055), floor: random(.852, .89), settled: false
    }));
  }
  function draw(time) {
    if (!pieces.length) return;
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const age = (time-started)/1000;
    if (age > 1.9) {pieces=[]; return;}
    const elapsed = Math.min(.08,Math.max(0,(time-previousTime)/1000));
    previousTime = time;
    for (const c of pieces) {
      if (age < c.release) continue;
      // Small integration steps keep collisions stable on slower devices.
      const steps = Math.ceil(elapsed*120);
      for (let i=0; i<steps && !c.settled; i++) {
        const dt = elapsed/steps;
        c.y += c.vy*dt + .5*3.8*dt*dt; c.vy += 3.8*dt;
        c.x += c.vx*dt; c.z += c.vz*dt; c.angle += c.spin*dt;
        c.tilt += c.spin*.65*dt;
        if (c.y >= c.floor-c.width*.3 && c.vy>0) {
          c.y = c.floor-c.width*.3;
          c.vy *= -.26; c.vx *= .64; c.vz *= .56; c.spin *= .52;
          if (Math.abs(c.vy)<.063) c.settled=true;
        }
      }
      const x=w*.5+c.x*h, ground=(c.floor+c.z*.24)*h;
      const y=(c.y+c.z*.24)*h, width=c.width*h*(1+c.z);
      const fade=Math.min(1,Math.max(0,(1.9-age)/.45));
      ctx.save();ctx.globalAlpha=fade*Math.max(0,.12-(ground-y)/h*.31);
      ctx.fillStyle='#55402d';ctx.beginPath();ctx.ellipse(x,ground,width*.52,width*.105,0,0,2*Math.PI);ctx.fill();ctx.restore();
      ctx.save();ctx.globalAlpha=fade;ctx.translate(x,y);ctx.rotate(c.angle);
      ctx.scale(.38+.62*Math.abs(Math.cos(c.tilt)),1);
      ctx.drawImage(atlas,c.tile*96,0,96,96,-width/2,-width/2,width,width);ctx.restore();
    }
  }
  function clear() {
    pieces=[];
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,canvas.width,canvas.height);
  }
  return {burst,draw,clear};
}
