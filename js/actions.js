'use strict';
/* ====================== ενέργειες ====================== */
async function updateRequest(code,fn,action,note){
 const r=S.requests[code];if(!r)return false;const n=clone(r);fn(n);n.updatedAt=new Date().toISOString();
 if(action)(n.history=n.history||[]).push({at:n.updatedAt,by:adminName(),action,note:note||''});
 return Store.write('requests',code,n)
}
function csvOf(list){
 const H=['Κωδικός','Κατάσταση','Ημερομηνία άφιξης','Επωνυμία','ΑΦΜ','Email','Τηλέφωνο','Α/Α οχήματος','Αρ. κυκλοφορίας','Ρυμουλκούμενο','Κωδ. μεταφορέα','Οδηγός','Κινητό οδηγού','Κωδ. σφαγείου','Κτηνοτρόφος','Κωδ. εκτροφής','Πρόβατα/Αίγες','Αρνιά/Ερίφια','Σύνολο ζώων','Δρομολόγιο άφιξης','Ώρα άφιξης','Ημ. αναχώρησης','Δρομολόγιο αναχώρησης','Ώρα αναχώρησης','Υπεύθυνη δήλωση','Επαλήθευση ΥΔ','Κωδ. gov.gr','Υπογραφή','Σφραγίδα','Απολύμανση άφιξης','Βεβαίωση','Φόρτωση','Σφράγιση','Σφραγίδα','Υποβολή','Πρωτόκολλο'];
 const q=v=>{const s=String(v??'');return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
 const rows=[H];for(const r of list)(r.vehicles||[]).forEach((v,i)=>{const g=v.stages||{};rows.push([r.code,STATUS[r.status]?.l,fmtD(r.arrivalDate),r.trader.name,r.trader.afm,r.trader.email,r.trader.phone,i+1,v.plate,v.trailer?v.trailerPlate:'',v.transporterCode,v.driverName,v.driverPhone,v.slaughterhouseCode,v.farmerName,v.farmCode,num(v.sheepGoats),num(v.lambsKids),vehicleTotal(v),v.arrRoute,v.arrTime,fmtD(v.depDate),v.depRoute,v.depTime,v.declaration?(v.declaration.name||'ναι'):'όχι',v.declaration?.verify?(VERIFY_LABEL[v.declaration.verify.status]?.l||v.declaration.verify.status):'',v.declaration?.govCode||'',r.files?.signature?'ναι':'όχι',r.files?.stamp?'ναι':'όχι',g.arrival?.done?fmtDT(g.arrival.at):'',g.arrival?.ref||'',g.loading?.done?fmtDT(g.loading.at):'',g.departure?.done?fmtDT(g.departure.at):'',g.departure?.ref||'',fmtDT(r.createdAt),r.protocolEmail?.status==='sent'?'ναι':'όχι'])});
 return '\ufeff'+rows.map(r=>r.map(q).join(';')).join('\r\n')
}
async function saveFile(name,text,mime){
 if(window.claude?.use){
  try{const dl=await Promise.race([window.claude.use('downloads'),sleep(4000).then(()=>null)]);
   if(dl){await dl.save({filename:name,data:text});toast('Το αρχείο αποθηκεύτηκε.','ok');return}}
  catch(e){console.warn(e);if(e?.code==='declined'){toast('Η λήψη ακυρώθηκε.');return}if(e?.code==='rate_limited'){toast('Περιμένετε λίγο και δοκιμάστε ξανά.','bad');return}}
  openModal({type:'text',title:name,text,note:'Η λήψη αρχείων δεν είναι διαθέσιμη σε αυτή την προβολή. Αντιγράψτε το κείμενο και επικολλήστε το στο Excel.'});return}
 try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:mime}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast('Λήψη αρχείου…','ok');return}catch(e){}
 openModal({type:'text',title:name,text})
}
async function copyText(t){try{await navigator.clipboard.writeText(t);toast('Αντιγράφηκε.','ok')}catch(e){openModal({type:'text',title:'Αντιγραφή',text:t})}}
function dayProgramText(date){const vs=vehiclesOn(date);const L=[`ΠΡΟΓΡΑΜΜΑ ΟΧΗΜΑΤΩΝ ΖΩΝΤΩΝ ΖΩΩΝ · ${fmtDL(date)}`,`Θέσεις: ${usedFor(date)}/${capFor(date)}`,''];vs.forEach((x,i)=>{const {r,v}=x;L.push(`${i+1}. ${v.plate} · άφιξη ${v.arrRoute} ${v.arrTime} · ${r.trader.name} (${r.code})`,`   Οδηγός ${v.driverName} ${v.driverPhone} · ${vehicleTotal(v)} ζώα · εκτροφή ${v.farmCode} · σφαγείο ${v.slaughterhouseCode} · αναχ. ${fmtD(v.depDate)} ${v.depRoute} ${v.depTime}`)});if(!vs.length)L.push('Κανένα δηλωμένο όχημα.');return L.join('\n')}
async function makeDemo(){
 const names=['Δοκιμή Εμπορία Ζώων Α.Ε.','Δοκιμή Κτηνοτροφικά Β','Δοκιμή Μεταφορές Γ','Δοκιμή Έμπορος Δ'];const drivers=['Δοκιμαστικός Οδηγός Α','Δοκιμαστικός Οδηγός Β','Δοκιμαστικός Οδηγός Γ'];const farmers=['Δοκιμή Κτηνοτρόφος 1','Δοκιμή Κτηνοτρόφος 2','Δοκιμή Κτηνοτρόφος 3'];
 if(!(S.settings.ferries||[]).length){toast('Ορίστε πρώτα δρομολόγια.','bad');return}
 const pick=a=>a[Math.floor(Math.random()*a.length)];const ri=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
 S.ui.busy=true;renderAdmin();let made=0;
 for(let k=0;k<8;k++){const date=addDays(today(),ri(0,9));if(freeFor(date)<=0)continue;const n=Math.min(freeFor(date),ri(1,2));const vehicles=[];for(let i=0;i<n;i++){const sg=ri(40,220),lk=ri(0,120);const dd=addDays(date,ri(0,1));const fa=pick(ferriesFor('arrival',date).length?ferriesFor('arrival',date):[null]),fdp=pick(ferriesFor('departure',dd).length?ferriesFor('departure',dd):[null]);const tr=Math.random()<.3;vehicles.push({id:uid(),plate:`ΚΕΖ ${ri(1000,9999)}`,trailer:tr,trailerPlate:tr?`ΡΥΜ ${ri(100,999)}`:'',transporterCode:`EL${ri(100000,999999)}`,driverName:pick(drivers),driverPhone:`69${ri(10000000,99999999)}`,slaughterhouseCode:`S-${ri(100,999)}`,farmerName:pick(farmers),farmCode:`EL${ri(1000000,9999999)}`,sheepGoats:sg,lambsKids:lk,total:sg+lk,arrFerryId:fa?fa.id:'other',arrRoute:fa?ferryLabel(fa):'Κυλλήνη → Πόρος (άλλο)',arrTime:fa?fa.arr:'09:45',depDate:dd,depFerryId:fdp?fdp.id:'other',depRoute:fdp?ferryLabel(fdp):'Πόρος → Κυλλήνη (άλλο)',depTime:fdp?fdp.dep:'14:15',stages:{arrival:{done:false,at:'',ref:'',by:''},loading:{done:false,at:'',ref:'',by:''},departure:{done:false,at:'',ref:'',by:''}}})}
  const now=new Date(Date.now()-ri(1,72)*3600e3).toISOString();const code=makeCode(date);const status=pick(['submitted','submitted','approved','approved','rejected']);
  const req={code,createdAt:now,updatedAt:now,status,arrivalDate:date,trader:{name:pick(names),afm:'000000000'.replace(/0/g,()=>ri(0,9)),email:'demo@example.gr',phone:`2671${ri(10000,99999)}`.padEnd(10,'0')},vehicles,totals:reqTotals(vehicles),history:[{at:now,by:'έμπορος',action:'Υποβολή αίτησης',note:'δοκιμαστική'}],adminNote:'',rejectReason:status==='rejected'?'Δοκιμαστική απόρριψη':'',protocolEmail:{status:pick(['pending','sent']),sentAt:'',by:''},source:'demo',demo:true};
  if(await Store.write('requests',code,req))made++;await sleep(150)}
 S.ui.busy=false;renderAdmin();toast(`Προστέθηκαν ${made} δοκιμαστικές αιτήσεις.`,'ok')
}
const A={
 nav(el){S.ui.view=el.dataset.view;if(S.ui.view==='admin')S.ui.admin.msg=null;if(S.ui.view==='new'&&S.ui.submitted){S.ui.submitted=null;S.ui.notify=null;S.ui.form=newForm();S.ui.step=1;S.ui.errors={};S.ui.sigTab='sign';resetFiles()}render();window.scrollTo({top:0})},
 pickDate(el){const d=el.dataset.date;if(el.getAttribute('aria-disabled')==='true')return;const f=S.ui.form;f.date=d;if(f.count>freeFor(d))f.count=Math.max(1,freeFor(d));f.vehicles.forEach(v=>{if(!v.depDate||v.depDate<d)v.depDate=d});S.ui.calMonth=d.slice(0,7);S.ui.errors={};if(S.ui.step!==1)S.ui.step=1;renderNew()},
 calPrev(){S.ui.calMonth=addMonths(S.ui.calMonth,-1);renderCalInto()},calNext(){S.ui.calMonth=addMonths(S.ui.calMonth,1);renderCalInto()},
 countDec(){const f=S.ui.form;if(f.count>1)f.count--;renderNew()},countInc(){const f=S.ui.form;if(!f.date||f.count<freeFor(f.date))f.count++;renderNew()},
 next(){const st=S.ui.step;if(!validateStep(st)){renderNew();const bad=$('#wizard .invalid input,#wizard .invalid select');if(bad)bad.focus();return}
  if(st===1){const f=S.ui.form;while(f.vehicles.length<f.count)f.vehicles.push(newVehicle(f.vehicles[f.vehicles.length-1],f.date));while(f.vehicles.length>f.count)f.vehicles.pop()}
  if(st===3){S.ui.form.count=S.ui.form.vehicles.length}
  S.ui.step=Math.min(4,st+1);S.ui.errors={};renderNew();window.scrollTo({top:0,behavior:'smooth'});
  if(st===2&&S.mode==='supabase'){const d=S.ui.form.date;Store.freshUsage(d).then(u=>{if(S.usage[d]!==u){S.usage[d]=u;if(S.ui.step===3&&S.ui.view==='new')renderNew()}}).catch(()=>{})}},
 back(){S.ui.step=Math.max(1,S.ui.step-1);S.ui.errors={};renderNew();window.scrollTo({top:0,behavior:'smooth'})},
 addVehicle(){const f=S.ui.form;if(f.vehicles.length>=freeFor(f.date)){toast(`Δεν υπάρχουν άλλες διαθέσιμες θέσεις για ${fmtD(f.date)}.`,'bad');return}f.vehicles.push(newVehicle(f.vehicles[f.vehicles.length-1],f.date));f.count=f.vehicles.length;renderNew();const el=$('#veh_'+(f.vehicles.length-1));if(el)el.scrollIntoView({behavior:'smooth',block:'start'})},
 removeVehicle(el){const f=S.ui.form;const i=num(el.dataset.idx);if(f.vehicles.length>1){f.vehicles.splice(i,1);f.count=f.vehicles.length;S.ui.errors={};renderNew()}},
 submit(){submitRequest()},
 copyCode(el){copyText(el.dataset.code)},
 goStatus(el){S.ui.statusQ={code:el.dataset.code,afm:el.dataset.afm};S.ui.view='status';render();lookupStatus(false);window.scrollTo({top:0})},
 newRequest(){S.ui.submitted=null;S.ui.notify=null;S.ui.form=newForm();S.ui.step=1;S.ui.errors={};S.ui.sigTab='sign';resetFiles();renderNew();window.scrollTo({top:0})},
 lookup(){lookupStatus(false)},
 async cancelOwn(el){const ok=await confirmDlg('Να ακυρωθεί η αίτηση; Οι θέσεις θα ελευθερωθούν.',{ok:'Ακύρωση αίτησης',danger:true});if(!ok)return;
  if(S.mode==='supabase'){try{const r=await Store.cancelOwn(el.dataset.code,el.dataset.afm);S.ui.statusResult=r;toast('Η αίτηση ακυρώθηκε.','ok');renderStatus();Store.loadPublic().catch(()=>{})}catch(e){toast(sbMessage(e),'bad')}return}
  const r=S.requests[el.dataset.code];if(!r)return;const n=clone(r);n.status='cancelled';n.updatedAt=new Date().toISOString();(n.history=n.history||[]).push({at:n.updatedAt,by:'έμπορος',action:'Ακύρωση από τον έμπορο',note:''});if(await Store.write('requests',n.code,n)){toast('Η αίτηση ακυρώθηκε.','ok');lookupStatus(true)}},
 /* --- διαχείριση --- */
 async login(el,e){e?.preventDefault();const l=S.ui.admin.login;S.ui.busy=true;renderAdmin();
  if(S.mode==='supabase'){try{const {data,error}=await Store.sb.auth.signInWithPassword({email:l.u.trim(),password:l.p});if(error)throw error;const ok=await Store.afterLogin(data.session);S.ui.busy=false;if(ok){S.ui.admin.login={u:'',p:''};S.ui.admin.msg=null;toast('Καλώς ήρθατε, '+(S.session.name||S.session.u)+'.','ok')}else{S.ui.admin.msg={c:'bad',t:'Ο λογαριασμός δεν έχει δικαιώματα διαχειριστή.'}}}
   catch(err){S.ui.busy=false;S.ui.admin.msg={c:'bad',t:/Invalid login/i.test(err?.message||'')?'Λάθος email ή κωδικός.':sbMessage(err)};S.ui.admin.login.p=''}renderAdmin();return}
  const a=S.admins[l.u.trim()];let ok=false;if(a){try{const h=await hashPw(l.p,a.salt);ok=h.hash===a.hash&&h.algo===a.algo}catch(err){}}
  S.ui.busy=false;if(ok){setSession({u:a.username,name:a.name,exp:Date.now()+12*3600e3});S.ui.admin.login={u:'',p:''};S.ui.admin.msg=null;toast('Καλώς ήρθατε, '+(a.name||a.username)+'.','ok')}else{S.ui.admin.msg={c:'bad',t:'Λάθος όνομα χρήστη ή κωδικός.'};S.ui.admin.login.p=''}renderAdmin()},
 async logout(){if(S.mode==='supabase'){try{await Store.sb.auth.signOut()}catch(e){}S.session=null;S.adminData=false;S.requests={};S.admins={}}else setSession(null);S.ui.admin.tab='overview';S.ui.admin.settingsDraft=null;S.ui.admin.modal=null;$('#modalRoot').innerHTML='';renderAdmin()},
 async setupAdmin(){const d=S.ui.admin.setup;const u=d.u.trim();if(!/^[a-zA-Z0-9._-]{3,30}$/.test(u)){S.ui.admin.msg={c:'bad',t:'Το όνομα χρήστη πρέπει να έχει 3–30 λατινικούς χαρακτήρες, αριθμούς, τελεία ή παύλα.'};renderAdmin();return}if(d.p.length<8){S.ui.admin.msg={c:'bad',t:'Ο κωδικός πρέπει να έχει τουλάχιστον 8 χαρακτήρες.'};renderAdmin();return}if(d.p!==d.p2){S.ui.admin.msg={c:'bad',t:'Οι κωδικοί δεν ταιριάζουν.'};renderAdmin();return}
  S.ui.busy=true;renderAdmin();const h=await hashPw(d.p);const a={username:u,name:d.name.trim()||u,...h,createdAt:new Date().toISOString()};const ok=await Store.write('admins',u,a);S.ui.busy=false;
  if(ok){setSession({u,name:a.name,exp:Date.now()+12*3600e3});S.ui.admin.setup={u:'',name:'',p:'',p2:''};S.ui.admin.msg=null;toast('Ο λογαριασμός δημιουργήθηκε.','ok')}renderAdmin()},
 adminTab(el){S.ui.admin.tab=el.dataset.tab;S.ui.admin.stageEdit=null;if(el.dataset.tab==='settings')S.ui.admin.settingsDraft=clone(S.settings);renderAdmin();window.scrollTo({top:0})},
 openReq(el,e){e?.stopPropagation();S.ui.admin.stageEdit=null;const code=el.dataset.code;openModal({type:'request',code});loadFileUrls(code)},
 closeModal(){const m=S.ui.admin.modal;if(m?.type==='confirm')m.resolve(false);closeModal()},
 overlay(el,e){if(e.target===el)A.closeModal()},
 confirmYes(){const m=S.ui.admin.modal;if(m?.resolve)m.resolve(m.input?(m.value||''):true);closeModal()},confirmNo(){A.closeModal()},
 filterStatus(el){S.ui.admin.filter.status=el.dataset.status;renderAdmin()},
 async approve(el){if(await updateRequest(el.dataset.code,r=>{r.status='approved';r.rejectReason=''},'Έγκριση'))toast('Η αίτηση εγκρίθηκε.','ok')},
 async reject(el){const reason=await confirmDlg('Απόρριψη της αίτησης; Ο έμπορος θα δει την αιτιολογία.',{ok:'Απόρριψη',danger:true,input:'Αιτιολογία'});if(reason===false)return;if(await updateRequest(el.dataset.code,r=>{r.status='rejected';r.rejectReason=reason||''},'Απόρριψη',reason))toast('Η αίτηση απορρίφθηκε.','ok');openModal({type:'request',code:el.dataset.code})},
 async cancelReq(el){const ok=await confirmDlg('Ακύρωση της αίτησης; Οι θέσεις ελευθερώνονται.',{ok:'Ακύρωση αίτησης',danger:true});if(ok)await updateRequest(el.dataset.code,r=>{r.status='cancelled'},'Ακύρωση από την Υπηρεσία');openModal({type:'request',code:el.dataset.code})},
 async complete(el){if(await updateRequest(el.dataset.code,r=>{r.status='completed'},'Ολοκλήρωση'))toast('Η αίτηση ολοκληρώθηκε.','ok')},
 async reopen(el){await updateRequest(el.dataset.code,r=>{r.status='submitted';r.rejectReason=''},'Επαναφορά σε εκκρεμή')},
 async saveNote(el){const m=S.ui.admin.modal;if(await updateRequest(el.dataset.code,r=>{r.adminNote=(m?.note??r.adminNote??'').trim()},'Σημείωση'))toast('Η σημείωση αποθηκεύτηκε.','ok')},
 async markSent(el){if(await updateRequest(el.dataset.code,r=>{r.protocolEmail={status:'sent',sentAt:new Date().toISOString(),by:adminName()}},'Διαβίβαση στο πρωτόκολλο'))toast('Σημειώθηκε ως σταλμένο.','ok')},
 async sendMail(el){S.ui.busy=true;renderModal();const res=await Store.notify(el.dataset.code);S.ui.busy=false;if(res.sent)toast('Το email στάλθηκε στο πρωτόκολλο.','ok');else toast(res.reason==='no_mail_config'?'Η αυτόματη αποστολή δεν έχει ρυθμιστεί (RESEND_API_KEY / MAIL_FROM).':res.reason==='no_protocol_email'?'Ορίστε πρώτα email πρωτοκόλλου στις ρυθμίσεις.':'Η αποστολή απέτυχε: '+(res.detail||res.reason),'bad');await Store.loadAdmin().catch(()=>{});renderModal()},
 async deleteReq(el){const ok=await confirmDlg('Οριστική διαγραφή της αίτησης και των συνημμένων της; Δεν αναιρείται.',{ok:'Διαγραφή',danger:true});if(!ok)return;closeModal();const r=S.requests[el.dataset.code];const paths=r?attachmentsOf(r).map(a=>a.path).filter(Boolean):[];if(await Store.write('requests',el.dataset.code,null)){if(S.mode==='supabase'&&paths.length){try{const {error}=await Store.sb.storage.from('attachments').remove(paths);if(error)console.warn(error)}catch(e){console.warn(e)}}toast('Η αίτηση διαγράφηκε.','ok')}},
 stage(el){const code=el.dataset.code,idx=num(el.dataset.idx),stage=el.dataset.stage;const r=S.requests[code];if(!r)return;const g=r.vehicles[idx].stages?.[stage];
  if(g?.done){confirmDlg('Αναίρεση του σταδίου «'+STAGES.find(s=>s.k===stage).l+'»;',{ok:'Αναίρεση',danger:true}).then(async ok=>{if(ok)await updateRequest(code,x=>{x.vehicles[idx].stages[stage]={done:false,at:'',ref:'',by:''}},'Αναίρεση σταδίου',STAGES.find(s=>s.k===stage).l+' · '+r.vehicles[idx].plate);renderAdmin()});return}
  S.ui.admin.stageEdit={code,idx,stage,ref:'',note:''};if(S.ui.admin.modal)renderModal();else renderAdmin();const i=$('#st_ref')||$('#st_note');if(i)i.focus()},
 stageCancel(){S.ui.admin.stageEdit=null;if(S.ui.admin.modal)renderModal();else renderAdmin()},
 async stageSave(){const se=S.ui.admin.stageEdit;if(!se)return;const s=STAGES.find(x=>x.k===se.stage);const r=S.requests[se.code];if(!r)return;const ok=await updateRequest(se.code,x=>{x.vehicles[se.idx].stages=x.vehicles[se.idx].stages||{};x.vehicles[se.idx].stages[se.stage]={done:true,at:new Date().toISOString(),ref:(se.ref||'').trim(),by:adminName()}},s.l,[r.vehicles[se.idx].plate,se.ref?s.s+' '+se.ref:'',se.note||''].filter(Boolean).join(' · '));
  if(ok){S.ui.admin.stageEdit=null;toast(s.l+': καταχωρήθηκε.','ok');if(S.ui.admin.modal)renderModal();else renderAdmin()}},
 copyDay(el){copyText(dayProgramText(el.dataset.date))},
 copyText(el){copyText(el.dataset.text)},
 exportCsv(){saveFile(`aitiseis-oximaton-${today()}.csv`,csvOf(filteredRequests()),'text/csv;charset=utf-8')},
 acalPrev(){S.ui.admin.calMonth=addMonths(S.ui.admin.calMonth,-1);renderAdmin()},acalNext(){S.ui.admin.calMonth=addMonths(S.ui.admin.calMonth,1);renderAdmin()},
 editDay(el){openModal({type:'day',date:el.dataset.date})},
 dayClosed(el){const m=S.ui.admin.modal;m.closed=el.checked;renderModal()},
 async daySave(el){const m=S.ui.admin.modal;const d=el.dataset.date;const c=capDoc(d);const cap=m.closed?(c&&c.capacity!=null?num(c.capacity):num(S.settings.defaultCapacity)):num(m.cap??(c&&c.capacity!=null?c.capacity:S.settings.defaultCapacity));const doc={date:d,capacity:Math.max(0,cap),closed:!!m.closed,note:(m.note??c?.note??'').trim(),updatedAt:new Date().toISOString(),by:adminName()};closeModal();if(await Store.write('capacity',d,doc))toast('Αποθηκεύτηκε.','ok')},
 async dayReset(el){closeModal();if(await Store.write('capacity',el.dataset.date,null))toast('Επαναφέρθηκε στην προεπιλογή.','ok')},
 bulkDay(el){S.ui.admin.bulk.days[num(el.dataset.i)]=el.checked?1:0},
 async bulkApply(){const b=S.ui.admin.bulk;if(!b.from||!b.to||b.to<b.from){toast('Ορίστε σωστό διάστημα.','bad');return}if(b.cap===''){toast('Ορίστε αριθμό θέσεων.','bad');return}const days=[];for(let d=b.from;d<=b.to;d=addDays(d,1)){if(b.days[wdIndex(d)])days.push(d);if(days.length>370)break}
  if(!days.length){toast('Καμία ημέρα δεν ταιριάζει.','bad');return}const ok=await confirmDlg(`Θα οριστούν ${num(b.cap)} θέσεις σε ${days.length} ημέρες (${fmtD(b.from)} – ${fmtD(b.to)}).`,{ok:'Εφαρμογή'});if(!ok)return;
  S.ui.busy=true;renderAdmin();let n=0;for(const d of days){const c=capDoc(d)||{};if(await Store.write('capacity',d,{date:d,capacity:num(b.cap),closed:num(b.cap)===0,note:(b.note||c.note||'').trim(),updatedAt:new Date().toISOString(),by:adminName()}))n++;await sleep(S.mode==='supabase'?30:80)}S.ui.busy=false;renderAdmin();toast(`Ενημερώθηκαν ${n} ημέρες.`,'ok')},
 async saveSettings(){const d=S.ui.admin.settingsDraft;const s={...S.settings,...d,ferries:S.settings.ferries,defaultCapacity:Math.max(0,num(d.defaultCapacity)),minLeadDays:Math.max(0,num(d.minLeadDays)),horizonDays:Math.max(1,num(d.horizonDays)),autoApprove:!!d.autoApprove};S.ui.busy=true;renderAdmin();const ok=await Store.write('settings','general',s);S.ui.busy=false;if(ok){S.ui.admin.settingsDraft=clone(S.settings);toast('Οι ρυθμίσεις αποθηκεύτηκαν.','ok')}renderAdmin()},
 async ferryAdd(){const d=S.ui.admin.ferryDraft;const from=d.from.trim(),to=d.to.trim();if(!from||!to){toast('Συμπληρώστε λιμάνι «Από» και «Προς».','bad');return}if(!/^\d{2}:\d{2}$/.test(d.dep)||!/^\d{2}:\d{2}$/.test(d.arr)){toast('Συμπληρώστε ώρα αναχώρησης και άφιξης.','bad');return}const days=[1,2,3,4,5,6,7].filter(i=>d['d'+i]);if(!days.length){toast('Επιλέξτε τουλάχιστον μία ημέρα.','bad');return}if(d.dateFrom&&d.dateTo&&d.dateTo<d.dateFrom){toast('Η ημερομηνία «έως» είναι πριν την «από».','bad');return}const skip=String(d.skipDates||'').split(/[,\s;]+/).map(x=>x.trim()).filter(Boolean);const bad=skip.find(x=>!/^\d{4}-\d{2}-\d{2}$/.test(x));if(bad){toast('Λάθος ημερομηνία εξαίρεσης: '+bad+' (μορφή ΕΕΕΕ-ΜΜ-ΗΗ).','bad');return}const f={id:uid(),from,to,dep:d.dep,arr:d.arr,days,dateFrom:d.dateFrom||'',dateTo:d.dateTo||'',skipDates:skip,operator:d.operator.trim(),vessel:d.vessel.trim()};if(ferryKind(f)==='other'){toast('Το ένα από τα δύο λιμάνια πρέπει να είναι λιμάνι του νησιού ('+ISLAND_PORTS.join(', ')+').','bad');return}const s=clone(S.settings);s.ferries=[...(s.ferries||[]),f];if(await Store.write('settings','general',s)){S.ui.admin.ferryDraft=newFerryDraft();if(S.ui.admin.settingsDraft)S.ui.admin.settingsDraft.ferries=s.ferries;toast('Το δρομολόγιο προστέθηκε.','ok');renderAdmin()}},
 async ferryDel(el){const f=ferryById(el.dataset.id);const ok=await confirmDlg('Διαγραφή του δρομολογίου «'+(f?ferryLabel(f):'')+'»;',{ok:'Διαγραφή',danger:true});if(!ok)return;const s=clone(S.settings);s.ferries=(s.ferries||[]).filter(r=>r.id!==el.dataset.id);if(await Store.write('settings','general',s)){if(S.ui.admin.settingsDraft)S.ui.admin.settingsDraft.ferries=s.ferries;renderAdmin()}},
 async ferryReset(){const ok=await confirmDlg('Να αντικατασταθεί η λίστα με τα δημοσιευμένα δρομολόγια (gtp.gr, Δεκέμβριος 2026); Τα δικά σας δρομολόγια θα διαγραφούν.',{ok:'Επαναφορά'});if(!ok)return;const s=clone(S.settings);s.ferries=clone(DEFAULT_FERRIES);if(await Store.write('settings','general',s)){if(S.ui.admin.settingsDraft)S.ui.admin.settingsDraft.ferries=s.ferries;toast('Τα δρομολόγια επαναφέρθηκαν.','ok');renderAdmin()}},
 /* ---- συνημμένα, υπογραφή, σφραγίδα, εκτύπωση ---- */
 async fileDecl(el){const i=num(el.dataset.idx);const v=S.ui.form?.vehicles[i];const file=el.files&&el.files[0];if(!v||!file)return;
  const redraw=()=>{const box=$('#decl_'+i);if(box){const tmp=document.createElement('div');tmp.innerHTML=declarationHtml(v,i);box.replaceWith(tmp.firstElementChild)}};
  let pf;try{el.disabled=true;pf=await prepareFile(file,{pdfOnly:true});S.files.vehicles[v.id]=pf;delete S.ui.errors[`form.vehicles.${i}.declaration`]}
  catch(e){toast(e.message||'Το αρχείο δεν έγινε δεκτό.','bad');redraw();return}
  if(S.mode!=='supabase'){toast('Η υπεύθυνη δήλωση επισυνάφθηκε.','ok');redraw();return}
  pf.checking=true;redraw();
  try{const res=await Store.checkDeclaration(pf.blob,expectedFor(S.ui.form,v));if(S.files.vehicles[v.id]!==pf)return;pf.check=res;pf.checking=false;toast(res.ok?'Η υπεύθυνη δήλωση ελέγχθηκε.':'Η υπεύθυνη δήλωση δεν έγινε δεκτή.',res.ok?'ok':'bad')}
  catch(e){if(S.files.vehicles[v.id]!==pf)return;pf.checking=false;pf.checkError=e.message==='TOO_LARGE'?'Το αρχείο είναι πολύ μεγάλο.':'Η υπηρεσία ελέγχου δεν απάντησε.';console.warn(e)}
  redraw()},
 async recheck(el){if(S.ui.busy)return;S.ui.busy=true;renderModal();try{await Store.recheck(el.dataset.code);await Store.loadAdmin();toast('Ο επανέλεγχος ολοκληρώθηκε.','ok')}catch(e){toast('Ο επανέλεγχος απέτυχε: '+(e.message||''),'bad')}S.ui.busy=false;renderModal()},
 fileClear(el){const i=num(el.dataset.idx);const v=S.ui.form?.vehicles[i];if(!v)return;delete S.files.vehicles[v.id];const box=$('#decl_'+i);if(box){const tmp=document.createElement('div');tmp.innerHTML=declarationHtml(v,i);box.replaceWith(tmp.firstElementChild)}},
 declText(el){const i=num(el.dataset.idx);const f=S.ui.form;const v=f?.vehicles[i];if(!v)return;openModal({type:'text',title:'Κείμενο υπεύθυνης δήλωσης κτηνοτρόφου',text:declarationText(f,v),note:'Ο κτηνοτρόφος το επικολλά στο πεδίο «Δηλώνω υπεύθυνα ότι…» της υπεύθυνης δήλωσης στο gov.gr (Έκδοση υπεύθυνης δήλωσης), την εκδίδει και σας στέλνει το PDF. Τα κενά «…» είναι στοιχεία που δεν έχετε συμπληρώσει ακόμη.',link:GOV_YD_URL,linkLabel:'Άνοιγμα της υπηρεσίας gov.gr'})},
 sigTab(el){S.ui.sigTab=el.dataset.tab;const box=$('#sigBox');if(!box){renderNew();return}$$('.stabs button',box).forEach(b=>{const on=b.dataset.tab===S.ui.sigTab;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});$('#signPane').hidden=S.ui.sigTab!=='sign';$('#stampPane').hidden=S.ui.sigTab!=='stamp';if(S.ui.sigTab==='sign')initSignature()},
 sigClear(){S.files.signature=null;const c=$('#sigCanvas');if(c){const x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);c.classList.remove('has');c._empty=true}const ph=$('#sigPh');if(ph)ph.hidden=false;const t=$('.stabs [data-tab=sign]');if(t)t.innerHTML=ICON.pen+' Υπογραφή'},
 async stampFile(el){const file=el.files&&el.files[0];if(!file)return;try{el.disabled=true;const pf=await prepareFile(file,{max:1000});pf.preview=pf.data||URL.createObjectURL(pf.blob);S.files.stamp=pf;toast('Η σφραγίδα επισυνάφθηκε.','ok')}catch(e){toast(e.message||'Το αρχείο δεν έγινε δεκτό.','bad')}renderNew()},
 stampClear(){if(S.files.stamp?.preview&&S.files.stamp.preview.startsWith('blob:'))URL.revokeObjectURL(S.files.stamp.preview);S.files.stamp=null;renderNew()},
 async fileOpen(el){const m=S.ui.admin.modal;const r=m&&S.requests[m.code];if(!r)return;const ref=el.dataset.ref||'';let f=null,name='arxeio';
  if(ref.startsWith('v:')){const v=r.vehicles[num(ref.slice(2))];f=v?.declaration;name=f?.name||`ypeythyni-dilosi-${num(ref.slice(2))+1}`}else if(ref==='signature'){f=r.files?.signature;name='ypografi.png'}else if(ref==='stamp'){f=r.files?.stamp;name=f?.name||'sfragida'}
  if(!f||!f.data){toast('Το αρχείο δεν είναι διαθέσιμο.','bad');return}
  await saveBlob(name,dataURLtoBlob(f.data),f.type||'')},
 async printReq(el){const code=el.dataset.code;let r=S.requests[code];if(!r&&S.ui.submitted?.code===code)r=S.ui.submitted;if(!r&&S.ui.statusResult?.code===code)r=S.ui.statusResult;if(!r)return;
  let urls={};if(el.dataset.own==='1'){/* ο έμπορος αμέσως μετά την υποβολή: οι εικόνες είναι ακόμη στη μνήμη */if(S.files.signature?.data)urls.signature=S.files.signature.data;if(S.files.stamp?.preview)urls.stamp=S.files.stamp.preview}
  else{const m=S.ui.admin.modal;if(m&&m.code===code&&m.urls)urls=m.urls;else if(S.mode==='supabase'){try{urls=await signedUrls(r)}catch(e){}}}
  printRequest(r,urls)},
 async adminAdd(){const d=S.ui.admin.adminDraft;const u=d.u.trim();
  if(S.mode==='supabase'){if(!validEmail(u)){toast('Δώστε έγκυρο email.','bad');return}if(d.p.length<8){toast('Ο κωδικός πρέπει να έχει τουλάχιστον 8 χαρακτήρες.','bad');return}S.ui.busy=true;renderAdmin();try{await Store.adminFn({action:'create',email:u,password:d.p,name:d.name.trim()});S.ui.admin.adminDraft={u:'',name:'',p:''};toast('Ο διαχειριστής προστέθηκε.','ok');await Store.loadAdmin()}catch(e){toast(/already|exists|registered/i.test(e.message)?'Υπάρχει ήδη λογαριασμός με αυτό το email.':sbMessage(e),'bad')}S.ui.busy=false;renderAdmin();return}
  if(!/^[a-zA-Z0-9._-]{3,30}$/.test(u)){toast('Μη έγκυρο όνομα χρήστη (3–30 λατινικοί χαρακτήρες).','bad');return}if(S.admins[u]){toast('Υπάρχει ήδη αυτός ο χρήστης.','bad');return}if(d.p.length<8){toast('Ο κωδικός πρέπει να έχει τουλάχιστον 8 χαρακτήρες.','bad');return}const h=await hashPw(d.p);if(await Store.write('admins',u,{username:u,name:d.name.trim()||u,...h,createdAt:new Date().toISOString(),by:adminName()})){S.ui.admin.adminDraft={u:'',name:'',p:''};toast('Ο διαχειριστής προστέθηκε.','ok');renderAdmin()}},
 async adminPw(el){const u=el.dataset.u;const label=el.dataset.label||u;const p=await confirmDlg(`Νέος κωδικός για τον χρήστη ${label} (τουλάχιστον 8 χαρακτήρες).`,{ok:'Αλλαγή',input:'Νέος κωδικός',password:true});if(p===false)return;if((p||'').length<8){toast('Ο κωδικός πρέπει να έχει τουλάχιστον 8 χαρακτήρες.','bad');return}
  if(S.mode==='supabase'){try{await Store.adminFn({action:'set_password',user_id:u,password:p});toast('Ο κωδικός άλλαξε.','ok')}catch(e){toast(sbMessage(e),'bad')}return}
  const h=await hashPw(p);const a={...S.admins[u],...h,updatedAt:new Date().toISOString()};if(await Store.write('admins',u,a))toast('Ο κωδικός άλλαξε.','ok')},
 async adminDel(el){const u=el.dataset.u;const label=el.dataset.label||u;if(u===session()?.u||u===session()?.uid){toast('Δεν μπορείτε να διαγράψετε τον εαυτό σας.','bad');return}const ok=await confirmDlg(`Διαγραφή του διαχειριστή ${label};`,{ok:'Διαγραφή',danger:true});if(!ok)return;
  if(S.mode==='supabase'){try{await Store.adminFn({action:'delete',user_id:u});toast('Διαγράφηκε.','ok');await Store.loadAdmin()}catch(e){toast(e.message==='LAST_ADMIN'?'Δεν μπορεί να διαγραφεί ο τελευταίος διαχειριστής.':sbMessage(e),'bad')}renderAdmin();return}
  if(await Store.write('admins',u,null))toast('Διαγράφηκε.','ok')},
 demoAdd(){makeDemo()},
 async demoClear(){const list=Object.values(S.requests).filter(r=>r.demo);if(!list.length){toast('Δεν υπάρχουν δοκιμαστικές αιτήσεις.','bad');return}const ok=await confirmDlg(`Διαγραφή ${list.length} δοκιμαστικών αιτήσεων;`,{ok:'Διαγραφή',danger:true});if(!ok)return;S.ui.busy=true;renderAdmin();for(const r of list){await Store.write('requests',r.code,null);await sleep(60)}S.ui.busy=false;renderAdmin();toast('Οι δοκιμαστικές αιτήσεις διαγράφηκαν.','ok')}
};

