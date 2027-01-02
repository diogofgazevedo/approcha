import {$,ALVOS,resultadoObservado,addD,det,ds,esc,etq,fdate,fn,pad,pd,sum,today,year} from './util.js';
import {S,WMIN,all,canalMedido,cfg,days,lastDay,stationOf,wet} from './dados.js';
import {openConfirmar,tratAll} from './tratamentos.js';
import {PV} from './meteo.js';
import {confCard,prevDays} from './painel.js';
import {emptyBox,pname} from './main.js';
import {diasApanha} from './colheita.js';
import {parcelasTratadas} from './aplicacoes.js';
/* ================= modelos ================= */
// Os parâmetros estão aqui reunidos para serem ajustados/validados com os Avisos Agrícolas (DGAV/DRAP) e técnicos.
const P={
 // pedrado da pereira: horas mínimas de molhagem para infeção das folhas por ascósporos de Venturia pirina (Villalta et al., 2000)
 pirina:[[4,27],[8,15],[10,13],[12,11],[15,10],[20,9],[25,9]],
 // estenfiliose (BSPcast): ótimo >24 h de humectação contínua a 22,5 °C; risco diário R de 0 a 1 e risco acumulado CR de 3 dias; tratar com CR >= 0,4 (Llorente et al., 2012)
 stemph:{tmin:10,tmax:30,topt:22.5,wmin:6,wopt:24,acum:3,alerta:0.4,grave:0.8,hrSeca:80,corte:3},
 fogo:{base:15.6,teto:31.1,dias:4,lim:[150,300,500,800]},
 // limiares 10 e 31,1 °C, corte horizontal; biofix = 1.ª captura continuada na armadilha (UC IPM; WSU). Fases: tabela da MSU em °F (base 50 °F) convertida para °C (×5/9)
 bichado:{base:10,teto:31.1,fases:[[139,'Início da eclosão – 1.ª geração'],[194,'20 % da eclosão – 1.ª geração'],[278,'Pico de eclosão – 1.ª geração (até ≈ 360 GD)'],[589,'Início do 2.º voo'],[694,'Início da eclosão – 2.ª geração'],[889,'Pico do 2.º voo']]},
 psila:{base:5.5},
 ped:{tmin:4,curativo:5},// curativo até 5 dias depois do início da infeção (Sobreiro, Unirocha, 2001)
 kc:[0,0,0.45,0.6,0.85,1.05,1.1,1.1,0.9,0.7,0,0]
};
const interp=(tab,x)=>{if(x<=tab[0][0])return tab[0][1];for(let i=1;i<tab.length;i++){if(x<=tab[i][0]){const[a,b]=tab[i-1],[c,d]=tab[i];return b+(d-b)*(x-a)/(c-a)}}return tab[tab.length-1][1]};
// períodos húmidos do dia (horários) ou aproximação diária
function wetPeriod(d){
 const h=(d.h||[]).filter(Boolean);
 if(h.length>=12){const w=h.filter(wet);return{W:w.length,T:w.length?sum(w.map(x=>x.t))/w.length:d.tmed}}
 return{W:d.molh||0,T:d.tmed};
}
function pedrado(d){
 const{W,T}=wetPeriod(d);if(!W||T==null||T<P.ped.tmin)return{n:0,W,T};
 const need=interp(P.pirina,T);const r=W/need;
 return{n:r>=2?3:r>=1.33?2:r>=1?1:0,W,T,need};
}
// risco diário R (0 a 1) do BSPcast: duração da humectação contínua e temperatura média nesse período
function stemR(W,T){const s=P.stemph;if(!W||T==null||T<=s.tmin||T>=s.tmax||W<s.wmin)return 0;
 const f=T<=s.topt?(T-s.tmin)/(s.topt-s.tmin):(s.tmax-T)/(s.tmax-s.topt);
 return Math.max(0,Math.min(1,W/s.wopt)*f);
}
// aproximação diária, só para dias sem leituras horárias
function stemIdx(d){const{W,T}=wetPeriod(d);return stemR(W,T)}
function dhDay(d){
 const f=P.fogo,h=(d.h||[]).filter(x=>x&&x.t!=null);
 if(h.length>=12)return sum(h.map(x=>Math.max(0,Math.min(x.t,f.teto)-f.base)));
 if(d.tmax==null)return 0;const tx=Math.min(d.tmax,f.teto);return Math.max(0,tx-f.base)*8;
}
function gd(d,base,teto){if(d.tmax==null||d.tmin==null)return 0;const tx=Math.min(d.tmax,teto),tn=Math.max(d.tmin,base);return Math.max(0,(tx+tn)/2-base)}
// ET0 de Penman-Monteith (FAO-56) calculada pela Open-Meteo (dias passados em config/previsao.e0p e a previsão em .d)
function et0pm(dia){const p=S.config.get('previsao');if(!p)return null;const v=p.e0p?.[dia];if(v!=null)return v;const i=p.d?.time?.indexOf(dia)??-1;return i>=0?p.d.et0?.[i]??null:null}
function et0(d,lat){
 if(d.tmax==null||d.tmin==null)return null;
 const J=Math.round((pd(d.data)-new Date(pd(d.data).getFullYear(),0,0))/864e5);
 const phi=(lat??39.3)*Math.PI/180,dr=1+0.033*Math.cos(2*Math.PI*J/365),dl=0.409*Math.sin(2*Math.PI*J/365-1.39);
 const ws=Math.acos(Math.max(-1,Math.min(1,-Math.tan(phi)*Math.tan(dl))));
 const Ra=24*60/Math.PI*0.082*dr*(ws*Math.sin(phi)*Math.sin(dl)+Math.cos(phi)*Math.cos(dl)*Math.sin(ws));
 const tm=d.tmed??(d.tmax+d.tmin)/2;
 return Math.max(0,0.0023*(tm+17.8)*Math.sqrt(Math.max(0,d.tmax-d.tmin))*Ra*0.408);
}
// período com frutos: do vingamento (Definições, por defeito 15 de abril) até ao fim da campanha, uma semana depois da última apanha (ou 15 de setembro)
function frutoWin(y){const[dd,mm]=(cfg().frutoIni||'15-04').split('-').map(Number);const ini=y+'-'+pad(mm||4)+'-'+pad(dd||15);
 const h=diasApanha(y).filter(d=>d>=ini).pop();return[ini,h?addD(h,7):y+'-09-15',!h]}
function models(est){
 const out={ok:false};if(!est)return out;
 const last=lastDay(est.id);if(!last)return out;
 out.ok=true;out.last=last;const c=cfg();
 const d30=days(est.id,addD(last,-29),last);out.d30=d30;
 const Hh=horas(est,addD(last,-40),last),PDh=pedHoras(Hh),SHh=stemHoras(Hh);out.ped=d30.map(d=>{const z=PDh[d.data];return{d:d.data,n:z?.n||0,W:z?.W||0,T:z?.T??d.tmed,need:z?.need??null}});
 out.stem=d30.map(d=>{const z=SHh[d.data];return{d:d.data,i:z?z.R:stemIdx(d),W:z?.W,T:z?.T}});
 out.stemAc=out.stem.map((x,i)=>sum(out.stem.slice(Math.max(0,i-P.stemph.acum+1),i+1).map(y=>y.i)));
 out.dh=d30.map(d=>dhDay(d));{const mp=new Map(days(est.id,addD(last,-33),last).map(d=>[d.data,d]));const g=x=>mp.get(x),fc=fogoCtx(est,d30.map(d=>d.data),g);out.mb=d30.map(d=>mbDay(g,d.data,fc));out.f4c=d30.map(d=>fc.f4c[d.data]||null)}out.dh4=out.dh.map((x,i)=>sum(out.dh.slice(Math.max(0,i-P.fogo.dias+1),i+1)));
 const y=last.slice(0,4);
 const bio=c.biofix&&c.biofix.slice(0,4)===y?c.biofix:null;out.biofix=bio;
 out.gdB=bio?sum(days(est.id,bio,last).map(d=>gd(d,P.bichado.base,P.bichado.teto))):null;
 out.gdP=sum(days(est.id,y+'-01-01',last).map(d=>gd(d,P.psila.base,99)));
 const fw=frutoWin(y);out.fruIni=fw[0];out.fruFim=fw[1];out.fruProv=fw[2];out.frutos=last>=fw[0]&&last<=fw[1];
 const mo=+last.slice(5,7);out.psilaOn=mo>=3&&mo<=11;
 const d7=days(est.id,addD(last,-6),last);
 {let npm=0;out.et07=sum(d7.map(d=>{const v=et0pm(d.data);if(v!=null){npm++;return v}return et0(d,est.lat)||0}));out.et0pm=npm}out.chuva7=sum(d7.map(d=>d.chuva||0));
 out.stemLim=stemLim(est);
 out.kc=P.kc[pd(last).getMonth()];out.etc7=out.et07*out.kc;
 return out;
}
const LV=['Sem risco','Leve','Moderado','Grave'];
function alertsFor(M){
 const a=[];if(!M.ok)return a;
 const pl=M.ped.slice(-3).reduce((m,x)=>x.n>m.n?x:m,{n:0});
 a.push({n:pl.n>=2?2:pl.n?1:0,t:'Pedrado',s:pl.n?`Infeção ${LV[pl.n].toLowerCase()} a ${fdate(pl.d)} (${pl.W} h de humectação a ${fn(pl.T)} °C)`:'Sem períodos de infeção nos últimos 3 dias'});
 const sa=M.stemAc[M.stemAc.length-1]||0;
 const SLv=M.stemLim||stemLim(null);
 a.push({n:sa>=SLv.g?2:sa>=SLv.a?1:0,t:'Estenfiliose',s:`Risco acumulado de ${P.stemph.acum} dias (BSPcast): ${fn(sa,2)} · atenção a partir de ${fn(SLv.a,2)}${SLv.local?' (limiar deste pomar)':''}`});
 const mz=M.mb[M.mb.length-1];
 a.push({n:mz?.lv||0,t:'Fogo bacteriano',s:mbTxt(mz)});
 for(const x of a){const k={Pedrado:'ped',Estenfiliose:'stem','Fogo bacteriano':'fogo'}[x.t];if(k&&!EPOCA[k][1](M.last)){x.n=9;x.s='Fora de época (conta-se '+EPOCA[k][0]+'). '+x.s}}
 if(M.psilaOn)a.push({n:0,t:'Psila',s:`${fn(M.gdP,0)} graus-dia (base ${P.psila.base} °C) desde 1 de janeiro · confirme com as observações de posturas e ninfas`});
 if(!M.frutos){}else if(M.gdB!=null){const nx=P.bichado.fases.find(f=>f[0]>M.gdB);a.push({n:nx&&nx[0]-M.gdB<40?1:0,t:'Bichado',s:`${fn(M.gdB,0)} graus-dia desde as primeiras capturas`+(nx?` · faltam ${fn(nx[0]-M.gdB,0)} graus-dia para: ${nx[1].toLowerCase()}`:'')})}
 else a.push({n:9,t:'Bichado',s:'Escreva em Definições o dia em que começaram as capturas na armadilha'});
 const bal=M.etc7-M.chuva7*0.8;a.push({n:bal>25?1:0,t:'Rega',s:`ETc 7 dias ${fn(M.etc7,0)} mm · chuva ${fn(M.chuva7,0)} mm · défice ≈ ${fn(Math.max(0,bal),0)} mm`});
 return a;
}
const col=n=>n===2||n===3?'var(--alert)':n===1?'var(--amber)':n===9?'var(--mute)':'var(--ok)';

