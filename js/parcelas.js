import {mais,$,MOD,esc,fn,num,sum,uid} from './util.js';
import {S,all,put,putMany} from './dados.js';
import {P} from './modelos.js';
import {openForm,setCurMod} from './registos.js';
import {render,toast} from './main.js';
import {CONCELHO,FREGUESIAS} from './concelho.js';
/* ---------- Parcelas georreferenciadas (PU / iSIP) ---------- */
const PTTM06='+proj=tmerc +lat_0=39.66825833333333 +lon_0=-8.133108333333334 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
const loadJs=u=>new Promise((ok,ko)=>{if(document.querySelector(`script[src="${u}"]`))return ok();const e=document.createElement('script');e.src=u;e.onload=ok;e.onerror=()=>ko(new Error('Não foi possível carregar '+u));document.head.appendChild(e)});
const rad=x=>x*Math.PI/180;
function ringArea(c){let s_=0;for(let i=0;i<c.length-1;i++){const[a,b]=c[i],[x,y]=c[i+1];s_+=rad(x-a)*(2+Math.sin(rad(b))+Math.sin(rad(y)))}return Math.abs(s_*6378137*6378137/2)}
function polys(g){return g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]}
function areaHa(g){return sum(polys(g).map(p=>ringArea(p[0])-sum(p.slice(1).map(ringArea))))/1e4}
// a área usada em toda a aplicação é a do P3 (o desenho no mapa é só para localização)
const aOf=p=>+p?.area||0,aReal=aOf;
function aOfT(x){return x.area!=null&&x.area!==''?+x.area:sum((Array.isArray(x.parcelas)?x.parcelas:x.parcela?[x.parcela]:[]).map(id=>aOf(S.parcelas.get(id))))||null}
function geoOf(p){try{return p.geo?JSON.parse(p.geo):null}catch(e){return null}}
function mapCoords(g,f){const m=r=>r.map(f);return g.type==='Polygon'?{type:'Polygon',coordinates:g.coordinates.map(m)}:{type:'MultiPolygon',coordinates:g.coordinates.map(p=>p.map(m))}}
async function readGeo(file){
 const n=file.name.toLowerCase();let feats=[];
 if(n.endsWith('.zip')){await loadJs('https://cdn.jsdelivr.net/npm/shpjs@4.0.4/dist/shp.min.js');let gj=await window.shp(await file.arrayBuffer());(Array.isArray(gj)?gj:[gj]).forEach(c=>feats.push(...(c.features||[])))}
 else if(n.endsWith('.kml')){const x=new DOMParser().parseFromString(await file.text(),'text/xml');
  for(const pm of x.getElementsByTagName('Placemark')){const props={};const nm=pm.getElementsByTagName('name')[0];if(nm)props.name=nm.textContent.trim();
   for(const d of pm.getElementsByTagName('SimpleData'))props[d.getAttribute('name')]=d.textContent.trim();
   for(const d of pm.getElementsByTagName('Data'))props[d.getAttribute('name')]=(d.getElementsByTagName('value')[0]||d).textContent.trim();
   const ring=el=>el?el.getElementsByTagName('coordinates')[0].textContent.trim().split(/\s+/).map(t=>t.split(',').slice(0,2).map(Number)):null;
   const ps=[...pm.getElementsByTagName('Polygon')].map(pg=>[ring(pg.getElementsByTagName('outerBoundaryIs')[0]),...[...pg.getElementsByTagName('innerBoundaryIs')].map(ring)]);
   if(ps.length)feats.push({properties:props,geometry:ps.length===1?{type:'Polygon',coordinates:ps[0]}:{type:'MultiPolygon',coordinates:ps}})}}
 else{const gj=JSON.parse(await file.text());feats=gj.type==='FeatureCollection'?gj.features:gj.type==='Feature'?[gj]:[{properties:{},geometry:gj}];
  const first=feats.find(f=>f.geometry)?.geometry;const c0=first&&polys(first)[0]?.[0]?.[0];
  if(c0&&(Math.abs(c0[0])>180||Math.abs(c0[1])>90)){await loadJs('https://cdn.jsdelivr.net/npm/proj4@2.11.0/dist/proj4.js');const tr=window.proj4(PTTM06,'EPSG:4326');feats=feats.map(f=>f.geometry?{...f,geometry:mapCoords(f.geometry,pt=>tr.forward([pt[0],pt[1]]))}:f)}}
 return feats.filter(f=>f.geometry&&/Polygon/.test(f.geometry.type)).map(f=>{const g=mapCoords(f.geometry,pt=>[+(+pt[0]).toFixed(7),+(+pt[1]).toFixed(7)]);return{props:f.properties||{},geom:g,ha:areaHa(g)}});
}
/* ---------- P3 do parcelário (PDF) ---------- */
const PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
async function pdfLines(file){
 await loadJs(PDFJS+'pdf.min.js');await loadJs(PDFJS+'pdf.worker.min.js');const lib=window.pdfjsLib;lib.GlobalWorkerOptions.workerSrc=PDFJS+'pdf.worker.min.js';
 const doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;const pages=[];
 for(let i=1;i<=doc.numPages;i++){const pg=await doc.getPage(i),tc=await pg.getTextContent();const rows=[];
  for(const it of tc.items){if(!it.str||!it.str.trim())continue;const x=it.transform[4],y=it.transform[5];let r=rows.find(r=>Math.abs(r.y-y)<3);if(!r)rows.push(r={y,it:[]});r.it.push({x,w:it.width||0,s:it.str})}
  rows.sort((a,b)=>b.y-a.y);pages.push(rows.map(r=>{r.it.sort((a,b)=>a.x-b.x);let t='',px=null;for(const c of r.it){if(px!=null)t+=c.x-px>12?'   ':c.x-px>1?' ':'';t+=c.s;px=c.x+c.w}return t.replace(/\s+$/,'')}))}
 return pages}