/* ====================== συμβάντα ====================== */
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(!el)return;const a=el.dataset.action;if(el.tagName==='INPUT'&&(el.type==='checkbox'||el.type==='file'))return;if(el.tagName==='A'&&el.getAttribute('href')&&el.getAttribute('href')!=='#')return;if(el.tagName==='A')e.preventDefault();if(A[a]){try{const r=A[a](el,e);if(r&&r.catch)r.catch(err=>{console.error(err);toast('Σφάλμα: '+(err?.message||err),'bad')})}catch(err){console.error(err);toast('Σφάλμα: '+(err?.message||err),'bad')}}});
document.addEventListener('submit',e=>{const el=e.target.closest('form');if(!el)return;if(el.id==='loginForm'){e.preventDefault();A.login(null,e)}else if(el.id==='statusForm'){e.preventDefault();lookupStatus(false)}});
document.addEventListener('change',e=>{const el=e.target;if(el.dataset.action==='bulkDay'||el.dataset.action==='dayClosed'){A[el.dataset.action](el,e);return}if(el.type==='file'&&el.dataset.action&&A[el.dataset.action]){A[el.dataset.action](el,e);return}if(el.dataset.bind&&(el.type==='checkbox'||el.tagName==='SELECT'))bind(el)});
document.addEventListener('input',e=>{const el=e.target;if(el.dataset.bind&&el.type!=='checkbox')bind(el)});
function bind(el){const p=el.dataset.bind;const v=el.type==='checkbox'?el.checked:el.value;setPath(S.ui,p,v);
 const m=p.match(/^form\.vehicles\.(\d+)\.(sheepGoats|lambsKids)$/);if(m){const i=num(m[1]);const t=$('#tot_'+i);if(t)t.textContent=vehicleTotal(S.ui.form.vehicles[i]);const ta=$('#totAll');if(ta)ta.textContent=reqTotals(S.ui.form.vehicles).animals}
 const fm=p.match(/^form\.vehicles\.(\d+)\.(arrFerryId|depFerryId|depDate|trailer)$/);
 if(fm){const i=num(fm[1]);const v=S.ui.form.vehicles[i];const k=fm[2];
  if(k==='trailer'){const w=$('#trl_'+i);if(w){w.hidden=!v.trailer;if(v.trailer){const inp=w.querySelector('input');if(inp)inp.focus()}}if(!v.trailer){v.trailerPlate='';const inp=$('#f_form_vehicles_'+i+'_trailerPlate');if(inp)inp.value=''}}
  else if(k==='depDate'){if(el.type==='date'&&v.depDate&&v.depDate.length!==10)return;refreshFerrySelect(i,'dep')}
  else{const side=k==='arrFerryId'?'arr':'dep';const id=v[side+'FerryId'];if(id==='other'||!id){v[side+'Route']='';v[side+'Time']='';const r=$('#f_form_vehicles_'+i+'_'+side+'Route'),t=$('#f_form_vehicles_'+i+'_'+side+'Time');if(r)r.value='';if(t)t.value=''}else applyFerry(v,side);const man=$('#'+side+'man_'+i);if(man){man.hidden=id!=='other';if(id==='other'){const r=man.querySelector('input');if(r)r.focus()}}}
 }
 if(p.startsWith('form.')&&S.ui.errors[p]){delete S.ui.errors[p];const f=el.closest('.field');if(f){f.classList.remove('invalid');const er=f.querySelector('.err');if(er)er.remove();el.removeAttribute('aria-invalid')}}
 if(p==='admin.filter.q'||p==='admin.filter.from'||p==='admin.filter.to'){clearTimeout(bind._t);bind._t=setTimeout(()=>{if(S.ui.view==='admin'&&S.ui.admin.tab==='requests'){const list=$('#adminWrap .list');const html=renderRequests();const tmp=document.createElement('div');tmp.innerHTML=html;const nl=tmp.querySelector('.list');if(list&&nl)list.replaceWith(nl);const cnt=$('[data-action=exportCsv]');const nc=tmp.querySelector('[data-action=exportCsv]');if(cnt&&nc)cnt.innerHTML=nc.innerHTML}},200)}
 snapshotHot()}