/* ---------- fichas das doenças (bibliografia portuguesa) ---------- */
function fichasDoencas(est){let jc=null;try{jc=janelaCorte(est)}catch(_){}
 const Q=[['Oxicloreto de cobre (Cuprital, Cuproxi Flo)','bacteriostático','queda da folha; B a C'],['Laminarina (Marina)','indutor das defesas','D a G–H'],['Fosetil-Al (Aliette Flash, Maestro 80 WG, Alfil…)','indutor das defesas','E a F2'],['Aureobasidium pullulans (Blossom Protect)','fungo antagonista','E a F2'],['Bacillus amyloliquefaciens QST 713 (Serenade ASO)','bacteriostático','E a F2'],['Prohexadiona-cálcio (Regalis Plus)','regulador de crescimento','G a I']];
 const L=(u,t)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
 return `<h2 class="sec" style="margin-bottom:8px">Fichas das doenças</h2>
 <div class="grid c2e fichas">
 <details class="card"><summary><h3 style="margin:0">Fogo bacteriano <small class="note">Erwinia amylovora</small></h3></summary>
  <p>A Rocha é mais sensível do que a maioria das variedades. A bactéria passa o ano nos cancros dos ramos e do tronco e entra pelas flores e por feridas, levada pela chuva, insetos, vento e pelas próprias operações culturais. Os períodos críticos são o início e o fim da floração, e as flores tardias.</p>
  <p><b>Próxima janela para cortes:</b> ${jc?fdate(jc)+' (3 dias sem chuva e sem chuva prevista nos 2 seguintes)':'nenhuma nos dias da previsão'}.</p>
  <ul class="note" style="font-size:14px">
   <li>Cortar <b>50 cm abaixo</b> dos sintomas; cancro no tronco principal → arrancar a árvore. Queimar o material no local.</li>
   <li>Cortar só em tempo seco e nunca de manhã cedo; desinfetar as ferramentas entre cortes (lixívia a 5 % ou álcool a 70 %).</li>
   <li>Depois dos cortes e depois da colheita: cobre ou calda bordalesa a 5 %; cicatrizante nos cortes grossos.</li>
   <li>Granizo ou vento forte: cicatrizante nas 24 h seguintes (a app avisa quando estão previstos).</li>
   <li>Os sintomas aparecem 4 a 10 dias depois da infeção; depois de um dia de infeção a app indica quando procurar. As infeções de fim de verão e outono também formam cancros para o ano seguinte (Luz e Amaro, ${L('https://repositorio.ipcb.pt/handle/10400.11/1748','IPCB, 2013')}).</li>
   <li>Trabalhar das zonas sãs para as afetadas; eliminar rebentos do porta-enxerto; não colher com folhas e ramos.</li>
  </ul>
  <h3 style="margin-top:12px">Tratamentos preventivos em pomares de risco</h3>
  <div class="tw"><table class="stack"><thead><tr><th>Substância (produtos)</th><th>Ação</th><th>Estados</th></tr></thead><tbody>${Q.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">Quadro 1 do guia «Medidas para o controlo do Fogo Bacteriano» (DGAV, COTHN, ANP e INIAV, 2025). Não misturar os biológicos com fungicidas de síntese. Confirme sempre a autorização no ${L('https://sifito.dgav.pt/','SIFITO')}. Mais: ${L('https://www.iniav.pt/images/publicacoes/2016/Fogo_Bacteriano.pdf','dossier do INIAV (2016)')}.</p>
 </details>
 <details class="card"><summary><h3 style="margin:0">Estenfiliose <small class="note">Stemphylium vesicarium</small></h3></summary>
  <p>Infeta flores, folhas e frutos da floração à colheita: no GO ProtecEstenfilio, a infeção nas flores e nos frutos pequenos deu sobretudo manchas na fossa apical à colheita. Infeta sobretudo entre 20 e 25 °C com pelo menos 6 h de folha molhada (ótimo de 22,6 °C nos frutos e 21,1 °C nas folhas; Llorente &amp; Montesinos, 2006). Os conídios germinam entre 15 e 32 °C. A Rocha é moderadamente sensível, mas a doença causou cerca de 30 M€ de perdas no Oeste entre 2014 e 2016.</p>
  <ul class="note" style="font-size:14px">
   <li>O fungo passa o inverno na <b>lenha de poda</b> (esporos em 75–96 % das amostras) e nas <b>folhas caídas</b> (92–100 %): triturar ou retirar a lenha e a folhada reduz o inóculo.</li>
   <li>Também vive nas infestantes do pomar; as mais frequentes foram a tasneirinha (<i>Senecio vulgaris</i>), a corriola (<i>Convolvulus arvensis</i>), a cevada-dos-ratos (<i>Hordeum murinum</i>), o azevém (<i>Lolium multiflorum</i>) e a labaça (<i>Rumex crispus</i>).</li>
   <li><b>Ciclo:</b> os ascósporos saem de fevereiro a junho (infeções primárias), sobretudo dos restos no solo; os conídios andam no pomar de abril a setembro, mais em julho–setembro, e são a principal fonte de inóculo. Ótimo de 20–25 °C com humidade alta. Nas folhas, os sintomas aparecem de meados de maio a junho; nos frutos, desde o vingamento, sobretudo na fossa apical.</li>
   <li><b>Não há fungicidas curativos:</b> tratar só de forma preventiva, quando o modelo indicar condições favoráveis, alternando modos de ação. A redução de tratamentos com o BSPcast não se aplica a pomares com histórico de muita incidência.</li>
   <li><b>Medidas culturais (INIAV 2024):</b> drenar o solo para não encharcar; arejar a copa com a poda em verde; adubar com equilíbrio (plantas com carências são mais sensíveis); solo com pH 6–7 e matéria orgânica de 2–3 % (estrumes só depois da colheita e até ao fim de dezembro); usar os indutores do vingamento com moderação; cortar a erva a 5–10 cm logo a seguir aos tratamentos, com tempo húmido ou orvalho para não levantar pó; preferir leguminosas no enrelvamento (trevo-branco, trevo-morango, luzerna), que não são hospedeiras.</li>
   <li><b>Luta biológica:</b> o INIAV (2024) indica <i>Trichoderma</i> ou <i>Bacillus</i> homologados no solo, no início da maturação das pseudotecas (dezembro a fevereiro), para travar a produção de ascósporos. Mas no Oeste, em 6 pomares e 4 anos do GO ProtecEstenfilio, nem a remoção dos restos nem os agentes biológicos ou os biocidas aplicados ao solo deram redução clara da incidência (resultados muito variáveis entre anos e pomares). Ainda assim, todas as medidas que baixam o inóculo valem a pena.</li>
   <li><b>Não é só <i>Stemphylium</i>:</b> a doença parece ser um complexo com <i>Alternaria</i> sp. Em peras Rocha destacadas, os dois fungos deram manchas iguais. Com o aquecimento espera-se que a <i>Alternaria</i> ganhe peso, por isso convém escolher produtos com eficácia nos dois (Pereira, 2022).</li>
   <li>Os sintomas são muitas vezes de um complexo com <i>Alternaria</i>: a observação visual pode enganar.</li>
   <li>O modelo BSPcast (Girona) poupa 30–40 % dos tratamentos com a mesma eficácia, em pomares de pressão baixa a moderada, e é usado em Espanha, Portugal, Itália, Bélgica e Holanda. Foi testado no Oeste (Isidoro &amp; Azevedo, 2003; ensaio do ISA em Alcobaça). A app segue a sua estrutura — risco diário, acumulado de 3 dias e tratamento a partir de 0,4 —, mas ainda sem os coeficientes exatos da equação.</li>
   <li><b>Sensor de molhagem foliar:</b> o BSPcast foi feito com sensores de folha molhada. A <b>MeteoPóvoa II tem um desde dezembro de 2026</b> (Ecowitt WN35, canal 1) e as horas que ele mede já contam como molhadas a partir de ${WMIN} %; nas horas e nos anos sem sensor a app conta as horas com humidade ≥ 90 %, o que exagera a molhagem no litoral. Os limiares só passam a ser os do modelo (0,4) quando um <b>único canal</b> cobrir a série toda — com dez anos de histórico medidos pela humidade, trocar já punha o alerta quase sempre ligado. O canal da estação e as horas com leitura confirmam-se em <b>Meteorologia</b>, no dia hora a hora.</li>
   <li><b>Resistências no Oeste:</b> em laboratório (10 mg/L, 18 isolados), nenhum foi travado por fluopirame, tebuconazol, tirame ou trifloxistrobina; o fluaziname travou 14 de 18. Alterne modos de ação.</li>
   <li>Juntar ácido salicílico ou fosfonato aos fungicidas, em maio e junho, deu 64–69 % de eficácia média (93 % com os fungicidas sozinhos).</li>
  </ul>
  <p class="note">Fontes: teses do ISA (${L('https://repositorio.ulisboa.pt/handle/10400.5/18392','Santos 2019')}, ${L('https://repositorio.ulisboa.pt/handle/10400.5/29554','Pereira 2022 — GO ProtecEstenfilio')}), livro «Grupos Operacionais de Fruticultura 2018–2022» (${L('https://repositorio.ipcb.pt/handle/10400.11/7902','IPCB, 2021')}), Boletim Técnico INIAV 03/2024 (Diogo, Leão, Sánchez & Sousa, out. 2024; Azevedo, 2024, COTHN), revista FLF (jan. 2024).</p>
 </details>
 <details class="card"><summary><h3 style="margin:0">Pedrado <small class="note">Venturia pirina</small></h3></summary>
  <p>Proteger a partir da ponta verde (C3–D). As infeções primárias vêm dos ascósporos na folhada; as secundárias dos conídios das manchas. No Oeste há entre 10 e mais de 25 períodos de infeção por ano.</p>
  <ul class="note" style="font-size:14px">
   <li>Um fungicida preventivo protege 7 a 10 dias. Um curativo deve ser aplicado até 5 dias depois do início da infeção e protege mais 3 a 4 dias; a app indica essa data em cada infeção.</li>
   <li>Ureia a 4 kg/100 L no início da queda da folha dificulta a formação das pseudotecas e baixa o inóculo da primavera seguinte.</li>
  </ul>
  <div class="tw"><table class="stack" style="white-space:nowrap"><thead><tr><th>Temperatura média</th>${P.pirina.slice(0,7).map(r=>`<th>${r[0]} °C</th>`).join('')}</tr></thead><tbody><tr><td>Horas de molhagem</td>${P.pirina.slice(0,7).map(r=>`<td>${r[1]} h</td>`).join('')}</tr></tbody></table></div>
  <p class="note">Mínimo para infeção das folhas (Villalta et al., 2000). Nos frutos são precisas mais horas: de 10 h a 24 °C até 25 h a 7 °C (Spotts & Cervantes, 1991). Prática no Oeste: Sobreiro, Unirocha (${L('https://repositorio.ipcb.pt/handle/10400.11/5774','Agroforum, 2001')}).</p>
 </details>
 <details class="card"><summary><h3 style="margin:0">Fenologia e frio da Rocha</h3></summary>
  <ul class="note" style="font-size:14px">
   <li>Necessidade de frio: 500–550 h entre 0 e 7,2 °C, de outubro a meados de fevereiro (Couto, 1979, também no Caderno de Especificações da Pera Rocha do Oeste); outros autores indicam até 800 h. O Painel conta as horas entre 0 e 7,2 °C.</li>
   <li>INIAV, Quinta Nova (Alcobaça), 1995–2018: início da floração ≈ 30 de março, plena floração ≈ 10 de abril (a mais precoce a 25 de março de 2000).</li>
   <li>Da plena floração à colheita: 133 a 135 dias. Ponto de colheita: dureza entre 5,5 e 6,5 kg/0,5 cm² (penetrómetro).</li>
   <li>As datas por defeito da app seguem estes valores; ajuste-as em ${'<a href="#definicoes">Definições</a>'} com as do seu pomar.</li>
  </ul>
 </details>
 </div>`}
