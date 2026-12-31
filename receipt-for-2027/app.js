"use strict";
const $ = (id) => document.getElementById(id);
const state = { format: "wide", photo: null, tone: "dither", brightness: 10, stream: null };
const canvas = $("receiptCanvas");
let frame = 0, intentCounter = 0;
const presets = {
  wide: { dots: 576, layoutWidth: 576, paperMM: 80, printableMM: 72 },
  mini: { dots: 384, layoutWidth: 480, paperMM: 57, printableMM: 48 },
};
function addIntention(value = "", index = 0) {
  const list = $("intentions");
  if (list.children.length >= 8) return;
  const row = document.createElement("div");
  row.className = "intent-row";
  const label = document.createElement("span"); label.className = "intent-index";
  const input = document.createElement("input"); input.className = "field"; input.type = "text"; input.maxLength = 110;
  input.id = "intention-" + (++intentCounter); input.setAttribute("aria-label", "Resolution");
  input.placeholder = ["Something I want to do…","Something I want to feel…","Something I want to change…"][index] || "Another intention…";
  input.value = value;
  const remove = document.createElement("button"); remove.type = "button"; remove.className = "remove-intent"; remove.textContent = "×"; remove.setAttribute("aria-label", "Remove intention");
  remove.addEventListener("click", () => { row.remove(); renumber(); schedule(); });
  input.addEventListener("input", schedule);
  row.append(label, input, remove); list.append(row); renumber();
  return input;
}
function renumber() {
  const rows = [...$("intentions").children];
  rows.forEach((row, i) => { row.children[0].textContent = String(i + 1).padStart(2, "0"); row.children[1].setAttribute("aria-label","Intention " + (i + 1)); row.children[2].disabled = rows.length === 1; });
  $("addIntention").disabled = rows.length >= 8;
}
function getData() {
  return {
    name: $("name").value.trim(),
    word: $("word").value.trim(),
    intentions: [...$("intentions").querySelectorAll("input")].map(el => el.value.trim()).filter(Boolean),
    photo: state.photo,
    tone: state.tone,
    brightness: state.brightness
  };
}
function schedule() {
  if (frame) cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => { frame = 0; renderReceipt(canvas, getData(), state.format); $("printStatus").textContent = ""; });
}
function wrap(ctx, text, maxWidth) {
  let lines = [], line = "";
  for (const word of text.split(/\s+/)) {
    if (ctx.measureText(word).width > maxWidth) {
      if (line) { lines.push(line); line = ""; }
      for (const letter of Array.from(word)) {
        if (ctx.measureText(line + letter).width > maxWidth && line) { lines.push(line); line = letter; }
        else line += letter;
      }
    } else {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; }
      else line = next;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}
function photoBitmap(photo, width, height, brightness, tone) {
  const out = document.createElement("canvas");
  out.width = width; out.height = height;
  const c = out.getContext("2d", {willReadFrequently:true});
  const sourceW = photo.naturalWidth || photo.videoWidth || photo.width;
  const sourceH = photo.naturalHeight || photo.videoHeight || photo.height;
  const ratio = Math.max(width / sourceW, height / sourceH);
  const cropW = width / ratio, cropH = height / ratio;
  c.fillStyle="#fff"; c.fillRect(0,0,width,height);
  c.drawImage(photo, (sourceW - cropW)/2, (sourceH - cropH)/2, cropW, cropH, 0, 0, width, height);
  const image = c.getImageData(0, 0, width, height);
  const values = new Float32Array(width * height);
  const d = image.data;
  for (let i=0; i<values.length; i++) {
    const j=i*4;
    const luminance = .299*d[j] + .587*d[j+1] + .114*d[j+2];
    values[i] = Math.min(255, Math.max(0, (luminance - 128) * 1.06 + 128 + brightness*2.25));
  }
  // Dithering spreads rounding error to the next pixels so a dot-only printer can approximate shades of gray.
  for (let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const i=y*width+x;
    const old = values[i], val = old >= (tone === "threshold" ? 138 : 128) ? 255 : 0;
    if (tone === "dither") {
      const error = old-val;
      if (x+1<width) values[i+1] += error*7/16;
      if (y+1<height) {
        if(x>0) values[i+width-1] += error*3/16;
        values[i+width] += error*5/16;
        if(x+1<width) values[i+width+1] += error/16;
      }
    }
    d[i*4]=d[i*4+1]=d[i*4+2]=val; d[i*4+3]=255;
  }
  c.putImageData(image,0,0); return out;
}
function renderReceipt(target, data, format, test=false) {
  const profile=presets[format], W=profile.layoutWidth, s=profile.dots/W;
  const M=31, inner=W-M*2, photoW=inner, photoH=Math.round(photoW*.59);
  const mono="Courier New, monospace", sans="Arial, Helvetica, sans-serif", serif="Georgia, serif";
  const intentions = data.intentions.length ? data.intentions : ["Your first intention…", "Your second intention…", "Your third intention…"];
  const measures=document.createElement("canvas").getContext("2d");
  measures.font="24px "+sans;
  const items=intentions.map(t=>wrap(measures,t,inner-48));
  measures.font="bold 28px "+serif;
  const nameLines=wrap(measures, data.name ? data.name : data.photo ? "Future me" : "Your name here", inner);
  measures.font="bold 27px "+sans;
  const wordLines=data.word ? wrap(measures,data.word.toUpperCase(),inner-14) : [];
  const blockH=items.reduce((sum, lines)=>sum + lines.length*31 + 14,0);
  const imageExtra=photoH + 19;
  const H=32+31+22+102+34+16+imageExtra+30+nameLines.length*35+18+31+12+blockH+12+(wordLines.length?44+wordLines.length*31:0)+93+25;
  target.width=profile.dots; target.height=Math.ceil(H*s);
  const c=target.getContext("2d",{willReadFrequently:true}); c.setTransform(s,0,0,s,0,0); c.fillStyle="#fff"; c.fillRect(0,0,W,target.height/s);
  c.fillStyle="#000"; c.strokeStyle="#000"; c.textBaseline="top"; c.imageSmoothingEnabled=false;
  const center=(text,y,font)=>{c.textAlign="center";c.font=font;c.fillText(text,W/2,y);};
  const rule=(y,dashed=false)=>{c.save();c.lineWidth=1.5;c.setLineDash(dashed?[7,5]:[]);c.beginPath();c.moveTo(M,y);c.lineTo(W-M,y);c.stroke();c.restore();};
  const star=(x,y,r)=>{c.save();c.beginPath();for(let i=0;i<16;i++){const a=i*Math.PI/8-Math.PI/2, len=i%2 ? r*.26 : r;c.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len);}c.closePath();c.fill();c.restore();};
  let y=25;
  star(W/2,y+12,15); y+=33;
  center("DEC 31 2026 / JAN 01 2027",y,"bold 17px "+mono); y+=25;
  center("2027",y,"bold 112px "+serif); y+=101;
  center("A RECEIPT FOR THE YEAR AHEAD",y,"bold 17px "+mono);y+=31;
  rule(y); y+=15;
  if (data.photo) {
    const bw=photoBitmap(data.photo,Math.round(photoW*s),Math.round(photoH*s),data.brightness,data.tone);
    c.drawImage(bw,M,y,photoW,photoH);
  } else {
    c.lineWidth=1.5;c.strokeRect(M,y,photoW,photoH);
    if(test) {
      const cells=8,cell=(photoW-30)/cells;
      for(let j=0;j<cells;j++)for(let i=0;i<cells;i++)if((i+j)%2===0)c.fillRect(M+15+i*cell,y+10+j*(photoH-20)/cells,cell,(photoH-20)/cells);
    } else {
      c.save();c.beginPath();c.rect(M+1,y+1,photoW-2,photoH-2);c.clip();c.lineWidth=.8;
      for(let i=-photoH;i<photoW;i+=9){ c.beginPath(); c.moveTo(M+i,y);c.lineTo(M+i+photoH,y+photoH);c.stroke(); }
      c.fillStyle="#fff"; c.fillRect(W/2-111,y+photoH/2-25,222,50); c.fillStyle="#000";
      center("YOUR PHOTO HERE",y+photoH/2-7,"bold 17px "+mono);c.restore();
    }
  }
  y+=photoH+18;
  center("ISSUED TO",y,"bold 16px "+mono);y+=23;
  nameLines.forEach(line=>{center(line,y,"bold 28px "+serif);y+=35;});
  y+=10;rule(y,true);y+=17;
  center("MY INTENTIONS",y,"bold 18px "+mono);y+=30;
  for(let i=0;i<items.length;i++){
    c.font="bold 20px "+mono;c.textAlign="left";c.fillText(String(i+1).padStart(2,"0")+".",M,y+2);
    c.font="24px "+sans;
    for(const line of items[i]){c.fillText(line,M+46,y);y+=31;}
    y+=14;
  }
  y+=5;rule(y,true);y+=17;
  if(wordLines.length){
    center("MY WORD FOR THE YEAR",y,"bold 16px "+mono);y+=27;
    wordLines.forEach(line=>{center(line,y,"bold 27px "+sans);y+=31;});
    y+=8;
  }
  // TODO for Lydia: replace this footer with your own short message to future you.
  center("NOT FOR A PERFECT YEAR.",y,"bold 17px "+mono);y+=25;
  center("FOR A LIFE THAT FEELS LIKE MINE.",y,"17px "+mono);y+=29;
  star(W/2,y+13,13);
  // Hard threshold every pixel to match the printer's binary thermal head.
  const image=c.getImageData(0,0,target.width,target.height), d=image.data;
  for(let i=0;i<d.length;i+=4){const v=d[i]<150?0:255; d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;}
  c.putImageData(image,0,0);
}
function setFormat(type){
  state.format=type;
  $("formatWide").classList.toggle("active",type==="wide");$("formatMini").classList.toggle("active",type==="mini");
  $("formatWide").setAttribute("aria-pressed",type==="wide");$("formatMini").setAttribute("aria-pressed",type==="mini");
  $("paper").classList.toggle("mini",type==="mini");
  $("printBtn").innerHTML=type==="wide"?'<span class="printIcon" aria-hidden="true">▣</span> Print receipt':'Save for Cabaro';
  $("downloadBtn").hidden=type==="mini";
  $("printNote").textContent=type==="wide"?"Connect the Rongta to your computer and select it in the print dialog.":"Save the narrow PNG, then import it into your Cabaro printer's companion app.";
  schedule();
}
function stopCamera(){
  if(state.stream){state.stream.getTracks().forEach(t=>t.stop());state.stream=null;}
  $("cameraView").srcObject=null;$("cameraView").hidden=true;$("cameraBtn").innerHTML='<span aria-hidden="true">◎</span> Take a photo';
}
function displayPhoto(photo) {
  stopCamera(); state.photo=photo;
  $("photoThumb").src=photo.src || photo.toDataURL("image/png");$("photoThumb").hidden=false; $("photoEmpty").hidden=true;
  $("removePhoto").hidden=false; $("photoSettings").hidden=false; $("photoError").textContent="";schedule();
}
async function loadPhoto(file){
  if(!file)return;
  if(!file.type.startsWith("image/")){ $("photoError").textContent="Please select an image file.";return; }
  const uri=URL.createObjectURL(file);
  try {
    const image=new Image(); image.src=uri; await image.decode();
    // Retain a downsized, local copy. No photo is uploaded.
    const size=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight));
    const buffer=document.createElement("canvas");buffer.width=Math.max(1,Math.round(image.naturalWidth*size));buffer.height=Math.max(1,Math.round(image.naturalHeight*size));
    buffer.getContext("2d").drawImage(image,0,0,buffer.width,buffer.height); displayPhoto(buffer);
  } catch { $("photoError").textContent="Couldn't open that image. Try a JPG or PNG."; }
  finally{URL.revokeObjectURL(uri);}
}
async function takePhoto(){
  if(state.stream){
    const video=$("cameraView");
    if(!video.videoWidth){$("photoError").textContent="Camera is warming up; try again in a moment.";return;}
    const snap=document.createElement("canvas");snap.width=video.videoWidth;snap.height=video.videoHeight;
    const ctx=snap.getContext("2d");ctx.translate(snap.width,0);ctx.scale(-1,1);ctx.drawImage(video,0,0);displayPhoto(snap);return;
  }
  if(/iPhone|iPad|Android/i.test(navigator.userAgent)||!navigator.mediaDevices?.getUserMedia){
    $("captureFile").click(); return;
  }
  $("photoError").textContent="";
  $("cameraBtn").disabled=true;
  try {
    state.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user",width:{ideal:1280},height:{ideal:720}},audio:false});
    $("photoEmpty").hidden=true;$("photoThumb").hidden=true;$("cameraView").hidden=false;$("cameraView").srcObject=state.stream;
    $("cameraBtn").textContent="Capture portrait";$("removePhoto").hidden=false;
  } catch {
    $("photoError").textContent="Camera unavailable. Try uploading a photo instead.";
  } finally { $("cameraBtn").disabled=false; }
}
function removePhoto(){
  stopCamera();state.photo=null;$("photoThumb").removeAttribute("src");$("photoThumb").hidden=true;$("photoEmpty").hidden=false;$("removePhoto").hidden=true;$("photoSettings").hidden=true;$("photoFile").value="";$("captureFile").value="";schedule();
}
function reset(){
  stopCamera();removePhoto();$("name").value="";$("word").value="";$("intentions").replaceChildren();for(let i=0;i<3;i++)addIntention("",i);
  state.brightness=10;$("brightness").value=10;$("brightnessValue").textContent="+10%";state.tone="dither";
  document.querySelectorAll(".tone").forEach(b=>b.classList.toggle("active",b.dataset.tone==="dither"));schedule();
}
function validate(){
  const data=getData();
  if(!data.photo || !data.intentions.length){
    $("printStatus").textContent=!data.photo?"Take or upload your portrait first. To test the printer without a photo, use Printer setup.":"Add at least one intention before printing.";
    return null;
  }
  return {...data,name:data.name||"Future me"};
}
function rendered(data,format,test=false){const out=document.createElement("canvas");renderReceipt(out,data,format,test);return out;}
function downloadBlob(blob,name){
  const a=document.createElement("a");const url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function savePNG(){
  const data=validate();if(!data)return;
  renderReceipt(canvas,data,state.format);
  const out=rendered(data,state.format);
  const blob=await new Promise(resolve=>out.toBlob(resolve,"image/png"));
  if(!blob){$("printStatus").textContent="Couldn't create the PNG. Please try again.";return;}
  const filename="receipt-2027-"+state.format+".png";
  if(state.format==="mini" && navigator.canShare && navigator.share){
    const file=new File([blob],filename,{type:"image/png"});
    if(navigator.canShare({files:[file]})){
      try{await navigator.share({files:[file],title:"My 2027 receipt"});$("printStatus").textContent="Receipt shared. Open it in the Cabaro app to print.";return;}
      catch(error){if(error.name==="AbortError")return;}
    }
  }
  downloadBlob(blob,filename);
  $("printStatus").textContent=state.format==="mini"?"PNG ready. Open it in your printer's companion app.":"PNG ready to save or print.";
}
async function systemPrint(data,format,test=false){
  const out=rendered(data,format,test), profile=presets[format];
  const img=$("printImage");
  img.src=out.toDataURL("image/png"); await img.decode();
  const mm=Math.ceil(out.height*profile.printableMM/profile.dots);
  $("printSize").textContent="@page{size:"+profile.paperMM+"mm "+(mm+5)+"mm;margin:0} @media print{#printOnly{width:"+profile.paperMM+"mm}#printOnly img{width:"+profile.printableMM+"mm}}";
  window.print();
  $("printStatus").textContent="Print dialog opened. Choose your thermal printer to send the receipt.";
}
function makeEscPos(out) {
  const w=out.width,h=out.height,rowBytes=Math.ceil(w/8),pixels=out.getContext("2d").getImageData(0,0,w,h).data;
  let chunks=[new Uint8Array([0x1b,0x40,0x1b,0x61,0x00])];
  // Keep each raster transfer small enough for a modest receipt printer buffer.
  for(let top=0;top<h;top+=32){
    const rows=Math.min(32,h-top),buf=new Uint8Array(8+rows*rowBytes);
    buf.set([0x1d,0x76,0x30,0,rowBytes&255,rowBytes>>8,rows&255,rows>>8]);
    for(let y=0;y<rows;y++)for(let x=0;x<w;x++)
      if(pixels[((top+y)*w+x)*4]<128)buf[8+y*rowBytes+(x>>3)]|=0x80>>(x&7);
    chunks.push(buf);
  }
  chunks.push(new Uint8Array([0x1b,0x64,0x05,0x1d,0x56,0x00]));
  return new Blob(chunks,{type:"application/octet-stream"});
}
$("cameraBtn").addEventListener("click",takePhoto);
$("uploadBtn").addEventListener("click",()=>$("photoFile").click());
$("photoFile").addEventListener("change",e=>loadPhoto(e.target.files[0]));
$("captureFile").addEventListener("change",e=>loadPhoto(e.target.files[0]));
$("removePhoto").addEventListener("click",removePhoto);
$("brightness").addEventListener("input",e=>{state.brightness=Number(e.target.value);$("brightnessValue").textContent=(state.brightness>=0?"+":"")+state.brightness+"%";schedule();});
document.querySelectorAll(".tone").forEach(button=>button.addEventListener("click",()=>{state.tone=button.dataset.tone;document.querySelectorAll(".tone").forEach(el=>el.classList.toggle("active",el===button));schedule();}));
$("name").addEventListener("input",schedule);$("word").addEventListener("input",schedule);
$("addIntention").addEventListener("click",()=>{const el=addIntention();if(el)el.focus();schedule();});
$("formatWide").addEventListener("click",()=>setFormat("wide"));$("formatMini").addEventListener("click",()=>setFormat("mini"));
$("resetBtn").addEventListener("click",()=>{if(getData().photo||getData().name||getData().word||getData().intentions.length){if(!confirm("Start a new receipt? Your current portrait and intentions will be cleared."))return;}reset();window.scrollTo({top:0,behavior:"smooth"});});
$("downloadBtn").addEventListener("click",savePNG);
$("printBtn").addEventListener("click",()=>{if(state.format==="mini"){savePNG();return;}const d=validate();if(d){renderReceipt(canvas,d,state.format);systemPrint(d,state.format).catch(()=>{$("printStatus").textContent="Could not open the print dialog. Save a PNG and print the image instead."});}});
$("setupOpen").addEventListener("click",()=>$("setupDialog").showModal());
$("setupClose").addEventListener("click",()=>$("setupDialog").close());
$("setupDialog").addEventListener("click",e=>{if(e.target===$("setupDialog"))$("setupDialog").close();});
$("rawBtn").addEventListener("click",()=>{const d=validate();if(!d){$("setupDialog").close();return;}downloadBlob(makeEscPos(rendered(d,"wide")),"receipt-2027.bin");});
$("testBtn").addEventListener("click",()=>{$("setupDialog").close();systemPrint({name:"Printer test",word:"2027",intentions:["Check width and contrast.","If this prints clearly, you're ready!"],photo:null,brightness:0,tone:"dither"},"wide",true).catch(()=>{$("printStatus").textContent="Print dialog unavailable."});});
window.addEventListener("pagehide",stopCamera);
reset();setFormat("wide");
