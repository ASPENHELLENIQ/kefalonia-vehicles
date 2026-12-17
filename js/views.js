'use strict';
/* ====================== βασική απόδοση ====================== */
function render(){
 const v=S.ui.view;
 $$('#mainNav .tab').forEach(b=>b.classList.toggle('active',b.dataset.view===v));
 ['new','status','admin'].forEach(k=>{$('#view-'+k).hidden=(k!==v)});
 renderBrand();renderBanner();
 if(v==='new')renderNew();else if(v==='status')renderStatus();else renderAdmin();
 if(S.ui.admin.modal)renderModal();
 snapshotHot();
}
function renderBrand(){
 const s=S.settings;
 const parts=String(s.orgUnit||DEFAULT_SETTINGS.orgUnit).split(' · ');$('#brandUnit').innerHTML=`<b>${esc(parts[0])}</b>${parts.length>1?`<span>${esc(parts.slice(1).join(' · '))}</span>`:''}`;
 $('#footOrg').textContent=s.orgUnit||DEFAULT_SETTINGS.orgUnit;
 $('#footContact').textContent=[s.contactPhone?'Τηλ. '+s.contactPhone:'',s.contactNote||'',s.protocolEmail||''].filter(Boolean).join(' · ')||'—';
}
function renderBanner(){
 const b=$('#modeBanner');
 if(S.mode==='connecting'){b.hidden=false;b.className='mode sync';b.textContent='Σύνδεση με τη βάση δεδομένων…';return}
 if(S.mode==='local'){b.hidden=false;b.className='mode';b.textContent='Λειτουργία επίδειξης: τα δεδομένα αποθηκεύονται μόνο σε αυτή τη συσκευή.';return}
 if(S.slow){b.hidden=false;b.className='mode';b.textContent='Η βάση δεδομένων αργεί να απαντήσει. Τα στοιχεία που βλέπετε μπορεί να μην είναι τα τελευταία.';return}
 b.hidden=true
}
function onData(){
 renderBanner();renderBrand();
 const v=S.ui.view;
 if(v==='new'){if(!S.ui.submitted){renderStrip();const c=$('#calGrid');if(c)renderCalInto();refreshSlotLabels()}}
 else if(v==='status'){if(S.ui.statusResult&&S.mode!=='supabase')lookupStatus(true)}
 else if(v==='admin'){if(inputFocusedIn('#adminWrap')||inputFocusedIn('#modalRoot')){S.ui.deferRender=true}else{renderAdmin();if(S.ui.admin.modal)renderModal()}}
 snapshotHot();
}
function inputFocusedIn(sel){const a=document.activeElement;if(!a)return false;const root=$(sel);if(!root||!root.contains(a))return false;return /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&!/^(checkbox|radio|button|submit)$/.test(a.type)}
document.addEventListener('focusout',()=>{if(S.ui.deferRender){S.ui.deferRender=false;setTimeout(()=>{if(!inputFocusedIn('#adminWrap')&&!inputFocusedIn('#modalRoot')&&S.ui.view==='admin'){renderAdmin();if(S.ui.admin.modal)renderModal()}},50)}});

