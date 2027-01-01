"use strict";
// The app sends only on explicit Print. Keep the selected device in this tab.
const printers = (() => {
 const active = new Map();
 const supported = mode => !!(mode==="wide" ? navigator.usb?.requestDevice : navigator.bluetooth?.requestDevice);
 const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
 function drop(mode) {
   const link=active.get(mode);
   active.delete(mode);
   if(link) link.close();
 }
 async function usb(){
   const device=await navigator.usb.requestDevice({filters:[{classCode:7}]});
   await device.open();
   try{
     if(!device.configuration) await device.selectConfiguration(device.configurations[0].configurationValue);
     for(const iface of device.configuration.interfaces){
       for(const alt of iface.alternates){
         if(alt.interfaceClass!==7)continue;
         const out=alt.endpoints.find(e=>e.type==="bulk"&&e.direction==="out");
         if(!out)continue;
         await device.claimInterface(iface.interfaceNumber);
         if(alt.alternateSetting!==iface.alternate.alternateSetting)await device.selectAlternateInterface(iface.interfaceNumber,alt.alternateSetting);
         return {
           device,close:()=>device.close().catch(()=>{}),
           async send(canvas){
             const bytes=new Uint8Array(await makeEscPos(canvas).arrayBuffer());
             for(let i=0;i<bytes.length;i+=4096){
               const part=bytes.subarray(i,i+4096);
               const result=await device.transferOut(out.endpointNumber,part);
               if(result.status!=="ok"||result.bytesWritten!==part.length)throw Error("USB interrupted");
             }
           }
         };
       }
     }
     throw Error("Missing printer endpoint");
   }catch(e){await device.close();throw e}
 }
 // GB01-family framing. A 384-dot line is 48 bytes, least significant bit first.
 function packet(cmd,data){
   let crc=0;
   for(const byte of data){
     crc^=byte;
     for(let j=0;j<8;j++)crc=((crc<<1)^((crc&128)?7:0))&255;
   }
   return Uint8Array.of(81,120,cmd,0,data.length,0,...data,crc,255);
 }
 function* rows(canvas){
   if(canvas.width!==384)throw Error("Unsupported width");
   const pixels=canvas.getContext("2d").getImageData(0,0,384,canvas.height).data;
   yield packet(0xa4,[0x33]);
   yield packet(0xa6,[170,85,23,56,68,95,95,95,68,56,44]);
   yield packet(0xaf,[0xe0,0x2e]);
   yield packet(0xbe,[0]);
   yield packet(0xbd,[35]);
   for(let y=0;y<canvas.height;y++){
     const bits=new Uint8Array(48);
     for(let x=0;x<384;x++)if(pixels[(y*384+x)*4]<128)bits[x>>3]|=1<<(x&7);
     yield packet(0xa2,bits);
   }
   yield packet(0xa6,[170,85,23,0,0,0,0,0,0,0,23]);
   yield packet(0xbd,[25]);
   yield packet(0xa1,[64,0]);
 }
 async function bluetooth(){
   const ids=[0xae30,0xaf30];
   const device=await navigator.bluetooth.requestDevice({filters:[{name:"PD01"}],optionalServices:ids});
   const server=await device.gatt.connect();
   try{
     let service;
     for(const id of ids){
       try{service=await server.getPrimaryService(id);break}catch{}
     }
     if(!service)throw Error("Unsupported Bluetooth service");
     const tx=await service.getCharacteristic(0xae01),rx=await service.getCharacteristic(0xae02);
     if(!tx.properties.writeWithoutResponse&&!tx.properties.write)throw Error("Not writable");
     let paused=false;
     const flow=e=>{
       const v=e.target.value;
       if(v.byteLength>=9&&v.getUint8(0)===81&&v.getUint8(1)===120&&v.getUint8(2)===174)paused=v.getUint8(6)!==0;
     };
     await rx.startNotifications();
     rx.addEventListener("characteristicvaluechanged",flow);
     const lost=()=>{if(active.get("mini")?.device===device){drop("mini");refreshPrinter()}};
     device.addEventListener("gattserverdisconnected",lost);
     return {
       device,close(){device.removeEventListener("gattserverdisconnected",lost);rx.removeEventListener("characteristicvaluechanged",flow);server.disconnect()},
       async send(canvas){
         for(const line of rows(canvas)){
           for(let offset=0;offset<line.length;offset+=20){
             const start=Date.now();
             while(paused&&server.connected&&Date.now()-start<10000)await sleep(50);
             if(!server.connected||paused)throw Error("Bluetooth interrupted");
             const part=line.subarray(offset,offset+20);
             if(tx.properties.writeWithoutResponse)await tx.writeValueWithoutResponse(part);
             else await tx.writeValueWithResponse(part);
             await sleep(5);
           }
         }
       }
     };
   }catch(e){server.disconnect();throw e}
 }
 navigator.usb?.addEventListener("disconnect",e=>{
   if(active.get("wide")?.device===e.device){drop("wide");refreshPrinter()}
 });
 async function connect(mode){
   if(!active.has(mode))active.set(mode,await (mode==="wide"?usb():bluetooth()));
   return active.get(mode);
 }
 return {supported,connect,drop,linked:mode=>active.has(mode)};
})();
