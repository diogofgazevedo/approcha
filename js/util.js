/* ================= utilidades ================= */
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ds=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>ds(new Date());
const pd=s=>{const[a,b,c]=String(s).slice(0,10).split('-').map(Number);return new Date(a,b-1,c)};
const addD=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ds(d)};
const fdate=s=>s?pd(s).toLocaleDateString('pt-PT',{day:'2-digit',month:'short',year:'numeric'}):'';
// Um número como se escreve em Portugal: «1.250,50» e «1 250,50» são mil duzentos e cinquenta e meio. «12 kg» vale 12.
// «2x5», «0,3 a 0,5» ou «52-55» não são um número: devolve null, e quem chama deixa por confirmar.
const num=v=>{if(typeof v==='number')return isFinite(v)?v:null;let s=String(v??'').trim().replace(/[\u00a0\u202f]/g,' ');
 if(/^[+-]?\d[\d.,]*\s*(?:x|×|\*|a|e|ou|até|ate|–|\+|;)\s*\d/i.test(s)||/^\d{1,3}(?:[.,]\d+)?\s*[-/]\s*\d/.test(s))return null;
 if(/^[+-]?\d{1,3}(?:\.\d{3})+,\d|^[+-]?\d{1,3}(?:\.\d{3}){2,}(?!\d)/.test(s))s=s.replace(/\.(?=\d{3})/g,'');
 else if(/^[+-]?\d{1,3}(?: \d{3})+(?!\d)/.test(s))s=s.replace(/(\d) (?=\d{3}(?!\d))/g,'$1');
 else if(/^[+-]?\d{1,3}(?:,\d{3})+\.\d/.test(s))s=s.replace(/,/g,'');
 const n=parseFloat(s.replace(',','.'));return isFinite(n)?n:null};
// para dentro de um campo de texto
const vir=v=>typeof v==='number'?String(v).replace('.',','):v??'';
// feito mesmo: nem planeado, nem com data por chegar
const feito=x=>x.estado!=='Planeado'&&!(x.data>today());
// O que se escreveu num campo de número e não se consegue ler fica guardado como está, com alerta, até lá haver um número.
// [[campo, nome, o que se escreveu], …] ou null
const porLer=(F,antes)=>{const L=[...F.querySelectorAll('input[inputmode=decimal]')].filter(e=>e.name&&e.type!=='number'),mau=L.filter(e=>e.value.trim()&&num(e.value)==null),
  nome=e=>(e.closest('label')?.firstChild?.textContent||e.name).split(' (')[0].trim();
 const R=[...(antes||[]).filter(([k])=>{const e=L.find(e=>e.name===k);return !e||!e.value.trim()}),...mau.map(e=>[e.name,nome(e),e.value.trim()])];return R.length?R:null};
const fn=(v,d=1)=>v==null||!isFinite(v)?'–':Number(v).toLocaleString('pt-PT',{maximumFractionDigits:d,minimumFractionDigits:0});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sum=a=>a.reduce((x,y)=>x+(+y||0),0);
const year=s=>String(s||'').slice(0,4);