/* ====================== νέα δήλωση ====================== */
function renderNew(){
 if(!S.ui.form)S.ui.form=newForm();
 const hero=$('#view-new .hero');if(hero)hero.hidden=!!(S.ui.submitted||S.ui.step>1);
 renderStrip();
 const w=$('#wizard');
 if(S.ui.submitted){w.innerHTML=renderSuccess(S.ui.submitted);return}
 const st=S.ui.step;const labels=['Ημερομηνία άφιξης','Στοιχεία εμπόρου','Οχήματα και ζώα','Έλεγχος και υποβολή'];
 let html=`<div class="wiz-prog" aria-label="Πρόοδος"><div class="cap">Βήμα ${st} από 4 · ${labels[st-1]}</div><div class="bar">${labels.map((l,i)=>`<i class="${i+1<st?'done':i+1===st?'on':''}"></i>`).join('')}</div></div><div class="card-body">`;
 if(st===1)html+=renderStep1();else if(st===2)html+=renderStep2();else if(st===3)html+=renderStep3();else html+=renderStep4();
 html+='</div>';w.innerHTML=html;
 if(st===1)renderCalInto();
 if(st===4)initSignature();
}
function renderStrip(){
 const el=$('#availStrip');if(!el)return;if(S.ui.submitted||S.ui.step>1){el.innerHTML='';el.hidden=true;return}
 el.hidden=false;const start=minDate();let h='';
 for(let i=0;i<14;i++){const d=addDays(start,i);const st=dayState(d);const sel=S.ui.form?.date===d;const dis=st==='off'||st==='closed'||st==='full';
  h+=`<button type="button" class="chip ${st}${sel?' selected':''}" data-action="pickDate" data-date="${d}" ${dis?'aria-disabled="true"':''}><span class="d">${WD[wdIndex(d)]}</span><span class="dd">${fmtD(d).slice(0,5)}</span><span class="f">${dayLabel(d)}</span></button>`}
 el.innerHTML=h;
}
function optionsHtml(options,v){const one=o=>`<option value="${esc(o.v)}" ${String(v)===String(o.v)?'selected':''}>${esc(o.l)}</option>`;if(!options.some(o=>o.g))return options.map(one).join('');let h='',g=null,open=false;for(const o of options){if(!o.g){if(open){h+='</optgroup>';open=false;g=null}h+=one(o);continue}if(o.g!==g){if(open)h+='</optgroup>';h+=`<optgroup label="${esc(o.g)}">`;open=true;g=o.g}h+=one(o)}if(open)h+='</optgroup>';return h}
function fieldHtml(path,label,opts={}){
 const v=getPath(S.ui,path)??'';const err=S.ui.errors[path];const id='f_'+path.replace(/\./g,'_');
 const attrs=`id="${id}" data-bind="${path}" ${opts.type==='textarea'?'':`type="${opts.type||'text'}"`} ${opts.inputmode?`inputmode="${opts.inputmode}"`:''} ${opts.autocomplete?`autocomplete="${opts.autocomplete}"`:''} ${opts.placeholder?`placeholder="${esc(opts.placeholder)}"`:''} ${opts.min!=null?`min="${opts.min}"`:''} ${opts.max!=null?`max="${opts.max}"`:''} ${opts.maxlength?`maxlength="${opts.maxlength}"`:''} ${opts.required?'required aria-required="true"':''} ${err?'aria-invalid="true"':''}`;
 let ctrl;
 if(opts.type==='select')ctrl=`<select ${attrs}><option value="">${esc(opts.placeholder||'Επιλέξτε…')}</option>${optionsHtml(opts.options||[],v)}</select>`;
 else if(opts.type==='textarea')ctrl=`<textarea ${attrs}>${esc(v)}</textarea>`;
 else ctrl=`<input ${attrs} value="${esc(v)}">`;
 return `<div class="field${err?' invalid':''}"><label for="${id}">${esc(label)}</label>${opts.hint?`<span class="hint">${esc(opts.hint)}</span>`:''}${err?`<span class="err">${esc(err)}</span>`:''}${ctrl}</div>`
}
function renderStep1(){
 const f=S.ui.form;if(!S.ui.calMonth)S.ui.calMonth=minDate().slice(0,7);
 const sel=f.date;const free=sel?freeFor(sel):0;const err=S.ui.errors.date||S.ui.errors.count;
 return `<div class="wiz-h"><h2>Πότε θα φτάσει το όχημα στο νησί;</h2><p class="muted">Επιλέξτε ημέρα με διαθέσιμες θέσεις. Κάθε όχημα δεσμεύει μία θέση απολύμανσης.</p></div>
 <div class="cal" id="calBox"><div class="cal-nav"><button type="button" class="btn secondary sm" data-action="calPrev" aria-label="Προηγούμενος μήνας">${ICON.arrowL}</button><h3 id="calTitle"></h3><button type="button" class="btn secondary sm" data-action="calNext" aria-label="Επόμενος μήνας">${ICON.arrowR}</button></div><div class="cal-grid" id="calGrid"></div>
 <div class="legend"><span>Ελεύθερες θέσεις</span><span class="few">Λίγες θέσεις</span><span class="full">Πλήρες (0)</span><span class="closed">Κλειστό (—) / εκτός περιόδου</span></div></div>
 ${err?`<p class="notice bad" style="margin-top:14px">${esc(err)}</p>`:''}
 <div class="sel-box" style="margin-top:16px"><div>${sel?`<b>${esc(fmtDL(sel))}</b><br><span class="small" id="selFree">${free===0?'Δεν υπάρχουν διαθέσιμες θέσεις':`Διαθέσιμες θέσεις: <b>${free}</b> από ${capFor(sel)}`}</span>`:'<b>Δεν έχετε επιλέξει ημερομηνία</b><br><span class="small muted">Πατήστε μια ημέρα στο ημερολόγιο ή στη λωρίδα επάνω.</span>'}</div>
 <div class="field"><label for="cnt">Οχήματα</label><div class="counter"><button type="button" data-action="countDec" ${f.count<=1?'disabled':''} aria-label="Λιγότερα">−</button><output id="cnt">${f.count}</output><button type="button" data-action="countInc" ${sel&&f.count>=free?'disabled':''} aria-label="Περισσότερα">+</button></div></div></div>
 <div class="wiz-foot"><span></span><button type="button" class="btn" data-action="next">Συνέχεια ${ICON.arrowR}</button></div>`
}
function renderCalInto(){
 const grid=$('#calGrid');if(!grid)return;const ym=S.ui.calMonth;const [y,m]=ym.split('-').map(Number);
 const title=$('#calTitle');if(title)title.textContent=`${MONTHS[m-1]} ${y}`;
 const first=`${ym}-01`;const lead=wdIndex(first);const days=new Date(y,m,0).getDate();const sel=S.ui.form?.date;const td=today();
 let h=WD.map(w=>`<div class="cal-wd">${w}</div>`).join('');
 for(let i=0;i<lead;i++)h+='<div class="cal-day blank"></div>';
 for(let d=1;d<=days;d++){const iso=`${ym}-${pad(d)}`;const st=dayState(iso);const dis=st==='off'||st==='closed'||st==='full';const lab=dayLabel(iso);const short=st==='off'?'':st==='closed'?'—':st==='full'?'0':String(freeFor(iso));
  h+=`<button type="button" class="cal-day ${st}${iso===sel?' selected':''}${iso===td?' today':''}" data-action="pickDate" data-date="${iso}" aria-label="${esc(fmtDL(iso))}${lab?' · '+esc(lab):' · μη διαθέσιμη'}" title="${esc(lab)}" ${dis?'aria-disabled="true" tabindex="-1"':''}><span class="dn">${d}</span><span class="st">${short}</span></button>`}
 grid.innerHTML=h;
 const prev=$('[data-action=calPrev]'),next=$('[data-action=calNext]');if(prev)prev.disabled=ym<=today().slice(0,7);if(next)next.disabled=ym>=maxDate().slice(0,7);
}
function refreshSlotLabels(){const f=S.ui.form;if(!f?.date)return;const el=$('#selFree');if(el){const free=freeFor(f.date);el.innerHTML=free===0?'Δεν υπάρχουν διαθέσιμες θέσεις':`Διαθέσιμες θέσεις: <b>${free}</b> από ${capFor(f.date)}`}const v=$('#vehFree');if(v)v.textContent=`Θέσεις για ${fmtD(f.date)}: ${f.vehicles.length} από ${freeFor(f.date)} διαθέσιμες`}
function renderStep2(){
 return `<div class="wiz-h"><h2>Στοιχεία εμπόρου</h2><p class="muted">Τα στοιχεία αποθηκεύονται στη συσκευή σας για την επόμενη δήλωση.</p></div>
 <div class="grid2">${fieldHtml('form.trader.name','Επωνυμία εμπόρου',{required:true,autocomplete:'organization',placeholder:'π.χ. Εμπορία Ζώων Α.Ε.'})}${fieldHtml('form.trader.afm','ΑΦΜ',{required:true,inputmode:'numeric',maxlength:9,hint:'9 ψηφία'})}${fieldHtml('form.trader.email','Email',{required:true,type:'email',autocomplete:'email',hint:'Εδώ θα λάβετε την επιβεβαίωση.'})}${fieldHtml('form.trader.phone','Τηλέφωνο',{required:true,type:'tel',inputmode:'tel',autocomplete:'tel',hint:'Κινητό ή σταθερό, 10 ψηφία'})}</div>
 <div class="wiz-foot"><button type="button" class="btn secondary" data-action="back">${ICON.arrowL} Πίσω</button><button type="button" class="btn" data-action="next">Συνέχεια ${ICON.arrowR}</button></div>`
}
function ferryOptions(kind,iso){const list=ferriesFor(kind,iso).map(f=>({v:f.id,l:`${f.from} ${f.dep} → ${f.to} ${f.arr}${f.operator?' · '+f.operator:''}${f.vessel?' ('+f.vessel+')':''}`,g:'Από '+f.from}));list.push({v:'other',l:'Άλλο δρομολόγιο / δεν το βρίσκω στη λίστα'});return list}
function ferryHint(kind,iso){const n=ferriesFor(kind,iso).length;if(!iso)return 'Επιλέξτε πρώτα ημερομηνία.';return n?`${n} δρομολόγι${n===1?'ο':'α'} για ${fmtD(iso)} (${fmtDL(iso).split(' ')[0]}).`:`Δεν υπάρχει καταχωρημένο δρομολόγιο για ${fmtD(iso)} — επιλέξτε «Άλλο δρομολόγιο».`}
function manualFerryHtml(p,side,v){const man=v[side+'FerryId']==='other';return `<div class="ferry-manual" id="${side}man_${p.match(/\d+/)[0]}" ${man?'':'hidden'}><div class="grid2">${fieldHtml(p+side+'Route',side==='arr'?'Περιγραφή δρομολογίου άφιξης':'Περιγραφή δρομολογίου αναχώρησης',{placeholder:'π.χ. Κυλλήνη → Πόρος, Levante',autocomplete:'off'})}${fieldHtml(p+side+'Time',side==='arr'?'Ώρα άφιξης πλοίου':'Ώρα αναχώρησης πλοίου',{type:'time'})}</div></div>`}
function fileBtn(action,idx,label,accept){return `<label class="file-btn">${ICON.up} ${esc(label)}<input type="file" accept="${accept}" data-action="${action}" data-idx="${idx}" aria-label="${esc(label)}"></label>`}
function verifyHtml(ver,opts={}){if(!ver)return '';const L=VERIFY_LABEL[ver.status]||VERIFY_LABEL.unverified;const m=ver.match||{};const keys=Object.keys(MATCH_LABEL).filter(k=>k in m);
 return `<div class="verify ${L.c}"><div class="row between" style="gap:6px"><b>${ver.status==='failed'?'✗':ver.status==='verified'?'✓':'!'} ${esc(L.l)}</b>${ver.code?`<span class="tiny muted">Κωδ. ${esc(ver.code)}</span>`:''}</div>
 ${(ver.problems||[]).map(x=>`<div class="vp">✗ ${esc(x)}</div>`).join('')}${(ver.warnings||[]).map(x=>`<div class="vw">! ${esc(x)}</div>`).join('')}
 ${keys.length&&!opts.compact?`<div class="vm">${keys.map(k=>`<span class="${m[k]?'y':'n'}">${m[k]?'✓':'✗'} ${esc(MATCH_LABEL[k])}</span>`).join('')}</div>`:''}</div>`}
