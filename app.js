"use strict";
var NAMES=["centers","groups","students","payments","receipts"];
var S={centers:[],groups:[],students:[],payments:[],receipts:[]};
var db=null,loaded={};
var pad=function(n){return String(n).padStart(2,"0")};
var now=new Date();
var TODAY=now.getFullYear()+"-"+pad(now.getMonth()+1)+"-"+pad(now.getDate());
var THIS=TODAY.slice(0,7);
var ui={tab:"home",pay:THIS,fee:THIS,center:"",group:"",unpaid:false,q:"",date:TODAY,year:now.getFullYear()};

/* ---------- logic ---------- */
function addM(m,n){var y=+m.slice(0,4),i=y*12+(+m.slice(5,7)-1)+n;return Math.floor(i/12)+"-"+pad(i%12+1)}
/* paid on or before the cutoff day: next month's payout; after it: the one after */
function payoutOf(date,cutoff){return addM(date.slice(0,7),+date.slice(8,10)<=cutoff?1:2)}
function mName(m){return new Date(+m.slice(0,4),+m.slice(5,7)-1,1).toLocaleDateString("en-GB",{month:"long",year:"numeric"})}
function money(n){return (Math.round(n*100)/100).toLocaleString("en-US",{maximumFractionDigits:2})+" MAD"}
function byId(c,id){return S[c].find(function(x){return x.id===id})}
function sum(a,f){return a.reduce(function(t,x){return t+f(x)},0)}
function share(p){return p.amount*p.pct/100}
function cutoffOf(cid){var c=byId("centers",cid);return c?c.cutoff:20}
function payoutP(p){return payoutOf(p.date,cutoffOf(p.centerId))}
function active(st,m){return m>=st.start&&!(st.out||[]).some(function(r){return m>=r[0]&&(!r[1]||m<r[1])})}
function paysFor(sid,m){return S.payments.filter(function(p){return p.studentId===sid&&p.month===m})}
function dueOf(st,m){
  if(st.over&&st.over[m]!=null)return st.over[m];
  var p=paysFor(st.id,m)[0];if(p&&p.due!=null)return p.due;
  if(st.fee!=null)return st.fee;
  var g=byId("groups",st.groupId);return g?g.fee:0}
function status(st,m){var due=dueOf(st,m),paid=sum(paysFor(st.id,m),function(p){return p.amount});
  return{due:due,paid:paid,left:Math.max(0,due-paid),k:due<=0?"free":paid>=due?"paid":paid>0?"partial":"unpaid"}}
function totals(cid,m){
  var mine=S.payments.filter(function(p){return !cid||p.centerId===cid}),rec=S.receipts.filter(function(r){return !cid||r.centerId===cid});
  var exp=sum(mine.filter(function(p){return payoutP(p)===m}),share);
  var got=sum(rec.filter(function(r){return r.month===m}),function(r){return r.amount});
  var owed=sum(mine.filter(function(p){return payoutP(p)<=m}),share)-sum(rec.filter(function(r){return r.month<=m}),function(r){return r.amount});
  return{exp:exp,got:got,owed:Math.round(owed*100)/100}}

/* ---------- helpers ---------- */
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return"&#"+c.charCodeAt(0)+";"})}
var $=function(s){return document.querySelector(s)};
var toastT;
function toast(t){var e=$("#toast");e.textContent=t;e.hidden=false;clearTimeout(toastT);toastT=setTimeout(function(){e.hidden=true},6000)}
function fail(e){toast("Not saved. Try again, and save a backup if it keeps happening. ("+((e&&e.code)||"error")+")")}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
function save(c,obj){var d=Object.assign({},obj),id=d.id||uid();delete d.id;return db.collection(c).doc(id).set(d).catch(fail)}
function del(c,id){return db.collection(c).doc(id).delete().catch(fail)}
function num(v){var n=parseFloat(String(v).replace(",","."));return isFinite(n)&&n>=0?n:null}
function btn(label,a,id,cls){return '<button type="button" class="'+(cls||"")+'" data-a="'+a+'" data-id="'+esc(id||"")+'">'+label+"</button>"}
function field(id,label,value,attr){return '<label for="'+id+'">'+label+'</label><input id="'+id+'" value="'+esc(value)+'" '+(attr||"")+">"}
function options(list,sel,first){return (first?'<option value="">'+first+"</option>":"")+list.map(function(x){return '<option value="'+esc(x.id)+'"'+(x.id===sel?" selected":"")+">"+esc(x.label||x.name)+"</option>"}).join("")}
function groupList(){return S.groups.map(function(g){var c=byId("centers",g.centerId);return{id:g.id,label:(c?c.name+" · ":"")+g.name}})}
function monthBar(key,label){return '<div class="month">'+btn("‹","month",key+":-1")+"<b>"+label+" "+mName(ui[key])+"</b>"+btn("›","month",key+":1")+"</div>"}
function sorted(a){return a.slice().sort(function(x,y){return String(x.name).localeCompare(y.name)})}

