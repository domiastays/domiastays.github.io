/* Gives the team page the same small "claude.use(db/assets)" it was written for, kept in the Google Sheet. */
(()=>{const K="domia-app-key",m=location.hash.match(/k=([\w-]+)/);try{if(m)localStorage.setItem(K,m[1])}catch(e){}
const key=()=>{if(m)return m[1];try{return localStorage.getItem(K)||""}catch(e){return ""}};
window.DOMIA_NS="domia-app-";window.DOMIA_DOOR="team";window.DOMIA_GUEST=new URL("../guest/",location.href).href.split("#")[0]+"#";
window.DOMIA_NODB="Open this page from your team link. You find it in the Google Sheet, in the Domia menu.";
async function api(q){const r=await fetch(window.DOMIA_API,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({...q,k:key()})}),j=await r.json();if(j.error)throw Object.assign(new Error(j.error),{refused:true});return j}
const subs={},pics={},BLANK="data:image/gif;base64,R0lGODlhAQABAAAAACw=";let docs=null,writing=0,edits=0,busy=false,onStatus=null;
const snap=c=>{const d=docs[c]||{},ids=Object.keys(d);return{docs:ids.map(id=>({id,data:()=>d[id]})),empty:!ids.length,metadata:{fromCache:false}}};
/* an answer that left before an edit was saved is thrown away, so it cannot undo the edit on screen */
async function refresh(){if(busy||writing)return;busy=true;const e=edits;try{const j=await api({op:"all"});if(e===edits){docs=j.docs;Object.keys(subs).forEach(c=>subs[c].forEach(s=>s.fn(snap(c))));onStatus?.(j.sync)}}
 catch(x){if(!docs)Object.values(subs).flat().forEach(s=>s.err?.(x))}finally{busy=false}if(e!==edits)refresh()}
/* shortcut: the last save of a home wins, compare versions when several people edit one home at the same time */
async function write(q){writing++;edits++;try{return await api(q)}finally{writing--;edits++;refresh()}}
const db={doc:path=>({set:data=>write({op:"set",path,data}),delete:()=>write({op:"delete",path})}),collection:c=>({onSnapshot(fn,err){(subs[c]=subs[c]||[]).push({fn,err});if(docs)fn(snap(c));else setTimeout(refresh)}})};
const assets={upload:async b=>{const src=await new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(b)});const j=await write({op:"upload",mime:b.type,b64:src.split(",")[1]});pics[j.id]=src;return j}};
window.DOMIA_PIC=(id,done)=>{if(!pics[id]){pics[id]=BLANK;api({op:"photo",id}).then(j=>{pics[id]=j.src||BLANK;done()},()=>delete pics[id])}return pics[id]};
window.DOMIA_STATUS=f=>onStatus=f;window.DOMIA_SYNC=()=>write({op:"sync"});
setInterval(()=>{if(!document.hidden)refresh()},30000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
window.claude={use:async n=>!key()?null:n==="db"?db:n==="assets"?assets:null}})();
