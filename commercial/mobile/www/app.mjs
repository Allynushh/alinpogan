import {PROJECT_URL,PUBLISHABLE_KEY} from './config.mjs';
import {MODULES,recordFromForm} from './modules.mjs';
import {calculateExecution} from './execution.mjs';
let session=null, company=null, companies=[], role=null, active='dashboard', generation=0;
const $=id=>document.getElementById(id);
function el(tag,txt){const n=document.createElement(tag);if(txt!=null)n.textContent=String(txt);return n;}
function message(txt){$('message').textContent=txt||'';}
async function req(path,{method='GET',body,auth=true,prefer}={}){
 const headers={apikey:PUBLISHABLE_KEY,'Content-Type':'application/json'};
 if(auth){if(!session)throw Error('Conectează-te din nou.');headers.Authorization='Bearer '+session.access_token;}
 if(prefer)headers.Prefer=prefer;
 let response;try{response=await fetch(PROJECT_URL+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});}catch{throw Error('Conexiunea cu baza de test a eșuat.');}
 const data=await response.json().catch(()=>null);
 if(!response.ok){if(response.status===401&&auth)reset();throw Error(data?.message||data?.msg||'Cerere respinsă ('+response.status+').');}
 return data;
}
const list=(table,params)=>req('/rest/v1/'+table+'?'+new URLSearchParams(params));
const insert=(table,body)=>req('/rest/v1/'+table,{method:'POST',body,prefer:'return=representation'});
function reset(){session=null;company=null;companies=[];role=null;generation++;$('workspace').hidden=true;$('auth').hidden=false;$('logout').hidden=true;$('view').replaceChildren();$('login').reset();}
async function refreshCompanies(){
 companies=await list('companies',{select:'id,name,created_by',order:'created_at'});
 const select=$('company');select.replaceChildren(new Option('Alege firma',''));
 for(const c of companies)select.add(new Option(c.name,c.id));
 company=companies.some(c=>c.id===company)?company:companies[0]?.id||null;
 select.value=company||'';await choose();
}
async function choose(){
 generation++;const ticket=generation;const selected=companies.find(c=>c.id===company);role=null;
 if(selected?.created_by===session.user.id)role='owner';
 else if(selected){const membership=await list('company_members',{select:'role',company_id:'eq.'+company,user_id:'eq.'+session.user.id}); if(ticket!==generation)return;role=membership[0]?.role;}
 active='dashboard';await render();
}
function manager(){return ['owner','admin','manager'].includes(role);}
function nav(){const n=$('nav');n.replaceChildren();if(!company)return;for(const m of [{id:'dashboard',label:'Panou de control'},...MODULES.filter(m=>!m.manager||manager())]){const b=el('button',m.label);b.classList.toggle('active',m.id===active);b.onclick=()=>{active=m.id;render().catch(e=>message(e.message));};n.append(b);}}
function panel(title){const p=el('section');p.className='panel';p.append(el('h2',title));return p;}
function metric(p,title,value){const d=el('div');d.className='metric';d.append(el('small',title),el('strong',value));p.append(d);}
const scope=(column='*')=>({select:column,company_id:'eq.'+company});
async function render(){
 const ticket=++generation;nav();const view=$('view');view.replaceChildren();if(!company){view.append(panel('Creează sau selectează o firmă'));return;}
 if(active==='dashboard'){
 const p=panel('Panou de control');const cards=el('div');cards.className='cards';p.append(cards);view.append(p);
 const [sites,reports]=await Promise.all([list('sites',scope('id')),list('pro_daily_reports',scope('id'))]);
 if(ticket!==generation)return;metric(cards,'Șantiere vizibile',sites.length);metric(cards,'Rapoarte vizibile',reports.length);
 if(manager()){
 const [employees,items,measurements,entries]=await Promise.all([list('pro_employees',scope('id')),list('pro_estimate_items',scope()),list('pro_measurements',scope()),list('pro_financial_entries',scope())]);
 if(ticket!==generation)return;metric(cards,'Angajați',employees.length);
 try{const x=calculateExecution({items:items.map(r=>({id:r.id,qty:r.quantity,price:r.unit_price})),measurements:measurements.map(r=>({id:r.id,itemId:r.item_id,date:r.measured_on,qty:r.quantity,status:r.status,mode:r.mode,sequence:r.sequence_no})),entries:entries.map(r=>({id:r.id,type:r.kind,amount:r.amount,invoiceId:r.invoice_id}))});const fmt=n=>(n/100).toLocaleString('ro-RO',{style:'currency',currency:'RON'});metric(cards,'Deviz net (RON)',fmt(x.contractCents));metric(cards,'Executat aprobat',fmt(x.approvedExecutedCents));metric(cards,'Facturat net',fmt(x.invoicedCents));metric(cards,'Încasat înregistrat',fmt(x.paidCents));metric(cards,'Încasări nealocate',fmt(x.unallocatedPaidCents));}catch(e){message('Calcul nevalidat: '+e.message);}
 }
 return;}
 const m=MODULES.find(x=>x.id===active);if(!m||m.manager&&!manager()){message('Acces limitat.');return;}
 const p=panel(m.label);view.append(p);
 const canCreate=manager()||m.id==='reports';
 if(canCreate){
 const form=el('form');form.className='form-grid';p.append(form);
 for(const f of m.fields){
 const label=el('label',f.label);const input=f.type==='ref'||f.type==='select'?el('select'):f.type==='textarea'?el('textarea'):el('input');input.name=f.name;input.required=!f.optional;
 if(input.tagName==='INPUT'){input.type=f.type==='number'?'number':f.type;if(f.type==='number'){input.min='0';input.step='any';}if(f.type==='date'){const d=new Date();input.value=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}}
 if(f.type==='select'){if(f.optional)input.add(new Option('Implicit',''));for(const v of f.values)input.add(new Option(v,v));}
 if(f.type==='ref'){input.add(new Option('Selectează',''));const rows=await list(f.ref,scope('id,'+(f.display||'name')));if(ticket!==generation)return;for(const r of rows)input.add(new Option(r[f.display||'name'],r.id));}
 label.append(input);form.append(label);
 }
 const save=el('button','Adaugă');form.append(save);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{await insert(m.table,recordFromForm(m,Object.fromEntries(new FormData(form)),company));message('Înregistrare salvată în ALPODEC PRO.');await render();}catch(err){message(err.message);}finally{save.disabled=false;}};
 }
 const records=await list(m.table,{...scope(),order:'created_at.desc',limit:'100'});if(ticket!==generation)return;
 const table=el('table');const thead=el('thead'),head=el('tr');for(const c of m.columns)head.append(el('th',m.fields.find(x=>x.name===c)?.label||c));thead.append(head);table.append(thead);const tbody=el('tbody');for(const row of records){const tr=el('tr');for(const c of m.columns)tr.append(el('td',row[c]??'—'));tbody.append(tr);}table.append(tbody);const wrap=el('div');wrap.className='table-wrap';wrap.append(table);const listPanel=panel('Înregistrări recente');listPanel.append(records.length?wrap:el('p','Nu există înregistrări.'));view.append(listPanel);
}
$('login').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{session=await req('/auth/v1/token?grant_type=password',{method:'POST',auth:false,body:Object.fromEntries(new FormData(e.target))});if(!session?.access_token||!session?.user?.id)throw Error('Sesiune invalidă.');e.target.reset();$('auth').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;message('');await refreshCompanies();}catch(err){reset();message(err.message);}finally{button.disabled=false;}};
$('logout').onclick=async()=>{try{await req('/auth/v1/logout',{method:'POST'});}catch{}finally{reset();message('Deconectat.');}};
$('company').onchange=()=>{company=$('company').value||null;choose().catch(e=>message(e.message));};
$('newCompany').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const rows=await insert('companies',{name:String(new FormData(e.target).get('name')).trim(),created_by:session.user.id});company=rows[0].id;e.target.reset();await refreshCompanies();message('Firmă creată.');}catch(err){message(err.message);}finally{b.disabled=false;}};