/* ---------- views ---------- */
function bar(part,whole){return '<div class="bar"><i style="width:'+(whole>0?Math.min(100,Math.round(part/whole*100)):0)+'%"></i></div>'}
function avatar(name){return '<span class="avatar" aria-hidden="true">'+esc(String(name).trim().split(/\s+/).slice(0,2).map(function(w){return Array.from(w)[0]||""}).join("").toUpperCase())+"</span>"}
function home(){
  var m=ui.pay,t=totals("",m),next=addM(m,1),h="<h1>Payouts</h1>"+monthBar("pay","Paid to you in");
  if(!S.centers.length)return h+'<div class="card"><h2>Start here</h2><p>1. Add your first center.<br>2. Add its groups with their fee and your percentage.<br>3. Add the students.</p>'+btn("Add a center","center","","primary")+"</div>";
  h+='<div class="hero"><div class="soft">Expected for '+mName(m)+'</div><div class="big">'+money(t.exp)+"</div>"+bar(t.got,t.exp)+'<div class="stats"><div><span class="soft">Received</span><b>'+money(t.got)+'</b></div><div><span class="soft">'+(t.owed<0?"Extra received":"Still owed, incl. earlier")+"</span><b>"+money(Math.abs(t.owed))+'</b></div></div><div class="foot"><span class="soft">Building for '+mName(next)+"</span><b>"+money(totals("",next).exp)+"</b></div></div>";
  sorted(S.centers).forEach(function(c){
    var x=totals(c.id,m),ps=S.payments.filter(function(p){return p.centerId===c.id&&payoutP(p)===m});
    h+='<div class="card"><div class="row"><h2>'+esc(c.name)+"</h2>"+btn("Record money received","receipt",c.id,"primary")+"</div>"+bar(x.got,x.exp)+'<div class="stats"><div><span class="soft">Expected</span><b>'+money(x.exp)+'</b></div><div><span class="soft">Received</span><b class="good">'+money(x.got)+'</b></div><div><span class="soft">Balance owed</span><b class="'+(x.owed>0?"bad":"")+'">'+money(x.owed)+"</b></div></div>";
    S.groups.filter(function(g){return g.centerId===c.id}).forEach(function(g){
      var gp=ps.filter(function(p){return p.groupId===g.id});
      if(gp.length)h+='<div class="line"><div>'+esc(g.name)+'<div class="soft">'+money(sum(gp,function(p){return p.amount}))+" collected</div></div><div class=right>"+money(sum(gp,share))+"</div></div>"});
    var other=ps.filter(function(p){return !byId("groups",p.groupId)});
    if(other.length)h+='<div class="line"><div>Deleted groups</div><div class=right>'+money(sum(other,share))+"</div></div>";
    S.receipts.filter(function(r){return r.centerId===c.id&&r.month===m}).forEach(function(r){
      h+='<div class="line"><div class="soft">Received '+esc(r.date)+(r.note?" · "+esc(r.note):"")+'</div><div class="right">'+money(r.amount)+" "+btn("Edit","editReceipt",r.id)+"</div></div>"});
    h+="</div>"});
  return h}

