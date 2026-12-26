const f=(name,label,type='text',extra={})=>({name,label,type,...extra});
const site=f('site_id','Șantier','ref',{ref:'sites'}), date=(n,l)=>f(n,l,'date'), status=(values)=>f('status','Stare','select',{values,optional:true});
export const MODULES=[
 {id:'sites',label:'Șantiere',table:'sites',fields:[f('name','Denumire'),status(['active','completed','paused'])],columns:['name','status']},
 {id:'reports',label:'Rapoarte zilnice',table:'pro_daily_reports',fields:[site,date('report_date','Data raportului'),f('description','Lucrări executate','textarea')],columns:['report_date','description','status']},
 {id:'employees',label:'Angajați',table:'pro_employees',manager:true,fields:[f('name','Nume'),f('trade','Meserie'),f('daily_cost','Cost zilnic','number'),f('standard_minutes','Minute standard','number')],columns:['name','trade','daily_cost']},
 {id:'timesheets',label:'Pontaje',table:'pro_timesheets',manager:true,fields:[site,f('employee_id','Angajat','ref',{ref:'pro_employees'}),date('work_date','Data'),f('minutes','Minute lucrate','number'),f('task','Activitate'),f('cost_at_entry','Cost înregistrat','number')],columns:['work_date','minutes','task','cost_at_entry']},
 {id:'centers',label:'Centre de cost',table:'pro_cost_centers',manager:true,fields:[site,f('name','Denumire')],columns:['name','site_id']},
 {id:'estimates',label:'Articole de deviz',table:'pro_estimate_items',manager:true,fields:[site,f('center_id','Centru de cost','ref',{ref:'pro_cost_centers',optional:true}),f('description','Descriere'),f('unit','UM'),f('quantity','Cantitate','number'),f('unit_price','Preț unitar net','number')],columns:['description','unit','quantity','unit_price']},
 {id:'measurements',label:'Situații de lucrări',table:'pro_measurements',manager:true,fields:[site,f('item_id','Articol','ref',{ref:'pro_estimate_items',display:'description'}),date('measured_on','Data'),f('quantity','Cantitate','number'),f('mode','Tip','select',{values:['incremental','cumulative']}),f('sequence_no','Ordine în zi','number')],columns:['measured_on','quantity','mode','status']},
 {id:'contracts',label:'Contracte',table:'pro_contracts',manager:true,fields:[site,f('reference','Număr'),f('client_name','Client'),f('net_amount','Valoare netă','number'),f('currency','Monedă','select',{values:['RON','EUR','USD','GBP']}),f('signed_on','Data semnării','date',{optional:true})],columns:['reference','client_name','net_amount','currency','status']},
 {id:'finance',label:'Facturi și încasări',table:'pro_financial_entries',manager:true,fields:[site,f('kind','Tip','select',{values:['invoice','payment']}),f('amount','Valoare netă RON','number'),f('reference','Referință'),date('entry_date','Data')],columns:['entry_date','kind','reference','amount']},
 {id:'procurement',label:'Aprovizionare',table:'pro_material_requests',manager:true,fields:[site,f('description','Material'),f('quantity','Cantitate','number'),f('unit','UM'),date('requested_on','Data')],columns:['description','quantity','unit','status']},
 {id:'assets',label:'Echipamente',table:'pro_assets',manager:true,fields:[f('site_id','Șantier','ref',{ref:'sites',optional:true}),f('name','Echipament'),f('asset_code','Cod inventar')],columns:['name','asset_code','status']},
 {id:'maintenance',label:'Mentenanță',table:'pro_maintenance_jobs',manager:true,fields:[f('asset_id','Echipament','ref',{ref:'pro_assets'}),f('description','Intervenție'),date('due_on','Data scadentă'),f('cost','Cost estimat','number')],columns:['description','due_on','status','cost']},
 {id:'expenses',label:'Cheltuieli',table:'pro_expenses',manager:true,fields:[f('site_id','Șantier (opțional)','ref',{ref:'sites',optional:true}),f('center_id','Centru de cost','ref',{ref:'pro_cost_centers',optional:true}),f('category','Categorie','select',{values:['fuel','materials','labour','equipment','transport','other']}),f('description','Descriere'),f('net_amount','Valoare netă','number'),date('expense_date','Data')],columns:['expense_date','category','description','net_amount']}
];
export function recordFromForm(module,values,company){
 if(!company)throw Error('Selectează firma.');
 const record={company_id:company};
 for(const x of module.fields){
 const value=String(values[x.name]??'').trim();
 if(!value){if(x.optional)continue;throw Error('Completează '+x.label);}
 if(x.type==='number'&&(!/^\d+(?:\.\d+)?$/.test(value)||!Number.isFinite(Number(value))))throw Error('Valoare invalidă: '+x.label);
 if(x.type==='select'&&!x.values.includes(value))throw Error('Opțiune invalidă');
 record[x.name]=value;
 }
 if(module.id==='expenses'&&record.category==='fuel'&&(record.site_id||record.center_id))throw Error('Motorina este cheltuială generală: elimină șantierul și centrul de cost.');
 return record;
}
