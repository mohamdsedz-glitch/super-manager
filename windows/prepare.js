// Copies the latest web app (one level up) into ./app and bundles the libraries and fonts it loads from the internet,
// so the Windows app starts and works without internet.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),out=path.join(__dirname,'app'),vend=path.join(out,'vendor');
fs.mkdirSync(out,{recursive:true});fs.mkdirSync(path.join(vend,'fonts'),{recursive:true});
for(const f of ['index.html','manifest.webmanifest']) if(fs.existsSync(path.join(root,f))) fs.copyFileSync(path.join(root,f),path.join(out,f));
fs.cpSync(path.join(root,'icons'),path.join(out,'icons'),{recursive:true});
const get=async(u,ua)=>{const r=await fetch(u,ua?{headers:{'User-Agent':ua}}:{});if(!r.ok)throw new Error(u+' -> HTTP '+r.status);return r};
(async()=>{
  const ip=path.join(out,'index.html');let html=fs.readFileSync(ip,'utf8');
  // 1) scripts (required: without them the app cannot start offline)
  const libs=[['https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js','qrcode.min.js'],
              ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js','supabase.js'],
              ['https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js','jsQR.js'],
              ['https://cdnjs.cloudflare.com/ajax/libs/jssip/3.12.0/jssip.min.js','jssip.min.js']];
  for(const [u,n] of libs){
    if(html.indexOf(u)<0)throw new Error('script tag not found in index.html: '+u);
    fs.writeFileSync(path.join(vend,n),Buffer.from(await (await get(u)).arrayBuffer()));
    html=html.split(u).join('vendor/'+n);
  }
  // 2) fonts (optional: if it fails the app falls back to system fonts)
  try{
    const m=html.match(/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com[^"]*)"[^>]*>/);
    if(m){
      let css=await (await get(m[1].replace(/&amp;/g,'&'),'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36')).text();
      const urls=[...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map(x=>x[1]))];
      let i=0;for(const u of urls){const n='f'+(i++)+'.woff2';fs.writeFileSync(path.join(vend,'fonts',n),Buffer.from(await (await get(u)).arrayBuffer()));css=css.split(u).join('fonts/'+n)}
      fs.writeFileSync(path.join(vend,'fonts.css'),css);
      html=html.replace(m[0],'<link rel="stylesheet" href="vendor/fonts.css">');
    }
  }catch(e){console.warn('fonts not bundled:',e.message)}
  fs.writeFileSync(ip,html);
  console.log('app files ready (offline bundle)');
})().catch(e=>{console.error(e);process.exit(1)});
