"use strict";

// Size every position in physical print-head dots. The CSS paper effect stays off this canvas.
const presets = {
  wide: { dots: 576, paperMM: 80, printableMM: 72, cell: 13, cols: 42, pitch: 27 },
  mini: { dots: 384, paperMM: 57, printableMM: 48, cell: 12, cols: 30, pitch: 25 }
};
const newCanvas = (w, h) => Object.assign(document.createElement("canvas"), {width:w,height:h});
const two = n => String(n).padStart(2, "0");
function ticketInfo(date, seq) {
  const dateParts = [two(date.getMonth()+1), two(date.getDate()), two(date.getFullYear()%100)];
  const serial = String(seq).padStart(4,"0").slice(-4);
  return {when:dateParts.join("/")+" "+[two(date.getHours()),two(date.getMinutes()),two(date.getSeconds())].join(":"),
    serial, barcode:dateParts.join("")+"01"+serial};
}

// Interleaved 2 of 5. Each digit pair defines the widths of five bars and five spaces.
function barcodeRuns(digits) {
  const patterns = ["11331","31113","13113","33111","11313","31311","13311","11133","31131","13131"];
  const runs = [1,1,1,1];
  for(let i=0; i<digits.length; i+=2) {
    for(let j=0; j<5; j++) runs.push(+patterns[digits[i]][j], +patterns[digits[i+1]][j]);
  }
  return runs.concat(3,1,1);
}
function drawBarcode(ctx, value, w, y, narrow, h) {
  const runs = barcodeRuns(value);
  let x = Math.round((w - narrow * runs.reduce((sum,k)=>sum+k,0))/2);
  runs.forEach((n,i) => { if(!(i%2))ctx.fillRect(x,y,n*narrow,h); x+=n*narrow; });
}

// Full-width glyphs use two cells. Long text stays aligned under the first word.
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined,{granularity:"grapheme"}) : null;
const graphemes = s => segmenter ? Array.from(segmenter.segment(s), p=>p.segment) : [...s];
const columnsOf = g => /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff01-\uff60\p{Extended_Pictographic}]/u.test(g) ? 2 : 1;
const charCount = s => graphemes(s).reduce((total,g)=>total+columnsOf(g),0);
function columnsWrap(text, limit) {
  const result = [];
  let line = "", used = 0;
  for(const part of text.trim().split(/\s+/)) {
    const n = charCount(part);
    if(used && used+1+n>limit){result.push(line);line="";used=0;}
    if(used){line+=" ";used++;}
    for(const g of graphemes(part)) {
      if(used+columnsOf(g)>limit){result.push(line);line="";used=0;}
      used+=columnsOf(g);line+=g;
    }
  }
  if(line)result.push(line);
  return result;
}

// One stippled layer, not a gray image sent to a black-only printer.
// The upper and lower bands leave headroom for a second pass of black type.
let imageCache;
function photoBitmap(photo, w, h, {brightness, tone, crop}, topBand=60, lowBand=106, mode="market") {
  const key = [w,h,brightness,tone,crop,topBand,lowBand,mode].join("|");
  if(imageCache?.source === photo && imageCache.key === key) return imageCache.out;
  const out=newCanvas(w,h), c=out.getContext("2d",{willReadFrequently:true});
  c.fillStyle="white";c.fillRect(0,0,w,h);
  const sw=photo.naturalWidth||photo.width, sh=photo.naturalHeight||photo.height;
  const ratio=Math.max(w/sw,h/sh), cw=w/ratio, ch=h/ratio;
  const p=(crop??50)/100;
  c.imageSmoothingQuality="high";
  c.drawImage(photo,(sw-cw)*p,(sh-ch)*p,cw,ch,0,0,w,h);
  const pixels=c.getImageData(0,0,w,h), d=pixels.data;
  const gray=new Float32Array(w*h);
  let seed=173;
  for(let y=0;y<h;y++) {
    const f=y/h;
    const topFade=Math.max(0,Math.min(1,(topBand+.11*h-y)/(.14*h)));
    const botFade=Math.max(0,Math.min(1,(y-h+lowBand+.12*h)/(.15*h)));
    const density=(1-.55*Math.max(topFade,botFade))*(1-.3*Math.max(0,1-f/.15,(f-.84)/.16));

    for(let x=0;x<w;x++){
      const k=y*w+x, i=k*4, value=.299*d[i]+.587*d[i+1]+.114*d[i+2];
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const grain=(seed/4294967296-.5)*43;
      const base=tone==="threshold"?(value+brightness*2.1>=134?255:8):(value-122)*1.16+124+brightness*2.1+grain;
      gray[k]=255-(255-Math.min(255,Math.max(7,base)))*density;
    }
  }
  // Serpentine error diffusion gives both faces the same texture.
  for(let y=0;y<h;y++) {
    const dir=y%2?-1:1;
    for(let x=dir===1?0:w-1;x>=0 && x<w;x+=dir){
      const i=y*w+x, value=gray[i]<128?0:255, error=(gray[i]-value)/16;
      const next=x+dir>=0&&x+dir<w,prev=x-dir>=0&&x-dir<w;
      if(next)gray[i+dir]+=error*7;
      if(y<h-1){
        if(prev)gray[i+w-dir]+=error*3;
        gray[i+w]+=error*5;
        if(next)gray[i+w+dir]+=error;
      }
      d[i*4]=d[i*4+1]=d[i*4+2]=value;d[i*4+3]=255;
    }
  }
  c.putImageData(pixels,0,0);
  imageCache={source:photo,key,out};
  return out;
}