/* ================= catálogos ================= */
const INS_CAT=['Adubo foliar','Corretor de carências (Ca, B, Zn, Fe…)','Bioestimulante','Adubo de fertirrega','Adubo de solo','Adjuvante — molhante / espalhante','Adjuvante — aderente','Adjuvante — penetrante / óleo','Adjuvante — corretor de pH / água','Antiespuma','Outro'];
const insAdj=c=>/^(Adjuv|Antiesp)/.test(c||'');
const ADU_FIN=['Nutrição foliar','Cálcio (bitter pit / firmeza)','Boro (floração / vingamento)','Zinco','Ferro (clorose)','Magnésio','Manganês','Azoto','Potássio (calibre / cor)','Bioestimulação / stress','Outro'];
const ADJ_FIN=['Molhante / espalhante','Aderente','Penetrante','Corretor de pH / água dura','Antiespuma','Antideriva','Outro'];
const ALVOS=['Pedrado (Venturia pirina)','Estenfiliose (Stemphylium vesicarium)','Fogo bacteriano (Erwinia amylovora)','Psila (Cacopsylla pyri)','Bichado (Cydia pomonella)','Aranhiço vermelho','Afídeos','Cochonilha de S. José','Zeuzera','Hoplocampa','Mosca do Mediterrâneo','Lepidópteros desfolhadores','Cancro / Nectria','Monda química','Regulador de crescimento','Herbicida','Outro'];
const BBCH=['A – Repouso vegetativo (00)','B – Pré-abrolhamento (51)','C – Abrolhamento (53)','C3 – Escarchamento do gomo (54)','D – Ponta verde (55)','D3 – Botão verde (56)','E – Botão branco (57)','F1 – Desabrochamento, 1.ª flor (60)','F2 – Plena floração (65)','G – Queda das pétalas (67)','H – Queda total das pétalas (69)','I – Vingamento (71)','J – Frutos em desenvolvimento (72-79)','K – Maturação (81-87)','Pós-colheita','Queda da folha (91-97)'];// escala da APAS (MOD208) para pereiras
// A lista antiga tinha as letras trocadas (o D era "botões visíveis", o H era "vingamento"). fenNorm converte o que ficou gravado.
const FEN_ANT={'A – Repouso (00)':0,'B – Gomo inchado (51)':1,'C – Ponta verde (53)':2,'C3 – Orelha de rato (54)':3,'D – Botões visíveis (55)':4,'E – Botões separados (57)':6,'E2 – Balão (59)':6,'F – Início floração (60)':7,'G – Queda de pétalas (67)':9,'H – Vingamento (69)':10,'I – Fruto jovem (71)':11,'J – Crescimento do fruto (72-79)':12,'Maturação (81-87)':13};
const fenNorm=v=>{const s=String(v||'').trim();if(!s||BBCH.includes(s))return s;if(FEN_ANT[s]!==undefined)return BBCH[FEN_ANT[s]];const l=(s.match(/^([A-K]\d?)\s*[–-]/)||[])[1];return l?(BBCH.find(x=>x.startsWith(l+' '))||s):s};
const EQT=['Trator','Pulverizador / atomizador','Pulverizador de barras (herbicida)','Destroçador / corta-mato','Fresa / grade / escarificador','Plataforma de poda / colheita','Reboque','Motoroçadora','Tesoura de poda elétrica','Equipamento de rega / fertirrega','Outro'];
const TRAB=['Poda','Monda de frutos','Colheita','Mobilização do solo (gradar, fresar)','Corte de erva / destroçador','Aplicação de herbicida','Montagem de armadilhas','Recolha de armadilhas','Manutenção da rega','Plantação / retancha','Enxertia','Atar / conduzir','Reparações','Outro'];

