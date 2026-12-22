// app/index.html -> site/team (everything, behind the team key) and site/guest (one stay, no owner or team code)
import {readFileSync as R,writeFileSync as W,cpSync,rmSync} from "fs";
const src=R("app/index.html","utf8"),title=/<title>.*?<\/title>\n/,meta=/<meta name="claude:[^>]*>\n/g,body=src.replace(title,"").replace(meta,"");
const head=(t,d,csp,extra)=>`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${t}</title><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#0F2740">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'self' 'unsafe-inline';style-src 'unsafe-inline';font-src 'self';img-src 'self' data: blob:;connect-src https://script.google.com https://script.googleusercontent.com;base-uri 'none';form-action 'none'">
<link rel="icon" href="${csp}img/icon.png"><link rel="apple-touch-icon" href="${csp}img/icon.png"><meta name="apple-mobile-web-app-title" content="${t}">
${extra}<style>[hidden]{display:none!important}img{max-width:100%}html{padding-top:env(safe-area-inset-top,0px);background:#0A1C2F}</style></head><body>
`;
const team=body.replaceAll('src:url(fonts/','src:url(../guest/fonts/').replaceAll('src="img/','src="../guest/img/').replaceAll('"img/cove.jpg"','"../guest/img/cove.jpg"');
W("site/team/index.html",head("Domia team","","../guest/",'<script src="../guest/config.js"></script><script src="sheet.js"></script>')+team.trimEnd()+"\n</body></html>\n");
let g=body.replace(/^\/\/@team\n[\s\S]*?^\/\/@end\n/gm,"").replace(/<div class="doors">.*?<\/div>\n/,"").replace("Order: tokens, shell, shared parts, guest app, owner app, team desk, movement","Domia Stays guest app");
g=g.slice(0,g.lastIndexOf("}\n</script>"))+R("server/guest-start.txt","utf8");
g=g.replace("<script>\n{",'<script>window.DOMIA_NS="domia-g-"+location.hash.slice(1,7)+"-"</script>\n<script>\n{');
const base="https://domiastays.github.io/guest/";
W("site/guest/index.html",head("Your stay with Domia Stays","","",`<meta property="og:title" content="Your stay with Domia Stays"><meta property="og:description" content="Arrival, Wi-Fi, extras and tips for the area, all in one place."><meta property="og:image" content="${base}img/share.jpg"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">\n<script src="config.js"></script>`)+g.trimEnd()+"\n</body></html>\n");
for(const d of["img","fonts"])cpSync("app/"+d,"site/guest/"+d,{recursive:true});
for(const w of["//@team","split(gross","TEAM_KEY","Team desk","What your owner","commission, %"])if(g.includes(w))throw new Error("team part left in the guest page: "+w);
console.log("guest",g.length,"team",team.length);
