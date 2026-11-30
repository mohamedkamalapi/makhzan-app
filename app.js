'use strict';
/* مخزني - two-warehouse inventory. Backend: Supabase RPC (wh_* functions). */
const SB='https://jkzdylpxbmpsypbxugau.supabase.co';
const KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpremR5bHB4Ym1wc3lwYnh1Z2F1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2MzcxMDIsImV4cCI6MjExMTIxMzEwMn0.A8p4f7y4BNeRDb5p_y3o-PmdDqy998VQg70HyupsI7Q';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const h=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const S={token:localStorage.getItem('wh_token')||'',D:null,wh:localStorage.getItem('wh_sel')||'',page:'dash',tab:{},f:{}};
let draft=null;

async function rpc(fn,args){
  let r;
  try{r=await fetch(SB+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'},body:JSON.stringify(args||{})});}
  catch(e){throw new Error('لا يوجد اتصال بالإنترنت')}
  let j=null;try{j=await r.json()}catch(e){}
  if(!r.ok){const m=(j&&(j.message||j.hint))||'تعذر تنفيذ العملية';throw new Error(m)}
  return j;
}
const op=(o,p)=>rpc('wh_do',{p_token:S.token,p_op:o,p:p||{}});

/* ---------- labels & helpers ---------- */
const TYPES={raw:'مواد خام',semi:'تصنيع',fin:'إنتاج'};
const TICON={raw:'ri-seedling-line',semi:'ri-flask-line',fin:'ri-gift-2-line'};
const SUBS={'in:supplier':'من مورد','in:mfg_return':'ناتج تصنيع','in:transfer':'تحويل وارد','in:adjust':'تسوية زيادة (جرد)',
 'out:branch':'إلى فرع','out:customer':'إلى عميل','out:mfg':'صرف للتصنيع','out:transfer':'تحويل صادر','out:adjust':'تسوية عجز (جرد)','out:damage':'تالف / هالك'};
const num=(n,d=3)=>{n=+n;if(!isFinite(n))return'0';return (Math.round(n*Math.pow(10,d))/Math.pow(10,d)).toLocaleString('en-US',{maximumFractionDigits:d})};
const todayStr=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fdate=s=>{if(!s)return'—';const [y,m,d]=String(s).slice(0,10).split('-');return+d+'/'+ +m+'/'+y};
const fdt=s=>{if(!s)return'';const d=new Date(s);return fdate(todayOf(d))+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const todayOf=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const daysTo=s=>{if(!s)return null;const a=new Date(todayStr()+'T00:00:00'),b=new Date(String(s).slice(0,10)+'T00:00:00');return Math.round((b-a)/864e5)};
function expState(exp){const d=daysTo(exp);if(d===null)return null;const nd=S.D?S.D.near_days:30;if(d<0)return{c:'exp',t:'منتهي منذ '+(-d)+' يوم',d};if(d<=nd)return{c:'near',t:d===0?'ينتهي اليوم':'ينتهي خلال '+d+' يوم',d};return{c:'ok',t:'صالح',d}}
const I=id=>S.D.items.find(x=>x.id===id)||{id,name:'(صنف محذوف)',type:'raw',unit:'قطعة'};
const W=id=>S.D.warehouses.find(x=>x.id===id)||{id,name:'؟'};
const P=id=>S.D.parties.find(x=>x.id===id);
const canEdit=w=>S.D.me.is_admin||S.D.access.some(a=>a.user_id===S.D.me.id&&a.wh_id===w&&a.role==='edit');
const anyEdit=()=>S.D.me.is_admin||S.D.access.some(a=>a.user_id===S.D.me.id&&a.role==='edit');
const myWh=()=>S.D.warehouses.filter(w=>canEdit(w.id));

/* ---- barcode (Code128-B) + auto code ---- */
const C128=['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
function barcodeSvg(code,hgt){code=String(code||'');if(!code)return'';const vals=[104];let sum=104;for(let i=0;i<code.length;i++){const v=code.charCodeAt(i)-32;if(v<0||v>94)return'';vals.push(v);sum+=v*(i+1)}vals.push(sum%103,106);let x=10,bars='';for(const v of vals){const p=C128[v];for(let j=0;j<p.length;j++){const w=+p[j];if(j%2===0)bars+=`<rect x="${x}" y="0" width="${w}" height="50"/>`;x+=w}}const W=x+10;return`<svg class="bc" viewBox="0 0 ${W} 50" preserveAspectRatio="none" style="height:${hgt||26}px" aria-label="باركود ${h(code)}"><rect width="${W}" height="50" fill="#fff"/><g fill="#000">${bars}</g></svg>`}
function genCode(){let m=100000;for(const i of S.D.items){if(/^\d{6,}$/.test(String(i.code||'')))m=Math.max(m,+i.code)}return String(m+1)}

function cbp(q,it){q=+q||0;const us=units(it);const out=[];let rest=q;for(const u of [...us].reverse()){if(u.f===1){out.push([num(Math.max(rest,0)),u.n]);continue}const n=Math.floor(rest/u.f+1e-9);out.push([num(n),u.n]);rest-=n*u.f}return`<div class="cbp">${out.map(o=>`<span><b>${o[0]}</b>${h(o[1])}</span>`).join('')}</div>`+(us.length>1?`<div class="stk">الإجمالي ${num(q)} ${h(it.unit)}</div>`:'')}
function unitChips(it){const us=units(it);const o=[`<span class="uc">قطعة${it.unit&&it.unit!=='قطعة'?' ('+h(it.unit)+')':''}</span>`];if(us.length>1)o.push(`<span class="uc">علبة = ${num(us[1].f)} قطعة</span>`);if(us.length>2)o.push(`<span class="uc">كرتونة = ${num(us[2].f/us[1].f)} علبة (${num(us[2].f)} قطعة)</span>`);else if(us.length===1)o.push(`<span class="uc off">بدون علبة / كرتونة</span>`);return o.join('')}
function units(it){const u=[{k:'p',n:it.unit||'قطعة',f:1}];if(+it.box_qty>0){u.push({k:'b',n:'علبة',f:+it.box_qty});if(+it.carton_boxes>0)u.push({k:'c',n:'كرتونة',f:+it.box_qty*+it.carton_boxes})}return u}
function fq(q,it){q=+q||0;const us=units(it);if(us.length===1)return num(q)+' '+us[0].n;if(q<=0)return'0 '+us[0].n;const parts=[];let rest=q;for(const u of [...us].reverse()){if(u.f===1){if(rest>1e-9)parts.push(num(rest)+' '+u.n);continue}const n=Math.floor(rest/u.f+1e-9);if(n>0){parts.push(num(n)+' '+u.n);rest-=n*u.f}}return parts.join(' + ')||('0 '+us[0].n)}
const stockOf=(w,it)=>S.D.lots.filter(l=>l.wh_id===w&&l.item_id===it).reduce((a,l)=>a+ +l.qty,0);
const lotsOf=(w,it)=>S.D.lots.filter(l=>l.wh_id===w&&l.item_id===it).sort((a,b)=>(a.exp_date||'9999')<(b.exp_date||'9999')?-1:1);
function itemFlags(w,it){const ls=lotsOf(w,it.id);let worst=null;const rk={ok:0,near:1,exp:2};for(const l of ls){const s=expState(l.exp_date);if(!s)continue;if(!worst||rk[s.c]>rk[worst.c])worst=s}const st=stockOf(w,it.id);const low=+it.min_qty>0&&st<+it.min_qty;return{worst,low,st}}
function toast(m,bad){const t=document.createElement('div');t.className='toast'+(bad?' bad':'');t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),bad?4200:2400)}
function busy(btn,on){if(btn)btn.disabled=on}

/* ---------- sheets ---------- */
function sheet(title,body,foot,onmount){
  closeSheet(true);
  const ov=document.createElement('div');ov.className='ov';ov.id='ov';
  ov.innerHTML=`<div class="sheet" role="dialog"><div class="sh"><h3>${title}</h3><button class="ib" data-a="close" aria-label="إغلاق"><i class="ri-close-line"></i></button></div><div class="sb">${body}</div>${foot?`<div class="sf">${foot}</div>`:''}</div>`;
  ov.addEventListener('mousedown',e=>{if(e.target===ov)closeSheet()});
  document.body.appendChild(ov);document.body.style.overflow='hidden';
  if(onmount)onmount(ov);return ov;
}
function closeSheet(keep){const o=$('#ov');if(o)o.remove();if(!keep)document.body.style.overflow=''}
function confirmBox(msg,okText='تأكيد',danger){
  return new Promise(res=>{
    const prev=$('#ov');const ov=document.createElement('div');ov.className='ov';ov.style.zIndex=80;
    ov.innerHTML=`<div class="sheet"><div class="sh"><h3>تأكيد</h3></div><div class="sb" style="font-size:15px">${msg}</div><div class="sf"><button class="btn ${danger?'dng':'pri'}" data-r="1">${okText}</button><button class="btn soft" data-r="0">إلغاء</button></div></div>`;
    ov.addEventListener('click',e=>{const b=e.target.closest('[data-r]');if(b||e.target===ov){ov.remove();res(b&&b.dataset.r==='1')}});
    document.body.appendChild(ov);
  });
}
async function run(btn,fn,okMsg){
  busy(btn,true);
  try{const r=await fn();if(okMsg)toast(okMsg);return r}
  catch(e){toast(e.message,true);return undefined}
  finally{busy(btn,false)}
}
async function reload(){
  const d=await rpc('wh_load',{p_token:S.token});S.D=d;
  if(!S.D.warehouses.find(w=>w.id===S.wh)){const m=myWh()[0]||S.D.warehouses[0];S.wh=m?m.id:''}
  localStorage.setItem('wh_sel',S.wh);
}

/* ---------- boot / auth ---------- */
async function boot(){
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
  try{
    if(S.token){await reload();return go('dash',true)}
  }catch(e){if(/اتصال/.test(e.message)){fatal(e.message);return}S.token='';localStorage.removeItem('wh_token')}
  authScreen();
}
function fatal(m){$('#root').innerHTML=`<div class="auth"><div class="logo">م</div><div class="err">${h(m)}</div><button class="btn pri" onclick="location.reload()">إعادة المحاولة</button></div>`;hideBoot()}
function hideBoot(){const b=$('#boot');if(b){b.classList.add('off');setTimeout(()=>b.remove(),400)}}
async function authScreen(){
  let setup=false;try{setup=await rpc('wh_needs_setup')}catch(e){return fatal(e.message)}
  $('#root').innerHTML=`<div class="auth"><div class="logo">م</div><h1>مخزني</h1><div class="sub">${setup?'إعداد النظام لأول مرة':'السلام عليكم، سجّل دخولك'}</div>
  <div class="welcome">${setup?'أنشئ حساب المالك. ستتحكم منه في المخازن والمستخدمين والصلاحيات.':'نظام جرد مخزنين مرتبطين: الوارد والصادر والتصنيع والصلاحية.'}</div>
  <form id="af">${setup?'<label class="f">الاسم<input class="inp" name="name" required autocomplete="name"></label>':''}
  <label class="f">اسم المستخدم<input class="inp" name="u" required autocomplete="username" autocapitalize="none" dir="ltr" style="text-align:right"></label>
  <label class="f">كلمة المرور<input class="inp" name="p" type="password" required autocomplete="${setup?'new-password':'current-password'}" dir="ltr" style="text-align:right"></label>
  <div class="err hide" id="ae"></div>
  <button class="btn pri blk" type="submit">${setup?'إنشاء حساب المالك':'تسجيل الدخول'}</button></form></div>`;
  hideBoot();
  $('#af').onsubmit=async e=>{
    e.preventDefault();const f=e.target,b=$('button',f),er=$('#ae');er.classList.add('hide');busy(b,true);
    try{
      const r=setup?await rpc('wh_setup',{p_name:f.name.value,p_user:f.u.value,p_pass:f.p.value}):await rpc('wh_login',{p_user:f.u.value,p_pass:f.p.value});
      S.token=r.token;localStorage.setItem('wh_token',S.token);await reload();go('dash',true);
    }catch(x){er.textContent=x.message;er.classList.remove('hide')}finally{busy(b,false)}
  };
}
async function logout(){if(!await confirmBox('تسجيل الخروج من هذا الجهاز؟','خروج'))return;try{await rpc('wh_logout',{p_token:S.token})}catch(e){}localStorage.removeItem('wh_token');S.token='';S.D=null;authScreen()}

/* ---------- shell ---------- */
const NAV=[['dash','لوحة التحكم','ri-dashboard-3-line'],['items','الأصناف','ri-archive-2-line'],['out','الصادر','ri-upload-2-line'],['in','الوارد','ri-download-2-line'],
 ['transfer','النقل بين المخزنين','ri-arrow-left-right-line'],['mfg','التصنيع','ri-flask-line'],['adjust','الجرد والتسوية','ri-scales-3-line'],['reports','التقارير','ri-bar-chart-2-line'],['parties','الموردون والعملاء','ri-contacts-book-line'],['settings','الإعدادات','ri-settings-3-line']];
const BNAV=['dash','items','out','in'];
function shell(){
  const title=(NAV.find(n=>n[0]===S.page)||[0,''])[1];
  const side=NAV.map(n=>`<button class="${S.page===n[0]?'on':''}" data-a="go" data-p="${n[0]}"><i class="${n[2]}"></i>${n[1]}</button>`).join('');
  const bn=BNAV.map(k=>{const n=NAV.find(x=>x[0]===k);return`<button class="${S.page===k?'on':''}" data-a="go" data-p="${k}"><i class="${n[2]}"></i>${n[1]}</button>`}).join('')+`<button class="${BNAV.includes(S.page)?'':'on'}" data-a="more"><i class="ri-apps-2-line"></i>المزيد</button>`;
  $('#root').innerHTML=`<div class="app"><aside class="side"><div class="brand"><div class="logo sm">م</div>مخزني</div>${side}<div class="sp"></div><div class="me">${h(S.D.me.name)}${S.D.me.is_admin?' · مالك':''}</div></aside>
  <div class="main"><div class="top"><h2>${title}</h2><button class="ib" data-a="refresh" aria-label="تحديث"><i class="ri-refresh-line"></i></button></div><div class="wrap" id="pg"></div></div></div><nav class="bnav">${bn}</nav>`;
}
function whSwitch(){
  return`<div class="whsw">${S.D.warehouses.map(w=>{const e=canEdit(w.id);return`<button class="whb ${w.id===S.wh?'on':''}" data-a="selwh" data-w="${w.id}"><b>${h(w.name)}</b><small>${e?'مخزنك · تعديل':'عرض فقط'}</small></button>`}).join('')}</div>`;
}
const viewOnly=()=>!canEdit(S.wh);
const roBanner=()=>viewOnly()?`<div class="banner"><i class="ri-eye-line"></i>أنت تعرض ${h(W(S.wh).name)} للعرض فقط. لا يمكنك التعديل عليه.</div>`:'';
function go(p,first){
  S.page=p;closeSheet();draft=null;shell();render();window.scrollTo(0,0);if(first)hideBoot();
}
function render(){const f=PAGES[S.page];const pg=$('#pg');pg.innerHTML=f();if(MOUNT[S.page])MOUNT[S.page](pg)}
function rerender(){const y=window.scrollY;shell();render();window.scrollTo(0,y)}

/* ---------- data helpers ---------- */
const docsOf=(w)=>S.D.docs.filter(d=>d.wh_id===w&&d.status==='ok');
function partyName(d){if(d.party_id){const p=P(d.party_id);return p?p.name:'—'}if(d.other_wh)return W(d.other_wh).name;return''}
function docLabel(d){return SUBS[d.dir+':'+d.sub]||d.sub}
function docRow(d,click=true){
  const n=d.lines.length;const icon=d.dir==='in'?'ri-download-2-line':'ri-upload-2-line';
  const names=d.lines.slice(0,2).map(l=>I(l.item_id).name).join('، ')+(n>2?' و'+(n-2)+' أخرى':'');
  const arrow=d.sub==='transfer'?(d.dir==='out'?' ← '+h(W(d.other_wh).name):' ← من '+h(W(d.other_wh).name)):(partyName(d)?' · '+h(partyName(d)):'');
  return`<button class="it" ${click?`data-a="doc" data-id="${d.id}"`:''}><div class="tile" style="${d.dir==='in'?'':'background:#e2f5fa;color:#0b94b8'}"><i class="${icon}"></i></div><div class="mid"><b>${docLabel(d)}${arrow}</b><span>${h(names)}</span></div><div class="end">#${d.no}<br><span class="stk">${fdate(d.date)}</span></div></button>`;
}
function kpi(cls,icon,n,l,s,act){return`<${act?'button':'div'} class="kpi ${cls}" ${act?`data-a="${act}"`:''}><div class="ic"><i class="${icon}"></i></div><div class="n">${n}</div><div class="l">${l}</div>${s?`<div class="s">${s}</div>`:''}</${act?'button':'div'}>`}

/* ---------- PAGES ---------- */
const PAGES={},MOUNT={};

PAGES.dash=()=>{
  const w=S.wh,D=S.D,items=D.items;
  const withStock=items.filter(i=>stockOf(w,i.id)>0);
  const byType=t=>withStock.filter(i=>i.type===t).length;
  const ls=D.lots.filter(l=>l.wh_id===w);
  const near=ls.filter(l=>{const s=expState(l.exp_date);return s&&s.c==='near'});
  const exp=ls.filter(l=>{const s=expState(l.exp_date);return s&&s.c==='exp'});
  const low=items.filter(i=>+i.min_qty>0&&stockOf(w,i.id)<+i.min_qty);
  const td=todayStr();const dw=docsOf(w);
  const inT=dw.filter(d=>d.dir==='in'&&d.date===td).length,outT=dw.filter(d=>d.dir==='out'&&d.date===td).length;
  const open=D.runs.filter(r=>r.wh_id===w&&r.status==='open').length;
  // chart
  const days=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);days.push(todayOf(d))}
  const cnt=days.map(x=>[dw.filter(d=>d.dir==='in'&&d.date===x).length,dw.filter(d=>d.dir==='out'&&d.date===x).length]);
  const mx=Math.max(1,...cnt.flat());
  const dn=['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'];
  const chart=`<div class="bar">${days.map((x,i)=>`<div class="c"><div class="bb"><i style="height:${Math.max(3,cnt[i][0]/mx*88)}px;background:#1b5fd1"></i><i style="height:${Math.max(3,cnt[i][1]/mx*88)}px;background:#0b94b8"></i></div><small>${dn[new Date(x+'T00:00:00').getDay()]}</small></div>`).join('')}</div><div class="lg"><span><i style="background:#1b5fd1"></i>وارد</span><span><i style="background:#0b94b8"></i>صادر</span></div>`;
  const nearItems=[...ls].filter(l=>{const s=expState(l.exp_date);return s&&s.c!=='ok'}).sort((a,b)=>a.exp_date<b.exp_date?-1:1).slice(0,6);
  const nearHtml=nearItems.length?nearItems.map(l=>{const it=I(l.item_id),s=expState(l.exp_date);return`<button class="it" data-a="item" data-id="${it.id}"><div class="tile" style="background:var(${s.c==='exp'?'--redt':'--orgt'});color:var(--${s.c==='exp'?'red':'org'})"><i class="ri-timer-line"></i></div><div class="mid"><b>${h(it.name)}</b><span>${fq(l.qty,it)} · ينتهي ${fdate(l.exp_date)}</span></div><div class="end"><span class="tag ${s.c}">${s.t}</span></div></button>`}).join(''):`<div class="empty"><i class="ri-shield-check-line"></i>لا توجد أصناف قاربت على الانتهاء</div>`;
  const lowHtml=low.length?low.slice(0,6).map(it=>`<button class="it" data-a="item" data-id="${it.id}"><div class="tile" style="background:var(--indt);color:var(--ind)"><i class="ri-arrow-down-circle-line"></i></div><div class="mid"><b>${h(it.name)}</b><span>الحد الأدنى ${fq(it.min_qty,it)}</span></div><div class="end">${fq(stockOf(w,it.id),it)}</div></button>`).join(''):`<div class="empty"><i class="ri-checkbox-circle-line"></i>كل الأصناف فوق الحد الأدنى</div>`;
  const recent=dw.slice(0,7);
  const recHtml=recent.length?recent.map(d=>docRow(d)).join(''):`<div class="empty"><i class="ri-inbox-line"></i>لا توجد حركات بعد. ابدأ من الوارد.</div>`;
  const cmp=D.warehouses.map(x=>{const l2=D.lots.filter(l=>l.wh_id===x.id);const n=items.filter(i=>stockOf(x.id,i.id)>0).length;const nn=l2.filter(l=>{const s=expState(l.exp_date);return s&&s.c==='near'}).length;const ee=l2.filter(l=>{const s=expState(l.exp_date);return s&&s.c==='exp'}).length;
    return`<button class="it" data-a="selwh" data-w="${x.id}"><div class="tile"><i class="ri-building-2-line"></i></div><div class="mid"><b>${h(x.name)}</b><span>${n} صنف به رصيد · ${nn} قاربت · ${ee} منتهية</span></div><div class="end"><span class="tag ${canEdit(x.id)?'':'gray'}">${canEdit(x.id)?'تعديل':'عرض'}</span></div></button>`}).join('');
  const hr=new Date().getHours();const gr=hr<12?'صباح الخير':'مساء الخير';
  return `${whSwitch()}${roBanner()}
  <div class="card" style="background:linear-gradient(145deg,#2f7bf0,#123f95);color:#fff;border:0"><div style="font-size:13px;opacity:.85">${gr}</div><div style="font-size:20px;font-weight:500">${h(S.D.me.name)}</div><div style="font-size:13px;opacity:.85;margin-top:2px">${h(W(w).name)} · ${fdate(td)}</div></div>
  <div class="grid">
   ${kpi('k-b','ri-archive-2-line',withStock.length,'أصناف بها رصيد',`من ${items.length} صنف`,'go_items')}
   ${kpi('k-g','ri-seedling-line',byType('raw'),'مواد خام','','go_items_raw')}
   ${kpi('k-c','ri-flask-line',byType('semi'),'تصنيع','','go_items_semi')}
   ${kpi('k-i','ri-gift-2-line',byType('fin'),'إنتاج','','go_items_fin')}
   ${kpi('k-o','ri-timer-line',near.length,'قاربت على الانتهاء',`خلال ${D.near_days} يوم`,'go_exp')}
   ${kpi('k-r','ri-error-warning-line',exp.length,'منتهية الصلاحية','','go_exp')}
   ${kpi('k-i','ri-arrow-down-circle-line',low.length,'تحت الحد الأدنى','','go_items_low')}
   ${kpi('k-d','ri-flask-fill',open,'جونش قيد التصنيع','','go_mfg')}
   ${kpi('k-b','ri-download-2-line',inT,'وارد اليوم','حركات','go_in')}
   ${kpi('k-c','ri-upload-2-line',outT,'صادر اليوم','حركات','go_out')}
  </div>
  <div class="two"><div class="card" style="margin-top:12px"><h3><i class="ri-bar-chart-grouped-line"></i>حركة آخر 7 أيام</h3>${chart}</div>
  <div class="card" style="margin-top:12px"><h3><i class="ri-links-line"></i>المخزنان المرتبطان</h3><div class="list">${cmp}</div></div></div>
  <div class="two"><div class="card"><h3><i class="ri-timer-line"></i>الصلاحية</h3><div class="list">${nearHtml}</div></div>
  <div class="card"><h3><i class="ri-arrow-down-circle-line"></i>تحت الحد الأدنى</h3><div class="list">${lowHtml}</div></div></div>
  <div class="card"><h3><i class="ri-history-line"></i>آخر الحركات</h3><div class="list">${recHtml}</div></div>`;
};

