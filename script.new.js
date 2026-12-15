<script>
/* =====================================================================
   ★ 새 칸(위젯)을 넣는 규칙 — 사람도, 전북AI도 꼭 이 방식으로 넣어 주세요 ★

   이 파일 맨 아래 "새 칸은 여기에" 자리에 addCard({...}) 를 하나 더 쓰면 됩니다.
   이렇게 넣은 칸은 [편집]에서 ◀ ▶ 순서, 크기, 숨기기, 백업이 자동으로 됩니다.

   addCard({
     id: 'timer',              // 영어 이름(다른 칸과 겹치지 않게)
     name: '5분 타이머',        // 칸 제목
     at: 6,                    // 자리 번호(1~6). 윗줄 1·2·3, 아랫줄 4·5·6
                               //   예) 오른쪽 아래 = 6, 가운데 아래 = 5, 왼쪽 아래 = 4
     render: function(box, ctx){
       // box: 칸 안쪽(제목 아래)에 내용을 그려 넣는 곳
       // ctx.editing: [편집] 중이면 true
       // ctx.data: 이 칸이 기억할 값(새로고침·백업에도 남음). 바꾼 뒤 ctx.save()
       // ctx.refresh(): 칸을 다시 그리기
     }
   });

   - '＋ 빈 자리'는 자동으로 계산돼요. 빈 자리 HTML을 직접 바꾸지 마세요.
   - 기존 칸(안내사항·오늘 일정·D-day)과 머리말, 편집 기능은 그대로 두세요.
   - setInterval 같은 타이머는 render 밖(칸 정의 안의 변수)에 두고, render는 여러 번 불려도 괜찮게 만들어 주세요.
   ===================================================================== */