function declarationHtml(v,i){
 const p=`form.vehicles.${i}.declaration`;const err=S.ui.errors[p];const f=S.files.vehicles[v.id];
 return `<div class="upload${err?' invalid':''}" id="decl_${i}"><span class="l">Υπεύθυνη δήλωση κτηνοτρόφου (gov.gr)</span>
 <span class="hint">Ο κτηνοτρόφος παραλαβής εκδίδει υπεύθυνη δήλωση μέσω gov.gr ότι θα παραδώσει τα παραπάνω ζώα και σας στέλνει το PDF. Ανεβάστε <b>μόνο το PDF του gov.gr</b> (όχι φωτογραφία, έως ${fmtSize(S.mode==='supabase'?MAX_FILE:MAX_FILE_DEMO)}). Η δήλωση ελέγχεται αυτόματα: γνησιότητα στο gov.gr και ταύτιση με τα στοιχεία της αίτησης (έμπορος, κτηνοτρόφος, εκτροφή, ζώα, όχημα, ημερομηνία). Κάθε δήλωση χρησιμοποιείται μία φορά.</span>
 ${err?`<span class="err">${esc(err)}</span>`:''}
 ${f?`<div class="file-row"><span class="ok">${ICON.check} Επισυνάφθηκε</span><b>${esc(f.name)}</b><span class="muted">${fmtSize(f.size)}</span><button type="button" class="btn ghost sm" data-action="fileClear" data-idx="${i}">${ICON.trash} Αφαίρεση</button></div>${f.checking?`<div class="verify"><span class="spin dark"></span> Έλεγχος της δήλωσης στο gov.gr…</div>`:f.check?verifyHtml(f.check):f.checkError?`<div class="verify warn"><b>! Ο αυτόματος έλεγχος δεν ολοκληρώθηκε</b><div class="vw">${esc(f.checkError)} Θα ελεγχθεί κατά την υποβολή.</div></div>`:''}`
     :`<div class="row">${fileBtn('fileDecl',i,'Επιλογή αρχείου PDF','application/pdf,.pdf')}<button type="button" class="btn ghost sm" data-action="declText" data-idx="${i}">${ICON.file} Κείμενο για τη δήλωση</button></div>`}
 </div>`}
