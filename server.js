const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{WebSocketServer}=require('ws');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const server=http.createServer((q,r)=>{const f=path.join(__dirname,'public',path.basename(q.url.split('?')[0])||'index.html');
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':types[path.extname(f)]||'text/plain'});r.end(d)})});
const rooms=new Map(),SPEED=+process.env.SPEED||1,sleep=ms=>new Promise(r=>setTimeout(r,ms/SPEED));
const LV=[1,2,4,5,10,20,40,50,100,200,300,400],AI=['잭펍','초이','이사','신중이','불꽃','콜맨','바위','여우','초보'];
const deckNew=()=>{const d=[];for(let s=0;s<4;s++)for(let r=2;r<15;r++)d.push({r,s});for(let i=51;i;i--){const j=crypto.randomInt(i+1);[d[i],d[j]]=[d[j],d[i]]}return d};
const straight=rs=>{const s=new Set(rs);if(s.has(14))s.add(1);for(let h=14;h>4;h--)if([0,1,2,3,4].every(k=>s.has(h-k)))return h;return 0};
function score(cs){
 const val=(c,a)=>{let v=c;for(let k=0;k<5;k++)v=v*15+(a[k]||0);return v};
 const rs=cs.map(c=>c.r).sort((a,b)=>b-a),n={};rs.forEach(r=>n[r]=(n[r]||0)+1);
 const g=Object.keys(n).map(Number).sort((a,b)=>n[b]-n[a]||b-a),rest=(...x)=>rs.filter(r=>!x.includes(r));
 let fl=null;for(let s=0;s<4;s++){const f=cs.filter(c=>c.s==s);if(f.length>4)fl=f.map(c=>c.r).sort((a,b)=>b-a)}
 if(fl&&straight(fl))return val(8,[straight(fl)]);
 if(n[g[0]]==4)return val(7,[g[0],rest(g[0])[0]]);
 if(n[g[0]]==3&&n[g[1]]>1)return val(6,[g[0],g[1]]);
 if(fl)return val(5,fl);
 if(straight(rs))return val(4,[straight(rs)]);
 if(n[g[0]]==3)return val(3,[g[0],...rest(g[0])]);
 if(n[g[0]]==2&&n[g[1]]==2)return val(2,[g[0],g[1],rest(g[0],g[1])[0]]);
 if(n[g[0]]==2)return val(1,[g[0],...rest(g[0])]);
 return val(0,rs);
}
function level(R){const k=Math.floor((Date.now()-R.t0)*SPEED/R.mins/60000),sb=k<12?LV[k]:400*2**(k-11);return[sb,sb*2]}
const send=(p,m)=>p.ws&&p.ws.readyState==1&&p.ws.send(JSON.stringify(m));
function push(R){
 for(const me of R.players){if(me.ai)continue;
  send(me,{t:'state',code:R.code,you:R.players.indexOf(me),host:!!me.host,canShow:!!me.canShow&&!me.shown,hand:R.no||0,unit:R.unit||1,canRebuy:!!me.canRebuy,spread:R.spread||null,canPick:!!(R.spread&&me.pick),running:R.running,board:R.board,msg:R.msg,sb:R.sb,bb:R.bb,
   left:R.t0?Math.ceil((R.mins*60000-(Date.now()-R.t0)*SPEED%(R.mins*60000))/1000):0,dealer:R.dealer,turn:R.turn,pot:R.players.reduce((a,p)=>a+p.total,0),
   ask:R.turn>=0&&R.players[R.turn]==me?R.ask:null,
   players:R.players.map(p=>({name:p.name,chips:p.chips,bet:p.bet,act:p.act,folded:p.folded,on:p.ai||!!p.ws,cards:p==me||p.shown||(R.reveal&&!p.folded)?p.cards:p.cards.map(()=>null)}))});
 }
}
function put(p,a){a=Math.min(a,p.chips);p.chips-=a;p.bet+=a;p.total+=a}
function bot(R,p,need,min,max){
 const opp=R.players.filter(q=>q!=p&&!q.folded).length,used=new Set([...p.cards,...R.board].map(c=>c.r*4+c.s));let w=0;
 for(let i=0;i<150;i++){const d=deckNew().filter(c=>!used.has(c.r*4+c.s)),b=[...R.board];while(b.length<5)b.push(d.pop());
  const mine=score([...p.cards,...b]);let ok=1;for(let o=0;o<opp;o++)if(score([d.pop(),d.pop(),...b])>mine){ok=0;break}w+=ok}
 const eq=w/150,s=eq*(opp+1),pot=R.players.reduce((a,q)=>a+q.total,0),odds=need/(pot+need),x=Math.random();
 if(s>1.6&&x<.6){const to=Math.min(max,Math.max(min,p.bet+need+Math.round(Math.max(R.bb*2,pot*.6))));
  if(to<max||p.chips<=R.bb*12||eq>.85)return{a:'raise',to}}
 if(!need)return{a:'call'};
 if(need>=p.chips)return{a:s>1.9?'call':'fold'};
 return{a:(need<=R.bb*3&&need<p.chips*.15&&x<.85)||(s>.9&&eq>odds)||s>1.6?'call':'fold'};
}
async function betting(R,i,cur){
 const P=R.players;let last=R.bb;const acted=new Set();
 for(;;i=(i+1)%P.length){
  const alive=P.filter(p=>!p.folded),live=alive.filter(p=>p.chips>0);
  if(alive.length<2||!live.length||(live.length==1&&live[0].bet>=cur)||live.every(p=>acted.has(p)&&p.bet>=cur))break;
  const p=P[i];if(p.folded||!p.chips||(acted.has(p)&&p.bet>=cur))continue;
  const need=cur-p.bet,max=p.bet+p.chips,min=Math.min(max,cur+last),can=!acted.has(p)&&p.chips>need;
  R.turn=i;R.ask={need:Math.min(need,p.chips),min,max,can,sec:30};push(R);
  let a;
  if(p.ai){await sleep(900);a=bot(R,p,need,min,max)}
  else a=await new Promise(res=>{const t=setTimeout(()=>done({a:need?'fold':'call'}),30000/SPEED);
    const done=v=>{clearTimeout(t);R.act=null;res(v)};R.act={p,done}});
  R.turn=-1;
  if(a.a=='fold'){p.folded=true;p.act='폴드'}
  else if(a.a=='raise'&&can&&Number.isFinite(a.to)&&a.to>cur){
   const to=Math.min(max,Math.ceil(Math.max(min,Math.floor(a.to))/R.unit)*R.unit);put(p,to-p.bet);if(to-cur>=last){last=to-cur;acted.clear()}p.act=(cur?'레이즈 ':'베팅 ')+to;cur=to}
  else{put(p,need);p.act=need?'콜':'체크'}
  if(!p.chips&&!p.folded)p.act='올인 '+p.total;
  acted.add(p);push(R);
 }
 P.forEach(p=>p.bet=0);
}
async function hand(R){
 const P=R.players,n=P.length,next=i=>{do i=(i+1)%n;while(!P[i].start);return i};
 P.forEach(p=>{p.start=p.chips>0;Object.assign(p,{canShow:false,shown:false,cards:[],bet:0,total:0,folded:!p.start,act:''})});
 [R.sb,R.bb]=level(R);R.board=[];R.reveal=false;R.msg='';R.no=(R.no||0)+1;
 const u=R.sb>=50?50:R.sb>=10?10:1;if(u>R.unit){P.forEach(p=>p.chips=Math.ceil(p.chips/u)*u);R.unit=u;R.msg=(u==50?'파란':'검정')+' 칩 칩업!'}
 const d=deckNew(),count=P.filter(p=>p.start).length;
 R.dealer=R.first?R.dealer:next(R.dealer);R.first=false;if(!P[R.dealer].start)R.dealer=next(R.dealer);
 P.forEach(p=>{if(p.start)p.cards=[d.pop(),d.pop()]});
 if(R.sb>=10)P.forEach(p=>{if(p.start){put(p,R.sb);p.bet=0}});
 const sb=count==2?R.dealer:next(R.dealer),bb=next(sb);
 put(P[sb],R.sb);put(P[bb],R.bb);P[sb].act='SB';P[bb].act='BB';
 push(R);await sleep(count*140+600);
 await betting(R,next(bb),R.bb);
 for(const k of[3,1,1]){
  if(P.filter(p=>!p.folded).length<2)break;
  if(P.filter(p=>!p.folded&&p.chips>0).length<2)R.reveal=true;
  push(R);await sleep(1200);
  P.forEach(p=>{if(!p.folded&&p.chips)p.act=''});
  for(let j=0;j<k;j++)R.board.push(d.pop());push(R);await sleep(700);
  await betting(R,next(R.dealer),0);
 }
 const alive=P.filter(p=>!p.folded);R.reveal=alive.length>1;
 const sc=new Map(alive.map(p=>[p,R.reveal?score([...p.cards,...R.board]):0])),won=new Map();let prev=0,carry=0,win=alive;
 for(const L of[...new Set(P.map(p=>p.total))].sort((a,b)=>a-b)){
  const amt=carry+P.reduce((a,p)=>a+Math.min(p.total,L)-Math.min(p.total,prev),0);prev=L;carry=0;if(!amt)continue;
  const el=alive.filter(p=>p.total>=L);if(el.length){const best=Math.max(...el.map(p=>sc.get(p)));win=el.filter(p=>sc.get(p)==best)}
  const share=Math.floor(amt/win.length/R.unit)*R.unit;win.forEach((p,j)=>{const x=share+(j?0:amt-share*win.length);p.chips+=x;won.set(p,(won.get(p)||0)+x)});
 }
 P.forEach(p=>{p.total=0;p.canShow=won.has(p)&&!p.ai});R.msg=[...won].map(([p,x])=>`🏆 ${p.name} +${x}`).join(', ');push(R);
}
function take(R,p,pos){const k=R.left.findIndex(x=>x.i===pos);if(k<0)return false;p.cards=[...p.cards,R.left.splice(k,1)[0].c];p.shown=true;R.spread=R.left.map(x=>x.i);return true}
async function pickButton(R){
 R.left=deckNew().map((c,i)=>({c,i}));R.spread=R.left.map(x=>x.i);let c=[...R.players];
 while(c.length>1){
  R.msg='첫 버튼 뽑기: 카드를 한 장 고르세요.';
  const waits=c.map(p=>new Promise(res=>{const rnd=()=>R.left[crypto.randomInt(R.left.length)].i;
   if(p.ai)return sleep(500+crypto.randomInt(1500)).then(()=>{take(R,p,rnd());push(R);res()});
   const t=setTimeout(()=>p.pick(rnd()),15000/SPEED);
   p.pick=pos=>{if(!take(R,p,pos))return;clearTimeout(t);p.pick=null;push(R);res()}}));
  push(R);await Promise.all(waits);
  const last=p=>p.cards[p.cards.length-1].r,top=Math.max(...c.map(last));c=c.filter(p=>last(p)==top);
  R.msg=c.length>1?`${c.map(p=>p.name).join(', ')}: 같은 숫자라 다시 뽑아요.`:`${c[0].name}: 버튼이에요.`;push(R);await sleep(2500);
 }
 R.spread=null;R.dealer=R.players.indexOf(c[0]);R.first=true;
}
async function rebuys(R){
 if(level(R)[0]>=10)return;
 const out=R.players.filter(p=>!p.chips&&!p.re);if(!out.length)return;
 for(const p of out){if(p.ai){p.re=true;p.chips=R.start;R.msg+=` · ${p.name} 리바인`}else if(p.ws)p.canRebuy=true}
 push(R);for(let i=0;i<150&&R.players.some(p=>p.canRebuy);i++)await sleep(100);
 R.players.forEach(p=>p.canRebuy=false);
}
async function play(R){
 R.running=true;R.t0=Date.now();R.dealer=-1;R.unit=1;R.no=0;R.board=[];R.reveal=false;R.turn=-1;
 const Q=R.players;for(let i=Q.length-1;i>0;i--){const j=crypto.randomInt(i+1);[Q[i],Q[j]]=[Q[j],Q[i]]}
 Q.forEach(p=>Object.assign(p,{chips:R.start,re:false,cards:[],total:0,bet:0,act:'',folded:false,shown:false,canShow:false}));
 await pickButton(R);
 while(R.players.filter(p=>p.chips>0).length>1&&R.players.some(p=>!p.ai&&p.ws)){await hand(R);await rebuys(R);await sleep(8000)}
 const w=R.players.filter(p=>p.chips>0);R.running=false;R.t0=0;if(w.length==1)R.msg=`🎉 ${w[0].name} 우승!`;
 R.players=R.players.filter(p=>!p.ai&&p.ws);push(R);
}
const clean=(s,n)=>String(s||'').replace(/[<>&"'`]/g,'').trim().slice(0,n);
const num=(v,d,a,b)=>Math.min(b,Math.max(a,Math.floor(+v)||d));
new WebSocketServer({server,maxPayload:2000}).on('connection',ws=>{
 let R,me;
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}if(!m)return;
  if(m.t=='join'&&!me){
   const isHost=!!process.env.HOST_KEY&&m.key===process.env.HOST_KEY;
   if(!rooms.has('MAIN')){if(!isHost)return send({ws},{t:'wait',text:'방장이 방을 만들면 자동으로 참여해요.'});
    rooms.set('MAIN',{code:'MAIN',players:[],chat:[],board:[],turn:-1,dealer:-1,sb:1,bb:2,msg:'',running:false,start:500,mins:10})}
   const room=rooms.get('MAIN');
let p=room.players.find(q=>!q.ai&&(q.token==m.token||(isHost&&q.host)));
   if(!p){const name=clean(m.name,8);
    if(!name||room.running||room.players.length>=10||room.players.some(q=>q.name==name))return send({ws},{t:'error',text:'들어갈 수 없어요. 게임 중이거나, 방이 찼거나, 이미 있는 이름이에요.'});
    p={name,token:crypto.randomUUID(),chips:0,cards:[],bet:0,total:0,act:'',folded:false};room.players.push(p)}
   if(isHost)p.host=true;
   R=room;me=p;me.ws=ws;send(me,{t:'joined',token:me.token,chat:R.chat});push(R);
  }else if(!me)return;
  else if(m.t=='start'&&me.host&&!R.running){
   R.start=num(m.chips,500,100,100000);R.mins=num(m.mins,10,1,60);
   const total=num(m.seats,6,2,10);for(const n of AI){if(R.players.length>=total)break;if(!R.players.some(p=>p.name==n))R.players.push({name:n,ai:true,chips:0,cards:[],bet:0,total:0,act:''})}
   if(R.players.length>1)play(R);
  }else if(m.t=='action'&&R.act&&R.act.p==me)R.act.done({a:m.a,to:+m.to});
  else if(m.t=='pick'&&me.pick&&R.spread)me.pick(m.i);
  else if(m.t=='rebuy'&&me.canRebuy){me.canRebuy=false;me.re=true;me.chips=R.start;push(R)}
  else if(m.t=='show'&&me.canShow){me.shown=true;push(R)}
  else if(m.t=='chat'){const text=clean(m.text,100);if(!text||Date.now()-(me.lastChat||0)<500)return;me.lastChat=Date.now();
   const c={name:me.name,text};R.chat=[...R.chat,c].slice(-50);R.players.forEach(p=>send(p,{t:'chat',...c}))}
 });
 ws.on('close',()=>{if(!me||me.ws!=ws)return;me.ws=null;
  if(!R.running)R.players=R.players.filter(p=>p!=me);push(R);
  setTimeout(()=>{if(!R.players.some(p=>!p.ai&&p.ws))rooms.delete(R.code)},600000).unref()});
});
server.listen(process.env.PORT||3000);
