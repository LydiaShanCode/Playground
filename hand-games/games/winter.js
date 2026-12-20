// Taper each tier into a separate snow-laden bough.
export function fir(press) {
  let shape = "M-3 0V-74L0 -86L3 -74V0Z", cuts = "";
  for (let level = 0; level < 7; level++) {
    for (const side of [-1, 1]) {
      const y = -82 + level * 9 + (side === 1 ? 2 : 0);
      const w = side * (8 + level * 3.6);
      shape += `M0 ${y} q${w*.6} 14 ${w} 16 l${-w*.29} -1
        l${w*.23} 5 q${-w*.52} -1 ${-w*.94} -7Z`;
      cuts += `M0 ${y+6} q${w*.38} 7 ${w*.75} 9`;
    }
  }
  return press(shape, cuts);
}

export function landscape(press, tree) {
  const star = press("M0 -8Q1 -1 6 0Q1 1 0 8Q-1 1 -6 0Q-1 -1 0 -8Z");
  let crystal = "";
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const arm = [[-1,0],[-1,6],[-5,8],[-5,10],[-1,8],[0,14],[1,8],[5,10],[5,8],[1,6],[1,0]];
    crystal += "M" + arm.map(([x,y]) => [x*Math.cos(a)-y*Math.sin(a), x*Math.sin(a)+y*Math.cos(a)].join(" ")).join("L") + "Z";
  }
  const snow = press(crystal);
  const ridge = new Path2D("M0 218 C68 218 124 248 192 248 S316 218 384 218 C316 218 260 251 192 251 S68 218 0 218Z");
  const drift = new Path2D("M0 0 C40 -16 89 -2 153 -4 C99 1 52 -10 0 0Z");
  return (c, distance) => {
    c.save();
    const wrap = (x, period) => x - period*Math.floor(x/period);
    function place(image, x, y, size, depth) {
      c.globalAlpha = depth;
      c.drawImage(image, x-40*size, y-105*size, 80*size, 240*size);
    }
    for (let i = 0; i < 23; i++) {
      const x = wrap(53+i*179-distance*.09, 660)-30;
      const y = 30 + (i*71 % 121) + 6*Math.sin(i+distance/97);
      const big = i%7 === 0;
      place(big ? snow : star, x, y, big ? .74 : .19+(i%5)*.15, big ? .55 : .32);
    }
    // A distant ridge travels much more slowly than the obstacles.
    for (let i = 0; i < 32; i++) {
      const t = i*24 + 6*Math.sin(i*97);
      const x = wrap(t-distance*.21,768)-76;
      const wave = Math.cos(t*Math.PI/192);
      const h = .29 + .33*(1+wave) + .19*Math.sin(i*39);
      place(tree,x,232-15*wave,h,.14);
    }
    c.fillStyle = "#000";
    for (let i = -1; i < 3; i++) {
      c.save();
      c.translate(76+i*384-wrap(distance*.21,384),0);
      c.globalAlpha = .24;
      c.fill(ridge);
      c.restore();
    }
    // Overlapping lips of snow leave a level, readable landing surface.
    for (let i = 0; i < 12; i++) {
      const x = wrap(i*79-distance,948)-175;
      c.save();
      c.translate(x,269+3*Math.sin(i*7));
      c.scale(.82+(i*7%5)*.11, .85+(i*3%5)*.22);
      c.globalAlpha = .53;
      c.fill(drift);
      c.translate(49,9+(i*7)%12);
      c.scale(.16+(i%4)*.13,.58);
      c.globalAlpha = .35;
      c.fill(drift);
      c.restore();
    }
    c.restore();
  };
}