/* ---------- Modelos ---------- */
function vModelos(){
 const est=stationOf(),M=models(est);
 const head=`<div class="top"><div><h1>Modelos de risco · pera Rocha</h1><p>${est?esc(est.nome)+(M.ok?' · dados até '+fdate(M.last):''):'Sem estação'} · a estação ativa escolhe-se em Definições</p></div></div>`;
 if(!M.ok)return head+emptyBox('Sem dados meteorológicos','Os modelos usam as leituras horárias da estação (temperatura, humidade, chuva e humectação foliar).','<a class="btn p" href="#meteo">Ir para Meteorologia</a>');
 const al=alertsFor(M),c=cfg();
 const bf=P.bichado.fases;const maxB=bf[bf.length-1][0];
 return head+`
 <div class="grid k4 diRisco">${al.map(a=>`<div class="card"><div class="row" style="justify-content:space-between"><h3>${a.t}</h3><span class="tag t${a.n===9?9:Math.min(a.n,2)}">${a.n===9?'Inativo':a.n>=2?'Risco alto':a.n===1?'Atenção':'Baixo'}</span></div><p class="note" style="font-size:14px">${esc(a.s)}</p></div>`).join('')}</div>
 ${riskCalCard()}${confCard()}
 <div class="card sec"><h2>Pedrado — períodos de infeção (V. pirina, Villalta et al. 2000)</h2>${det('mPed','Como se contam os períodos de infeção',`<p class="note">Períodos húmidos contínuos, contados hora a hora e mesmo que atravessem a meia-noite (o período só acaba ao fim de ${P.ped.seco} h secas seguidas), comparados com as horas de molhagem que a <i>Venturia pirina</i> precisa à temperatura média do período (Villalta et al., 2000: 27 h a 4 °C, 15 h a 8 °C, 11 h a 12 °C, 10 h a 15 °C, 9 h entre 20 e 25 °C; abaixo de 4 °C não conta). Esta tabela é própria do pedrado da pereira; a de Mills foi feita para a macieira. Moderada = 1,33 × o mínimo; grave = 2 ×. Barra = horas húmidas do período; linha = mínimo para infeção leve. Conta-se ${EPOCA.ped[0]}.</p>`)}<div class="chart"><canvas id="chPed"></canvas></div>
  <div class="legend"><span><i style="background:var(--ok)"></i>Sem infeção</span><span><i style="background:var(--amber)"></i>Leve</span><span><i style="background:#ef8a24"></i>Moderada</span><span><i style="background:var(--alert)"></i>Grave</span><span><i class="tr"></i>Mínimo para infeção leve</span></div></div>
 <div class="grid c2e sec">
  <div class="card"><h2>Estenfiliose — índice diário</h2>${det('mStem','Como se calcula o índice',`<p class="note">Estrutura do BSPcast: risco diário R de 0 a 1 (humectação contínua × favorabilidade térmica, ótimo ${fn(P.stemph.wopt,0)} h a ${fn(P.stemph.topt,1)} °C, mínimo ${P.stemph.wmin} h); a linha é o risco acumulado CR de ${P.stemph.acum} dias. ${M.stemLim?.sensor?`Trata-se a partir de ${fn(P.stemph.alerta,1)}, o limiar do BSPcast, porque as horas desta série são medidas pelo sensor de molhagem foliar${M.stemLim.canal?` (canal ${M.stemLim.canal})`:''}.`:M.stemLim?.local?`Atenção a partir de <b>${fn(M.stemLim.a,2)}</b> e risco elevado a partir de <b>${fn(M.stemLim.g,2)}</b>: são os percentis 75 e 90 deste pomar (${M.stemLim.n} dias), porque nas horas sem sensor a app conta como molhadas as que têm humidade ≥ 90 % e o limiar 0,4 do BSPcast seria ultrapassado quase sempre.${M.stemLim.cob?` O sensor de molhagem foliar já cobre ${fn(M.stemLim.cob*100,0)} % das horas desta série; a partir de ${fn(COB_SENSOR*100,0)} % passam a valer os limiares do modelo.${M.stemLim.canais>1?` A série tem ${M.stemLim.canais} canais misturados — escolha o canal de referência na estação para que os limiares do modelo possam valer.`:''}`:' <b>Um sensor de molhagem foliar na estação permitiria usar o limiar do modelo.</b>'}`:`Atenção a partir de <b>${fn(M.stemLim?.a??P.stemph.alerta,2)}</b> e risco elevado a partir de <b>${fn(M.stemLim?.g??P.stemph.grave,2)}</b>, que são os valores do BSPcast: ainda não há cobertura do sensor${M.stemLim?.cob?` (vai em ${fn(M.stemLim.cob*100,0)} % das horas, e são precisos ${fn(COB_SENSOR*100,0)} %)`:''} nem dias que cheguem para os percentis deste pomar (60 dias de abril a agosto), por isso estes limiares são <b>provisórios</b>.`} Um período de humectação só se corta com ${P.stemph.corte} h seguidas secas e humidade abaixo de ${P.stemph.hrSeca} %. Os coeficientes exatos da equação de Montesinos et al. (1995) ainda não estão aplicados.</p>`)}<div class="chart" style="height:220px"><canvas id="chSte"></canvas></div><div class="legend"><span><i style="background:#a8c824"></i>Índice diário</span><span><i style="background:var(--alert);height:3px;border-radius:2px"></i>Soma de ${P.stemph.acum} dias</span><span style="color:var(--amber)"><i class="tr"></i><span style="color:var(--mute)">Alerta (${String(P.stemph.alerta).replace('.',',')})</span></span></div></div>
  <div class="card"><h2>Fogo bacteriano — Maryblyt</h2><p class="note">Corre <b>todo o ano</b>, porque em Portugal a bactéria mantém-se ativa nos ramos e os cancros são a principal fonte de inóculo (INIAV, 2024). Hoje está na fase <b>${FASET[faseFogo(today())]}</b>.</p>${det('mFogo','Como funciona o Maryblyt aqui',`<p class="note"> Com <b>flor aberta</b> junta três condições: <b>EIP ≥ 100</b> (${P.fogo.eip} graus-hora acima de ${P.fogo.base} °C em ${P.fogo.dias} dias), <b>molhagem</b> (chuva ≥ ${fn(P.fogo.chuva,2)} mm, orvalho ou ≥ ${fn(P.fogo.chuvaV,1)} mm na véspera) e <b>temperatura média ≥ ${fn(P.fogo.tmed,1)} °C</b>. Depois da floração não há flores, por isso é precisa uma ferida: as condições favoráveis só informam, e o alerta vem do acidente — granizo ou rajadas acima de ${P.fogo.vento} km/h (nas estações sem rajada, ${P.fogo.ventoObs} km/h de média horária), ou os trabalhos que deixam feridas que registar no caderno de campo (poda, monda, enxertia, colheita), com ${P.fogo.traumaJan} dias de vigilância a seguir. No repouso não há infeções novas, mas os cancros evoluem e é a altura das podas sanitárias — aí quem dá o sinal é o <b>Fire4CAST</b> (INIAV/COTHN, 2024), um modelo português feito para este período: ${F4C.length} regras com as variáveis dos últimos 4 dias, atenção a partir de ${P.f4c.a} regras positivas.</p>`)}<div class="chart" style="height:220px"><canvas id="chFog"></canvas></div><div class="legend"><span><i style="background:var(--ok)"></i>0–1 condições</span><span><i style="background:var(--amber)"></i>2 condições</span><span><i style="background:var(--alert)"></i>3 condições (infeção, ou ferida fresca depois da floração)</span><span><i class="tr"></i>EIP 100: inóculo suficiente</span></div></div>
  ${florCard(est)}
  <div class="card"><h2>Fogo bacteriano no inverno — Fire4CAST</h2>${det('mF4c','De onde vem o modelo',`<p class="note">Modelo português do INIAV, do BioISI e do COTHN (McGuire et al., 2024), treinado em dois pomares de 'Rocha' em Alcobaça com a deteção da bactéria por qPCR e citometria de fluxo. Foi feito para o período que o Maryblyt não cobre: o estado fenológico nem sequer entrou no modelo, e as populações vivas de <i>Erwinia</i> aparecem logo em fevereiro, com o máximo em abril. Nos mesmos pomares acertou melhor do que os modelos clássicos — precisão 0,70 contra 0,40 do Cougarblight e 0,43 do BIS98. São ${F4C.length} regras, cada uma um par de variáveis somadas nos últimos 4 dias. Os autores dão alarme com <b>1</b> regra positiva, mas aqui isso aconteceria em 97 % dos dias, por este sítio ser mais húmido do que Alcobaça, por isso a app conta <b>quantas regras</b> estão positivas e avisa a partir de ${P.f4c.a} (o percentil 90 deste pomar).</p>`)}<div class="chart" style="height:200px"><canvas id="chF4c"></canvas></div><div class="legend"><span><i style="background:var(--ok)"></i>abaixo de ${P.f4c.a} regras</span><span><i style="background:var(--amber)"></i>${P.f4c.a} regras ou mais</span><span><i class="tr"></i>limiar deste pomar</span></div></div>
 </div>
 <div class="grid c2e sec">
  <div class="card"><h2>Bichado — graus-dia desde as primeiras capturas</h2>
   ${!M.frutos?`<p class="note">Só se mostra quando há frutos: de ${fdate(M.fruIni)} até uma semana depois da última apanha (${fdate(M.fruFim)}${M.fruProv?', data provisória':''}). A data de início do vingamento muda-se em Definições.</p>`:M.gdB==null?`<p class="note">Indique o biofix (data da 1.ª captura contínua nas armadilhas) em Definições para ativar o modelo.</p>`:`<p style="margin:8px 0"><b style="font:600 30px Outfit,sans-serif">${fn(M.gdB,0)} GD</b> <span class="note">base ${P.bichado.base} °C desde ${fdate(M.biofix)}</span></p>
   <div class="bar"><i style="width:${Math.min(100,M.gdB/maxB*100)}%"></i></div>
   <div class="steps" style="margin-top:12px">${bf.map(f=>`<div class="step ${M.gdB>=f[0]?'done':''}"><span>${f[1]}</span><b>${f[0]} GD</b></div>`).join('')}</div>`}
  </div>
  <div class="card"><h2>${M.psilaOn?'Psila e rega':'Rega'}</h2>
   ${M.psilaOn?`<p style="margin:8px 0"><b style="font:600 30px Outfit,sans-serif">${fn(M.gdP,0)} GD</b> <span class="note">psila, base ${P.psila.base} °C desde 1 de janeiro</span></p>
   <p class="note">Use em conjunto com as observações de posturas e ninfas registadas em Observações. A psila mostra-se de março a novembro.</p>
   <h3 style="margin-top:18px">Balanço hídrico — 7 dias</h3>`:'<p class="note">Balanço hídrico dos últimos 7 dias. A psila mostra-se de março a novembro.</p>'}
   ${[['ET₀',M.et07],['ETc (Kc '+fn(M.kc,2)+')',M.etc7],['Chuva efetiva (80 %)',M.chuva7*0.8]].map(([l,v])=>`<div style="margin-top:10px"><div class="row" style="justify-content:space-between;font-size:14px"><span>${l}</span><b>${fn(v,1)} mm</b></div><div class="bar"><i style="width:${Math.min(100,v/Math.max(1,M.et07,M.chuva7)*100)}%"></i></div></div>`).join('')}
   <p class="note">Necessidade de rega estimada ≈ <b>${fn(Math.max(0,M.etc7-M.chuva7*0.8),0)} mm</b> nos últimos 7 dias (≈ ${fn(Math.max(0,M.etc7-M.chuva7*0.8)*10,0)} m³/ha), antes de descontar regas já feitas. ET₀ ${M.et0pm>=7?'de Penman-Monteith (FAO-56, Open-Meteo)':M.et0pm?`de Penman-Monteith em ${M.et0pm} dos 7 dias, Hargreaves nos outros`:'de Hargreaves (só temperaturas)'}.</p>
  </div>
 </div>
 ${fichasDoencas(est)}
 ${fontesCard()}
 <p class="note">Confirme sempre com as observações do pomar e com os Avisos Agrícolas da região antes de tratar.</p>`;
}
/* ---------- bases científicas (resumo de docs/BIBLIOGRAFIA.md) ---------- */
// estado: 0 confirmado, 1 corrigido na revisão de 16-12-2026, 2 por validar
// Fire4CAST (McGuire et al. 2024, J. Plant Pathol. 106:953-966): modelo português de regras,
// treinado em dois pomares de Alcobaça entre 2019 e 2022 com a deteção da bactéria por qPCR e
// citometria de fluxo. Prevê a TRANSMISSÃO da bactéria, não os sintomas, e corre fora da floração:
// o estado fenológico nem sequer entrou no modelo. Nos mesmos pomares teve precisão 0,70 e
// sensibilidade 0,78, contra 0,40/0,67 do Cougarblight e 0,43/0,33 do BIS98.
// Cada regra é um par de variáveis somadas em 4 dias (o próprio e os 3 anteriores): temperaturas
// em °C, humidade em %, vento em m/s, chuva em mm e radiação em W/m². As 3 regras que ficaram com
// precisão 0 no treino foram deixadas de fora, como no código dos autores.
// Código: https://github.com/GamaPintoLab/fire4cast (rulemat4.csv)
const F4C=[['tmed','hr',48.19,335.13],['tmed','chuva',68.33,0.2],['hr','chuva',292.31,25.9],
 ['hr','vento',331.25,3.2],['hr','rad',321.38,570.84],['vento','chuva',5.56,4],
 ['chuva','rad',3,550.84],['tmin','tmax',38.31,78.05]];
