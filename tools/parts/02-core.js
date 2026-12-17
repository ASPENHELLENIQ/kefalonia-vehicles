(() => {
'use strict';
/* ====================== βοηθητικά ====================== */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const isoOf=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>isoOf(new Date());
const addDays=(iso,n)=>{const d=new Date(iso+'T00:00:00');d.setDate(d.getDate()+n);return isoOf(d)};
const addMonths=(ym,n)=>{const [y,m]=ym.split('-').map(Number);const d=new Date(y,m-1+n,1);return `${d.getFullYear()}-${pad(d.getMonth()+1)}`};
const fmtD=iso=>{if(!iso||String(iso).length<10)return '—';const [y,m,d]=String(iso).slice(0,10).split('-');return `${d}/${m}/${y}`};
const fmtDL=iso=>iso?new Date(String(iso).slice(0,10)+'T00:00:00').toLocaleDateString('el-GR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'';
const fmtDT=ts=>ts?new Date(ts).toLocaleString('el-GR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const uid=()=>Math.random().toString(36).slice(2,10);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const num=v=>{const n=parseInt(v,10);return Number.isFinite(n)?n:0};
const clone=o=>JSON.parse(JSON.stringify(o));
const WD=['Δευ','Τρί','Τετ','Πέμ','Παρ','Σάβ','Κυρ'];
const MONTHS=['Ιανουάριος','Φεβρουάριος','Μάρτιος','Απρίλιος','Μάιος','Ιούνιος','Ιούλιος','Αύγουστος','Σεπτέμβριος','Οκτώβριος','Νοέμβριος','Δεκέμβριος'];
const wdIndex=iso=>(new Date(iso+'T00:00:00').getDay()+6)%7;
const I=(d,extra='')=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const ICON={check:I('<path d="m5 12 5 5L20 7"/>'),plus:I('<path d="M12 5v14M5 12h14"/>'),trash:I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
 arrowL:I('<path d="M15 6l-6 6 6 6"/>'),arrowR:I('<path d="m9 6 6 6-6 6"/>'),home:I('<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
 list:I('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),cal:I('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
 cog:I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
 out:I('<path d="M10 17l5-5-5-5M15 12H3M21 4v16"/>'),dl:I('<path d="M12 4v12m0 0 5-5m-5 5-5-5M4 20h16"/>'),copy:I('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>'),
 mail:I('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),send:I('<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>'),
 up:I('<path d="M12 16V4m0 0-5 5m5-5 5 5M4 20h16"/>'),file:I('<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),pen:I('<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),print:I('<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/>'),ext:I('<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>')};

/* ====================== σταθερές ====================== */
const STATUS={submitted:{l:'Υποβλήθηκε',c:'info'},approved:{l:'Εγκρίθηκε',c:'ok'},rejected:{l:'Απορρίφθηκε',c:'bad'},cancelled:{l:'Ακυρώθηκε',c:'muted'},completed:{l:'Ολοκληρώθηκε',c:'done'}};
const COUNTS=['submitted','approved','completed'];
const STAGES=[{k:'arrival',l:'Απολύμανση άφιξης',s:'Αρ. βεβαίωσης',short:'Απολ. άφιξης'},{k:'loading',l:'Φόρτωση ζώων',s:'',short:'Φόρτωση'},{k:'departure',l:'Απολύμανση & σφράγιση αναχώρησης',s:'Αρ. σφραγίδας',short:'Σφράγιση'}];
const ISLAND_PORTS=['Πόρος','Σάμη','Αργοστόλι','Πισαετός','Φισκάρδο','Πεσσάδα','Βαθύ','Ληξούρι'];
const LEV='Levante Ferries',ION='Ionion Pelagos';const XMAS=['2026-12-21','2026-12-22','2026-12-25','2027-01-01'];
const F=(id,from,to,dep,arr,days,dateFrom,dateTo,skip,operator,vessel)=>({id,from,to,dep,arr,days,dateFrom,dateTo,skipDates:skip||[],operator,vessel:vessel||''});
/* Δημοσιευμένα δρομολόγια (gtp.gr, Δεκέμβριος 2026) – ίδια με την εφαρμογή σταθμών */
const DEFAULT_FERRIES=[
 F('kp0815','Κυλλήνη','Πόρος','08:15','09:45',[1,2,3,4,5,6],'2026-12-01','2027-04-28',[...XMAS,'2026-12-26','2027-01-06','2027-03-15','2027-03-25'],LEV),
 F('kp0930s','Κυλλήνη','Πόρος','09:30','11:00',[7],'2026-12-27','2027-04-25',[],LEV),
 F('kp1630','Κυλλήνη','Πόρος','16:30','18:00',[1,2,3,4,5,6,7],'2026-12-01','2027-04-28',XMAS,LEV),
 F('kp2100','Κυλλήνη','Πόρος','21:00','22:30',[1,2,3,4,5,6,7],'2026-12-01','2027-04-28',XMAS,LEV),
 F('kp0815x','Κυλλήνη','Πόρος','08:15','09:45',[7],'2026-12-20','2026-12-20',[],LEV),
 F('kp1200x','Κυλλήνη','Πόρος','12:00','13:30',[7],'2026-12-20','2026-12-20',[],LEV),
 F('pk0545','Πόρος','Κυλλήνη','05:45','07:15',[1,2,3,4,5,6],'2026-12-01','2027-04-28',[...XMAS,'2026-12-26','2027-01-06','2027-03-15','2027-03-25'],LEV),
 F('pk0730s','Πόρος','Κυλλήνη','07:30','09:00',[7],'2026-12-27','2027-04-25',[],LEV),
 F('pk1415','Πόρος','Κυλλήνη','14:15','15:45',[1,2,3,4,5,6,7],'2026-12-01','2027-04-28',XMAS,LEV),
 F('pk1845','Πόρος','Κυλλήνη','18:45','20:15',[1,2,3,4,5,6,7],'2026-12-01','2027-04-28',XMAS,LEV),
 F('pk0545x','Πόρος','Κυλλήνη','05:45','07:15',[7],'2026-12-20','2026-12-20',[],LEV),
 F('pk1000x','Πόρος','Κυλλήνη','10:00','11:30',[7],'2026-12-20','2026-12-20',[],LEV),
 F('ps1300','Πάτρα','Σάμη','13:00','16:30',[1,2,3,4,5,6,7],'2026-12-01','2027-01-08',XMAS,LEV,'Ανδρέας Κάλβος'),
 F('sp0830','Σάμη','Πάτρα','08:30','12:00',[1,2,3,4,5,6,7],'2026-12-01','2027-01-08',XMAS,LEV,'Ανδρέας Κάλβος'),
 F('sp0445','Σάμη','Πάτρα','04:45','07:30',[1],'2026-12-01','2027-01-11',[],'Anek-Superfast'),
 F('as1330','Αστακός','Σάμη','13:30','15:50',[1,2,3,4,5,6],'2026-12-01','2027-01-30',['2026-12-22','2026-12-23','2026-12-25','2027-01-01','2027-01-07'],ION),
 F('as1830s','Αστακός','Σάμη','18:30','20:50',[7],'2026-12-01','2027-01-31',['2027-01-10'],ION),
 F('sa1000','Σάμη','Αστακός','10:00','12:20',[1,2,3,4,5,6],'2026-12-01','2027-01-30',['2026-12-22','2026-12-23','2026-12-25','2027-01-01','2027-01-07'],ION),
 F('sa1500s','Σάμη','Αστακός','15:00','17:20',[7],'2026-12-01','2027-01-31',['2027-01-10'],ION)];
function newFerryDraft(){return {from:'',to:'',dep:'',arr:'',d1:true,d2:true,d3:true,d4:true,d5:true,d6:true,d7:true,dateFrom:'',dateTo:'',operator:'',vessel:'',skipDates:''}}
const isIslandPort=p=>ISLAND_PORTS.some(x=>String(p||'').trim().startsWith(x));
const ferryKind=f=>isIslandPort(f.to)&&!isIslandPort(f.from)?'arrival':isIslandPort(f.from)&&!isIslandPort(f.to)?'departure':'other';
function ferryValidOn(f,iso){if(!iso)return true;if(f.dateFrom&&iso<f.dateFrom)return false;if(f.dateTo&&iso>f.dateTo)return false;if(Array.isArray(f.days)&&f.days.length&&!f.days.includes(wdIndex(iso)+1))return false;if(Array.isArray(f.skipDates)&&f.skipDates.includes(iso))return false;return true}
const ferryLabel=f=>`${f.from} ${f.dep} → ${f.to} ${f.arr}${f.operator?' · '+f.operator:''}${f.vessel?' ('+f.vessel+')':''}`;
const ferryDays=f=>{const d=Array.isArray(f.days)?f.days:[];if(d.length===7)return 'καθημερινά';return d.map(x=>WD[x-1]).join(', ')};
function ferriesFor(kind,iso){return (S.settings.ferries||[]).filter(f=>ferryKind(f)===kind&&ferryValidOn(f,iso)).sort((a,b)=>(a.from+a.dep).localeCompare(b.from+b.dep))}
const ferryById=id=>(S.settings.ferries||[]).find(f=>f.id===id);
const ferryOk=(id,iso)=>!id||id==='other'||(!!ferryById(id)&&ferryValidOn(ferryById(id),iso));
const DEFAULT_SETTINGS={orgUnit:'Π.Ε. Κεφαλληνίας & Ιθάκης · Δ/νση Αγροτικής Οικονομίας & Κτηνιατρικής',protocolEmail:'',ccEmails:'',defaultCapacity:6,minLeadDays:1,horizonDays:60,autoApprove:false,contactPhone:'',contactNote:'',logo:'',ferries:DEFAULT_FERRIES};
const LS_KEY='kef-vehicles-v1', LS_TRADER='kef-trader-v1', SS_SESSION='kef-admin-session';
const CFG=(typeof window.APP_CONFIG==='object'&&window.APP_CONFIG)||{};
const SB_ERR={MISSING_STAMP:'Λείπει η σφραγίδα του εμπόρου.',DECLARATION_REUSED:'Η ίδια υπεύθυνη δήλωση κτηνοτρόφου έχει ήδη χρησιμοποιηθεί σε άλλη αίτηση.',MISSING_SIGNATURE:'Λείπει η υπογραφή του εμπόρου.',MISSING_DECLARATION:'Λείπει η υπεύθυνη δήλωση κτηνοτρόφου για κάποιο όχημα.',BAD_STAMP:'Το αρχείο της σφραγίδας δεν είναι έγκυρο.',BAD_FILES:'Τα συνημμένα αρχεία δεν είναι έγκυρα.',CAPACITY_EXCEEDED:'Οι θέσεις για την ημέρα αυτή μόλις συμπληρώθηκαν. Επιλέξτε άλλη ημέρα ή λιγότερα οχήματα.',BAD_DATE:'Η ημερομηνία είναι εκτός της περιόδου δήλωσης.',BAD_AFM:'Ο ΑΦΜ δεν είναι έγκυρος.',BAD_EMAIL:'Το email δεν είναι έγκυρο.',BAD_TRADER:'Τα στοιχεία εμπόρου δεν είναι έγκυρα.',BAD_VEHICLES:'Τα στοιχεία οχημάτων δεν είναι έγκυρα.',BAD_CODE:'Σφάλμα κωδικού αίτησης. Δοκιμάστε ξανά.',RATE_LIMIT:'Πολλές υποβολές από τον ίδιο ΑΦΜ μέσα σε 24 ώρες. Επικοινωνήστε με την Υπηρεσία.',NOT_FOUND:'Δεν βρέθηκε αίτηση με αυτά τα στοιχεία.',NOT_CANCELLABLE:'Η αίτηση δεν μπορεί πλέον να ακυρωθεί.',PAST:'Η ημερομηνία άφιξης έχει παρέλθει.'};
function sbMessage(e){const m=String(e?.message||e?.error||e||'');for(const k in SB_ERR){if(m.includes(k))return SB_ERR[k]}if(/JWT|session|token/i.test(m))return 'Η σύνδεσή σας έληξε. Συνδεθείτε ξανά.';if(/Failed to fetch|NetworkError|network/i.test(m))return 'Δεν υπάρχει σύνδεση με τον διακομιστή. Ελέγξτε το δίκτυο και δοκιμάστε ξανά.';return 'Η ενέργεια απέτυχε: '+(m.slice(0,140)||'άγνωστο σφάλμα')}

/* ====================== κατάσταση ====================== */
const S={mode:'connecting',settings:clone(DEFAULT_SETTINGS),capacity:{},requests:{},admins:{},usage:{},adminData:false,loaded:{settings:false,capacity:false,requests:false,admins:false},slow:false,
 ui:{view:'new',step:1,form:null,errors:{},calMonth:'',submitted:null,notify:null,busy:false,statusQ:{code:'',afm:''},statusResult:null,statusMsg:null,
     admin:{tab:'overview',filter:{status:'all',q:'',from:'',to:''},calMonth:'',login:{u:'',p:''},setup:{u:'',name:'',p:'',p2:''},settingsDraft:null,ferryDraft:newFerryDraft(),adminDraft:{u:'',name:'',p:''},bulk:{from:'',to:'',cap:'',note:'',days:[1,1,1,1,1,1,1]},stageEdit:null,modal:null,msg:null}},
 session:null,clientId:uid(),files:{vehicles:{},signature:null,stamp:null}};
function resetFiles(){S.files={vehicles:{},signature:null,stamp:null}}
function newVehicle(prev,date){return {id:uid(),declaration:null,plate:'',trailer:false,trailerPlate:'',transporterCode:'',driverName:'',driverPhone:'',slaughterhouseCode:'',farmerName:'',farmCode:'',sheepGoats:'',lambsKids:'',arrFerryId:prev?.arrFerryId||'',arrRoute:prev?.arrRoute||'',arrTime:prev?.arrTime||'',depDate:prev?.depDate||date||'',depFerryId:prev?.depFerryId||'',depRoute:prev?.depRoute||'',depTime:prev?.depTime||''}}
function newForm(){let tr={name:'',afm:'',email:'',phone:''};try{const s=localStorage.getItem(LS_TRADER);if(s)tr={...tr,...JSON.parse(s)}}catch(e){}return {date:'',count:1,trader:tr,vehicles:[newVehicle()],consent:false}}
function applyFerry(v,side){const id=v[side+'FerryId'];if(id&&id!=='other'){const f=ferryById(id);if(f){const op=f.operator?' · '+f.operator:'';v[side+'Route']=side==='arr'?`${f.from} → ${f.to}${op} (αναχ. ${f.dep})`:`${f.from} → ${f.to}${op} (άφιξη ${f.arr})`;v[side+'Time']=side==='arr'?f.arr:f.dep}}else if(!id){v[side+'Route']='';v[side+'Time']=''}}
const plateLabel=v=>v.plate+(v.trailer&&v.trailerPlate?' + ρυμ. '+v.trailerPlate:'');
const getPath=(o,p)=>p.split('.').reduce((a,k)=>a?.[k],o);
function setPath(o,p,v){const ks=p.split('.');let t=o;for(let i=0;i<ks.length-1;i++){if(t[ks[i]]==null)t[ks[i]]={};t=t[ks[i]]}t[ks[ks.length-1]]=v}

/* ====================== χωρητικότητα ====================== */
const capDoc=d=>S.capacity[d];
function capFor(d){const c=capDoc(d);if(!c||c.capacity==null)return num(S.settings.defaultCapacity);return c.closed?0:num(c.capacity)}
function usedFor(d){if(S.mode==='supabase'&&!S.adminData)return num(S.usage[d]);let n=0;for(const r of Object.values(S.requests)){if(r.arrivalDate===d&&COUNTS.includes(r.status))n+=(r.vehicles||[]).length}return n}
const freeFor=d=>Math.max(0,capFor(d)-usedFor(d));
const minDate=()=>addDays(today(),Math.max(0,num(S.settings.minLeadDays)));
const maxDate=()=>addDays(today(),Math.max(1,num(S.settings.horizonDays)));
function dayState(d){if(d<minDate()||d>maxDate())return 'off';const c=capFor(d);if(c<=0)return 'closed';const f=freeFor(d);if(f<=0)return 'full';if(f<=Math.max(1,Math.ceil(c*.25)))return 'few';return 'free'}
function dayLabel(d){const st=dayState(d);if(st==='off')return '';if(st==='closed')return 'Κλειστό';if(st==='full')return 'Πλήρες';const f=freeFor(d);return f===1?'1 θέση':`${f} θέσεις`}

/* ====================== μετατροπές Supabase ====================== */
function rowToReq(r){if(!r)return null;return {code:r.code,createdAt:r.created_at,updatedAt:r.updated_at,status:r.status,arrivalDate:String(r.arrival_date).slice(0,10),trader:r.trader||{},vehicles:r.vehicles||[],totals:r.totals||{},history:r.history||[],adminNote:r.admin_note||'',rejectReason:r.reject_reason||'',protocolEmail:r.protocol_email||{status:'pending'},source:r.source||'web',demo:!!r.demo,files:r.files||{}}}
function reqToRow(q){return {code:q.code,status:q.status,arrival_date:q.arrivalDate,trader:q.trader,vehicles:q.vehicles,totals:q.totals||{},history:q.history||[],admin_note:q.adminNote||'',reject_reason:q.rejectReason||'',protocol_email:q.protocolEmail||{status:'pending'},source:q.source||'web',demo:!!q.demo,files:q.files||{}}}
function capRowToDoc(c){return {date:String(c.date).slice(0,10),capacity:c.capacity,closed:!!c.closed,note:c.note||'',updatedAt:c.updated_at,by:c.updated_by||''}}

/* ====================== αποθήκευση: κοινή βάση / Supabase / τοπικά ====================== */
const Store={
 db:null,sb:null,unsubs:[],pollT:null,
 async init(){
  if(CFG.supabaseUrl&&CFG.supabaseKey){try{await this.useSupabase();return}catch(e){console.error('supabase init',e);toast('Δεν ήταν δυνατή η σύνδεση με τη βάση. Λειτουργία επίδειξης.','bad')}}
  const hasClaude=!!(window.claude&&typeof window.claude.use==='function');
  if(!hasClaude){this.useLocal();return}
  const p=window.claude.use('db').catch(()=>null);
  const r=await Promise.race([p,sleep(9000).then(()=>'timeout')]);
  if(r&&r!=='timeout'){this.useDb(r)}else{this.useLocal();if(r==='timeout')p.then(d=>{if(d)this.useDb(d)})}
 },
 /* ---- τοπικά (μία συσκευή) ---- */
 useLocal(){
  S.mode='local';let data={};try{data=JSON.parse(localStorage.getItem(LS_KEY)||'{}')}catch(e){}
  S.settings={...clone(DEFAULT_SETTINGS),...(data.settings||{})};if(!Array.isArray(S.settings.ferries)||!S.settings.ferries.length)S.settings.ferries=clone(DEFAULT_FERRIES);
  S.capacity=data.capacity||{};S.requests=data.requests||{};S.admins=data.admins||{};
  for(const k in S.loaded)S.loaded[k]=true;S.adminData=true;onData();
 },
 persistLocal(){try{localStorage.setItem(LS_KEY,JSON.stringify({settings:S.settings,capacity:S.capacity,requests:S.requests,admins:S.admins}))}catch(e){toast('Η τοπική αποθήκευση απέτυχε.','bad')}},
 /* ---- κοινή βάση του Claude (artifact) ---- */
 useDb(db){
  this.db=db;S.mode='db';S.adminData=true;this.unsubs.forEach(u=>{try{u()}catch(e){}});this.unsubs=[];
  const slowT=setTimeout(()=>{if(Object.values(S.loaded).some(v=>!v)){S.slow=true;renderBanner()}},10000);
  const got=k=>{S.loaded[k]=true;if(Object.values(S.loaded).every(v=>v)){clearTimeout(slowT);S.slow=false}onData()};
  const onErr=k=>e=>{console.warn('db',k,e);S.loaded[k]=true;toast('Πρόβλημα σύνδεσης με τη βάση ('+(e?.code||'σφάλμα')+')','bad');onData()};
  this.unsubs.push(db.doc('settings/general').onSnapshot(s=>{const d=s.exists?s.data():null;S.settings={...clone(DEFAULT_SETTINGS),...(d||{})};if(!Array.isArray(S.settings.ferries)||!S.settings.ferries.length)S.settings.ferries=clone(DEFAULT_FERRIES);if(!s.metadata.fromCache||d)got('settings')},onErr('settings')));
  const coll=(name,key)=>this.unsubs.push(db.collection(name).onSnapshot(s=>{const m={};s.docs.forEach(d=>{if(d.exists)m[d.id]=d.data()});S[key]=m;if(!s.metadata.fromCache||s.size)got(key)},onErr(key)));
  coll('capacity','capacity');coll('requests','requests');coll('admins','admins');
  renderBanner();
 },
 /* ---- Supabase (παραγωγή) ---- */
 async useSupabase(){
  if(!window.supabase?.createClient){await new Promise((res,rej)=>{const s=document.createElement('script');s.src=CFG.supabaseScript||'vendor/supabase.js';s.onload=res;s.onerror=()=>rej(new Error('supabase.js'));document.head.appendChild(s)})}
  this.sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
  S.mode='supabase';S.adminData=false;renderBanner();
  await this.loadPublic();S.loaded.requests=true;
  try{const {data:{session}}=await this.sb.auth.getSession();if(session)await this.afterLogin(session)}catch(e){console.warn(e)}
  S.loaded.admins=true;onData();
  this.sb.auth.onAuthStateChange((ev)=>{if(ev==='SIGNED_OUT'){S.session=null;S.adminData=false;S.requests={};S.admins={};onData()}});
  this.subscribeSb();this.startPolling();
 },
 async loadPublic(){
  const sb=this.sb;const from=addDays(today(),-1),to=addDays(maxDate(),40);
  const [s,c,u]=await Promise.all([sb.rpc('public_settings'),sb.from('capacity').select('*').gte('date',from).lte('date',to),sb.rpc('get_usage',{p_from:from,p_to:to})]);
  if(s.error)throw s.error;if(c.error)throw c.error;if(u.error)throw u.error;
  S.settings={...clone(DEFAULT_SETTINGS),...(s.data||{})};if(!Array.isArray(S.settings.ferries)||!S.settings.ferries.length)S.settings.ferries=clone(DEFAULT_FERRIES);
  const cm={};(c.data||[]).forEach(r=>{const d=capRowToDoc(r);cm[d.date]=d});S.capacity=cm;
  const um={};(u.data||[]).forEach(r=>{um[String(r.date).slice(0,10)]=num(r.used)});S.usage=um;
  S.loaded.settings=true;S.loaded.capacity=true;onData();
 },
 async loadAdmin(){
  const sb=this.sb;const since=addDays(today(),-120);
  const [r,a,st]=await Promise.all([sb.from('requests').select('*').gte('arrival_date',since).order('arrival_date',{ascending:false}),sb.from('admin_profiles').select('*').order('created_at'),sb.from('settings').select('data').eq('id',1).maybeSingle()]);
  if(r.error)throw r.error;
  const m={};(r.data||[]).forEach(row=>{m[row.code]=rowToReq(row)});S.requests=m;
  const am={};(a.data||[]).forEach(p=>{am[p.user_id]={username:p.email,name:p.name,createdAt:p.created_at,userId:p.user_id}});S.admins=am;
  if(st.data?.data)S.settings={...clone(DEFAULT_SETTINGS),...st.data.data};
  S.adminData=true;S.loaded.requests=true;S.loaded.admins=true;onData();
 },
 async afterLogin(session){
  const {data:isAdm,error}=await this.sb.rpc('is_admin');
  if(error||!isAdm){await this.sb.auth.signOut();S.session=null;return false}
  let name=session.user.email;try{const {data:p}=await this.sb.from('admin_profiles').select('name').eq('user_id',session.user.id).maybeSingle();if(p?.name)name=p.name}catch(e){}
  S.session={u:session.user.email,name,uid:session.user.id,exp:Date.now()+12*3600e3};
  await this.loadAdmin();return true
 },
 subscribeSb(){
  try{const sb=this.sb;let t=null;const kick=()=>{clearTimeout(t);t=setTimeout(()=>this.refresh().catch(()=>{}),800)};
   sb.channel('kef-changes').on('postgres_changes',{event:'*',schema:'public',table:'requests'},kick).on('postgres_changes',{event:'*',schema:'public',table:'capacity'},kick).on('postgres_changes',{event:'*',schema:'public',table:'settings'},kick).subscribe()}catch(e){console.warn('realtime',e)}
 },
 startPolling(){clearInterval(this.pollT);this.pollT=setInterval(()=>{if(document.visibilityState==='visible')this.refresh().catch(()=>{})},60000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')this.refresh().catch(()=>{})})},
 async refresh(){if(S.mode!=='supabase')return;await this.loadPublic();if(S.session&&S.adminData)await this.loadAdmin()},
 /* ---- εγγραφές ---- */
 async write(coll,id,data){ /* data=null → διαγραφή */
  if(S.mode==='supabase')return this.writeSb(coll,id,data);
  if(S.mode==='db'&&this.db){try{const ref=this.db.doc(`${coll}/${id}`);if(data===null)await ref.delete();else await ref.set(clone(data))}catch(e){return dbErr(e)}}
  if(coll==='settings')S.settings={...clone(DEFAULT_SETTINGS),...data};
  else if(data===null)delete S[coll][id];else S[coll][id]=clone(data);
  if(S.mode!=='db')this.persistLocal();
  onData();return true
 },
 async writeSb(coll,id,data){
  const sb=this.sb;try{
   if(coll==='settings'){const {error}=await sb.from('settings').update({data,updated_by:adminName()}).eq('id',1);if(error)throw error;S.settings={...clone(DEFAULT_SETTINGS),...data}}
   else if(coll==='capacity'){if(data===null){const {error}=await sb.from('capacity').delete().eq('date',id);if(error)throw error;delete S.capacity[id]}else{const {error}=await sb.from('capacity').upsert({date:id,capacity:num(data.capacity),closed:!!data.closed,note:data.note||'',updated_by:adminName()});if(error)throw error;S.capacity[id]=clone(data)}}
   else if(coll==='requests'){if(data===null){const {error}=await sb.from('requests').delete().eq('code',id);if(error)throw error;delete S.requests[id]}else{const row=reqToRow(data);const exists=!!S.requests[id];if(exists){const {error}=await sb.from('requests').update(row).eq('code',id);if(error)throw error}else{const {error}=await sb.from('requests').insert(row);if(error)throw error}if(S.adminData)S.requests[id]=clone(data)}}
   else if(coll==='admins'){throw new Error('admins via function')}
  }catch(e){toast(sbMessage(e),'bad');console.warn(e);return false}
  onData();if(S.session&&S.adminData)this.loadAdmin().catch(()=>{});else this.loadPublic().catch(()=>{});return true
 },
 async freshUsage(date){
  if(S.mode==='supabase'){try{const {data}=await this.sb.rpc('get_usage',{p_from:date,p_to:date});return num(data?.[0]?.used)}catch(e){return usedFor(date)}}
  if(S.mode==='db'&&this.db){try{const qs=await this.db.collection('requests').where('arrivalDate','==',date).get();let n=0;qs.docs.forEach(d=>{if(d.exists&&COUNTS.includes(d.data().status))n+=(d.data().vehicles||[]).length});return n}catch(e){}}
  return usedFor(date)
 },
 async lock(date){
  if(S.mode!=='db'||!this.db)return true;
  for(let i=0;i<3;i++){try{const r=await this.db.doc('locks/'+date).acquire({holder:S.clientId,ttlMs:6000});if(r.acquired)return true}catch(e){return true}await sleep(900+Math.random()*600)}
  return false
 },
 /* ---- Supabase: αναζήτηση/ακύρωση εμπόρου, email, διαχειριστές ---- */
 async lookup(code,afm){const {data,error}=await this.sb.rpc('lookup_request',{p_code:code,p_afm:afm});if(error)throw error;return data?.[0]?rowToReq(data[0]):null},
 async cancelOwn(code,afm){const {data,error}=await this.sb.rpc('cancel_request',{p_code:code,p_afm:afm});if(error)throw error;return data?.[0]?rowToReq(data[0]):null},
 async notify(code){try{const {data,error}=await this.sb.functions.invoke('notify-request',{body:{code}});if(error){let d=null;try{d=await error.context?.json?.()}catch(e){}return {sent:false,reason:d?.reason||d?.error||'send_failed',detail:d?.detail||error.message}}return data||{sent:false,reason:'unknown'}}catch(e){return {sent:false,reason:'network',detail:String(e)}}},
 /* ---- υπεύθυνες δηλώσεις: έλεγχος στο gov.gr και υποβολή μέσω της συνάρτησης verify-request ---- */
 async checkDeclaration(file,expected){const fd=new FormData();fd.append('file',file,file.name||'dilosi.pdf');fd.append('expected',JSON.stringify(expected));const {data,error}=await this.sb.functions.invoke('verify-request',{body:fd});if(error){let d=null;try{d=await error.context?.json?.()}catch(e){}throw new Error(d?.error||error.message||'check')}if(!data||data.error)throw new Error(data?.error||'check');return data},
 async submitRequest(row){const {data,error}=await this.sb.functions.invoke('verify-request',{body:{action:'submit',request:row}});if(error){let d=null;try{d=await error.context?.json?.()}catch(e){}const e2=new Error(d?.error||error.message||'submit');e2.body=d;throw e2}if(!data||data.error){const e2=new Error(data?.error||'submit');e2.body=data;throw e2}return data},
 async recheck(code){const {data,error}=await this.sb.functions.invoke('verify-request',{body:{action:'recheck',code}});if(error){let d=null;try{d=await error.context?.json?.()}catch(e){}throw new Error(d?.error||error.message)}if(data?.error)throw new Error(data.error);return data},
 async adminFn(body){const {data,error}=await this.sb.functions.invoke('manage-admins',{body});if(error){let d=null;try{d=await error.context?.json?.()}catch(e){}throw new Error(d?.error||error.message)}if(data?.error)throw new Error(data.error);return data}
};
function dbErr(e){const c=e?.code||'';const msg=c==='invalid_argument'?'Δεν επιτρέπεται η εγγραφή: χρειάζεστε δικαίωμα συμμετοχής (Contributor) στη σελίδα ή τα δεδομένα δεν είναι έγκυρα.':c==='quota_exceeded'?'Η βάση δεδομένων γέμισε. Διαγράψτε παλιές αιτήσεις.':c==='resource_exhausted'?'Πολλές ενέργειες μαζί. Δοκιμάστε ξανά σε λίγο.':'Η αποθήκευση απέτυχε ('+(c||'σφάλμα')+'). Δοκιμάστε ξανά.';toast(msg,'bad');console.warn(e);return false}

/* ====================== ασφάλεια διαχειριστών (κοινή βάση / τοπικά) ====================== */
const b64=u8=>btoa(String.fromCharCode(...u8)), unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function hashPw(pw,saltB64){
 const enc=new TextEncoder();const salt=saltB64?unb64(saltB64):crypto.getRandomValues(new Uint8Array(16));
 if(crypto?.subtle?.importKey){const key=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:60000,hash:'SHA-256'},key,256);return {algo:'pbkdf2',salt:b64(salt),hash:b64(new Uint8Array(bits))}}
 let h=0xcbf29ce484222325n;const d=enc.encode(b64(salt)+'|'+pw);for(const b of d){h^=BigInt(b);h=(h*0x100000001b3n)&0xffffffffffffffffn}return {algo:'fnv',salt:b64(salt),hash:h.toString(16)}
}
function session(){if(S.session&&S.session.exp>Date.now())return S.session;if(S.mode==='supabase')return S.session;try{const s=JSON.parse(sessionStorage.getItem(SS_SESSION)||'null');if(s&&s.exp>Date.now()){S.session=s;return s}}catch(e){}return null}
function setSession(s){S.session=s;try{if(s)sessionStorage.setItem(SS_SESSION,JSON.stringify(s));else sessionStorage.removeItem(SS_SESSION)}catch(e){}}
const adminName=()=>session()?.name||session()?.u||'διαχειριστής';

/* ====================== κείμενα ====================== */
function vehicleTotal(v){return num(v.sheepGoats)+num(v.lambsKids)}
function reqTotals(vs){return vs.reduce((a,v)=>({vehicles:a.vehicles+1,sheepGoats:a.sheepGoats+num(v.sheepGoats),lambsKids:a.lambsKids+num(v.lambsKids),animals:a.animals+vehicleTotal(v)}),{vehicles:0,sheepGoats:0,lambsKids:0,animals:0})}
function protocolSubject(r){return `Δήλωση άφιξης οχήματος μεταφοράς ζώντων ζώων – ${r.code} – ${fmtD(r.arrivalDate)}`}
function protocolBody(r){
 const t=r.trader||{};const L=[];
 L.push('ΠΡΟΣ: Πρωτόκολλο Π.Ε. Κεφαλληνίας & Ιθάκης','ΘΕΜΑ: Δήλωση άφιξης οχήματος μεταφοράς ζώντων ζώων','');
 L.push(`Αριθμός αίτησης: ${r.code}`,`Κατάσταση: ${STATUS[r.status]?.l||r.status}`,`Ημερομηνία άφιξης στο νησί: ${fmtD(r.arrivalDate)} (${fmtDL(r.arrivalDate)})`,'');
 L.push('ΣΤΟΙΧΕΙΑ ΕΜΠΟΡΟΥ',`Επωνυμία: ${t.name||''}`,`ΑΦΜ: ${t.afm||''}`,`Email: ${t.email||''}`,`Τηλέφωνο: ${t.phone||''}`,'');
 L.push(`ΟΧΗΜΑΤΑ (${(r.vehicles||[]).length})`);
 (r.vehicles||[]).forEach((v,i)=>{L.push(`${i+1}. Αρ. κυκλοφορίας: ${v.plate||'—'}${v.trailer&&v.trailerPlate?' | Ρυμουλκούμενο: '+v.trailerPlate:''} | Κωδικός μεταφορέα: ${v.transporterCode||'—'}`,`   Οδηγός: ${v.driverName||'—'} (κιν. ${v.driverPhone||'—'})`,`   Κωδικός σφαγείου: ${v.slaughterhouseCode||'—'}`,`   Κτηνοτρόφος παραλαβής: ${v.farmerName||'—'} | Κωδικός εκτροφής: ${v.farmCode||'—'}`,`   Ζώα: πρόβατα/αίγες ${num(v.sheepGoats)}, αρνιά/ερίφια ${num(v.lambsKids)}, σύνολο ${vehicleTotal(v)}`,`   Άφιξη: ${v.arrRoute||'—'} ${v.arrTime||''}`.trimEnd(),`   Αναχώρηση: ${fmtD(v.depDate)} ${v.depRoute||'—'} ${v.depTime||''}`.trimEnd(),`   Υπεύθυνη δήλωση κτηνοτρόφου: ${v.declaration?((VERIFY_LABEL[v.declaration.verify?.status]||{}).l||'επισυνάπτεται')+(v.declaration.govCode?' (κωδ. gov.gr '+v.declaration.govCode+')':''):'—'}`)});
 const tt=r.totals&&r.totals.animals!=null?r.totals:reqTotals(r.vehicles||[]);
 const att=attachmentsOf(r);if(att.length)L.push('',`ΣΥΝΗΜΜΕΝΑ (${att.length}): `+att.map(a=>a.label).join(', '));
 L.push('',`ΣΥΝΟΛΟ ΖΩΩΝ: ${tt.animals} (πρόβατα/αίγες ${tt.sheepGoats}, αρνιά/ερίφια ${tt.lambsKids})`,'',`Υποβλήθηκε: ${fmtDT(r.createdAt)} μέσω της ηλεκτρονικής υπηρεσίας δήλωσης οχημάτων.`);
 return L.join('\n')
}
/* ---- αρχεία: υπεύθυνες δηλώσεις, υπογραφή, σφραγίδα ---- */
const FILE_TYPES={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const MAX_FILE=8*1024*1024, MAX_FILE_DEMO=900*1024;
const fmtSize=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
const readAsDataURL=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(b)});
const dataURLtoBlob=d=>{const [h,b]=d.split(',');const mime=(h.match(/data:([^;]+)/)||[])[1]||'application/octet-stream';const bin=atob(b);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:mime})};
function loadImage(src){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>rej(new Error('img'));im.src=src})}
async function shrinkImage(file,max=1600,q=.85){const url=URL.createObjectURL(file);try{const im=await loadImage(url);const k=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight));const w=Math.max(1,Math.round(im.naturalWidth*k)),h=Math.max(1,Math.round(im.naturalHeight*k));const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(im,0,0,w,h);const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(!blob)throw new Error('canvas');return blob}finally{URL.revokeObjectURL(url)}}
/* Προετοιμασία αρχείου: εικόνες → JPEG έως 1600px, PDF ως έχει. Επιστρέφει {blob,name,type,ext,size,data?} */
async function prepareFile(file,opts={}){
 let blob=file,type=file.type||'';const isImg=type.startsWith('image/')||/\.(heic|heif|jpe?g|png|webp|gif|bmp)$/i.test(file.name);
 if(opts.pdfOnly&&(isImg||!(type==='application/pdf'||/\.pdf$/i.test(file.name))))throw new Error('Δεκτό μόνο το αρχείο PDF της υπεύθυνης δήλωσης από το gov.gr (όχι φωτογραφία).');
 if(isImg){try{blob=await shrinkImage(file,opts.max||1600);type='image/jpeg'}catch(e){if(!FILE_TYPES[type])throw new Error('Η εικόνα δεν μπόρεσε να διαβαστεί. Δοκιμάστε φωτογραφία JPG ή PNG.')}}
 else if(type!=='application/pdf'&&!/\.pdf$/i.test(file.name))throw new Error('Δεκτά αρχεία: PDF ή φωτογραφία (JPG, PNG).');
 else type='application/pdf';
 const limit=S.mode==='supabase'?MAX_FILE:MAX_FILE_DEMO;
 if(blob.size>limit)throw new Error(`Το αρχείο είναι ${fmtSize(blob.size)}. Μέγιστο ${fmtSize(limit)}${S.mode!=='supabase'?' στη δοκιμαστική έκδοση':''}.`);
 const out={blob,name:file.name,type,ext:FILE_TYPES[type],size:blob.size};
 if(S.mode!=='supabase')out.data=await readAsDataURL(blob);
 return out
}
function attachmentsOf(r){const out=[];(r.vehicles||[]).forEach((v,i)=>{if(v.declaration&&(v.declaration.path||v.declaration.data))out.push({kind:'declaration',idx:i,label:`Υπεύθυνη δήλωση κτηνοτρόφου – όχημα ${i+1} (${v.plate||''})`,...v.declaration})});const f=r.files||{};if(f.signature&&(f.signature.path||f.signature.data))out.push({kind:'signature',label:'Υπογραφή εμπόρου',...f.signature});if(f.stamp&&(f.stamp.path||f.stamp.data))out.push({kind:'stamp',label:'Σφραγίδα εμπόρου',...f.stamp});return out}
/* Προτεινόμενο κείμενο υπεύθυνης δήλωσης κτηνοτρόφου (gov.gr) */
function declarationText(f,v){const t=f.trader||{};const n=`${num(v.sheepGoats)} πρόβατα/αίγες και ${num(v.lambsKids)} αρνιά/ερίφια (σύνολο ${vehicleTotal(v)})`;
 return `Δηλώνω υπεύθυνα ότι θα παραδώσω στον έμπορο ζώων «${t.name||'…'}» (ΑΦΜ ${t.afm||'…'}), από την εκτροφή μου με κωδικό ${v.farmCode||'…'}, τα παρακάτω ζώα: ${n}, για μεταφορά με το όχημα με αριθμό κυκλοφορίας ${v.plate||'…'}${v.trailer&&v.trailerPlate?' (ρυμουλκούμενο '+v.trailerPlate+')':''} και παράδοση στο σφαγείο με κωδικό ${v.slaughterhouseCode||'…'}, στις ${fmtD(f.date)}. Τα ζώα προέρχονται από την εκτροφή μου και θα συνοδεύονται από τα προβλεπόμενα κτηνιατρικά έγγραφα.`}