function fees(){
  var m=ui.fee,h="<h1>Student fees</h1>"+monthBar("fee","Fees for");
  h+='<div class="filters"><select id="fCenter" aria-label="Center">'+options(sorted(S.centers),ui.center,"All centers")+'</select><select id="fGroup" aria-label="Group">'+options(groupList().filter(function(g){return !ui.center||byId("groups",g.id).centerId===ui.center}),ui.group,"All groups")+'</select><input id="fQ" type="search" placeholder="Search a name" aria-label="Search a name" value="'+esc(ui.q)+'">'+btn(ui.unpaid?"Showing unpaid only":"Show unpaid only","unpaid","",ui.unpaid?"primary":"")+"</div>";
  h+='<div class="card">'+field("payDate","Payment date used by the Paid button",ui.date,'type="date"')+"</div>";
  var any=false;
  S.groups.filter(function(g){return (!ui.center||g.centerId===ui.center)&&(!ui.group||g.id===ui.group)}).forEach(function(g){
    var c=byId("centers",g.centerId);if(!c)return;
    var all=sorted(S.students.filter(function(s){return s.groupId===g.id&&active(s,m)}));
    var list=all.filter(function(s){var k=status(s,m).k;return (!ui.unpaid||k==="unpaid"||k==="partial")&&s.name.toLowerCase().indexOf(ui.q.toLowerCase())>=0});
    if(!list.length)return;any=true;
    var paid=all.filter(function(s){var k=status(s,m).k;return k==="paid"||k==="free"}).length;
    h+='<div class="card"><div class="row"><h2>'+esc(c.name)+" · "+esc(g.name)+'</h2><span class="pill">You get '+g.pct+'%</span></div>'+bar(paid,all.length)+'<div class="soft" style="margin-bottom:8px">'+paid+" of "+all.length+" paid</div>";
    list.forEach(function(s){
      var x=status(s,m),prev=addM(m,-1),ps=paysFor(s.id,m);
      var missed=m<=addM(THIS,1)&&active(s,prev)&&status(s,prev).k==="unpaid"&&!(s.kept||{})[m]&&x.k==="unpaid";
      var note=x.k==="paid"||x.k==="partial"?money(x.paid)+" of "+money(x.due)+" · your share in "+ps.map(function(p){return mName(payoutP(p))}).filter(function(v,i,a){return a.indexOf(v)===i}).join(", "):money(x.due);
      h+='<div class="line">'+avatar(s.name)+"<div>"+btn(esc(s.name),"student",s.id,"link")+'<div class="soft">'+note+"</div></div><div class=right>"+(x.k==="paid"?'<span class="pill good">Paid</span>':x.k==="free"?'<span class="pill">Free</span>':btn(x.k==="partial"?"Paid rest":"Paid","pay",s.id,"primary"))+"</div></div>";
      if(missed)h+='<div class="alert row"><span>Did not pay '+mName(prev)+".</span><span>"+btn("Keep","keep",s.id)+" "+btn("Leave out","out",s.id,"danger")+"</span></div>"});
    h+="</div>"});
  if(!any)h+='<div class="card">No students to show for '+mName(m)+". Add students in Centers, or change the filters.</div>";
  return h}

function setup(){
  var h='<div class="row"><h1>Centers</h1>'+btn("Add a center","center","","primary")+"</div>";
  sorted(S.centers).forEach(function(c){
    var gs=sorted(S.groups.filter(function(g){return g.centerId===c.id}));
    var n=S.students.filter(function(s){return active(s,THIS)&&gs.some(function(g){return g.id===s.groupId})}).length;
    h+='<div class="card"><div class="row"><div><h2>'+esc(c.name)+'</h2><div class="soft">'+gs.length+" groups · "+n+" students · cutoff day "+c.cutoff+"</div></div>"+btn("Edit","center",c.id)+"</div>";
    gs.forEach(function(g){
      var st=S.students.filter(function(s){return s.groupId===g.id}),on=st.filter(function(s){return active(s,THIS)}),off=st.filter(function(s){return !active(s,THIS)&&s.start<=THIS});
      h+='<h3>'+esc(g.name)+" · "+money(g.fee)+" · you get "+g.pct+"% · "+on.length+" students</h3><div>"+btn("Add students","addStudents",g.id)+" "+btn("Edit group","group",g.id)+"</div>";
      sorted(on).concat(sorted(st.filter(function(s){return s.start>THIS}))).forEach(function(s){
        h+='<div class="line">'+avatar(s.name)+"<div>"+btn(esc(s.name),"student",s.id,"link")+'</div><div class="right soft">'+(s.fee==null?"group fee":money(s.fee))+(s.start>THIS?" · from "+mName(s.start):"")+"</div></div>"});
      sorted(off).forEach(function(s){h+='<div class="line"><div class="soft">'+esc(s.name)+" (left out)</div><div>"+btn("Bring back","back",s.id)+"</div></div>"})});
    h+='<div class="actions">'+btn("Add a group","group","new:"+c.id)+"</div></div>"});
  return h}

