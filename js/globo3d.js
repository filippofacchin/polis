// Globo in WebGL2: Paesi in rilievo, mare lucido, ombre vere e anelli di carta sullo sfondo.
// Le coordinate "vista" hanno x a destra, y in alto, z verso chi guarda; il raggio della Terra è 1.
window.Globo3D=(()=>{
const RAD=Math.PI/180,SHADOW=1536;
const VIEW=`
uniform vec4 uC;   // sin/cos longitudine, sin/cos latitudine del centro
uniform vec4 uCam; // perno, distanza, cos e sin dell'inclinazione
uniform vec4 uP;   // scala x, scala y, centro x, centro y (in clip)
vec3 turn(vec3 p){p=vec3(p.x*uC.y-p.z*uC.x,p.y,p.x*uC.x+p.z*uC.y);return vec3(p.x,p.y*uC.w-p.z*uC.z,p.y*uC.z+p.z*uC.w);}
vec3 tip(vec3 q){return vec3(q.x,q.y*uCam.z+q.z*uCam.w,-q.y*uCam.w+q.z*uCam.z);}
vec3 globe(vec2 ll){return vec3(cos(ll.y)*sin(ll.x),sin(ll.y),cos(ll.y)*cos(ll.x));}
vec4 clip(vec3 v){float w=uCam.y-v.z,n=max(.04,uCam.y-1.4),f=uCam.y+2.4;return vec4(uP.z*w+v.x*uCam.y*uP.x,uP.w*w+v.y*uCam.y*uP.y,(w*(f+n)-2.*f*n)/(f-n),w);}
`;
const LIGHT=`
uniform mat3 uL;   // assi della luce (ultima colonna: direzione)
uniform float uE;  // ampiezza dell'ombra
`;
const LAND_VS=`
layout(location=0) in vec2 aLL;layout(location=1) in vec2 aN;layout(location=2) in vec2 aI;
uniform sampler2D uTab;uniform float uLift;
${VIEW}${LIGHT}
out vec3 vV,vN,vCol,vS;out float vT,vWall,vLit;flat out float vId;
void main(){
 vec4 c=texelFetch(uTab,ivec2(int(aI.x),0),0),e=texelFetch(uTab,ivec2(int(aI.x),1),0);
 vec3 g=globe(aLL),east=vec3(cos(aLL.x),0.,-sin(aLL.x)),north=cross(g,east);
 // oltre l'orizzonte i rilievi si abbassano, così il bordo del globo resta pulito
 float h=c.a*.16*aI.y*smoothstep(-.10,.30,turn(g).z)+uLift;
 vec3 v=tip(turn(g*(1.+h))-vec3(0.,0.,uCam.x));
 vWall=dot(aN,aN)>.1?1.:0.;
 vN=tip(turn(vWall>.5?normalize(east*aN.x+north*aN.y):g));
 vV=v;vCol=c.rgb;vT=aI.y;vId=aI.x;vLit=e.r;
 vS=vec3(dot(v,uL[0])/uE,dot(v,uL[1])/uE,dot(v,uL[2])/3.);
#ifdef DEPTH
 gl_Position=vec4(vS.xy,-vS.z,1.);
#else
 gl_Position=clip(v);
#endif
}`;
const SHADE=`
uniform sampler2DShadow uSh;uniform vec3 uBg;
float shadow(vec3 s,float bias){
 if(max(abs(s.x),abs(s.y))>.98)return 1.;
 vec3 c=vec3(s.xy*.5+.5,-s.z*.5+.5-bias);float o=0.,t=1.3/${SHADOW}.;
 for(int i=0;i<9;i++)o+=texture(uSh,c+vec3(float(i%3-1)*t,float(i/3-1)*t,0.));
 return o/9.;
}`;
const LAND_FS=`
in vec3 vV,vN,vCol,vS;in float vT,vWall,vLit;flat in float vId;out vec4 o;
${LIGHT}${SHADE}uniform vec4 uCam;
void main(){
 vec3 N=normalize(vN),L=uL[2],V=normalize(vec3(0.,0.,uCam.y)-vV),H=normalize(L+V);
 float nl=dot(N,L),d=max(nl,0.),s=mix(1.,shadow(vS,.0022),smoothstep(-.02,.12,nl));
 float f=pow(1.-max(dot(N,V),0.),3.);
 vec3 c=vCol*mix(vec3(.50,.44,.60),vec3(1.10,1.08,1.04),smoothstep(0.,.85,d)*s);
 if(vWall>.5){c=vCol*mix(vec3(.30,.24,.40),vec3(.74,.70,.72),d*s);c+=vCol*.35*smoothstep(.86,1.,vT);}
 else c+=(pow(max(dot(N,H),0.),70.)*.42*s+f*.28)*mix(vec3(.35),vec3(1.),vLit);
 c=mix(c,uBg,f*.18);
 o=vec4(c,1.);
}`;
const PICK_FS='in vec3 vV,vN,vCol,vS;in float vT,vWall,vLit;flat in float vId;out vec4 o;void main(){o=vec4((vId+1.)/255.,vLit,0.,1.);}';
const VOID_FS='void main(){}';
const LINE_FS='in vec3 vV,vN,vCol,vS;in float vT,vWall,vLit;flat in float vId;out vec4 o;void main(){o=vec4(vCol*.28,1.);}';
const SEA_VS=`layout(location=0) in vec2 aLL;${VIEW}${LIGHT}
out vec3 vV,vN,vS;out vec2 vLL;
void main(){vec3 g=globe(aLL),v=tip(turn(g)-vec3(0.,0.,uCam.x));vN=tip(turn(g));vV=v;vLL=aLL;vS=vec3(dot(v,uL[0])/uE,dot(v,uL[1])/uE,dot(v,uL[2])/3.);gl_Position=clip(v);}`;
const SEA_FS=`
in vec3 vV,vN,vS;in vec2 vLL;out vec4 o;
${LIGHT}${SHADE}uniform vec4 uCam;uniform float uT,uFlat;
float n2(vec2 p){return sin(p.x*1.7+sin(p.y*1.3+uT*.5))*sin(p.y*1.9-sin(p.x*1.1-uT*.4));}
void main(){
 if(uFlat>.5){o=vec4(0.,0.,0.,1.);return;}
 vec3 N=normalize(vN),L=uL[2],V=normalize(vec3(0.,0.,uCam.y)-vV);
 vec2 w=vLL*vec2(26.,30.);
 vec3 M=normalize(N+.008*vec3(n2(w)+.5*n2(w*2.3),n2(w.yx+4.)+.5*n2(w.yx*2.1),0.)*cos(vLL.y));
 float d=max(dot(N,L),0.),s=mix(1.,shadow(vS,.003),smoothstep(0.,.1,dot(N,L))),f=pow(1.-max(dot(N,V),0.),2.6);
 vec3 c=mix(vec3(.030,.024,.070),vec3(.105,.095,.200),d);
 c*=mix(.38,1.,s);
 float h=max(dot(M,normalize(L+V)),0.);
 c+=s*(pow(h,150.)*.8+pow(h,22.)*.17)*vec3(.92,.95,1.);
 vec2 g=vLL*${(18/Math.PI).toFixed(6)},a=abs(fract(g-.5)-.5)/fwidth(g);
 c+=.085*(1.-min(min(a.x+step(1.45,abs(vLL.y))*9.,a.y),1.));
 c=mix(c,uBg*1.05,pow(f,1.7)*.5);
 o=vec4(c,1.);
}`;
// sfondo: anelli come fogli di carta sovrapposti, con ombra e bordo illuminato
const BACK_FS=`
uniform vec2 uRes;uniform vec3 uO;uniform vec3 uBase,uRing[4];uniform float uT,uDpr,uBig,uR;uniform vec2 uPar;uniform vec4 uHalo;out vec4 o;
${GLK.WAVE}
float edge(int i,vec2 p){float f=float(i),r=uBig-(uBig-uR*1.13)*f/7.,th=atan(p.y,p.x)-uT*(i%2==1?-.036:.036)-f*.28,a=r*(.05+.012*(8.-f));
 return r+a*.6*sin(th*5.+uT*.05+f)+a*.5*sin(th*3.-uT*.06+f*.7)-length(p);}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr-uO.xy;
 vec3 c=uBase;vec2 l=normalize(vec2(-.6,-.8));
 for(int i=0;i<8;i++){
  vec2 q=p-uPar*float(i+1);
  float d=edge(i,q),s=edge(i,q+l*16.);
  c*=1.-.34*smoothstep(-30.,8.,s)*step(d,0.);
  vec3 k=uRing[i%4];k*=1.+.05*dot(normalize(q+1e-3),l);
  k+=smoothstep(4.5,0.,d)*.22*dot(normalize(q+1e-3),l);
  c=mix(c,k,smoothstep(-.6,.6,d));
 }
 // ombra del globo sulla carta e alone d'aria
 float g=length(p-uHalo.xy+l*uHalo.z*.13)-uHalo.z;
 c*=1.-.5*smoothstep(uHalo.z*.30,-uHalo.z*.06,g);
 float a=length(p-uHalo.xy)-uHalo.z;
 c=mix(c,vec3(1.),.55*exp(-max(a,0.)/(uHalo.z*.045)));
 o=vec4(c,1.);
}`;
const PIN_VS=`layout(location=0) in vec4 aP;${VIEW}uniform float uDpr;out float vK;out float vSel;
void main(){vec3 v=tip(turn(globe(aP.xy)*aP.z)-vec3(0.,0.,uCam.x));gl_Position=clip(v);float s=abs(aP.w);vK=s>6.?1.:0.;vSel=aP.w<0.?1.:0.;gl_PointSize=s*uDpr;}`;
const PIN_FS=`in float vK,vSel;out vec4 o;
void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;
 if(vK<.5){o=vec4(vec3(.92-.4*p.x*.5-.2),1.);return;}
 vec3 N=vec3(p.x,-p.y,sqrt(1.-r)),L=normalize(vec3(-.5,.65,.6));vec3 b=vSel>.5?vec3(1.,.36,.66):vec3(1.);
 vec3 c=b*(.5+.6*max(dot(N,L),0.))+pow(max(dot(N,normalize(L+vec3(0.,0.,1.))),0.),40.)*.6;
 o=vec4(mix(c,vec3(.05),smoothstep(.80,.9,r)),1.);}`;

/* ---- geometria: contorni -> facce superiori, pareti, linee ---- */
function rings(f){
 const out=[];let cur=null;
 const proj=Geo.geoEquirectangular().scale(1).translate([0,0]).precision(0);
 Geo.geoPath(proj,{moveTo(x,y){cur=[[x,-y]];out.push(cur)},lineTo(x,y){const l=cur[cur.length-1];if(Math.hypot(l[0]-x,l[1]+y)>1e-6)cur.push([x,-y])},closePath(){const a=cur[0],b=cur[cur.length-1];if(cur.length>1&&Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6)cur.pop()},arc(){}})(f);
 return out.filter(r=>r.length>2);
}
const area=r=>{let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][0]-r[i][0])*(r[j][1]+r[i][1]);return a/2};
const inside=(p,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if((r[i][1]>p[1])!==(r[j][1]>p[1])&&p[0]<(r[j][0]-r[i][0])*(p[1]-r[i][1])/(r[j][1]-r[i][1])+r[i][0])c=!c;return c};
function mesh(shapes){
 const tri=[],wall=[],line=[],MAX=6*RAD;
 // la distanza conta quanto è curva la superficie: verso i poli i gradi di longitudine sono corti
 const len=(a,b)=>Math.hypot((a[0]-b[0])*Math.max(.25,Math.cos((a[1]+b[1])/2)),a[1]-b[1]);
 const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 shapes.forEach((f,id)=>{
  const put=p=>tri.push(p[0],p[1],0,0,id,1);
  const cut=(a,b,c,n)=>{
   const x=len(a,b),y=len(b,c),z=len(c,a),m=Math.max(x,y,z);
   if(m<MAX||n>9){put(a);put(b);put(c);return}
   if(m===x){const q=mid(a,b);cut(a,q,c,n+1);cut(q,b,c,n+1)}else if(m===y){const q=mid(b,c);cut(a,b,q,n+1);cut(a,q,c,n+1)}else{const q=mid(c,a);cut(a,b,q,n+1);cut(q,b,c,n+1)}
  };
  const all=rings(f).map(r=>({r,a:area(r)})).sort((a,b)=>Math.abs(b.a)-Math.abs(a.a)),polys=[];
  all.forEach(o=>{const host=polys.find(p=>Math.sign(p.a)!==Math.sign(o.a)&&inside(o.r[0],p.r));if(host)host.h.push(o);else polys.push({...o,h:[]})});
  polys.forEach(p=>{
   const flat=[],holes=[];p.r.forEach(q=>flat.push(...q));p.h.forEach(h=>{holes.push(flat.length/2);h.r.forEach(q=>flat.push(...q))});
   const ix=Geo.earcut(flat,holes);for(let i=0;i<ix.length;i+=3){const v=j=>[flat[ix[i+j]*2],flat[ix[i+j]*2+1]];cut(v(0),v(1),v(2),0)}
   [p,...p.h].forEach((o,k)=>{
    const sign=(o.a>0?1:-1)*(k?-1:1);
    o.r.forEach((a,i)=>{
     const b=o.r[(i+1)%o.r.length];
     if(Math.abs(Math.abs(a[0])-Math.PI)<1e-4&&Math.abs(a[0]-b[0])<1e-4||Math.abs(a[1])>1.5&&Math.abs(b[1])>1.5)return; // taglio dell'antimeridiano: nessuna parete
     const go=(a,b,n)=>{
      if(len(a,b)>MAX&&n<9){const q=mid(a,b);go(a,q,n+1);go(q,b,n+1);return}
      const cs=Math.cos((a[1]+b[1])/2);let nx=(b[1]-a[1]),ny=-(b[0]-a[0])*cs;const l=Math.hypot(nx,ny)||1;nx*=sign/l;ny*=sign/l;
      [[a,0],[b,0],[b,1],[a,0],[b,1],[a,1]].forEach(([p,t])=>wall.push(p[0],p[1],nx,ny,id,t));
      line.push(a[0],a[1],0,0,id,1,b[0],b[1],0,0,id,1);
     };go(a,b,0);
    });
   });
  });
 });
 return {tri,wall,line};
}
function sphere(){const o=[],A=96,B=48;for(let i=0;i<A;i++)for(let j=0;j<B;j++){const x=k=>k/A*2*Math.PI-Math.PI,y=k=>k/B*Math.PI-Math.PI/2;o.push(x(i),y(j),x(i+1),y(j),x(i+1),y(j+1),x(i),y(j),x(i+1),y(j+1),x(i),y(j+1))}return o}