/* items */
PAGES.items=()=>{
  const w=S.wh,f=S.f.items||(S.f.items={q:'',t:'all'});
  const chips=[['all','الكل'],['raw','مواد خام'],['semi','تصنيع'],['fin','إنتاج'],['low','تحت الحد'],['exp','صلاحية']].map(c=>`<button class="chip ${f.t===c[0]?'on':''}" data-a="itf" data-t="${c[0]}">${c[1]}</button>`).join('');
  return`${whSwitch()}${roBanner()}<div class="search"><i class="ri-search-line"></i><input class="inp" id="iq" placeholder="ابحث باسم الصنف أو الكود" value="${h(f.q)}"></div><div class="chips">${chips}</div>
  ${anyEdit()?`<button class="btn pri blk" data-a="item_new" style="margin-bottom:12px"><i class="ri-add-line"></i>إضافة صنف جديد</button>`:''}<div id="ilist">${itemsList()}</div>`;
};
function itemsList(){
  const w=S.wh,f=S.f.items;let arr=S.D.items.filter(i=>{
    if(f.q&&!(i.name+' '+(i.code||'')).includes(f.q.trim()))return false;
    if(['raw','semi','fin'].includes(f.t)&&i.type!==f.t)return false;
    const fl=itemFlags(w,i);if(f.t==='low'&&!fl.low)return false;if(f.t==='exp'&&!(fl.worst&&fl.worst.c!=='ok'))return false;return true});
  if(!arr.length)return`<div class="empty"><i class="ri-archive-2-line"></i>${S.D.items.length?'لا توجد نتائج':'لا توجد أصناف بعد'}</div>`;
  return`<div class="card list" style="padding:4px 14px">${arr.map(i=>{const fl=itemFlags(w,i);
    return`<button class="it" data-a="item" data-id="${i.id}"><div class="tile"><i class="${TICON[i.type]}"></i></div><div class="mid"><b>${h(i.name)}</b><span>${TYPES[i.type]}${i.code?' · '+h(i.code):''}${fl.worst?` · <span class="tag ${fl.worst.c}">${fl.worst.t}</span>`:''}${fl.low?' <span class="tag low">تحت الحد</span>':''}</span>${i.code?`<div class="bcw">${barcodeSvg(i.code,26)}</div>`:''}<div class="ulin">${unitChips(i)}</div></div><div class="end">${cbp(fl.st,i)}</div></button>`}).join('')}</div>`;
}
MOUNT.items=pg=>{$('#iq').oninput=e=>{S.f.items.q=e.target.value;$('#ilist').innerHTML=itemsList()}};