function reports(){
  var y=ui.year,rows="",te=0,tg=0;
  for(var i=1;i<=12;i++){var m=y+"-"+pad(i),t=totals("",m);te+=t.exp;tg+=t.got;rows+="<tr><td>"+mName(m).split(" ")[0]+"</td><td>"+money(t.exp)+"</td><td>"+money(t.got)+"</td></tr>"}
  var inY=function(m){return m.slice(0,4)===String(y)};
  var by=sorted(S.centers).map(function(c){return "<tr><td>"+esc(c.name)+"</td><td>"+money(sum(S.payments.filter(function(p){return p.centerId===c.id&&inY(payoutP(p))}),share))+"</td><td>"+money(sum(S.receipts.filter(function(r){return r.centerId===c.id&&inY(r.month)}),function(r){return r.amount}))+"</td></tr>"}).join("");
  var gr=groupList().map(function(g){return "<tr><td>"+esc(g.label)+"</td><td>"+money(sum(S.payments.filter(function(p){return p.groupId===g.id&&inY(payoutP(p))}),share))+"</td></tr>"}).join("");
  var head="<tr><th></th><th>Expected</th><th>Received</th></tr>";
  return "<h1>Reports</h1>"+'<div class="month">'+btn("‹","year","-1")+"<b>"+y+"</b>"+btn("›","year","1")+"</div>"+
   '<div class="card"><h2>By month of payout</h2><div class="scroll"><table>'+head+rows+"<tr><th>Total</th><th>"+money(te)+"</th><th>"+money(tg)+"</th></tr></table></div></div>"+
   '<div class="card"><h2>By center</h2><div class="scroll"><table>'+head+by+"</table></div></div>"+
   '<div class="card"><h2>Your share by group</h2><div class="scroll"><table>'+gr+"</table></div></div>"+
   '<div class="card"><h2>Backup</h2><p class="soft">Save a copy once a month. The spreadsheet file opens in Excel or Numbers.</p><div class="actions">'+btn("Save backup","backup","","primary")+btn("Save payments spreadsheet","csv")+'</div><label for="restore">Restore from a backup file</label><input id="restore" type="file" accept=".json,application/json"></div>'+syncCard()}

var ICONS={home:"M3 7h15a3 3 0 013 3v8a2 2 0 01-2 2H5a2 2 0 01-2-2zM3 7l12-4v4M16 14h1",fees:"M9 11l3 3 8-8M20 12v6a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h9",setup:"M4 21V5a2 2 0 012-2h8a2 2 0 012 2v16M16 10h3a1 1 0 011 1v10M2 21h20M8 8h4M8 12h4M8 16h4",reports:"M5 20v-6M12 20V4M19 20v-10"};
var TABS=[["home","Payouts",home],["fees","Fees",fees],["setup","Centers",setup],["reports","Reports",reports]];
function render(){
  if(Object.keys(loaded).length<NAMES.length)return;
  var f=document.activeElement,id=f&&f.id,pos=id==="fQ"?f.selectionStart:null;
  $("#nav").innerHTML=TABS.map(function(t){return '<button data-a="tab" data-id="'+t[0]+'"'+(ui.tab===t[0]?' aria-current="page"':"")+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+ICONS[t[0]]+'"/></svg>'+t[1]+"</button>"}).join("");
  $("#app").innerHTML=TABS.find(function(t){return t[0]===ui.tab})[2]();
  if(id&&$("#app #"+id)){var e=$("#"+id);e.focus({preventScroll:true});if(pos!=null)e.setSelectionRange(pos,pos)}}