// Os autores dão alarme com 1 regra positiva. Aqui isso aconteceria em 97 % dos dias de fevereiro a
// junho, porque este sítio é mais húmido do que Alcobaça e a radiação das estações é o máximo de
// cada hora e não a média do dia. Por isso a app usa o NÚMERO de regras positivas como índice (0 a 8)
// e os percentis deste pomar: em 709 dias deu p50 2, p75 3, p90 4, p95 5 e máximo 7.
P.f4c={a:4,g:5};
function f4cDia(get,d){const s={};
 for(let j=0;j<4;j++){const o=get(addD(d,-j));if(!o)return null;
  const h=(o.h||[]).filter(x=>x&&x.t!=null);if(h.length<18)return null;
  const md=k=>{const a=h.filter(x=>x[k]!=null).map(x=>x[k]);return a.length?sum(a)/a.length:null};
  const t=h.map(x=>x.t),v=md('v');
  const dia={tmed:sum(t)/t.length,tmax:Math.max(...t),tmin:Math.min(...t),hr:md('hr'),
   chuva:sum(h.map(x=>x.p||0)),vento:v==null?null:v/3.6,rad:md('rad')};
  for(const k in dia){if(dia[k]==null)s[k]=null;else if(s[k]!==null)s[k]=(s[k]||0)+dia[k]}}
 const pos=[];F4C.forEach(([x,y,xt,yt],i)=>{if(s[x]!=null&&s[y]!=null&&s[x]>=xt&&s[y]>=yt)pos.push(i)});
 return{n:pos.length,pos,s}}
const f4cTxt=z=>z?`Fire4CAST ${z.n}/8${z.n?' ('+z.pos.map(i=>F4C[i][0]+'+'+F4C[i][1]).join(', ')+')':''}`:'Fire4CAST sem dados';
const FONTES=[
 ['Pedrado',0,'Horas de molhagem para infeção por ascósporos (27 h a 4 °C … 9 h a 20–25 °C).','Villalta et al. (2000) Aust. J. Agric. Res. 51:97–106; Spotts & Cervantes (1991) Plant Dis. 75:1204'],
 ['Fogo bacteriano',0,'Maryblyt completo, o ano todo em 3 fases: com flor aberta, EIP ≥ 100 (110 graus-hora > 18,3 °C em 4 dias) + molhagem + T média ≥ 15,6 °C; depois da floração só há infeção por feridas (granizo, rajadas ≥ 50 km/h ou trabalhos registados), nunca pelas condições sozinhas; no repouso os cancros ficam ativos e a app dá a janela seca para as podas sanitárias.','Steiner (1990); Lightner & Steiner (1992); Turechek & Biggs (2015); MSU Enviro-weather; Boletim Técnico INIAV 02/2024; guia DGAV/COTHN/ANP/INIAV (2025)'],
 ['Fogo bacteriano no inverno',1,`Fire4CAST: ${F4C.length} regras de pares de variáveis somadas em 4 dias, treinadas em dois pomares de Alcobaça com deteção da bactéria por qPCR. Como aqui o limiar dos autores (1 regra) dispararia em 97 % dos dias, a app usa o número de regras positivas como índice de 0 a 8, com atenção aos ${P.f4c.a} (percentil 90 deste pomar).`,'McGuire et al. (2024) J. Plant Pathol. 106:953–966; código em github.com/GamaPintoLab/fire4cast'],
 ['Estenfiliose',1,'Estrutura do BSPcast: risco diário R (humectação contínua e temperatura média, ótimo 24 h a 22,5 °C) e risco acumulado CR de 3 dias. Enquanto o sensor de molhagem foliar (WN35 na MeteoPóvoa II desde dezembro de 2026) não cobrir a série, as horas molhadas vêm da humidade ≥ 90 % e os limiares são os percentis 75 e 90 do próprio pomar, e não o 0,4 do modelo; e exige-se um canal só, porque duas sondas em sítios diferentes do pomar não se comparam ao mesmo limiar. Faltam os coeficientes exatos de Montesinos et al. (1995).','Montesinos et al. (1995) Phytopathology 85:586–592; Llorente &amp; Montesinos (2006); Llorente et al. (2000, 2011); Pereira (2022, ISA — GO ProtecEstenfilio); Boletim Técnico INIAV 03/2024'],
 ['Bichado',1,'Graus-dia 10–31,1 °C desde o biofix. Fases da tabela MSU convertidas para °C: 2.º voo aos 589 GD (antes 556); retiradas as fases da 3.ª geração, que não tinham fonte.','UC IPM; WSU Decision Aid; MSU Extension (Enviro-weather)'],
 ['Psila',2,'Graus-dia desde 1 de janeiro com base 5,5 °C, sem fonte. A literatura dá 3,5–4,3 °C (campo) a 11–12 °C (laboratório). Use só para comparar anos, sempre com as observações.','Schaub, Graf & Butturini (2005) Entomol. Exp. Appl. 117:105–111; Reeves et al. (2025) J. Pest Sci.'],
 ['ET₀ e rega',1,'Penman-Monteith FAO-56 (Open-Meteo) no balanço de 7 dias; Hargreaves só quando falta. O Kc mensal da pereira ainda está por validar.','Allen et al. (1998) FAO-56; Andrade & Ventura (2024) Finisterra'],
 ['Frio',0,'Horas 0–7,2 °C (500–550 h), Utah e Modelo Dinâmico (30 porções). No clima da Rocha, o Dinâmico é o mais fiável.','Couto (1979); Richardson et al. (1974); Fishman & Erez (1987); Fernandez et al. (2021); Fraga & Santos (2021)'],
 ['Fenologia',0,'Datas médias de 1995–2018 do INIAV na Quinta Nova (Alcobaça); ajustáveis em Definições.','INIAV'],
 ['Calibre',2,'Crescimento de 0,053/dia, média de 12 pomares do Oeste: falta a referência exata. Melhora com as medições do pomar.','—']];
function fontesCard(){const tg=['<span class="tag t0">confirmado</span>','<span class="tag t1">corrigido</span>','<span class="tag t9">por validar</span>'];
 return `<details class="card" style="margin-top:16px"><summary><b>Bases científicas</b> <span class="note" style="margin:0">— de onde vêm os números e o que ainda falta validar</span></summary>
 <div class="scroll"><table class="stack" style="margin-top:10px"><thead><tr><th>Modelo</th><th>Estado</th><th>O que a app faz</th><th>Fontes</th></tr></thead><tbody>${FONTES.map(([m,e,t,f])=>`<tr><td><b>${m}</b></td><td>${tg[e]}</td><td>${t}</td><td class="s">${f}</td></tr>`).join('')}</tbody></table></div>
 <p class="note">Revisão de 16-12-2026. A lista completa, com ligações, está em docs/BIBLIOGRAFIA.md no repositório. Os modelos apoiam a decisão e não substituem as circulares da Estação de Avisos nem as observações no pomar.</p></details>`}