const numPT=v=>v==null?null:num(String(v).replace(/\s/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'));
const tCase=t=>/[a-zà-ú]/.test(t)?t:t.toLowerCase().replace(/(^|[\s\-\/(])([a-zà-ú])/g,(m,a,b)=>a+b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g,w=>w.toLowerCase()).replace(/^./,c=>c.toUpperCase());
// formato oficial do IFAP: «N.º DO PARCELÁRIO: … Nome da Parcela: …», 2 páginas por parcela
function parseP3ifap(txt){
 const re=/N\.?\s*º\s*DO\s+PARCEL[ÁA]RIO:\s*(\d{8,16})\s+Nome da Parcela:[ \t]*([^\n]*)/gi,hits=[...txt.matchAll(re)];if(!hits.length)return null;
 const out=new Map();
 hits.forEach((h,k)=>{const blk=txt.slice(h.index,hits[k+1]?.index??txt.length),id=h[1];const o=out.get(id)||{id,nome:tCase(h[2].trim().replace(/\s{2,}.*/,'')),area:null,ocupL:[],freg:'',conc:'',lat:null,lon:null};
  const a=blk.match(/[ÁA]rea \(ha\):\s*([\d.,]+)/);if(o.area==null&&a)o.area=numPT(a[1]);
  const c=blk.match(/CONCELHO:\s*(?:\d+\s*-\s*)?(.+?)(?:\s{2,}|\s+FREGUESIA|$)/m);if(c&&!o.conc)o.conc=tCase(c[1].trim());
  const f=blk.match(/FREGUESIA:\s*(?:\d+\s*-\s*)?([^\n]+)/);if(f&&!o.freg)o.freg=tCase(f[1].trim());
  const ll=blk.match(/Lat:\s*(-?\d+[.,]\d+)\s+Long:\s*(-?\d+[.,]\d+)/i);if(ll&&o.lat==null){o.lat=+ll[1].replace(',','.');o.lon=+ll[2].replace(',','.')}
  const oc=blk.split(/C[óo]digo\s+Descri[çc][ãa]o\s+[ÁA]rea \(ha\)/i)[1];
  if(oc&&!o.ocupL.length)for(const ln of oc.split('\n')){if(/[ÚU]ltima Actuali|P[áa]gina/i.test(ln))break;const m=ln.trim().match(/^([A-Z]{3}-[A-Z]{2})\s+(.+?)\s+(\d+[.,]\d+)$/);if(m)o.ocupL.push({c:m[1],d:m[2].replace(/^[A-Z]{3}-[A-Z]{2}:\s*/,''),a:numPT(m[3])})}
  out.set(id,o)});
 return[...out.values()].map(o=>{const pom=sum(o.ocupL.filter(x=>/^POM/.test(x.c)).map(x=>x.a));
  return{...o,pomar:pom||null,ocup:o.ocupL.map(x=>`${x.d} ${fn(x.a,2)} ha`).join(' · '),m:null,p:null}})}
function parseP3(pages){
 const txt=pages.map(p=>p.join('\n')).join('\n\f\n');
 const ifap=parseP3ifap(txt);if(ifap)return ifap;
 const idRe=/(?:n\.?\s*[ºo°]|n[úu]mero|num\.?|c[óo]d(?:igo)?\.?|id\.?)\s*(?:d[ae]\s*)?(?:parcela|parcel[áa]rio|isip|p3|da\s+parcela)?(?:\s*de\s*refer[êe]ncia)?\s*[:.\-–]?\s*(\d[\d .\/-]{4,24}\d)/gi;
 let hits=[...txt.matchAll(idRe)].map(m=>({id:m[1].replace(/[\s.]/g,''),i:m.index}));
 hits=hits.filter(h=>h.id.replace(/\D/g,'').length>=5&&!/^\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}$/.test(h.id));
 const out=new Map();
 const take=(id,blk,ar0)=>{const g=re=>{const m=blk.match(re);return m?m[1].trim():''};
  let area=ar0!=null?ar0:numPT(g(/[áa]rea[^\n\d]{0,40}?(\d{1,4}(?:[.,]\d{1,4})?)\s*(?:ha)?/i))??numPT(g(/(\d{1,4}[.,]\d{2,4})\s*ha\b/i));
  const ocup=g(/ocupa[çc][ãa]o(?:\s+do\s+solo|\s+cultural)?[ \t]*[:\-–]?[ \t]*([^\n]{3,70})/i)||g(/((?:pomar|pereira|macieira|olival|vinha|culturas?\s+arvenses|pastagem|horta|floresta|sequeiro)[^\n]{0,40})/i);
  const freg=g(/freguesia[ \t:]+([^\n]{2,50}?)(?:[ \t]{3,}|$)/im),conc=g(/concelho[ \t:]+([^\n]{2,50}?)(?:[ \t]{3,}|$)/im);
  const cm=blk.match(/(?:\bM|\bX)\s*[:=]?\s*(-?\d{4,7}(?:[.,]\d+)?)[\s;,]+(?:\bP|\bY)\s*[:=]?\s*(-?\d{4,7}(?:[.,]\d+)?)/);
  const o=out.get(id)||{id,area:null,ocup:'',freg:'',conc:'',m:null,p:null};
  if(o.area==null&&area!=null&&area>0&&area<10000)o.area=area;if(!o.ocup)o.ocup=ocup.replace(/\s{2,}.*/,'');if(!o.freg)o.freg=freg;if(!o.conc)o.conc=conc;
  if(cm&&o.m==null){o.m=numPT(cm[1]);o.p=numPT(cm[2])}out.set(id,o)};
 hits.forEach((h,k)=>take(h.id,txt.slice(h.i,hits[k+1]?.i??txt.length)));
 if(!out.size){// tabela: linha com um n.º comprido e uma área decimal
  for(const ln of txt.split('\n')){const id=ln.match(/\b(\d{6,15})\b/),ar=ln.match(/\b(\d{1,4}[.,]\d{2,4})\b(?!\s*[\/-])/);if(id&&ar)take(id[1],ln,numPT(ar[1]))}}
 return[...out.values()];
}
async function openP3(file){
 $('#puL').textContent='A ler o PDF '+file.name+'…';
 let pages;try{pages=await pdfLines(file)}catch(e){$('#puL').textContent='Não foi possível ler o PDF: '+e.message;return}
 const L=parseP3(pages),raw=pages.map((p,i)=>'— página '+(i+1)+' —\n'+p.join('\n')).join('\n');
 const ex=new Map(all('parcelas').filter(p=>p.numParcelario).map(p=>[String(p.numParcelario).replace(/[\s.]/g,''),p]));
 if(!raw.replace(/[—\spágin\d]/g,'').length){$('#puL').innerHTML='<b>O PDF não tem texto</b> (parece uma imagem digitalizada). Peça o P3 no iDigital em formato digital ou exporte as parcelas em shapefile.';return}
 $('#puL').innerHTML=`${L.length?`<p style="margin:0 0 8px">Encontrei <b>${L.length} ${L.length===1?'parcela':'parcelas'}</b> no P3. Confirme e corrija antes de importar:</p>
  <div class="scroll"><table><thead><tr><th><input type="checkbox" id="puA" checked aria-label="Todas" style="min-height:0;width:auto"></th><th>N.º parcela</th><th>Nome</th><th>Área (ha)</th><th>Ocupação / local</th><th>Ação</th></tr></thead><tbody>${L.map((r,i)=>{const o=ex.get(r.id);return `<tr data-p3="${i}">
   <td><input type="checkbox" data-pu="${i}" ${r.ocupL&&!r.pomar?'':'checked'} style="min-height:0;width:auto" aria-label="Importar ${esc(r.id)}"></td>
   <td><input data-f="id" value="${esc(r.id)}" style="min-width:150px"></td><td><input data-f="nome" value="${esc(o?.nome||r.nome||'Parcela '+r.id.slice(-4))}" style="min-width:140px"></td>
   <td><input data-f="area" inputmode="decimal" value="${(r.pomar??r.area)!=null?String(r.pomar??r.area).replace('.',','):''}" style="width:90px">${r.pomar&&r.area?`<br><span class="note" style="margin:0">parcela ${fn(r.area,4)} ha</span>`:''}</td>
   <td>${esc([r.ocup,r.freg,r.conc].filter(Boolean).join(' · '))||'–'}${r.m!=null||r.lat!=null?'<br><span class="note" style="margin:0">com localização</span>':''}</td>
   <td>${o?'<span class="tag t1">Atualizar</span>':'<span class="tag t0">Nova</span>'}</td></tr>`}).join('')}</tbody></table></div>
  <p class="note">${fn(sum(L.map(r=>r.area||0)),4)} ha no total${L.some(r=>r.pomar)?` · pomar ${fn(sum(L.map(r=>r.pomar||0)),2)} ha`:''}. ${L.some(r=>r.ocupL)?'Ficam marcadas só as parcelas com pomar (culturas frutícolas) e a área proposta é a do pomar; pode marcar as outras e corrigir as áreas. ':''}As parcelas com o mesmo n.º são atualizadas (área e ocupação), as outras são criadas com variedade Rocha.</p>`
  :'<p><b>Não consegui identificar parcelas neste PDF.</b> Veja abaixo o texto que li e envie-me o ficheiro para eu ajustar a leitura ao formato do seu P3.</p>'}
  <details style="margin-top:8px"><summary class="note" style="cursor:pointer">Ver o texto lido do PDF</summary><pre style="white-space:pre-wrap;font-size:12px;max-height:240px;overflow:auto;background:var(--bg);padding:8px;border-radius:8px">${esc(raw.slice(0,8000))}</pre></details>`;
 $('#puA')&&($('#puA').onchange=e=>document.querySelectorAll('[data-pu]').forEach(c=>c.checked=e.target.checked));
 const btn=$('#puS');btn.disabled=!L.length;
 btn.onclick=async()=>{let n=0,u=0;const recs=[];let lib=null;
  for(const tr of document.querySelectorAll('[data-p3]')){if(!tr.querySelector('[data-pu]').checked)continue;const r=L[+tr.dataset.p3],g=k=>tr.querySelector(`[data-f=${k}]`).value.trim();
   const id=g('id').replace(/[\s.]/g,''),area=numPT(g('area')),nome=g('nome'),old=ex.get(id);const info=[r.ocup,r.freg,r.conc].filter(Boolean).join(' · ');
   let ll=r.lat!=null?{lat:r.lat,lon:r.lon}:null;if(!ll&&r.m!=null){try{if(!lib){await loadJs('https://cdn.jsdelivr.net/npm/proj4@2.11.0/dist/proj4.js');lib=window.proj4(PTTM06,'EPSG:4326')}const[lo,la]=lib.forward([r.m,r.p]);if(la>36&&la<43)ll={lat:+la.toFixed(6),lon:+lo.toFixed(6)}}catch(e){}}
   const xa=r.area!=null?{areaP3:r.area}:{};
   if(old){u++;recs.push({...old,...xa,nome:nome||old.nome,area:area??old.area,...(info?{ocupacao:info}:{}),...(ll||{}),_upd:Date.now()})}
   else{n++;recs.push({id:uid(),...xa,nome:nome||'Parcela '+id,numParcelario:id,variedade:'Rocha',area:area??null,...(info?{ocupacao:info,notas:'P3: '+info}:{}),...(ll||{}),_upd:Date.now()})}}
  $('#dlg').close();await putMany('parcelas',recs);toast(`${n} ${n===1?'parcela nova':'parcelas novas'}, ${u} ${u===1?'atualizada':'atualizadas'} a partir do P3`)};
}
function openPU(){
 $('#frm').innerHTML=`<div class="row" style="justify-content:space-between"><h2>Importar parcelas do P3 / parcelário</h2><button type="button" class="btn sm" id="fc">Fechar</button></div>
 <p class="note">Escolha o <b>P3 em PDF</b> (lê o n.º de parcela, a área e a ocupação) ou, para ter também o desenho das parcelas no mapa, exporte no iDigital / iSIP (IFAP) e escolha o ficheiro: <b>shapefile em .zip</b> (com .shp, .dbf e .prj), <b>GeoJSON</b> ou <b>KML</b>. Coordenadas em PT-TM06 (ETRS89) são convertidas automaticamente. Parcelas com o mesmo n.º de parcela são atualizadas em vez de duplicadas.</p>
 <div class="fg"><label class="w" for="puF">Ficheiro<input type="file" id="puF" accept=".pdf,.zip,.geojson,.json,.kml"></label></div><div id="puL" class="note"></div>
 <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn p" id="puS" disabled>Importar selecionadas</button></div>`;
 $('#fc').onclick=()=>{$('#dlg').close();render()};
 let F=[];
 const draw=()=>{const keys=[...new Set(F.flatMap(f=>Object.keys(f.props)))];
  const g=(re)=>keys.find(k=>re.test(k))||keys[0]||'';
  const kn=$('#puN')?.value??g(/parc|p3|num|n_|^id/i),km=$('#puM')?.value??g(/nome|name|desig|denom|local/i);
  const ex=new Map(all('parcelas').filter(p=>p.numParcelario).map(p=>[String(p.numParcelario),p]));
  $('#puL').innerHTML=`<div class="row" style="margin-bottom:10px"><label for="puN" style="flex:1 1 200px">Campo com o n.º de parcela<select id="puN">${keys.map(k=>`<option ${k===kn?'selected':''}>${esc(k)}</option>`).join('')}</select></label>
   <label for="puM" style="flex:1 1 200px">Campo com o nome<select id="puM"><option value="">— usar o n.º —</option>${keys.map(k=>`<option ${k===km?'selected':''}>${esc(k)}</option>`).join('')}</select></label></div>
   <div class="scroll"><table><thead><tr><th><input type="checkbox" id="puA" checked aria-label="Todas" style="min-height:0;width:auto"></th><th>N.º parcela</th><th>Nome</th><th class="n">Área SIG</th><th>Ação</th></tr></thead><tbody>${F.map((f,i)=>{const nn=String(f.props[kn]??'');return `<tr><td><input type="checkbox" data-pu="${i}" checked style="min-height:0;width:auto" aria-label="Importar"></td><td>${esc(nn)}</td><td>${esc(km?f.props[km]??'':'')}</td><td class="n">${fn(f.ha,2)} ha</td><td>${ex.has(nn)?'<span class="tag t1">atualizar</span>':'<span class="tag t0">nova</span>'}</td></tr>`}).join('')}</tbody></table></div>
   <p class="note">${F.length} ${F.length===1?'parcela':'parcelas'} · ${fn(sum(F.map(f=>f.ha)),2)} ha no total</p>`;
  $('#puN').onchange=draw;$('#puM').onchange=draw;$('#puA').onchange=e=>document.querySelectorAll('[data-pu]').forEach(c=>c.checked=e.target.checked);$('#puS').disabled=!F.length};
 $('#puF').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(/\.pdf$/i.test(f.name)){F=[];return openP3(f)}$('#puL').textContent='A ler '+f.name+'…';
  try{F=await readGeo(f);if(!F.length)throw new Error('Não encontrei polígonos no ficheiro');draw()}catch(err){F=[];$('#puL').textContent='Erro: '+err.message;$('#puS').disabled=true}};
 $('#puS').onclick=async()=>{const kn=$('#puN').value,km=$('#puM').value;const ex=new Map(all('parcelas').filter(p=>p.numParcelario).map(p=>[String(p.numParcelario),p]));
  const sel=[...document.querySelectorAll('[data-pu]')].filter(c=>c.checked).map(c=>F[+c.dataset.pu]);let n=0,u=0;
  const recs=sel.map(f=>{const nn=String(f.props[kn]??'').trim(),nm=km?String(f.props[km]??'').trim():'';const old=ex.get(nn);const ha=+f.ha.toFixed(4);
   if(old){u++;return{...old,geo:JSON.stringify(f.geom),areaSig:ha,area:old.area||+ha.toFixed(2),_upd:Date.now()}}
   n++;return{id:uid(),nome:nm||('Parcela '+(nn||n)),numParcelario:nn,variedade:'Rocha',area:+ha.toFixed(2),areaSig:ha,geo:JSON.stringify(f.geom),_upd:Date.now()}});
  $('#dlg').close();await putMany('parcelas',recs);toast(`${n} ${n===1?'parcela nova':'parcelas novas'}, ${u} ${u===1?'atualizada':'atualizadas'}`)};
 $('#dlg').showModal();
}
function parcMap(){
 const ps=all('parcelas').map(p=>({p,g:geoOf(p)})).filter(x=>x.g),pp=all('parcelas').filter(p=>!geoOf(p)&&p.lat!=null&&p.lon!=null);
 if(!ps.length&&!pp.length)return `<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><div><h2>Mapa das parcelas</h2><p class="note" style="margin-top:4px">Importe as parcelas do PU / parcelário para as ver desenhadas com a área real.</p></div><button class="btn p" id="bPU2">Importar do P3 / PU</button></div></div>`;
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const{g}of ps)for(const pl of polys(g))for(const[a,b]of pl[0]){x0=Math.min(x0,a);x1=Math.max(x1,a);y0=Math.min(y0,b);y1=Math.max(y1,b)}
 const rD=p=>Math.sqrt(Math.max(+p.area||+p.areaP3||0.1,0.02)*1e4/Math.PI)/111320;for(const p of pp){const r=rD(p);x0=Math.min(x0,p.lon-r/0.77);x1=Math.max(x1,p.lon+r/0.77);y0=Math.min(y0,p.lat-r);y1=Math.max(y1,p.lat+r)}
 const ests=all('estacoes').filter(e=>e.lat!=null&&e.lon!=null);for(const e of ests){x0=Math.min(x0,e.lon);x1=Math.max(x1,e.lon);y0=Math.min(y0,e.lat);y1=Math.max(y1,e.lat)}
 const k=Math.cos(rad((y0+y1)/2)),W=(x1-x0)*k||1e-4,H=(y1-y0)||1e-4,pad_=Math.max(W,H)*0.08,X=v=>(v-x0)*k+pad_,Y=v=>(y1-v)+pad_,VW=W+2*pad_,VH=H+2*pad_,fs=Math.max(VW,VH)/38;
 const pal=['#b8c430','#8fbf4a','#d9b23a','#6aa86a','#c9d34a','#a3b836'];
 const shapes=ps.map(({p,g},i)=>{const d=polys(g).map(pl=>pl.map(r=>'M'+r.map(([a,b])=>X(a).toFixed(6)+' '+Y(b).toFixed(6)).join('L')+'Z').join('')).join('');
  let cx=0,cy=0,n=0;for(const[a,b]of polys(g)[0][0]){cx+=a;cy+=b;n++}cx/=n;cy/=n;
  return `<g data-edit="${esc(p.id)}" style="cursor:pointer"><path d="${d}" fill="${pal[i%pal.length]}" fill-opacity=".55" stroke="#1f4a30" stroke-width="2" vector-effect="non-scaling-stroke" fill-rule="evenodd"><title>${esc(p.nome)} · ${fn(p.areaSig,2)} ha</title></path>
   <text x="${X(cx)}" y="${Y(cy)}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" fill="var(--ink)" style="font-weight:600;paint-order:stroke;stroke:var(--card);stroke-width:${fs/5}px">${esc(p.nome)}</text></g>`}).join('');
 const ptsS=pp.map((p,i)=>{const r=rD(p);return `<g data-edit="${esc(p.id)}" style="cursor:pointer"><circle cx="${X(p.lon)}" cy="${Y(p.lat)}" r="${r}" fill="${pal[(i+ps.length)%pal.length]}" fill-opacity=".55" stroke="#1f4a30" stroke-width="2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"><title>${esc(p.nome)} · ${fn(p.area,2)} ha (localização do P3)</title></circle><text x="${X(p.lon)}" y="${Y(p.lat)}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" fill="var(--ink)" style="font-weight:600;paint-order:stroke;stroke:var(--card);stroke-width:${fs/5}px">${esc(p.nome)}</text></g>`}).join('');
 const st=ests.map(e=>`<g><circle cx="${X(e.lon)}" cy="${Y(e.lat)}" r="${fs/3}" fill="#c63a22" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/><text x="${X(e.lon)+fs/2}" y="${Y(e.lat)}" font-size="${fs*.8}" dominant-baseline="middle" fill="#c63a22" style="font-weight:600;paint-order:stroke;stroke:var(--card);stroke-width:${fs/6}px">${esc(e.id)}</text></g>`).join('');
 const tot=sum(ps.map(x=>x.p.areaSig||0));
 return `<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><h2>Mapa das parcelas</h2><span class="note" style="margin:0">${ps.length?ps.length+' parcelas desenhadas · '+fn(tot,2)+' ha SIG · ':''}${pp.length?pp.length+' pela localização do P3 · ':''}toque numa parcela para editar</span></div>
 <svg viewBox="0 0 ${VW} ${VH}" style="width:100%;height:clamp(260px,50vw,460px);margin-top:10px;background:color-mix(in srgb,var(--pear) 7%,var(--card));border-radius:10px" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mapa das parcelas">${shapes}${ptsS}${st}</svg>
 <p class="note">Desenho a partir das coordenadas do parcelário (norte para cima).${pp.length?' Os círculos tracejados marcam o centro das parcelas importadas do P3, com tamanho proporcional à área (o P3 em PDF não traz o contorno; para o desenho exato importe o shapefile).':''} ${ests.length?'Pontos vermelhos: estações meteorológicas.':''} A imagem de satélite de fundo não está disponível nesta aplicação.</p></div>`;
}