function itemSheet(id){
  const it=I(id),w=S.wh;const other=S.D.warehouses.filter(x=>x.id!==w);
  const ls=lotsOf(w,id);
  const lots=ls.length?`<div class="tbl-w"><table class="tbl"><tr><th>الكمية</th><th>تاريخ الإنتاج</th><th>تاريخ الانتهاء</th><th>الحالة</th></tr>${ls.map(l=>{const s=expState(l.exp_date);return`<tr><td>${fq(l.qty,it)}</td><td>${fdate(l.prod_date)}</td><td>${fdate(l.exp_date)}</td><td>${s?`<span class="tag ${s.c}">${s.t}</span>`:'<span class="tag gray">بدون صلاحية</span>'}</td></tr>`}).join('')}</table></div>`:`<div class="empty" style="padding:16px"><i class="ri-inbox-line"></i>لا يوجد رصيد في ${h(W(w).name)}</div>`;
  const oth=other.map(x=>`<div class="kv"><span>${h(x.name)} (عرض)</span><b>${fq(stockOf(x.id,id),it)}</b></div>`).join('');
  const hist=S.D.docs.filter(d=>d.status==='ok'&&d.wh_id===w&&d.lines.some(l=>l.item_id===id)).slice(0,12).map(d=>{const q=d.lines.filter(l=>l.item_id===id).reduce((a,l)=>a+ +l.qty,0);return`<div class="kv"><span>${docLabel(d)} · ${fdate(d.date)}</span><b>${d.dir==='in'?'+':'−'} ${fq(q,it)}</b></div>`}).join('')||'<div class="stk">لا توجد حركات</div>';
  const un=units(it).map(u=>u.k==='p'?'':`1 ${u.n} = ${num(u.f)} ${it.unit}`).filter(Boolean).join(' · ')||'وحدة واحدة فقط';
  const foot=anyEdit()?`<button class="btn soft" data-a="item_edit" data-id="${id}"><i class="ri-edit-line"></i>تعديل</button>${S.D.me.is_admin?`<button class="btn dng" data-a="item_del" data-id="${id}"><i class="ri-delete-bin-line"></i>حذف</button>`:''}`:'';
  sheet(h(it.name),`<div class="sum"><span class="tag">${TYPES[it.type]}</span>${it.code?`<span class="tag gray">كود ${h(it.code)}</span>`:''}${+it.weight_g?`<span class="tag gray">${num(it.weight_g)} جم</span>`:''}</div>${it.code?`<div class="bcbig">${barcodeSvg(it.code,70)}</div>`:''}
  <div class="kv"><span>الرصيد في ${h(W(w).name)}</span><b>${fq(stockOf(w,id),it)}</b></div>${oth}<div class="kv"><span>الوحدات</span><span class="ulin" style="margin:0">${unitChips(it)}</span></div>${+it.min_qty>0?`<div class="kv"><span>الحد الأدنى</span><span>${fq(it.min_qty,it)}</span></div>`:''}
  <div class="sec">الدفعات والصلاحية</div>${lots}<div class="sec">آخر الحركات</div>${hist}`,foot);
}
function itemForm(id){
  const it=id?I(id):{type:'raw',unit:'قطعة'};
  sheet(id?'تعديل الصنف':'صنف جديد',`<div class="frow"><label class="f">اسم الصنف<input class="inp" id="if_name" value="${h(it.name||'')}"></label></div>
  <div class="frow c2"><label class="f">النوع<select class="inp" id="if_type">${Object.entries(TYPES).map(([k,v])=>`<option value="${k}" ${it.type===k?'selected':''}>${v}</option>`).join('')}</select></label><label class="f">الكود (يتولد تلقائيًا)<input class="inp" id="if_code" value="${h(it.code||(id?'':genCode()))}"></label></div>
  <div class="card" style="background:#f8fafe"><h3><i class="ri-stack-line"></i>الوحدات والتحويل</h3>
  <div class="urow"><b>القطعة</b><span>الوحدة الأساسية</span><input class="inp" id="if_unit" value="${h(it.unit||'قطعة')}" placeholder="قطعة / كجم"></div>
  <div class="urow"><b>العلبة</b><span>1 علبة =</span><input class="inp" id="if_box" type="number" inputmode="decimal" value="${h(it.box_qty||'')}" placeholder="12"><span>قطعة</span></div>
  <div class="urow"><b>الكرتونة</b><span>1 كرتونة =</span><input class="inp" id="if_car" type="number" inputmode="decimal" value="${h(it.carton_boxes||'')}" placeholder="10"><span>علبة</span></div>
  <div class="hint" id="if_prev"></div>
  <div class="hint">كل الكميات تُخزَّن بالقطعة، وتُعرض بالكرتونة والعلبة والقطعة. اترك العلبة والكرتونة فاضية لو الصنف بدون تعبئة.</div></div>
  <div class="frow c2"><label class="f">الوزن بالجرام (للمنتج التام)<input class="inp" id="if_wg" type="number" inputmode="decimal" value="${h(it.weight_g||'')}" placeholder="90 / 100 / 150"></label><label class="f">الحد الأدنى للرصيد<input class="inp" id="if_min" type="number" inputmode="decimal" value="${h(it.min_qty||'')}"></label></div>
  <div class="frow"><label class="f">مدة الصلاحية بالأيام (تحسب تاريخ الانتهاء تلقائيًا)<input class="inp" id="if_sh" type="number" inputmode="numeric" value="${h(it.shelf_days||'')}" placeholder="اختياري"></label><label class="f">ملاحظة<input class="inp" id="if_note" value="${h(it.note||'')}"></label></div>`,
  `<button class="btn pri" data-a="item_save" data-id="${id||''}">حفظ</button>`);
  const pv=()=>{const e=$('#if_prev');if(!e)return;const b=+$('#if_box').value||0,c=+$('#if_car').value||0,u=$('#if_unit').value||'قطعة';e.innerHTML=b>0?`1 علبة = ${num(b)} ${h(u)}`+(c>0?` · 1 كرتونة = ${num(c)} علبة = ${num(b*c)} ${h(u)}`:''):(c>0?'<b style="color:var(--red)">حدد القطع في العلبة أولًا</b>':'')};['#if_unit','#if_box','#if_car'].forEach(q=>{const e=$(q);if(e)e.oninput=pv});pv();
}
async function itemSave(btn,id){
  const v=k=>$('#if_'+k).value;
  const p={id:id||null,name:v('name'),type:v('type'),code:v('code').trim()||genCode(),unit:v('unit'),box_qty:v('box'),carton_boxes:v('car'),weight_g:v('wg'),min_qty:v('min'),shelf_days:v('sh'),note:v('note')};
  const r=await run(btn,async()=>{await op('item_save',p);await reload();return 1},'تم حفظ الصنف');
  if(r){closeSheet();rerender()}
}

/* ---------- lines editor ---------- */
function newDraft(kind,extra){draft=Object.assign({kind,lines:[{}],date:todayStr(),note:''},extra||{});return draft}
function lineUnit(l){const it=l.item?I(l.item):null;if(!it)return null;const us=units(it);return us.find(u=>u.k===(l.u||'p'))||us[0]}
function lineBase(l){const u=lineUnit(l);return u?(+l.q||0)*u.f:0}
function linesHTML(){
  return draft.lines.map((l,i)=>{
    const it=l.item?I(l.item):null;
    const uopts=it?units(it).map(u=>`<option value="${u.k}" ${(l.u||'p')===u.k?'selected':''}>${u.n}</option>`).join(''):'<option>—</option>';
    const dates=draft.kind==='in'||(draft.kind==='count')?`<div class="lr3"><label class="f">تاريخ الإنتاج<input class="inp" type="date" data-f="prod" data-i="${i}" value="${h(l.prod||'')}"></label><label class="f">تاريخ الانتهاء<input class="inp" type="date" data-f="exp" data-i="${i}" value="${h(l.exp||'')}"></label></div>`:'';
    const ql=draft.kind==='count'?'الكمية الفعلية (العد)':'الكمية';
    return`<div class="lrow"><button class="pick ${it?'':'ph'}" data-a="pick" data-i="${i}"><span>${it?h(it.name):'اختر الصنف'}</span><i class="ri-arrow-down-s-line"></i></button>
    <div class="lr2"><input class="inp" type="number" inputmode="decimal" step="any" min="0" placeholder="${ql}" data-f="q" data-i="${i}" value="${h(l.q||'')}"><select class="inp" data-f="u" data-i="${i}">${uopts}</select><button class="x" data-a="lrm" data-i="${i}" aria-label="حذف"><i class="ri-delete-bin-6-line"></i></button></div>${dates}<div class="hint" id="lh${i}">${lineHint(i)}</div></div>`}).join('')+`<button class="btn soft blk" data-a="ladd"><i class="ri-add-line"></i>إضافة صنف</button>`;
}
function lineHint(i){
  const l=draft.lines[i];if(!l.item)return'';const it=I(l.item);const b=lineBase(l);const w=draft.wh||S.wh;
  let s='';
  if(b>0&&units(it).length>1)s+=`= <b>${num(b)} ${h(it.unit)}</b> · `;
  const st=stockOf(w,it.id);
  if(draft.kind==='out'||draft.kind==='mfg'||draft.kind==='transfer')s+=`المتاح: ${fq(st,it)}`+(b>st+1e-9?` <span class="bad">· الكمية أكبر من المتاح</span>`:'');
  else if(draft.kind==='count'){const d=(l.q===undefined||l.q==='')?null:b-st;s+=`رصيد النظام: ${fq(st,it)}`+(d!==null?` · الفرق: <b class="${d<0?'bad':''}">${d>0?'+':''}${num(d)} ${h(it.unit)}</b>`:'')}
  else s+=`الرصيد الحالي: ${fq(st,it)}`;
  return s;
}
let linesBound=false;
function bindLines(){
  if(linesBound)return;linesBound=true;const root=document;
  root.addEventListener('input',e=>{const t=e.target;if(!t.dataset.f||!draft||!draft.lines)return;const i=+t.dataset.i,l=draft.lines[i];if(!l)return;l[t.dataset.f]=t.value;
    if(t.dataset.f==='prod'&&l.item){const it=I(l.item);if(+it.shelf_days>0&&t.value&&(!l.exp||l._auto)){const d=new Date(t.value+'T00:00:00');d.setDate(d.getDate()+ +it.shelf_days);l.exp=todayOf(d);l._auto=1;const ex=$(`[data-f="exp"][data-i="${i}"]`,root);if(ex)ex.value=l.exp}}
    if(t.dataset.f==='exp')l._auto=0;
    const hn=$('#lh'+i);if(hn)hn.innerHTML=lineHint(i);const sm=$('#lsum');if(sm)sm.innerHTML=draftSummary();});
  root.addEventListener('change',e=>{const t=e.target;if(draft&&draft.lines&&t.dataset.f==='u'){const i=+t.dataset.i;draft.lines[i].u=t.value;const hn=$('#lh'+i);if(hn)hn.innerHTML=lineHint(i)}});
}
function draftSummary(){const n=draft.lines.filter(l=>l.item&&+l.q>0).length;return n?`${n} صنف في الحركة`:''}
function redrawLines(){const b=$('#lines');if(b)b.innerHTML=linesHTML()}
function pickItem(i,filterType){
  const types=filterType||null;
  const ov=sheet('اختر الصنف',`<div class="search"><i class="ri-search-line"></i><input class="inp" id="pq" placeholder="ابحث" autofocus></div><div id="pl" class="list"></div>`,'',()=>{});
  const w=draft.wh||S.wh;
  const draw=q=>{const arr=S.D.items.filter(it=>(!types||types.includes(it.type))&&(!q||(it.name+' '+(it.code||'')).includes(q)));
    $('#pl',ov).innerHTML=arr.length?arr.map(it=>`<button class="it" data-pk="${it.id}"><div class="tile"><i class="${TICON[it.type]}"></i></div><div class="mid"><b>${h(it.name)}</b><span>${TYPES[it.type]}${it.code?' · '+h(it.code):''}</span></div><div class="end">${fq(stockOf(w,it.id),it)}</div></button>`).join(''):'<div class="empty">لا توجد أصناف</div>'};
  draw('');$('#pq',ov).oninput=e=>draw(e.target.value);
  ov.addEventListener('click',e=>{const b=e.target.closest('[data-pk]');if(!b)return;const l=draft.lines[i];l.item=b.dataset.pk;l.u='p';closeSheet();draft._back&&draft._back();});
  draft._back=()=>{redrawFormAfterPick()};
}
function redrawFormAfterPick(){const f=draft._reopen;if(f)f()}