/* ---- υπογραφή σε καμβά ---- */
function initSignature(){
 const c=$('#sigCanvas');if(!c||c._init)return;c._init=true;
 const dpr=Math.min(2,window.devicePixelRatio||1);const w=c.clientWidth||600,h=c.clientHeight||200;c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
 const x=c.getContext('2d');x.scale(dpr,dpr);x.lineWidth=2.4;x.lineCap='round';x.lineJoin='round';x.strokeStyle='#0b0c0c';c._empty=true;
 if(S.files.signature?.data){loadImage(S.files.signature.data).then(im=>{x.drawImage(im,0,0,w,h);c._empty=false;c.classList.add('has')}).catch(()=>{})}
 let drawing=false,last=null;const pos=e=>{const r=c.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
 c.addEventListener('pointerdown',e=>{e.preventDefault();c.setPointerCapture(e.pointerId);drawing=true;last=pos(e);x.beginPath();x.moveTo(last.x,last.y);x.lineTo(last.x+.1,last.y+.1);x.stroke();c._empty=false;const ph=$('#sigPh');if(ph)ph.hidden=true;c.classList.add('has')});
 c.addEventListener('pointermove',e=>{if(!drawing)return;e.preventDefault();const p=pos(e);x.beginPath();x.moveTo(last.x,last.y);x.lineTo(p.x,p.y);x.stroke();last=p});
 const end=e=>{if(!drawing)return;drawing=false;saveSignature(c)};
 c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);c.addEventListener('pointerleave',end);
}
function saveSignature(c){if(c._empty)return;try{const data=c.toDataURL('image/png');const blob=dataURLtoBlob(data);S.files.signature={data,blob,name:'ypografi.png',type:'image/png',ext:'png',size:blob.size};delete S.ui.errors.signature;const box=$('#sigBox');if(box){box.classList.remove('invalid');const er=box.querySelector('.err');if(er)er.remove()}const t=$('.stabs [data-tab=sign]');if(t)t.innerHTML=ICON.pen+' Υπογραφή ✓'}catch(e){console.warn(e)}}
/* ---- υπογεγραμμένες διευθύνσεις συνημμένων (μόνο διαχειριστές, Supabase) ---- */
async function signedUrls(r){const paths=attachmentsOf(r).map(a=>a.path).filter(Boolean);if(!paths.length||S.mode!=='supabase')return {};const {data,error}=await Store.sb.storage.from('attachments').createSignedUrls(paths,3600);if(error)throw error;const out={};(data||[]).forEach((d,i)=>{if(d.signedUrl)out[d.path||paths[i]]=d.signedUrl});return out}
async function loadFileUrls(code){const m=S.ui.admin.modal;const r=S.requests[code];if(!m||!r||S.mode!=='supabase'||!attachmentsOf(r).some(a=>a.path))return;m.urlsLoading=true;try{const urls=await signedUrls(r);if(S.ui.admin.modal===m){m.urls=urls;m.urlsLoading=false;renderModal()}}catch(e){console.warn(e);if(S.ui.admin.modal===m){m.urlsLoading=false;renderModal()}}}
async function saveBlob(name,blob,mime){
 if(window.claude?.use){try{const dl=await Promise.race([window.claude.use('downloads'),sleep(4000).then(()=>null)]);if(dl){await dl.save({filename:name,data:blob});toast('Το αρχείο αποθηκεύτηκε.','ok');return}}catch(e){console.warn(e);if(e?.code==='declined'){toast('Η λήψη ακυρώθηκε.');return}}
  const url=URL.createObjectURL(blob);openModal({type:'preview',title:name,url,mime});return}
 try{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);toast('Λήψη αρχείου…','ok')}catch(e){toast('Η λήψη απέτυχε.','bad')}
}
/* ---- εκτυπώσιμη αίτηση (με υπογραφή/σφραγίδα) ---- */
function printRequest(r,urls){
 const t=r.trader||{};const f=r.files||{};const u=k=>urls[k]||(f[k]?.data)||(f[k]?.path?urls[f[k].path]:'')||'';
 const vs=(r.vehicles||[]).map((v,i)=>`<tr><td>${i+1}</td><td>${esc(plateLabel(v))}<br><span class="muted">μεταφ. ${esc(v.transporterCode)}</span></td><td>${esc(v.driverName)}<br>${esc(v.driverPhone)}</td><td>${esc(v.slaughterhouseCode)}</td><td>${esc(v.farmerName)}<br>${esc(v.farmCode)}</td><td>${num(v.sheepGoats)} / ${num(v.lambsKids)}<br><b>${vehicleTotal(v)}</b></td><td>${esc(v.arrRoute)} ${esc(v.arrTime)}</td><td>${esc(fmtD(v.depDate))}<br>${esc(v.depRoute)} ${esc(v.depTime)}</td><td>${v.declaration?'ΝΑΙ':'—'}</td></tr>`).join('');
 const tt=r.totals||reqTotals(r.vehicles||[]);
 $('#printSheet').innerHTML=`<h1>Δήλωση άφιξης οχήματος μεταφοράς ζώντων ζώων</h1><div class="muted">Περιφέρεια Ιονίων Νήσων · ${esc(S.settings.orgUnit||'')} · Αριθμός αίτησης <b>${esc(r.code)}</b> · Υποβολή ${esc(fmtDT(r.createdAt))} · Κατάσταση: ${esc(STATUS[r.status]?.l||r.status)}</div>
 <h2>Έμπορος</h2><table><tr><th>Επωνυμία</th><td>${esc(t.name)}</td><th>ΑΦΜ</th><td>${esc(t.afm)}</td></tr><tr><th>Email</th><td>${esc(t.email)}</td><th>Τηλέφωνο</th><td>${esc(t.phone)}</td></tr><tr><th>Ημερομηνία άφιξης στο νησί</th><td colspan="3">${esc(fmtDL(r.arrivalDate))}</td></tr></table>
 <h2>Οχήματα (${(r.vehicles||[]).length}) · Σύνολο ζώων ${tt.animals} (πρόβατα/αίγες ${tt.sheepGoats}, αρνιά/ερίφια ${tt.lambsKids})</h2><table><thead><tr><th>#</th><th>Αρ. κυκλοφορίας</th><th>Οδηγός</th><th>Σφαγείο</th><th>Κτηνοτρόφος / εκτροφή</th><th>Πρόβ.-αίγες / αρνιά-ερίφια</th><th>Άφιξη</th><th>Αναχώρηση</th><th>ΥΔ κτην.</th></tr></thead><tbody>${vs}</tbody></table>
 <p style="margin-top:10pt">Ο/Η δηλών/ούσα δηλώνει υπεύθυνα ότι τα στοιχεία είναι ακριβή, ότι τα οχήματα θα απολυμανθούν κατά την άφιξη και πριν την αναχώρηση και ότι θα σφραγιστούν από την Κτηνιατρική Υπηρεσία της Π.Ε. Κεφαλληνίας &amp; Ιθάκης. Συνημμένες υπεύθυνες δηλώσεις κτηνοτρόφων: ${(r.vehicles||[]).filter(v=>v.declaration).length}.</p>
 <div class="sigrow"><div><div class="muted">Υπογραφή εμπόρου</div>${u('signature')?`<img src="${esc(u('signature'))}" alt="Υπογραφή">`:'<div style="height:60pt;width:200pt;border-bottom:1px solid #000"></div>'}</div><div><div class="muted">Σφραγίδα</div>${u('stamp')?`<img src="${esc(u('stamp'))}" alt="Σφραγίδα">`:'<div style="height:60pt;width:120pt"></div>'}</div></div>`;
 const imgs=$$('#printSheet img');Promise.all(imgs.map(im=>im.complete?Promise.resolve():new Promise(res=>{im.onload=res;im.onerror=res;setTimeout(res,3000)}))).then(()=>{window.print()});
}
function refreshFerrySelect(i,side){const v=S.ui.form.vehicles[i];if(!v)return;const sel=$('#f_form_vehicles_'+i+'_'+side+'FerryId');if(!sel)return;const iso=side==='arr'?S.ui.form.date:v.depDate;const opts=ferryOptions(side==='arr'?'arrival':'departure',iso);const cur=v[side+'FerryId'];if(cur&&cur!=='other'&&!opts.some(o=>o.v===cur)){v[side+'FerryId']='';v[side+'Route']='';v[side+'Time']=''}sel.innerHTML=`<option value="">Επιλέξτε…</option>`+optionsHtml(opts,v[side+'FerryId']);const hint=sel.closest('.field')?.querySelector('.hint');if(hint)hint.textContent=ferryHint(side==='arr'?'arrival':'departure',iso);const man=$('#'+side+'man_'+i);if(man)man.hidden=v[side+'FerryId']!=='other'}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.ui.admin.modal)A.closeModal()});
let toastT;function toast(t,c){const el=$('#toast');el.textContent=t;el.className='show '+(c||'');clearTimeout(toastT);toastT=setTimeout(()=>{el.className=''},4200)}