function drawMark(c,x,y,width,height) {
  // Use the same drawing on screen and on each print head, without a symbol font.
  c.save();
  c.translate(x,y+height/2);
  const scale=Math.min(width/522,height/70);
  c.scale(scale,scale);
  for (const center of [-226,226]) {
    c.beginPath();
    for(let i=0;i<10;i++) {
      const a=i*Math.PI/5-Math.PI/2, radius=i%2?14.35:35;
      c.lineTo(center+radius*Math.cos(a),radius*Math.sin(a)+3);
    }
    c.closePath();c.fill();
  }
  c.transform(1,0,-.17,1,0,0);
  c.textAlign="center";c.textBaseline="alphabetic";
  c.font="900 74px Arial, Helvetica, sans-serif";
  c.lineWidth=3;c.strokeStyle=c.fillStyle;
  c.fillText("LUCKY 27",0,27,351);c.strokeText("LUCKY 27",0,27,351);
  c.restore();
}

function renderReceipt(target, data, format) {
  const {dots:w,cell,cols,pitch} = presets[format];
  const wide=format==="wide", margin=(w-cols*cell)/2, right=w-margin;
  const ticket=ticketInfo(data.time,data.seq);
  const {fortune} = data, rows=data.intentions;
  // Measure once by recording drawing commands, then allocate exactly the paper needed.
  const draw=[];
  let y=wide?34:26;
  const mono='"Courier New", Courier, "Liberation Mono", monospace';
  const face=wide?25:23;
  function type(text,x,top,opts={}) {
    const {align="left",font=face,bold=false,step=cell,scale=1,stroke=0.36}=opts;
    const value=String(text);
    draw.push(c=>{
      c.save();c.fillStyle=c.strokeStyle="#000";
      c.font=(bold?"bold ":"")+font+"px "+mono;
      c.textAlign="left"; c.textBaseline="alphabetic";c.lineWidth=stroke;
      const base=c.measureText("0").width;
      const width=charCount(value)*step;
      const start=align==="center"?x-width/2:align==="right"?x-width:x;
      c.translate(Math.round(start),Math.round(top+font*.78*scale));
      c.scale(step/base,scale);
      c.fillText(value,0,0,width*base/step);
      if(stroke>0)c.strokeText(value,0,0,width*base/step);
      c.restore();
    });
  }
  const fine={font:face-2,step:cell-1,stroke:.52};
  const mid=(value,opts={})=>type(value,w/2,y,{...opts,align:"center"});
  const pair=(l,r,opts={})=>{type(l,margin,y,opts);type(r,right,y,{...opts,align:"right"});};
  const rule=(space=19)=>{const at=y+Math.round(space/2);draw.push(c=>{for(let x=margin;x<right-cell/2;x+=cell)c.fillRect(x,at,cell-4,2);});y+=space;};
  const markY=y, markH=wide?61:49;
  draw.push(c=>drawMark(c,w/2,markY,w*.755,markH));
  y+=markH+7;
  mid("NEW YORK, NY",fine);y+=pitch+13;
  pair(ticket.when, (wide?"REG 01  ":"R01 ")+"#"+ticket.serial,fine);
  y+=pitch+1;
  rule(18);
  const heroY=y+2, pw=cols*cell;
  const aspect=data.photo ? (data.photo.naturalWidth||data.photo.width)/(data.photo.naturalHeight||data.photo.height) : 1;
  const body=columnsWrap(fortune.body.toUpperCase(),wide?38:29);
  const lead=columnsWrap(fortune.lead.toUpperCase(),cols);
  const ph=Math.max(Math.round(pw/Math.max(.84,Math.min(1.36,aspect))),wide?406:349);
  const smallPitch=wide?25:23;
  const topBand=(wide?12:9)+pitch+3+lead.length*pitch;
  const lowBand=(body.length+1)*smallPitch+(wide?24:16);
  if(data.photo){
    const bitmap=photoBitmap(data.photo,pw,ph,data,topBand,lowBand);
    draw.push(c=>c.drawImage(bitmap,margin,heroY));
  }
  // Only the fortune crosses the photo. Keep a band open at eye level.
  y=heroY+(wide?12:9);
  mid("*** 2027 FORTUNE ***",{...fine,bold:true});
  y+=pitch+3;
  for(const line of lead){mid(line,{bold:true,stroke:.48});y+=pitch;}
  y=heroY+ph-lowBand;
  for(const line of body){mid(line,{...fine,stroke:.85});y+=smallPitch;}
  y+=wide?9:5;
  mid((wide?"LUCKY NUMBERS: ":"LUCKY NO. ")+fortune.numbers.join(" "),{...fine,bold:true});
  y=heroY+ph+6;
  rule(21);
  const name=(data.name||"GUEST").toUpperCase();
  const details=(label,s)=>{
    const trimmed=s.toUpperCase();
    const alt=columnsWrap(trimmed,cols-label.length-2);
    for(let i=0;i<alt.length;i++) {pair(i===0?label:"",alt[i],{stroke:.65}); y+=pitch;}
  };
  details("CUSTOMER",name);
  if(data.word) details(wide?"WORD FOR 2027":"2027 WORD",data.word);
  rule(22);
  const leadCols=wide?5:4, itemX=margin+leadCols*cell;
  const itemWidth=cols-leadCols-(wide?7:6);
  type("QTY",margin,y,fine);
  type("2027 RESOLUTIONS",itemX,y,{...fine,bold:true});
  type("AMT",right,y,{...fine,align:"right"}); y+=pitch+5;
  rows.forEach(text=>{
    const parts=columnsWrap(text.toUpperCase(),itemWidth);
    type("1",margin+cell,y,{stroke:.7});
    type("0.00",right,y,{align:"right",stroke:.7});
    for(const line of parts){type(line,itemX,y,{bold:true,stroke:.25});y+=pitch+2;}
    y+=3;
  });
  rule(21);
  pair("SUBTOTAL ("+rows.length+(rows.length===1?" ITEM)":" ITEMS)"),"0.00");
  y+=pitch;
  pair("TAX","0.00"); y+=pitch+6;
  pair("TOTAL","$0.00",{bold:true,step:wide?21:18,scale:1.54,stroke:.75}); y+=Math.round(pitch*1.55)+8;
  rule(15);y+=12;
  const barcodeY=y, height=wide?75:58;
  draw.push(c=>drawBarcode(c,ticket.barcode,w,barcodeY,wide?4:2,height));
  y+=height+6;mid(ticket.barcode,{...fine,step:wide?15:13});y+=pitch+13;
  mid("THANK YOU FOR SHOPPING WITH US",{...fine,stroke:.55});y+=pitch;
  mid("*** CUSTOMER COPY ***",fine);y+=pitch+(wide?36:25);
  target.width=w;target.height=y;
  const ctx=target.getContext("2d",{willReadFrequently:true});
  ctx.fillStyle="#fff";ctx.fillRect(0,0,w,y);ctx.fillStyle="#000";
  for(const op of draw)op(ctx);
  // Text, photo, and barcode share the same black/white raster in all output paths.
  const image=ctx.getImageData(0,0,w,y),d=image.data;
  for(let i=0;i<d.length;i+=4){d[i]=d[i+1]=d[i+2]=d[i]<148?0:255;}
  ctx.putImageData(image,0,0);
  return {portraitStart:heroY,portraitEnd:heroY+ph,barcode:ticket.barcode,amount:rows.length};
}
