(function(){
'use strict';
var APP_VERSION='1.1.0', KEY='radioModulation.settings.v1';
function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
var saved={};
try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch(e){saved={};}
var settings={theme:'dark',themeDir:1,nightColor:'red',envelope:true,cwUnlocked:false};
Object.keys(settings).forEach(function(k){if(Object.prototype.hasOwnProperty.call(saved,k))settings[k]=saved[k];});
function save(){try{localStorage.setItem(KEY,JSON.stringify(settings));}catch(e){}}
var TAU=Math.PI*2, FMIN=30,FMAX=1000;
var defaults={freq:155.7525,mode:'FM',fm:2.5,am:70,tone:1000,dir:'out',speed:1,seed:1};
var state=Object.assign({},defaults);
var playing=true, dirty=true, view='play', scroll=0, carrierClock=0, cwCursor=0.02;
var motion=window.matchMedia('(prefers-reduced-motion: reduce)');
var colors={};

var BANDS=[
 {lo:30,hi:50,name:'VHF low band public safety and business',detail:'Low VHF land mobile radio, including some police, fire and other public safety systems. Also shared with other services.'},
 {lo:50,hi:54,name:'6 m ham (amateur radio)',detail:'Amateur radio band used for local and long-distance contacts.'},
 {lo:88,hi:108,name:'FM broadcast',detail:'Wideband FM broadcast radio, typically used for music and talk.'},
 {lo:108,hi:137,name:'Aviation',detail:'Aeronautical navigation and communications.'},
 {lo:144,hi:148,name:'2 m ham (amateur radio)',detail:'Amateur radio band commonly used for repeaters, simplex voice and digital modes. 146.52 MHz is the national FM simplex calling frequency.'},
 {lo:150,hi:174,name:'VHF high band public safety and business',detail:'High VHF land mobile radio. VCALL10 is a national interoperability calling channel. Wisconsin statewide interoperability channels include MARC, IFERN fire paging and EMS channels. NOAA Weather Radio channels lie between 162.400 and 162.550 MHz.'},
 {lo:222,hi:225,name:'1.25 m ham (amateur radio)',detail:'Amateur radio band used for repeaters, voice and other modes.'},
 {lo:420,hi:450,name:'70 cm ham (amateur radio)',detail:'Amateur radio band shared with other services.'},
 {lo:450,hi:470,name:'UHF business and public safety',detail:'UHF land mobile radio for businesses, public safety and other licensed users. Includes the UCALL40 national interoperability calling channel.'},
 {lo:470,hi:512,name:'UHF TV / T-band',detail:'UHF television. Parts of this range have been used by public safety land mobile radio (T-band) in certain US cities; use varies by location.'},
 {lo:758,hi:768,name:'FirstNet Band 14',detail:'Public safety broadband LTE. Lower portion: 758–768 MHz downlink.'},
 {lo:769,hi:775,name:'700 MHz public safety narrowband',detail:'Public safety land mobile radio, including voice systems. Includes the 7CALL50 national interoperability calling channel.'},
 {lo:788,hi:798,name:'FirstNet Band 14',detail:'Public safety broadband LTE. Upper portion: 788–798 MHz uplink.'},
 {lo:799,hi:805,name:'700 MHz public safety narrowband',detail:'Public safety land mobile radio, including voice systems.'},
 {lo:806,hi:824,name:'800 MHz public safety and SMR',detail:'Specialized Mobile Radio (SMR) and public safety land mobile systems.'},
 {lo:851,hi:869,name:'800 MHz public safety and SMR',detail:'Specialized Mobile Radio (SMR) and public safety land mobile systems, paired with the lower 800 MHz range. Includes 8CALL90 national interoperability and Wisconsin 800 MHz interoperability channels.'},
 {lo:902,hi:928,name:'33 cm ham (amateur radio)',detail:'Amateur radio band shared with other services, including unlicensed devices.'}
];
var NOAA=[162.400,162.425,162.450,162.475,162.500,162.525,162.550];
function lookup(f){
 for(var i=0;i<NOAA.length;i++){
   if(Math.abs(f-NOAA[i])<0.000001)return {name:'NOAA Weather Radio',range:NOAA[i].toFixed(3)+' MHz',detail:'National Weather Service weather broadcasts, within the VHF high band (150–174 MHz). Watch, warning and hazard information is receive-only.'};
 }
 for(var j=0;j<BANDS.length;j++){
   var b=BANDS[j];
   if(f>=b.lo && f<b.hi){
     var detail=b.detail;
     if(b.name==='Aviation')detail=f<118?'Aeronautical navigation, such as VOR and instrument landing system localizers.':'Aeronautical voice communications, commonly using AM.';
     return {name:b.name,range:b.lo+'–'+b.hi+' MHz',detail:detail};
   }
 }
 return {name:'Other / mixed allocations',range:'Not listed in this simplified reference',detail:'This frequency is outside the well-known ranges included here.'};
}
var PRESETS=[
 [146.52,'2 m ham','National FM simplex calling frequency for amateur radio.'],
 [154.010,'WI MARC3','Wisconsin statewide interoperability channel MARC3.'],
 [154.265,'WI IFERN','Wisconsin statewide fire channel IFERN, used for MABAS paging and dispatch.'],
 [155.400,'WI EMS A','Wisconsin statewide interoperability channel EMS A.'],
 [155.7525,'VCALL10','VHF national interoperability calling channel.'],
 [162.550,'WI NOAA','NOAA Weather Radio transmitted in Wisconsin, including Madison and Green Bay.'],
 [453.2125,'UCALL40','UHF national interoperability calling channel.'],
 [769.24375,'7CALL50','700 MHz national interoperability primary calling channel (P25).'],
 [851.0125,'8CALL90','800 MHz national interoperability calling channel.'],
 [851.450,'WI 8TACRED','Wisconsin statewide 800 MHz interoperability tactical channel.']
];
function lookupWithPreset(f){
 var b=lookup(f);
 for(var i=0;i<PRESETS.length;i++){
   if(Math.abs(f-PRESETS[i][0])<0.000001)return {name:b.name,range:b.range,detail:PRESETS[i][1]+' — '+PRESETS[i][2]+' '+b.detail};
 }
 return b;
}

var MODES={
 FM:{title:'FM — Frequency modulation',tag:'Analog',text:'Continuous frequency variation around the carrier. The message changes how quickly the carrier oscillates, while its amplitude stays constant. Narrowband FM is common in analog public safety.',note:'Bandwidth is approximately 2 × (deviation + highest audio frequency). This control covers narrowband and wideband analog voice; FM broadcast uses much larger deviations.'},
 AM:{title:'AM — Amplitude modulation',tag:'Analog',text:'The amplitude of the carrier varies with the message signal. AM produces a carrier plus upper and lower sidebands. It is common in aviation voice and less common in modern land mobile public safety.',note:'At 0% depth the carrier is unmodulated. At 100% depth the envelope reaches zero at the bottom of each message cycle.'},
 C4FM:{title:'C4FM — P25 Phase 1',tag:'Phase 1',text:'Compatible 4-level FM. Four discrete frequency deviations, ±0.6 kHz and ±1.8 kHz, each represent two bits. The carrier has a constant envelope, meaning its amplitude stays steady.',note:'The illustrated transitions between symbols are simplified. Each pair of labels is a dibit.'},
 P2:{title:'P25 Phase 2 — H-DQPSK / H-CPM',tag:'Phase 2 TDMA',text:'Two-slot TDMA carries two time slots in one 12.5 kHz channel. Each slot is equivalent to 6.25 kHz. Outbound (base station to radio) uses H-DQPSK; inbound (radio to base station) uses H-CPM.',note:''},
 CW:{title:'CW — Continuous wave Morse code',tag:'Hidden mode',text:'Morse code turns a carrier on and off. A dah lasts three times as long as a dit. This carrier is sending “73”, a traditional radio farewell meaning “best regards”.',note:'The dashed marker moves across the message. The spectrum follows the carrier at that marker.'}
};

function norm(f){return Math.log(f/FMIN)/Math.log(FMAX/FMIN);}
function cyclesFor(f){return 4+26*norm(f);}
function scrollSpeed(f){return .035+.125*norm(f);}
function fmt(f){return String(Number(f.toFixed(5)));}
function isDigital(){return state.mode==='C4FM'||state.mode==='P2';}

/* Digital data and cumulative modulation phase. */
var DIBITS=[
 {bits:'01',level:1},
 {bits:'00',level:1/3},
 {bits:'10',level:-1/3},
 {bits:'11',level:-1}
];
var SYMBOLS=8, TR=.4, cum=[0], phases=[0];
function dibit(k){
 var x=Math.imul((k|0)+1,0x9E3779B1)^Math.imul(state.seed+1,0x85EBCA6B);
 x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;x=Math.imul(x,0x846ca68b);x^=x>>>16;
 return DIBITS[(x>>>0)%4];
}
function ensure(k){
 while(cum.length<=k+1){
   var i=cum.length-1, a=dibit(i-1).level, b=dibit(i).level;
   cum.push(cum[i]+a*TR/2+b*(1-TR/2));
   // Simplified differential phase steps for the linear-modulation illustrations.
   var d=dibit(i).level;
   var step=d>0.5?Math.PI/4:d>0?3*Math.PI/4:d<-.5?-3*Math.PI/4:-Math.PI/4;
   phases.push(phases[i]+step);
 }
}
function resetData(){cum=[0];phases=[0];}

var CW_ELEMENTS=[],CW_CHARS=[],CW_TOTAL=0;
(function(){
 [['7','--...'],['3','...--']].forEach(function(c,ci){
   if(ci)CW_TOTAL+=3;
   var start=CW_TOTAL;
   c[1].split('').forEach(function(s,i){
     if(i)CW_TOTAL+=1;
     var len=s==='-'?3:1;
     CW_ELEMENTS.push({start:CW_TOTAL,end:CW_TOTAL+len,s:s});
     CW_TOTAL+=len;
   });
   CW_CHARS.push({ch:c[0],start:start,end:CW_TOTAL});
 });
 CW_TOTAL+=7;
})();

function digital(u){
 var z=Math.max(0,u)*SYMBOLS,k=Math.floor(z),p=z-k;
 ensure(k);
 var a=dibit(k-1).level,b=dibit(k).level,m,integral;
 if(p<TR){
   var f=.5-.5*Math.cos(Math.PI*p/TR);
   m=a+(b-a)*f;
   integral=a*p+(b-a)*(p/2-TR/TAU*Math.sin(Math.PI*p/TR));
 }else{
   m=b;integral=a*TR/2+b*TR/2+b*(p-TR);
 }
 return {k:k,p:p,m:m,integral:(cum[k]+integral)/SYMBOLS};
}
function linear(d){
 ensure(d.k+1);
 var a=phases[d.k],b=phases[d.k+1];
 var s=.5-.5*Math.cos(Math.PI*d.p);
 return {i:(1-s)*Math.cos(a)+s*Math.cos(b),q:(1-s)*Math.sin(a)+s*Math.sin(b)};
}
function mod(a,n){return ((a%n)+n)%n;}
function cwAt(x){
 var t=mod(x,1)*CW_TOTAL;
 for(var i=0;i<CW_ELEMENTS.length;i++){
   var e=CW_ELEMENTS[i];
   if(t>=e.start&&t<e.end){
     var edge=Math.min(t-e.start,e.end-t);
     return edge<.08?.5-.5*Math.cos(Math.PI*edge/.08):1;
   }
 }
 return 0;
}
function inboundGate(k,p){
 if(mod(Math.floor(k/4),2)===1)return 0;
 var pos=mod(k,4)+p;
 if(pos<.15)return .5-.5*Math.cos(Math.PI*pos/.15);
 if(pos>3.85)return .5-.5*Math.cos(Math.PI*(4-pos)/.15);
 return 1;
}

/* I/Q components relative to the selected carrier.
   x is the position across the screen. */
function sample(x){
 var mode=state.mode,c=cyclesFor(state.freq),u=scroll+x;
 var m=0,I=1,Q=0,angle=0,env=1;
 if(mode==='FM'||mode==='AM'){
   var a=state.tone/1000*1.25;
   m=Math.sin(TAU*a*u);
   if(mode==='FM'){
     var dev=(state.fm/5)*Math.min(c*.35,1+1.4*a);
     angle=-TAU*dev*Math.cos(TAU*a*u)/(TAU*a);
     I=Math.cos(angle);Q=Math.sin(angle);
   }else{
     env=(1+(state.am/100)*m)/2;
     I=env;
   }
 }else if(mode==='CW'){
   m=cwAt(x);I=m;env=m;
 }else{
   var d=digital(u);m=d.m;
   if((mode==='P2'&&state.dir==='out')){
     var l=linear(d);I=l.i;Q=l.q;env=Math.hypot(I,Q);
   }else{
     var dd=Math.min(c*.32,3.5);
     angle=TAU*dd*d.integral;
     env=mode==='P2'?inboundGate(d.k,d.p):1;
     I=env*Math.cos(angle);Q=env*Math.sin(angle);
   }
 }
 var ph=TAU*(carrierClock+c*x);
 var carrier=I*Math.cos(ph)-Q*Math.sin(ph);
 return {carrier:carrier,message:m,envelope:env,i:I,q:Q};
}

/* Radix-2 FFT. */
function fft(re,im){
 var n=re.length;
 for(var i=1,j=0;i<n;i++){
   var bit=n>>1;
   for(;j&bit;bit>>=1)j^=bit;
   j^=bit;
   if(i<j){var t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;}
 }
 for(var len=2;len<=n;len<<=1){
   var ang=-TAU/len,wr=Math.cos(ang),wi=Math.sin(ang),half=len>>1;
   for(var s=0;s<n;s+=len){
     var cr=1,ci=0;
     for(var k=0;k<half;k++){
       var p=s+k,q=p+half;
       var tr=cr*re[q]-ci*im[q],ti=cr*im[q]+ci*re[q];
       re[q]=re[p]-tr;im[q]=im[p]-ti;re[p]+=tr;im[p]+=ti;
       var nc=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nc;
     }
   }
 }
}
var FN=1024,FS=128;
var re=new Float64Array(FN),im=new Float64Array(FN),win=new Float64Array(FN),winSum=0;
for(var wi0=0;wi0<FN;wi0++){win[wi0]=.5-.5*Math.cos(TAU*wi0/(FN-1));winSum+=win[wi0];}
var specBins=new Float64Array(FN);

function computeSpectrum(){
 var cw=cwAt(cwCursor);
 for(var n=0;n<FN;n++){
   var x=(n-FN/2)/FS+.5;
   var I,Q;
   if(state.mode==='CW'){I=cw;Q=0;}
   else{
     // Extend backward in time by using a nonnegative coordinate for digital data.
     var s=baseband(x);
     I=s.i;Q=s.q;
   }
   re[n]=I*win[n];im[n]=Q*win[n];
 }
 fft(re,im);
 for(var k=0;k<FN;k++){
   var mag=Math.hypot(re[k],im[k])/winSum;
   specBins[k]=Math.max(-80,20*Math.log10(Math.max(mag,1e-8)));
 }
}

/* Same modulation samples, with digital analysis coordinates kept nonnegative. */
function baseband(x){
 if(!isDigital())return sample(x);
 var c=cyclesFor(state.freq),u=scroll+x+16,d=digital(u);
 var I=1,Q=0,angle=0,env=1;
 if((state.mode==='P2'&&state.dir==='out'))return linear(d);
 var dd=Math.min(c*.32,3.5);
 angle=TAU*dd*d.integral;
 env=state.mode==='P2'?inboundGate(d.k,d.p):1;
 return {i:env*Math.cos(angle),q:env*Math.sin(angle)};
}

/* Rendering */
var wave=$('wave'),spectrum=$('spectrum');
var WN=2048,waveData=new Float64Array(WN+1),msgData=new Float64Array(WN+1),envData=new Float64Array(WN+1);
function refreshColors(){
 var cs=getComputedStyle(document.documentElement);
 ['--wave','--msg','--spec','--scope','--grid','--muted','--text','--line','--chip'].forEach(function(k){colors[k]=cs.getPropertyValue(k).trim();});
}
function fit(c){
 var r=c.getBoundingClientRect();
 if(r.width<1||r.height<1)return null;
 var dpr=window.devicePixelRatio||1;
 var w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);
 if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
 var ctx=c.getContext('2d');
 ctx.setTransform(w/r.width,0,0,h/r.height,0,0);
 return {ctx:ctx,w:r.width,h:r.height};
}
function line(ctx,x1,y1,x2,y2){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
function text(ctx,s,x,y,color,align,size){
 ctx.fillStyle=color||colors['--muted'];ctx.font=(size||12)+'px system-ui, -apple-system, sans-serif';ctx.textAlign=align||'left';ctx.textBaseline='middle';ctx.fillText(s,x,y);
}
function renderWave(){
 var f=fit(wave);if(!f)return;
 var ctx=f.ctx,W=f.w,H=f.h;
 ctx.fillStyle=colors['--scope'];ctx.fillRect(0,0,W,H);
 var msgY=H*.225,msgA=H*.095,carY=H*.705,carA=H*.185,split=H*.39;
 var left=12,right=W-12,pw=right-left;
 function X(x){return left+x*pw;}

 if(state.mode==='P2'){
   var first=Math.floor(scroll*SYMBOLS/4),last=Math.floor((scroll+1)*SYMBOLS/4);
   for(var sl=first;sl<=last;sl++){
     var sx=(sl*4/SYMBOLS-scroll),ex=((sl+1)*4/SYMBOLS-scroll);
     var x1=X(Math.max(0,sx)),x2=X(Math.min(1,ex));
     if(mod(sl,2)===1){ctx.fillStyle=colors['--grid'];ctx.globalAlpha=.48;ctx.fillRect(x1,0,x2-x1,H);ctx.globalAlpha=1;}
     if(x2-x1>85)text(ctx,'Slot '+(mod(sl,2)+1),(x1+x2)/2,H-13,colors['--muted'],'center',11);
   }
 }

 ctx.lineWidth=1;ctx.strokeStyle=colors['--grid'];ctx.setLineDash([]);
 ctx.beginPath();
 for(var g=0;g<=10;g++){var gx=X(g/10);ctx.moveTo(gx,0);ctx.lineTo(gx,H);}
 for(var gy=1;gy<4;gy++){var yy=split+(H-split)*gy/4;ctx.moveTo(0,yy);ctx.lineTo(W,yy);}
 ctx.moveTo(0,split);ctx.lineTo(W,split);ctx.stroke();

 for(var n=0;n<=WN;n++){
   var s=sample(n/WN);
   waveData[n]=s.carrier;msgData[n]=s.message;envData[n]=s.envelope;
 }
 var digitalMode=isDigital();
 text(ctx,state.mode==='CW'?'Message · Morse code “73”':digitalMode?'Message · random dibits':'Message · audio tone '+state.tone+' Hz',left,14,colors['--muted'],'left',12);
 text(ctx,'Modulated carrier · '+fmt(state.freq)+' MHz',left,split+15,colors['--muted'],'left',12);
 if(W>480)text(ctx,cyclesFor(state.freq).toFixed(1)+' displayed cycles/screen',right,split+15,colors['--wave'],'right',12);

 if(digitalMode){
   var sk0=Math.floor(scroll*SYMBOLS),sk1=Math.floor((scroll+1)*SYMBOLS);
   for(var k=sk0;k<=sk1;k++){
     var bx=(k/SYMBOLS-scroll),center=(k+.5)/SYMBOLS-scroll;
     ctx.strokeStyle=colors['--grid'];ctx.lineWidth=1;
     if(bx>=0&&bx<=1)line(ctx,X(bx),25,X(bx),split);
     if(center>0.025&&center<.975){
       var db=dibit(k);
       text(ctx,db.bits,X(center),35,colors['--text'],'center',12);
     }
   }
   msgY=H*.275;msgA=H*.073;
 }
 if(state.mode==='CW'){
   ctx.fillStyle=colors['--msg'];ctx.strokeStyle=colors['--msg'];ctx.lineWidth=4;ctx.lineCap='round';
   CW_CHARS.forEach(function(c){text(ctx,c.ch,X((c.start+c.end)/2/CW_TOTAL),38,colors['--text'],'center',17);});
   ctx.fillStyle=colors['--msg'];
   CW_ELEMENTS.forEach(function(e){
     var a=X(e.start/CW_TOTAL),b=X(e.end/CW_TOTAL),y=H*.285;
     if(e.s==='-'){line(ctx,a+3,y,Math.max(a+3,b-3),y);}
     else{ctx.beginPath();ctx.arc((a+b)/2,y,3.5,0,TAU);ctx.fill();}
   });
 }else{
   ctx.strokeStyle=colors['--msg'];ctx.lineWidth=2;ctx.lineJoin='round';ctx.beginPath();
   for(var m=0;m<=WN;m++){var my=msgY-msgData[m]*msgA;if(m===0)ctx.moveTo(X(0),my);else ctx.lineTo(X(m/WN),my);}
   ctx.stroke();
 }

 var showEnv=settings.envelope&&(state.mode==='AM'||(state.mode==='P2'&&state.dir==='out'));
 if(showEnv){
   ctx.strokeStyle=colors['--msg'];ctx.globalAlpha=.65;ctx.lineWidth=1.3;ctx.setLineDash([5,4]);
   [1,-1].forEach(function(sign){
     ctx.beginPath();
     for(var e=0;e<=WN;e++){var ey=carY-sign*envData[e]*carA;if(e===0)ctx.moveTo(X(0),ey);else ctx.lineTo(X(e/WN),ey);}
     ctx.stroke();
   });
   ctx.setLineDash([]);ctx.globalAlpha=1;
 }
 ctx.strokeStyle=colors['--wave'];ctx.lineWidth=W<500?1.6:2;ctx.lineJoin='round';ctx.beginPath();
 for(var q=0;q<=WN;q++){var cy=carY-waveData[q]*carA;if(q===0)ctx.moveTo(X(0),cy);else ctx.lineTo(X(q/WN),cy);}
 ctx.stroke();

 if(state.mode==='CW'){
   ctx.strokeStyle=colors['--text'];ctx.globalAlpha=.6;ctx.lineWidth=1;ctx.setLineDash([4,4]);
   line(ctx,X(cwCursor),split+28,X(cwCursor),H);ctx.setLineDash([]);ctx.globalAlpha=1;
 }
}

function spectrumValue(offset){
 var bin=offset*FN/FS;
 if(bin< -FN/2||bin>=FN/2)return -80;
 var lo=Math.floor(bin),fr=bin-lo;
 var a=specBins[mod(lo,FN)],b=specBins[mod(lo+1,FN)];
 return a+(b-a)*fr;
}
function renderSpectrum(){
 var f=fit(spectrum);if(!f)return;
 var ctx=f.ctx,W=f.w,H=f.h;
 ctx.fillStyle=colors['--scope'];ctx.fillRect(0,0,W,H);
 var L=39,R=W-12,T=12,B=H-29,pw=R-L,ph=B-T;
 var MAX=48,MINDB=-60;
 function X(v){return L+v/MAX*pw;}
 function Y(db){return T+(Math.max(MINDB,Math.min(0,db))/MINDB)*ph;}
 ctx.lineWidth=1;
 for(var db=0;db>=MINDB;db-=20){
   ctx.strokeStyle=colors['--grid'];line(ctx,L,Y(db),R,Y(db));
   text(ctx,String(db),L-7,Y(db),colors['--muted'],'right',11);
 }
 for(var v=0;v<=MAX;v+=8){
   ctx.strokeStyle=colors['--grid'];line(ctx,X(v),T,X(v),B);
   text(ctx,String(v),X(v),B+14,colors['--muted'],v===MAX?'right':v===0?'left':'center',11);
 }
 var c=cyclesFor(state.freq);
 ctx.strokeStyle=colors['--msg'];ctx.setLineDash([4,4]);ctx.globalAlpha=.7;
 line(ctx,X(c),T,X(c),B);ctx.setLineDash([]);ctx.globalAlpha=1;

 var points=Math.max(100,Math.floor(pw));
 ctx.beginPath();
 for(var p=0;p<=points;p++){
   var freq=p/points*MAX;
   var val=spectrumValue(freq-c);
   var x=X(freq),y=Y(val);
   if(p===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
 }
 ctx.strokeStyle=colors['--spec'];ctx.lineWidth=2;ctx.stroke();
 ctx.lineTo(R,B);ctx.lineTo(L,B);ctx.closePath();
 ctx.fillStyle=colors['--spec'];ctx.globalAlpha=.16;ctx.fill();ctx.globalAlpha=1;
}

var lastSpec=0;
function render(forceSpec){
 dirty=false;
 if(view!=='play')return;
 renderWave();
 var now=performance.now();
 if(forceSpec||now-lastSpec>65){computeSpectrum();renderSpectrum();lastSpec=now;}
}

/* ---------- UI ---------- */
var toastT=null;
function toast(msg){var t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(function(){t.classList.remove('show');},2800);}
function dialog(html){
 var d=$('dlg');$('dlgBody').innerHTML=html;$('dlgBtns').innerHTML='';
 var x=document.createElement('button');x.type='button';x.textContent='Close';x.className='primary';
 x.onclick=function(){d.close();};$('dlgBtns').appendChild(x);
 if(!d.open)d.showModal();
}
function about(){
 dialog('<h2 style="margin-top:0">About</h2><p style="margin:0 0 6px"><b>Radio Modulation Playground</b> by lambdadriver<br><span class="small muted" id="aboutVer">Version '+esc(APP_VERSION)+'</span></p><ul id="aboutBody"><li>An interactive way to see how a radio carrier carries sound or digital data.</li><li>The top trace is the message; the bottom trace is the modulated carrier.</li><li>Waveforms and spectra are scaled teaching illustrations. Nothing is transmitted and no sound is played.</li><li>Works completely offline. Theme and hidden-mode settings stay in this browser.</li></ul><p>Some operators still call CQ the old way, right on the scope.</p><p class="small muted">Sources: RadioReference, NIFOG</p><p class="small muted">Free software under the GNU GPL v3.</p>');
}

/* Theme cycle: bright -> dark -> night -> dark -> bright. */
var THEMES=['light','dark','night'];
var THEME_NAME={light:'bright mode',dark:'dark mode',night:'night-vision mode'};
var THEME_META={light:'#ffffff',dark:'#0f1419',night:'#000000'};
function nextTheme(c,dir){
 var i=THEMES.indexOf(c);if(i<0)i=1;dir=dir===-1?-1:1;
 if(i===0)dir=1;else if(i===THEMES.length-1)dir=-1;
 return {t:THEMES[i+dir],dir:(i+dir===0)?1:(i+dir===THEMES.length-1)?-1:dir};
}
function applyTheme(){
 var de=document.documentElement,b=$('btnTheme');
 var t=THEMES.indexOf(settings.theme)>=0?settings.theme:'dark';
 de.setAttribute('data-theme',t);
 de.setAttribute('data-night',settings.nightColor==='green'?'green':'red');
 var nx=nextTheme(t,settings.themeDir).t;
 b.innerHTML=nx==='night'?'&#9673;':nx==='dark'?'&#9790;':'&#9728;';
 b.title='Switch to '+THEME_NAME[nx];
 b.setAttribute('aria-label','Theme: '+THEME_NAME[t]+'. Switch to '+THEME_NAME[nx]);
 $('metaTheme').setAttribute('content',THEME_META[t]);
 $('optEnvelope').checked=!!settings.envelope;
 document.querySelectorAll('[data-night-color]').forEach(function(e){e.setAttribute('aria-pressed',String(e.dataset.nightColor===settings.nightColor));});
 refreshColors();dirty=true;
}
$('btnTheme').onclick=function(){
 var cur=document.documentElement.getAttribute('data-theme');
 var n=nextTheme(cur,settings.themeDir);
 settings.theme=n.t;settings.themeDir=n.dir;save();applyTheme();render(true);
};
document.querySelectorAll('[data-night-color]').forEach(function(b){
 b.onclick=function(){
   settings.nightColor=b.dataset.nightColor;save();applyTheme();render(true);
   if(settings.theme!=='night')toast('Night vision color set to '+settings.nightColor+'. Use the theme button for night vision.');
 };
});
$('optEnvelope').onchange=function(){settings.envelope=this.checked;save();render(true);};

var VIEW_TITLE={play:'Radio Modulation Playground',help:'Help'};
function show(v){
 view=v;
 $('viewPlay').classList.toggle('hidden',v!=='play');
 $('viewHelp').classList.toggle('hidden',v!=='help');
 $('navActions').classList.toggle('hidden',v!=='play');
 document.querySelectorAll('#mainTabs button').forEach(function(b){b.setAttribute('aria-selected',String(b.dataset.view===v));});
 $('title').textContent=VIEW_TITLE[v];
 window.scrollTo(0,0);
 if(v==='play')render(true);
}
document.querySelectorAll('#mainTabs button').forEach(function(b){b.onclick=function(){show(b.dataset.view);};});
$('btnHome').onclick=function(){show('play');};
['btnAbout','btnAboutHeader','btnHelpAbout'].forEach(function(id){$(id).onclick=about;});

PRESETS.forEach(function(p){
 var b=document.createElement('button');b.type='button';b.dataset.freq=String(p[0]);
 b.innerHTML='<span>'+esc(p[1])+'</span> <span class="presetFreq">'+esc(String(p[0]))+'</span>';
 b.setAttribute('aria-label',p[0]+' MHz, '+p[1]);
 b.onclick=function(){state.freq=p[0];sync();render(true);};
 $('presets').appendChild(b);
});
document.querySelectorAll('[data-mode]').forEach(function(b){
 b.onclick=function(){
   if(b.dataset.mode==='CW'&&!settings.cwUnlocked)return;
   state.mode=b.dataset.mode;sync();render(true);
 };
});
document.querySelectorAll('[data-dir]').forEach(function(b){
 b.onclick=function(){state.dir=b.dataset.dir;sync();render(true);};
});
$('freq').oninput=function(){
 var v=Number(this.value);state.freq=v<=0?FMIN:v>=100000?FMAX:Math.round(FMIN*Math.pow(FMAX/FMIN,v/100000)*1000)/1000;
 sync();render(true);
};
$('depth').oninput=function(){
 var v=Number(this.value);
 if(state.mode==='FM')state.fm=v/100*5;
 else if(state.mode==='AM')state.am=v;
 sync();render(true);
};
$('tone').oninput=function(){state.tone=Number(this.value);sync();render(true);};
$('speed').oninput=function(){state.speed=Number(this.value);sync();};
$('btnNewData').onclick=function(){state.seed++;resetData();sync();render(true);toast('New random dibits');};

function sync(){
 if(state.mode==='CW'&&!settings.cwUnlocked)state.mode='FM';
 var f=state.freq;
 $('freq').value=String(Math.round(norm(f)*100000));
 $('freqDisplay').textContent=fmt(f);
 $('freq').setAttribute('aria-valuetext',fmt(f)+' MHz');
 $('scaleReadout').textContent=cyclesFor(f).toFixed(1)+' carrier cycles across the display.';
 document.querySelectorAll('#presets button').forEach(function(b){b.setAttribute('aria-pressed',String(Math.abs(Number(b.dataset.freq)-f)<1e-8));});
 document.querySelectorAll('[data-mode]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode));});
 document.querySelectorAll('[data-dir]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.dir===state.dir));});
 $('btnCW').classList.toggle('hidden',!settings.cwUnlocked);
 $('tower').classList.toggle('hidden',state.mode!=='CW');

 var analog=state.mode==='FM'||state.mode==='AM';
 $('analogControls').classList.toggle('hidden',!analog);
 $('digitalControls').classList.toggle('hidden',!isDigital());
 $('p2Controls').classList.toggle('hidden',state.mode!=='P2');
 $('depthLabel').textContent=state.mode==='AM'?'AM modulation depth':'FM deviation';
 $('depth').value=String(Math.round(state.mode==='AM'?state.am:state.fm/5*100));
 $('depthOut').textContent=state.mode==='AM'?state.am+'%':'±'+state.fm.toFixed(2)+' kHz';
 $('tone').value=String(state.tone);$('toneOut').textContent=state.tone+' Hz';
 $('speed').value=String(state.speed);$('speedOut').textContent=state.speed+'×';

 var band=lookupWithPreset(f);
 $('bandName').textContent=band.name;$('bandRange').textContent=band.range;$('bandDetail').textContent=band.detail;
 var info=MODES[state.mode],facts=[];
 $('infoTitle').textContent=info.title;$('infoTag').textContent=info.tag;$('infoText').textContent=info.text;
 $('infoNote').textContent=info.note;
 if(state.mode==='FM')facts=[['Deviation','±'+state.fm.toFixed(2)+' kHz'],['Audio tone',state.tone+' Hz'],['Carson estimate',(2*(state.fm+state.tone/1000)).toFixed(2)+' kHz']];
 if(state.mode==='AM')facts=[['Modulation depth',state.am+'%'],['Audio tone',state.tone+' Hz'],['Sideband span',(2*state.tone/1000).toFixed(2)+' kHz']];
 if(state.mode==='C4FM')facts=[['Symbol rate','4800 symbols/s'],['Data rate','9600 bps'],['Channel','12.5 kHz'],['Deviation','±0.6 / ±1.8 kHz']];
 if(state.mode==='P2'){
   facts=[['Symbol rate','6000 symbols/s'],['Total data rate','12 kbps'],['Channel','12.5 kHz'],['Per slot','6.25 kHz equivalent']];
   $('infoNote').textContent=state.dir==='out'?'Showing outbound H-DQPSK: the base station transmits both time slots, and the amplitude varies.':'Showing inbound H-CPM: this radio transmits a constant-envelope burst in slot 1. Slot 2 is blank here to show the other radio’s turn.';
 }
 if(state.mode==='CW')facts=[['Message','73'],['7','— — · · ·'],['3','· · · — —']];
 $('infoFacts').innerHTML=facts.map(function(a){return '<div class="stat">'+esc(a[0])+'<b>'+esc(a[1])+'</b></div>';}).join('');
 var modeName=state.mode==='P2'?(state.dir==='out'?'Phase 2 · H-DQPSK':'Phase 2 · H-CPM'):state.mode;
 $('waveMode').textContent=modeName;
 $('specChip').textContent=state.mode==='CW'?'FFT · keyed carrier':'FFT';
 $('specNote').textContent=state.mode==='CW'?'FFT of the carrier at the dashed marker. The spectrum appears when the carrier is on and disappears when it is off.':'FFT of the stylized signal. Dashed line marks the carrier. Horizontal axis: displayed cycles per screen, not actual RF bandwidth.';
 $('motionNote').textContent=motion.matches?'Animation slowed for reduced motion.':'';
 updatePlay();dirty=true;
}
function updatePlay(){
 $('btnPlay').innerHTML=playing?'&#10074;&#10074; Pause':'&#9654; Play';
 $('tickState').textContent=(playing?'Playing':'Paused')+' · '+(state.mode==='P2'?'P25 Phase 2':state.mode)+' · '+fmt(state.freq)+' MHz';
}
$('btnPlay').onclick=function(){playing=!playing;updatePlay();render(true);};
$('btnReset').onclick=function(){
 state=Object.assign({},defaults);resetData();scroll=0;carrierClock=0;cwCursor=.02;
 sync();render(true);toast('Controls reset');
};
$('btnResetAdvanced').onclick=function(){$('btnReset').click();};
$('btnResetHidden').onclick=function(){
 settings.cwUnlocked=false;save();clearMorse();
 if(state.mode==='CW')state.mode='FM';
 sync();render(true);toast('Hidden mode reset');
};
document.addEventListener('keydown',function(e){
 if(e.target===wave&&(e.code==='Space'||e.key===' '))return;
 if(e.code==='Space'&&view==='play'&&!$('dlg').open&&!/^(BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY|A)$/.test(e.target.tagName)){
   e.preventDefault();$('btnPlay').click();
 }
});

/* ---------- Hidden CW mode: key CQ (-.-. --.-) on the waveform ---------- */
var RAW_TARGET='-.-.--.-';
var DAH_MS=200, LETTER_MS=600, IDLE_MS=4000;
var keySeq='',keyDown=null,keyLast=0,keyTimer=null,holdTimer=null,flashTimer=null;
var scope=wave.parentElement, keyFlash=$('keyFlash');

function cleanMorse(seq){return seq.replace(/\//g,'');}
function showMorse(){
 var strip=$('morseStrip'), content='';
 keySeq.split('').forEach(function(c){
   content+='<i class="'+(c==='-'?'dah':c==='/'?'gap':'dit')+'"></i>';
 });
 if(keyDown){
   if(keyDown.letter)content+='<i class="gap"></i>';
   var long=performance.now()-keyDown.start>=DAH_MS;
   content+='<i class="live '+(long?'dah':'dit')+'"></i>';
 }
 strip.innerHTML='<span class="keyingLabel">Keying</span>'+content;
 strip.classList.toggle('show',keySeq.length>0||!!keyDown);
}
function clearMorse(){
 clearTimeout(keyTimer);clearTimeout(holdTimer);clearTimeout(flashTimer);
 keyTimer=null;holdTimer=null;flashTimer=null;
 keySeq='';keyDown=null;keyLast=0;showMorse();
 keyFlash.className='';
}
function unlockCW(){
 clearMorse();
 settings.cwUnlocked=true;save();
 state.mode='CW';sync();render(true);
 toast('73 — you found the CW mode.');
}
function eventClock(e){
 var now=performance.now();
 if(e&&typeof e.timeStamp==='number'&&e.timeStamp>0&&Math.abs(now-e.timeStamp)<1000)return e.timeStamp;
 return now;
}
function startKey(id,now,x,y){
 if(keyDown||view!=='play'||$('dlg').open)return;
 clearTimeout(keyTimer);
 var gap=keySeq?Math.max(0,now-keyLast):0;
 if(keySeq&&gap>=IDLE_MS){keySeq='';gap=0;}
 keyDown={id:id,start:now,letter:!!keySeq&&gap>=LETTER_MS};
 var rect=scope.getBoundingClientRect();
 keyFlash.style.left=(x==null?rect.width/2:x-rect.left)+'px';
 keyFlash.style.top=(y==null?rect.height/2:y-rect.top)+'px';
 clearTimeout(flashTimer);
 keyFlash.className='';
 void keyFlash.offsetWidth;
 keyFlash.className='active';
 showMorse();
 clearTimeout(holdTimer);
 holdTimer=setTimeout(function(){if(keyDown)showMorse();},DAH_MS);
}
function endKey(now){
 if(!keyDown)return;
 var d=keyDown;keyDown=null;
 clearTimeout(holdTimer);
 var symbol=Math.max(0,now-d.start)>=DAH_MS?'-':'.';
 var next=keySeq+(keySeq&&d.letter?'/':'')+symbol;
 var clean=cleanMorse(next);
 // The CQ symbol sequence is distinctive, so allow an inexact pause between letters.
 if(clean===RAW_TARGET||clean.slice(-RAW_TARGET.length)===RAW_TARGET){
   unlockCW();return;
 }
 // Keep every visible tap, retaining only the eight symbols needed for CQ.
 if(clean.length>RAW_TARGET.length){
   var firstSymbol=clean.length-RAW_TARGET.length,count=0;
   for(var j=0;j<next.length;j++){
     if(next.charAt(j)!=='/'){
       if(count===firstSymbol){next=next.slice(j);break;}
       count++;
     }
   }
 }
 keySeq=next;keyLast=now;showMorse();
 keyFlash.className='released';
 clearTimeout(flashTimer);
 flashTimer=setTimeout(function(){keyFlash.className='';},350);
 clearTimeout(keyTimer);
 keyTimer=setTimeout(clearMorse,IDLE_MS);
}

scope.addEventListener('pointerdown',function(e){
 if(e.pointerType==='mouse'&&e.button!==0)return;
 if(e.isPrimary===false)return;
 e.preventDefault();
 try{wave.focus({preventScroll:true});}catch(err){wave.focus();}
 if(keyDown&&keyDown.id!=='space'&&keyDown.id!==e.pointerId)endKey(eventClock(e));
 if(keyDown)return;
 startKey(e.pointerId,eventClock(e),e.clientX,e.clientY);
 try{scope.setPointerCapture(e.pointerId);}catch(err){}
});
window.addEventListener('pointerup',function(e){
 if(keyDown&&keyDown.id!=='space'&&e.pointerId===keyDown.id)endKey(eventClock(e));
});
window.addEventListener('pointercancel',function(e){
 // Preserve the sequence if the browser interrupts a long press.
 if(keyDown&&keyDown.id!=='space'&&e.pointerId===keyDown.id)endKey(eventClock(e));
});
scope.addEventListener('lostpointercapture',function(e){
 if(keyDown&&keyDown.id!=='space'&&e.pointerId===keyDown.id)endKey(eventClock(e));
});
['contextmenu','selectstart','dragstart'].forEach(function(type){
 scope.addEventListener(type,function(e){e.preventDefault();});
});
function isSpace(e){return e.code==='Space'||e.key===' ';}
wave.addEventListener('keydown',function(e){
 if(!isSpace(e)||e.ctrlKey||e.metaKey||e.altKey)return;
 e.preventDefault();e.stopPropagation();
 if(e.repeat||keyDown)return;
 startKey('space',eventClock(e),null,null);
});
window.addEventListener('keyup',function(e){
 if(isSpace(e)&&keyDown&&keyDown.id==='space'){
   e.preventDefault();endKey(eventClock(e));
 }
});
wave.addEventListener('keyup',function(e){if(isSpace(e))e.preventDefault();});
wave.addEventListener('blur',function(){
 if(keyDown&&keyDown.id==='space')endKey(performance.now());
});
window.addEventListener('blur',function(){if(keyDown)endKey(performance.now());});

/* ---------- Animation and sizing ---------- */
function advance(dt){
 var factor=state.speed*(motion.matches ? .25 : 1);
 var delta=Math.max(0,dt)*scrollSpeed(state.freq)*factor;
 scroll+=delta;
 carrierClock=(carrierClock+delta*cyclesFor(state.freq))%1;
 if(state.mode==='CW'){
   cwCursor=(cwCursor+Math.max(0,dt)*.16*factor)%1;
 }
}
var lastFrame=null;
function frame(now){
 var dt=lastFrame===null?0:Math.min(.1,(now-lastFrame)/1000);
 lastFrame=now;
 if(view==='play'&&!document.hidden){
   if(playing){advance(dt);render(false);}
   else if(dirty)render(true);
 }
 requestAnimationFrame(frame);
}
function changedMotion(){sync();render(true);}
if(motion.addEventListener)motion.addEventListener('change',changedMotion);
else if(motion.addListener)motion.addListener(changedMotion);

function onResize(){if(view==='play')render(true);}
if(window.ResizeObserver){
 var ro=new ResizeObserver(onResize);ro.observe(wave);ro.observe(spectrum);
}
window.addEventListener('resize',onResize);
function watchDpr(){
 var mq=window.matchMedia('(resolution: '+(window.devicePixelRatio||1)+'dppx)');
 function handler(){onResize();watchDpr();}
 if(mq.addEventListener)mq.addEventListener('change',handler,{once:true});
}
watchDpr();

/* Arrange the shared cards into two independent desktop columns. */
(function arrange(){
 var layout=document.querySelector('.layout');
 var left=document.createElement('div'),right=document.createElement('div');
 left.className='column';right.className='column';
 ['.area-controls','.area-mod','.area-band'].forEach(function(s){left.appendChild(layout.querySelector(s));});
 ['.area-wave','.area-spec','.area-info'].forEach(function(s){right.appendChild(layout.querySelector(s));});
 layout.appendChild(left);layout.appendChild(right);
})();

$('bandTable').innerHTML='<thead><tr><th>Frequency (MHz)</th><th>Typical use</th></tr></thead><tbody>'+
 BANDS.map(function(b){return '<tr><td>'+b.lo+'–'+b.hi+'</td><td>'+esc(b.name)+'</td></tr>';}).join('')+
 '</tbody><tr><td colspan="2">NOAA Weather Radio: '+NOAA.map(function(f){return f.toFixed(3);}).join(', ')+' MHz</td></tr>';
document.querySelectorAll('.appver').forEach(function(e){e.textContent=APP_VERSION;});
applyTheme();sync();render(true);
requestAnimationFrame(frame);

/* Read-only inspection and deterministic sampling for browser tests. */
window.RadioPlayground={
 snapshot:function(){return {state:Object.assign({},state),playing:playing,scroll:scroll,carrierClock:carrierClock,cwCursor:cwCursor,morse:keySeq,unlocked:!!settings.cwUnlocked,cwKey:cwAt(cwCursor)};},
 waveform:function(){return Array.from(waveData);},
 spectrum:function(){return Array.from(specBins);},
 lookup:lookup,
 refresh:function(){render(true);}
};
})();

