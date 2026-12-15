// Copies the latest web app (one level up) into ./app
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),out=path.join(__dirname,'app');
fs.mkdirSync(out,{recursive:true});
for(const f of ['index.html','manifest.webmanifest']) if(fs.existsSync(path.join(root,f))) fs.copyFileSync(path.join(root,f),path.join(out,f));
fs.cpSync(path.join(root,'icons'),path.join(out,'icons'),{recursive:true});
console.log('app files ready');