/* Módulos de registo: para acrescentar um novo módulo basta juntar um objeto a esta lista. */
const MODS=[
{id:'parcelas',t:'Parcelas',sing:'parcela',grp:'Exploração',ic:'M4 20V8l8-5 8 5v12M9 20v-6h6v6',date:null,
 f:[['nome','Nome','text',1],['numParcelario','N.º parcela (iSIP / PU)','text'],['variedade','Variedade','text',0,'Rocha'],['portaEnxerto','Porta-enxerto','select',0,['BA29','Marmeleiro MA','Marmeleiro MC','Sydo','OHxF87','Franco','Outro']],['area','Área (ha) — do P3, ou do desenho se não estiver no P3','number'],['anoPlantacao','Ano de plantação','number'],['compasso','Compasso (m)','text'],['arvores','N.º de árvores','number'],['rega','Sistema de rega','select',0,['Gota-a-gota','Microaspersão','Aspersão','Sequeiro']],['debito','Débito da rega nesta parcela (m³ por hora)','number'],['estacao','Estação meteorológica','estacao'],['notas','Notas','textarea']],
 cols:['nome','numParcelario','variedade','portaEnxerto','area','arvores','estacao']},
{id:'estacoes',t:'Estações',sing:'estação',grp:'Exploração',ic:'M12 3v12M8 7h8M7 21h10M12 15a3 3 0 1 0 0 6',date:null,
 f:[['nome','Nome','text',1],['local','Localização','text'],['lat','Latitude (°)','number',0,39.3],['alt','Altitude (m)','number'],['marca','Marca / modelo','text'],['ecowitt','Ecowitt – MAC do gateway','text'],['wu','Weather Underground – ID da estação','text'],['wcloud','Weathercloud – ID do equipamento','text'],['notas','Notas','textarea']],
 cols:['nome','local','marca','ecowitt','wu','wcloud']},
{id:'equipamentos',t:'Equipamentos',sing:'equipamento',grp:'Exploração',ic:'M3 17h11M14 17V9h4l3 4v4h-2M5 17V11h7v6M7 11V7h3M7 20a2 2 0 1 0 0-.1M18 20a2 2 0 1 0 0-.1',date:null,
 f:[['nome','Nome','text',1],['tipo','Tipo','select',1,EQT],['marca','Marca / modelo','text'],['matricula','Matrícula / n.º de série','text'],['ano','Ano','number'],['cap','Depósito (L)','number'],['potencia','Potência (cv)','number'],['horas','Horas no contador','number'],['ipp','Inspeção válida até','date'],['seguro','Seguro válido até','date'],['revisao','Próxima revisão','date'],['revh','Próxima revisão às (horas do contador)','number'],['valor','Valor de compra (€)','number'],['notas','Notas','textarea']],
 cols:['nome','tipo','marca','matricula','ano','cap','ipp','seguro','revisao']},
{id:'tratamentos',t:'Tratamentos',sing:'tratamento',grp:'Caderno de campo',ic:'M5 21l6-6M14 4l6 6-7 7-6-6zM16 2l6 6',date:'data',
 f:[['data','Data','date',1],['parcela','Parcela','parcela'],['alvo','Inimigo / finalidade','select',1,ALVOS],['produto','Produto comercial','text',1],['substancia','Substância ativa','text'],['dose','Dose','text'],['calda','Volume de calda (L/ha)','number'],['area','Área tratada (ha)','number'],['is','Intervalo de segurança (dias)','number'],['estado','Estado fenológico','select',0,BBCH],['operador','Operador','text'],['condicoes','Condições / equipamento','text'],['notas','Notas','textarea']],
 cols:['data','parcela','alvo','produto','dose','is','_isfim']},
{id:'produtos',t:'Produtos fitofarmacêuticos',sing:'produto',grp:'Caderno de campo',ic:'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7 14h10',
 f:[['nome','Nome comercial','text',1],['subst','Substância(s) ativa(s)','text'],['apv','N.º de autorização (DGAV)','text'],['tipo','Tipo','select',0,['Fungicida','Inseticida','Acaricida','Bactericida','Herbicida','Regulador de crescimento','Adjuvante','Fertilizante foliar','Outro']],['grupo','Grupo FRAC / IRAC / HRAC','text'],['dose','Dose habitual','number'],['un','Unidade da dose','select',0,['L/ha','kg/ha','mL/ha','g/ha','mL/hL','g/hL','L/hL','kg/hL']],['is','Intervalo de segurança (dias)','number'],['maxap','N.º máximo de aplicações por ano','number'],['preco','Preço (€ por L ou kg)','number'],['alvos','Inimigos autorizados','text'],['notas','Notas','textarea']],
 cols:['nome','subst','tipo','grupo','_dose','is','maxap','preco']},
{id:'insumos',t:'Adubos e adjuvantes',sing:'produto',grp:'Caderno de campo',ic:'M7 21h10l-1-9H8zM9 12V8a3 3 0 0 1 6 0v4M12 3v2',date:null,
 f:[['nome','Nome comercial','text',1],['cat','Tipo','select',1,INS_CAT],['fab','Fabricante / marca','text'],['comp','Composição (como no rótulo)','text'],['n','N (%)','number'],['p','P₂O₅ (%)','number'],['k','K₂O (%)','number'],['ca','CaO (%)','number'],['mg','MgO (%)','number'],['b','B (%)','number'],['so3','SO₃ (%)','number'],['cu','Cu (%)','number'],['fe','Fe (%)','number'],['mn','Mn (%)','number'],['mo','Mo (%)','number'],['zn','Zn (%)','number'],['morg','Matéria orgânica (%)','number'],['corg','Carbono orgânico (%)','number'],['aa','Aminoácidos (%)','number'],['n_nit','N nítrico (%) — fração do N total','number'],['n_amon','N amoniacal (%) — fração do N total','number'],['n_ureico','N ureico (%) — fração do N total','number'],['n_org','N orgânico (%) — fração do N total','number'],['ph','pH','text'],['estado','Estado físico','select',0,['sólido','líquido']],['emb','Embalagem (capacidade)','text'],['dens','Densidade (kg/L, só líquidos)','number'],['teor','Base do teor: m/m (% do peso) ou m/v (g por 100 mL). Confirme no rótulo','select',0,['m/m','m/v']],['dose','Dose habitual','number'],['un','Unidade da dose','select',0,['L/ha','kg/ha','mL/ha','g/ha','mL/hL','g/hL','L/hL','kg/hL']],['preco','Preço (€ por L ou kg)','number'],['notas','Notas (compatibilidades, pH, cuidados)','textarea']],
 cols:['nome','cat','comp','n','p','k','_dose','preco']},
{id:'entradas',t:'Stock',sing:'entrada',grp:'Tratamentos',ic:'M3 8l9-5 9 5v10l-9 5-9-5zM3 8l9 5 9-5M12 13v10',date:'data',
 f:[['data','Data','date',1],['fornecedor','Fornecedor','text'],['fatura','N.º da fatura','text'],['notas','Notas','textarea']],cols:['data','fornecedor','fatura']},
{id:'regas',t:'Regas',sing:'rega',grp:'Caderno de campo',ic:'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',date:'data',
 f:[['data','Data','date',1],['parcela','Parcela','parcela'],['horas','Duração (h)','number'],['hora','Hora de início','time'],['mm','Água (mm)','number'],['m3','Volume (m³)','number'],['notas','Notas','textarea']],
 cols:['data','parcela','horas','mm','m3']},
{id:'fertirrega',t:'Fertirrega',sing:'fertirrega',grp:'Caderno de campo',ic:'M12 3s5 6 5 10a5 5 0 0 1-10 0c0-4 5-10 5-10zM4 21h16M9 14h6',date:'data',
 f:[['data','Data','date',1],['notas','Notas','textarea']],cols:['data']},
{id:'adubacoes',t:'Adubações',sing:'adubação',grp:'Caderno de campo',ic:'M4 20h16M6 20V10h12v10M9 10V5h6v5',date:'data',
 f:[['data','Data','date',1],['parcela','Parcela','parcela'],['adubo','Adubo / produto','text'],['tipo','Aplicação','select',0,['Fertirrega','Solo (a lanço)','Solo (localizada)','Foliar','Corretivo']],['qtd','Quantidade','number'],['un','Unidade da quantidade','select',0,['kg/ha','L/ha','g/ha','mL/ha','kg','L']],['n','N (kg/ha)','number'],['p','P₂O₅ (kg/ha)','number'],['k','K₂O (kg/ha)','number'],['ca','CaO (kg/ha)','number'],['notas','Notas','textarea']],
 cols:['data','parcela','adubo','tipo','qtd','n','p','k']},
{id:'trabalhos',t:'Trabalhos',sing:'trabalho',grp:'Caderno de campo',ic:'M14 6l4 4M3 21l7-7M10 14l7-7 3 3-7 7z',date:'data',
 f:[['data','Data','date',1],['parcela','Parcela','parcela'],['tipo','Trabalho','select',0,TRAB],['estado','Estado','select',0,['Feito','Planeado']],['quem','Quem fez','quem'],['pessoas','N.º de pessoas','number'],['horas','Horas de trabalho (somadas de todos)','number'],['hora','Hora de início','time'],['maquina','Máquina / alfaia','equip'],['custo','Custo (€)','number'],['notas','Notas','textarea']],
 cols:['data','parcela','tipo','estado','quem','pessoas','horas','custo']},
{id:'despesas',t:'Custos',sing:'despesa',grp:'Resultados',ic:'M4 6h16v12H4zM8 12h.01M16 12h.01M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',date:'data',
 f:[['data','Data','date',1],['tipo','Tipo de despesa','select',0,['Combustível','Mão de obra','Peças e reparações','Energia e água','Serviços e alugueres','Seguros e impostos','Outra']],['valor','Valor (€)','number'],['fornecedor','A quem','text'],['parcela','Parcela','parcela'],['fatura','N.º da fatura ou recibo','text'],['estado','Estado','select',0,['Paga','Planeado']],['maquina','Máquina / alfaia','equip'],['notas','Notas','textarea']],
 cols:['data','tipo','valor','fornecedor','parcela','fatura']},
{id:'registos',t:'Observações',sing:'observação',grp:'Caderno de campo',ic:'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5',date:'data',
 f:[['data','Data','date',1],['parcela','Parcela','parcela'],['estado','Estado fenológico','select',0,BBCH],['alvo','Praga / doença observada','select',0,['—',...ALVOS]],['sintomas','Observação no campo','select',0,['Vi sintomas','Não vi sintomas','Não observado']],['nivel','Frutos ou rebentos atacados (%)','number'],['armadilha','Capturas na armadilha','number'],['limiar','O ataque justifica tratar?','select',0,['Não','Sim']],['notas','Notas','textarea']],
 cols:['data','parcela','estado','alvo','sintomas','nivel','armadilha','limiar']},
{id:'ocorrencias',t:'Ocorrências',sing:'ocorrência',grp:'Caderno de campo',ic:'M12 3l10 18H2zM12 10v5M12 18h.01',date:'data',
 f:[['data','Data','date',1],['tipo','O que aconteceu','select',0,['Granizo','Geada','Vento forte','Alagamento','Roubo ou estragos','Análise de solo','Análise foliar','Análise de água','Nota']],['parcela','Parcela','parcela'],['estragos','Estragos (% dos frutos ou das árvores)','number'],['notas','Notas ou resultados','textarea']],
 cols:['data','parcela','tipo','estragos','notas']},
{id:'maquinas',t:'Máquinas',sing:'registo de máquina',grp:'Resultados',ic:'M3 17h11M14 17V9h4l3 4v4h-2M5 17V11h7v6M7 20a2 2 0 1 0 0-.1M18 20a2 2 0 1 0 0-.1',date:'data',
 f:[['data','Data','date',1],['tipo','O que se fez','select',0,['Abastecimento','Revisão','Avaria ou reparação','Limpeza ou calibração','Leitura do contador']],['maquina','Máquina / alfaia','equip'],['horas','Horas no contador','number'],['litros','Litros de combustível','number'],['custo','Custo (€)','number'],['prox','Próxima revisão','date'],['proxh','Próxima revisão às (horas do contador)','number'],['notas','Notas','textarea']],
 cols:['data','maquina','tipo','horas','litros','custo']},
{id:'calibres',t:'Calibre dos frutos',sing:'medição',grp:'Caderno de campo',ic:'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM4 12h16M8 7v10M16 7v10',date:'data',
 f:[['data','Data','date',1],['parcela','Parcela','parcela'],['diam','Diâmetros dos frutos, separados por espaços','textarea'],['und','Medidos em','select',0,['mm','cm']],['notas','Notas','textarea']],
 cols:['data','parcela','_n','_dmed','_pmed']},
{id:'producoes',t:'Produções',sing:'colheita',grp:'Resultados',ic:'M12 7c-3 0-5 3-5 7s2 7 5 7 5-3 5-7-2-7-5-7zM12 7c0-2 1-4 3-4',date:'data',
 f:[['data','Data da entrega','date',1],['apanha','Data da apanha','date'],['parcela','Parcela','parcela'],['kg','Quantidade (kg)','number'],['calibre','Calibre dominante','select',0,['55-60','60-65','65-70','70-75','75+','Misto']],['categoria','Categoria','select',0,['Extra','I','II','Indústria']],['destino','Destino / cliente','text'],['preco','Preço (€/kg)','number'],['recebido','Valor recebido (€)','number'],['pago','Dia do pagamento','date'],['palotes','Palotes','number'],['rec','N.º do recibo de fruta','text'],['notas','Notas','textarea']],
 cols:['data','parcela','kg','palotes','calibre','categoria','destino','preco','_receita']},

];
const MOD=Object.fromEntries(MODS.map(m=>[m.id,m]));
// De onde vem um número do tempo, dito sempre da mesma maneira em toda a app.
const ETQ={med:['Medido','lido por um sensor da estação'],viz:['Estação vizinha','medido por outra estação da exploração'],est:['Estimado','não foi medido: reconstrução ERA5 ou conta da app'],prev:['Previsto','ainda não aconteceu'],velho:['Desatualizado','a última leitura é antiga']};
export const etq=(k,t)=>`<span class="tag etq e-${k}" title="${esc(t||ETQ[k][1])}">${ETQ[k][0]}</span>`;
const novo=m=>(['trabalho','tratamento','produto','equipamento','registo de máquina'].includes(m.sing)?'Novo ':'Nova ')+m.sing;
const COLS=[...MODS.map(m=>m.id),'meteo','config','orcamentos'];
// Tabelas de apoio atrás de um clique: nas páginas fica o gráfico, que é o que se lê de relance,
// e os valores todos abrem-se só quando se quer conferir um número. `ABERTO` guarda o que o
// utilizador abriu, para não voltar a fechar a cada render (main.js liga o `toggle`).
const ABERTO=new Set();
const det=(id,tit,html,sub)=>`<details class="vt" data-det="${esc(id)}"${ABERTO.has(id)?' open':''}><summary>${esc(tit)}${sub?` <span>${esc(sub)}</span>`:''}</summary>${html}</details>`;
const detSet=(id,ab)=>{ab?ABERTO.add(id):ABERTO.delete(id)};

