/* global Buffer */
/**
 * Animaciones explicativas de ejercicios (1080x1920). Dibujo propio: los textos salen de las fichas de la app y de docs/GUIONES_VIDEOS.md.
 * NO se publican solas: el entrenador valida la técnica y las sube en Panel > Videos de técnica.
 * Necesita ffmpeg, la fuente Inter y @napi-rs/canvas (no es dependencia de la app): instálalo aparte y usa NODE_PATH.
 * Voz y ritmo rápido: VOZ=/carpeta/jab-h usa jab-h.json (segundos por escena) y jab-h-0.wav, jab-h-1.wav...
 * Uso: node scripts/generate-technique-animations.js <sheet|video> <guardia|jab|goblet> [carpeta]
 */
const ROOT = process.cwd(), OUT = process.argv[4] || '/tmp';
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const { spawn } = require('child_process'); const fs = require('fs');
const FD='/usr/share/fonts/opentype/inter/';
for (const [f,n] of [['Inter-Black','IB'],['Inter-SemiBold','IS'],['Inter-Medium','IM'],['InterDisplay-Black','ID']]) GlobalFonts.registerFromPath(FD+f+'.otf', n);
const W=1080,H=1920,FPS=30,GOLD='#C9A66B',BG='#080808',RED='#D0685C';
const SK={n:'#F0E6D6',f:'#A3998A'}, SH={n:'#3a3a3a',f:'#242424'}, TOP='#1d1d1d';
const R=Math.PI/180, lerp=(a,b,t)=>a+(b-a)*t, cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), ease=t=>{t=cl(t);return t*t*(3-2*t)};
const mix=(a,b,t)=>typeof a==='number'?lerp(a,b,t):Array.isArray(a)?a.map((v,i)=>mix(v,b[i],t)):Object.fromEntries(Object.keys(a).map(k=>[k,mix(a[k],b[k]??a[k],t)]));
/** secuencia: [[t,pose],...] con suavizado */
const seq=(keys,t)=>{ if(t<=keys[0][0])return keys[0][1]; for(let i=1;i<keys.length;i++) if(t<=keys[i][0]) return mix(keys[i-1][1],keys[i][1],ease((t-keys[i-1][0])/(keys[i][0]-keys[i-1][0]))); return keys[keys.length-1][1]; };
const ik=(a,b,l1,l2,side)=>{ let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1; const m=(l1+l2)*.997; let e=b; if(d>m){e=[a[0]+dx/d*m,a[1]+dy/d*m];d=m;} const A=Math.acos(cl((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1)), t=Math.atan2(dy,dx)+side*A; return [[a[0]+Math.cos(t)*l1,a[1]+Math.sin(t)*l1],e]; };
let ctx, S=1.05, OX=540, OY=1290;
const P=p=>[OX+p[0]*S,OY-p[1]*S];
function limb(a,b,ra,rb,col){ const [x1,y1]=P(a),[x2,y2]=P(b); ra*=S;rb*=S; const n=Math.atan2(y2-y1,x2-x1)+Math.PI/2, c=Math.cos(n), s=Math.sin(n);
  const path=e=>{ctx.beginPath();ctx.moveTo(x1+c*(ra+e),y1+s*(ra+e));ctx.lineTo(x2+c*(rb+e),y2+s*(rb+e));ctx.arc(x2,y2,rb+e,n,n+Math.PI,true);ctx.lineTo(x1-c*(ra+e),y1-s*(ra+e));ctx.arc(x1,y1,ra+e,n+Math.PI,n,true);ctx.closePath();};
  path(3);ctx.fillStyle=BG;ctx.fill();path(0);ctx.fillStyle=col;ctx.fill(); }
function dot(p,r,col){const [x,y]=P(p);ctx.beginPath();ctx.arc(x,y,r*S,0,7);ctx.fillStyle=col;ctx.fill();}
function shoe(an,lift,near,fw=1){ // talón sube `lift` grados girando sobre la punta
  const toe=[an[0]+78*fw,8]; const [x,y]=P(toe); ctx.save(); ctx.translate(x,y); ctx.rotate(lift*R); ctx.scale(S*fw,S);
  ctx.beginPath(); ctx.moveTo(30,8); ctx.lineTo(-118,8); ctx.quadraticCurveTo(-128,-20,-112,-52); ctx.lineTo(-58,-54); ctx.quadraticCurveTo(-40,-28,8,-22); ctx.quadraticCurveTo(34,-16,30,8); ctx.closePath();
  ctx.fillStyle=near?'#E9E9E9':'#8d8d8d'; ctx.fill(); ctx.fillStyle=near?GOLD:'#7d6844'; ctx.fillRect(-120,0,150,8); ctx.restore(); }
const ankleAt=(a,lift,fw=1)=>{ const c=Math.cos(lift*R), s=Math.sin(lift*R); return [a[0]+78*fw*(1-c)+30*s, 8+30*c+78*fw*s]; };
function glove(h,ang,turn,near){ const [x,y]=P(h); ctx.save();ctx.translate(x,y);ctx.rotate(-ang);ctx.scale(S,S);
  const g=ctx.createLinearGradient(0,-40,0,40); g.addColorStop(0,near?'#E6C98F':'#A98A56'); g.addColorStop(1,near?'#A8854A':'#6d5631');
  ctx.beginPath();ctx.roundRect(-44,-25,30,50,8);ctx.fillStyle=near?'#F2F2F2':'#9a9a9a';ctx.fill();
  ctx.beginPath();ctx.moveTo(-18,-28);ctx.quadraticCurveTo(10,-46,40,-32);ctx.quadraticCurveTo(62,-10,54,16);ctx.quadraticCurveTo(44,38,10,36);ctx.lineTo(-18,28);ctx.closePath();
  ctx.lineWidth=4;ctx.strokeStyle=BG;ctx.stroke();ctx.fillStyle=g;ctx.fill();
  const ty=lerp(-16,24,turn); ctx.beginPath();ctx.ellipse(14,ty,24,lerp(12,7,turn),-.15,0,7);ctx.fillStyle=near?'#C9A66B':'#8a6f44';ctx.fill();ctx.lineWidth=2.5;ctx.strokeStyle='rgba(8,8,8,.55)';ctx.stroke();
  ctx.restore(); }
function head(c,tilt){ const [x,y]=P(c); ctx.save();ctx.translate(x,y);ctx.rotate(tilt*R);ctx.scale(S,S);
  ctx.beginPath();ctx.moveTo(-8,-62);ctx.bezierCurveTo(34,-62,50,-38,48,-12);ctx.lineTo(57,8);ctx.quadraticCurveTo(58,14,48,15);ctx.quadraticCurveTo(50,36,42,50);ctx.quadraticCurveTo(30,60,10,54);ctx.quadraticCurveTo(-22,44,-30,24);ctx.quadraticCurveTo(-58,8,-54,-18);ctx.bezierCurveTo(-50,-50,-30,-62,-8,-62);ctx.closePath();
  ctx.fillStyle=SK.n;ctx.fill();
  ctx.beginPath();ctx.moveTo(-8,-66);ctx.bezierCurveTo(34,-66,52,-44,48,-26);ctx.quadraticCurveTo(20,-34,2,-26);ctx.quadraticCurveTo(-4,-4,-16,2);ctx.quadraticCurveTo(-26,16,-32,26);ctx.quadraticCurveTo(-62,8,-58,-18);ctx.bezierCurveTo(-54,-52,-34,-66,-8,-66);ctx.closePath();ctx.fillStyle='#4a4038';ctx.fill();
  ctx.beginPath();ctx.ellipse(-10,2,8,12,0,0,7);ctx.fillStyle='#d8c9b2';ctx.fill();
  ctx.fillStyle='#2b2622';ctx.beginPath();ctx.ellipse(33,-8,4.5,6,0,0,7);ctx.fill();ctx.fillRect(24,-22,20,4);ctx.fillRect(34,30,13,3.5);
  ctx.restore(); }
function bell(c){ const [x,y]=P(c);ctx.save();ctx.translate(x,y);ctx.scale(S,S);ctx.lineWidth=13;ctx.strokeStyle='#8f8f8f';ctx.beginPath();ctx.roundRect(-30,-34,60,60,22);ctx.stroke();ctx.beginPath();ctx.arc(0,52,46,0,7);ctx.lineWidth=4;ctx.strokeStyle=BG;ctx.stroke();const g=ctx.createRadialGradient(-14,36,6,0,52,48);g.addColorStop(0,'#777');g.addColorStop(1,'#2e2e2e');ctx.fillStyle=g;ctx.fill();ctx.beginPath();ctx.arc(0,52,20,0,7);ctx.fillStyle=GOLD;ctx.fill();ctx.restore(); }
/** Figura de lado mirando a la derecha. near = lado derecho de la persona. */
function side(p,o={}){
  const box=!o.squat, lean=p.lean*R, u=[Math.sin(lean),Math.cos(lean)], T=248;
  const sc=[p.hip[0]+u[0]*T,p.hip[1]+u[1]*T];
  const sL=[sc[0]+p.sL[0],sc[1]+p.sL[1]], sR=[sc[0]+p.sR[0],sc[1]+p.sR[1]];
  const hc=[sc[0]+p.head[0],sc[1]+p.head[1]], hL=[p.hip[0]+p.hw,p.hip[1]], hR=[p.hip[0]-p.hw,p.hip[1]];
  const aL=ankleAt(p.aL,p.lL), fw=box?.78:1, aR=ankleAt(p.aR,p.lR,fw);
  const handL=p.rel?[sc[0]+p.hL[0],sc[1]+p.hL[1]]:p.hL, handR=p.rel?[sc[0]+p.hR[0],sc[1]+p.hR[1]]:p.hR;
  const arm=(s,h,near,l1)=>{ const [e,hh]=ik(s,h,l1,box?168:135,-1); const c=near?SK.n:SK.f; limb(s,e,31,24,c);limb(e,hh,25,17,c);dot(s,33,c); const a=Math.atan2(hh[1]-e[1],hh[0]-e[0]); return {e,h:hh,a}; };
  const leg=(h,a,lift,near,foot)=>{ const [k,an]=ik(h,a,214,212,1); const c=near?SK.n:SK.f; shoe(foot,lift,near,near?fw:1); limb(k,an,31,20,c); limb(h,k,52,33,c); const m=[lerp(h[0],k[0],.62),lerp(h[1],k[1],.62)]; limb(h,m,56,44,near?SH.n:SH.f); return k; };
  const sh=P([(p.aL[0]+p.aR[0])/2+20,0]); ctx.beginPath();ctx.ellipse(sh[0],sh[1]+10,box?270:190,20,0,0,7);ctx.fillStyle='rgba(0,0,0,.75)';ctx.fill();
  const kL=leg(hL,aL,p.lL,false,p.aL);
  let L; if(box){ L=arm(sL,handL,false,p.uL); glove(L.h,L.a,p.turn,false);} else { L=arm(sL,handL,false,150); dot(L.h,20,SK.f);}
  limb([sc[0]+6,sc[1]+4],[hc[0]-12,hc[1]-28],27,25,SK.n);
  const ch=[p.hip[0]+u[0]*178+ (box?6:4),p.hip[1]+u[1]*178];
  if(box){ limb([p.hip[0],p.hip[1]+18],ch,54,66,TOP); limb(sR,sL,36,34,TOP); limb(ch,[sc[0],sc[1]-8],62,40,TOP);} else { limb([p.hip[0],p.hip[1]+18],ch,54,62,TOP); limb(ch,[sc[0],sc[1]-4],60,38,TOP);}
  limb([p.hip[0]-4,p.hip[1]+4],[p.hip[0]+4,p.hip[1]+22],57,55,SH.n); limb([p.hip[0]-40+u[0]*52,p.hip[1]+52],[p.hip[0]+44+u[0]*52,p.hip[1]+46],6,6,GOLD);
  const kR=leg(hR,aR,p.lR,true,p.aR);
  head(hc,p.tilt);
  if(o.squat) bell([handR[0]+6,handR[1]]);
  const A=arm(sR,handR,true,box?p.uR:150); if(box) glove(A.h,A.a,0,true); else dot(A.h,22,SK.n);
  return {kL,kR,hL:L.h,hR:A.h,eL:L.e,eR:A.e,head:hc,aL,aR,sc,sL,hip:p.hip,toe:[p.aR[0]+40,20],heel:[p.aR[0]-30,20]};
}
/** Figura de frente para la sentadilla: q.k = rodillas hacia afuera */
function front(q){
  const sy=q.hip+lerp(248,238,q.d), ax=118; const c=SK.n;
  ctx.beginPath();const g=P([0,0]);ctx.ellipse(g[0],g[1]+12,260,20,0,0,7);ctx.fillStyle='rgba(0,0,0,.75)';ctx.fill();
  for(const s of [-1,1]){ const k=[s*q.k,q.ky],an=[s*ax,48],h=[s*44,q.hip]; const f=P([s*(ax+14),16]);ctx.save();ctx.translate(f[0],f[1]);ctx.rotate(s*.12);ctx.beginPath();ctx.ellipse(0,0,40*S,27*S,0,0,7);ctx.fillStyle='#E9E9E9';ctx.fill();ctx.fillStyle=GOLD;ctx.fillRect(-38*S,15*S,76*S,8*S);ctx.restore();
    limb(k,an,32,20,c);limb(h,k,54,lerp(33,42,q.d),c);limb(h,[lerp(h[0],k[0],.6),lerp(h[1],k[1],.6)],58,48,SH.n); }
  limb([0,q.hip+12],[0,sy-70],66,80,TOP);limb([-78,sy-10],[78,sy-10],36,36,TOP);limb([-50,q.hip+10],[50,q.hip+10],34,34,SH.n);limb([-62,q.hip+46],[62,q.hip+46],6,6,GOLD);
  limb([0,sy+6],[0,sy+50],27,26,c);
  const hh=P([0,sy+112]);ctx.save();ctx.translate(hh[0],hh[1]);ctx.scale(S,S);ctx.beginPath();ctx.ellipse(0,0,46,60,0,0,7);ctx.fillStyle=c;ctx.fill();ctx.beginPath();ctx.ellipse(0,-22,49,44,0,Math.PI,0);ctx.quadraticCurveTo(0,-34,-49,-22);ctx.fillStyle='#4a4038';ctx.fill();ctx.fillStyle='#2b2622';for(const s of[-1,1]){ctx.beginPath();ctx.ellipse(s*17,0,4.5,6,0,0,7);ctx.fill();ctx.fillRect(s*17-9,-14,18,4);}ctx.fillRect(-10,32,20,3.5);ctx.restore();
  bell([0,sy-44]); for(const s of [-1,1]){const e=[s*lerp(118,84,q.d),sy-136],h=[s*30,sy-44];limb([s*98,sy-8],e,32,25,c);limb(e,h,25,18,c);dot(h,21,c);}
  return {k:[[-q.k,q.ky],[q.k,q.ky]],e:[-1,1].map(s=>[s*lerp(118,84,q.d),sy-136])};
}
function print(x,y,a,col,s=1){ctx.save();ctx.translate(x,y);ctx.rotate(a*R);ctx.scale(s,s);ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,-50,38,62,0,0,7);ctx.fill();ctx.beginPath();ctx.ellipse(0,62,28,38,0,0,7);ctx.fill();ctx.fillRect(-24,-10,48,60);ctx.restore();}
function txt(s,x,y,size,font,col,al='center',ls=0){ctx.font=`${size}px ${font}`;ctx.textAlign=al;ctx.fillStyle=col;ctx.letterSpacing=ls+'px';ctx.fillText(s,x,y);ctx.letterSpacing='0px';}
function wrap(s,size,font,max){ctx.font=`${size}px ${font}`;const o=[];let l='';for(const w of s.split(' ')){const n=l?l+' '+w:w;if(ctx.measureText(n).width>max){o.push(l);l=w;}else l=n;}o.push(l);return o;}
function bal(s,size,font,max){const n=wrap(s,size,font,max).length;let m=max;while(m>300&&wrap(s,size,font,m-20).length===n)m-=20;return wrap(s,size,font,m);}
function ring(p,t,col=GOLD){const [x,y]=P(p);const k=(t*1.1)%1;ctx.lineWidth=7;ctx.strokeStyle=col;ctx.globalAlpha=1;ctx.beginPath();ctx.arc(x,y,58,0,7);ctx.stroke();ctx.globalAlpha=1-k;ctx.beginPath();ctx.arc(x,y,58+34*k,0,7);ctx.stroke();ctx.globalAlpha=1;}
function mark(ok,x,y){ctx.beginPath();ctx.arc(x,y,54,0,7);ctx.fillStyle=ok?GOLD:RED;ctx.fill();ctx.lineWidth=13;ctx.lineCap='round';ctx.strokeStyle=BG;ctx.beginPath();if(ok){ctx.moveTo(x-24,y+2);ctx.lineTo(x-6,y+20);ctx.lineTo(x+25,y-18);}else{ctx.moveTo(x-19,y-19);ctx.lineTo(x+19,y+19);ctx.moveTo(x+19,y-19);ctx.lineTo(x-19,y+19);}ctx.stroke();ctx.lineCap='butt';}
function arrow(a,b,k=1){const A=P(a),B=P(b);const e=[lerp(A[0],B[0],k),lerp(A[1],B[1],k)];const t=Math.atan2(B[1]-A[1],B[0]-A[0]);ctx.strokeStyle=ctx.fillStyle=GOLD;ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(...A);ctx.lineTo(e[0]-Math.cos(t)*18,e[1]-Math.sin(t)*18);ctx.stroke();ctx.beginPath();ctx.moveTo(...e);for(const d of[2.55,-2.55])ctx.lineTo(e[0]+Math.cos(t+d)*38,e[1]+Math.sin(t+d)*38);ctx.fill();}
// ---------- posturas ----------
const G={hip:[-30,408],lean:5,sL:[46,8],sR:[-22,6],head:[26,100],tilt:8,hw:16,aL:[92,38],aR:[-170,38],lL:0,lR:14,hL:[146,716],hR:[74,704],uL:128,uR:122,turn:0};
const J={...G,hip:[-12,407],lean:7,sL:[84,34],sR:[-50,-2],head:[26,98],hL:[410,712],hR:[78,704],uL:150,uR:140,turn:1,lR:22};
const DOWN={...G,uL:148,uR:148,hL:[112,452],hR:[30,440],tilt:0,head:[14,112]};
const quick=(a,b,t,c=.8)=>{const u=t%c;return seq([[.1,a],[.1+.16,b],[.1+.22,b],[.1+.44,a]],u);};
const HAND={...J,uR:148,hR:[62,520]};
const LOW={...G,uR:148,hR:[58,520]};
const ST={hip:[0,458],lean:2,sL:[10,0],sR:[-4,0],head:[14,112],tilt:0,hw:4,aL:[10,38],aR:[-12,38],lL:0,lR:0,rel:1,hL:[92,-52],hR:[86,-56],turn:0};
const SQ={...ST,hip:[-112,238],lean:19,head:[30,108],tilt:-4};
const FS={hip:458,k:96,ky:250,d:0}, FB={hip:250,k:150,ky:236,d:1}, FX={hip:250,k:62,ky:226,d:1};
const loop=(a,b,t,down,hold,up,rest)=>{const c=down+hold+up+rest;t%=c;return t<down?mix(a,b,ease(t/down)):t<down+hold?b:t<down+hold+up?mix(b,a,ease((t-down-hold)/up)):a;};
const breathe=(p,t)=>({...p,hip:[p.hip[0]+Math.sin(t*1.9)*7,p.hip[1]+Math.sin(t*3.8)*3]});
const jabTrace=(back,k=1)=>{const y=832;back?arrow([430,y],[190,y],k):arrow([190,y],[430,y],k);};
function feet(ok,t){ // vista desde arriba: el frente está arriba
  txt('VISTA DESDE ARRIBA',540,470,32,'IS','#B5B5B5','center',5); ctx.strokeStyle='#333';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(540,1230);ctx.lineTo(540,560);ctx.stroke();ctx.fillStyle='#555';ctx.beginPath();ctx.moveTo(540,530);ctx.lineTo(518,570);ctx.lineTo(562,570);ctx.fill();
  const x=lerp(0,130,ok); print(540-x,735,0,'#F0E6D6',1.15); print(540+x,1060,lerp(8,45,ok),GOLD,1.15);
  txt('ADELANTE',lerp(330,230,ok),745,34,'IB','#F0E6D6','center',2); txt('ATRÁS',lerp(740,870,ok),1070,34,'IB',GOLD,'center',2);
}
const V={
 guardia:{area:'BOXEO TÉCNICO',title:['GUARDIA'],ox:540,scenes:[
  {d:3,title:1,f:t=>side(breathe(G,t))},
  {d:5,k:'POSICIÓN',c:'Pies a la anchura de hombros. El de atrás, a 45°.',f:t=>feet(1,t)},
  {d:4,k:'POSICIÓN',c:'Rodillas un poco flexionadas. Peso igual en los dos pies.',f:t=>{const r=side(DOWN);ring(r.kL,t);ring(r.kR,t);}},
  {d:4.5,k:'PASO 1',c:'Sube las manos a la altura de los pómulos.',f:t=>{const r=side(seq([[.6,DOWN],[2.2,{...G,tilt:0,head:[14,112]}]],t));if(t>2.2){ring(r.hL,t);}}},
  {d:4,k:'PASO 2',c:'Codos pegados a las costillas.',f:t=>{const r=side({...G,tilt:0,head:[14,112]});ring(r.eR,t);}},
  {d:4,k:'PASO 3',c:'Mentón abajo. Mirada al frente, por encima de los guantes.',f:t=>{const r=side(seq([[.5,{...G,tilt:0,head:[14,112]}],[1.5,G]],t));if(t>1.5)ring([r.head[0]+34,r.head[1]-44],t);}},
  {d:4,k:'RESPIRA',c:'Respira tranquilo y mantén los hombros sueltos.',f:t=>side(breathe(G,t))},
  {d:3.5,k:'ERROR',bad:1,c:'Un pie justo detrás del otro: pierdes el equilibrio.',f:t=>feet(0,t)},
  {d:3.5,k:'CORRECTO',ok:1,c:'Separa los pies y no los cruces.',f:t=>feet(ease(t/1.2),t)},
  {d:3.5,end:1,f:t=>side(breathe(G,t))}]},
 jab:{area:'BOXEO TÉCNICO',title:['JAB'],ox:430,scenes:[
  {d:3,title:1,f:t=>side(quick(G,J,t,.7))},
  {d:4,k:'POSICIÓN',c:'Empieza en guardia, con la mano de atrás en el pómulo.',f:t=>{const r=side(G);ring(r.hR,t);}},
  {d:5,k:'PASO 1 · LENTO',c:'Extiende el brazo de adelante en línea recta.',f:t=>{side(seq([[.8,G],[3.6,{...J,turn:0}]],t));if(t>.8)jabTrace(0,ease((t-.8)/2.8));}},
  {d:4.5,k:'PASO 2 · LENTO',c:'Gira el puño al final. El hombro protege el mentón.',f:t=>{const r=side(seq([[.6,{...J,turn:0}],[2,J]],t));ring(r.sL,t);}},
  {d:4.5,k:'PASO 3',c:'Regresa por la misma línea, más rápido de lo que salió.',f:t=>{side(seq([[.9,J],[1.5,G],[2.6,G],[3.1,J],[3.3,J],[3.6,G]],t));if((t>.9&&t<2.2)||t>3.3)jabTrace(1);}},
  {d:5,k:'RITMO',c:'Suelta el aire corto con cada golpe.',f:t=>{side(quick(G,J,t,.62));}},
  {d:3.5,k:'ERROR',bad:1,c:'Bajar la mano de atrás: la cara queda sin protección.',f:t=>{const r=side(quick(LOW,HAND,t));ring(r.hR,t,RED);}},
  {d:3.5,k:'CORRECTO',ok:1,c:'La mano de atrás se queda en el pómulo.',f:t=>{const r=side(quick(G,J,t));ring(r.hR,t);}},
  {d:4,k:'CUIDADO',c:'No bloquees el codo. Primero la técnica, después la velocidad.',f:t=>{const r=side(J);ring(r.eL,t);}},
  {d:3.5,end:1,f:t=>side(breathe(G,t))}]},
 goblet:{area:'FUERZA',title:['SENTADILLA','GOBLET'],ox:540,scenes:[
  {d:3,title:1,f:t=>side(loop(ST,SQ,t,1.3,.1,1.1,.5),{squat:1})},
  {d:4,k:'POSICIÓN',c:'Sujeta la mancuerna o pesa rusa frente al pecho.',f:t=>{const r=side(ST,{squat:1});ring([r.hR[0]+6,r.hR[1]-30],t);}},
  {d:3.5,k:'POSICIÓN',c:'Pies a la anchura de hombros.',f:t=>{front(FS);ring([-132,18],t);ring([132,18],t);}},
  {d:5.5,k:'PASO 1 · BAJA',c:'Baja en 2 o 3 segundos, con el torso erguido.',count:[.8,3],f:t=>{side(seq([[.8,ST],[3.8,SQ]],t),{squat:1});if(t<4)arrow([-230,470],[-230,250],ease((t-.8)/3));}},
  {d:4,k:'PASO 2',c:'Lleva los codos entre las rodillas.',f:t=>{const r=front(FB);r.e.forEach(e=>ring(e,t));}},
  {d:4.5,k:'PASO 3 · SUBE',c:'Empuja el suelo sin despegar los talones.',f:t=>{const r=side(seq([[.9,SQ],[2.6,ST]],t),{squat:1});ring(r.heel,t);}},
  {d:6,k:'RITMO',dyn:t=>(t%3.9)<2.3?'Toma aire al bajar.':'Suelta el aire al subir.',f:t=>side(loop(ST,SQ,t,2.1,.2,1.1,.5),{squat:1})},
  {d:3.5,k:'ERROR',bad:1,c:'Las rodillas se van hacia adentro.',f:t=>{const r=front(seq([[.2,FB],[1.1,FX]],t));if(t>1)r.k.forEach(k=>ring(k,t,RED));}},
  {d:3.5,k:'CORRECTO',ok:1,c:'Llévalas en la misma dirección que tus pies.',f:t=>{const r=front(seq([[.2,FX],[1,FB]],t));if(t>1)r.k.forEach(k=>ring(k,t));}},
  {d:4,k:'CUIDADO',c:'Baja solo hasta donde mantengas la espalda firme. Si duele, para.',f:t=>side(SQ,{squat:1})},
  {d:3.5,end:1,f:t=>side(ST,{squat:1})}]},
};
let logo;
function frame(v,T){
  let t=T,i=0;while(i<v.scenes.length-1&&t>=v.scenes[i].d){t-=v.scenes[i].d;i++;} const s=v.scenes[i]; const tot=v.scenes.reduce((a,x)=>a+x.d,0);
  ctx.globalAlpha=1;ctx.fillStyle=BG;ctx.fillRect(0,0,W,H);
  let g=ctx.createRadialGradient(540,820,60,540,820,760);g.addColorStop(0,'#2b2418');g.addColorStop(.55,'#14110c');g.addColorStop(1,BG);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  g=ctx.createLinearGradient(0,0,W,0);g.addColorStop(0,'rgba(201,166,107,0)');g.addColorStop(.5,'rgba(201,166,107,.75)');g.addColorStop(1,'rgba(201,166,107,0)');
  OX=v.ox; const topView=v===V.guardia&&/feet/.test(s.f.toString()); if(!topView){ctx.fillStyle=g;ctx.fillRect(0,OY+6,W,3);}
  s.f(t);
  txt('FARRACH PERFORMANCE',540,120,30,'IB',GOLD,'center',9);
  const inA=ease(t/.35);
  if(s.title){ctx.globalAlpha=inA;txt(v.area,540,1412,34,'IS',GOLD,'center',8);v.title.forEach((l,j)=>txt(l,540,1560+j*118,v.title.length>1?118:150,'ID','#fff','center',-2));ctx.globalAlpha=1;}
  else if(s.end){ctx.globalAlpha=inA;txt('TÉCNICA · FORTALEZA · SEGURIDAD',540,1450,34,'IB',GOLD,'center',4);ctx.drawImage(logo,440,1500,200,200);txt('Dudas: pregúntale a tu entrenador',540,1770,38,'IM','#ddd');ctx.globalAlpha=1;}
  else { txt(v.title.join(' '),540,205,58,'ID','#fff','center',0);
    ctx.globalAlpha=inA;ctx.font='32px IB';ctx.letterSpacing='4px';const w=ctx.measureText(s.k).width+64;ctx.letterSpacing='0px';ctx.beginPath();ctx.roundRect(540-w/2,1385,w,64,32);ctx.fillStyle=s.bad?RED:GOLD;ctx.fill();txt(s.k,542,1429,32,'IB',BG,'center',4);
    const c=s.dyn?s.dyn(t):s.c;bal(c,58,'IS',920).forEach((l,j)=>txt(l,540,1540+j*74,58,'IS','#fff'));ctx.globalAlpha=1;
    if(s.bad)mark(0,930,420);if(s.ok&&t>1)mark(1,930,420);
    if(s.count){const n=Math.ceil((t-s.count[0])/1);if(t>s.count[0]&&n<=s.count[1]){txt(String(n),905,560,170,'ID',GOLD);}}
  }
  ctx.fillStyle='#2a2a2a';ctx.fillRect(90,1840,900,6);ctx.fillStyle=GOLD;ctx.fillRect(90,1840,900*cl(T/tot),6);
  const b=Math.max(1-T/.4,(T-tot+.5)/.5);if(b>0){ctx.globalAlpha=cl(b);ctx.fillStyle=BG;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;}
}
(async()=>{ logo=await loadImage(ROOT+'/assets/splash-icon.png'); const [,,mode,name]=process.argv; const v=V[name]; const cv=createCanvas(W,H);
  const voz=process.env.VOZ; let at=0; const cues=[];
  if(voz){const D=JSON.parse(fs.readFileSync(voz+'.json','utf8'));v.scenes.forEach((s,k)=>{const d0=s.d;if(D[k]){cues.push(at);s.d=s.count?d0:Math.max(s.dyn?4:1.5,D[k]+.45);if(!s.dyn&&!/quick/.test(s.f.toString())){const f=s.f,q=Math.max(1,d0/s.d);s.f=t=>f(t*q);}}else s.d=2.2;at+=s.d;});}
  ctx=cv.getContext('2d'); const tot=v.scenes.reduce((a,x)=>a+x.d,0);
  if(mode==='sheet'){ const n=v.scenes.length,cols=6,sh=createCanvas(cols*300,Math.ceil(n*2/cols)*533),c2=sh.getContext('2d');let a=0,j=0;for(const s of v.scenes)for(const q of[.45,.85]){frame(v,a+s.d*q);c2.drawImage(cv,(j%cols)*300,Math.floor(j/cols)*533,300,533);j++;if(q>.8)a+=s.d;}fs.writeFileSync(`${OUT}/${name}-sheet.png`,sh.toBuffer('image/png'));return; }
  const out=`${OUT}/${name}.mp4`; const ff=spawn('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',`${W}x${H}`,'-r',String(FPS),'-i','-','-stream_loop','-1','-i',ROOT+'/assets/audio/music_preparacion.wav',...cues.flatMap((_,k)=>['-i',`${voz}-${k}.wav`]),'-t',String(tot),...(voz?['-filter_complex',`${cues.map((c,k)=>`[${k+2}]aresample=44100,volume=1.9,adelay=${Math.round(c*1000+150)}:all=1[v${k}]`).join(';')};${cues.map((_,k)=>`[v${k}]`).join('')}amix=inputs=${cues.length}:normalize=0[v];[1]volume=0.16,aresample=44100,aformat=channel_layouts=mono[m];[v][m]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.9,afade=t=out:st=${tot-1.2}:d=1.2[a]`,'-map','0:v','-map','[a]']:['-af',`volume=0.45,afade=t=in:d=0.6,afade=t=out:st=${tot-1.5}:d=1.5`]),'-c:v','libx264','-preset','veryfast','-threads','1','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-ac','2','-ar','44100','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']});
  for(let f=0;f<Math.round(tot*FPS);f++){frame(v,f/FPS);if(!ff.stdin.write(Buffer.from(ctx.getImageData(0,0,W,H).data.buffer)))await new Promise(r=>ff.stdin.once('drain',r));} ff.stdin.end();await new Promise(r=>ff.on('close',r));console.log(name,tot+'s',(fs.statSync(out).size/1e6).toFixed(1)+'MB'); })();