/* ---------- Mapa do concelho do Cadaval sobre ortofoto (DGT · OrtoSat 2023, WMS em EPSG:3857, por mosaicos) ----------
   Coordenadas "do mundo": píxeis Web Mercator ao nível 18 (≈0,46 m por píxel aqui), com origem no canto do concelho. */
const RM=20037508.34,Z0=18,TS=256,WORLD=TS*2**Z0;
const mx=lon=>lon*RM/180,my=lat=>Math.log(Math.tan((90+lat)*Math.PI/360))*RM/Math.PI;
const wX=x=>(x+RM)/(2*RM)*WORLD,wY=y=>(RM-y)/(2*RM)*WORLD;
const ORTO=(()=>{const xs=CONCELHO.map(c=>wX(mx(c[0]))),ys=CONCELHO.map(c=>wY(my(c[1]))),m=3000;// margem de ~1,4 km
 const x0=Math.min(...xs)-m,y0=Math.min(...ys)-m;return{x0,y0,w:Math.max(...xs)+m-x0,h:Math.max(...ys)+m-y0}})();
const MPP=2*RM/WORLD*Math.cos(rad(39.24));
const o2px=(lon,lat)=>[wX(mx(lon))-ORTO.x0,wY(my(lat))-ORTO.y0];
const px2o=(px,py)=>{const x=(px+ORTO.x0)/WORLD*2*RM-RM,y=RM-(py+ORTO.y0)/WORLD*2*RM;return[+(x*180/RM).toFixed(7),+((360/Math.PI)*Math.atan(Math.exp(y*Math.PI/RM))-90).toFixed(7)]};
const inOrto=c=>{if(!c)return false;const[x,y]=o2px(c[0],c[1]);return x>=0&&y>=0&&x<=ORTO.w&&y<=ORTO.h};
const WMS='https://ortos.dgterritorio.gov.pt/wms/ortosat2023?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ortoSat2023-CorVerdadeira&STYLES=&CRS=EPSG:3857&FORMAT=image/jpeg&WIDTH=256&HEIGHT=256&BBOX=';
function tileUrl(z,x,y){const n=2**z,t=2*RM/n;return WMS+[(x*t-RM).toFixed(2),(RM-(y+1)*t).toFixed(2),((x+1)*t-RM).toFixed(2),(RM-y*t).toFixed(2)].join(',')}
function tileLayer(box,z,W,H){if(!box)return;const tw=TS*2**(Z0-z),s=MP.s,want=new Set();
 const wx0=ORTO.x0-MP.tx/s,wy0=ORTO.y0-MP.ty/s,wx1=wx0+W/s,wy1=wy0+H/s;
 const ax=Math.floor(wx0/tw),bx=Math.floor(wx1/tw),ay=Math.floor(wy0/tw),by=Math.floor(wy1/tw);
 if((bx-ax+1)*(by-ay+1)>160)return;const L=box._L||(box._L=new Map());// a cache vive no próprio elemento (cada render cria um novo)
 for(let x=ax;x<=bx;x++)for(let y=ay;y<=by;y++){const k=z+'/'+x+'/'+y;want.add(k);let im=L.get(k);
  if(!im){im=new Image();im.decoding='async';im.alt='';im.draggable=false;im.onload=()=>im.classList.add('ok');im.src=tileUrl(z,x,y);box.appendChild(im);L.set(k,im)}
  const sz=tw*s;im.style.transform=`translate(${((x*tw-ORTO.x0)*s+MP.tx).toFixed(1)}px,${((y*tw-ORTO.y0)*s+MP.ty).toFixed(1)}px)`;im.style.width=im.style.height=(sz+.6).toFixed(1)+'px'}
 for(const[k,im]of L)if(!want.has(k)){im.remove();L.delete(k)}}