/* ---------- sheets (forms) ---------- */
var onSave=null;
function sheet(title,body,save_,extra){onSave=save_;$("#sheet").innerHTML='<div role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><h2>'+esc(title)+"</h2><form id=form>"+body+'<div class="actions">'+(save_?'<button class="primary">Save</button>':"")+btn("Close","close")+(extra||"")+"</div></form></div>";$("#sheet").hidden=false}
function close_(){$("#sheet").hidden=true;$("#sheet").innerHTML="";onSave=null}
function val(id){return $("#"+id).value.trim()}
function ask(text,yes,fn){sheet("Are you sure?","<p>"+esc(text)+"</p>",null,btn(yes,"yes","","danger"));onSave=fn}

function centerSheet(id){
  var c=byId("centers",id)||{name:"",cutoff:20};
  sheet(id?"Edit center":"Add a center",field("cName","Center name",c.name,"required")+field("cCut","Cutoff day (students paying by this day count for the next payout)",c.cutoff,'type="number" min="1" max="31" required'),
    function(){save("centers",{id:id||"",name:val("cName"),cutoff:+val("cCut")||20})},id?btn("Delete center","delCenter",id,"danger"):"")}
function groupSheet(key){
  var isNew=key.indexOf("new:")===0,g=isNew?{centerId:key.slice(4),name:"",fee:"",pct:50}:byId("groups",key);
  sheet(isNew?"Add a group":"Edit group",field("gName","Group name",g.name,"required")+field("gFee","Usual monthly fee per student (MAD)",g.fee,'inputmode="decimal" required')+field("gPct","Your percentage",g.pct,'inputmode="decimal" required')+(isNew?"":'<label><input type="checkbox" id="gRe" style="width:auto;min-height:0"> Also apply this percentage to payments already recorded</label>'),
    function(){var fee=num(val("gFee")),pct=num(val("gPct"));if(fee==null||pct==null||pct>100){toast("Enter a fee, and a percentage from 0 to 100.");return false}
      var re=$("#gRe")&&$("#gRe").checked;
      save("groups",{id:isNew?"":key,centerId:g.centerId,name:val("gName"),fee:fee,pct:pct});
      if(re)eachSeq(S.payments.filter(function(p){return p.groupId===key}),function(p){return save("payments",Object.assign({},p,{pct:pct}))})},
    isNew?"":btn("Delete group","delGroup",key,"danger"))}
function addSheet(gid){
  sheet("Add students",'<label for="names">One name per line</label><textarea id="names" rows="7" required></textarea>'+field("sStart","Starting month",ui.fee,'type="month" required')+field("sFee","Special monthly fee (leave empty for the group fee)","",'inputmode="decimal"'),
    function(){var names=val("names").split("\n").map(function(n){return n.trim()}).filter(Boolean),fee=val("sFee")===""?null:num(val("sFee")),start=val("sStart")||THIS;
      eachSeq(names,function(n){return save("students",{groupId:gid,name:n,fee:fee,start:start,out:[]})})})}
function studentSheet(id){
  var s=byId("students",id),m=ui.fee,x=status(s,m);
  var hist=S.payments.filter(function(p){return p.studentId===id}).sort(function(a,b){return b.date.localeCompare(a.date)});
  sheet(s.name,field("sName","Name",s.name,"required")+'<label for="sGroup">Group</label><select id="sGroup">'+options(groupList(),s.groupId)+"</select>"+
    field("sFee","Special monthly fee (empty = group fee)",s.fee==null?"":s.fee,'inputmode="decimal"')+
    field("sOver","Amount for "+mName(m)+" only (empty = usual)",s.over&&s.over[m]!=null?s.over[m]:"",'inputmode="decimal"')+
    "<h3>Record a part payment for "+mName(m)+" ("+money(x.left)+" left)</h3>"+field("pAmt","Amount (MAD)","",'inputmode="decimal"')+field("pDate","Date paid",ui.date,'type="date"')+
    "<h3>Payment history</h3>"+(hist.length?hist.map(function(p){return '<div class="line"><div>'+money(p.amount)+'<div class="soft">for '+mName(p.month)+" · paid "+esc(p.date)+"</div></div>"+btn("Remove","delPay",p.id,"danger")+"</div>"}).join(""):'<p class="soft">No payments yet.</p>'),
    function(){
      var over=Object.assign({},s.over||{}),o=val("sOver")===""?null:num(val("sOver"));if(o==null)delete over[m];else over[m]=o;
      var next=Object.assign({},s,{name:val("sName"),groupId:val("sGroup"),fee:val("sFee")===""?null:num(val("sFee")),over:over});
      var amt=num(val("pAmt"));
      save("students",next);
      /* keep the amount due on this month's records in step with what was typed */
      var due=o!=null?o:next.fee!=null?next.fee:byId("groups",next.groupId).fee;
      eachSeq(paysFor(id,m),function(p){return p.due===due?Promise.resolve():save("payments",Object.assign({},p,{due:due}))});
      if(amt)record(next,m,amt,val("pDate")||TODAY,due)},
    btn(active(s,m)?"Leave out from "+mName(m):"Bring back",active(s,m)?"out":"back",id)+btn("Delete student","delStudent",id,"danger"))}
