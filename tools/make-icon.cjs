'use strict';
// Render assets/icon.svg -> icon.png (256) + icon.ico (16..256, PNG-compressed).
// Run: node_modules\.bin\electron.cmd tools\make-icon.cjs   (uses Electron's Chromium rasterizer)
const {app,BrowserWindow}=require('electron');
const fs=require('fs'),path=require('path');
const assets=path.join(__dirname,'..','assets');
const svg=fs.readFileSync(path.join(assets,'icon.svg'),'utf8');
const SIZES=[16,24,32,48,64,128,256];

app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,width:64,height:64,webPreferences:{sandbox:true}});
  await win.loadURL('about:blank');
  const pngs=[];
  for(const s of SIZES){
    const sized=svg.replace('<svg',`<svg width="${s}" height="${s}"`);
    const b64=Buffer.from(sized,'utf8').toString('base64');
    const out=await win.webContents.executeJavaScript(`(async()=>{
      const img=new Image();
      img.src='data:image/svg+xml;base64,${b64}';
      await img.decode();
      const c=document.createElement('canvas');c.width=${s};c.height=${s};
      c.getContext('2d').drawImage(img,0,0,${s},${s});
      return c.toDataURL('image/png').split(',')[1];
    })()`);
    pngs.push({size:s,data:Buffer.from(out,'base64')});
  }
  fs.writeFileSync(path.join(assets,'icon.png'),pngs[pngs.length-1].data);
  const header=Buffer.alloc(6);
  header.writeUInt16LE(0,0);header.writeUInt16LE(1,2);header.writeUInt16LE(pngs.length,4);
  let offset=6+16*pngs.length;
  const dir=Buffer.alloc(16*pngs.length);
  pngs.forEach((e,i)=>{
    const dim=e.size>=256?0:e.size;
    dir.writeUInt8(dim,i*16);dir.writeUInt8(dim,i*16+1);
    dir.writeUInt8(0,i*16+2);dir.writeUInt8(0,i*16+3);
    dir.writeUInt16LE(1,i*16+4);dir.writeUInt16LE(32,i*16+6);
    dir.writeUInt32LE(e.data.length,i*16+8);dir.writeUInt32LE(offset,i*16+12);
    offset+=e.data.length;
  });
  fs.writeFileSync(path.join(assets,'icon.ico'),Buffer.concat([header,dir,...pngs.map(e=>e.data)]));
  console.log('Wrote icon.png (256) and icon.ico ('+SIZES.join(',')+')');
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