function mapTiles(){const el=$('#om');if(!el)return;const W=el.clientWidth,H=el.clientHeight,d=Math.min(2,window.devicePixelRatio||1);
 const z=Math.max(10,Math.min(19,Math.round(Z0+Math.log2(MP.s*d))));
 tileLayer($('#omtb'),Math.max(10,z-3),W,H);tileLayer($('#omt'),z,W,H)}
// limite do concelho e sombra fora dele
const CRING=()=>'M'+CONCELHO.map(([a,b])=>o2px(a,b).map(v=>v.toFixed(0)).join(' ')).join('L')+'Z';
const MP={s:0,tx:0,ty:0,draw:null,sel:null,box:null};
const MPAL=['#f2f53a','#6fe3ff','#ffb347','#8dff6e','#ff7ad9','#ffe08a','#8ab4ff','#ff8a8a','#c6ff4d','#ffd1f0'];
const mParcs=()=>all('parcelas').sort((a,b)=>(a.nome||'').localeCompare(b.nome||'','pt'));
const mCol=p=>MPAL[Math.max(0,mParcs().findIndex(x=>x.id===p.id))%MPAL.length];
function parcCenter(p){const g=geoOf(p);if(g){const r=polys(g)[0][0].slice(0,-1);return[sum(r.map(v=>v[0]))/r.length,sum(r.map(v=>v[1]))/r.length]}return p.lat!=null&&p.lon!=null?[+p.lon,+p.lat]:null}
const gmaps=c=>c?`https://www.google.com/maps/@?api=1&map_action=map&center=${c[1]},${c[0]}&zoom=18&basemap=satellite`:'https://www.google.com/maps';
// No editor os botões ficam sobre o mapa; na pré-visualização, numa linha por cima, para não taparem as parcelas.
const mapCtl=c=>`<div class="omz${c}" role="group" aria-label="Controlos do mapa"><button type="button" data-mz="in" aria-label="Aproximar">+</button><button type="button" data-mz="out" aria-label="Afastar">−</button><button type="button" data-mz="all" aria-label="Ver o concelho todo" title="Concelho do Cadaval"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 6l5-2 4 3 5-1-1 6 2 5-6 2-4-2-5 1 1-6z"/></svg></button><button type="button" data-mz="fit" aria-label="Ver todas as parcelas"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div>`;
function mapBox(edit){
 return `<div class="omap${edit?' big':''}" id="om"><div class="omtl" id="omtb"></div><div class="omtl" id="omt"></div><svg id="omsv" preserveAspectRatio="none"></svg>
 ${edit?mapCtl(''):''}
 <div class="omh" id="omh" ${MP.draw?'':'hidden'}></div><div class="omb" id="omb" hidden><button type="button" data-mpa="undo">Desfazer</button><button type="button" data-mpa="cancel">Cancelar</button><button type="button" class="p" data-mpa="save">Guardar</button></div><div class="omsrc">Ortofoto OrtoSat 2023 · limites CAOP 2025 © DGT</div></div>`}