/* generic form sheet host: a full page form inside the page (not sheet) so lines editor persists */
function validLines(extra){
  const out=[];for(const l of draft.lines){if(!l.item&&!(+l.q>0))continue;if(!l.item)throw new Error('اختر الصنف في كل سطر');const b=lineBase(l);if(!(b>0))throw new Error('اكتب الكمية لكل صنف');
    const u=lineUnit(l);out.push(Object.assign({item:l.item,qty:b,eqty:+l.q,eunit:u.n,prod:l.prod||null,exp:l.exp||null,counted:b},extra||{}))}
  if(!out.length)throw new Error('أضف صنفًا واحدًا على الأقل');return out;
}

/* ---------- outgoing / incoming pages ---------- */
function ioPage(dir){
  const w=S.wh,f=S.tab[dir]||(S.tab[dir]='new');
  const seg=`<div class="seg"><button class="${f==='new'?'on':''}" data-a="tab" data-k="${dir}" data-v="new">${dir==='out'?'صادر جديد':'وارد جديد'}</button><button class="${f==='log'?'on':''}" data-a="tab" data-k="${dir}" data-v="log">السجل</button></div>`;
  if(f==='log'){
    const docs=docsOf(w).filter(d=>d.dir===dir);
    const sf=S.f['log'+dir]||'all';
    const subs=[...new Set(docs.map(d=>d.sub))];
    const chips=`<div class="chips"><button class="chip ${sf==='all'?'on':''}" data-a="logf" data-k="${dir}" data-v="all">الكل</button>${subs.map(s=>`<button class="chip ${sf===s?'on':''}" data-a="logf" data-k="${dir}" data-v="${s}">${SUBS[dir+':'+s]||s}</button>`).join('')}</div>`;
    const arr=docs.filter(d=>sf==='all'||d.sub===sf);
    return`${whSwitch()}${seg}${chips}${arr.length?`<div class="card list" style="padding:4px 14px">${arr.slice(0,200).map(d=>docRow(d)).join('')}</div>`:`<div class="empty"><i class="ri-inbox-line"></i>لا توجد حركات ${dir==='out'?'صادر':'وارد'} بعد</div>`}`;
  }
  if(viewOnly())return`${whSwitch()}${seg}${roBanner()}<div class="empty"><i class="ri-lock-line"></i>اختر مخزنك لتسجيل ${dir==='out'?'الصادر':'الوارد'}</div>`;
  if(!draft||draft.kind!==dir||draft.wh!==w){newDraft(dir,{wh:w,sub:dir==='out'?'branch':'supplier',party:''})}
  const subs=dir==='out'?[['branch','فرع','ri-store-2-line'],['customer','عميل / مورد','ri-user-received-line'],['mfg','للتصنيع','ri-flask-line'],['damage','تالف / هالك','ri-delete-bin-line']]:[['supplier','من مورد','ri-truck-line'],['mfg_return','من التصنيع','ri-flask-line']];
  const tiles=`<div class="tiles">${subs.map(s=>`<button class="tl ${draft.sub===s[0]?'on':''}" data-a="sub" data-v="${s[0]}"><i class="${s[2]}"></i>${s[1]}</button>`).join('')}</div>`;
  let body='';
  if(draft.sub==='mfg'||draft.sub==='mfg_return'){
    body=`<div class="card"><h3><i class="ri-flask-line"></i>${draft.sub==='mfg'?'صرف مواد للتصنيع':'استلام ناتج التصنيع'}</h3><p class="stk" style="margin-bottom:10px">${draft.sub==='mfg'?'يتم الصرف من وصفة جونش: تُخصم المواد الخام ويُفتح جونش قيد التصنيع.':'عند انتهاء الجونش سجّل الكمية الفعلية وعدد القطع من كل حجم: تُضاف المنتجات للمخزن.'}</p><button class="btn pri blk" data-a="go_mfg">${draft.sub==='mfg'?'ابدأ جونش جديد':'افتح الجونشات قيد التصنيع'}</button></div>`;
  }else{
    const plist=dir==='out'?(draft.sub==='branch'?S.D.parties.filter(p=>p.kind==='branch'):S.D.parties.filter(p=>p.kind==='party'&&p.is_customer)):S.D.parties.filter(p=>p.kind==='party'&&p.is_supplier);
    const party=draft.sub==='damage'?'':`<label class="f">${draft.sub==='branch'?'الفرع':dir==='out'?'العميل':'المورد'}<select class="inp" id="dparty"><option value="">اختر…</option>${plist.map(p=>`<option value="${p.id}" ${draft.party===p.id?'selected':''}>${h(p.name)}</option>`).join('')}</select></label>`;
    body=`<div class="card"><div class="frow ${party?'c2':''}">${party}<label class="f">التاريخ<input class="inp" type="date" id="ddate" value="${draft.date}"></label></div>
    <div class="sec" style="margin-top:4px">الأصناف</div><div id="lines">${linesHTML()}</div>
    <label class="f" style="margin-top:10px">ملاحظة (اختياري)<input class="inp" id="dnote" value="${h(draft.note)}"></label>
    <div class="hint" id="lsum" style="margin-top:8px">${draftSummary()}</div></div>
    <button class="btn pri blk" data-a="${dir==='out'?'submit_out':'submit_in'}"><i class="ri-check-line"></i>${dir==='out'?'تسجيل الصادر':'تسجيل الوارد'}</button>`;
    if(plist.length===0&&party)body=`<div class="banner">لا توجد أسماء في هذه القائمة. أضفها من صفحة الموردون والعملاء.</div>`+body;
  }
  return`${whSwitch()}${seg}${tiles}${body}`;
}
PAGES.out=()=>ioPage('out');PAGES.in=()=>ioPage('in');
function bindIO(pg){const l=$('#lines');if(l)bindLines(pg);const d=$('#ddate');if(d)d.oninput=e=>draft.date=e.target.value;const n=$('#dnote');if(n)n.oninput=e=>draft.note=e.target.value;const p=$('#dparty');if(p)p.onchange=e=>draft.party=e.target.value;
  draft&&(draft._reopen=()=>{rerenderKeep()})}
MOUNT.out=bindIO;MOUNT.in=bindIO;
function rerenderKeep(){const pg=$('#pg');pg.innerHTML=PAGES[S.page]();MOUNT[S.page]&&MOUNT[S.page](pg)}
async function submitIO(btn,dir){
  let lines;try{lines=validLines()}catch(e){return toast(e.message,true)}
  if((draft.sub==='branch'||draft.sub==='customer')&&!draft.party)return toast('اختر '+(draft.sub==='branch'?'الفرع':'العميل'),true);
  if(dir==='in'&&draft.sub==='supplier'&&!draft.party)return toast('اختر المورد',true);
  if(dir==='out'){const pn=draft.party?P(draft.party).name:'';if(!await confirmBox(`تسجيل صادر ${lines.length} صنف ${pn?'إلى <b>'+h(pn)+'</b>':'(تالف / هالك)'}؟ سيتم خصمه من ${h(W(draft.wh).name)}.`,'تسجيل الصادر'))return}
  const r=await run(btn,async()=>{const res=await op(dir==='out'?'doc_out':'doc_in',{wh:draft.wh,sub:draft.sub,party:draft.party||null,date:draft.date,note:draft.note,lines});await reload();return res},dir==='out'?'تم تسجيل الصادر':'تم تسجيل الوارد');
  if(r){draft=null;S.tab[dir]='log';rerenderKeep()}
}

/* ---------- doc sheet ---------- */
function docSheet(id){
  const d=S.D.docs.find(x=>x.id===id);if(!d)return;
  const rows=d.lines.map(l=>{const it=I(l.item_id);const s=expState(l.exp);return`<tr><td class="w">${h(it.name)}</td><td>${fq(l.qty,it)}</td>${d.dir==='in'?`<td>${fdate(l.prod)}</td><td>${fdate(l.exp)}${s?` <span class="tag ${s.c}">${s.t}</span>`:''}</td>`:''}</tr>`}).join('');
  const foot=`<button class="btn soft" data-a="doc_print" data-id="${id}"><i class="ri-printer-line"></i>طباعة / PDF</button>${S.D.me.is_admin&&d.status==='ok'&&!d.run_id?`<button class="btn dng" data-a="doc_cancel" data-id="${id}"><i class="ri-close-circle-line"></i>إلغاء الحركة</button>`:''}`;
  sheet(`${docLabel(d)} #${d.no}`,`<div class="kv"><span>المخزن</span><b>${h(W(d.wh_id).name)}</b></div><div class="kv"><span>التاريخ</span><b>${fdate(d.date)}</b></div>${partyName(d)?`<div class="kv"><span>${d.other_wh?'المخزن الآخر':'الطرف'}</span><b>${h(partyName(d))}</b></div>`:''}<div class="kv"><span>سجّلها</span><b>${h(d.user_name||'')}</b></div>${d.status!=='ok'?`<div class="kv"><span>الحالة</span><span class="tag exp">ملغاة</span></div>`:''}${d.note?`<div class="kv"><span>ملاحظة</span><span>${h(d.note)}</span></div>`:''}
  <div class="sec">الأصناف</div><div class="tbl-w"><table class="tbl"><tr><th>الصنف</th><th>الكمية</th>${d.dir==='in'?'<th>الإنتاج</th><th>الانتهاء</th>':''}</tr>${rows}</table></div>`,foot);
}

/* ---------- transfer ---------- */
PAGES.transfer=()=>{
  const mine=myWh();
  if(!mine.length)return`${roBanner()}<div class="empty"><i class="ri-lock-line"></i>ليس لديك مخزن تعدّل عليه</div>`;
  const ws=S.D.warehouses;
  if(!draft||draft.kind!=='transfer'){newDraft('transfer',{wh:(mine.find(m=>m.id===S.wh)||mine[0]).id})}
  const f=S.tab.transfer||(S.tab.transfer='new');
  const seg=`<div class="seg"><button class="${f==='new'?'on':''}" data-a="tab" data-k="transfer" data-v="new">تحويل جديد</button><button class="${f==='log'?'on':''}" data-a="tab" data-k="transfer" data-v="log">السجل</button></div>`;
  if(f==='log'){
    const docs=S.D.docs.filter(d=>d.sub==='transfer'&&d.status==='ok'&&d.dir==='out');
    return`${seg}${docs.length?`<div class="card list" style="padding:4px 14px">${docs.map(d=>{const n=d.lines.length;return`<button class="it" data-a="doc" data-id="${d.id}"><div class="tile"><i class="ri-arrow-left-right-line"></i></div><div class="mid"><b>${h(W(d.wh_id).name)} ← ${h(W(d.other_wh).name)}</b><span>${d.lines.slice(0,2).map(l=>h(I(l.item_id).name)).join('، ')}${n>2?' و'+(n-2)+' أخرى':''}</span></div><div class="end">#${d.no}<br><span class="stk">${fdate(d.date)}</span></div></button>`}).join('')}</div>`:`<div class="empty"><i class="ri-arrow-left-right-line"></i>لا توجد تحويلات بعد</div>`}`;
  }
  const to=ws.find(x=>x.id!==draft.wh);
  return`${seg}<div class="card"><h3><i class="ri-arrow-left-right-line"></i>إرسال أصناف إلى المخزن الآخر</h3>
  <div class="frow c2"><label class="f">من (مخزنك)<select class="inp" id="tfrom">${mine.map(m=>`<option value="${m.id}" ${draft.wh===m.id?'selected':''}>${h(m.name)}</option>`).join('')}</select></label>
  <label class="f">إلى<select class="inp" id="tto">${ws.filter(x=>x.id!==draft.wh).map(x=>`<option value="${x.id}" ${draft.to===x.id?'selected':''}>${h(x.name)}</option>`).join('')}</select></label></div>
  <div class="banner" style="margin-top:8px"><i class="ri-information-line"></i>يتم خصم الكمية من المخزن المرسِل وإضافتها فورًا للمخزن الآخر بنفس تواريخ الصلاحية.</div>
  <div class="frow"><label class="f">التاريخ<input class="inp" type="date" id="ddate" value="${draft.date}"></label></div>
  <div class="sec" style="margin-top:4px">الأصناف</div><div id="lines">${linesHTML()}</div>
  <label class="f" style="margin-top:10px">ملاحظة (اختياري)<input class="inp" id="dnote" value="${h(draft.note)}"></label><div class="hint" id="lsum" style="margin-top:8px">${draftSummary()}</div></div>
  <button class="btn pri blk" data-a="submit_tr"><i class="ri-send-plane-line"></i>إرسال التحويل</button>`;
};
MOUNT.transfer=pg=>{if(!$('#tfrom'))return;draft._reopen=rerenderKeep;bindLines(pg);$('#ddate').oninput=e=>draft.date=e.target.value;$('#dnote').oninput=e=>draft.note=e.target.value;
  $('#tfrom').onchange=e=>{draft.wh=e.target.value;draft.lines=[{}];rerenderKeep()};$('#tto').onchange=e=>draft.to=e.target.value;if(!draft.to)draft.to=$('#tto').value};
