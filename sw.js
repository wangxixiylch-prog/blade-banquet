'use strict';
const BUILD='play-6.0.0-111f49d24cd7',NAME='blade-banquet-'+BUILD;
const root=new URL('./',self.registration.scope).href;
const files=['','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const urls=files.map(path=>new URL(path,root).href);
const requestURL=(u)=>new Request(u,{credentials:'same-origin',cache:'no-store',redirect:'error'});
const isGame=txt=>txt.length>9238703&&txt.includes('<meta name="banquet-version" content="'+BUILD+'">')&&txt.includes('<!-- banquet-end:'+BUILD+' -->');
async function validate(resp,i){
 if(!resp||!resp.ok||resp.redirected||resp.type==='opaque')return false;
 if(i===0)return isGame(await resp.clone().text());
 if(i===1){try{const data=await resp.clone().json();return data.name==='刀下留鲜'&&data.display==='standalone'}catch{return false}}
 const bytes=new Uint8Array(await resp.clone().arrayBuffer());
 return bytes.length>256&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71
}
async function populate(){
  const pack=await caches.open(NAME);
  const fresh=await Promise.all(urls.map(async(u,i)=>{
    let old=await pack.match(u);
    if(await validate(old,i))return null;
    const response=await fetch(requestURL(u));
    if(!await validate(response,i))throw Error("Game file unavailable");
    // Only the standalone game and its icons are persisted. No login paths or session headers.
    const type=i===0?'text/html; charset=utf-8':i===1?'application/manifest+json':'image/png';
    return new Response(await response.arrayBuffer(),{status:200,headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','X-Banquet-Build':BUILD}})
  }));
  for(let i=fresh.length-1;i>=0;i--)if(fresh[i])await pack.put(urls[i],fresh[i])
}
let saving=null;
function fill(){if(!saving)saving=populate().finally(()=>{saving=null});return saving}
self.addEventListener('install',evt=>evt.waitUntil(fill().then(()=>self.skipWaiting())));
self.addEventListener('activate',evt=>evt.waitUntil((async()=>{
  await self.clients.claim();
  for(const k of await caches.keys())if(k.startsWith('blade-banquet-')&&k!==NAME)await caches.delete(k)
})()));
self.addEventListener('message',evt=>{if(evt.data?.kind==='repair'&&evt.data.version===BUILD)evt.waitUntil(fill())});
self.addEventListener('fetch',evt=>{
 const req=evt.request;
 if(req.method!=='GET')return;
 const url=new URL(req.url);
 if(url.origin!==self.location.origin)return;
 if(url.href.startsWith(root+'?local-check=')){
   evt.respondWith((async()=>{
     try{
       if(url.searchParams.get('local-check')!==BUILD)throw Error();
       const pack=await caches.open(NAME);
       for(let i=0;i<urls.length;i++){
          const file=await pack.match(urls[i]);
          if(!file||file.headers.get('X-Banquet-Build')!==BUILD||!await validate(file,i))throw Error()
       }
       return new Response('ready',{headers:{'Cache-Control':'no-store','X-Banquet-Local':BUILD}})
     }catch{return new Response('missing',{status:503,headers:{'Cache-Control':'no-store'}})}
   })());return
 }
 // Fragments describe a local match, not a different app file.
 url.hash='';
 let key=url.href;
 if(key===root+'index.html'||key===root+'?launch=app'||key===root+'?v=2'||key===root+'?v=3'||key===root+'?v=4'||key===root+'?v=5'||key===root+'?v=6')key=root;
 if(!urls.includes(key))return;
 evt.respondWith((async()=>{
   const cache=await caches.open(NAME);
   const res=await cache.match(key);
   if(res&&res.headers.get('X-Banquet-Build')===BUILD)return res;
   return fetch(req)
 })())
});