function mapCard(){
 const ps=all('parcelas');if(!ps.length||!ps.some(p=>inOrto(parcCenter(p))))return parcMap();
 const n=ps.filter(p=>geoOf(p)).length;
 return `<div class="card" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><div><h2>Mapa das parcelas</h2><p class="note" style="margin:4px 0 0">${n} de ${ps.length} com contorno desenhado · toque numa parcela para a abrir no mapa</p></div><div class="omctl"><a class="btn p" href="#mapa">${n<ps.length?'Desenhar contornos':'Abrir mapa'}</a>${mapCtl(' fora')}</div></div><div style="margin-top:10px">${mapBox(false)}</div></div>`}
function vMapa(){
 const ps=mParcs();
 return `<div class="top"><div><h1>Mapa das parcelas</h1>${mais('Ortofoto de satélite da DGT (2023)','Escolha uma parcela e toque nos cantos para desenhar o contorno: a área é calculada automaticamente.')}</div><div class="row"><button class="btn" id="bPU">Importar do P3 / parcelário</button><a class="btn" href="#parcelas">Lista de parcelas</a></div></div>
 ${ps.length?'':`<div class="card" style="margin-bottom:16px"><p style="margin:0">Ainda não há parcelas. Importe o P3 ou crie uma parcela e depois desenhe-a aqui.</p></div>`}
 <div class="mapw">${mapBox(true)}<div class="card mside" id="mside">${mapSide()}</div></div>`}
