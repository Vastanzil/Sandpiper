/* Connects the imported planner to Android. The planner file itself is untouched:
   this script only (a) schedules its reminders with Android's AlarmManager so they fire when the app is closed,
   and (b) makes its "Notify me" button request the Android notification permission. */
(function(){
  var N=window.SandpiperNative||(window.parent&&window.parent!==window&&window.parent.SandpiperNative)||null;
  if(!N)return;
  var KEY='sandpiper_reminders',IDS='sp_native_ids',orig=Storage.prototype.setItem;
  function call(f){try{var a=[].slice.call(arguments,1);return N[f]?N[f].apply(N,a):null}catch(e){return null}}
  function sync(){
    var items=[],prev=[];
    try{items=JSON.parse(localStorage.getItem(KEY)||'[]')}catch(e){}
    try{prev=JSON.parse(localStorage.getItem(IDS)||'[]')}catch(e){}
    if(!Array.isArray(items))items=[];if(!Array.isArray(prev))prev=[];
    var want={};
    items.forEach(function(it){
      if(!it||it.done||!it.date||!it.id)return;
      var t=(it.time||'09:00').split(':'),id='pl_'+it.id;want[id]=1;
      call('schedule',JSON.stringify({id:id,kind:'reminder',title:String(it.title||'Reminder'),date:it.date,h:+t[0]||0,m:+t[1]||0,repeat:'none'}));
    });
    prev.forEach(function(id){if(!want[id])call('cancel',id)});
    try{orig.call(localStorage,IDS,JSON.stringify(Object.keys(want)))}catch(e){}
  }
  Storage.prototype.setItem=function(k){var r=orig.apply(this,arguments);if(k===KEY)sync();return r};
  function ui(){
    var b=document.getElementById('cm-notify');if(!b)return;
    var upd=function(){b.textContent=call('notifEnabled')?'Notify me ✓':'Notify me'};
    upd();b.onclick=function(){call('requestNotif');setTimeout(upd,1200);setTimeout(upd,4000)};
    var n=document.querySelector('.cm-note');
    if(n)n.textContent='Reminders are saved on this device and delivered by Android, even when Sandpiper is closed.';
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){ui();sync()});else{ui();sync()}
})();

/* ---- Close the Day -> Sandpiper Day Hub ----
   Wraps the planner's own resolve() (called by the Close the Day button). The planner file is not edited.
   1. Captures what the planner had that day (tasks, weights, points, streak).
   2. Asks the host to drain the open Fitness ports (daily reports, stars) and record Zen + Planner + Fitness data.
   3. Banks the host's bonus points (Fitness stars, focus sessions) into the planner's own points total. */
(function(){
  var hub=null;try{hub=window.parent&&window.parent!==window?window.parent.SpHub:null}catch(e){}
  if(!hub||typeof window.resolve!=='function')return;
  var orig=window.resolve;
  /* One close per calendar day. The planner's own resolve() advances its streak, stars and day counter every time it runs,
     so it must not run again once today is closed. The host owns the rule (SpHub.canClose); the planner file is not edited. */
  function canClose(){try{return typeof hub.canClose!=='function'||hub.canClose()}catch(e){return true}}
  function mark(){try{var b=document.getElementById('end');if(!b)return;var c=canClose();b.style.opacity=c?'':'.5';b.title=c?'':'Today is already closed'}catch(e){}}
  document.addEventListener('visibilitychange',mark);setInterval(mark,60000);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mark);else mark();
  window.resolve=function(kind){
    if(!canClose()){try{hub.hint('Today is already closed. The next day can be closed tomorrow.')}catch(e){}mark();return}
    var snap=null;
    try{
      var done=tasks.filter(function(t){return t.n}).map(function(t){return{n:String(t.n),w:t.w|0,done:!!t.done,tree:!!t.id,lid:String(t.lid||'')}});
      snap={kind:kind,pointsDone:pts(),pointsPlanned:denom(),tasks:done};
    }catch(e){}
    var out=orig.apply(this,arguments);
    try{
      if(snap){
        snap.streak=S.streak;snap.stars=S.stars.length;snap.day=S.day;snap.mastered=S.mast?S.mast.size:0;
        var res=hub.closeDay(snap);
        if(res&&res.bonus>0){S.pts+=res.bonus;hud()}
        if(res&&res.message)setTimeout(function(){toast(res.message)},3600);
        mark();
        snap.pointsTotal=S.pts;
      }
    }catch(e){}
    return out;
  };
})();