async function submitTr(btn){
  let lines;try{lines=validLines()}catch(e){return toast(e.message,true)}
  const to=draft.to||$('#tto').value;
  if(!await confirmBox(`إرسال ${lines.length} صنف من <b>${h(W(draft.wh).name)}</b> إلى <b>${h(W(to).name)}</b>؟`,'إرسال'))return;
  const r=await run(btn,async()=>{const x=await op('transfer',{from:draft.wh,to,date:draft.date,note:draft.note,lines});await reload();return x},'تم التحويل بين المخزنين');
  if(r){draft=null;S.tab.transfer='log';rerenderKeep()}
}

/* ---------- adjust (count) ---------- */
PAGES.adjust=()=>{
  if(viewOnly())return`${whSwitch()}${roBanner()}<div class="empty"><i class="ri-lock-line"></i>اختر مخزنك للجرد والتسوية</div>`;
  if(!draft||draft.kind!=='count'||draft.wh!==S.wh)newDraft('count',{wh:S.wh});
  return`${whSwitch()}<div class="card"><h3><i class="ri-scales-3-line"></i>جرد وتسوية الرصيد</h3><p class="stk" style="margin-bottom:10px">اكتب الكمية الفعلية بعد العد لكل صنف. يسجّل النظام الفرق كتسوية زيادة أو عجز. عند الزيادة أدخل تواريخ الصلاحية إن وجدت.</p>
  <div class="frow"><label class="f">التاريخ<input class="inp" type="date" id="ddate" value="${draft.date}"></label></div><div id="lines">${linesHTML()}</div>
  <label class="f" style="margin-top:10px">سبب التسوية<input class="inp" id="dnote" value="${h(draft.note)}" placeholder="جرد دوري / تلف / خطأ إدخال"></label></div>
  <button class="btn pri blk" data-a="submit_count"><i class="ri-check-double-line"></i>اعتماد الجرد</button>`;
};
MOUNT.adjust=pg=>{if(!$('#lines'))return;draft._reopen=rerenderKeep;bindLines(pg);$('#ddate').oninput=e=>draft.date=e.target.value;$('#dnote').oninput=e=>draft.note=e.target.value};
async function submitCount(btn){
  let lines;try{lines=validLines()}catch(e){return toast(e.message,true)}
  if(!await confirmBox(`اعتماد جرد ${lines.length} صنف في <b>${h(W(draft.wh).name)}</b>؟ سيتم تعديل الأرصدة حسب الكميات الفعلية.`,'اعتماد'))return;
  const r=await run(btn,async()=>{const x=await op('count',{wh:draft.wh,date:draft.date,note:draft.note,lines});await reload();return x},'تم اعتماد الجرد');
  if(r){draft=null;rerenderKeep()}
}