function mapSide(){
 const D=MP.draw;
 if(D){const p=S.parcelas.get(D.id)||D.novo||{},n=D.pts.length,ha=n>=3?areaHa({type:'Polygon',coordinates:[[...D.pts,D.pts[0]]]}):0;
  return `<h2>A desenhar: ${esc(p.nome||'')}</h2>
  <p class="note">Toque nos cantos da parcela, um a seguir ao outro, à volta. Arraste um ponto para o acertar; os pontos colam aos cantos das parcelas vizinhas.</p>
  <div class="mstat"><div><span class="note">Pontos</span><b>${n}</b></div><div><span class="note">Área desenhada</span><b>${n>=3?fn(ha,2)+' ha':'–'}</b></div>${p.area?`<div><span class="note">Área P3</span><b>${fn(p.area,2)} ha</b></div>`:''}</div>
  <p class="note" style="margin:0">${p.area?'O desenho serve para ver a parcela no mapa; em toda a aplicação conta a área do P3.':'Esta parcela não tem área do P3: fica com a área desenhada.'}</p>
  <div class="row" style="margin-top:10px"><button type="button" class="btn" data-mpa="undo" ${n?'':'disabled'}>Desfazer ponto</button><button type="button" class="btn" data-mpa="clear" ${n?'':'disabled'}>Recomeçar</button></div>
  <div class="row" style="margin-top:8px"><button type="button" class="btn" data-mpa="cancel">Cancelar</button><button type="button" class="btn p" data-mpa="save" ${n>=3?'':'disabled'}>Guardar contorno</button></div>
  ${geoOf(p)?'<button type="button" class="btn sm x" data-mpa="del" style="margin-top:14px">Apagar o contorno desta parcela</button>':''}`}
 const ps=mParcs(),n=ps.filter(p=>geoOf(p)).length;
 return `<div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">Parcelas</h2><button type="button" class="btn sm p" data-mpnew="1">+ Nova parcela</button></div>
 ${MP.novo?`<form class="mnew" id="mnew"><label for="mnN">Nome da parcela nova (fora do P3)<input id="mnN" required maxlength="60" placeholder="Ex.: Vinha velha"></label><div class="row" style="margin-top:8px"><button type="button" class="btn sm" data-mpnew="0">Cancelar</button><button class="btn sm p">Desenhar no mapa</button></div></form>`:''}
 <p class="note" style="margin-top:2px">${n} de ${ps.length} com contorno · ${fn(sum(ps.map(p=>{const g=geoOf(p);return g?areaHa(g):0})),2)} ha desenhados</p>
 <div class="mlist">${ps.map(p=>{const g=geoOf(p),c=parcCenter(p),out=c&&!inOrto(c);return `<div class="mpi${MP.sel===p.id?' on':''}" data-mpsel="${esc(p.id)}"><span class="sw" style="background:${mCol(p)}"></span>
  <div class="mt"><b>${esc(p.nome||'Parcela')}</b><span class="note">${g?'contorno '+fn(areaHa(g),2)+' ha':'sem contorno'}${p.area?(p.numParcelario?' · P3 ':' · fora do P3 · ')+fn(p.area,2)+' ha':''}${out?' · fora da ortofoto':''}</span>
  ${MP.sel===p.id?`<span class="mlk"><a href="${gmaps(c)}" target="_blank" rel="noopener">Ver no Google Maps ↗</a> <a href="#parcelas" data-mped="${esc(p.id)}">Ficha da parcela</a></span>`:''}</div>
  <button type="button" class="btn sm${g?'':' p'}" data-mpdraw="${esc(p.id)}">${g?'Editar':'Desenhar'}</button></div>`}).join('')}</div>
 <p class="note" style="margin-top:12px">Dica: aproxime bastante antes de marcar os cantos. Para usar outro programa (Google My Maps, Google Earth) desenhe lá, exporte em KML e importe em «Importar do P3 / parcelário».</p>`}