/* ---- Plan watcher -> Sandpiper (so a day you forget to close still has its tasks) ----
   The planner keeps its plan only in memory, so a copy of the task list (names, weights, done flags) is sent to the host
   whenever it changes, and when the page is hidden. The host files completions under the date they happened.
   The planner file is not edited: this only reads its globals (tasks, pts, denom), exactly like the Close the Day wrapper. */
(function(){
  var hub=null;try{hub=window.parent&&window.parent!==window?window.parent.SpHub:null}catch(e){}
  if(!hub||typeof hub.planSnapshot!=='function')return;
  var last='';
  function snap(){
    try{
      if(typeof tasks==='undefined')return;
      var list=tasks.filter(function(t){return t&&t.n&&String(t.n).trim()}).map(function(t){return{n:String(t.n).trim().slice(0,120),w:t.w|0,done:!!t.done,tree:!!t.id,lid:String(t.lid||'')}});
      var s={tasks:list,pointsDone:pts(),pointsPlanned:denom()},j=JSON.stringify(s);
      if(j===last)return;last=j;hub.planSnapshot(s);
    }catch(e){}
  }
  window.__spSnap=snap;   // lets the list auto-sync report the plan straight after it changes it
  setInterval(snap,3000);
  document.addEventListener('visibilitychange',snap);
  window.addEventListener('pagehide',snap);
})();

/* ---- Sparkle icon (top-left of the Sandpiper Pro hero card) -> back to the plain Planner list ----
   The icon already exists and is not restyled: this only attaches the tap handler. The planner file is not edited. */
(function(){
  var hub=null;try{hub=window.parent&&window.parent!==window?window.parent.SpHub:null}catch(e){}
  if(!hub||typeof hub.leavePro!=='function')return;
  function bind(){
    var m=document.querySelector('.brand-mark');
    if(!m||m.__spBound)return;m.__spBound=true;
    m.addEventListener('click',function(){try{hub.leavePro()}catch(e){}});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})();

/* ---- Planner list -> Sandpiper Pro auto-sync (the planner file is not edited) ----
   The host sends the desired state of every list task that belongs in today's plan; this applies it idempotently,
   keyed by the list task's id (lid), so the same task can never appear twice. Tasks without a lid (the user's own
   Sandpiper tasks) are never touched. At most 9 tasks fit in a plan: extra ones simply wait in the list. */
(function(){
  var hub=null;try{hub=window.parent&&window.parent!==window?window.parent.SpHub:null}catch(e){}
  if(!hub||typeof hub.proReady!=='function')return;
  window.__spReconcile=function(desired){
    try{
      if(typeof tasks==='undefined'||!Array.isArray(desired))return;
      var want={},seen={},ch=false,i;
      desired.forEach(function(d){if(d&&d.lid)want[d.lid]=d});
      for(i=tasks.length-1;i>=0;i--){
        var t=tasks[i];if(!t||!t.lid)continue;
        var d=want[t.lid];
        if(!d){tasks.splice(i,1);ch=true;continue}              // gone from the list: gone from the plan
        seen[t.lid]=true;
        if(!!t.done!==!!d.done){t.done=!!d.done;ch=true}
        if(t.n!==d.n){t.n=d.n;ch=true}
      }
      desired.forEach(function(d){
        if(!d||!d.lid||seen[d.lid]||tasks.length>=9)return;
        tasks.push({n:String(d.n).slice(0,60),w:((d.w|0)||2),done:!!d.done,lid:d.lid});ch=true;
      });
      if(ch){renderTasks();score();var ov=document.getElementById('ov');if(ov&&ov.classList.contains('on')&&typeof renderTree==='function')renderTree();if(typeof window.__spSnap==='function')window.__spSnap()}
    }catch(e){}
  };
  setTimeout(function(){try{hub.proReady()}catch(e){}},0);   // the planner just loaded: ask the host to fill today's plan
  /* Reminders added elsewhere (Assist, desktop) show up here at once. */
  window.addEventListener('storage',function(e){if(e.key!==KEY)return;try{cmLoad();cmRender()}catch(x){}});
})();

