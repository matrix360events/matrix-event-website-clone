import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const files={};
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.vtt':'text/vtt; charset=utf-8','.mp4':'video/mp4','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.json':'application/json','.txt':'text/plain; charset=utf-8','.xml':'application/xml','.woff2':'font/woff2'};
function walk(dir){
  for(const e of fs.readdirSync(dir,{withFileTypes:true})){
    const full=path.join(dir,e.name);
    if(e.isDirectory())walk(full);
    else files['/'+path.relative('web',full)]={type:types[path.extname(e.name)]||'application/octet-stream',data:fs.readFileSync(full).toString('base64')};
  }
}
walk('web');
fs.mkdirSync('dist/server',{recursive:true});
fs.mkdirSync('dist/.openai',{recursive:true});
// Keep large media modules separate and share byte-identical files.
for(const name of fs.readdirSync('dist/server'))if(/^media\d+\.js$/.test(name))fs.unlinkSync('dist/server/'+name);
const api=fs.readFileSync('worker/handler.mjs','utf8').replace('export async function api','async function api');
let imports='',mediaIndex=0;const hashes=new Map();
for(const [key,asset] of Object.entries(files)){
  if(asset.type!=='video/mp4')continue;
  const hash=createHash('sha256').update(asset.data).digest('hex');
  let id=hashes.get(hash);
  if(!id){id='media'+mediaIndex++;hashes.set(hash,id);fs.writeFileSync('dist/server/'+id+'.js','export default '+JSON.stringify(asset)+';');imports+='import '+id+' from "./'+id+'.js";\n';}
  files[key]={media:id};
}
const assetCode=JSON.stringify(files).replace(/\{"media":"(media[0-9]+)"\}/g,'$1');
const serving=String.raw`
function byteLength(data){return data.length/4*3-(data.endsWith('==')?2:data.endsWith('=')?1:0)}
// Decode only the requested range, in small chunks, to keep archive films within Worker memory limits.
function assetStream(data,start,end){
  let next=start;
  return new ReadableStream({pull(controller){
    if(next>end){controller.close();return}
    const last=Math.min(next+49151,end),base=Math.floor(next/3)*4,limit=Math.ceil((last+1)/3)*4;
    const decoded=atob(data.slice(base,limit)),offset=next%3,bytes=new Uint8Array(last-next+1);
    for(let i=0;i<bytes.length;i++)bytes[i]=decoded.charCodeAt(offset+i);
    next=last+1;controller.enqueue(bytes);
    if(next>end)controller.close();
  }});
}
export default {async fetch(request,env){
  try{
    const u=new URL(request.url);
    if(u.pathname.startsWith('/api/'))return await api(request,env);
    const a=assets[u.pathname==='/'?'/index.html':u.pathname];
    if(!a)return new Response('Not found',{status:404});
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    const size=byteLength(a.data),headers={'Accept-Ranges':'bytes','Content-Length':String(size),'Content-Type':a.type,'Cache-Control':a.type.startsWith('text/html')?'no-cache':'public,max-age=300','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
    if(request.method==='HEAD')return new Response(null,{headers});
    const range=request.headers.get('Range');
    if(a.type==='video/mp4'&&range){
      const m=/^bytes=(\d+)-(\d*)$/.exec(range);
      if(m){
        const start=Number(m[1]),end=m[2]?Math.min(Number(m[2]),size-1):size-1;
        if(start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
        return new Response(assetStream(a.data,start,end),{status:206,headers:{...headers,'Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+size}});
      }
    }
    return new Response(assetStream(a.data,0,size-1),{headers});
  }catch(e){return json({error:'We could not save your request. Please retry or contact Matrix directly.'},500)}
}};`;
fs.writeFileSync('dist/server/index.js',imports+api+'\nconst assets='+assetCode+';\n'+serving);
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
console.log('Built Worker with '+Object.keys(files).length+' assets and '+mediaIndex+' unique video files');