// Mapas pequenos: um nome composto parte-se em duas linhas, o mais iguais possível.
export function duasLinhas(nome){
 const p=nome.trim().split(/\s+/);if(p.length<2)return[p[0]||''];
 let m=null;for(let i=1;i<p.length;i++){const L=[p.slice(0,i).join(' '),p.slice(i).join(' ')],n=Math.max(L[0].length,L[1].length);if(!m||n<m.n)m={n,L}}
 return m.L;
}
// O maior corpo de letra, entre 14 e 10 px, em que nenhum nome toca noutro.
export function corpoNomes(N,s){
 for(let f=14;f>10;f--){
  const R=N.map(({x,y,L})=>({x:x*s,y:y*s,w:Math.max(...L.map(t=>t.length))*f*.6,h:L.length*f*1.1}));
  if(!R.some((a,i)=>R.some((b,j)=>j>i&&Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.y-b.y)<(a.h+b.h)/2)))return f;
 }
 return 10;
}
function mapPaint(){
 const sv=$('#omsv');if(!sv)return;const om=$('#om'),duas=!om.classList.contains('big')&&om.clientWidth<600,nomes=[];const k=1/MP.s,D=MP.draw,ps=mParcs();let h='',lb='';
 const pth=r=>'M'+r.map(([a,b])=>o2px(a,b).map(v=>v.toFixed(1)).join(' ')).join('L')+'Z';
 for(const p of ps){if(D&&D.id===p.id)continue;const g=geoOf(p),c=mCol(p),on=MP.sel===p.id,dim=D?.4:1;
  if(g)h+=`<path data-mp="${esc(p.id)}" d="${polys(g).map(pl=>pl.map(pth).join('')).join('')}" fill="${c}" fill-opacity="${(on?.38:.2)*dim}" stroke="${c}" stroke-opacity="${dim}" stroke-width="${on?4:2.5}" vector-effect="non-scaling-stroke" fill-rule="evenodd"/>`;
  else if(p.lat!=null&&p.lon!=null){const[x,y]=o2px(+p.lon,+p.lat),r=Math.sqrt(Math.max(+p.area||+p.areaP3||.1,.02)*1e4/Math.PI)/MPP;
   h+=`<circle data-mp="${esc(p.id)}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${c}" fill-opacity="${(on?.3:.14)*dim}" stroke="${c}" stroke-opacity="${dim}" stroke-width="${on?3.5:2.2}" stroke-dasharray="7 5" vector-effect="non-scaling-stroke"/>`}
  const cc=parcCenter(p);if(cc&&!D){const[x,y]=o2px(cc[0],cc[1]);nomes.push({x,y,L:duas?duasLinhas(p.nome||''):[p.nome||'']})}}
 const F=duas?corpoNomes(nomes,MP.s):14;
 for(const{x,y,L}of nomes)lb+=`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${(F*k).toFixed(2)}" stroke-width="${(F/4*k).toFixed(2)}" class="oml">${L.length<2?esc(L[0]):L.map((t,i)=>`<tspan x="${x.toFixed(1)}" dy="${((i?1.1:-.55)*F*k).toFixed(2)}">${esc(t)}</tspan>`).join('')}</text>`;
 for(const e of all('estacoes'))if(e.lat!=null&&e.lon!=null){const[x,y]=o2px(+e.lon,+e.lat);h+=`<circle cx="${x}" cy="${y}" r="${6*k}" fill="#e2412a" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/>`;lb+=`<text x="${x+9*k}" y="${y}" font-size="${12*k}" stroke-width="${3*k}" class="oml" text-anchor="start" style="fill:#ffd9d2">${esc(e.id)}</text>`}
 if(D){const P=D.pts.map(([a,b])=>o2px(a,b)),c=S.parcelas.get(D.id)?mCol(S.parcelas.get(D.id)):MPAL[mParcs().length%MPAL.length];
  if(P.length>1)h+=`<path d="M${P.map(v=>v.join(' ')).join('L')}${P.length>2?'Z':''}" fill="${c}" fill-opacity=".3" stroke="${c}" stroke-width="3" vector-effect="non-scaling-stroke"/>`;
  P.forEach(([x,y],i)=>{h+=`<circle data-v="${i}" cx="${x}" cy="${y}" r="${(i===P.length-1?10:8)*k}" fill="${i===0?'#fff':c}" stroke="#111" stroke-width="2" vector-effect="non-scaling-stroke" style="cursor:move"/>`})}
 const cr=CRING(),fz=Math.min(15*k,700);
 const fr=FREGUESIAS.map(f=>`<path d="${f.r.map(r=>'M'+r.map(([a,b])=>o2px(a,b).map(v=>v.toFixed(0)).join(' ')).join('L')+'Z').join('')}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.4" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>`).join('');
 const fl=MP.s<.2?FREGUESIAS.map(f=>{const[x,y]=o2px(f.c[0],f.c[1]);return `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" font-size="${fz.toFixed(1)}" stroke-width="${(fz/4).toFixed(1)}" class="oml ofr">${esc(f.nome)}</text>`}).join(''):'';
 sv.innerHTML=`<path d="M-99999 -99999H${ORTO.w+99999}V${ORTO.h+99999}H-99999Z${cr}" fill="#0b1a0e" fill-opacity=".38" fill-rule="evenodd"/>${fr}<path d="${cr}" fill="none" stroke="#ffe27a" stroke-width="2.5" stroke-dasharray="10 6" vector-effect="non-scaling-stroke"/>`+h+fl+lb;
 const ob=$('#omb');if(ob){ob.hidden=!D;if(D){ob.querySelector('[data-mpa=save]').disabled=D.pts.length<3;ob.querySelector('[data-mpa=undo]').disabled=!D.pts.length}}
 const hm=$('#omh');if(hm){hm.hidden=!D;if(D)hm.textContent=D.pts.length<3?`Toque nos cantos de «${(S.parcelas.get(D.id)||D.novo)?.nome||''}» (${D.pts.length} de pelo menos 3)`:'Continue a tocar nos cantos ou carregue em «Guardar»'}}
function mapApply(){const el=$('#om'),sv=$('#omsv');if(!el||!sv||!MP.s)return;const W=el.clientWidth,H=el.clientHeight;
 sv.setAttribute('viewBox',`${(-MP.tx/MP.s).toFixed(2)} ${(-MP.ty/MP.s).toFixed(2)} ${(W/MP.s).toFixed(2)} ${(H/MP.s).toFixed(2)}`);mapTiles();mapPaint()}
function mapLim(){const el=$('#om');return Math.max(el.clientWidth/ORTO.w,el.clientHeight/ORTO.h)}
function mapZoom(f,cx,cy){const s=Math.min(5,Math.max(mapLim(),MP.s*f));MP.tx=cx-(cx-MP.tx)*s/MP.s;MP.ty=cy-(cy-MP.ty)*s/MP.s;MP.s=s}
function mapFit(box){const el=$('#om');if(!el)return;const W=el.clientWidth,H=el.clientHeight;const[x0,y0,x1,y1]=box||mapBounds();
 MP.s=Math.min(5,Math.max(mapLim(),Math.min(W/Math.max(x1-x0,1),H/Math.max(y1-y0,1))*.88));MP.tx=W/2-(x0+x1)/2*MP.s;MP.ty=H/2-(y0+y1)/2*MP.s;mapApply()}
function parcBox(p){const g=geoOf(p);let pts=[];if(g)pts=polys(g)[0][0].map(([a,b])=>o2px(a,b));else{const c=parcCenter(p);if(!c)return null;const[x,y]=o2px(c[0],c[1]),r=Math.sqrt(Math.max(+p.area||+p.areaP3||.3,.05)*1e4)/MPP*.9;pts=[[x-r,y-r],[x+r,y+r]]}
 return[Math.min(...pts.map(v=>v[0])),Math.min(...pts.map(v=>v[1])),Math.max(...pts.map(v=>v[0])),Math.max(...pts.map(v=>v[1]))]}
function mapBounds(){const bs=all('parcelas').map(parcBox).filter(Boolean).filter(b=>b[2]>0&&b[3]>0&&b[0]<ORTO.w&&b[1]<ORTO.h);if(!bs.length)return[0,0,ORTO.w,ORTO.h];
 const p=60;return[Math.min(...bs.map(b=>b[0]))-p,Math.min(...bs.map(b=>b[1]))-p,Math.max(...bs.map(b=>b[2]))+p,Math.max(...bs.map(b=>b[3]))+p]}
function mapSnap(ix,iy){// cola ao canto de outra parcela a menos de 12 px no ecrã
 let best=null,bd=12/MP.s;for(const p of all('parcelas')){if(p.id===MP.draw.id)continue;const g=geoOf(p);if(!g)continue;for(const pl of polys(g))for(const r of pl)for(const v of r){const[x,y]=o2px(v[0],v[1]),d=Math.hypot(x-ix,y-iy);if(d<bd){bd=d;best=v}}}
 return best?[best[0],best[1]]:px2o(ix,iy)}
function mapDraw(id){const p=S.parcelas.get(id);if(!p)return;const g=geoOf(p);
 MP.sel=id;MP.draw={id,pts:g?polys(g)[0][0].slice(0,-1).map(v=>[v[0],v[1]]):[]};
 const b=parcBox(p);if(b&&inOrto(parcCenter(p))){const m=(b[2]-b[0])*.5+40;mapFit([b[0]-m,b[1]-m,b[2]+m,b[3]+m])}else mapApply();
 $('#mside').innerHTML=mapSide();$('#om').scrollIntoView({block:'nearest',behavior:'smooth'})}