/* ---------- manufacturing ---------- */
PAGES.mfg=()=>{
  const w=S.wh,D=S.D,f=S.tab.mfg||(S.tab.mfg='runs');
  const seg=`<div class="seg"><button class="${f==='runs'?'on':''}" data-a="tab" data-k="mfg" data-v="runs">الجونشات</button><button class="${f==='rec'?'on':''}" data-a="tab" data-k="mfg" data-v="rec">الوصفات</button></div>`;
  const ed=!viewOnly();
  if(f==='rec'){
    const rs=D.recipes;
    return`${whSwitch()}${seg}${ed?`<button class="btn pri blk" data-a="rec_new" style="margin-bottom:12px"><i class="ri-add-line"></i>وصفة جديدة</button>`:''}${rs.length?rs.map(r=>recipeCard(r,ed)).join(''):`<div class="empty"><i class="ri-book-open-line"></i>لا توجد وصفات بعد</div>`}`;
  }
  const open=D.runs.filter(r=>r.wh_id===w&&r.status==='open'),done=D.runs.filter(r=>r.wh_id===w&&r.status==='done').slice(0,30);
  const oh=open.length?open.map(r=>{const rc=D.recipes.find(x=>x.id===r.recipe_id);return`<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-weight:500">${h(r.recipe_name||'جونش')} · ${num(r.batches)} جونش</b><span class="tag near">قيد التصنيع</span></div><div class="stk">بدأ ${fdate(r.started)} · الناتج المتوقع ${num(r.expected_yield)} ${rc&&rc.out_item?h(I(rc.out_item).unit):''}</div><div class="hint">${(r.inputs||[]).map(x=>h(I(x.item).name)+' '+fq(x.qty,I(x.item))).join(' · ')}</div>${ed?`<div style="display:flex;gap:8px;margin-top:10px"><button class="btn pri sm" style="flex:1" data-a="run_finish" data-id="${r.id}"><i class="ri-inbox-archive-line"></i>استلام الناتج</button><button class="btn dng sm" data-a="run_cancel" data-id="${r.id}">إلغاء</button></div>`:''}</div>`}).join(''):`<div class="empty"><i class="ri-flask-line"></i>لا توجد جونشات قيد التصنيع</div>`;
  const dh=done.length?`<div class="card list" style="padding:4px 14px">${done.map(r=>`<div class="it"><div class="tile" style="background:var(--grnt);color:var(--grn)"><i class="ri-check-double-line"></i></div><div class="mid"><b>${h(r.recipe_name||'جونش')} · ${num(r.batches)} جونش</b><span>${fdate(r.finished)} · الفعلي ${num(r.actual_yield)}</span></div><div class="end">#${r.no}</div></div>`).join('')}</div>`:'';
  return`${whSwitch()}${roBanner()}${seg}${ed?`<button class="btn pri blk" data-a="run_new" style="margin-bottom:12px"><i class="ri-play-circle-line"></i>جونش جديد</button>`:''}<div class="sec">قيد التصنيع</div>${oh}${dh?`<div class="sec">المستلمة</div>${dh}`:''}`;
};
function sizesFor(total){
  const fins=S.D.items.filter(i=>i.type==='fin'&&+i.weight_g>0).sort((a,b)=>a.weight_g-b.weight_g);
  return fins.map(i=>({it:i,n:Math.floor(total*1000/+i.weight_g+1e-9)}));
}
function recipeCard(r,ed){
  const outIt=r.out_item?I(r.out_item):null;const unit=outIt?outIt.unit:'كجم';
  const sz=sizesFor(+r.yield_qty);
  return`<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-weight:500;font-size:16px">${h(r.name)}</b><span class="tag">الجونش = ${num(r.yield_qty)} ${h(unit)}</span></div>
  <div class="kv"><span>المكوّنات</span><span class="w" style="white-space:normal;text-align:end">${r.lines.map(l=>h(I(l.item_id).name)+' '+num(l.qty)+' '+h(I(l.item_id).unit)).join(' · ')}</span></div>
  ${sz.length?`<div class="sum" style="margin-top:8px">${sz.map(s=>`<span class="tag ok">${num(s.it.weight_g)} جم ← ${num(s.n)} قطعة</span>`).join('')}</div>`:''}
  ${ed?`<div style="display:flex;gap:8px;margin-top:10px"><button class="btn pri sm" style="flex:1" data-a="run_new" data-id="${r.id}"><i class="ri-play-circle-line"></i>ابدأ جونش</button><button class="btn soft sm" data-a="rec_edit" data-id="${r.id}"><i class="ri-edit-line"></i>تعديل</button>${S.D.me.is_admin?`<button class="btn dng sm" data-a="rec_del" data-id="${r.id}"><i class="ri-delete-bin-line"></i></button>`:''}</div>`:''}</div>`;
}
function recipeForm(id){
  const r=id?S.D.recipes.find(x=>x.id===id):{name:'',yield_qty:'',lines:[{}]};
  draft={kind:'recipe',id:id||null,lines:r.lines.map(l=>({item:l.item_id,q:l.qty})).concat(r.lines.length?[]:[{}]),out:r.out_item||'',name:r.name,yq:r.yield_qty,note:r.note||''};
  const draw=()=>{
    const semis=S.D.items.filter(i=>i.type==='semi');
    const ov=sheet(id?'تعديل الوصفة':'وصفة جديدة',`<div class="frow"><label class="f">اسم الوصفة<input class="inp" id="rn" value="${h(draft.name)}" placeholder="مثال: شوكولاتة بالحليب"></label></div>
    <div class="frow c2"><label class="f">الناتج السائب<select class="inp" id="ro"><option value="">— بدون —</option>${semis.map(i=>`<option value="${i.id}" ${draft.out===i.id?'selected':''}>${h(i.name)}</option>`).join('')}</select></label>
    <label class="f">كمية الناتج من جونش واحد<input class="inp" id="ry" type="number" inputmode="decimal" step="any" value="${h(draft.yq||'')}" placeholder="كجم"></label></div>
    <div class="sec" style="margin-top:2px">المكوّنات (للجونش الواحد)</div><div id="rl">${draft.lines.map((l,i)=>{const it=l.item?I(l.item):null;return`<div class="lrow"><button class="pick ${it?'':'ph'}" data-rp="${i}"><span>${it?h(it.name):'اختر المكوّن'}</span><i class="ri-arrow-down-s-line"></i></button><div class="lr2" style="grid-template-columns:1fr 44px"><input class="inp" type="number" inputmode="decimal" step="any" placeholder="الكمية${it?' بـ'+h(it.unit):''}" data-rq="${i}" value="${h(l.q||'')}"><button class="x" data-rx="${i}"><i class="ri-delete-bin-6-line"></i></button></div></div>`}).join('')}<button class="btn soft blk" data-ra="1"><i class="ri-add-line"></i>إضافة مكوّن</button></div>
    <div class="card" style="background:#f8fafe;margin-top:12px"><h3><i class="ri-calculator-line"></i>ناتج الجونش حسب الأحجام</h3><div id="rsz" class="sum"></div></div>
    <label class="f">ملاحظة<input class="inp" id="rnote" value="${h(draft.note)}"></label>`,`<button class="btn pri" data-rsave="1">حفظ الوصفة</button>`);
    const sz=()=>{const y=+$('#ry',ov).value||0;$('#rsz',ov).innerHTML=sizesFor(y).map(s=>`<span class="tag ok">${num(s.it.weight_g)} جم ← ${num(s.n)} قطعة</span>`).join('')||'<span class="stk">أضف أصناف إنتاج بوزن لتظهر الأحجام</span>'};
    sz();
    ov.addEventListener('input',e=>{const t=e.target;if(t.id==='rn')draft.name=t.value;if(t.id==='ry'){draft.yq=t.value;sz()}if(t.id==='rnote')draft.note=t.value;if(t.dataset.rq!==undefined)draft.lines[+t.dataset.rq].q=t.value});
    ov.addEventListener('change',e=>{if(e.target.id==='ro')draft.out=e.target.value});
    ov.addEventListener('click',async e=>{
      const t=e.target.closest('button');if(!t)return;
      if(t.dataset.rp!==undefined){const i=+t.dataset.rp;pickSimple(['raw','semi','fin'],it=>{draft.lines[i].item=it;draw()})}
      else if(t.dataset.rx!==undefined){draft.lines.splice(+t.dataset.rx,1);if(!draft.lines.length)draft.lines.push({});draw()}
      else if(t.dataset.ra){draft.lines.push({});draw()}
      else if(t.dataset.rsave){
        const lines=draft.lines.filter(l=>l.item||+l.q>0);
        if(lines.some(l=>!l.item||!(+l.q>0)))return toast('أكمل المكوّنات: الصنف والكمية',true);
        const ok=await run(t,async()=>{await op('recipe_save',{id:draft.id,name:draft.name,out_item:draft.out||null,yield_qty:draft.yq,note:draft.note,lines:lines.map(l=>({item:l.item,qty:+l.q}))});await reload();return 1},'تم حفظ الوصفة');
        if(ok){closeSheet();draft=null;rerender()}
      }
    });
  };
  draw();
}
function pickSimple(types,cb){
  const prev=$('#ov');const ov=document.createElement('div');ov.className='ov';ov.style.zIndex=85;
  ov.innerHTML=`<div class="sheet"><div class="sh"><h3>اختر الصنف</h3><button class="ib" data-x="1"><i class="ri-close-line"></i></button></div><div class="sb"><div class="search"><i class="ri-search-line"></i><input class="inp" id="psq" placeholder="ابحث"></div><div id="psl" class="list"></div></div></div>`;
  document.body.appendChild(ov);
  const draw=q=>{const arr=S.D.items.filter(it=>types.includes(it.type)&&(!q||it.name.includes(q)));$('#psl',ov).innerHTML=arr.map(it=>`<button class="it" data-pk="${it.id}"><div class="tile"><i class="${TICON[it.type]}"></i></div><div class="mid"><b>${h(it.name)}</b><span>${TYPES[it.type]}</span></div><div class="end">${h(it.unit)}</div></button>`).join('')||'<div class="empty">لا توجد أصناف</div>'};
  draw('');$('#psq',ov).oninput=e=>draw(e.target.value);
  ov.addEventListener('click',e=>{const b=e.target.closest('[data-pk]');if(b){ov.remove();cb(b.dataset.pk)}else if(e.target===ov||e.target.closest('[data-x]'))ov.remove()});
}
function runStart(recId){
  const recs=S.D.recipes;if(!recs.length)return toast('أضف وصفة أولًا من تبويب الوصفات',true);
  const st={rec:recId||recs[0].id,b:1,lines:[],note:''};
  const calc=()=>{const r=recs.find(x=>x.id===st.rec);st.lines=r.lines.map(l=>({item:l.item_id,q:+l.qty*(+st.b||0)}))};
  calc();
  const draw=()=>{
    const r=recs.find(x=>x.id===st.rec);const out=r.out_item?I(r.out_item):null;
    const body=`<div class="frow c2"><label class="f">الوصفة<select class="inp" id="rs_r">${recs.map(x=>`<option value="${x.id}" ${x.id===st.rec?'selected':''}>${h(x.name)}</option>`).join('')}</select></label><label class="f">عدد الجونشات<input class="inp" id="rs_b" type="number" inputmode="decimal" step="any" min="0" value="${st.b}"></label></div>
    <div class="sec" style="margin-top:2px">المواد التي ستُخصم من ${h(W(S.wh).name)}</div>
    ${st.lines.map((l,i)=>{const it=I(l.item),av=stockOf(S.wh,l.item);const ok=av+1e-9>=l.q;return`<div class="kv"><span>${h(it.name)}<br><small class="${ok?'':'bad'}" style="color:${ok?'var(--mut)':'var(--red)'}">المتاح ${fq(av,it)}${ok?'':' · ناقص'}</small></span><b>${num(l.q)} ${h(it.unit)}</b></div>`}).join('')}
    <div class="card" style="background:#f8fafe;margin-top:12px"><h3><i class="ri-calculator-line"></i>الناتج المتوقع: ${num(+r.yield_qty*(+st.b||0))} ${out?h(out.unit):'كجم'}</h3><div class="sum">${sizesFor(+r.yield_qty*(+st.b||0)).map(s=>`<span class="tag ok">${num(s.it.weight_g)} جم ← ${num(s.n)} قطعة</span>`).join('')}</div></div>
    <label class="f">ملاحظة<input class="inp" id="rs_n" value="${h(st.note)}"></label>`;
    const ov=sheet('جونش جديد',body,`<button class="btn pri" data-go="1"><i class="ri-play-line"></i>صرف المواد وبدء التصنيع</button>`);
    $('#rs_r',ov).onchange=e=>{st.rec=e.target.value;calc();draw()};
    $('#rs_b',ov).onchange=e=>{st.b=e.target.value;calc();draw()};
    $('#rs_n',ov).oninput=e=>st.note=e.target.value;
    $('[data-go]',ov).onclick=async e=>{
      if(!(+st.b>0))return toast('اكتب عدد الجونشات',true);
      if(!await confirmBox(`صرف المواد الخام لـ <b>${num(st.b)}</b> جونش من وصفة <b>${h(r.name)}</b>؟ ستُخصم من المخزن الآن.`,'صرف وبدء'))return;
      const x=await run(e.currentTarget,async()=>{await op('run_start',{wh:S.wh,recipe:st.rec,batches:+st.b,note:st.note,date:todayStr(),lines:st.lines.map(l=>({item:l.item,qty:l.q,eqty:l.q,eunit:I(l.item).unit}))});await reload();return 1},'تم صرف المواد وفتح الجونش');
      if(x){closeSheet();S.tab.mfg='runs';go('mfg')}
    };
  };draw();
}
function runFinish(id){
  const r=S.D.runs.find(x=>x.id===id),rc=S.D.recipes.find(x=>x.id===r.recipe_id);const out=rc&&rc.out_item?I(rc.out_item):null;
  const fins=S.D.items.filter(i=>i.type==='fin'&&+i.weight_g>0).sort((a,b)=>a.weight_g-b.weight_g);
  const st={a:r.expected_yield,o:{},e:{},n:''};
  const packedKg=()=>fins.reduce((a,i)=>a+(+st.o[i.id]||0)*+i.weight_g/1000,0);
  const draw=()=>{
    const left=(+st.a||0)-packedKg();
    const rows=fins.map(i=>{if(st.e[i.id]===undefined&&+i.shelf_days>0){const d=new Date();d.setDate(d.getDate()+ +i.shelf_days);st.e[i.id]=todayOf(d)}
      return`<div class="lrow"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-weight:500">${h(i.name)}</b><span class="tag ok">الحد الأقصى ${num(Math.floor((+st.a||0)*1000/+i.weight_g+1e-9))}</span></div><div class="lr3"><label class="f">عدد القطع<input class="inp" type="number" inputmode="numeric" data-o="${i.id}" value="${h(st.o[i.id]||'')}"></label><label class="f">تاريخ الانتهاء<input class="inp" type="date" data-e="${i.id}" value="${h(st.e[i.id]||'')}"></label></div></div>`}).join('');
    const ov=sheet('استلام ناتج الجونش',`<div class="kv"><span>الوصفة</span><b>${h(r.recipe_name||'')} · ${num(r.batches)} جونش</b></div><div class="kv"><span>المتوقع</span><b>${num(r.expected_yield)} ${out?h(out.unit):'كجم'}</b></div>
    <div class="frow" style="margin-top:10px"><label class="f">الكمية الفعلية الناتجة (${out?h(out.unit):'كجم'})<input class="inp" id="rf_a" type="number" inputmode="decimal" step="any" value="${h(st.a)}"></label></div>
    <div class="sec" style="margin-top:2px">التعبئة حسب الحجم</div>${rows||'<div class="banner">لا توجد أصناف إنتاج بوزن. أضفها من الأصناف أو اترك الناتج سائبًا.</div>'}
    <div class="card" style="background:${left<-0.0005?'var(--redt)':'var(--pt)'};margin-top:6px"><div class="kv" style="border:0"><span>المعبأ</span><b>${num(packedKg())} كجم</b></div><div class="kv" style="border:0"><span>${left<-0.0005?'زيادة عن الناتج':'المتبقي سائبًا في المخزن'}</span><b>${num(Math.abs(left))} كجم</b></div></div>
    <label class="f">ملاحظة<input class="inp" id="rf_n" value="${h(st.n)}"></label>`,`<button class="btn pri" data-go="1"><i class="ri-inbox-archive-line"></i>استلام في المخزن</button>`);
    const keep=()=>{};
    $('#rf_a',ov).onchange=e=>{st.a=e.target.value;draw()};
    $$('[data-o]',ov).forEach(i=>i.onchange=e=>{st.o[i.dataset.o]=e.target.value;draw()});
    $$('[data-e]',ov).forEach(i=>i.onchange=e=>{st.e[i.dataset.e]=e.target.value});
    $('#rf_n',ov).oninput=e=>st.n=e.target.value;
    $('[data-go]',ov).onclick=async e=>{
      if(left<-0.0005)return toast('وزن المعبأ أكبر من الناتج الفعلي',true);
      if(!await confirmBox(`استلام الناتج (<b>${num(st.a)}</b> كجم) وإضافته لمخزن ${h(W(r.wh_id).name)}؟`,'استلام'))return;
      const outputs=fins.filter(i=>+st.o[i.id]>0).map(i=>({item:i.id,qty:+st.o[i.id],exp:st.e[i.id]||null}));
      const x=await run(e.currentTarget,async()=>{await op('run_finish',{run:id,actual:+st.a,outputs,note:st.n,date:todayStr()});await reload();return 1},'تم استلام الناتج وإضافته للمخزن');
      if(x){closeSheet();rerender()}
    };
  };draw();
}

/* ---------- parties ---------- */
PAGES.parties=()=>{
  const f=S.tab.parties||(S.tab.parties='party');
  const seg=`<div class="seg"><button class="${f==='party'?'on':''}" data-a="tab" data-k="parties" data-v="party">موردون وعملاء</button><button class="${f==='branch'?'on':''}" data-a="tab" data-k="parties" data-v="branch">الفروع</button></div>`;
  const arr=S.D.parties.filter(p=>p.kind===f);
  const add=anyEdit()?`<button class="btn pri blk" data-a="party_new" data-k="${f}" style="margin-bottom:12px"><i class="ri-add-line"></i>${f==='branch'?'إضافة فرع':'إضافة مورد / عميل'}</button>`:'';
  return`${seg}${add}${arr.length?`<div class="card list" style="padding:4px 14px">${arr.map(p=>`<button class="it" data-a="party" data-id="${p.id}"><div class="tile"><i class="${p.kind==='branch'?'ri-store-2-line':'ri-user-3-line'}"></i></div><div class="mid"><b>${h(p.name)}</b><span>${p.phone?h(p.phone):''}</span></div><div class="end">${p.kind==='branch'?'':`${p.is_supplier?'<span class="tag">مورد</span> ':''}${p.is_customer?'<span class="tag ok">عميل</span>':''}`}</div></button>`).join('')}</div>`:`<div class="empty"><i class="ri-contacts-book-line"></i>لا توجد أسماء</div>`}`;
};
function partySheet(id){
  const p=P(id);const docs=S.D.docs.filter(d=>d.party_id===id&&d.status==='ok');
  const sums={};docs.forEach(d=>d.lines.forEach(l=>{const k=d.dir+l.item_id;sums[k]=(sums[k]||0)+ +l.qty}));
  const toP=[],fromP=[];Object.keys(sums).forEach(k=>{const dir=k.slice(0,k.startsWith('in')?2:3),iid=k.slice(dir.length);(dir==='out'?toP:fromP).push([I(iid),sums[k]])});
  const sec=(t,a)=>a.length?`<div class="sec">${t}</div>`+a.map(([it,q])=>`<div class="kv"><span>${h(it.name)}</span><b>${fq(q,it)}</b></div>`).join(''):'';
  sheet(h(p.name),`<div class="sum">${p.kind==='branch'?'<span class="tag">فرع</span>':`${p.is_supplier?'<span class="tag">مورد</span>':''}${p.is_customer?'<span class="tag ok">عميل</span>':''}`}${p.phone?`<span class="tag gray">${h(p.phone)}</span>`:''}</div>${sec('صدّرنا إليه (إجمالي)',toP)}${sec('استلمنا منه (إجمالي)',fromP)}${!toP.length&&!fromP.length?'<div class="empty" style="padding:16px"><i class="ri-inbox-line"></i>لا توجد حركات بعد</div>':''}<div class="sec">آخر الحركات</div>${docs.slice(0,8).map(d=>docRow(d,false)).join('')||'<div class="stk">لا يوجد</div>'}`,
   anyEdit()?`<button class="btn soft" data-a="party_edit" data-id="${id}"><i class="ri-edit-line"></i>تعديل</button>${S.D.me.is_admin?`<button class="btn dng" data-a="party_del" data-id="${id}"><i class="ri-delete-bin-line"></i>حذف</button>`:''}`:'');
}
function partyForm(id,kind){
  const p=id?P(id):{kind:kind||'party',is_supplier:false,is_customer:true};
  sheet(id?'تعديل':(p.kind==='branch'?'فرع جديد':'مورد / عميل جديد'),`<div class="frow"><label class="f">الاسم<input class="inp" id="pf_n" value="${h(p.name||'')}"></label><label class="f">الهاتف (اختياري)<input class="inp" id="pf_p" value="${h(p.phone||'')}" dir="ltr" style="text-align:right"></label></div>
  ${p.kind==='branch'?'':`<div class="card" style="background:#f8fafe"><h3><i class="ri-swap-line"></i>نوع الطرف</h3><div class="stk" style="margin-bottom:8px">يمكن أن يكون الطرف مورد وعميل معًا: يُحتسب عميل في الصادر ومورد في الوارد.</div><div class="tiles" style="margin:0"><button class="tl ${p.is_supplier?'on':''}" data-pt="s"><i class="ri-truck-line"></i>مورد</button><button class="tl ${p.is_customer?'on':''}" data-pt="c"><i class="ri-user-received-line"></i>عميل</button></div></div>`}`,
  `<button class="btn pri" data-a="party_save" data-id="${id||''}" data-kind="${p.kind}">حفظ</button>`,ov=>{$$('[data-pt]',ov).forEach(b=>b.onclick=()=>b.classList.toggle('on'))});
}

