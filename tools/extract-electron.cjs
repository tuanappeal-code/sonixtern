const extract=require('extract-zip');
const fs=require('fs'),path=require('path');
const zip=process.argv[2];
const dir=path.resolve(__dirname,'..','node_modules','electron','dist');
extract(zip,{dir}).then(()=>{
  fs.writeFileSync(path.join(dir,'..','path.txt'),'electron.exe');
  console.log('extracted:',fs.existsSync(path.join(dir,'electron.exe')));
}).catch(e=>{console.error('ERR',e.message);process.exit(1)});