function expectedFor(f,v){return {traderAfm:String(f.trader?.afm||'').trim(),traderName:String(f.trader?.name||'').trim(),farmerName:String(v.farmerName||'').trim(),farmCode:String(v.farmCode||'').trim(),plate:String(v.plate||'').trim(),sheepGoats:num(v.sheepGoats),lambsKids:num(v.lambsKids),date:f.date||''}}
const VERIFY_LABEL={verified:{l:'Επαληθεύτηκε στο gov.gr',c:'ok'},partial:{l:'Επαληθεύτηκε στο gov.gr · με παρατηρήσεις',c:'warn'},unverified:{l:'Δεν επαληθεύτηκε ακόμη',c:'warn'},failed:{l:'Δεν έγινε δεκτή',c:'bad'}};
const MATCH_LABEL={afm:'ΑΦΜ εμπόρου',traderName:'επωνυμία εμπόρου',farmer:'κτηνοτρόφος',farmCode:'κωδικός εκτροφής',plate:'πινακίδα',animals:'αριθμός ζώων',date:'ημερομηνία'};
const GOV_YD_URL='https://www.gov.gr/ipiresies/polites-kai-kathemerinoteta/psephiaka-eggrapha-gov-gr/ekdose-upeuthunes-deloses';
function mailtoLink(r){const s=S.settings;const q=[];if(s.ccEmails)q.push('cc='+encodeURIComponent(s.ccEmails));q.push('subject='+encodeURIComponent(protocolSubject(r)));q.push('body='+encodeURIComponent(protocolBody(r)));return `mailto:${encodeURIComponent(s.protocolEmail||'')}?${q.join('&')}`}