/* ====================== μνήμη σελίδας (republish) & εκκίνηση ====================== */
let hotReg=false;function snapshotHot(){if(hotReg)return;hotReg=true;try{window.claude?.hot?.snapshot?.(()=>{const u=clone(S.ui);if(u.admin){u.admin.login={u:'',p:''};u.admin.setup={u:'',name:'',p:'',p2:''};u.admin.adminDraft={u:'',name:'',p:''};u.admin.modal=u.admin.modal&&u.admin.modal.type!=='confirm'?{type:u.admin.modal.type,code:u.admin.modal.code,date:u.admin.modal.date}:null;if(u.admin.settingsDraft)u.admin.settingsDraft.logo=''}return u})}catch(e){}}
function start(saved){
 try{if(saved&&saved.view){const u=saved;S.ui={...S.ui,...u,admin:{...S.ui.admin,...(u.admin||{})}};S.ui.busy=false;S.ui.errors=S.ui.errors||{}}}catch(e){}
 if(!S.ui.form)S.ui.form=newForm();
 render();Store.init().then(()=>{render()}).catch(e=>{console.error(e);Store.useLocal();render()});
}
const hot=window.claude?.hot;
if(hot&&typeof hot.ready==='function')hot.ready(d=>start(d||{}));else start(hot?.data??{});