/* ---------- motor de risco das doenças, hora a hora (observado + previsão) ---------- */
// Fogo bacteriano: modelo Maryblyt (Steiner), o usado pela DRAP Centro e validado no Oeste com o COTHN e o INIAV.
// Com flores abertas, há infeção quando se juntam: (H) potencial epifítico EIP ≥ 100, isto é 110 graus-hora acima de 18,3 °C nos últimos 4 dias;
// (W) molhagem: chuva ≥ 0,25 mm ou orvalho (≥ 2 h húmidas) no dia, ou chuva ≥ 2,5 mm na véspera; (T) temperatura média do dia ≥ 15,6 °C.
// 3 condições (com a flor) = infeção (risco elevado); 2 = risco moderado.
Object.assign(P.fogo,{base:18.3,teto:99,dias:4,eip:110,tmed:15.6,molha:2,chuva:0.25,chuvaV:2.5,lim:[55,110,110,220],
 vento:50,ventoObs:25,traumaJan:3,traumaDH:300,ddSint:57,ddBase:12.7});
// Trabalhos registados no caderno de campo que deixam feridas por onde a bactéria entra
// (INIAV 02/2024: fazer estas operações só com tempo seco).
const FERIDA=['Poda','Monda de frutos','Enxertia','Atar / conduzir','Colheita'];
// Fases do fogo bacteriano ao longo do ano. Em Portugal a bactéria mantém-se ativa nos ramos todo o ano
// e os cancros são a principal fonte de inóculo (Boletim Técnico INIAV 02/2024; Fire4CAST, McGuire et al. 2024).
// O Maryblyt tem quatro fases — flor, cancro, rebento e trauma —, não só a floração (Acta Hort. 273; Turechek & Biggs, 2015).
function faseFogo(d){const y=d.slice(0,4);
 if(d>=addD(fen('fi',y),-3)&&d<=addD(fen('ff',y),14))return 'flor';
 if(d>=fen('pv',y)&&d<=y+'-11-30')return 'veg';
 return 'repouso'}
const FASET={flor:'floração',veg:'rebentos e feridas',repouso:'cancros (repouso)'};
// Granizo ou vento forte abrem feridas por onde a bactéria entra: trauma blight (Maryblyt conta
// granizo, vento acima de ~30 mph = 50 km/h, geada tardia ou outro acidente). Nas rajadas previstas e
// nas medidas (campo `g`) usa-se esse limiar; nas estações que só guardam a velocidade média horária
// usa-se um limiar mais baixo (`ventoObs`), porque a média de uma hora fica muito abaixo da rajada:
// em Lamas o máximo horário medido em 2 anos foi 32 km/h e o percentil 99 foi 21 km/h.
// Vento medido num dia, hora a hora, a partir das horas e de mais nada: o Calendário, os Modelos e os Episódios
// recebem o dia em formas diferentes e têm de chegar ao mesmo. Cada hora vale pela rajada, se foi medida (um zero é uma
// medição), e só pela média quando a rajada falta. Dia completo: 18 h medidas, como `okDay` no calendário de risco.
// As horas previstas (`fc`) e as estimadas pelo ERA5 (`e`) contam para a ferida, com os mesmos limiares, mas não são
// medições: `n`, `raj` e `media` são só do que se mediu; `nPrev` e `nEst` dizem quantas horas são das outras.
const ventoDia=o=>{const f=P.fogo,med=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0,w={raj:null,media:null,nRaj:0,nMedia:0,nPrev:0,nEst:0,ferida:false};
 for(const x of o?.h||[]){if(!x||x.t==null)continue;const r=med(x.g);if(!r&&!med(x.v))continue;
  if(r?x.g>=f.vento:x.v>=f.ventoObs)w.ferida=true;
  if(x.fc)w.nPrev++;else if(x.e)w.nEst++;
  else if(r){w.nRaj++;w.raj=Math.max(w.raj??0,x.g)}else{w.nMedia++;w.media=Math.max(w.media??0,x.v)}}
 w.n=w.nRaj+w.nMedia;w.completo=w.n>=18;return w};
// o que falta saber do vento de um dia sem feridas: sem ferida por falta de leituras não é o mesmo que sem ferida
const ventoTxt=w=>{if(!w||w.completo)return '';const h=n=>n+' h',fora=[w.nPrev?h(w.nPrev)+' previstas':'',w.nEst?h(w.nEst)+' estimadas (ERA5)':''].filter(Boolean).join(' e ');
 if(!w.n)return fora?` Sem medições de vento neste dia, só ${fora}: não se sabe se houve feridas.`:' Sem medições de vento neste dia: não se sabe se houve feridas.';
 return ` Vento medido só em ${h(w.n)} deste dia${fora?' (mais '+fora+')':''}: pode ${w.nPrev?'haver':'ter havido'} rajadas que não se viram.`};
const traumaDia=(o,pv)=>!!pv&&((pv.g||0)>=P.fogo.vento||[96,99].includes(pv.wc))||ventoDia(o).ferida;// 96/99: trovoada com granizo
function mbDay(get,d,ctx){const o=get(d),f=P.fogo;if(!o)return null;let dh=0;for(let j=0;j<f.dias;j++){const x=get(addD(d,-j));if(x)dh+=dhDay(x)}
 const v=get(addD(d,-1)),eip=dh/f.eip*100,H=eip>=100,W=(o.chuva||0)>=f.chuva||(o.molh||0)>=f.molha||(v?.chuva||0)>=f.chuvaV,T=o.tmed!=null&&o.tmed>=f.tmed,n=H+W+T;
 const fase=faseFogo(d),tr=ctx?.trauma?.[d]||false,trJan=ctx?.traumaJan?.[d]||false,quente=(ctx?.dhPV?.[d]??f.traumaDH)>=f.traumaDH;
 const fav=H&&W&&T&&quente;// condições favoráveis à multiplicação da bactéria fora da floração
 const f4=ctx?.f4c?.[d]||null,flor=fase==='flor'?ctx?.flor||null:null;
 let lv;
 if(fase==='flor')lv=n>=3?2:n>=2?1:0;              // Maryblyt: as 3 condições com flor aberta = infeção
 // Sem flor o Maryblyt não prevê infeções novas por si: é preciso uma ferida (trauma blight).
 // Por isso as condições favoráveis sozinhas não dão alerta — só informam —, o alerta vem do acidente.
 else if(fase==='veg')lv=fav?(tr?2:trJan?1:0):0;
 // Repouso: o Maryblyt não diz nada, mas a bactéria multiplica-se nos cancros. Quem dá o sinal é o
 // Fire4CAST, feito para este período. Fica em atenção, nunca em risco alto: não há tratamento a
 // fazer, há vigilância e poda sanitária.
 else lv=f4&&f4.n>=P.f4c.a?1:0;
 return{d,eip,dh,H,W,T,n,tmed:o.tmed,fase,vento:ventoDia(o),trauma:tr,traumaJan:trJan,fav,f4,flor,lv}}
const mbTxt=z=>{if(!z)return 'Sem dados.';const f=P.fogo;
 const cond=`EIP ${fn(z.eip,0)} ${z.H?'✓':'(< 100)'} · molhagem ${z.W?'✓':'não'} · T média ${fn(z.tmed,1)} °C ${z.T?'✓':'(< '+fn(f.tmed,1)+')'}`;
 const sint=z.lv===2?` · procure sintomas de ${fdate(addD(z.d,4)).slice(0,5)} a ${fdate(addD(z.d,10)).slice(0,5)} (incubação de 4 a 10 dias; o Maryblyt conta ${f.ddSint} graus-dia acima de ${fn(f.ddBase,1)} °C)`:'';
 const f4=z.f4?` · ${f4cTxt(z.f4)}`:'';
 if(z.fase==='repouso'){const base='Fora do período vegetativo não há infeções novas, mas a bactéria fica ativa nos cancros dos ramos, que são a principal fonte de inóculo na primavera. É a altura das podas sanitárias, com tempo seco.';
  if(z.lv===1)return `<b>Inverno ameno e húmido:</b> ${base} O Fire4CAST diz que a bactéria se está a multiplicar nos cancros — aproveite a próxima janela seca para cortar e desinfetar, e vigie os ramos. · ${cond}${f4}`;
  return `${base} · ${cond}${f4}`}
 if(z.fase==='veg'){if(z.lv===2)return `<b>Risco alto nos rebentos:</b> granizo ou vento forte abriram feridas e as condições juntam-se${sint}. Trate nas 24 h seguintes. · ${cond}${f4}`;
  if(z.lv===1)return `Há feridas abertas (acidente ou trabalhos nos últimos ${f.traumaJan} dias) e as condições mantêm-se favoráveis: vigie os rebentos feridos${sint}. · ${cond}${f4}`;
  const sv=ventoTxt(z.vento);
  if(z.fav)return `Condições favoráveis à bactéria, mas sem flor só há infeção através de feridas (granizo, vento forte, insetos ou cortes).${sv} Não pode, não corte nem desponte com tempo húmido. · ${cond}${f4}`;
  return `Condições pouco favoráveis nos rebentos. · ${cond}${f4}`}
 let fl='';
 if(z.flor){const a=z.flor.inf.filter(d=>d<=z.d).length,n=Math.round((Date.parse(z.d)-Date.parse(z.flor.ini))/864e5)+1;
  if(a)fl=` · ${a} ${a===1?'dia de infeção já nesta floração':'dias de infeção já nesta floração'}`;
  if(n>=21)fl+=` · a floração já vai em ${n} dias: quanto mais se arrasta, mais dias de infeção apanha, e as últimas flores são as piores, porque têm o inóculo das primeiras ao lado`;}
 return `${z.lv===2?'Infeção prevista: as condições do Maryblyt juntam-se com flor aberta':z.lv===1?'Faltam condições do Maryblyt':'Condições pouco favoráveis'} · ${cond}${sint}${fl}${f4}`};
// janela para cortes (poda sanitária): 3 dias seguidos sem chuva e sem chuva prevista nos 2 dias seguintes (guia DGAV/COTHN/ANP/INIAV, 2025)
function janelaCorte(est){const p=PV(),t0=today(),ch={},seco=d=>ch[d]!=null&&ch[d].mm<0.5&&(ch[d].pp==null||ch[d].pp<40);
 if(est)for(const d of days(est.id,addD(t0,-4),t0))ch[d.data]={mm:d.chuva||0};
 if(p)p.d.time.forEach((d,i)=>{if(d>=t0)ch[d]={mm:Math.max(p.d.p[i]||0,d===t0?ch[d]?.mm||0:0),pp:p.d.pp?.[i]}});
 const fim=p?p.d.time[p.d.time.length-1]:t0;
 for(let d=t0;addD(d,2)<=fim;d=addD(d,1))if([-3,-2,-1,0,1,2].every(j=>seco(addD(d,j))))return d;return null}
P.ped.seco=8;// pedrado: um período húmido acaba ao fim de 8 h secas seguidas (as horas secas não contam)
// Estados fenológicos que ligam cada doença (dia-mês, ajustáveis em Definições)
// por defeito: médias do INIAV na Quinta Nova (Alcobaça), 1995–2018: início da floração ≈ 30/03, plena floração ≈ 10/04; colheita ≈ 133 dias depois da plena floração
const FEN=[['pv','Ponta verde (abrolhamento)','05-03'],['fi','Início da floração','30-03'],['pf','Plena floração','10-04'],['ff','Fim da floração','25-04'],['col','Colheita','20-08']];
// As datas observadas do ano (fen_<estado>_<ano>, guardadas em Definições) mandam sobre as médias.
// A duração da floração é o que mais pesa no fogo bacteriano: ver florAno().
function fen(k,y){const def=FEN.find(f=>f[0]===k)[2],c=cfg(),pa=c['fen_'+k+'_'+y];
 if(pa&&/^\d{4}-\d{2}-\d{2}$/.test(pa))return pa;
 const v=String(pa||c['fen_'+k]||def).split('-').map(Number);return y+'-'+pad(v[1]||+def.slice(3))+'-'+pad(v[0]||+def.slice(0,2))}