/* ====================== επικύρωση ====================== */
function validAFM(a){if(!/^\d{9}$/.test(a)||a==='000000000')return false;let sum=0;for(let i=0;i<8;i++)sum+=parseInt(a[i],10)*Math.pow(2,8-i);return (sum%11)%10===parseInt(a[8],10)}
const validEmail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const validPhone=p=>/^\+?[\d\s()-]{10,16}$/.test(p)&&(p.replace(/\D/g,'').length>=10);
function validateStep(step){
 const f=S.ui.form,E={};
 if(step===1){if(!f.date)E['date']='Επιλέξτε ημερομηνία άφιξης.';else if(dayState(f.date)==='off')E['date']='Η ημερομηνία είναι εκτός της περιόδου δήλωσης.';else if(freeFor(f.date)<=0)E['date']='Δεν υπάρχουν διαθέσιμες θέσεις την ημέρα αυτή.';else if(f.count>freeFor(f.date))E['count']=`Διαθέσιμες θέσεις: ${freeFor(f.date)}.`}
 if(step===2){const t=f.trader;if(!t.name.trim())E['form.trader.name']='Συμπληρώστε την επωνυμία.';if(!validAFM(t.afm.trim()))E['form.trader.afm']='Ο ΑΦΜ πρέπει να έχει 9 ψηφία και να είναι έγκυρος.';if(!validEmail(t.email.trim()))E['form.trader.email']='Συμπληρώστε έγκυρο email.';if(!validPhone(t.phone.trim()))E['form.trader.phone']='Συμπληρώστε έγκυρο τηλέφωνο (10 ψηφία).'}
 if(step===3){f.vehicles.forEach((v,i)=>{const p=`form.vehicles.${i}.`;if(!v.plate.trim())E[p+'plate']='Υποχρεωτικό.';const dcl=S.files.vehicles[v.id];if(!dcl)E[p+'declaration']='Ανεβάστε την υπεύθυνη δήλωση του κτηνοτρόφου (το PDF από το gov.gr).';else if(dcl.check&&dcl.check.ok===false)E[p+'declaration']='Η υπεύθυνη δήλωση δεν έγινε δεκτή: '+(dcl.check.problems||[]).join(' ');else if(dcl.checking)E[p+'declaration']='Περιμένετε να ολοκληρωθεί ο έλεγχος της δήλωσης.';if(v.trailer&&!String(v.trailerPlate||'').trim())E[p+'trailerPlate']='Πινακίδα ρυμουλκούμενου.';if(!v.transporterCode.trim())E[p+'transporterCode']='Υποχρεωτικό.';if(!v.driverName.trim())E[p+'driverName']='Υποχρεωτικό.';if(!validPhone(v.driverPhone.trim()))E[p+'driverPhone']='Έγκυρο κινητό (10 ψηφία).';if(!v.slaughterhouseCode.trim())E[p+'slaughterhouseCode']='Υποχρεωτικό.';if(!v.farmerName.trim())E[p+'farmerName']='Υποχρεωτικό.';if(!v.farmCode.trim())E[p+'farmCode']='Υποχρεωτικό.';if(vehicleTotal(v)<=0)E[p+'sheepGoats']='Δηλώστε τουλάχιστον ένα ζώο.';if(!v.arrFerryId)E[p+'arrFerryId']='Επιλέξτε δρομολόγιο.';else if(v.arrFerryId==='other'){if(!String(v.arrRoute||'').trim())E[p+'arrRoute']='Περιγράψτε το δρομολόγιο.';if(!v.arrTime)E[p+'arrTime']='Ώρα.'}else if(!ferryOk(v.arrFerryId,f.date))E[p+'arrFerryId']='Το δρομολόγιο δεν εκτελείται την ημέρα αυτή.';if(!v.depDate)E[p+'depDate']='Ημερομηνία.';else if(v.depDate<f.date)E[p+'depDate']='Πριν την άφιξη.';if(!v.depFerryId)E[p+'depFerryId']='Επιλέξτε δρομολόγιο.';else if(v.depFerryId==='other'){if(!String(v.depRoute||'').trim())E[p+'depRoute']='Περιγράψτε το δρομολόγιο.';if(!v.depTime)E[p+'depTime']='Ώρα.'}else if(v.depDate&&!ferryOk(v.depFerryId,v.depDate))E[p+'depFerryId']='Το δρομολόγιο δεν εκτελείται την ημέρα αυτή.'});if(f.vehicles.length>freeFor(f.date))E['_veh']=`Διαθέσιμες θέσεις για ${fmtD(f.date)}: ${freeFor(f.date)}. Αφαιρέστε οχήματα ή αλλάξτε ημερομηνία.`}
 if(step===4){if(!S.files.signature)E['signature']='Υπογράψτε μέσα στο πλαίσιο.';if(!S.files.stamp)E['stamp']='Ανεβάστε εικόνα της σφραγίδας σας (καρτέλα «Σφραγίδα»).';if(!f.consent)E['consent']='Απαιτείται η επιβεβαίωση.'}
 S.ui.errors=E;return Object.keys(E).length===0
}
