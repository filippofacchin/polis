// Scena del feed in WebGL2: foto ritagliata in una sagoma che si inclina, scia di movimento.
// Un solo contesto disegna tutte le notizie visibili; ogni notizia ha una sua tela 2D.
window.Scena=(()=>{
const FS=`
uniform vec2 uRes,uOrg;uniform float uDpr;uniform vec2 uO;uniform float uS;uniform vec3 uCol[4];uniform vec2 uTilt,uV;uniform int uKind;uniform sampler2D uTex;uniform float uHas,uIn;
out vec4 o;
float box(vec2 q,vec2 h,float r){vec2 a=abs(q)-h+r;return r-length(max(a,0.))-min(max(a.x,a.y),0.);}
// sagoma della foto, in frazioni del lato: positivo = dentro. Cerchio, arco, tempio, quadrato
float form(vec2 q){
 if(uKind==0)return .48-length(q);
 if(uKind==1)return q.y<-.02?.45-length(q+vec2(0.,.02)):min(.45-abs(q.x),q.y>.42?.06-length(max(vec2(abs(q.x)-.39,q.y-.42),0.)):.48-q.y);
 if(uKind==2){float x=abs(q.x),roof=min(-(x*.597-(q.y+.47)*.802),-.13-q.y+.02);return max(roof,box(q-vec2(0.,.165),vec2(.41,.305),.05));}
 return box(q,vec2(.46),.13);
}
vec3 scene(vec2 p){
 vec3 c=uCol[0];
 // due sagome piatte dietro alla foto, della stessa famiglia di colore
 float S=uS*mix(.86,1.,uIn);
 c=mix(c,mix(uCol[0],uCol[1],.45),smoothstep(-.7,.7,form((p-uTilt*8.)/(S*1.42))*S*1.42));
 c=mix(c,uCol[1],smoothstep(-.7,.7,form((p-uTilt*16.)/(S*1.19))*S*1.19));
 vec2 q=p-uTilt*28.;q/=1.-dot(q,uTilt)/S*1.05;q/=vec2(1.-.35*uTilt.x*uTilt.x,1.-.35*uTilt.y*uTilt.y);
 vec2 ex=vec2(.5,1.)-uTilt*3.;
 float side=-9.;for(int j=1;j<=6;j++)side=max(side,form((q-ex*float(j)*1.3)/S)*S);
 c=mix(c,uCol[3],smoothstep(-.7,.7,side));
 vec3 f=mix(uCol[3],texture(uTex,q/S/1.06-uTilt*.04+.5).rgb,uHas);
 return mix(c,f,smoothstep(-.7,.7,form(q/S)*S));
}
float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
 vec2 p=vec2(gl_FragCoord.x-uOrg.x,uRes.y*uDpr-(gl_FragCoord.y-uOrg.y))/uDpr-uO;
 float v=length(uV);
 if(v<1.5){o=vec4(scene(p),1.);return;}
 // otturatore aperto lungo la direzione del movimento
 vec3 c=vec3(0.),w=vec3(0.);float h=hash(gl_FragCoord.xy);
 for(int i=0;i<12;i++){
  float t=(float(i)+h)/12.,g=1.-.55*abs(t*2.-1.);
  vec3 k=vec3(g);
  c+=k*scene(p+uV*(t-.5));w+=k;
 }
 o=vec4(c/w,1.);
}`;
function make(){
 const cv=document.createElement('canvas');cv.width=cv.height=4;
 const gl=cv.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
 if(!gl)return null;
 let prog,vao,lost=false,gen=0;
 const init=()=>{prog=GLK.program(gl,GLK.QUAD,FS);vao=gl.createVertexArray();gen++};init();
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
 cv.addEventListener('webglcontextrestored',()=>{lost=false;init()});
 // foto e disegni diventano texture solo quando servono; se ne tengono poche in memoria
 const live=[];
 function texture(s){
  if(s.tex&&s.gen===gen)return s.tex;
  if(!s.img||!s.img.complete||!s.img.naturalWidth)return null;
  // copia quadrata a 1024: basta per lo schermo e pesa poco
  const c=document.createElement('canvas'),w=s.img.naturalWidth,h=s.img.naturalHeight,m=Math.min(w,h);c.width=c.height=768;c.getContext('2d').drawImage(s.img,(w-m)/2,(h-m)/2,m,m,0,0,768,768);
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
  [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_2D,k,v));
  s.tex=t;s.gen=gen;live.push(s);if(live.length>6){const o=live.shift();gl.deleteTexture(o.tex);o.tex=null}
  return t;
 }
 function draw(s,o){
  if(lost)return false;
  const W=Math.round(s.w*o.dpr),H=Math.round(s.h*o.dpr);if(!W||!H)return false;
  if(cv.width<W||cv.height<H){cv.width=Math.max(cv.width,W);cv.height=Math.max(cv.height,H)}
  if(s.cv.width!==W||s.cv.height!==H){s.cv.width=W;s.cv.height=H}
  gl.activeTexture(gl.TEXTURE0);const t=texture(s);gl.bindTexture(gl.TEXTURE_2D,t);
  gl.viewport(0,cv.height-H,W,H);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,cv.height-H,W,H);
  gl.useProgram(prog.p);const u=prog.u;
  gl.uniform2f(u.uRes,s.w,H/o.dpr);gl.uniform2f(u.uOrg,0,cv.height-H);gl.uniform1f(u.uDpr,o.dpr);gl.uniform2f(u.uO,s.cx,s.cy);gl.uniform1f(u.uS,s.size);
  gl.uniform3fv(u.uCol,s.col);gl.uniform2f(u.uTilt,o.tx,o.ty);gl.uniform2f(u.uV,o.vx||0,o.vy);gl.uniform1i(u.uKind,s.kind);gl.uniform1i(u.uTex,0);gl.uniform1f(u.uHas,t?1:0);gl.uniform1f(u.uIn,o.in);
  gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,3);
  s.cx2=s.cx2||s.cv.getContext('2d',{alpha:false});s.cx2.drawImage(cv,0,0,W,H,0,0,W,H);
  return !!t;
 }
 return {draw};
}
return {make};
})();