function receiptSheet(cid,id){
  var r=id?byId("receipts",id):{centerId:cid,month:ui.pay,amount:Math.max(0,totals(cid,ui.pay).owed),date:TODAY,note:""};
  sheet("Money from "+byId("centers",r.centerId).name,field("rAmt","Amount received (MAD)",r.amount,'inputmode="decimal" required')+field("rMonth","Payout month",r.month,'type="month" required')+field("rDate","Date received",r.date,'type="date" required')+field("rNote","Note (optional)",r.note),
    function(){var a=num(val("rAmt"));if(a==null){toast("Enter the amount.");return false}
      save("receipts",{id:id||"",centerId:r.centerId,month:val("rMonth")||ui.pay,amount:a,date:val("rDate")||TODAY,note:val("rNote")})},
    id?btn("Delete","delReceipt",id,"danger"):"")}

function record(s,m,amount,date,due){var g=byId("groups",s.groupId);save("payments",{studentId:s.id,groupId:g.id,centerId:g.centerId,pct:g.pct,month:m,amount:amount,date:date,due:due})}
function eachSeq(list,fn){return list.reduce(function(p,x){return p.then(function(){return fn(x)})},Promise.resolve())}
function leaveOut(s,m){var out=(s.out||[]).slice();out.push([m,null]);save("students",Object.assign({},s,{out:out}))}
function bringBack(s,m){var out=(s.out||[]).map(function(r){return !r[1]||r[1]>m?[r[0],m]:r}).filter(function(r){return r[1]>r[0]});save("students",Object.assign({},s,{out:out}))}

/* ---------- backup ---------- */
function file(name,data){
  var type=/json$/.test(name)?"application/json":"text/csv";
  var f=new File([data],name,{type:type});
  if(matchMedia("(pointer:coarse)").matches&&navigator.canShare&&navigator.canShare({files:[f]})){
    navigator.share({files:[f]}).catch(function(e){if(e.name!=="AbortError")download(name,f)});return}
  download(name,f)}