// Explicações: o essencial à vista, o resto atrás de «Saber mais».
const mais=(curto,longo)=>`<p>${curto}</p><details class="mais"><summary>Saber mais</summary><p>${longo}</p></details>`;

// ao fim deste tempo sem medir, um sensor conta como parado, no Painel e no Estado do sistema
// unidades por extenso, só para mostrar: o que se grava é o código curto
export const unTxt=u=>({'kg (total)':'kg no total','L (total)':'L no total',kg:'kg no total',L:'L no total'})[u]||String(u||'').replace(/\/ha$/,' por hectare').replace(/\/hL$/,' por 100 L');
export const PARADO=90*60000;
// quando foi medido o campo k (segundos); `horas` só traz os que não são da hora da temperatura
export const horaLida=(o,k)=>o?.horas?.[k]??o?.ts??0;
export {vir,feito,porLer,mais,$,esc,pad,ds,today,pd,addD,fdate,num,fn,uid,sum,year,INS_CAT,insAdj,ADU_FIN,ADJ_FIN,ALVOS,BBCH,fenNorm,EQT,TRAB,MODS,MOD,novo,COLS,det,detSet};

// Compatibilidade com registos anteriores. Só zero explícito indica ausência.
export function resultadoObservado(r){
 if(r.sintomas==='Não observado')return null;
 const n=num(r.nivel);
 if(r.sintomas==='Vi sintomas'||n>0||r.limiar==='Sim')return true;
 if(r.sintomas==='Não vi sintomas'||n===0)return false;
 return null;
}