/* ---------- reports ---------- */
const REPS=[['stock','تقرير الأرصدة','ri-archive-2-line'],['expiry','تقرير الصلاحية','ri-timer-line'],['moves','تقرير الحركة','ri-exchange-line'],['party','كشف مورد / عميل','ri-contacts-line']];
PAGES.reports=()=>{
  const f=S.f.rep||(S.f.rep={k:'stock',from:'',to:'',dir:'all',party:''});
  const tabs=`<div class="chips">${REPS.map(r=>`<button class="chip ${f.k===r[0]?'on':''}" data-a="repk" data-v="${r[0]}">${r[1]}</button>`).join('')}</div>`;
  let filt='';
  if(f.k==='moves')filt=`<div class="frow c2"><label class="f">من تاريخ<input class="inp" type="date" id="rf_from" value="${f.from}"></label><label class="f">إلى تاريخ<input class="inp" type="date" id="rf_to" value="${f.to}"></label></div><div class="chips">${[['all','الكل'],['in','وارد'],['out','صادر']].map(c=>`<button class="chip ${f.dir===c[0]?'on':''}" data-a="repdir" data-v="${c[0]}">${c[1]}</button>`).join('')}</div>`;
  if(f.k==='party')filt=`<div class="frow"><label class="f">الطرف<select class="inp" id="rf_party"><option value="">اختر…</option>${S.D.parties.map(p=>`<option value="${p.id}" ${f.party===p.id?'selected':''}>${h(p.name)}</option>`).join('')}</select></label></div>`;
  const rep=buildReport();
  return`${whSwitch()}${tabs}${filt}<div class="card"><div style="display:flex;gap:8px;margin-bottom:10px"><button class="btn pri sm" style="flex:1" data-a="rep_pdf"><i class="ri-file-pdf-2-line"></i>تصدير PDF</button><button class="btn out sm" style="flex:1" data-a="rep_xls"><i class="ri-file-excel-2-line"></i>تصدير Excel</button></div>
  <div class="sec" style="margin:0 0 8px">${h(rep.title)}</div>${rep.rows.length?`<div class="tbl-w"><table class="tbl"><tr>${rep.cols.map(c=>`<th>${h(c)}</th>`).join('')}</tr>${rep.rows.slice(0,300).map(r=>`<tr>${r.map(c=>`<td>${c==null?'':h(c)}</td>`).join('')}</tr>`).join('')}</table></div>${rep.rows.length>300?`<div class="hint">يعرض أول 300 صف، والتصدير يشمل الكل.</div>`:''}`:`<div class="empty"><i class="ri-file-list-3-line"></i>لا توجد بيانات لهذا التقرير</div>`}</div>`;
};
MOUNT.reports=pg=>{const f=S.f.rep;['from','to'].forEach(k=>{const e=$('#rf_'+k);if(e)e.onchange=ev=>{f[k]=ev.target.value;rerenderKeep()}});const p=$('#rf_party');if(p)p.onchange=ev=>{f.party=ev.target.value;rerenderKeep()}};
function buildReport(){
  const f=S.f.rep,w=S.wh,wn=W(w).name,D=S.D;
  if(f.k==='stock'){
    const rows=D.items.map(i=>{const st=stockOf(w,i.id);const fl=itemFlags(w,i);return[i.name,TYPES[i.type],i.code||'',fq(st,i),num(st),i.unit,fl.low?'تحت الحد الأدنى':'']}).filter(r=>true);
    return{title:'تقرير الأرصدة - '+wn,cols:['الصنف','النوع','الكود','الرصيد','بالوحدة الأساسية','الوحدة','تنبيه'],rows};
  }
  if(f.k==='expiry'){
    const rows=D.lots.filter(l=>l.wh_id===w&&l.exp_date).sort((a,b)=>a.exp_date<b.exp_date?-1:1).map(l=>{const it=I(l.item_id),s=expState(l.exp_date);return[it.name,fq(l.qty,it),fdate(l.prod_date),fdate(l.exp_date),s.t]});
    return{title:'تقرير الصلاحية - '+wn,cols:['الصنف','الكمية','تاريخ الإنتاج','تاريخ الانتهاء','الحالة'],rows};
  }
  if(f.k==='moves'){
    const rows=[];docsOf(w).filter(d=>(f.dir==='all'||d.dir===f.dir)&&(!f.from||d.date>=f.from)&&(!f.to||d.date<=f.to)).forEach(d=>d.lines.forEach(l=>{const it=I(l.item_id);rows.push([fdate(d.date),'#'+d.no,docLabel(d),partyName(d),it.name,fq(l.qty,it),d.user_name||''])}));
    return{title:'تقرير الحركة - '+wn,cols:['التاريخ','رقم','النوع','الطرف','الصنف','الكمية','المسجّل'],rows};
  }
  const p=f.party?P(f.party):null;const rows=[];
  if(p)D.docs.filter(d=>d.party_id===p.id&&d.status==='ok').forEach(d=>d.lines.forEach(l=>{const it=I(l.item_id);rows.push([fdate(d.date),W(d.wh_id).name,d.dir==='out'?'صادر إليه':'وارد منه',it.name,fq(l.qty,it)])}));
  return{title:'كشف '+(p?p.name:'مورد / عميل'),cols:['التاريخ','المخزن','الحركة','الصنف','الكمية'],rows};
}
function reportHTML(rep){
  return`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${h(rep.title)}</title><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600&display=swap" rel="stylesheet"><style>
  body{font-family:"IBM Plex Sans Arabic",sans-serif;font-weight:300;color:#14213d;margin:24px;font-size:12.5px}
  .hd{display:flex;align-items:center;gap:12px;border-bottom:3px solid #1b5fd1;padding-bottom:10px;margin-bottom:14px}
  .lg{width:42px;height:42px;border-radius:13px;background:linear-gradient(145deg,#3b82f6,#123f95);color:#fff;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:500}
  h1{font-size:19px;font-weight:500;margin:0}small{color:#64748b}
  table{width:100%;border-collapse:collapse}th{background:#e8f0fe;color:#134aa8;font-weight:500;text-align:right;padding:7px 9px}td{padding:7px 9px;border-bottom:1px solid #e2e8f2}
  tr:nth-child(even) td{background:#f8fafe}@media print{@page{margin:12mm}body{margin:0}}</style></head><body>
  <div class="hd"><div class="lg">م</div><div><h1>${h(rep.title)}</h1><small>مخزني · ${fdate(todayStr())} · ${h(S.D.me.name)}</small></div></div>
  <table><tr>${rep.cols.map(c=>`<th>${h(c)}</th>`).join('')}</tr>${rep.rows.map(r=>`<tr>${r.map(c=>`<td>${c==null?'':h(c)}</td>`).join('')}</tr>`).join('')}</table>
  <script>document.fonts.ready.then(()=>setTimeout(()=>window.print(),300))<\/script></body></html>`;
}
function exportPDF(rep){
  const wn=window.open('','_blank');
  if(!wn){toast('اسمح بالنوافذ المنبثقة للتصدير',true);return}
  wn.document.open();wn.document.write(reportHTML(rep));wn.document.close();
}
let xlsxP=null;
function loadXLSX(){if(window.XLSX)return Promise.resolve();if(xlsxP)return xlsxP;xlsxP=new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';s.onload=res;s.onerror=()=>rej(new Error('تعذر تحميل مكتبة Excel'));document.head.appendChild(s)});return xlsxP}
async function exportXLSX(sheets,fname){
  await loadXLSX();const wb=XLSX.utils.book_new();wb.Workbook={Views:[{RTL:true}]};
  sheets.forEach(sh=>{const ws=XLSX.utils.aoa_to_sheet([sh.cols].concat(sh.rows));ws['!cols']=sh.cols.map((c,i)=>({wch:Math.min(40,Math.max(String(c).length,...sh.rows.slice(0,60).map(r=>String(r[i]==null?'':r[i]).length))+3)}));XLSX.utils.book_append_sheet(wb,ws,sh.title.replace(/[\\\/\?\*\[\]:]/g,' ').slice(0,30))});
  XLSX.writeFile(wb,fname);
}

/* ---------- settings ---------- */
PAGES.settings=()=>{
  const D=S.D,me=D.me;
  let html=`<div class="card"><h3><i class="ri-user-3-line"></i>حسابي</h3><div class="kv"><span>الاسم</span><b>${h(me.name)}</b></div><div class="kv"><span>اسم المستخدم</span><b dir="ltr">${h(me.username)}</b></div><div class="kv"><span>الصلاحية</span><b>${me.is_admin?'مالك (كل الصلاحيات)':D.warehouses.map(w=>h(w.name)+': '+(canEdit(w.id)?'تعديل':D.access.some(a=>a.wh_id===w.id)?'عرض':'عرض')).join(' · ')}</b></div>
  <div style="display:flex;gap:8px;margin-top:10px"><button class="btn soft sm" style="flex:1" data-a="pass"><i class="ri-lock-password-line"></i>تغيير كلمة المرور</button><button class="btn dng sm" style="flex:1" data-a="logout"><i class="ri-logout-box-r-line"></i>تسجيل الخروج</button></div></div>`;
  if(me.is_admin){
    html+=`<div class="card"><h3><i class="ri-building-2-line"></i>المخازن</h3><div class="list">${D.warehouses.map(w=>`<button class="it" data-a="wh_edit" data-id="${w.id}"><div class="tile"><i class="ri-building-2-line"></i></div><div class="mid"><b>${h(w.name)}</b><span>${D.lots.filter(l=>l.wh_id===w.id).length} دفعة بالمخزن</span></div><div class="end"><i class="ri-edit-line"></i></div></button>`).join('')}</div><button class="btn soft blk sm" data-a="wh_new" style="margin-top:10px"><i class="ri-add-line"></i>إضافة مخزن</button></div>
    <div class="card"><h3><i class="ri-team-line"></i>المستخدمون والصلاحيات</h3><div class="list">${D.users.map(u=>{const acc=D.warehouses.map(w=>{const a=D.access.find(x=>x.user_id===u.id&&x.wh_id===w.id);return a?`${h(w.name)}: ${a.role==='edit'?'تعديل':'عرض'}`:''}).filter(Boolean).join(' · ');return`<button class="it" data-a="user_edit" data-id="${u.id}"><div class="tile"><i class="ri-user-3-line"></i></div><div class="mid"><b>${h(u.name)} ${u.is_admin?'<span class="tag">مالك</span>':''} ${u.active?'':'<span class="tag exp">موقوف</span>'}</b><span dir="ltr" style="text-align:right">${h(u.username)}</span><span>${u.is_admin?'كل المخازن':acc||'بدون مخازن'}</span></div><div class="end"><i class="ri-edit-line"></i></div></button>`}).join('')}</div><button class="btn pri blk sm" data-a="user_new" style="margin-top:10px"><i class="ri-user-add-line"></i>إضافة مستخدم</button></div>
    <div class="card"><h3><i class="ri-timer-line"></i>تنبيه الصلاحية</h3><div class="frow c2" style="align-items:end"><label class="f">قبل الانتهاء بـ (يوم)<input class="inp" id="nd" type="number" value="${D.near_days}"></label><button class="btn soft" data-a="nd_save">حفظ</button></div></div>
    <div class="card"><h3><i class="ri-database-2-line"></i>النسخ الاحتياطي</h3><p class="stk" style="margin-bottom:10px">الباقة المجانية لا تعمل نسخًا احتياطيًا تلقائيًا، ويتوقف المشروع إذا بقي بلا استخدام أسبوعًا. حمّل نسخة بشكل دوري.</p><div style="display:flex;gap:8px"><button class="btn pri sm" style="flex:1" data-a="bk_json"><i class="ri-download-cloud-2-line"></i>نسخة كاملة (JSON)</button><button class="btn out sm" style="flex:1" data-a="bk_xls"><i class="ri-file-excel-2-line"></i>Excel</button></div></div>`;
  }
  html+=`<div class="card"><h3><i class="ri-install-line"></i>تثبيت التطبيق</h3><p class="stk">على الأندرويد: قائمة المتصفح ثم «تثبيت التطبيق». على الآيفون: زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».</p></div>`;
  return html;
};
function passForm(){sheet('تغيير كلمة المرور',`<div class="frow"><label class="f">كلمة المرور الحالية<input class="inp" id="pw0" type="password" autocomplete="current-password"></label><label class="f">الجديدة (8 أحرف على الأقل)<input class="inp" id="pw1" type="password" autocomplete="new-password"></label></div>`,`<button class="btn pri" data-a="pass_save">حفظ</button>`)}
function whForm(id){const w=id?W(id):{name:''};sheet(id?'تعديل المخزن':'مخزن جديد',`<label class="f">اسم المخزن<input class="inp" id="wn" value="${h(w.name)}"></label>`,`<button class="btn pri" data-a="wh_save" data-id="${id||''}">حفظ</button>`)}
function userForm(id){
  const D=S.D;const u=id?D.users.find(x=>x.id===id):{name:'',username:'',is_admin:false,active:true};
  const rows=D.warehouses.map(w=>{const a=D.access.find(x=>x.user_id===id&&x.wh_id===w.id);const r=a?a.role:'view';return`<div class="kv" style="align-items:center"><span>${h(w.name)}</span><select class="inp" data-uw="${w.id}" style="width:150px;min-height:38px;padding:6px 10px"><option value="edit" ${r==='edit'?'selected':''}>تعديل (مخزنه)</option><option value="view" ${r==='view'?'selected':''}>عرض فقط</option><option value="none" ${(id&&!a)?'selected':''}>بدون</option></select></div>`}).join('');
  sheet(id?'تعديل مستخدم':'مستخدم جديد',`<div class="frow"><label class="f">الاسم<input class="inp" id="un" value="${h(u.name)}"></label><label class="f">اسم المستخدم (إنجليزي بدون مسافات)<input class="inp" id="uu" value="${h(u.username)}" dir="ltr" style="text-align:right" autocapitalize="none"></label><label class="f">${id?'كلمة مرور جديدة (اتركها فارغة لعدم التغيير)':'كلمة المرور (8 أحرف على الأقل)'}<input class="inp" id="up" type="text" autocomplete="off" dir="ltr" style="text-align:right"></label></div>
  <div class="card" style="background:#f8fafe"><h3><i class="ri-shield-keyhole-line"></i>الصلاحيات حسب المخزن</h3><div class="stk" style="margin-bottom:6px">«تعديل» = يسجل وارد وصادر وجرد في هذا المخزن. «عرض فقط» = يشوف الأرصدة والحركات بدون تعديل.</div>${rows}</div>
  <div class="kv"><span>مالك (كل الصلاحيات)</span><label><input type="checkbox" id="ua" ${u.is_admin?'checked':''}></label></div>${id?`<div class="kv"><span>الحساب نشط</span><label><input type="checkbox" id="uact" ${u.active?'checked':''}></label></div>`:''}`,`<button class="btn pri" data-a="user_save" data-id="${id||''}">حفظ</button>`);
}

/* ---------- actions ---------- */
const A={
  go:t=>go(t.dataset.p),
  more:()=>{sheet('المزيد',`<div class="list">${NAV.filter(n=>!BNAV.includes(n[0])).map(n=>`<button class="it" data-a="go" data-p="${n[0]}"><div class="tile"><i class="${n[2]}"></i></div><div class="mid"><b>${n[1]}</b></div></button>`).join('')}</div>`)},
  close:()=>closeSheet(),
  refresh:async t=>{await run(t,async()=>{await reload();rerender()},'تم التحديث')},
  selwh:t=>{S.wh=t.dataset.w;localStorage.setItem('wh_sel',S.wh);draft=null;S.page==='dash'&&false;rerender()},
  tab:t=>{S.tab[t.dataset.k]=t.dataset.v;if(t.dataset.v==='new')draft=null;rerenderKeep()},
  logf:t=>{S.f['log'+t.dataset.k]=t.dataset.v;rerenderKeep()},
  itf:t=>{S.f.items.t=t.dataset.t;rerenderKeep()},
  item:t=>itemSheet(t.dataset.id),
  item_new:()=>itemForm(),item_edit:t=>itemForm(t.dataset.id),item_save:t=>itemSave(t,t.dataset.id||null),
  item_del:async t=>{if(!await confirmBox('حذف هذا الصنف نهائيًا من القوائم؟','حذف',true))return;const x=await run(t,async()=>{await op('item_del',{id:t.dataset.id});await reload();return 1},'تم الحذف');if(x){closeSheet();rerenderKeep()}},
  go_items:()=>{S.f.items={q:'',t:'all'};go('items')},go_items_raw:()=>{S.f.items={q:'',t:'raw'};go('items')},go_items_semi:()=>{S.f.items={q:'',t:'semi'};go('items')},go_items_fin:()=>{S.f.items={q:'',t:'fin'};go('items')},go_items_low:()=>{S.f.items={q:'',t:'low'};go('items')},go_exp:()=>{S.f.items={q:'',t:'exp'};go('items')},
  go_mfg:()=>go('mfg'),go_in:()=>{S.tab.in='log';go('in')},go_out:()=>{S.tab.out='log';go('out')},
  pick:t=>{const i=+t.dataset.i;draft._reopen=draft._reopen||rerenderKeep;pickItem(i)},
  ladd:()=>{draft.lines.push({});redrawLines()},
  lrm:t=>{draft.lines.splice(+t.dataset.i,1);if(!draft.lines.length)draft.lines.push({});redrawLines()},
  sub:t=>{draft.sub=t.dataset.v;draft.party='';rerenderKeep()},
  submit_out:t=>submitIO(t,'out'),submit_in:t=>submitIO(t,'in'),submit_tr:t=>submitTr(t),submit_count:t=>submitCount(t),
  doc:t=>docSheet(t.dataset.id),
  doc_print:t=>{const d=S.D.docs.find(x=>x.id===t.dataset.id);exportPDF({title:`${docLabel(d)} #${d.no} - ${W(d.wh_id).name}`,cols:['الصنف','الكمية','تاريخ الإنتاج','تاريخ الانتهاء'],rows:d.lines.map(l=>[I(l.item_id).name,fq(l.qty,I(l.item_id)),fdate(l.prod),fdate(l.exp)])})},
  doc_cancel:async t=>{if(!await confirmBox('إلغاء هذه الحركة وعكس أثرها على الرصيد؟','إلغاء الحركة',true))return;const x=await run(t,async()=>{await op('doc_cancel',{id:t.dataset.id});await reload();return 1},'تم إلغاء الحركة');if(x){closeSheet();rerenderKeep()}},
  rec_new:()=>recipeForm(),rec_edit:t=>recipeForm(t.dataset.id),
  rec_del:async t=>{if(!await confirmBox('حذف هذه الوصفة؟','حذف',true))return;await run(t,async()=>{await op('recipe_del',{id:t.dataset.id});await reload()},'تم الحذف');rerenderKeep()},
  run_new:t=>runStart(t.dataset.id),run_finish:t=>runFinish(t.dataset.id),
  run_cancel:async t=>{if(!await confirmBox('إلغاء الجونش وإرجاع المواد الخام للمخزن؟','إلغاء الجونش',true))return;await run(t,async()=>{await op('run_cancel',{run:t.dataset.id});await reload()},'تم إلغاء الجونش وإرجاع المواد');rerenderKeep()},
  party:t=>partySheet(t.dataset.id),party_new:t=>partyForm(null,t.dataset.k),party_edit:t=>partyForm(t.dataset.id),
  party_save:async t=>{const ov=$('#ov');const sel=k=>$(`[data-pt="${k}"]`,ov);const kind=t.dataset.kind;
    const x=await run(t,async()=>{await op('party_save',{id:t.dataset.id||null,kind,name:$('#pf_n').value,phone:$('#pf_p').value,is_supplier:kind==='branch'?false:sel('s').classList.contains('on'),is_customer:kind==='branch'?true:sel('c').classList.contains('on')});await reload();return 1},'تم الحفظ');if(x){closeSheet();rerenderKeep()}},
  party_del:async t=>{if(!await confirmBox('حذف هذا الاسم من القوائم؟ الحركات القديمة تبقى في السجل.','حذف',true))return;const x=await run(t,async()=>{await op('party_del',{id:t.dataset.id});await reload();return 1},'تم الحذف');if(x){closeSheet();rerenderKeep()}},
  repk:t=>{S.f.rep.k=t.dataset.v;rerenderKeep()},repdir:t=>{S.f.rep.dir=t.dataset.v;rerenderKeep()},
  rep_pdf:()=>exportPDF(buildReport()),
  rep_xls:async t=>{const r=buildReport();await run(t,()=>exportXLSX([r],'مخزني-'+r.title.replace(/\s+/g,'-')+'.xlsx'))},
  pass:()=>passForm(),
  pass_save:async t=>{const x=await run(t,async()=>{await op('change_pass',{old:$('#pw0').value,new:$('#pw1').value});return 1},'تم تغيير كلمة المرور');if(x)closeSheet()},
  logout:()=>logout(),
  wh_new:()=>whForm(),wh_edit:t=>whForm(t.dataset.id),
  wh_save:async t=>{const x=await run(t,async()=>{await op('wh_save',{id:t.dataset.id||null,name:$('#wn').value});await reload();return 1},'تم الحفظ');if(x){closeSheet();rerender()}},
  user_new:()=>userForm(),user_edit:t=>userForm(t.dataset.id),
  user_save:async t=>{const access=$$('[data-uw]').map(s=>({wh:s.dataset.uw,role:s.value})).filter(a=>a.role!=='none');
    const p={id:t.dataset.id||null,name:$('#un').value,username:$('#uu').value,password:$('#up').value,is_admin:$('#ua').checked,active:$('#uact')?$('#uact').checked:true,access};
    const x=await run(t,async()=>{await op('user_save',p);await reload();return 1},'تم حفظ المستخدم');if(x){closeSheet();rerender()}},
  nd_save:async t=>{await run(t,async()=>{await op('meta_save',{near_days:+$('#nd').value});await reload()},'تم الحفظ');rerender()},
  bk_json:async t=>{const d=await run(t,()=>op('export'));if(!d)return;const b=new Blob([JSON.stringify(d,null,1)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='makhzan-backup-'+todayStr()+'.json';document.body.appendChild(a);a.click();a.remove();toast('تم تحميل النسخة الاحتياطية')},
  bk_xls:async t=>{await run(t,async()=>{const D=S.D;const sheets=[];
    S.D.warehouses.forEach(w=>sheets.push({title:'أرصدة '+w.name,cols:['الصنف','النوع','الرصيد','بالوحدة الأساسية','الوحدة','تاريخ الإنتاج','تاريخ الانتهاء'],rows:D.lots.filter(l=>l.wh_id===w.id).map(l=>{const i=I(l.item_id);return[i.name,TYPES[i.type],fq(l.qty,i),+l.qty,i.unit,fdate(l.prod_date),fdate(l.exp_date)]})}));
    sheets.push({title:'الحركات',cols:['رقم','التاريخ','المخزن','النوع','الطرف','الصنف','الكمية','بالأساسية'],rows:D.docs.filter(d=>d.status==='ok').flatMap(d=>d.lines.map(l=>{const i=I(l.item_id);return['#'+d.no,fdate(d.date),W(d.wh_id).name,docLabel(d),partyName(d),i.name,fq(l.qty,i),+l.qty]}))});
    sheets.push({title:'الأصناف',cols:['الاسم','النوع','الكود','الوحدة','القطع في العلبة','العلب في الكرتونة','الوزن جم'],rows:D.items.map(i=>[i.name,TYPES[i.type],i.code||'',i.unit,i.box_qty||'',i.carton_boxes||'',i.weight_g||''])});
    await exportXLSX(sheets,'makhzan-'+todayStr()+'.xlsx')})},
};
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-a]');if(!t)return;
  const f=A[t.dataset.a];if(f){e.preventDefault();try{f(t,e)}catch(x){toast(x.message,true);console.error(x)}}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.token&&S.D&&!$('#ov')&&!draft){reload().then(()=>{if(!$('#ov')&&!draft)rerenderKeep()}).catch(()=>{})}});
// picker result handler: pickItem uses draft._back after selection
boot();