function download(name,blob){var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},60000)}
function cell(v){v=String(v==null?"":v);if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'}
function csv(){
  var rows=[["Center","Group","Student","Fees for","Date paid","Amount MAD","Percent","Your share MAD","Payout month"]];
  S.payments.slice().sort(function(a,b){return a.date.localeCompare(b.date)}).forEach(function(p){
    var c=byId("centers",p.centerId),g=byId("groups",p.groupId),s=byId("students",p.studentId);
    rows.push([c&&c.name,g&&g.name,s&&s.name,p.month,p.date,p.amount,p.pct,share(p),payoutP(p)])});
  file("payments-"+TODAY+".csv","\ufeff"+rows.map(function(r){return r.map(cell).join(",")}).join("\r\n"))}
function restore(f){
  var rd=new FileReader();
  rd.onload=function(){
    var d,items=[];
    try{d=JSON.parse(rd.result);NAMES.forEach(function(c){d[c].forEach(function(x){if(!/^[\w-]+$/.test(x.id))throw 0;items.push([c,x])})})}catch(e){toast("That is not a backup from this app.");return}
    ask("Restore "+items.length+" records? Records with the same identity are overwritten. Nothing else is deleted.","Restore",function(){toast("Restoring…");eachSeq(items,function(i){return save(i[0],i[1])}).then(function(){toast("Restore finished.")})})};
  rd.readAsText(f)}

/* ---------- events ---------- */
var acts={
  tab:function(id){ui.tab=id;scrollTo(0,0)},
  month:function(v){var p=v.split(":");ui[p[0]]=addM(ui[p[0]],+p[1])},
  year:function(v){ui.year+=+v},
  unpaid:function(){ui.unpaid=!ui.unpaid},
  close:close_,
  yes:function(){var f=onSave;close_();f()},
  center:centerSheet,group:groupSheet,addStudents:addSheet,student:studentSheet,
  receipt:function(cid){receiptSheet(cid)},
  editReceipt:function(id){receiptSheet(null,id)},
  pay:function(id){var s=byId("students",id),x=status(s,ui.fee);if(x.left>0){record(s,ui.fee,x.left,ui.date||TODAY,x.due);toast(s.name+": "+money(x.left)+" recorded on "+(ui.date||TODAY))}},
  keep:function(id){var s=byId("students",id),k=Object.assign({},s.kept||{});k[ui.fee]=true;save("students",Object.assign({},s,{kept:k}))},
  out:function(id){var s=byId("students",id),m=ui.fee;close_();ask("Leave "+s.name+" out from "+mName(m)+"? Past payments stay, and you can bring them back.","Leave out",function(){leaveOut(s,m)})},
  back:function(id){bringBack(byId("students",id),ui.tab==="fees"?ui.fee:THIS);close_()},
  delPay:function(id){ask("Remove this payment?","Remove",function(){del("payments",id)})},
  delReceipt:function(id){ask("Delete this money received?","Delete",function(){del("receipts",id)})},
  delStudent:function(id){ask("Delete this student and all their payments? To keep the history, use Leave out instead.","Delete",function(){eachSeq(S.payments.filter(function(p){return p.studentId===id}),function(p){return del("payments",p.id)}).then(function(){del("students",id)})})},
  delGroup:function(id){ask("Delete this group and its student list? Money already recorded still counts.","Delete",function(){eachSeq(S.students.filter(function(s){return s.groupId===id}),function(s){return del("students",s.id)}).then(function(){del("groups",id)})})},
  delCenter:function(id){ask("Delete this center with its groups, students, payments and money received? This cannot be undone.","Delete everything",function(){
    var gs=S.groups.filter(function(g){return g.centerId===id}),items=[];
    S.payments.forEach(function(p){if(p.centerId===id)items.push(["payments",p.id])});
    S.receipts.forEach(function(r){if(r.centerId===id)items.push(["receipts",r.id])});
    S.students.forEach(function(s){if(gs.some(function(g){return g.id===s.groupId}))items.push(["students",s.id])});
    gs.forEach(function(g){items.push(["groups",g.id])});items.push(["centers",id]);
    eachSeq(items,function(i){return del(i[0],i[1])})})},
  backup:function(){file("teaching-backup-"+TODAY+".json",JSON.stringify(S))},
  signIn:function(){signInSheet()},signOut:function(){Store.signOut()},
  csv:csv};
document.addEventListener("click",function(e){var b=e.target.closest("[data-a]");if(!b)return;acts[b.dataset.a](b.dataset.id);render()});
document.addEventListener("submit",function(e){e.preventDefault();if(onSave&&onSave()!==false){close_();render()}});
document.addEventListener("change",function(e){var i=e.target.id;
  if(i==="fCenter"){ui.center=e.target.value;ui.group=""}else if(i==="fGroup")ui.group=e.target.value;else if(i==="payDate")ui.date=e.target.value||TODAY;else if(i==="restore"){if(e.target.files[0])restore(e.target.files[0]);return}else return;render()});
document.addEventListener("input",function(e){if(e.target.id==="fQ"){ui.q=e.target.value;render()}});

function start(store){
  db=store;loaded={};
  NAMES.forEach(function(c){S[c]=[]});
  return NAMES.map(function(c){return db.collection(c).onSnapshot(function(snap){
    S[c]=snap.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});
    loaded[c]=true;render()},
    function(e){toast("Your data could not be loaded. ("+((e&&e.code)||"error")+")")})})}
