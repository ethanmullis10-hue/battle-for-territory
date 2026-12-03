'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const BANK = require('./bank.json');
const COLORS = ['#bf692f','#367bae','#8755ab','#b94452','#168477','#748e3d','#98752d','#4961a4'];
const SAVE = process.env.STATE_FILE || path.join(__dirname,'game_state.json');
const ADMIN = process.env.ADMIN_KEY || (process.env.RENDER ? '' : crypto.randomBytes(16).toString('hex'));
if(ADMIN.length < 16) throw Error('Set ADMIN_KEY to a private random string of at least 16 characters.');
const token = () => crypto.randomBytes(5).toString('hex').slice(0,6).toUpperCase();
const assert = (condition,message) => {if(!condition)throw Error(message)};
const pick = arr => arr[crypto.randomInt(arr.length)];
const clone = obj => structuredClone(obj);
function newState(names=['Orange','Blue','Purple','Red','Teal'],n=5){
  const codes=new Set();
  const teams=names.map((name,i)=>{let code;do{code=token()}while(codes.has(code));codes.add(code);return {name,color:COLORS[i],code,status:'waiting',card:null,answers:[],attempts:0,approved:0,used:[],reserved:null,feedback:'',submitted:null}});
  const owners=Array(n*n).fill(-1), m=Math.floor(n/2), positions=[0,n*n-1,n-1,n*(n-1),m*n+m,m,n*(n-1)+m,m*n];
  teams.forEach((_,i)=>owners[positions[i]]=i);
  return {n,teams,owners,reservations:{},round:1,started:false,finished:false,manualWinner:null,log:[],bank:clone(BANK),revision:Date.now()};
}
let S;
try {S=JSON.parse(fs.readFileSync(SAVE,'utf8'));if(!S.bank||!S.teams)throw Error()}catch{S=newState()}
delete S.admin;
if(!Number.isInteger(S.manualWinner)||S.manualWinner<0||S.manualWinner>=S.teams.length)S.manualWinner=null;
function persist(){S.revision=Math.max(Date.now(),S.revision+1);fs.mkdirSync(path.dirname(SAVE),{recursive:true});fs.writeFileSync(SAVE+'.tmp',JSON.stringify(S));fs.renameSync(SAVE+'.tmp',SAVE)}
function log(message){S.log.unshift(message);S.log=S.log.slice(0,100)}
function card(t){return S.bank.find(c=>c.id===t.card)||null}
function assign(t){
  const previous=card(t);let unseen=S.bank.filter(c=>!t.used.includes(c.id));
  if(!unseen.length){t.used=[];unseen=S.bank.slice()}
  const types=[...new Set(unseen.map(c=>c.kind))], alternate=types.filter(k=>k!==previous?.kind), kind=pick(alternate.length?alternate:types);
  const preferred=unseen.filter(c=>c.kind===kind&&c.round===S.round), c=pick(preferred.length?preferred:unseen.filter(c=>c.kind===kind));
  t.card=c.id;t.used.push(c.id);Object.assign(t,{status:'working',answers:[],attempts:0,feedback:'',submitted:null});
}
function eligible(i){const n=S.n,owned=S.owners.flatMap((o,j)=>o===i?[j]:[]);return S.owners.flatMap((o,j)=>{if(o===i||Object.hasOwn(S.reservations,j)||(o>=0&&S.round===1))return [];return !owned.length||owned.some(k=>Math.abs(Math.floor(j/n)-Math.floor(k/n))+Math.abs(j%n-k%n)===1)?[j]:[]})}
function coord(j){return String.fromCharCode(65+Math.floor(j/S.n))+(j%S.n+1)}
function publicCard(c){if(!c)return null;const {items,rationale,...other}=c;return {...other,items:items.map(({answer,...q})=>q)}}
function check(c,answers){return c.items.map((q,i)=>answers[i]!==undefined&&String(answers[i]).trim()!==''&&Number.isFinite(Number(answers[i]))&&Number(answers[i])===Number(q.answer))}
function view(role,i){const {n,owners,reservations,round,started,finished,manualWinner,log,revision}=S;const base={n,owners,reservations,round,started,finished,manualWinner,log,revision,teams:S.teams.map(({name,color,status,approved})=>({name,color,status,approved}))};if(role==='admin')Object.assign(base,{details:S.teams.map((t,j)=>({...t,activity:card(t),check:card(t)&&t.answers.length?check(card(t),t.answers):[],eligible:eligible(j)})),bank:S.bank});if(role==='team'){const {used,code,...team}=S.teams[i];Object.assign(base,{me:i,team,activity:publicCard(card(team)),eligible:team.status==='earned'?eligible(i):[]})}return base}
function take(i,j){const t=S.teams[i];assert(t.status==='earned','An approved activity is required.');assert(eligible(i).includes(j),'Territory no longer eligible.');const old=S.owners[j];if(old<0){S.owners[j]=i;log(t.name+' claimed '+coord(j)+'.');assign(t)}else{S.owners[j]=-1;S.reservations[j]=i;t.reserved=j;log(t.name+' neutralized '+S.teams[old].name+' at '+coord(j)+'; capture pending.');assign(t)}}
function approve(i){const t=S.teams[i],c=card(t);assert(t.status==='submitted','No pending submission.');assert(c&&t.answers.length===c.items.length&&check(c,t.answers).every(Boolean),'Submission is incorrect. Return it for retry.');if(t.reserved!==null){const j=t.reserved;assert(S.reservations[j]===i,'Reservation invalid.');t.approved++;S.owners[j]=i;delete S.reservations[j];t.reserved=null;log(t.name+' captured '+coord(j)+' after its second challenge.');assign(t)}else{t.approved++;t.status='earned';t.feedback='Approved! Select an available territory.';log(t.name+' earned a territory action.')}}
function action(role,i,d){
  assert(role!=='public','Not authorized.');const a=d.action;
  if(role==='admin'&&a==='reset'){const names=d.names||S.teams.map(t=>t.name),n=Number(d.n??S.n);assert(Array.isArray(names)&&names.length>=2&&names.length<=8&&Number.isInteger(n)&&n>=4&&n<=8&&names.every(x=>typeof x==='string'&&x.trim()&&x.length<=30)&&new Set(names.map(x=>x.trim().toLowerCase())).size===names.length,'Use 2–8 unique tribe names and a 4–8 board.');const bank=S.bank,revision=S.revision;S=newState(names.map(x=>x.trim()),n);S.bank=bank;S.revision=revision;return}
  if(role==='admin'&&a==='start'){assert(!S.started,'Already started.');S.started=true;S.teams.forEach(assign);log('Round 1 started. All tribes received a challenge.');return}
  if(role==='admin'&&a==='round2'){assert(S.started&&!S.finished&&S.round===1,'Round 2 is not available.');S.round=2;log('Round 2 started. Enemy territories can now be neutralized.');return}
  if(role==='admin'&&a==='finish'){assert(S.started&&!S.finished,'Race is not active.');S.finished=true;S.manualWinner=null;log('Race ended. Only fully captured territories count.');return}
  if(role==='admin'&&a==='declarewinner'){
    assert(S.started,'Start the race before declaring a winner.');
    assert(Number.isInteger(d.team)&&d.team>=0&&d.team<S.teams.length,'Select a valid tribe.');
    S.manualWinner=d.team;S.finished=true;log('Instructor declared '+S.teams[d.team].name+' the winner.');return;
  }
  if(role==='admin'&&a==='autowinner'){
    assert(S.finished&&S.manualWinner!==null,'No manual winner to clear.');
    S.manualWinner=null;log('Instructor restored the result based on territory totals.');return;
  }
  assert(S.started&&!S.finished,'Race is not active.');if(role==='admin'){i=Number(d.team);assert(Number.isInteger(i)&&i>=0&&i<S.teams.length,'Invalid tribe.')}const t=S.teams[i];
  if(a==='submit'){const c=card(t);assert(t.status==='working','Wait for instructor review or choose a territory.');assert(Array.isArray(d.answers)&&d.answers.length===c.items.length&&d.answers.every(x=>(typeof x==='string'||typeof x==='number')&&String(x).trim()!==''&&String(x).length<100),'Complete every answer.');t.answers=d.answers;t.attempts++;t.status='submitted';t.submitted=Date.now();t.feedback='Submitted — awaiting instructor approval.';return}
  if(a==='take'){take(i,Number(d.cell));return}
  assert(role==='admin','Instructor only.');if(a==='approve'){approve(i);return}
  if(a==='reject'){assert(t.status==='submitted','No submission pending.');t.status='working';t.feedback=String(d.feedback||'Not approved. Review your work and try again.').slice(0,300);t.submitted=null;return}
  if(a==='skipaction'){assert(t.status==='earned'&&!eligible(i).length,'Only available when no eligible territories remain.');assign(t);return}
  throw Error('Unknown action.');
}
function same(a,b){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&crypto.timingSafeEqual(x,y)}
function auth(req){const key=String(req.headers['x-game-key']||'');if(same(key,ADMIN))return ['admin',null];const i=S.teams.findIndex(t=>same(key.toUpperCase(),t.code));return i<0?['public',null]:['team',i]}
const attempts=new Map();
function rateLimit(req,res){const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',')[0].trim();const now=Date.now();if(attempts.size>5000)attempts.clear();let a=attempts.get(ip);if(!a||now-a.since>60000)a={since:now,count:0};a.count++;attempts.set(ip,a);return a.count>600}
function send(res,status,body,type='application/json'){res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(type==='application/json'?JSON.stringify(body):body)}
async function body(req){let chunks=[],size=0;for await(const c of req){size+=c.length;assert(size<50000,'Request too large.');chunks.push(c)}return JSON.parse(Buffer.concat(chunks).toString())}
const server=http.createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;
  if(req.method==='GET'&&['/','/index.html'].includes(pathname))return send(res,200,fs.readFileSync(path.join(__dirname,'index.html')),'text/html');
  if(pathname==='/health')return send(res,200,{ok:true});
  if(!['/api/state','/api/action'].includes(pathname))return send(res,404,{error:'Not found'});
  if(rateLimit(req,res))return send(res,429,{error:'Too many requests; retry shortly.'});
  if(req.method==='GET'&&pathname==='/api/state'){const [role,i]=auth(req);return send(res,200,{role,state:view(role,i)})}
  if(req.method==='POST'&&pathname==='/api/action'){const d=await body(req);const [role,i]=auth(req);const before=clone(S);try{action(role,i,d);persist()}catch(e){S=before;throw e}const [r,j]=auth(req);return send(res,200,{role:r,state:view(r,j)})}
  send(res,405,{error:'Method not allowed'});
}catch(e){send(res,400,{error:e.message||'Request failed'})}});
if(require.main===module){persist();const port=Number(process.env.PORT||8765);server.listen(port,'0.0.0.0',()=>{console.log('Battle for Territory running on port '+port);if(!process.env.RENDER)console.log('Instructor: http://localhost:'+port+'/#admin='+encodeURIComponent(ADMIN))})}
module.exports={server};