function renderVehicle(v,i){
 const p=`form.vehicles.${i}.`;const n=S.ui.form.vehicles.length;
 return `<div class="veh" id="veh_${i}"><div class="veh-h"><h3>Όχημα ${i+1}</h3>${n>1?`<button type="button" class="btn ghost sm" data-action="removeVehicle" data-idx="${i}">${ICON.trash} Αφαίρεση</button>`:''}</div><div class="veh-b">
 <div class="grid2">${fieldHtml(p+'plate','Αριθμός κυκλοφορίας',{required:true,placeholder:'π.χ. ΚΕΖ 1234',autocomplete:'off'})}<div class="check trailer-add"><input type="checkbox" id="f_${p.replace(/\./g,'_')}trailer" data-bind="${p}trailer" ${v.trailer?'checked':''}><label for="f_${p.replace(/\./g,'_')}trailer">Το όχημα έχει ρυμουλκούμενο</label></div></div>
 <div id="trl_${i}" ${v.trailer?'':'hidden'}><div class="grid2">${fieldHtml(p+'trailerPlate','Πινακίδα ρυμουλκούμενου',{placeholder:'π.χ. ΡΥΜ 123',autocomplete:'off'})}</div></div>
 <div class="grid2">${fieldHtml(p+'transporterCode','Κωδικός μεταφορέα',{required:true,autocomplete:'off'})}${fieldHtml(p+'driverName','Ονοματεπώνυμο οδηγού',{required:true,autocomplete:'off'})}${fieldHtml(p+'driverPhone','Κινητό οδηγού',{required:true,type:'tel',inputmode:'tel',autocomplete:'off'})}${fieldHtml(p+'slaughterhouseCode','Κωδικός σφαγείου',{required:true,autocomplete:'off'})}</div>
 <div class="veh-sec">Παραλαβή ζώων</div>
 <div class="grid2">${fieldHtml(p+'farmerName','Όνομα κτηνοτρόφου',{required:true,autocomplete:'off'})}${fieldHtml(p+'farmCode','Κωδικός εκτροφής',{required:true,autocomplete:'off'})}${fieldHtml(p+'sheepGoats','Πρόβατα / Αίγες (αριθμός)',{type:'number',inputmode:'numeric',min:0,placeholder:'0'})}${fieldHtml(p+'lambsKids','Αρνιά / Ερίφια (αριθμός)',{type:'number',inputmode:'numeric',min:0,placeholder:'0'})}</div>
 <div class="total"><span>Σύνολο ζώων οχήματος</span><b id="tot_${i}" class="num">${vehicleTotal(v)}</b></div>
 ${declarationHtml(v,i)}
 <div class="veh-sec">Άφιξη στο νησί · ${esc(fmtD(S.ui.form.date))}</div>
 <div class="grid1">${fieldHtml(p+'arrFerryId','Δρομολόγιο πλοίου άφιξης',{type:'select',required:true,options:ferryOptions('arrival',S.ui.form.date),hint:ferryHint('arrival',S.ui.form.date)})}</div>
 ${manualFerryHtml(p,'arr',v)}
 <div class="veh-sec">Αναχώρηση από το νησί</div>
 <div class="grid2">${fieldHtml(p+'depDate','Ημερομηνία αναχώρησης',{type:'date',required:true,min:S.ui.form.date})}${fieldHtml(p+'depFerryId','Δρομολόγιο πλοίου αναχώρησης',{type:'select',required:true,options:ferryOptions('departure',v.depDate),hint:ferryHint('departure',v.depDate)})}</div>
 ${manualFerryHtml(p,'dep',v)}
 </div></div>`
}
function renderStep3(){
 const f=S.ui.form;f.vehicles.forEach(v=>{if(!v.depDate||v.depDate<f.date)v.depDate=f.date;if(!ferryOk(v.arrFerryId,f.date)){v.arrFerryId='';v.arrRoute='';v.arrTime=''}if(!ferryOk(v.depFerryId,v.depDate)){v.depFerryId='';v.depRoute='';v.depTime=''}});
 return `<div class="wiz-h"><h2>Οχήματα και ζώα</h2><p class="muted" id="vehFree">Θέσεις για ${esc(fmtD(f.date))}: ${f.vehicles.length} από ${freeFor(f.date)} διαθέσιμες</p></div>
 ${S.ui.errors._veh?`<p class="notice bad" style="margin-bottom:14px">${esc(S.ui.errors._veh)}</p>`:''}
 <div class="stack">${f.vehicles.map(renderVehicle).join('')}</div>
 <div class="row" style="margin-top:16px"><button type="button" class="btn secondary" data-action="addVehicle" ${f.vehicles.length>=freeFor(f.date)?'disabled':''}>${ICON.plus} Προσθήκη οχήματος</button><span class="small muted">${f.vehicles.length>=freeFor(f.date)?`Δεν υπάρχουν άλλες διαθέσιμες θέσεις για ${esc(fmtD(f.date))} (${freeFor(f.date)} ${freeFor(f.date)===1?'όχημα':'οχήματα'} το πολύ).`:`Μπορείτε να δηλώσετε έως ${freeFor(f.date)} οχήματα για ${esc(fmtD(f.date))}. Τα δρομολόγια του νέου οχήματος συμπληρώνονται από το προηγούμενο.`}</span></div>
 <div class="total" style="margin-top:16px"><span>Σύνολο ζώων αίτησης (${f.vehicles.length} ${f.vehicles.length===1?'όχημα':'οχήματα'})</span><b id="totAll" class="num">${reqTotals(f.vehicles).animals}</b></div>
 <div class="wiz-foot"><button type="button" class="btn secondary" data-action="back">${ICON.arrowL} Πίσω</button><button type="button" class="btn" data-action="next">Έλεγχος ${ICON.arrowR}</button></div>`
}
function reviewTable(vs){return `<div class="tbl-wrap"><table><thead><tr><th>#</th><th>Όχημα / οδηγός</th><th>Σφαγείο · εκτροφή</th><th>Ζώα</th><th>Άφιξη</th><th>Αναχώρηση</th></tr></thead><tbody>${vs.map((v,i)=>`<tr><td class="idx">${i+1}</td><td data-l="Όχημα ${i+1} / οδηγός"><b>${esc(v.plate)}</b>${v.trailer&&v.trailerPlate?`<br><span class="small">Ρυμουλκούμενο ${esc(v.trailerPlate)}</span>`:''}<br><span class="small">${esc(v.transporterCode)}</span><br><span class="small">${esc(v.driverName)} · ${esc(v.driverPhone)}</span></td><td data-l="Σφαγείο · εκτροφή"><span class="small">Σφαγείο ${esc(v.slaughterhouseCode)}</span><br><span class="small">${esc(v.farmerName)} · ${esc(v.farmCode)}</span>${(S.files.vehicles[v.id]||v.declaration)?`<br><span class="small" style="color:var(--ok);font-weight:700">ΥΔ: ${esc((S.files.vehicles[v.id]||v.declaration).name||'επισυνάφθηκε')}</span>`:''}</td><td class="num" data-l="Ζώα"><b>${vehicleTotal(v)}</b><br><span class="small">${num(v.sheepGoats)} πρόβ./αίγες<br>${num(v.lambsKids)} αρνιά/ερίφια</span></td><td class="small" data-l="Άφιξη">${esc(v.arrRoute)}<br>${esc(v.arrTime)}</td><td class="small" data-l="Αναχώρηση">${esc(fmtD(v.depDate))}<br>${esc(v.depRoute)}<br>${esc(v.depTime)}</td></tr>`).join('')}</tbody></table></div>`}
function renderStep4(){
 const f=S.ui.form;const t=reqTotals(f.vehicles);
 return `<div class="wiz-h"><h2>Έλεγχος και υποβολή</h2><p class="muted">Ελέγξτε τα στοιχεία. Μετά την υποβολή θα λάβετε κωδικό αίτησης.</p></div>
 <div class="rev"><div><h3>Άφιξη</h3><dl class="kv"><dt>Ημερομηνία</dt><dd>${esc(fmtDL(f.date))}</dd><dt>Οχήματα</dt><dd>${f.vehicles.length}</dd></dl></div>
 <div><h3>Έμπορος</h3><dl class="kv"><dt>Επωνυμία</dt><dd>${esc(f.trader.name)}</dd><dt>ΑΦΜ</dt><dd class="mono">${esc(f.trader.afm)}</dd><dt>Email</dt><dd>${esc(f.trader.email)}</dd><dt>Τηλέφωνο</dt><dd>${esc(f.trader.phone)}</dd></dl></div>
 <div><h3>Οχήματα</h3>${reviewTable(f.vehicles)}</div>
 <div class="total"><span>Σύνολο ζώων: πρόβατα/αίγες ${t.sheepGoats} · αρνιά/ερίφια ${t.lambsKids}</span><b class="num">${t.animals}</b></div>
 ${signatureHtml()}
 <label class="check"><input type="checkbox" data-bind="form.consent" ${f.consent?'checked':''}><span>Δηλώνω υπεύθυνα ότι τα στοιχεία είναι ακριβή, ότι τα οχήματα θα απολυμανθούν κατά την άφιξη και πριν την αναχώρηση και ότι θα σφραγιστούν από την Κτηνιατρική Υπηρεσία της Π.Ε. Κεφαλληνίας &amp; Ιθάκης.</span></label>
 ${S.ui.errors.consent?`<p class="err small" style="color:var(--bad);font-weight:700">${esc(S.ui.errors.consent)}</p>`:''}${S.ui.errors._submit?`<p class="notice bad">${esc(S.ui.errors._submit)}</p>`:''}</div>
 <div class="wiz-foot"><button type="button" class="btn secondary" data-action="back" ${S.ui.busy?'disabled':''}>${ICON.arrowL} Πίσω</button><button type="button" class="btn ok" data-action="submit" ${S.ui.busy?'disabled':''}>${S.ui.busy?'<span class="spin"></span> Υποβολή…':ICON.check+' Υποβολή αίτησης'}</button></div>`
}
function signatureHtml(){
 const tab=S.ui.sigTab||'sign';const sig=S.files.signature;const st=S.files.stamp;const err=S.ui.errors.signature||S.ui.errors.stamp;
 return `<div class="sig-box${err?' invalid':''}" id="sigBox"><h3>Υπογραφή και σφραγίδα εμπόρου</h3>
 <div class="stabs" role="tablist"><button type="button" role="tab" aria-selected="${tab==='sign'}" class="${tab==='sign'?'on':''}" data-action="sigTab" data-tab="sign">${ICON.pen} Υπογραφή${sig?' ✓':''}</button><button type="button" role="tab" aria-selected="${tab==='stamp'}" class="${tab==='stamp'?'on':''}" data-action="sigTab" data-tab="stamp">Σφραγίδα${st?' ✓':S.ui.errors.stamp?' ✗':''}</button></div>
 <div id="signPane" role="tabpanel" ${tab==='sign'?'':'hidden'}><p class="hint" style="margin-bottom:8px">Υπογράψτε μέσα στο πλαίσιο με το δάχτυλο (κινητό) ή το ποντίκι. Η υπογραφή είναι υποχρεωτική.</p>
  ${S.ui.errors.signature?`<p class="err small" style="color:var(--bad);font-weight:700;margin-bottom:8px">${esc(S.ui.errors.signature)}</p>`:''}
  <div class="sig-wrap"><canvas class="sig-canvas${sig?' has':''}" id="sigCanvas" aria-label="Πλαίσιο υπογραφής"></canvas><div class="ph" id="sigPh" ${sig?'hidden':''}>Υπογράψτε εδώ</div></div>
  <div class="row" style="margin-top:8px"><button type="button" class="btn secondary sm" data-action="sigClear">${ICON.trash} Καθαρισμός</button></div></div>
 <div id="stampPane" role="tabpanel" ${tab==='stamp'?'':'hidden'}><p class="hint" style="margin-bottom:8px">Ανεβάστε φωτογραφία ή εικόνα της σφραγίδας της επιχείρησης. Η σφραγίδα είναι υποχρεωτική.</p>
  ${S.ui.errors.stamp?`<p class="err small" style="color:var(--bad);font-weight:700;margin-bottom:8px">${esc(S.ui.errors.stamp)}</p>`:''}
  ${st?`<div class="file-row"><img class="stamp-img" src="${st.preview}" alt="Σφραγίδα"><b>${esc(st.name)}</b><span class="muted">${fmtSize(st.size)}</span><button type="button" class="btn ghost sm" data-action="stampClear">${ICON.trash} Αφαίρεση</button></div>`:`<div class="row">${fileBtn('stampFile',0,'Επιλογή εικόνας σφραγίδας','image/*')}</div>`}</div>
 </div>`}