const fenObs=(k,y)=>/^\d{4}-\d{2}-\d{2}$/.test(cfg()['fen_'+k+'_'+y]||'');
// Dias de infeção do Maryblyt que calharam DENTRO da floração, ano a ano.
// É isto que explica a diferença entre anos: em 2025 a floração durou mais de um mês e apanhou os
// dias de infeção todos, incluindo um já no fim, quando as primeiras flores infetadas servem de
// inóculo às últimas; em 2026 durou cerca de uma semana e deixou de fora a maior parte deles.
// Ahn & Yun (2021), citados no Fire4CAST, descrevem o mesmo: floradas longas ou desencontradas
// aumentam muito o risco, e a primeira variedade a abrir é fonte de inóculo para as outras.
function florCard(est){
 const y0=+today().slice(0,4),anos=[];
 for(let y=y0;y>=y0-5;y--){const f=florAno(est,String(y));if(f)anos.push(f)}
 if(!anos.length)return '';
 const semObs=anos.filter(f=>!f.obs).length;
 const lin=f=>`<tr><td><b>${f.y}</b></td><td>${fdate(f.ini)} a ${fdate(f.fim)}${f.obs?'':' <span class="note" style="margin:0">(média)</span>'}</td><td>${f.dias} dias</td><td><b>${f.inf.length}</b></td><td>${f.dois.length}</td><td class="note" style="margin:0">${f.inf.map(d=>fdate(d).slice(0,5)).join(', ')||'—'}</td></tr>`;
 return `<div class="card"><h2>Floração e fogo bacteriano, ano a ano</h2>
  <p class="note">O que decide o ano não é só o tempo: é <b>quantos dias de infeção calham com as flores abertas</b>. ${semObs?'<b>As datas em falta estão pela média da região</b> — ponha as suas em Definições, que esta conta passa a ser a do seu pomar.':''}</p>
  ${det('mFlor','Ver os anos',`<p class="note" style="margin:6px 0 0">Uma floração que se arrasta apanha muito mais dias de infeção, e as últimas flores são as piores, porque já têm o inóculo das primeiras ao lado.</p><div class="scroll"><table class="stack"><thead><tr><th>Ano</th><th>Floração</th><th>Duração</th><th>Dias de infeção</th><th>Quase (2 de 3)</th><th>Quando</th></tr></thead><tbody>${anos.map(lin).join('')}</tbody></table></div>`,`${anos.length} anos`)}</div>`;
}
function florAno(est,y){
 const ini=fen('fi',y),fim=fen('ff',y),t0=today();
 if(!est||ini>t0)return null;
 const mp=new Map(days(est.id,addD(ini,-5),fim).map(d=>[d.data,d]));
 if(!mp.size)return null;
 const g=x=>mp.get(x),inf=[],dois=[];
 for(let d=ini;d<=fim&&d<=t0;d=addD(d,1)){const z=mbDay(g,d);if(!z)continue;if(z.n>=3)inf.push(d);else if(z.n>=2)dois.push(d)}
 return{y,ini,fim,obs:fenObs('fi',y)&&fenObs('ff',y),
  dias:Math.round((Date.parse(fim)-Date.parse(ini))/864e5)+1,inf,dois,fim2:fim>t0?t0:fim}}
const EPOCA={ped:['da ponta verde à colheita',d=>{const y=d.slice(0,4);return d>=fen('pv',y)&&d<=fen('col',y)}],
 stem:['da floração à colheita',d=>{const y=d.slice(0,4);return d>=fen('fi',y)&&d<=fen('col',y)}],// GO ProtecEstenfilio: há infeção nas flores e nos frutos pequenos
 fogo:['todo o ano: flores, depois rebentos e feridas, e os cancros no repouso',()=>true]};
// série horária: leituras da estação e, a seguir, a previsão
function horas(est,from,to){const out=[],seen=new Set();
 for(const d of days(est.id,from,to))for(const x of (d.h||[]))if(x&&x.t!=null){out.push({d:d.data,h:x.h,t:x.t,hr:x.hr,p:x.p,w:x.w,v:x.v,g:x.g,rad:x.rad,fc:0,...(x.e?{e:1}:{})});seen.add(d.data+'|'+x.h)}
 for(const d of prevDays())if(d.data>=from&&d.data<=to)for(const x of d.h)if(x.t!=null&&!seen.has(d.data+'|'+x.h))out.push({d:d.data,h:x.h,t:x.t,hr:x.hr,p:x.p,w:x.w,v:x.v,g:x.g,rad:x.rad,fc:1});
 return out.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:a.h-b.h)}
const hIdx=x=>Math.round(Date.UTC(+x.d.slice(0,4),+x.d.slice(5,7)-1,+x.d.slice(8,10))/36e5)+x.h;
// pedrado: períodos húmidos contínuos (atravessam a meia-noite) comparados com a tabela de Villalta (V. pirina)
function pedHoras(H){const dia={};let cur=null;
 for(const x of H){const i=hIdx(x);if(cur&&i-cur.ult>P.ped.seco)cur=null;if(!wet(x))continue;
  if(!cur)cur={W:0,sT:0,n:0,ini:x.d,ult:i};cur.W++;cur.sT+=x.t;cur.ult=i;
  const T=cur.sT/cur.W,o=dia[x.d]||(dia[x.d]={n:0,W:0});if(cur.W>=o.W){o.W=cur.W;o.T=T;o.ini=cur.ini;o.need=T>=P.ped.tmin?interp(P.pirina,T):null}
  if(T>=P.ped.tmin){const r=cur.W/interp(P.pirina,T),n=r>=2?3:r>=1.33?2:r>=1?1:0;if(n>cur.n){cur.n=n;if(n>o.n){o.n=n;o.fc=x.fc;o.Wi=cur.W;o.Ti=T;o.needI=interp(P.pirina,T)}}}}
 return dia}
// estenfiliose (BSPcast): período de humectação contínua, que atravessa a meia-noite.
// Só se considera interrompido por 3 h ou mais seguidas sem molhagem e com humidade baixa (Llorente & Montesinos, 2002).
function stemHoras(H){const dia={},s=P.stemph;let cur=null,seco=0;
 for(const x of H){const i=hIdx(x);
  if(cur&&i-cur.ult>1){cur=null;seco=0}// falha nas leituras: recomeça
  if(wet(x)){if(!cur)cur={W:0,sT:0,ini:x.d};cur.W++;cur.sT+=x.t;seco=0}
  else if(cur){if((x.hr==null?100:x.hr)<s.hrSeca)seco++;else seco=0;if(seco>=s.corte){cur=null;seco=0}}
  if(cur){cur.ult=i;const T=cur.sT/cur.W,R=stemR(cur.W,T),o=dia[x.d]||(dia[x.d]={R:0,W:0});
   if(R>=o.R){o.R=R;o.W=cur.W;o.T=T;o.ini=cur.ini;o.fc=x.fc}}}
 return dia}
function diasDeHoras(H){const m=new Map();for(const x of H){let o=m.get(x.d);if(!o)m.set(x.d,o={data:x.d,h:[],fc:0,nObs:0});o.h.push(x);if(x.fc)o.fc=1;else o.nObs++}
 for(const o of m.values()){const T=o.h.map(x=>x.t);o.tmax=Math.max(...T);o.tmed=sum(T)/T.length;o.chuva=sum(o.h.map(x=>x.p||0));o.molh=o.h.filter(wet).length}
 return m}
const molhado=o=>!!o&&(o.molh>=P.fogo.molha||o.chuva>=0.25);
// Calibração local dos limiares da estenfiliose.
// Sem sensor de molhagem foliar a app usa humidade >= 90 % como substituto. No litoral isso sobrestima
// as horas de folha molhada e o limiar 0,4 do BSPcast (medido com sensor) seria ultrapassado em cerca de
// 3 dias em cada 4, por isso usam-se os percentis 75 e 90 do próprio pomar (nunca abaixo dos valores do
// BSPcast). Com sensor valem os limiares do modelo — mas só quando ele **cobre a série**: a MeteoPóvoa II
// ganhou um WN35 em dezembro de 2026 e, com 4 dias medidos em 400, os outros 396 continuam a ser contados
// pela humidade e o 0,4 dispararia quase todos os dias. Daí a cobertura mínima de COB_SENSOR.
let SL={};
const COB_SENSOR=0.9;   // fração das horas da série que o sensor tem de cobrir para mandar sozinho
// Cobertura e canal do sensor na série. Só conta leitura **medida**: `canalMedido` (dados.js) põe de
// lado as horas de previsão, os dados de demonstração e os valores fora de 0-100. E exige-se **um canal
// só**: duas sondas em sítios diferentes do pomar não se comparam ao mesmo limiar, e enquanto não se
// souber qual é a de referência vale mais a calibração local.
function folhaSerie(dias){let n=0,w=0;const canais=new Set();
 for(const dia of dias)for(const x of (dia.h||[])){if(!x||x.t==null)continue;n++;
  const c=canalMedido(dia,x);if(c){w++;canais.add(c)}}
 return{cob:n?w/n:0,canal:canais.size===1?[...canais][0]:null,canais:canais.size}}
function stemLim(est){const d={a:P.stemph.alerta,g:P.stemph.grave,local:false,n:0,sensor:false,cob:0,canal:null,canais:0};
 if(!est)return d;const last=lastDay(est.id);if(!last)return d;
 const serie=days(est.id,addD(last,-400),last);
 const k=[est.id,last,est.canalFolha||0,serie.length].join('|');
 if(SL.k===k&&SL.base===S.meteo&&SL.ult===serie[serie.length-1])return SL.v;
 let v=d;
 try{const f=folhaSerie(serie),ext={cob:f.cob,canal:f.canal,canais:f.canais},
   fixo=/^[1-8]$/.test(String(est.canalFolha))?+est.canalFolha:null;
  // Com um canal escolhido à mão nas Definições da estação, só esse canal é a série de referência.
  if(f.cob>=COB_SENSOR&&f.canal&&(!fixo||fixo===f.canal))v={...d,sensor:true,...ext};
  else{const H=horas(est,addD(last,-400),last).filter(x=>!x.fc),D=stemHoras(H),cr=[];
   for(const dia of Object.keys(D)){const m=+dia.slice(5,7);if(m<4||m>8)continue;let a=0;for(let j=0;j<P.stemph.acum;j++)a+=D[addD(dia,-j)]?.R||0;cr.push(a)}
   if(cr.length>=60){cr.sort((x,y)=>x-y);const q=f2=>+cr[Math.min(cr.length-1,Math.floor(cr.length*f2))].toFixed(2);
    v={a:Math.max(d.a,q(.75)),g:Math.max(d.g,q(.9)),local:true,n:cr.length,sensor:false,...ext}}
   else v={...d,...ext}}
 }catch(e){console.warn('stemLim',e)}
 SL={k,v,base:S.meteo,ult:serie[serie.length-1]};return v}