async function mapAct(a){const D=MP.draw;if(!D)return;const p=S.parcelas.get(D.id)||D.novo;
 if(a==='undo')D.pts.pop();else if(a==='clear')D.pts=[];else if(a==='cancel')MP.draw=null;
 else if(a==='save'&&D.pts.length>=3&&p){const g={type:'Polygon',coordinates:[[...D.pts,D.pts[0]]]},ha=+areaHa(g).toFixed(4),r=D.pts;
  const lon=+(sum(r.map(v=>v[0]))/r.length).toFixed(6),lat=+(sum(r.map(v=>v[1]))/r.length).toFixed(6);MP.draw=null;
  await put('parcelas',{...p,id:D.id,geo:JSON.stringify(g),areaSig:ha,lat,lon,...(p.area?{}:{area:+ha.toFixed(2)})});MP.sel=D.id;toast(`Contorno de «${p.nome}» guardado · ${fn(ha,2)} ha`);return}
 else if(a==='del'&&S.parcelas.get(D.id)){MP.draw=null;const{geo,areaSig,...rest}=p;await put('parcelas',rest);toast('Contorno apagado','Anular',()=>put('parcelas',p));return}
 mapApply();$('#mside').innerHTML=mapSide()}
function afterMapa(edit){
 const el=$('#om');if(!el)return;
 const key=edit?'mapa':'parcelas',np=all('parcelas').length;if(MP.box!==key||!MP.s||MP.np!==np){MP.box=key;MP.np=np;if(!edit)MP.draw=null;MP.s=0;requestAnimationFrame(()=>{const b=MP.draw||MP.sel&&edit?parcBox(S.parcelas.get(MP.draw?.id||MP.sel)||{}):null;if(b){const m=(b[2]-b[0])*.6+60;mapFit([b[0]-m,b[1]-m,b[2]+m,b[3]+m])}else mapFit()})}else mapApply();
 const pts=new Map();let moved=false,vd=null,down=null;
 const loc=e=>{const r=el.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
 el.onpointerdown=e=>{if(e.target.closest('.omz,.omb'))return;try{el.setPointerCapture(e.pointerId)}catch(_){}const l=loc(e);pts.set(e.pointerId,l);
  if(pts.size===1){down=l;moved=false;const v=e.target.closest('[data-v]');vd=MP.draw&&v?+v.dataset.v:null}else vd=null;el.classList.add('drag')};
 el.onpointermove=e=>{if(!pts.has(e.pointerId))return;const o=pts.get(e.pointerId),n=loc(e);pts.set(e.pointerId,n);
  if(down&&Math.hypot(n[0]-down[0],n[1]-down[1])>6)moved=true;if(!moved)return;
  if(vd!=null&&pts.size===1){MP.draw.pts[vd]=mapSnap((n[0]-MP.tx)/MP.s,(n[1]-MP.ty)/MP.s);mapPaint();return}
  if(pts.size===1){MP.tx+=n[0]-o[0];MP.ty+=n[1]-o[1]}
  else{const q=[...pts.entries()].find(([k])=>k!==e.pointerId)[1],d0=Math.hypot(o[0]-q[0],o[1]-q[1]),d1=Math.hypot(n[0]-q[0],n[1]-q[1]);
   const m0=[(o[0]+q[0])/2,(o[1]+q[1])/2],m1=[(n[0]+q[0])/2,(n[1]+q[1])/2];if(d0>0)mapZoom(d1/d0,m0[0],m0[1]);MP.tx+=m1[0]-m0[0];MP.ty+=m1[1]-m0[1]}
  mapApply()};
 const up=e=>{if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);if(pts.size)return;el.classList.remove('drag');
  if(vd!=null){const was=vd;vd=null;if(moved){$('#mside').innerHTML=mapSide();return}if(was===MP.draw.pts.length-1&&MP.draw.pts.length>=3)return}
  if(moved||e.type==='pointercancel')return;const l=loc(e);
  if(MP.draw&&edit){MP.draw.pts.push(mapSnap((l[0]-MP.tx)/MP.s,(l[1]-MP.ty)/MP.s));mapPaint();$('#mside').innerHTML=mapSide();return}
  const t=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-mp]'),id=t?.dataset.mp||null;
  if(!edit){if(id){MP.sel=id;MP.s=0;location.hash='#mapa'}return}
  MP.sel=id;mapPaint();$('#mside').innerHTML=mapSide();if(id)$(`[data-mpsel="${CSS.escape(id)}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'})};
 el.onpointerup=up;el.onpointercancel=up;
 el.addEventListener('wheel',e=>{e.preventDefault();const l=loc(e);mapZoom(Math.exp(-e.deltaY*.0015),l[0],l[1]);mapApply()},{passive:false});
 el.querySelectorAll('.omb [data-mpa]').forEach(b=>b.onclick=()=>mapAct(b.dataset.mpa));
 document.querySelectorAll('#main [data-mz]').forEach(b=>b.onclick=()=>{const z=b.dataset.mz;if(z==='fit')return mapFit();if(z==='all')return mapFit([0,0,ORTO.w,ORTO.h]);mapZoom(z==='in'?1.6:1/1.6,el.clientWidth/2,el.clientHeight/2);mapApply()});
 const side=$('#mside');if(side){
  side.onsubmit=e=>{e.preventDefault();const nm=$('#mnN').value.trim();if(!nm)return;MP.novo=false;const id=uid();MP.sel=id;
   MP.draw={id,pts:[],novo:{nome:nm,variedade:'Rocha',notas:'Parcela fora do P3'}};mapApply();side.innerHTML=mapSide();$('#om').scrollIntoView({block:'nearest',behavior:'smooth'})};
  side.onclick=e=>{const a=e.target.closest('[data-mpa]');if(a)return mapAct(a.dataset.mpa);
   const nw=e.target.closest('[data-mpnew]');if(nw){MP.novo=nw.dataset.mpnew==='1';side.innerHTML=mapSide();$('#mnN')?.focus();return}
   const d=e.target.closest('[data-mpdraw]');if(d)return mapDraw(d.dataset.mpdraw);
   const f=e.target.closest('[data-mped]');if(f){e.preventDefault();setCurMod(MOD.parcelas);openForm('parcelas',S.parcelas.get(f.dataset.mped));return}
   if(e.target.closest('a'))return;
   const s=e.target.closest('[data-mpsel]');if(s&&!MP.draw){MP.sel=s.dataset.mpsel;side.innerHTML=mapSide();const b=parcBox(S.parcelas.get(MP.sel));if(b&&inOrto(parcCenter(S.parcelas.get(MP.sel)))){const m=(b[2]-b[0])*1.2+80;mapFit([b[0]-m,b[1]-m,b[2]+m,b[3]+m])}else mapPaint()}};
}
}
export {PTTM06,loadJs,rad,ringArea,polys,areaHa,aOf,aReal,aOfT,geoOf,mapCoords,readGeo,PDFJS,pdfLines,numPT,tCase,parseP3ifap,parseP3,openP3,openPU,parcMap,ORTO,RM,MPP,o2px,px2o,inOrto,MP,MPAL,mParcs,mCol,parcCenter,gmaps,mapBox,mapCard,vMapa,mapSide,mapPaint,mapApply,mapLim,mapZoom,mapFit,parcBox,mapBounds,mapSnap,mapDraw,mapAct,afterMapa};
