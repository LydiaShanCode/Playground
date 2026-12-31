"use strict";
const $ = id=>document.getElementById(id);
const canvas = $("receiptCanvas");
const sample = new Image();
const examples = ["Shoot a roll of film a month","Host more dinners","Learn to play jazz"];
const state = {format:"wide", photo:null, tone:"dither", brightness:5, crop:50, stream:null, variation:0, seq:1, time:null};
let generation=0;
const icons={
  edit:"M4 16L16 4L20 8L8 20H4ZM14 6L18 10",camera:"M3 6.5h4l2-3h6l2 3h4q1 0 1 1v11q0 1.5-1.5 1.5h-17Q2 20 2 18.5v-11q0-1 1-1 M16.2 13a4.2 4.2 0 1 1-8.4 0a4.2 4.2 0 1 1 8.4 0",
  image:"M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2 M3.5 17l5-5 4 4 3.5-3.5 5 5 M17 8a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0",
  x:"M5 5l14 14M19 5L5 19",plus:"M12 4v16M4 12h16",
  down:"M6 9l6 6 6-6",
  refresh:"M3 5v5h5 M3.4 10A8.7 8.7 0 1 1 5 17",
  download:"M12 3v12 M7 10l5 5 5-5 M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4",
  roll:"M5 21V6a3 3 0 0 1 3-3h11 M18 21V6a3 3 0 0 1 6 0v3h-5 M5 21l3-2 3 2 3-2 4 2 M8 9h7 M8 13h5",
  printer:"M6 8V3h12v5 M6 17H3a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-3 M6 14h12v7H6z M18 11h1",
  settings:"M3 6h8m5 0h5M3 18h5m5 0h8 M16 6a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0 M13 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0",
  shuffle:"M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3M3 18h2q2.5 0 5-3.5M14 9q2.5-3 5-3h2m-3-3 3 3-3 3",
  stars:"M10 4Q10 13 2 13Q10 13 10 22Q10 13 18 13Q10 13 10 4Z M18 2V8 M15 5H21",
  expand:"M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"
};
function paintIcon(el){
  const c=el.querySelector("canvas")||el.appendChild(newCanvas(72,72)),ctx=c.getContext("2d");
  el.setAttribute("aria-hidden","true");ctx.setTransform(3,0,0,3,0,0);ctx.clearRect(0,0,24,24);
  ctx.strokeStyle=getComputedStyle(el).color;ctx.lineWidth=1.75;ctx.lineCap=ctx.lineJoin="round";
  ctx.stroke(new Path2D(icons[el.dataset.icon]));
}
function addIntention(index) {
  const list=$("intentions");
  if(list.children.length>=8)return;
  const row=document.createElement("div");row.className="intent-row";
  const label=document.createElement("span");label.className="intent-index";
  const input=document.createElement("input");input.className="field";input.type="text";input.maxLength=110;
  const remove=document.createElement("button");remove.type="button";remove.className="remove-intent";
  remove.innerHTML='<i data-icon="x"></i>';
  remove.onclick=()=>{row.remove();renumber();changeReading();};
  input.addEventListener("input",changeReading);
  row.append(label,input,remove);list.append(row);paintIcon(remove.firstChild);renumber();
  return input;
}
function renumber(){
  const rows=[...$("intentions").children];
  rows.forEach((row,i)=>{
    row.children[1].id=i?"goal"+i:"first";row.children[0].textContent=two(i+1);
    row.children[1].setAttribute("aria-label","Resolution "+(i+1));
    row.children[2].setAttribute("aria-label","Remove resolution "+(i+1));
    row.children[2].disabled=rows.length===1;
  });
  $("addIntention").disabled=rows.length>=8;
}
function userData(){
  const name=$("name").value.trim();
  const intentions=[...$("intentions").querySelectorAll("input")].map(el=>el.value.trim()).filter(Boolean);
  const empty=!state.photo&&!name&&!intentions.length;
  if(!empty&&!state.time)state.time=new Date();
  const fortune=makeFortune(intentions,"",state.variation);
  return {...state,name,word:fortune.yearWord,intentions,empty,fortune};
}
function demo(variation=0){
  return {name:"Alex",word:"Curiosity",intentions:examples,photo:sample.naturalWidth?sample:null,
    tone:"dither",brightness:5,crop:50,time:new Date(2026,11,31,23,59,42),seq:27,fortune:makeFortune(examples,"Curiosity",variation)};
}
function rendered(data,format){
  const out=document.createElement("canvas");renderReceipt(out,data,format);return out;
}
function downloadBlob(blob,name){
  const a=document.createElement("a");const url=URL.createObjectURL(blob);
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function savePNG(data,format,isSample=false){
  if(!data)return;
  const out=rendered(data,format);
  const blob=await new Promise(resolve=>out.toBlob(resolve,"image/png"));
  if(!blob){warn("PNG unavailable");return;}
  const filename=(isSample?"sample-":"")+"receipt-2027-"+format+".png";
  if(format==="mini"&&navigator.canShare&&navigator.share){
    const file=new File([blob],filename,{type:"image/png"});
    if(navigator.canShare({files:[file]})){
      try{await navigator.share({files:[file],title:"My 2027 receipt"});return;}
      catch(error){if(error.name==="AbortError")return;}
    }
  }
  downloadBlob(blob,filename);
}
async function systemPrint(data,format){
  const out=rendered(data,format),profile=presets[format], img=$("printImage");
  img.src=out.toDataURL("image/png");await img.decode();
  const mm=Math.ceil(out.height*profile.printableMM/profile.dots);
  $("printSize").textContent="@page{size:"+profile.paperMM+"mm "+(mm+5)+"mm;margin:0} @media print{#printOnly{width:"+profile.paperMM+"mm}#printOnly img{width:"+profile.printableMM+"mm}}";
  window.print();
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
const body=document.body,video=$("live"),form=$("entry");
let facing="user",warning;
function warn(text){
 $("error").style.color=text==="Sent to printer"?"#11613a":"";clearTimeout(warning);$("error").textContent=text;$("error").hidden=false;
 warning=setTimeout(()=>$("error").hidden=true,3800);
}
function page(key){
 body.dataset.page=key;
 for(const id of ["start","edit","result"])$(id).hidden=id!==key;
 $("error").hidden=true;
}
function changeReading(){state.variation=0;$("first")?.removeAttribute("aria-invalid")}
// Animate the original front from its measured location, then reveal the rear.
function turnCamera(from){
 const model=$("model"), rear=$("view"), to=rear.getBoundingClientRect();
 const dx=to.x+to.width/2-from.x-from.width/2,dy=to.y+to.height/2-from.y-from.height/2;
 const scale=to.width/from.width;
 const stub=model.querySelector(".stub");
 Object.assign(model.style,{left:from.x+"px",top:(from.y-from.width*.7425)+"px",width:from.width+"px",transformOrigin:"50% 77.5%"});
 model.classList.add("turning");model.inert=true;body.append(model);
 const paper=stub.animate([{transform:"rotate(-3deg)"},{transform:"translateY(92%)",clipPath:"inset(0 0 100% 0)"}],{duration:230,fill:"forwards"});
 const turn=model.animate([{transform:"perspective(1100px) rotateY(0deg)"},{transform:"perspective(1100px) translate("+dx+"px,"+dy+"px) scale("+scale+") rotateY(-90deg)"}],{duration:340,delay:130,easing:"ease-in",fill:"forwards"});
 rear.animate([{transform:"perspective(1100px) rotateY(90deg)"},{transform:"perspective(1100px) rotateY(0deg)"}],{delay:470,duration:380,easing:"cubic-bezier(.18,.8,.32,1)",fill:"backwards"});
 for(const el of [form,$("dock")])el.animate([{opacity:0,transform:"translateY(15px)"},{opacity:1,transform:"none"}],{duration:320,delay:475,fill:"backwards"});
 turn.onfinish=()=>{turn.cancel();paper.cancel();model.removeAttribute("style");model.classList.remove("turning");model.inert=false;$("start").prepend(model)};
}
function editor(open=true){
 const from=body.dataset.page==="start"&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&$("model").querySelector(".shell").getBoundingClientRect();
 page("edit");form.hidden=!open;
 const live=!!state.stream, photo=!!state.photo&&!live;
 body.classList.toggle("stream",live);body.classList.toggle("photo",photo);
 $("flip").hidden=$("shutter").hidden=!live;
 $("retry").hidden=live;

 $("write").hidden=open;
 $("dock").classList.toggle("shooting",live);
 $("replace").hidden=false;
 $("done").textContent=photo?"Make receipt":"Done";
 $("create").hidden=!!(open||!photo);
 $("expand").setAttribute("aria-pressed",String(!open));
 $("expand").setAttribute("aria-label",open?"Expand camera":"Show resolutions");
 if(from)turnCamera(from);
}
function stop(){
 generation++;state.stream?.getTracks().forEach(t=>t.stop());state.stream=null;video.srcObject=$("wash").srcObject=null;
}
async function camera(open=true){
 stop();const key=generation;
 editor(open);$("retry").disabled=true;
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1600},height:{ideal:1200}}});
  if(key!==generation){stream.getTracks().forEach(t=>t.stop());return}
  state.stream=stream;video.srcObject=$("wash").srcObject=stream;
  const track=stream.getVideoTracks()[0];facing=track.getSettings().facingMode||facing;
  video.style.transform=$("wash").style.transform=facing==="user"?"scaleX(-1)":"none";
  track.onended=()=>{if(stream===state.stream){stop();editor(!form.hidden)}};
  await video.play();if(key===generation)editor(!form.hidden);
 }catch{if(key===generation){stop();editor(true);warn("Camera unavailable. Choose a photo.")}}
 finally{$("retry").disabled=false}
}
function accept(source,mirror=false){
 const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight;
 if(!w||!h)return;
 const out=$("still"),s=Math.min(1,1800/Math.max(w,h));
 out.width=Math.round(w*s);out.height=Math.round(h*s);
 const c=out.getContext("2d");
 if(mirror){c.translate(out.width,0);c.scale(-1,1)}
 c.drawImage(source,0,0,out.width,out.height);
 stop();state.photo=out;imageCache=null;state.time=new Date();state.crop=50;$("crop").value=50;
 if(userData().intentions.length)finish();else editor(true);
}
$("file").onchange=async e=>{
 const file=e.target.files[0];e.target.value="";if(!file)return;
 const url=URL.createObjectURL(file),image=new Image(),key=generation;
 try{image.src=url;await image.decode();if(key===generation)accept(image)}
 catch{warn("Try a JPG or PNG.")}finally{URL.revokeObjectURL(url)}
};
function draw(){
 const data=userData();renderReceipt(canvas,data,state.format);
 $("paper").style.setProperty("--size",Math.max(220,($("paperArea").clientHeight-32)*canvas.width/canvas.height/.92)+"px");
 canvas.setAttribute("aria-label","Word for 2027 "+data.word+". "+data.fortune.lead+" "+data.fortune.body+" "+data.intentions.join(". "));
}
function valid(){
 if(userData().intentions.length)return true;
 editor(true);$("first").setAttribute("aria-invalid","true");$("first").focus();return false;
}
function finish(){
 if(!valid())return;
 stop();page("result");draw();$("paperArea").scrollTop=0;
}
function format(mode){
 try{localStorage.setItem("lucky27-printer",mode)}catch{}
 state.format=mode;const mini=mode==="mini";
 for(const f of ["wide","mini"])$(f).setAttribute("aria-pressed",mode===f);
 $("save").hidden=false;$("raw").hidden=mini||body.dataset.page!=="result";
 refreshPrinter();
 if(body.dataset.page==="result")draw();
}
let busy=false;
function refreshPrinter(){
 const mode=state.format,mini=mode==="mini",direct=printers.supported(mode);
 $("connect").hidden=!direct;
 $("connect").textContent=printers.linked(mode)?"Disconnect":mini?"Connect Bluetooth":"Connect USB";
 $("fallback").textContent=mini?"Save for Cabaro":"System print";
 $("fallback").hidden=!direct;
 $("connection").textContent="";
 $("print").textContent=busy?"Sending…":!direct&&mini?"Save for Cabaro":"Print";
 $("test").textContent=!direct&&mini?"Save sample PNG":"Print sample";
 for(const id of ["connect","print","test","fallback","wide","mini","reset","setup"])$(id).disabled=busy;
}
function fallback(d){
 if(state.format==="mini")return savePNG(d,"mini");
 return systemPrint(d,"wide").catch(()=>warn("Print unavailable. Save PNG instead."));
}
async function directJob(d){
 if(busy)return;
 const mode=state.format;
 if(!printers.supported(mode))return fallback(d);
 busy=true;refreshPrinter();
 let sending=false,message="";
 try{
   const link=await printers.connect(mode);
   if(d){
     const out=rendered(d,mode);
     sending=true;
     await link.send(out);
     message="Sent to printer";
   }
 }catch(e){
   printers.drop(mode);
   if(sending)message="Print interrupted. Check the paper before retrying.";
   else if(e.name!=="NotFoundError"&&e.name!=="AbortError")message=mode==="wide"?"USB unavailable. Try System print.":"Bluetooth unavailable. Try Save for Cabaro.";
 }finally{
   busy=false;refreshPrinter();
   if($("printer").open)$("connection").textContent=message;
   else if(message)warn(message);
 }
}
$("connect").onclick=()=>{
 if(printers.linked(state.format)){printers.drop(state.format);refreshPrinter()}
 else directJob(null);
};
$("fallback").onclick=()=>{$("printer").close();fallback(body.dataset.page==="result"?userData():demo())};
function inspect(out){$("large").src=out.toDataURL();$("zoom").showModal();$("zoom").scrollTop=0}
$("paper").onclick=()=>inspect(canvas);
$("model").onclick=()=>inspect(rendered(demo(),state.format));
$("setup").onclick=()=>{$("raw").hidden=state.format==="mini"||body.dataset.page!=="result";$("printer").showModal()};
$("test").onclick=()=>{$("printer").close();directJob(demo())};
$("raw").onclick=()=>{const d=body.dataset.page==="result"?userData():demo();downloadBlob(makeEscPos(rendered(d,"wide")),"lucky-27.bin");$("printer").close()};
$("wide").onclick=()=>format("wide");$("mini").onclick=()=>format("mini");
$("adjust").onclick=()=>$("controls").showModal();
$("cam").onclick=$("retry").onclick=()=>camera();
$("upload").onclick=$("replace").onclick=()=>$("file").click();
$("expand").onclick=()=>editor(form.hidden);
$("shutter").onclick=()=>{if(video.videoWidth)accept(video,facing==="user")};
$("flip").onclick=()=>{facing=facing==="user"?"environment":"user";camera(!form.hidden)};
$("again").onclick=()=>camera(false);
$("write").onclick=$("revise").onclick=()=>editor(true);
$("create").onclick=finish;
form.onsubmit=e=>{e.preventDefault();if(!valid())return;if(state.photo&&!state.stream)finish();else editor(false)};
$("addIntention").onclick=()=>addIntention()?.focus();
$("shuffle").onclick=()=>{state.variation++;draw()};
$("print").onclick=()=>directJob(userData());$("save").onclick=()=>savePNG(userData(),state.format);
for(const key of ["brightness","crop"])$(key).oninput=e=>{state[key]=+e.target.value;draw()};
function tone(key){state.tone=key;for(const k of ["dither","threshold"])$(k).setAttribute("aria-pressed",key===k)}
for(const key of ["dither","threshold"])$(key).onclick=()=>{tone(key);draw()};
$("back").onclick=()=>{stop();if(state.photo&&userData().intentions.length)finish();else page("start")};
function reset(){
 stop();form.reset();$("intentions").replaceChildren();for(let i=0;i<3;i++)addIntention();
 state.time=state.photo=imageCache=null;state.variation=0;state.brightness=5;state.crop=50;tone("dither");
 $("brightness").value=5;$("crop").value=50;
 $("still").width=canvas.width=1;for(const key of ["large","printImage"])$(key).removeAttribute("src");
 page("start");
}
$("reset").onclick=()=>{state.seq++;reset()};
document.querySelectorAll("dialog").forEach(d=>{
 d.querySelector(".close").onclick=()=>d.close();
 d.onclick=e=>{if(e.target===d&&e.clientX<d.getBoundingClientRect().left||e.target===d&&e.clientX>d.getBoundingClientRect().right)d.close()};
});
document.querySelectorAll(".glass").forEach(el=>el.onpointermove=e=>{
 const rect=el.getBoundingClientRect();el.style.setProperty("--gx",(13.2+40*(e.clientX-rect.left)/rect.width)+"%");
});
const mark=$("brand").getContext("2d");mark.fillStyle="#095dcc";drawMark(mark,305,4,594,102);
document.querySelectorAll("[data-icon]").forEach(paintIcon);
sample.onload=()=>renderReceipt($("example"),demo(),"wide");sample.src="./sample.webp";
window.addEventListener("pagehide",()=>{stop();if(body.dataset.page==="edit")editor(true)});
window.addEventListener("resize",()=>{if(body.dataset.page==="result")draw()});
reset();
let preferred="wide";
try{if(localStorage.getItem("lucky27-printer")==="mini")preferred="mini"}catch{}
format(preferred);