// calendário de risco: 14 dias para trás, hoje e 7 de previsão
// contexto do Maryblyt: granizo/vento por dia e graus-hora acumulados desde a ponta verde
function fogoCtx(est,ds,get){const trauma={},traumaJan={},dhPV={},f4c={},pv=PV(),m={};
 if(pv)pv.d.time.forEach((dd,i)=>{m[dd]={g:pv.d.g?.[i]||0,wc:pv.d.wc?.[i]}});
 // granizo apontado nas Ocorrências: uma ferida que se viu vale como a que o sensor ou a previsão dizem
 const visto=new Set(all('ocorrencias').filter(x=>x.tipo==='Granizo').map(x=>x.data));
 for(const d of ds)trauma[d]=traumaDia(get(d),m[d])||visto.has(d);
 // dias com trabalhos que deixam feridas (poda, monda, enxertia, colheita)
 const fer=new Set();try{for(const t of all('trabalhos'))if(t.data&&t.estado!=='Planeado'&&FERIDA.includes(t.tipo))fer.add(t.data)}catch(e){}
 // janela de vigilância depois do acidente ou do corte: as feridas ficam abertas alguns dias
 const ab=d=>(trauma[d]===undefined?traumaDia(get(d),m[d])||visto.has(d):trauma[d])||fer.has(d);
 const flor=florAno(est,ds[ds.length-1].slice(0,4));
 // o dia de hoje costuma estar incompleto: nesse caso vale o último dia fechado (o índice é de 4 dias)
 {let u=null;for(const d of ds){const z=f4cDia(get,d);if(z)u=z;f4c[d]=z||u}}
 for(const d of ds){traumaJan[d]=fer.has(d);
  for(let j=1;j<=P.fogo.traumaJan&&!traumaJan[d];j++)if(ab(addD(d,-j)))traumaJan[d]=true}
 try{const y=ds[ds.length-1].slice(0,4),ini=fen('pv',y),fim=ds[ds.length-1];
  if(fim>=ini){let a=0;for(const x of days(est.id,ini,fim)){a+=dhDay(x);dhPV[x.data]=a}
   let u=0;for(const d of ds){if(dhPV[d]!=null)u=dhPV[d];else dhPV[d]=u}}
 }catch(e){console.warn('fogoCtx',e)}
 return{trauma,traumaJan,dhPV,f4c,flor}}
function riskCal(est){const t0=today(),from=addD(t0,-14),to=addD(t0,7);if(!est)return null;
 const H=horas(est,addD(from,-12),to);if(!H.length)return null;const PD=pedHoras(H),SH=stemHoras(H),DM=diasDeHoras(H);
 const ds=[];for(let d=from;d<=to;d=addD(d,1))ds.push(d);
 const get=d=>DM.get(d),okDay=o=>o&&o.h.length>=18;
 const accS=d=>{let s=0;for(let j=0;j<P.stemph.acum;j++){const k=addD(d,-j),z=SH[k],o=get(k);s+=z?z.R:o?stemIdx(o):0}return s};
 const accF=d=>{let s=0;for(let j=0;j<P.fogo.dias;j++){const o=get(addD(d,-j));if(o)s+=dhDay(o)}return s};
 const SLv=stemLim(est),lvS=v=>v>=SLv.g?2:v>=SLv.a?1:0,L=P.fogo.lim,lvF=v=>v>=L[2]?2:v>=L[1]?1:0;
 // proteção dos tratamentos realizados: P.trat.prot dias ou até P.trat.lavagem mm de chuva
 const feitos=tratAll().filter(x=>x.estado==='Realizado');
 const todas=all('parcelas').map(x=>x.id);
 const prot=re=>feitos.filter(x=>x.data<=to&&x.data>=addD(from,-P.trat.prot)).map(x=>({x,p:parcelasTratadas(x,s=>re.test(s),todas)})).filter(o=>o.p).map(({x,p:{certas:ids,duvida}})=>{let fim=addD(x.data,P.trat.prot-1),mm=0,lav=null;
  for(let d=addD(x.data,1);d<=fim;d=addD(d,1)){mm+=get(d)?.chuva||0;if(mm>=P.trat.lavagem){fim=d;lav=mm;break}}
  return{ini:x.data,fim,lav,id:x.id,ids,duvida,parcial:!duvida.length&&todas.some(id=>!ids.includes(id)),nome:x.produtos.map(q=>q.nome).filter(Boolean).join(' + ')||'tratamento'}});
 const FC=fogoCtx(est,ds,get);
 const rows=DOEN.map(([k,nome,re])=>{const pr=prot(re),em=EPOCA[k];
  // um dia só está protegido quando todas as parcelas o estão; `falta` são as que ficaram de fora e, dessas,
  // `duvida` as de um tratamento com parcelas por confirmar (`conf`): nem protegidas nem sem proteção
  const falta=d=>{const q=pr.filter(q=>d>=q.ini&&d<=q.fim);return q.length?todas.filter(id=>!q.some(z=>z.ids.includes(id))):todas};
  const cells=ds.map(d=>{const o=get(d),on=em[1](d),fc=d>t0||(d===t0&&o?.fc),qs=pr.filter(q=>d>=q.ini&&d<=q.fim).sort((a,b)=>a.ini<b.ini?1:-1),pp=qs.length&&!falta(d).length?qs.find(q=>q.ids.length):null;
   if(!o||(!okDay(o)&&d<t0))return{d,lv:9,on,fc,prot:pp,info:'Sem dados meteorológicos suficientes neste dia.'};
   if(k==='ped'){const z=PD[d];const lv=z&&z.n?(z.n>=2?2:1):0;
    return{d,lv,on,fc,prot:pp,v:z?.W||0,info:z&&z.n?`Infeção ${['','leve','moderada','grave'][z.n]}: ${z.Wi} h de humectação contínua a ${fn(z.Ti,1)} °C (a tabela da V. pirina pede ${fn(z.needI,0)} h para infeção leve)${z.ini<d?', período começado a '+fdate(z.ini).slice(0,5):''}. Um fungicida curativo ainda atua até ${fdate(addD(z.ini,P.ped.curativo)).slice(0,5)} (${P.ped.curativo} dias depois do início).`:z?`${z.W} h húmidas a ${fn(z.T,1)} °C: ${z.need?'precisa de '+fn(z.need,0)+' h para infeção':'temperatura baixa demais'}.`:'Sem humectação.'}}
   if(k==='stem'){const v=accS(d),z=SH[d];return{d,lv:lvS(v),on,fc,prot:pp,v,info:`Risco acumulado de ${P.stemph.acum} dias (CR): <b>${fn(v,2)}</b> — atenção a partir de ${fn(SLv.a,2)}${SLv.local?', o limiar deste pomar (o 0,4 do BSPcast pede sensor de molhagem foliar)':''}.${z?` Risco do dia R ${fn(z.R,2)}: ${z.W} h de humectação contínua a ${fn(z.T,1)} °C${z.ini<d?', desde '+fdate(z.ini).slice(0,5):''} (o máximo seria ${P.stemph.wopt} h a ${fn(P.stemph.topt,1)} °C).`:` ${o.molh} h húmidas a ${fn(o.tmed,1)} °C de média.`} Não há fungicidas curativos: trate antes da infeção.`}}
   const z=mbDay(get,d,FC);return{d,lv:z.lv,on,fc,prot:pp,v:z.eip,info:mbTxt(z)+'.'}});
  for(const c of cells){c.falta=c.prot?[]:falta(c.d);c.parcial=!c.prot&&todas.length>0&&c.falta.length<todas.length;
   c.conf=pr.filter(q=>c.d>=q.ini&&c.d<=q.fim&&q.duvida.some(id=>c.falta.includes(id)));c.duvida=c.falta.filter(id=>c.conf.some(q=>q.duvida.includes(id)))}
  return{k,nome,cells,prot:pr,epoca:em[0]}});
 return{t0,ds,rows}}
let RC=null,RCsel=null;
function riskCalCard(){const est=stationOf();let R=null;try{R=riskCal(est)}catch(e){console.error(e)}RC=R;
 if(!R)return `<div class="card"><h2>Risco de doenças</h2><p class="note">Sem dados meteorológicos da estação.</p></div>`;
 const n=R.ds.length,ix=d=>R.ds.indexOf(d),wd=d=>pd(d).toLocaleDateString('pt-PT',{weekday:'narrow'});
 const head=R.ds.map(d=>`<span class="rch${d===R.t0?' hj':''}${d>R.t0?' fc':''}">${wd(d)}<b>${+d.slice(8)}</b></span>`).join('');
 const LVT=['sem risco','risco moderado','risco elevado'];
 const rows=R.rows.map((r,ri)=>{const algum=r.cells.some(c=>c.on);
  const cells=r.cells.map((c,i)=>`<button type="button" class="rcc l${c.on?c.lv:'x'}${c.fc?' fc':''}${c.d===R.t0?' hj':''}" data-rc="${ri}:${i}" aria-label="${esc(r.nome)}, ${fdate(c.d)}: ${c.on?(c.lv===9?'sem dados':LVT[c.lv]):'fora de época'}${c.prot?', protegido':c.duvida.length?', proteção por confirmar':c.parcial?', protegido em parte':''}"></button>`).join('');
  const bars=r.prot.map(q=>{const a=Math.max(0,ix(q.ini)),b=ix(q.fim)<0?(q.fim>R.ds[n-1]?n-1:-1):ix(q.fim);if(b<0||q.fim<R.ds[0])return '';
   return `<span class="rcp${q.lav?' lav':''}${q.duvida.length?' conf':''}" style="grid-column:${a+2}/${b+3}" title="${esc(q.nome)} · ${fdate(q.ini)}${q.duvida.length?' · parcelas por confirmar':q.parcial?' · só '+esc(q.ids.map(pname).join(', ')):''}${q.lav?' · lavado por '+fn(q.lav,0)+' mm':''}">${ix(q.ini)>=0?(q.duvida.length?'Por confirmar · ':q.parcial?'Parcial · ':'')+esc(q.nome):''}</span>`}).join('');
  return `<div class="rcr"><span class="rcl" title="Ativa ${r.epoca}">${r.nome}${algum?'':'<small>fora de época</small>'}</span>${cells}</div><div class="rcr pr"><span class="rcl s">proteção</span>${bars}</div>`}).join('');
 return `<div class="card rcal"><div class="row" style="justify-content:space-between;align-items:center"><div><h2 style="margin:0">Risco de doenças</h2><p class="note" style="margin:2px 0 0">${esc(est.nome)} · 14 dias passados, hoje e 7 dias de previsão · toque num dia para ver o porquê</p></div></div>
 <div class="rcw" id="rcw"><div class="rcg" style="--n:${n}"><div class="rcr"><span class="rcl"></span>${head}</div>${rows}</div></div>
 <div class="rcd" id="rcd" aria-live="polite"></div>
 <div class="legend"><span><i class="l0"></i>Sem risco</span><span><i class="l1"></i>Moderado</span><span><i class="l2"></i>Elevado</span><span><i class="lx"></i>Fora de época</span><span><i class="l9"></i>Sem dados</span><span><i class="lfc"></i>Previsão</span><span><i class="lp"></i>Protegido</span><span><i class="lp conf"></i>Proteção por confirmar</span></div></div>`}