(function(){
  'use strict';
  var KEY='class-starter-v1';
  var CELLS=6;              // 기본 6칸(3칸 × 2줄)
  var TYPES={};             // 등록된 칸 종류
  var ORDER=[];             // 등록 순서
  var state=null, editing=false, started=false;

  function clone(o){return JSON.parse(JSON.stringify(o));}
  function el(tag,cls,text){
    var n=document.createElement(tag);
    if(cls) n.className=cls;
    if(text!=null) n.textContent=text;
    return n;
  }
  function btn(label,aria,fn){
    var b=el('button',null,label); b.type='button'; b.setAttribute('aria-label',aria); b.addEventListener('click',fn); return b;
  }

  /* ---------- 저장 ---------- */
  function blank(){
    return {title:'우리 반',cards:[],notice:'',schedule:[],dday:{name:'',date:''},data:{}};
  }
  function load(){
    try{
      var raw=localStorage.getItem(KEY);
      return normalize(raw?JSON.parse(raw):null);
    }catch(e){ return normalize(null); }
  }
  function normalize(s){
    var d=blank();
    if(s&&typeof s==='object'){
      if(typeof s.title==='string') d.title=s.title.slice(0,30)||'우리 반';
      if(typeof s.notice==='string') d.notice=s.notice;
      if(Array.isArray(s.schedule)) d.schedule=s.schedule.filter(function(r){return r&&typeof r==='object';}).map(function(r){return {t:String(r.t||'').slice(0,8),text:String(r.text||'').slice(0,80)};});
      if(s.dday&&typeof s.dday==='object') d.dday={name:String(s.dday.name||'').slice(0,40),date:String(s.dday.date||'').slice(0,10)};
      if(s.data&&typeof s.data==='object') d.data=s.data;
      if(Array.isArray(s.cards)){
        var seen={};
        s.cards.forEach(function(c,i){
          if(!c||typeof c.id!=='string'||seen[c.id]) return;
          seen[c.id]=1;
          d.cards.push({id:c.id,span:c.span===2?2:1,hidden:!!c.hidden,pos:(typeof c.pos==='number'?c.pos:i)});
        });
      }
    }
    return d;
  }
  function save(){ try{ localStorage.setItem(KEY,JSON.stringify(state)); }catch(e){} }

  /* 등록됐지만 저장된 목록에 없는 칸을 원하는 자리(at)에 넣기 */
  function ensureCards(){
    ORDER.forEach(function(id){
      if(state.cards.some(function(c){return c.id===id;})) return;
      var t=TYPES[id];
      state.cards.push({id:id,span:t.span===2?2:1,hidden:false,pos:(t.at?t.at-1:99)});
    });
  }

  /* 칸 배치: 각 칸이 원하는 자리(pos)에 놓고, 겹치면 다음 빈 자리로 */
  function layout(){
    var vis=state.cards.filter(function(c){return !c.hidden&&TYPES[c.id];});
    vis.sort(function(a,b){return a.pos-b.pos;});
    var used={};
    function fits(p,span){
      if(span===2&&p%3===2) return false;
      if(used[p]) return false;
      if(span===2&&used[p+1]) return false;
      return true;
    }
    vis.forEach(function(c){
      var p=Math.max(0,Math.min(c.pos,99));
      if(!fits(p,c.span)){ p=0; while(!fits(p,c.span)) p++; }
      c.pos=p; used[p]=c; if(c.span===2) used[p+1]=c;
    });
    var max=CELLS-1; Object.keys(used).forEach(function(k){ if(+k>max) max=+k; });
    return {vis:vis,used:used,cells:Math.ceil((max+1)/3)*3};
  }

  /* ---------- 칸 등록 (이 함수로 새 칸을 넣어요) ---------- */
  function addCard(def){
    if(!def||typeof def.id!=='string'||typeof def.render!=='function') return;
    if(!TYPES[def.id]) ORDER.push(def.id);
    TYPES[def.id]={id:def.id,name:def.name||def.id,at:(def.at>=1?Math.floor(def.at):0),span:def.span===2?2:1,render:def.render};
    if(started){ ensureCards(); save(); render(); }
  }
  window.addCard=addCard;

  /* ---------- 머리말: 제목·날짜·시계 ---------- */
  var DAYS=['일','월','화','수','목','금','토'];
  function tick(){
    var n=new Date();
    document.getElementById('date').textContent=n.getFullYear()+'년 '+(n.getMonth()+1)+'월 '+n.getDate()+'일 '+DAYS[n.getDay()]+'요일';
    var h=n.getHours(), m=n.getMinutes();
    document.getElementById('time').textContent=(h<10?'0':'')+h+':'+(m<10?'0':'')+m;
    if(!editing){ var box=document.getElementById('ddayBox'), num=box&&box.querySelector('.num'); var n=daysUntil(state.dday.date); if(num&&n!==null) num.textContent=ddayText(n); }
  }
  function renderTitle(){
    var h=document.getElementById('title'), i=document.getElementById('titleInput');
    h.textContent=state.title;
    document.title=state.title+' · 우리 교실';
    h.hidden=editing; i.hidden=!editing;
    if(editing) i.value=state.title;
  }

  /* ---------- 칸 틀(제목 + 편집 버튼) ---------- */
  function place(node,p,span,order){
    node.style.setProperty('--c',String(p%3+1));
    node.style.setProperty('--r',String(Math.floor(p/3)+1));
    node.style.setProperty('--s',String(span));
    node.style.setProperty('--o',String(order));
  }
  function move(c,dir,L){
    var target=c.pos+dir;
    if(target<0||target>=L.cells) return;
    var other=L.used[target];
    if(other&&other!==c){ other.pos=c.pos; }
    c.pos=target; save(); render();
  }
  function cardNode(c,L,order){
    var t=TYPES[c.id];
    var sec=el('section','card cell'+(c.span===2?' span2':''));
    sec.dataset.id=c.id; place(sec,c.pos,c.span,order);
    var head=el('div','cardhead');
    head.appendChild(el('h2',null,t.name));
    var ctrls=el('div','ctrls');
    ctrls.appendChild(btn('◀','앞으로',function(){move(c,-1,L);}));
    ctrls.appendChild(btn('▶','뒤로',function(){move(c,1,L);}));
    ctrls.appendChild(btn(c.span===2?'크기 작게':'크기 크게','너비 바꾸기',function(){c.span=c.span===2?1:2;save();render();}));
    ctrls.appendChild(btn('숨기기','화면에서 숨기기',function(){c.hidden=true;save();render();}));
    head.appendChild(ctrls);
    sec.appendChild(head);
    var body=el('div','cardbody'); sec.appendChild(body);
    if(!state.data[c.id]||typeof state.data[c.id]!=='object') state.data[c.id]={};
    var ctx={editing:editing,data:state.data[c.id],save:save,refresh:render};
    try{ t.render(body,ctx); }catch(e){ body.appendChild(el('div','empty','이 칸을 그리다 오류가 났어요. 전북AI에게 오류를 그대로 알려 주세요.')); }
    return sec;
  }

  /* ---------- 전체 그리기 ---------- */
  function render(){
    renderTitle();
    var board=document.getElementById('board'); board.textContent='';
    var L=layout(), order=0;
    board.style.setProperty('--rows',String(L.cells/3));
    for(var p=0;p<L.cells;p++){
      var c=L.used[p];
      if(c){ if(c.pos===p) board.appendChild(cardNode(c,L,order++)); continue; }
      var slot=el('div','slot cell'); slot.setAttribute('aria-hidden','true'); place(slot,p,1,order++);
      slot.appendChild(el('b',null,'＋ 빈 자리'));
      slot.appendChild(el('span',null,'전북AI에게 "여기에 타이머 위젯을 추가해 줘"처럼 말해 보세요.'));
      board.appendChild(slot);
    }
    var tray=document.getElementById('tray'), list=document.getElementById('trayList'); list.textContent='';
    var hidden=state.cards.filter(function(c){return c.hidden&&TYPES[c.id];});
    hidden.forEach(function(c){ list.appendChild(btn('+ '+TYPES[c.id].name+' 보이기','칸 다시 보이기',function(){c.hidden=false;c.pos=99;save();render();})); });
    tray.className='tray'+(hidden.length?' has':'');
    document.body.className=editing?'editing':'';
    var tg=document.getElementById('editToggle'); tg.textContent=editing?'편집 끝내기':'편집'; tg.className='btn'+(editing?' on':''); tg.setAttribute('aria-pressed',editing?'true':'false');
  }

  /* ---------- 기본 칸 1: 안내사항 ---------- */
  addCard({id:'notice',name:'안내사항',at:1,render:function(box,ctx){
    if(ctx.editing){
      var ta=el('textarea'); ta.value=state.notice; ta.setAttribute('aria-label','안내사항 내용'); ta.placeholder='오늘 전할 말을 적어 보세요.';
      ta.addEventListener('input',function(){state.notice=ta.value;save();});
      box.appendChild(ta);
    }else{
      var d=el('div','notice-text');
      if(state.notice.trim()) d.textContent=state.notice; else { d.className='notice-text empty'; d.textContent='안내사항이 아직 없어요. [편집]을 눌러 적어 보세요.'; }
      box.appendChild(d);
    }
  }});

  /* ---------- 기본 칸 2: 오늘 일정 ---------- */
  addCard({id:'schedule',name:'오늘 일정',at:2,render:function(box,ctx){
    if(ctx.editing){
      state.schedule.forEach(function(r,i){
        var row=el('div','row');
        var t=el('input','field time'); t.value=r.t; t.placeholder='09:00'; t.setAttribute('aria-label','시간');
        var x=el('input','field'); x.value=r.text; x.placeholder='일정 내용'; x.setAttribute('aria-label','일정 내용');
        t.addEventListener('input',function(){r.t=t.value.slice(0,8);save();});
        x.addEventListener('input',function(){r.text=x.value.slice(0,80);save();});
        row.appendChild(t); row.appendChild(x);
        row.appendChild(btn('삭제','일정 삭제',function(){state.schedule.splice(i,1);save();render();}));
        box.appendChild(row);
      });
      var add=btn('+ 일정 추가','일정 추가',function(){state.schedule.push({t:'',text:''});save();render();});
      add.className='btn'; box.appendChild(add);
    }else if(!state.schedule.length){
      box.appendChild(el('div','empty','오늘 일정이 아직 없어요. [편집]을 눌러 추가해 보세요.'));
    }else{
      var ul=el('ul','schedule');
      state.schedule.slice().sort(function(a,b){return a.t<b.t?-1:a.t>b.t?1:0;}).forEach(function(r){
        var li=el('li'); li.appendChild(el('span','t',r.t||'·')); li.appendChild(el('span',null,r.text)); ul.appendChild(li);
      });
      box.appendChild(ul);
    }
  }});

  /* ---------- 기본 칸 3: D-day ---------- */
  function daysUntil(dateStr){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    var p=dateStr.split('-'); var target=new Date(+p[0],+p[1]-1,+p[2]);
    if(isNaN(target.getTime())) return null;
    var n=new Date(); var today=new Date(n.getFullYear(),n.getMonth(),n.getDate());
    return Math.round((target-today)/86400000);
  }
  function ddayText(n){ return n===0?'D-DAY':(n>0?'D-'+n:'D+'+(-n)); }
  addCard({id:'dday',name:'D-day',at:3,render:function(box,ctx){
    if(ctx.editing){
      var name=el('input','field'); name.value=state.dday.name; name.placeholder='예: 현장체험학습'; name.setAttribute('aria-label','D-day 이름');
      var date=el('input','field'); date.type='date'; date.value=state.dday.date; date.setAttribute('aria-label','날짜');
      name.addEventListener('input',function(){state.dday.name=name.value.slice(0,40);save();});
      date.addEventListener('input',function(){state.dday.date=date.value;save();});
      var r1=el('div','row'); r1.appendChild(name); var r2=el('div','row'); r2.appendChild(date);
      box.appendChild(r1); box.appendChild(r2);
    }else{
      var n=daysUntil(state.dday.date);
      var d=el('div','dday'); d.id='ddayBox';
      if(n===null){ d.appendChild(el('div','empty','날짜가 아직 없어요. [편집]에서 정해 보세요.')); }
      else{
        d.appendChild(el('div','num',ddayText(n)));
        d.appendChild(el('div','name',state.dday.name||'우리가 기다리는 날'));
        d.appendChild(el('div','when',state.dday.date));
      }
      box.appendChild(d);
    }
  }});

  /* =====================================================================
     새 칸은 여기에 — addCard({ id, name, at, render }) 를 이어서 써 주세요.
     ===================================================================== */



  /* ---------- 시작 ---------- */
  state=load(); ensureCards(); started=true;

  document.getElementById('editToggle').addEventListener('click',function(){editing=!editing;render();});
  document.getElementById('titleInput').addEventListener('input',function(e){state.title=e.target.value.slice(0,30)||'우리 반';save();document.title=state.title+' · 우리 교실';});
  document.getElementById('exportBtn').addEventListener('click',function(){
    var blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
    var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='우리교실-백업.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
  });
  document.getElementById('importBtn').addEventListener('click',function(){document.getElementById('importFile').click();});
  document.getElementById('importFile').addEventListener('change',function(e){
    var f=e.target.files&&e.target.files[0]; if(!f) return;
    var r=new FileReader();
    r.onload=function(){ try{ state=normalize(JSON.parse(r.result)); ensureCards(); save(); render(); }catch(err){ document.getElementById('editbar').firstElementChild.textContent='백업 파일을 읽지 못했어요. 우리교실 백업 파일이 맞는지 확인해 주세요.'; } };
    r.readAsText(f); e.target.value='';
  });

  var fsBtn=document.getElementById('fsBtn');
  function fsLabel(){ fsBtn.textContent=document.fullscreenElement?'전체 화면 끝내기':'전체 화면'; }
  fsBtn.addEventListener('click',function(){
    try{
      if(document.fullscreenElement){ document.exitFullscreen(); }
      else if(document.documentElement.requestFullscreen){ document.documentElement.requestFullscreen().catch(function(){}); }
    }catch(e){}
  });
  document.addEventListener('fullscreenchange',fsLabel);
  render(); tick(); setInterval(tick,30000);
})();
</script>