function renderSuccess(r){
 const st=STATUS[r.status];const n=S.ui.notify;
 let mail;
 if(S.mode==='supabase'){mail=n===null||n===undefined?'<span class="spin dark"></span> Αποστολή αντιγράφου στο πρωτόκολλο…':n.sent?`Αντίγραφο στάλθηκε με email στο πρωτόκολλο της Π.Ε. Κεφαλληνίας &amp; Ιθάκης${n.traderSent?' και επιβεβαίωση στο email σας':''}.`:'Η αίτηση καταχωρήθηκε και θα διαβιβαστεί στο πρωτόκολλο της Π.Ε. Κεφαλληνίας &amp; Ιθάκης από την Υπηρεσία.'}
 else mail=`Αντίγραφο διαβιβάζεται στο πρωτόκολλο της Π.Ε. Κεφαλληνίας &amp; Ιθάκης${S.settings.protocolEmail?' ('+esc(S.settings.protocolEmail)+')':''}.`;
 return `<div class="panel-confirm"><h2>Η αίτηση υποβλήθηκε</h2><div class="sub">Κωδικός αίτησης</div><div class="code">${esc(r.code)}</div><div class="sub">${esc(fmtDL(r.arrivalDate))} · ${r.vehicles.length} ${r.vehicles.length===1?'όχημα':'οχήματα'} · ${r.totals.animals} ζώα</div></div>
 <div class="card-body stack"><div class="row between"><span class="tag ${st.c}">${st.l}</span><span class="small muted">Υποβολή ${esc(fmtDT(r.createdAt))}</span></div>
 <div class="notice info"><b>Τι ακολουθεί:</b> ${r.status==='approved'?'Η αίτηση εγκρίθηκε αυτόματα γιατί υπήρχαν διαθέσιμες θέσεις.':'Η Υπηρεσία θα ελέγξει την αίτηση και θα την εγκρίνει.'} ${mail} Κατά την άφιξη, το όχημα περνά πρώτα από τον σταθμό απολύμανσης.</div>
 ${(r.vehicles||[]).some(v=>v.declaration?.verify)?`<div class="stack" style="gap:6px">${(r.vehicles||[]).map((v,i)=>v.declaration?.verify?`<div class="small"><b>Όχημα ${i+1} · ${esc(v.plate)}</b> – υπεύθυνη δήλωση κτηνοτρόφου: ${esc((VERIFY_LABEL[v.declaration.verify.status]||VERIFY_LABEL.unverified).l)}${v.declaration.verify.warnings?.length?' ('+esc(v.declaration.verify.warnings.join(' '))+')':''}</div>`:'').join('')}</div>`:''}
 <p class="small muted">Κρατήστε τον κωδικό: με αυτόν και τον ΑΦΜ σας παρακολουθείτε την πορεία της αίτησης στην καρτέλα «Η αίτησή μου».${attachmentsOf(r).length?` Συνημμένα που καταχωρήθηκαν: ${attachmentsOf(r).length} (${attachmentsOf(r).map(a=>a.kind==='declaration'?'υπεύθυνη δήλωση':a.kind==='signature'?'υπογραφή':'σφραγίδα').join(', ')}).`:''}</p>
 <div class="row"><button type="button" class="btn secondary" data-action="copyCode" data-code="${esc(r.code)}">${ICON.copy} Αντιγραφή κωδικού</button><button type="button" class="btn secondary" data-action="printReq" data-code="${esc(r.code)}" data-own="1">${ICON.print} Εκτύπωση / PDF</button><button type="button" class="btn secondary" data-action="goStatus" data-code="${esc(r.code)}" data-afm="${esc(r.trader.afm)}">Παρακολούθηση αίτησης</button><button type="button" class="btn" data-action="newRequest">${ICON.plus} Νέα δήλωση</button></div></div>`
}
async function submitRequest(){
 if(S.ui.busy)return;const f=S.ui.form;
 if(!validateStep(4)){renderNew();return}
 for(const s of [1,2,3]){if(!validateStep(s)){S.ui.step=s;renderNew();toast('Υπάρχουν στοιχεία που χρειάζονται διόρθωση.','bad');return}}
 S.ui.busy=true;S.ui.errors={};renderNew();
 try{
  const locked=await Store.lock(f.date);
  const used=await Store.freshUsage(f.date);const cap=capFor(f.date);
  if(!locked&&S.mode==='db'){await sleep(500)}
  if(used+f.vehicles.length>cap){S.ui.errors._submit=`Οι θέσεις για ${fmtD(f.date)} μόλις συμπληρώθηκαν (διαθέσιμες: ${Math.max(0,cap-used)}). Επιλέξτε άλλη ημέρα ή λιγότερα οχήματα.`;S.ui.busy=false;renderNew();return}
  const now=new Date().toISOString();const code=makeCode(f.date);
  const files=await uploadFiles(code,f);
  f.vehicles.forEach(v=>{applyFerry(v,'arr');applyFerry(v,'dep')});const vehicles=f.vehicles.map(v=>({...clone(v),declaration:files.vehicles[v.id]||null,plate:v.plate.trim().toUpperCase(),trailerPlate:v.trailer?String(v.trailerPlate||'').trim().toUpperCase():'',trailer:!!(v.trailer&&String(v.trailerPlate||'').trim()),sheepGoats:num(v.sheepGoats),lambsKids:num(v.lambsKids),total:vehicleTotal(v),stages:{arrival:{done:false,at:'',ref:'',by:''},loading:{done:false,at:'',ref:'',by:''},departure:{done:false,at:'',ref:'',by:''}}}));
  const auto=!!S.settings.autoApprove;
  let req={code,createdAt:now,updatedAt:now,status:auto?'approved':'submitted',arrivalDate:f.date,trader:{name:f.trader.name.trim(),afm:f.trader.afm.trim(),email:f.trader.email.trim(),phone:f.trader.phone.trim()},vehicles,totals:reqTotals(vehicles),history:[{at:now,by:'έμπορος',action:'Υποβολή αίτησης',note:''}].concat(auto?[{at:now,by:'σύστημα',action:'Αυτόματη έγκριση',note:'Υπήρχαν διαθέσιμες θέσεις'}]:[]),adminNote:'',rejectReason:'',protocolEmail:{status:'pending',sentAt:'',by:''},source:'web',demo:false,files:{signature:files.signature,stamp:files.stamp}};
  let ok;
  if(S.mode==='supabase'){S.ui.busyMsg='Έλεγχος υπεύθυνων δηλώσεων στο gov.gr…';const b=$('[data-action=submit]');if(b)b.innerHTML=`<span class="spin"></span> ${esc(S.ui.busyMsg)}`;
   try{const res=await Store.submitRequest(reqToRow(req));if(res?.row)req=rowToReq(res.row);ok=true}
   catch(e){const d=e.body||{};S.ui.busy=false;S.ui.busyMsg='';
    if(d.error==='DECLARATION'&&Array.isArray(d.problems)){d.problems.forEach(pr=>{const v=f.vehicles[pr.vehicle];if(v){const fl=S.files.vehicles[v.id];if(fl){fl.check={status:'failed',ok:false,problems:pr.problems||[],warnings:pr.warnings||[]};fl.checking=false}S.ui.errors[`form.vehicles.${pr.vehicle}.declaration`]='Η υπεύθυνη δήλωση δεν έγινε δεκτή: '+(pr.problems||[]).join(' ')}});S.ui.step=3;renderNew();toast('Κάποια υπεύθυνη δήλωση δεν έγινε δεκτή. Δείτε τα μηνύματα στο όχημα.','bad');window.scrollTo({top:0,behavior:'smooth'});return}
    S.ui.errors._submit=SB_ERR[d.code]||SB_ERR[d.error]||(d.detail?sbMessage({message:d.detail}):'')||'Η υποβολή δεν ολοκληρώθηκε. Δοκιμάστε ξανά.';renderNew();return}}
  else ok=await Store.write('requests',code,req);
  if(!ok){S.ui.errors._submit='Η αίτηση δεν αποθηκεύτηκε. Δοκιμάστε ξανά.';S.ui.busy=false;renderNew();return}
  try{localStorage.setItem(LS_TRADER,JSON.stringify(req.trader))}catch(e){}
  S.ui.submitted=req;S.ui.notify=S.mode==='supabase'?null:undefined;S.ui.busy=false;S.ui.busyMsg='';S.ui.form=null;S.ui.step=1;S.ui.sigTab='sign';renderNew();window.scrollTo({top:0,behavior:'smooth'});
  if(S.mode==='supabase'){Store.notify(code).then(res=>{S.ui.notify=res;if(S.ui.submitted?.code===code)renderNew();Store.loadPublic().catch(()=>{})})}
 }catch(e){console.error(e);S.ui.errors._submit=e&&e.userMessage?e.userMessage:'Απρόσμενο σφάλμα. Δοκιμάστε ξανά.';S.ui.busy=false;S.ui.busyMsg='';renderNew()}
}
/* Μεταφόρτωση συνημμένων: Supabase Storage (bucket attachments/<κωδικός>/…) ή ενσωμάτωση ως data URL στις δοκιμαστικές εκδόσεις */
async function uploadFiles(code,f){
 const out={vehicles:{},signature:null,stamp:null};
 const items=[];f.vehicles.forEach((v,i)=>{const d=S.files.vehicles[v.id];if(d)items.push({key:['vehicles',v.id],path:`${code}/oxima-${i+1}-ypeythyni-dilosi.${d.ext}`,f:d})});
 if(S.files.signature)items.push({key:['signature'],path:`${code}/ypografi.png`,f:S.files.signature});
 if(S.files.stamp)items.push({key:['stamp'],path:`${code}/sfragida.${S.files.stamp.ext}`,f:S.files.stamp});
 let n=0;
 for(const it of items){n++;S.ui.busyMsg=`Μεταφόρτωση αρχείων ${n}/${items.length}…`;const b=$('[data-action=submit]');if(b)b.innerHTML=`<span class="spin"></span> ${esc(S.ui.busyMsg)}`;
  const meta={name:it.f.name,type:it.f.type,size:it.f.size};
  if(S.mode==='supabase'){const blob=it.f.blob||dataURLtoBlob(it.f.data);const {error}=await Store.sb.storage.from('attachments').upload(it.path,blob,{contentType:it.f.type,upsert:false});
   if(error){const e=new Error(error.message||'upload');e.userMessage='Η μεταφόρτωση του αρχείου «'+it.f.name+'» απέτυχε ('+(error.message||error.statusCode||'σφάλμα')+'). Δοκιμάστε ξανά ή μικρότερο αρχείο.';throw e}
   meta.path=it.path}
  else meta.data=it.f.data||(it.f.blob?await readAsDataURL(it.f.blob):null);
  if(it.key[0]==='vehicles')out.vehicles[it.key[1]]=meta;else out[it.key[0]]=meta}
 return out
}
function makeCode(date){const al='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';const a=crypto.getRandomValues(new Uint8Array(4));for(const b of a)s+=al[b%al.length];return `KEF-${date.slice(2).replace(/-/g,'')}-${s}`}