function make(cv,shapes){
 const gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
 if(!gl)return null;
 const data=mesh(shapes),geo=new Float32Array([].concat(data.tri,data.wall,data.line)),nT=data.tri.length/6,nW=data.wall.length/6,nL=data.line.length/6,sea=new Float32Array(sphere());
 const N=shapes.length,tab=new Uint8Array(N*2*4),hgt=new Float32Array(N),col=new Float32Array(N*3);
 let r={};
 function init(){
  r={};
  r.land=GLK.program(gl,LAND_VS,LAND_FS);r.depth=GLK.program(gl,'#define DEPTH\n'+LAND_VS,VOID_FS);r.pick=GLK.program(gl,LAND_VS,PICK_FS);r.line=GLK.program(gl,LAND_VS,LINE_FS);
  r.sea=GLK.program(gl,SEA_VS,SEA_FS);r.back=GLK.program(gl,GLK.QUAD,BACK_FS);r.pin=GLK.program(gl,PIN_VS,PIN_FS);
  const vao=(arr,attrs,stride,use)=>{const v=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(v);gl.bindBuffer(gl.ARRAY_BUFFER,b);if(arr)gl.bufferData(gl.ARRAY_BUFFER,arr,use||gl.STATIC_DRAW);attrs.forEach(([n,o],i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,o*4)});return {v,b}};
  r.gLand=vao(geo,[[2,0],[2,2],[2,4]],6);r.gSea=vao(sea,[[2,0]],2);r.gPin=vao(null,[[4,0]],4);r.gNone=gl.createVertexArray();
  gl.bindVertexArray(null);
  r.tab=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,r.tab);[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST));
  r.sh=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,r.sh);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,SHADOW,SHADOW);
  [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_2D,k,v));
  r.fsh=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,r.fsh);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,r.sh,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  r.fpk=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,r.fpk);
  const c=gl.createRenderbuffer(),z=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,c);gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,37,37);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,c);
  gl.bindRenderbuffer(gl.RENDERBUFFER,z);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,37,37);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 init();
 let lost=false;
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
 cv.addEventListener('webglcontextrestored',()=>{lost=false;init()});

 const L=[-.52,.62,.59],ln=Math.hypot(...L);L.forEach((v,i)=>L[i]=v/ln);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)};
 const U=unit(cross([0,1,0],L)),W=cross(L,U),axes=new Float32Array([...U,...W,...L]);
 // più ci si avvicina, più la camera si abbassa verso l'orizzonte
 function camera(G){
  const s=Math.max(0,Math.min(1,Math.log(G.k/1.1)/Math.log(4.2/1.1))),e=s*s*(3-2*s),t=e*36*RAD,D=3.6+(1.25-3.6)*e,lo=-G.lam*RAD,la=-G.phi*RAD;
  return {C:[Math.sin(lo),Math.cos(lo),Math.sin(la),Math.cos(la)],cam:[e,D,Math.cos(t),Math.sin(t)],s:G.r*G.k*.955};
 }
 function toView(m,ll,h=1){const x=ll[0]*RAD,y=ll[1]*RAD,p=[Math.cos(y)*Math.sin(x),Math.sin(y),Math.cos(y)*Math.cos(x)].map(v=>v*h);return tip(m,turn(m,p))}
 const turn=({C},p)=>{const x=p[0]*C[1]-p[2]*C[0],z=p[0]*C[0]+p[2]*C[1];return [x,p[1]*C[3]-z*C[2],p[1]*C[2]+z*C[3]]};
 const tip=({cam},q)=>{const z=q[2]-cam[0];return [q[0],q[1]*cam[2]+z*cam[3],-q[1]*cam[3]+z*cam[2]]};
 const toScreen=(G,m,v)=>{const w=m.cam[1]-v[2];return [G.cx+v[0]*m.cam[1]*m.s/w,G.cy-v[1]*m.cam[1]*m.s/w]};
 function view(p,G,m){
  gl.useProgram(p.p);const u=p.u;gl.uniform4fv(u.uC,m.C);gl.uniform4fv(u.uCam,m.cam);gl.uniform4f(u.uP,2*m.s/G.w,2*m.s/G.h,G.cx/G.w*2-1,1-G.cy/G.h*2);
  if(u.uL)gl.uniformMatrix3fv(u.uL,false,axes);if(u.uE)gl.uniform1f(u.uE,m.E);if(u.uTab)gl.uniform1i(u.uTab,0);if(u.uSh)gl.uniform1i(u.uSh,1);if(u.uLift)gl.uniform1f(u.uLift,0);if(u.uBg&&m.bg)gl.uniform3fv(u.uBg,m.bg);
 }
 const land=()=>{gl.bindVertexArray(r.gLand.v);gl.drawArrays(gl.TRIANGLES,0,nT+nW)};
 // colori e altezze scivolano verso il nuovo valore: i Paesi salgono e scendono
 let first=true;
 function table(state,dt){
  let moving=false;const a=first?1:1-Math.exp(-dt/130);
  for(let i=0;i<N;i++){const t=state(i);
   const dh=t.h-hgt[i];hgt[i]+=dh*a;if(Math.abs(dh)>.0006)moving=true;
   for(let j=0;j<3;j++){col[i*3+j]+=(t.c[j]-col[i*3+j])*a;tab[i*4+j]=Math.round(col[i*3+j])}
   tab[i*4+3]=Math.round(Math.min(1,hgt[i]/.16)*255);tab[(N+i)*4]=t.lit?255:0;
  }
  first=false;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,r.tab);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,N,2,0,gl.RGBA,gl.UNSIGNED_BYTE,tab);
  return moving;
 }
 function draw(G,look,state,pins,t,dt){
  if(lost)return false;
  const m=camera(G),moving=table(state,dt),f=c=>c.map(v=>v/255);m.bg=f(look.bg);m.E=Math.max(.3,Math.min(1.25,2.3/G.k));
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,r.fsh);gl.viewport(0,0,SHADOW,SHADOW);gl.clear(gl.DEPTH_BUFFER_BIT);view(r.depth,G,m);land();
  gl.bindTexture(gl.TEXTURE_2D,r.sh);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  // sfondo
  gl.disable(gl.DEPTH_TEST);gl.useProgram(r.back.p);let u=r.back.u;
  const c=tip(m,[0,0,0]),dc=Math.hypot(c[0],c[1],m.cam[1]-c[2]),hc=toScreen(G,m,c),hr=m.cam[1]*m.s/Math.sqrt(Math.max(.05,dc*dc-1));
  gl.uniform2f(u.uRes,G.w,G.h);gl.uniform1f(u.uDpr,cv.height/G.h);gl.uniform3f(u.uO,G.cx,G.cy,0);gl.uniform3fv(u.uBase,m.bg);gl.uniform3fv(u.uRing,[].concat(...look.r.map(f)));gl.uniform1f(u.uT,t);
  gl.uniform1f(u.uBig,Math.hypot(G.w,G.h)*.86);gl.uniform1f(u.uR,G.r);gl.uniform2f(u.uPar,Math.sin(t*.5)*1.1+(G.vx||0)*2.4,Math.cos(t*.4)*.9+(G.vy||0)*2.4);gl.uniform4f(u.uHalo,hc[0]-G.cx,hc[1]-G.cy,hr,0);
  gl.bindVertexArray(r.gNone);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
  // mare, terre, confini
  view(r.sea,G,m);gl.uniform1f(r.sea.u.uT,t);gl.uniform1f(r.sea.u.uFlat,0);gl.bindVertexArray(r.gSea.v);gl.drawArrays(gl.TRIANGLES,0,sea.length/2);
  view(r.land,G,m);land();
  view(r.line,G,m);gl.uniform1f(r.line.u.uLift,.0006);gl.bindVertexArray(r.gLand.v);gl.drawArrays(gl.LINES,nT+nW,nL);
  if(pins.length){
   const a=[];pins.forEach(p=>{const x=p.ll[0]*RAD,y=p.ll[1]*RAD,b=1+p.base,q=p.sel?.05:.034;for(let j=0;j<14;j++)a.push(x,y,b+q*j/14,3);a.push(x,y,b+q,p.sel?-26:18)});
   view(r.pin,G,m);gl.uniform1f(r.pin.u.uDpr,cv.height/G.h);gl.bindVertexArray(r.gPin.v);gl.bindBuffer(gl.ARRAY_BUFFER,r.gPin.b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.DYNAMIC_DRAW);gl.drawArrays(gl.POINTS,0,a.length/4);
  }
  gl.bindVertexArray(null);
  return moving;
 }
 // chi c'è sotto il dito: si ridisegnano 37x37 punti con il numero del Paese al posto del colore
 function pick(G,x,y){
  if(lost)return null;
  const m=camera(G),S=37,px=new Uint8Array(S*S*4);m.E=1;
  gl.bindFramebuffer(gl.FRAMEBUFFER,r.fpk);gl.viewport(Math.round(18-x),Math.round(18-(G.h-y)),Math.round(G.w),Math.round(G.h));
  gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,r.sh);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,r.tab);
  view(r.sea,G,m);gl.uniform1f(r.sea.u.uFlat,1);gl.bindVertexArray(r.gSea.v);gl.drawArrays(gl.TRIANGLES,0,sea.length/2);
  view(r.pick,G,m);land();
  gl.readPixels(0,0,S,S,gl.RGBA,gl.UNSIGNED_BYTE,px);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);
  const at=(i,j)=>{const o=(j*S+i)*4;return {id:px[o]-1,lit:px[o+1]>127,on:px[o+3]>0}},c=at(18,18);
  if(c.id>=0&&c.lit)return {id:c.id,on:true};
  let best=null,bd=c.id>=0?8:16;for(let j=0;j<S;j++)for(let i=0;i<S;i++){const q=at(i,j),d=Math.hypot(i-18,j-18);if(q.lit&&q.id>=0&&d<bd){bd=d;best=q.id}}
  return {id:best!=null?best:c.id>=0?c.id:null,on:c.on};
 }
 const seen=(G,ll,h=1.03)=>{const m=camera(G),v=toView(m,ll,h),n=toView(m,ll,h+.01).map((a,i)=>a-v[i]);return n[0]*-v[0]+n[1]*-v[1]+n[2]*(m.cam[1]-v[2])>0?toScreen(G,m,v):null};
 // quanti pixel si sposta la superficie al centro per ogni radiante
 const pace=G=>{const m=camera(G);return m.s*m.cam[1]/(m.cam[1]-(1-m.cam[0]))};
 return {draw,pick,seen,pace,stats:{tri:nT/3,wall:nW/3}};
}
return {make};
})();