// «Proteção por confirmar»: houve tratamento, falta saber em que parcelas
const confTxt=c=>{const so=c.falta.filter(id=>!c.duvida.includes(id));
 return `<p class="note" style="margin:4px 0 0"><span class="tag t9">Proteção por confirmar</span> ${c.conf.map(q=>`${esc(q.nome)}, ${fdate(q.ini)}`).join(' · ')}. Falta indicar se abrangeu: <b>${esc(c.duvida.map(pname).join(', '))}</b>.${so.length?` Sem proteção: <b>${esc(so.map(pname).join(', '))}</b>.`:''}</p>
 ${c.conf.map(q=>`<button type="button" class="btn sm" data-conf="${esc(q.id)}" style="margin-top:6px">Confirmar parcelas${c.conf.length>1?' · '+fdate(q.ini).slice(0,5):''}</button>`).join(' ')}`};
function rcShow(ri,i){if(!RC)return;const r=RC.rows[ri],c=r?.cells[i],el=$('#rcd');if(!c||!el)return;RCsel=[ri,i];
 document.querySelectorAll('.rcc.sel').forEach(x=>x.classList.remove('sel'));document.querySelector(`[data-rc="${ri}:${i}"]`)?.classList.add('sel');
 const dl=c.d===RC.t0?'Hoje':c.d===addD(RC.t0,1)?'Amanhã':c.d===addD(RC.t0,-1)?'Ontem':pd(c.d).toLocaleDateString('pt-PT',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,x=>x.toUpperCase());
 const st=!c.on?`<span class="tag t9">Fora de época</span>`:c.lv===9?`<span class="tag t9">Sem dados</span>`:`<span class="tag t${c.lv}">${['Sem risco','Risco moderado','Risco elevado'][c.lv]}</span>`;
 el.innerHTML=`<div class="row" style="gap:8px;align-items:center"><b>${r.nome} · ${dl}</b>${st}${c.fc?etq('prev'):''}</div>
 <p style="margin:6px 0 0">${c.info}${!c.on?` Esta doença só se conta ${r.epoca} (datas em Definições).`:''}</p>
 ${c.prot?`<p class="note" style="margin:4px 0 0">Protegido pelo tratamento de ${fdate(c.prot.ini)} (${esc(c.prot.nome)}), até ${fdate(c.prot.fim)}${c.prot.lav?`, quando a chuva (${fn(c.prot.lav,0)} mm) o lavou`:''}.</p>`:c.duvida.length?confTxt(c):c.parcial?`<p class="note" style="margin:4px 0 0">Protegido só em parte. Sem proteção: <b>${esc(c.falta.map(pname).join(', '))}</b>.</p>`:c.on&&c.lv>=1&&c.lv<9?'<p class="note" style="margin:4px 0 0">Sem tratamento a proteger este dia.</p>':''}`;
 el.querySelectorAll('[data-conf]').forEach(b=>b.onclick=()=>openConfirmar(b.dataset.conf))}
function rcBind(){const w=$('#rcw');if(!w||!RC)return;document.querySelectorAll('[data-rc]').forEach(b=>b.onclick=()=>{const[a,c]=b.dataset.rc.split(':').map(Number);rcShow(a,c)});
 const hj=w.querySelector('.rch.hj');if(hj)w.scrollLeft=Math.max(0,hj.offsetLeft-w.clientWidth*.55);
 // começa no dia de hoje com maior risco
 const i=RC.ds.indexOf(RC.t0);let best=0;RC.rows.forEach((r,ri)=>{const c=r.cells[i];if(c&&c.on&&c.lv<9&&c.lv>(RC.rows[best].cells[i].on?RC.rows[best].cells[i].lv%9:-1))best=ri});
 rcShow(...(RCsel&&RC.rows[RCsel[0]]?.cells[RCsel[1]]?RCsel:[best,i]))}
/* ---------- Lembretes de observação: ir ver no pomar o que o modelo assinalou ---------- */
// Incubação, do dia da infeção ao dia em que os sintomas se veem:
// pedrado 8-15 dias conforme a temperatura (Villalta et al., 2000), estenfiliose 5-7 dias
// (Llorente & Montesinos, 2002) e, no fogo bacteriano, a data que o próprio Maryblyt calcula
// (57 graus-dia acima de 12,7 °C desde a infeção). As janelas levam folga para os dias frios.
const INCUB={ped:[8,18],stem:[5,14],fogo:[4,21]};
const LEMBF=7;// dias de folga: passados estes o lembrete desaparece sozinho
// data prevista dos sintomas do fogo bacteriano (graus-dia desde a infeção)
function dataSint(get,d0){let a=0;
 for(let d=addD(d0,1),i=0;i<45;d=addD(d,1),i++){const o=get(d);if(!o)return null;
  a+=Math.max(0,o.tmed-P.fogo.ddBase);if(a>=P.fogo.ddSint)return d}
 return null}
// Dias de infeção agrupados em episódios: uma chuvada dá vários dias seguidos e basta um lembrete.
function episodios(est,dias){
 if(!est)return{};
 const H=horas(est,addD(dias[0],-12),dias[dias.length-1]).filter(x=>!x.fc);
 if(!H.length)return{};
 const PD=pedHoras(H),SH=stemHoras(H),DM=diasDeHoras(H),get=d=>DM.get(d);
 const SLv=stemLim(est),FC=fogoCtx(est,dias,get);
 const acc=d=>{let s=0;for(let j=0;j<P.stemph.acum;j++){const k=addD(d,-j),z=SH[k],o=get(k);s+=z?z.R:o?stemIdx(o):0}return s};
 const out={};
 for(const [k] of DOEN){const em=EPOCA[k],eps=[];
  for(const d of dias){if(!em[1](d))continue;const o=get(d);if(!o||o.h.length<18)continue;
   let lv=0;
   if(k==='ped'){const z=PD[d];lv=z&&z.n?(z.n>=2?2:1):0}
   else if(k==='stem'){const v=acc(d);lv=v>=SLv.g?2:v>=SLv.a?1:0}
   else lv=mbDay(get,d,FC).lv===2?2:0;
   if(lv<1)continue;
   // junta dias seguidos (ou quase), mas um episódio não passa de 5 dias: senão uma série
   // de chuvadas encadeava-se toda e a janela dos sintomas ficava enorme
   const u=eps[eps.length-1];
   if(u&&Date.parse(d)-Date.parse(u.fim)<=2*864e5&&Date.parse(d)-Date.parse(u.ini)<=5*864e5){u.fim=d;u.lv=Math.max(u.lv,lv)}
   else eps.push({ini:d,fim:d,lv})}
  for(const e of eps)e.sint=k==='fogo'?dataSint(get,e.ini):null;
  out[k]=eps}
 return out}
// O que está à espera de confirmação no pomar, hoje.
function lembretes(est){
 if(!est)return[];
 const t0=today(),ini=addD(t0,-(Math.max(...Object.values(INCUB).map(x=>x[1]))+LEMBF));
 const dias=[];for(let d=ini;d<=t0;d=addD(d,1))dias.push(d);
 let eps={};try{eps=episodios(est,dias)}catch(e){console.warn('lembretes',e);return[]}
 const visto=new Set(cfg().lembVisto||[]),obs=all('registos').filter(r=>r.data&&r.alvo&&resultadoObservado(r)!=null),out=[];
 for(const [k,nome,re] of DOEN){const [i0,i1]=INCUB[k];
  for(const e of eps[k]||[]){
   const de=(k==='fogo'&&e.sint)||addD(e.ini,i0),ate=k==='fogo'&&e.sint?addD(e.sint,10):addD(e.fim,i1);
   if(t0<de||t0>addD(ate,LEMBF))continue;
   const key=k+':'+e.ini;if(visto.has(key))continue;
   if(obs.some(r=>re.test(r.alvo)&&r.data>=addD(de,-2)))continue;// já foi ver
   out.push({k,key,nome,alvo:ALVOS.find(a=>re.test(a))||nome,ini:e.ini,fim:e.fim,lv:e.lv,de,ate,sint:e.sint})}}
 return out.sort((a,b)=>b.lv-a.lv||(a.de<b.de?-1:1)).slice(0,6)}
// Acerto dos modelos: das infeções assinaladas com a janela já fechada, em quantas se viram sintomas.
function confObs(est,y){
 if(!est)return[];
 const t0=today(),ini=y+'-01-01',fim=(y<t0.slice(0,4)?y+'-12-31':t0);
 const dias=[];for(let d=ini;d<=fim;d=addD(d,1))dias.push(d);
 let eps={};try{eps=episodios(est,dias)}catch(e){console.warn('confObs',e);return[]}
 const obs=all('registos').filter(r=>r.data&&r.alvo&&resultadoObservado(r)!=null);
 return DOEN.map(([k,nome,re])=>{const [i0,i1]=INCUB[k];let sim=0,limpo=0,por=0,n=0;
  for(const e of eps[k]||[]){const de=(k==='fogo'&&e.sint)||addD(e.ini,i0),ate=k==='fogo'&&e.sint?addD(e.sint,10):addD(e.fim,i1);
   if(t0<=ate)continue;// janela ainda aberta: ainda não conta
   n++;const dentro=obs.filter(r=>re.test(r.alvo)&&r.data>=addD(de,-2)&&r.data<=addD(ate,LEMBF));
   if(!dentro.length)por++;else if(dentro.some(resultadoObservado))sim++;else limpo++}
  return{k,nome,n,sim,limpo,por}})}
/* ---------- Alertas de tratamento (Painel, atalho Tratar e notificações no telemóvel) ---------- */
P.trat={epoca:['03-01','08-31'],prot:10,lavagem:20,janela:14};// dias de proteção de um tratamento; mm de chuva que o lavam; dias em que se vigia a lavagem
const DOEN=[['ped','Pedrado',/pedrad|venturi/i],['stem','Estenfiliose',/estenf|stemph/i],['fogo','Fogo bacteriano',/fogo|erwin/i]];
export {P,F4C,INCUB,lembretes,confObs,episodios,dataSint,florAno,florCard,fenObs,faseFogo,FASET,fogoCtx,traumaDia,ventoDia,ventoTxt,f4cDia,f4cTxt,interp,wetPeriod,pedrado,stemR,stemIdx,stemHoras,stemLim,dhDay,gd,et0,frutoWin,models,LV,alertsFor,col,fichasDoencas,vModelos,mbDay,mbTxt,janelaCorte,FEN,fen,EPOCA,horas,hIdx,pedHoras,diasDeHoras,molhado,riskCal,RC,RCsel,riskCalCard,rcShow,rcBind,DOEN};