/* ====================== η αίτησή μου ====================== */
function renderStatus(){
 const q=S.ui.statusQ;const r=S.ui.statusResult;
 let h=`<div class="card"><div class="card-body stack"><div class="wiz-h"><h2>Παρακολούθηση αίτησης</h2><p class="muted">Δώστε τον κωδικό που λάβατε κατά την υποβολή και τον ΑΦΜ σας.</p></div>
 <form id="statusForm" class="grid2"><div class="field"><label for="sq_code">Κωδικός αίτησης</label><input id="sq_code" type="text" data-bind="statusQ.code" value="${esc(q.code)}" placeholder="KEF-…" autocapitalize="characters" autocomplete="off"></div><div class="field"><label for="sq_afm">ΑΦΜ</label><input id="sq_afm" type="text" inputmode="numeric" maxlength="9" data-bind="statusQ.afm" value="${esc(q.afm)}"></div>
 <div class="row end" style="grid-column:1/-1"><button type="submit" class="btn" id="lookupBtn" ${S.ui.busy?'disabled':''}>${S.ui.busy?'<span class="spin"></span>':''} Αναζήτηση</button></div></form>
 ${S.ui.statusMsg?`<p class="notice ${S.ui.statusMsg.c}">${esc(S.ui.statusMsg.t)}</p>`:''}</div></div>`;
 if(r){const st=STATUS[r.status];const cancellable=['submitted','approved'].includes(r.status)&&r.arrivalDate>=today();
  h+=`<div class="card" style="margin-top:16px"><div class="card-body stack"><div class="row between"><div><span class="tiny muted">Αίτηση</span><h2 style="font-size:24px">${esc(r.code)}</h2></div><span class="tag ${st.c}">${st.l}</span></div>
  <dl class="kv"><dt>Άφιξη στο νησί</dt><dd>${esc(fmtDL(r.arrivalDate))}</dd><dt>Έμπορος</dt><dd>${esc(r.trader.name)} · ΑΦΜ ${esc(r.trader.afm)}</dd><dt>Οχήματα / ζώα</dt><dd>${r.vehicles.length} / ${r.totals?.animals||0}</dd><dt>Υποβλήθηκε</dt><dd>${esc(fmtDT(r.createdAt))}</dd>${r.rejectReason?`<dt>Αιτιολογία</dt><dd>${esc(r.rejectReason)}</dd>`:''}${r.adminNote?`<dt>Σημείωση Υπηρεσίας</dt><dd>${esc(r.adminNote)}</dd>`:''}<dt>Υπογραφή / σφραγίδα</dt><dd>${r.files?.signature?'υπογραφή ✓':'—'}${r.files?.stamp?' · σφραγίδα ✓':''}</dd></dl>
  <div class="stack">${r.vehicles.map((v,i)=>`<div class="vcard"><div class="vcard-h"><b>Όχημα ${i+1} · ${esc(plateLabel(v))}</b><span class="small muted">${esc(v.driverName)} · ${esc(v.driverPhone)}</span></div><dl class="kv"><dt>Άφιξη</dt><dd>${esc(v.arrRoute)} · ${esc(v.arrTime)}</dd><dt>Αναχώρηση</dt><dd>${esc(fmtD(v.depDate))} · ${esc(v.depRoute)} · ${esc(v.depTime)}</dd><dt>Ζώα</dt><dd>${vehicleTotal(v)} (${num(v.sheepGoats)} πρόβατα/αίγες, ${num(v.lambsKids)} αρνιά/ερίφια)</dd><dt>Υπεύθυνη δήλωση</dt><dd>${v.declaration?(esc(v.declaration.name||'επισυνάφθηκε')+(v.declaration.verify?' · '+esc((VERIFY_LABEL[v.declaration.verify.status]||VERIFY_LABEL.unverified).l):'')):'<span class="muted">—</span>'}</dd></dl><div class="stages">${STAGES.map(s=>{const g=v.stages?.[s.k]||{};return `<div class="stage ${g.done?'done':''}"><span class="m">${g.done?ICON.check:''}</span><span>${s.l}${g.done?`<small>${esc(fmtDT(g.at))}${g.ref?' · '+esc(s.s)+' '+esc(g.ref):''}</small>`:'<small>Εκκρεμεί</small>'}</span></div>`}).join('')}</div></div>`).join('')}</div>
  ${cancellable?`<div class="row end"><button type="button" class="btn danger" data-action="cancelOwn" data-code="${esc(r.code)}" data-afm="${esc(r.trader.afm)}">Ακύρωση αίτησης</button></div>`:''}</div></div>`}
 $('#statusWrap').innerHTML=h;
}
async function lookupStatus(silent){
 const code=(S.ui.statusQ.code||'').trim().toUpperCase().replace(/\s+/g,'');const afm=(S.ui.statusQ.afm||'').trim();
 S.ui.statusQ.code=code;
 if(S.mode==='supabase'){if(!code||!afm){S.ui.statusResult=null;S.ui.statusMsg=silent?null:{c:'warn',t:'Συμπληρώστε κωδικό και ΑΦΜ.'};renderStatus();return}
  S.ui.busy=true;renderStatus();try{const r=await Store.lookup(code,afm);S.ui.statusResult=r;S.ui.statusMsg=r?null:{c:'warn',t:'Δεν βρέθηκε αίτηση με αυτόν τον κωδικό και ΑΦΜ.'}}catch(e){S.ui.statusResult=null;S.ui.statusMsg={c:'bad',t:sbMessage(e)}}S.ui.busy=false;renderStatus();return}
 const r=S.requests[code];
 if(r&&r.trader?.afm===afm){S.ui.statusResult=r;S.ui.statusMsg=null}
 else{S.ui.statusResult=null;S.ui.statusMsg=silent?null:{c:'warn',t:!S.loaded.requests?'Η βάση δεδομένων δεν έχει φορτώσει ακόμη. Δοκιμάστε ξανά σε λίγο.':'Δεν βρέθηκε αίτηση με αυτόν τον κωδικό και ΑΦΜ.'}}
 renderStatus();
}
