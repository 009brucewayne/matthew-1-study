/* The scarlet thread: a 3D map of the biblical world behind the study.
   Night terrain: real elevation (AWS terrain tiles from SRTM and ETOPO1) and Natural Earth II colour, baked into data URIs inside mapdata.js (no network, works from a file). See LICENSE-data.txt.
   Map shapes and modern borders: Natural Earth (public domain), see LICENSE-Natural-Earth.txt.
   Extra calls: JOURNEY.setBorders(on), JOURNEY.bordersOn().
   The page calls: JOURNEY.setScene(sc), JOURNEY.render(renderer, now), JOURNEY.resize(), JOURNEY.pointer(x, y), JOURNEY.busy(). */
(function(){
'use strict';
const T=window.THREE, DATA=window.MAPDATA;
const J={ok:false}; window.JOURNEY=J;
if(!T||!DATA||!DATA.land) return;

const PHQ=matchMedia('(max-width:700px), (max-height:500px) and (max-width:1000px)');
const PH=PHQ.matches;
const root=document.documentElement;
const RAD=Math.PI/180, COS=Math.cos(32*RAD);
const X=lon=>(lon-39)*COS, Z=lat=>-(lat-32);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const sstep=(a,b,v)=>{ const t=clamp((v-a)/(b-a),0,1); return t*t*(3-2*t); };
/* ---------- terrain height (same data the screen mesh uses, as a small grid so the thread and labels can sit on the ground) ---------- */
const TR=window.MAPTERRAIN, EXAG=5; let HG=null;
if(TR&&TR.grid){ const g=atob(TR.grid); HG=new Uint8Array(g.length); for(let i=0;i<g.length;i++) HG[i]=g.charCodeAt(i); }
const HSC=TR?TR.hm/111000*EXAG:0; // world height of a full-scale (3000 m) pixel
function hAt(lon,lat){ if(!HG) return 0; const b=TR.box; const fx=clamp((lon-b[0])/(b[1]-b[0])*TR.gw-.5,0,TR.gw-1.001), fy=clamp((b[3]-lat)/(b[3]-b[2])*TR.gh-.5,0,TR.gh-1.001);
  const x=Math.floor(fx), y=Math.floor(fy), tx=fx-x, ty=fy-y, W=TR.gw, i=y*W+x;
  return ((HG[i]*(1-tx)+HG[i+1]*tx)*(1-ty)+(HG[i+W]*(1-tx)+HG[i+W+1]*tx)*ty)/255*HSC; }
const hAtXZ=(x,z)=>hAt(x/COS+39,32-z);

/* ---------- places ---------- */
const PLACES={
  ur:{n:'Ur',ll:[46.10,30.96],sub:'Abraham’s hometown. God called him out of Ur, and Matthew’s tree begins with him.',side:'a',maxD:16},
  haran:{n:'Haran',ll:[39.03,36.87],sub:'The Lord tells Abraham, seventy-five, to go to a land he does not know. He goes.',side:'a',maxD:16},
  hebron:{n:'Hebron',ll:[35.10,31.53],sub:'Tamar’s twins are born, and a scarlet thread is tied on Zerah’s hand (Genesis 38:28).',side:'b',maxD:5},
  egypt:{n:'Egypt',ll:[31.25,30.05],sub:'Jacob’s family goes down in a famine and grows into a people.',side:'a',maxD:16},
  sinai:{n:'Mount Sinai',ll:[33.98,28.54],sub:'God gives Moses the Law and makes Israel his own people.',side:'a',maxD:16},
  jericho:{n:'Jericho',ll:[35.44,31.86],sub:'Rahab hides Israel’s spies and ties a scarlet cord in her window (Joshua 2:18).',side:'r',maxD:5},
  moab:{n:'Moab',ll:[35.80,31.50],sub:'Ruth leaves Moab to stay with Naomi, and becomes David’s great-grandmother.',side:'r',maxD:5},
  bethlehem:{n:'Bethlehem',ll:[35.203,31.705],sub:'Boaz marries Ruth here. Centuries later Jesus is born in the same town.',side:'l',maxD:5},
  jerusalem:{n:'Jerusalem',ll:[35.217,31.778],sub:'David makes this his city. Here he sins with Bathsheba, and Solomon is born.',side:'a',maxD:30},
  babylon:{n:'Babylon',ll:[44.42,32.54],sub:'Jerusalem has fallen, and the people are marched into exile (Matthew 1:11-12).',side:'a',maxD:18},
  nazareth:{n:'Nazareth',ll:[35.30,32.70],sub:'Joseph, a son of David, is told in a dream not to fear (Matthew 1:18-25).',side:'a',maxD:12}
};
const SEAS=[ // [text, lon, lat, maxD, minD]
  ['MEDITERRANEAN SEA',32.6,33.5,40,2],['RED SEA',36.4,26.0,40,2],['PERSIAN GULF',50.6,28.4,40,2],
  ['DEAD SEA',35.47,31.30,3,0],['SEA OF GALILEE',35.60,32.83,3,0],['MESOPOTAMIA',42.2,34.9,40,6],['ARABIA',41.5,28.2,40,6]
];
const RIVERS=[['Nile',27.2,'NILE'],['Euphrates',34.9,'EUPHRATES'],['Tigris',34.2,'TIGRIS'],['Jordan',32.15,'JORDAN']];

/* ---------- the thread: one spline through the places of the story, in story order ---------- */
const CTRL=[
 {p:[46.10,30.96],a:'ur'},{p:[45.1,32.0]},{p:[43.4,33.3]},{p:[41.2,34.7]},{p:[39.6,35.7]},{p:[39.03,36.87],a:'haran'},
 {p:[38.0,35.9]},{p:[37.0,34.9]},{p:[36.3,33.6]},{p:[35.55,32.6]},{p:[35.25,32.0]},{p:[35.10,31.53],a:'hebron'},
 {p:[34.4,31.2]},{p:[33.2,30.8]},{p:[31.25,30.05],a:'egypt'},
 {p:[32.4,29.6]},{p:[33.2,29.0]},{p:[33.98,28.54],a:'sinai'},
 {p:[34.95,29.6]},{p:[35.4,30.5]},{p:[35.65,31.3]},{p:[35.44,31.86],a:'jericho'},{p:[35.80,31.50],a:'moab'},{p:[35.203,31.705],a:'bethlehem1'},{p:[35.217,31.778],a:'jerusalem'},
 {p:[35.9,33.3]},{p:[36.6,34.2]},{p:[38.2,34.6]},{p:[40.8,33.9]},{p:[42.7,33.4]},{p:[44.42,32.54],a:'babylon'},
 {p:[43.0,31.8]},{p:[40.2,31.2]},{p:[37.6,31.9]},{p:[36.0,32.4]},{p:[35.30,32.70],a:'nazareth'},
 {p:[35.55,32.3]},{p:[35.40,31.95]},{p:[35.22,31.78]},{p:[35.203,31.705],a:'bethlehem2'}
];
const cv3=CTRL.map(c=>new T.Vector3(X(c.p[0]),0,Z(c.p[1])));
const curve=new T.CatmullRomCurve3(cv3,false,'centripetal');
const NS=PH?1800:4000;
const SP=curve.getSpacedPoints(NS);
const CUM=new Float32Array(NS+1);
for(let i=1;i<=NS;i++) CUM[i]=CUM[i-1]+SP[i].distanceTo(SP[i-1]);
const TOTAL=CUM[NS];
const ANCH={}; { let from=0; CTRL.forEach((c,i)=>{ if(!c.a) return; let best=from,bd=1e9;
  for(let k=from;k<=NS;k++){ const d=(SP[k].x-cv3[i].x)**2+(SP[k].z-cv3[i].z)**2; if(d<bd){bd=d;best=k;} else if(k>best+120) break; }
  ANCH[c.a]=CUM[best]/TOTAL; from=best; }); }
const anchU=Object.keys(ANCH).map(k=>ANCH[k]).sort((a,b)=>a-b);
function legLift(u){ // the thread rises between places, like a cord pulled taut across the land
  let k=0; while(k<anchU.length-2&&u>anchU[k+1]) k++;
  const a=anchU[k], b=anchU[k+1]; const f=clamp((u-a)/(b-a),0,1); const L=(b-a)*TOTAL;
  return .03+Math.min(.55,.045*L)*Math.sin(Math.PI*f);
}
const TY=new Float32Array(NS+1); for(let i=0;i<=NS;i++) TY[i]=legLift(CUM[i]/TOTAL);
if(HG){ const TH=new Float32Array(NS+1); for(let i=0;i<=NS;i++) TH[i]=hAtXZ(SP[i].x,SP[i].z); const w=Math.round(NS/160);
  for(let i=0;i<=NS;i++){ let a=0,n=0; for(let k=Math.max(0,i-w);k<=Math.min(NS,i+w);k+=Math.max(1,w>>2)){ a=Math.max(a,TH[k]); n++; } TY[i]+=a+.012; } }
function threadAt(u,out){ out=out||{x:0,y:0,z:0,i:0}; const f=clamp(u,0,1)*NS, i=Math.min(NS-1,Math.floor(f)), t=f-i;
  out.x=SP[i].x+(SP[i+1].x-SP[i].x)*t; out.z=SP[i].z+(SP[i+1].z-SP[i].z)*t; out.y=TY[i]+(TY[i+1]-TY[i])*t; return out; }

/* ---------- renderer pieces ---------- */
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(42,innerWidth/innerHeight,.02,900);
const BOX=new T.Vector4(X(26),Z(40.5),X(52.5),Z(23));
const U={ uTime:{value:0}, uBox:{value:BOX}, uHz:{value:36}, uHk:{value:.022}, uRes:{value:new T.Vector2(1920,1080)} };
const GL_COMMON=`
uniform vec4 uBox; uniform float uHz, uHk;
float edgeFade(vec2 p){ float e=min(min(p.x-uBox.x,uBox.z-p.x),min(p.y-uBox.y,uBox.w-p.y)); return smoothstep(0.,1.7,e); }
float hazeF(float d){ return exp(-max(0.,d-uHz)*uHk); }`;
const GL_NOISE=`
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float a=hash(i),b=hash(i+vec2(1.,0.)),c=hash(i+vec2(0.,1.)),d=hash(i+vec2(1.,1.)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<${PH?3:4};i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.,9.); a*=.5; } return s; }
float grid(vec2 w){ vec2 ll=vec2(w.x/${COS.toFixed(5)}+39., 32.-w.y)/2.; vec2 g=abs(fract(ll-.5)-.5)/max(fwidth(ll),vec2(1e-5)); return 1.-min(min(g.x,g.y),1.); }`;
const VS_PLANE=`varying vec2 vW; varying float vD; void main(){ vec4 wp=modelMatrix*vec4(position,1.); vW=wp.xz; vD=distance(cameraPosition,wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`;
/* ---------- the night terrain: one displaced mesh, land colour from a texture, sea drawn in the shader with a moon sheen ---------- */
const TERR={ready:0,loaded:0,fadeAt:0,need:2,failed:false,fb:false,t0:performance.now(),mesh:null};
const TU=Object.assign({tCol:{value:null},tData:{value:null},tDet:{value:null},tDetM:{value:null},uDetBox:{value:new T.Vector4(33.5,37,29.5,33.5)},uTime:U.uTime,uReady:{value:0},uMoon:{value:new T.Vector3(.4,.7,-.6)},uHS:{value:HSC}},{uBox:U.uBox,uHz:U.uHz,uHk:U.uHk});
const terrMat=new T.ShaderMaterial({uniforms:TU,transparent:true,depthTest:true,depthWrite:true,
vertexShader:`uniform sampler2D tData; uniform float uHS; varying vec2 vUv,vW; varying float vD; varying vec3 vWp;
void main(){ vUv=uv; vec3 p=position; p.z=texture2D(tData,uv).r*uHS; vec4 wp=modelMatrix*vec4(p,1.); vWp=wp.xyz; vW=wp.xz; vD=distance(cameraPosition,wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
fragmentShader:`${GL_COMMON}${GL_NOISE}
uniform sampler2D tCol,tData,tDet,tDetM; uniform vec4 uDetBox; uniform float uTime,uReady; uniform vec3 uMoon; varying vec2 vUv,vW; varying float vD; varying vec3 vWp;
void main(){
  vec4 d=texture2D(tData,vUv); float m=d.b; vec3 V=normalize(cameraPosition-vWp);
  vec3 lc=texture2D(tCol,vUv).rgb*1.18;
  vec2 ll=vec2(vW.x/${COS.toFixed(5)}+39.,32.-vW.y); vec2 dq=(ll-uDetBox.xz)/(uDetBox.yw-uDetBox.xz);
  float dwt=smoothstep(0.,.14,min(min(dq.x,1.-dq.x),min(dq.y,1.-dq.y)));
  { vec2 du=clamp(dq,0.,1.); vec3 dc=texture2D(tDet,du).rgb*1.04*vec3(1.04,1.,.95); lc=mix(lc,dc,dwt); m=mix(m,texture2D(tDetM,du).r,dwt); }
  float dw=(1.-smoothstep(1.4,10.,vD))*(1.-.8*dwt);
  if(dw>.01){ vec2 q=vW*14.; float a=fbm(q), b=fbm(q+vec2(.08,0.)), c=fbm(q+vec2(0.,.08)); float a2=vnoise(q*5.);
    lc*=(1.+((b-a)+(c-a))*2.2*dw+(a-.5)*.25*dw+(a2-.5)*.12*dw)*(1.-.1*dw); }
  vec3 sea=mix(vec3(.03,.082,.12),vec3(.014,.04,.088),smoothstep(.05,.7,d.g));
  float far=smoothstep(5.,32.,vD); float t=uTime;
  float nx=(vnoise(vW*1.7+vec2(t*.05,t*.03))-.5)*.12*(1.-far)+(vnoise(vW*4.3+vec2(-t*.08,t*.05))-.5)*.2*(1.-far)+(vnoise(vW*13.+vec2(t*.12,t*.09))-.5)*.2*(1.-far);
  float nz=(vnoise(vW*1.9+7.+t*.04)-.5)*.12*(1.-far)+(vnoise(vW*5.1+3.-t*.07)-.5)*.2*(1.-far)+(vnoise(vW*15.+t*.1)-.5)*.2*(1.-far);
  vec3 N=normalize(vec3(nx,1.,nz)); vec3 R=reflect(-uMoon,N); float rv=max(dot(R,V),0.);
  sea+=vec3(.62,.78,1.)*min(pow(rv,30.)*.45+pow(rv,6.)*.05,.22)*(1.-.5*far);
  sea=mix(sea,vec3(.03,.07,.13),pow(1.-clamp(V.y,0.,1.),3.)*.55);
  float cg=smoothstep(.3,.5,m)*(1.-smoothstep(.5,.62,m)); sea+=vec3(.08,.2,.24)*cg*.4;
  vec3 col=mix(sea,lc,smoothstep(.4,.6,m));
  float f=1.-exp(-max(0.,vD-uHz)*uHk); col=mix(col,vec3(.035,.07,.125),f*.88);
  float e=min(min(vW.x-uBox.x,uBox.z-vW.x),min(vW.y-uBox.y,uBox.w-vW.y)); float ef=smoothstep(-1.3,4.2,e);
  col=mix(vec3(.025,.05,.095),col,smoothstep(-1.3,3.,e));
  gl_FragColor=vec4(col,ef*ef*uReady);
}`});
{ const mk=src=>{ const t=new T.Texture(); t.minFilter=T.LinearMipmapLinearFilter; t.magFilter=T.LinearFilter; t.generateMipmaps=true; t.anisotropy=4; t.flipY=true;
    const im=new Image(); im.onerror=()=>{ TERR.failed=true; vectorFallback(); }; im.onload=()=>{ t.image=im; t.needsUpdate=true; TERR.loaded++; if(TERR.loaded>=TERR.need){ TERR.fadeAt=performance.now(); } }; im.src=src; return t; };
  if(TR&&TR.color){ TU.tCol.value=mk(TR.color); TU.tData.value=mk(TR.data); if(TR.det){ TERR.need=4; TU.tDet.value=mk(TR.det.color); TU.tDetM.value=mk(TR.det.mask); } } }

/* if the terrain pictures ever fail to load, the old flat vector map is drawn instead and nothing waits on them */
function vectorFallback(){
  if(TERR.fb) return; TERR.fb=true; if(TERR.mesh) TERR.mesh.visible=false;
  const fm=c=>new T.ShaderMaterial({uniforms:{uBox:U.uBox,uHz:U.uHz,uHk:U.uHk,uC:{value:new T.Color(c)}},transparent:true,depthTest:false,depthWrite:false,vertexShader:VS_PLANE,fragmentShader:`${GL_COMMON}uniform vec3 uC; varying vec2 vW; varying float vD; void main(){ gl_FragColor=vec4(uC,edgeFade(vW)*hazeF(vD)); }`});
  const w=BOX.z-BOX.x+8, h=BOX.w-BOX.y+8; const sea=new T.Mesh(new T.PlaneGeometry(w,h),fm(0x0a1626)); sea.rotation.x=-Math.PI/2; sea.position.set((BOX.x+BOX.z)/2,-.003,(BOX.y+BOX.w)/2); sea.renderOrder=0; sea.frustumCulled=false; scene.add(sea);
  flatMesh(DATA.land,fm(0x1e2c3d),1); flatMesh(DATA.lakes.map(l=>l.r),fm(0x0a1626),2);
}
function shapesFrom(rings){
  const pts=r=>{ const a=[]; for(let i=0;i<r.length-1;i++) a.push(new T.Vector2(X(r[i][0]),r[i][1]-32)); return a; };
  const o=pts(rings[0]); if(o.length<3) return null;
  const s=new T.Shape(o);
  for(let i=1;i<rings.length;i++){ const h=pts(rings[i]); if(h.length>=3) s.holes.push(new T.Path(h)); }
  return s;
}
function flatMesh(list,mat,order){
  const pos=[],idx=[]; let base=0;
  list.forEach(rings=>{ const s=shapesFrom(rings); if(!s) return; let g; try{ g=new T.ShapeGeometry(s); }catch(e){ return; }
    const p=g.attributes.position.array, ix=g.index?g.index.array:null; if(!ix){ g.dispose(); return; }
    for(let i=0;i<p.length;i++) pos.push(p[i]); for(let i=0;i<ix.length;i++) idx.push(ix[i]+base); base+=p.length/3; g.dispose(); });
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3)); g.setIndex(idx);
  const m=new T.Mesh(g,mat); m.rotation.x=-Math.PI/2; m.renderOrder=order; m.frustumCulled=false; scene.add(m); return m;
}
if(TR){ // the land and sea, one mesh
  const b=TR.box, x0=X(b[0]), x1=X(b[1]), z0=Z(b[3]), z1=Z(b[2]); const sx=PH?300:620, sz=Math.round(sx*(b[3]-b[2])/((b[1]-b[0])*COS));
  const g=new T.PlaneGeometry(x1-x0,z1-z0,sx,sz); const m=new T.Mesh(g,terrMat); m.rotation.x=-Math.PI/2; m.position.set((x0+x1)/2,0,(z0+z1)/2); m.renderOrder=1; m.frustumCulled=false; scene.add(m); TERR.mesh=m;
}
if(!TR) vectorFallback();
{ // the night sky: a dark gradient with stars, wherever the camera can see past the horizon
  const sky=new T.Mesh(new T.SphereGeometry(500,24,14),new T.ShaderMaterial({side:T.BackSide,depthTest:false,depthWrite:false,uniforms:{uTime:U.uTime},
    vertexShader:`varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`${GL_NOISE}
varying vec3 vDir; uniform float uTime;
void main(){ vec3 d=normalize(vDir); float y=d.y;
  vec3 col=mix(vec3(.030,.060,.110),vec3(.004,.008,.022),smoothstep(0.,.55,y)); if(y<0.) col=vec3(.030,.060,.110);
  vec2 sp=vec2(atan(d.z,d.x)*3.2,asin(clamp(y,-1.,1.))*5.1)*38.; vec2 id=floor(sp), fr=fract(sp)-.5; float h=hash(id);
  float st=step(.972,h)*smoothstep(.09,0.,length(fr-(vec2(hash(id+3.1),hash(id+7.7))-.5)*.5))*smoothstep(.02,.14,y);
  col+=vec3(.9,.93,1.)*st*(.55+.45*sin(uTime*(1.+h*3.)+h*40.))*(.5+h);
  gl_FragColor=vec4(col,1.); }`}));
  sky.renderOrder=-2; sky.frustumCulled=false; scene.add(sky); J.sky=sky;
}

/* ---------- ribbons: lines that keep the same width on screen at every zoom ---------- */
const VS_RIB=`
attribute vec3 tang; attribute float side; attribute float uu; attribute float wd;
uniform vec2 uRes; uniform float uWidth, uYS;
varying float vSide, vU; varying vec2 vW; varying float vD;
void main(){
  vec3 p=position; p.y*=uYS;
  vec4 c0=projectionMatrix*viewMatrix*vec4(p,1.);
  vec4 c1=projectionMatrix*viewMatrix*vec4(p+tang*.02,1.);
  vec2 n0=c0.xy/c0.w, n1=c1.xy/c1.w; vec2 d=(n1-n0)*uRes; float l=length(d); d=l>1e-5?d/l:vec2(1.,0.);
  vec2 nr=vec2(-d.y,d.x);
  gl_Position=c0; gl_Position.xy+=nr*side*uWidth*wd/uRes*c0.w;
  vSide=side; vU=uu; vW=p.xz; vD=distance(cameraPosition,p);
}`;
function ribbonGeo(lines){ // lines: [{p:[[x,y,z]...], u:[...]|null, w:number|[..]}]
  const pos=[],tg=[],sd=[],uu=[],wd=[],idx=[]; let base=0;
  lines.forEach(L=>{ const P=L.p; const n=P.length; if(n<2) return;
    for(let i=0;i<n;i++){ const a=P[Math.max(0,i-1)], b=P[Math.min(n-1,i+1)]; let tx=b[0]-a[0],ty=b[1]-a[1],tz=b[2]-a[2]; const l=Math.hypot(tx,ty,tz)||1; tx/=l;ty/=l;tz/=l;
      const w=Array.isArray(L.w)?L.w[i]:(L.w||1), u=L.u?L.u[i]:0;
      for(let s=-1;s<=1;s+=2){ pos.push(P[i][0],P[i][1],P[i][2]); tg.push(tx,ty,tz); sd.push(s); uu.push(u); wd.push(w); } }
    for(let i=0;i<n-1;i++){ const a=base+2*i; idx.push(a,a+1,a+2,a+1,a+3,a+2); } base+=2*n; });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3)); g.setAttribute('tang',new T.BufferAttribute(new Float32Array(tg),3));
  g.setAttribute('side',new T.BufferAttribute(new Float32Array(sd),1)); g.setAttribute('uu',new T.BufferAttribute(new Float32Array(uu),1));
  g.setAttribute('wd',new T.BufferAttribute(new Float32Array(wd),1)); g.setIndex(idx); return g;
}
const sharedRib={uRes:U.uRes,uBox:U.uBox,uHz:U.uHz,uHk:U.uHk,uTime:U.uTime};
function lineMat(color,width,alpha,glow){
  return new T.ShaderMaterial({uniforms:Object.assign({uWidth:{value:width},uYS:{value:1},uCol:{value:new T.Color(color)},uA:{value:alpha},uGlow:{value:glow}},sharedRib),
    transparent:true,side:T.DoubleSide,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,vertexShader:VS_RIB,fragmentShader:`
${GL_COMMON}
uniform vec3 uCol; uniform float uA,uGlow; varying float vSide,vU,vD; varying vec2 vW;
void main(){ float a=abs(vSide); float core=1.-smoothstep(.12,.34,a); float gl=exp(-a*a*7.)*uGlow;
  gl_FragColor=vec4(uCol,(core+gl)*uA*edgeFade(vW)*hazeF(vD)); }`});
}
const LINEMATS=[]; let openLvl=0, lineK=1;
const toXYZ=(c,y)=>[X(c[0]),y+hAt(c[0],c[1]),Z(c[1])];
{ // coastlines (and lake shores) in gold
  const lines=DATA.coast.map(c=>({p:c.map(q=>toXYZ(q,.002)),w:1}));
  DATA.lakes.forEach(l=>l.r.forEach(r=>lines.push({p:r.map(q=>toXYZ(q,.002)),w:.8})));
  const m=new T.Mesh(ribbonGeo(lines),lineMat(0xf2b93b,PH?7:9,.5,.18)); m.renderOrder=4; m.frustumCulled=false; scene.add(m); LINEMATS.push([m.material,.5]);
  // rivers
  const big={Nile:1,Euphrates:1,Tigris:1,Jordan:1,'Shatt al Arab':1,Dicle:1,Firat:1,'Al Furat':1};
  const rl=[]; DATA.rivers.forEach(r=>{ if(/Canal|Channel|Gharraf/.test(r.n||'')) return; if(!big[r.n]){ let len=0; for(let i=1;i<r.l.length;i++) len+=Math.hypot(r.l[i][0]-r.l[i-1][0],r.l[i][1]-r.l[i-1][1]); if(len<.9) return; } rl.push({p:r.l.map(q=>toXYZ(q,.003)),w:big[r.n]?1.7:.8}); });
  const rm=new T.Mesh(ribbonGeo(rl),lineMat(0x6fa3c4,PH?6:8,.6,.22)); rm.renderOrder=3; rm.frustumCulled=false; scene.add(rm); LINEMATS.push([rm.material,.6]);
}
let bT=1, bK=1;
const borderMat=(()=>{ const m=lineMat(0xa9d8d8,PH?4:5,.75,.0); m.uniforms.uDash={value:.16}; m.fragmentShader=m.fragmentShader.replace('uniform vec3 uCol;','uniform float uDash; uniform vec3 uCol;')
  .replace('gl_FragColor=vec4(uCol,(core+gl)*uA*edgeFade(vW)*hazeF(vD)); }','float cyc=uDash/max(fwidth(vU),1e-6); float dsh=mix(.55,step(fract(vU/uDash),.55),smoothstep(3.,8.,cyc)); gl_FragColor=vec4(uCol,(core+gl)*dsh*uA*edgeFade(vW)*hazeF(vD)); }'); m.needsUpdate=true; return m; })();
if(window.MAPBORDERS){ // modern borders (Natural Earth 10m admin-0 lines): thin dashed lines, cool silver-teal, clearly "modern reference"
  const bl=window.MAPBORDERS.filter(l=>{ let a=0; for(let i=1;i<l.length;i++) a+=Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]); return a>.3; }).map(l=>{ const p=[],u=[]; let a=0; l.forEach((q,i)=>{ if(i){ a+=Math.hypot((q[0]-l[i-1][0])*COS,q[1]-l[i-1][1]); } p.push(toXYZ(q,.004)); u.push(a); }); return {p,u,w:1}; });
  const bm=new T.Mesh(ribbonGeo(bl),borderMat); bm.renderOrder=3; bm.frustumCulled=false; scene.add(bm); LINEMATS.push([borderMat,.75,true]);
}

/* ---------- the scarlet thread ---------- */
const tl=[]; { const pts=[],us=[]; for(let i=0;i<=NS;i++){ pts.push([SP[i].x,TY[i],SP[i].z]); us.push(i/NS); } tl.push({p:pts,u:us,w:1}); }
const tGeo=ribbonGeo(tl);
const THREAD_FS=`
${GL_COMMON}
uniform float uLit,uDim,uTime,uA,uGlow,uCore; uniform vec3 uC1,uC2; varying float vSide,vU,vD; varying vec2 vW;
void main(){ float a=abs(vSide);
  float core=1.-smoothstep(uCore*.4,uCore,a); float gl=pow(max(0.,1.-a),3.2)*uGlow;
  float lit=1.-smoothstep(uLit-.0015,uLit+.0015,vU);
  float flow=.82+.18*sin(vU*1100.-uTime*3.);
  float st=mix(uDim,flow,lit);
  vec3 col=mix(uC1,uC2,core);
  gl_FragColor=vec4(col,(core+gl)*st*uA*edgeFade(vW)*hazeF(vD)); }`;
function threadMat(width,ys,a,glow,core,c1,c2){
  return new T.ShaderMaterial({uniforms:Object.assign({uWidth:{value:width},uYS:{value:ys},uLit:{value:0},uDim:{value:.3},uA:{value:a},uGlow:{value:glow},uCore:{value:core},uC1:{value:new T.Color(c1)},uC2:{value:new T.Color(c2)}},sharedRib),
    transparent:true,side:T.DoubleSide,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,vertexShader:VS_RIB,fragmentShader:THREAD_FS});
}
const mTrace=threadMat(PH?10:12,0,.55,.9,.18,0x7a0d12,0xb01820);   // faint trace of the cord on the ground
const mGlow=threadMat(PH?30:44,1,.75,1.0,.08,0xc4141c,0xff5a4a);     // soft red glow
const mCore=threadMat(PH?6:7,1,1,.0,.62,0xe0202a,0xff8f78);        // the cord itself
[[mTrace,5],[mGlow,6],[mCore,7]].forEach(([m,o])=>{ const mesh=new T.Mesh(tGeo,m); mesh.renderOrder=o; mesh.frustumCulled=false; scene.add(mesh); });
const threadMats=[mTrace,mGlow,mCore];

/* ---------- sprites: labels, markers, head, knot ---------- */
const spriteMats=[];
function mkSprite(canvas,order){ const t=new T.CanvasTexture(canvas); t.minFilter=T.LinearFilter; t.generateMipmaps=false; t.anisotropy=2;
  const m=new T.SpriteMaterial({map:t,transparent:true,depthTest:false,depthWrite:false,opacity:0}); const s=new T.Sprite(m); s.renderOrder=order; s.frustumCulled=false; scene.add(s); spriteMats.push(m); return s; }
function dotCanvas(kind){
  const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d');
  if(kind==='ring'){ g.strokeStyle='#f2b93b'; g.lineWidth=7; g.beginPath(); g.arc(64,64,26,0,7); g.stroke(); g.fillStyle='#ffe29a'; g.beginPath(); g.arc(64,64,9,0,7); g.fill();
    const gr=g.createRadialGradient(64,64,26,64,64,62); gr.addColorStop(0,'rgba(242,185,59,.35)'); gr.addColorStop(1,'rgba(242,185,59,0)'); g.fillStyle=gr; g.fillRect(0,0,128,128); }
  else if(kind==='head'){ const gr=g.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,'rgba(255,240,220,1)'); gr.addColorStop(.18,'rgba(255,120,100,.95)'); gr.addColorStop(.5,'rgba(220,30,40,.35)'); gr.addColorStop(1,'rgba(200,20,30,0)'); g.fillStyle=gr; g.fillRect(0,0,128,128); }
  else if(kind==='knot'){ // a gold star with a scarlet bow tied around it
    const gr=g.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,'rgba(255,240,190,1)'); gr.addColorStop(.3,'rgba(242,185,59,.55)'); gr.addColorStop(1,'rgba(242,185,59,0)'); g.fillStyle=gr; g.fillRect(0,0,128,128);
    g.fillStyle='#fff3c4'; g.beginPath(); for(let i=0;i<10;i++){ const a=-Math.PI/2+i*Math.PI/5, r=i%2?11:30; g.lineTo(64+Math.cos(a)*r,64+Math.sin(a)*r); } g.closePath(); g.fill();
    g.strokeStyle='#ff4638'; g.shadowColor='#ff2a1c'; g.shadowBlur=10; g.lineWidth=8; g.lineCap='round'; g.beginPath(); g.moveTo(64,74); g.bezierCurveTo(28,42,22,92,64,74); g.bezierCurveTo(100,42,106,92,64,74); g.stroke();
    g.beginPath(); g.moveTo(64,74); g.lineTo(46,112); g.moveTo(64,74); g.lineTo(84,112); g.stroke(); g.fillStyle='#ff7a66'; g.beginPath(); g.arc(64,74,8,0,7); g.fill(); }
  else if(kind==='sec'){ g.strokeStyle='#ffd873'; g.lineWidth=8; g.beginPath(); g.arc(64,64,30,0,7); g.stroke(); const gr=g.createRadialGradient(64,64,30,64,64,62); gr.addColorStop(0,'rgba(255,216,115,.5)'); gr.addColorStop(1,'rgba(255,216,115,0)'); g.fillStyle=gr; g.fillRect(0,0,128,128); }
  return c;
}
const head=mkSprite(dotCanvas('head'),8), knot=mkSprite(dotCanvas('knot'),9);
const ringCv=dotCanvas('ring'), secCv=dotCanvas('sec');
const secDots=['jerusalem','babylon','bethlehem2'].map(()=>mkSprite(secCv,8));

const LABELS=[]; // {name, sub, pos:Vector3, hN, hS, side, maxD, minD, focus, kind}
function textCanvas(txt,font,color,pad,spacing,shadow){
  const c=document.createElement('canvas'), g=c.getContext('2d'); g.font=font; if('letterSpacing' in g) g.letterSpacing=(spacing||0)+'px';
  const w=Math.ceil(g.measureText(txt).width)+pad*2; const m=/(\d+)px/.exec(font); const h=Math.ceil(+m[1]*1.5)+pad;
  c.width=w; c.height=h; const g2=c.getContext('2d'); g2.font=font; if('letterSpacing' in g2) g2.letterSpacing=(spacing||0)+'px'; g2.textBaseline='middle'; g2.textAlign='center';
  g2.shadowColor='rgba(0,0,0,.95)'; g2.shadowBlur=shadow||12; g2.fillStyle=color; g2.fillText(txt,w/2,h/2+1); g2.shadowBlur=shadow?shadow/2:6; g2.fillText(txt,w/2,h/2+1); return c;
}
function wrapCanvas(txt,font,color,pad,maxW,shadow){ // a caption that wraps instead of running off the screen
  const c=document.createElement('canvas'), g=c.getContext('2d'); g.font=font; const size=+/(\d+)px/.exec(font)[1];
  const words=txt.split(' '), lines=[]; let cur='';
  words.forEach(w=>{ const t=cur?cur+' '+w:w; if(g.measureText(t).width>maxW&&cur){ lines.push(cur); cur=w; } else cur=t; }); if(cur) lines.push(cur);
  const lh=Math.round(size*1.32); c.width=Math.ceil(Math.max.apply(null,lines.map(l=>g.measureText(l).width)))+pad*2; c.height=lh*lines.length+pad;
  const x=c.getContext('2d'); x.font=font; x.textBaseline='middle'; x.textAlign='center'; x.fillStyle=color; x.shadowColor='rgba(0,0,0,.95)';
  lines.forEach((l,i)=>{ x.shadowBlur=shadow; x.fillText(l,c.width/2,pad/2+lh*(i+.5)+1); x.shadowBlur=shadow/2; x.fillText(l,c.width/2,pad/2+lh*(i+.5)+1); }); return c;
}
function boxCanvas(title,sub,fill,ink){ // a solid caption box, small rounded corners, like a video caption
  const c=document.createElement('canvas'), g=c.getContext('2d'); const SANS='"Segoe UI",system-ui,Roboto,Arial,sans-serif';
  const f1='700 31px '+SANS, f2='600 26px '+SANS; g.font=f1; const w1=g.measureText(title).width; g.font=f2; const w2=g.measureText(sub).width;
  const pw=22, ph=13, W=Math.ceil(Math.max(w1,w2)+pw*2), H=Math.ceil(31*1.2+26*1.25+ph*2); c.width=W; c.height=H;
  const x=c.getContext('2d'); const r=9, o=2;
  x.fillStyle='rgba(0,0,0,.55)'; x.beginPath(); x.roundRect?x.roundRect(o,o+3,W-o*2,H-o*2-1,r):x.rect(o,o+3,W-o*2,H-o*2-1); x.fill();
  x.fillStyle=fill; x.beginPath(); x.roundRect?x.roundRect(o,o,W-o*2,H-o*2-3,r):x.rect(o,o,W-o*2,H-o*2-3); x.fill();
  x.textAlign='center'; x.textBaseline='middle'; x.fillStyle=ink; x.font=f1; x.fillText(title,W/2,ph+17); x.font=f2; x.globalAlpha=.85; x.fillText(sub,W/2,ph+17+31*.62+14); return c;
}
const ERA_NDC=[[-.04,-.14],[.40,.13],[.72,-.14]]; // screen places of the three era captions: right two-thirds, clear of the title, the button bar and each other
const COUNTRIES=[ // [name, lon, lat, maxD, minD]
  ['Israel',34.85,30.55,9,.4],['Jordan',36.9,30.8,28,1.5],['Lebanon',35.95,34.05,14,1],['Syria',38.6,35.1,45,4],['Iraq',42.0,32.0,60,4],
  ['Saudi Arabia',40.3,25.6,60,4],['Turkey',35.0,38.9,60,4],['Iran',50.2,33.2,60,4],['Kuwait',47.55,29.35,14,3],['Cyprus',33.2,35.05,30,2],
  ['West Bank',35.28,32.05,3.2,.2],['Gaza',34.4,31.42,3.2,.2]
];
function buildLabels(){
  const SERIF='"Instrument Serif","Iowan Old Style",Georgia,serif', SANS='"Segoe UI",system-ui,Roboto,Arial,sans-serif';
  Object.keys(PLACES).forEach(k=>{ const p=PLACES[k]; const pos=new T.Vector3(X(p.ll[0]),.05+hAt(p.ll[0],p.ll[1]),Z(p.ll[1]));
    const nc=textCanvas(p.n,'400 58px '+SERIF,'#fff1c9',14,1.5,16), sc=wrapCanvas(p.sub,'600 30px '+SANS,'#f2d9a0',12,820,12);
    const L={k,pos,side:p.side,maxD:p.maxD,minD:0,kind:'place',name:mkSprite(nc,12),sub:mkSprite(sc,12),mark:mkSprite(ringCv,10),hN:nc.height,hS:sc.height,focus:0,vis:0};
    LABELS.push(L); });
  SEAS.forEach(s=>{ const pos=new T.Vector3(X(s[1]),.02+hAt(s[1],s[2]),Z(s[2])); const big=s[3]>=40;
    const nc=textCanvas(s[0],'600 '+(big?30:24)+'px '+SANS,big?'#cdbb92':'#9cc2dd',12,big?9:6,10);
    LABELS.push({k:s[0],pos,side:'c',maxD:s[3],minD:s[4],kind:'water',name:mkSprite(nc,11),hN:nc.height,vis:0}); });
  RIVERS.forEach(r=>{ let best=null,bd=1e9; DATA.rivers.forEach(rv=>{ if(rv.n!==r[0]) return; rv.l.forEach(q=>{ const d=Math.abs(q[1]-r[1]); if(d<bd){bd=d;best=q;} }); });
    if(!best) return; const pos=new T.Vector3(X(best[0])+.15,.02+hAt(best[0],best[1]),Z(best[1]));
    const nc=textCanvas(r[2],'600 22px '+SANS,'#9cc2dd',10,6,10);
    LABELS.push({k:r[2],pos,side:'c',maxD:r[0]==='Jordan'?3.4:14,minD:0,kind:'water',name:mkSprite(nc,11),hN:nc.height,vis:0}); });
  const ERAS=[['Abraham to David','Fourteen generations','#f2b35b','#1d1206'],['David to the exile','Fourteen generations','#e5514a','#1f0907'],['The exile to Christ','Fourteen generations','#3fc2c0','#04201f']];
  [['ur','jerusalem'],['jerusalem','babylon'],['babylon','bethlehem2']].forEach((a,i)=>{ const c=boxCanvas(ERAS[i][0],ERAS[i][1],ERAS[i][2],ERAS[i][3]);
    LABELS.push({k:'sec'+i,pos:new T.Vector3(),anchor:a,side:'c',maxD:60,minD:0,kind:'sec',name:mkSprite(c,12),hN:c.height,vis:0,idx:i}); });
  COUNTRIES.forEach(c=>{ const nc=textCanvas(c[0],'500 37px '+SANS,'#cfe9e6',12,1.2,10); const y=.01+hAt(c[1],c[2]);
    LABELS.push({k:'c-'+c[0],pos:new T.Vector3(X(c[1]),y,Z(c[2])),side:'c',maxD:c[3],minD:c[4],kind:'country',name:mkSprite(nc,11),hN:nc.height,vis:0}); });
}
{ const go=()=>{ buildLabels(); J.labelsReady=true; };
  if(document.fonts&&document.fonts.load){ document.fonts.load('58px "Instrument Serif"').then(go,go); } else go(); }

/* ---------- stars, for the last screen ---------- */
const stN=PH?300:900, stPos=new Float32Array(stN*3);
for(let i=0;i<stN;i++){ const r=260+Math.random()*120, a=Math.random()*Math.PI*2, b=Math.acos(Math.random()*.92+.04); stPos[i*3]=Math.cos(a)*Math.sin(b)*r+X(39); stPos[i*3+1]=Math.cos(b)*r*.8+8; stPos[i*3+2]=Math.sin(a)*Math.sin(b)*r; }
const stGeo=new T.BufferGeometry(); stGeo.setAttribute('position',new T.BufferAttribute(stPos,3));
const stMat=new T.PointsMaterial({color:0xffe9b8,size:PH?1.8:2.2,sizeAttenuation:false,transparent:true,opacity:0,depthTest:true,depthWrite:false});
const stars=new T.Points(stGeo,stMat); stars.renderOrder=2; stars.frustumCulled=false; scene.add(stars);

/* ---------- poses: where the camera goes on each screen ---------- */
// a: anchor on the thread. at: [lon,lat]. D: distance, pit: pitch above the ground, az: heading. dr: drift. lit: thread lit up to (anchor name or number). dim: how faint the unlit thread is.
const P=(a,D,pit,az,o)=>Object.assign({a,D,pit,az},o||{});
const AT=(at,D,pit,az,o)=>Object.assign({at,D,pit,az},o||{});
const POSE={
 's-mapopen':AT([39.6,32.4],21,54,0,{lit:1,dim:.4,dr:2.4,intro:true}),
 's-cover':AT([39.6,32.4],21,54,0,{lit:0,dim:.7,dr:.8}),
 's-prayer':AT([41.6,33.4],15,52,-10,{lit:0,dim:.45,dr:.8}),
 's-promise':AT([41.6,33.4],15,52,-10,{lit:0,dim:.45,dr:.8}),
 's-read':AT([41.6,33.4],15,52,-10,{lit:0,dim:.45,dr:.8}),
 's-open':P('ur',3.4,48,-18,{lit:0,dim:.4,dr:.7}),
 's-book1':P('ur',2.6,42,25,{lit:'ur'}),
 's-stop1':{tour:[P('haran',3.2,44,-15,{lit:'haran'}),P('hebron',2.4,44,10,{lit:'hebron'})],dwell:9},
 's-book2':P('hebron',1.3,46,22,{lit:'hebron'}),
 's-stop2':{tour:[P('jericho',1.1,44,-22,{lit:'jericho'}),P('moab',1.1,44,20,{lit:'moab'}),P('bethlehem1',.8,42,-10,{lit:'bethlehem1'}),P('jerusalem',.8,42,25,{lit:'jerusalem'})],dwell:8},
 's-book3':P('jerusalem',1.2,40,-30,{lit:'jerusalem'}),
 's-stop3':{tour:[P('babylon',3.2,42,20,{lit:'babylon'}),{mid:['babylon','nazareth',.5],D:7,pit:40,az:200,lit:'u'}],dwell:9},
 's-book4':AT([39.8,32.9],21,55,10,{lit:1,dim:.3}),
 's-stop4':AT([39.8,33.0],25,60,-6,{lit:1,dim:.3,sect:1,dr:.5}),
 's-tree':AT([39.8,33.0],27,60,0,{lit:1}),
 's-book5':P('nazareth',2.4,44,10,{lit:'nazareth'}),
 's-stop5':P('nazareth',1.5,38,35,{lit:'nazareth'}),
 's-book6':P('nazareth',1.1,34,60,{lit:'nazareth'}),
 's-stop6':P('nazareth',.8,30,85,{lit:'nazareth'}),
 's-book7':P('nazareth',.8,32,110,{lit:'nazareth'}),
 's-stop7':P('nazareth',.6,28,135,{lit:'nazareth'}),
 's-book8':P('bethlehem2',1.6,44,15,{lit:1}),
 's-stop8':P('bethlehem2',.5,32,30,{lit:1,fy:.45}),
 's-recap':P('bethlehem2',.5,32,30,{lit:1,fy:.45}),
 's-closing':P('bethlehem2',.3,26,60,{lit:1,dr:.3,fy:.55}),
 's-adonai':P('sinai',1.2,32,200,{lit:1}),
 's-discuss':AT([35.6,32.85],3.2,40,0,{lit:1,dr:1.4}),
 's-ask':AT([35.4,32.0],5,45,-10,{lit:1,dr:1.2}),
 's-send':AT([35.3,31.9],52,17,0,{lit:1,dim:.5,dr:.4})
};
function resolve(p){
  const o={fy:p.fy||0,D:p.D,pit:p.pit,az:p.az,dr:p.dr==null?.4:p.dr,dim:.14,sect:!!p.sect,intro:!!p.intro,u:null,x:0,z:0};
  o.dim=p.dim==null?.14:p.dim;
  if(p.a){ o.u=ANCH[p.a]; }
  else if(p.mid){ o.u=ANCH[p.mid[0]]+(ANCH[p.mid[1]]-ANCH[p.mid[0]])*p.mid[2]; if(o.u>1) o.u=1; }
  if(o.u!=null){ const t=threadAt(o.u); o.x=t.x; o.z=t.z; } else { o.x=X(p.at[0]); o.z=Z(p.at[1]); }
  o.lit=p.lit==='u'?(o.u==null?0:o.u):(typeof p.lit==='string'?ANCH[p.lit]:(p.lit==null?0:p.lit));
  return o;
}

/* ---------- the camera, flights and drift ---------- */
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||root.classList.contains('calm')&&!root.classList.contains('phone')||/[?&]calm\b/.test(location.search);
let base=null, flight=null, cur=null, curId=null, tour=null, lit=0, litT=0, dim=.3, dimT=.3, sectV=0, sectT=0, mx=0, my=0, smx=0, smy=0, t0=performance.now(), lastNow=0, fadeUntil=0, snapTimer=0;
const canvasEl=document.getElementById('gl');
function snapshot(){ if(flight){ return Object.assign({},flight.now); } return base?{x:base.x,z:base.z,D:base.D,pit:base.pit,az:base.az,u:base.u,fy:base.fy||0}:null; }
function planFlight(from,to,intro){
  const follow=from.u!=null&&to.u!=null&&Math.abs(to.u-from.u)<=.42;
  const dxz=follow?Math.abs(to.u-from.u)*TOTAL:Math.hypot(to.x-from.x,to.z-from.z);
  const dAz=Math.abs(((to.az-from.az+540)%360)-180);
  const m=dxz+Math.abs(Math.log(to.D/from.D))*2+dAz/60;
  // slow, cinematic flights: about 3 seconds for a small move, 5 to 6 for a long one
  let dur=clamp(2.3+Math.sqrt(m)*1.2,2.6,6.2)*(PH?.8:1);
  if(m<.06) dur=.9;
  if(intro) dur=7;
  const lift=intro?0:(follow?Math.min(dxz*.34,10):Math.min(dxz*.46,12))*(Math.min(1,Math.max(from.D,to.D)/1.5)+.3);
  const roll=(dAz>1?Math.sign(((to.az-from.az+540)%360)-180):(to.x>=from.x?1:-1))*(1.6+Math.min(3.4,dxz*.25)); // a slight bank into the turn, in degrees
  return {follow,dur,lift,m,roll};
}
function startFlight(to,intro){
  const from=snapshot();
  if(!from||reduced()){ base=to; flight=null; return; }
  const pl=planFlight(from,to,intro);
  flight={t:performance.now(),dur:pl.dur*1000,from,to,follow:pl.follow,lift:pl.lift,roll:intro?3:pl.roll,lit0:lit,now:Object.assign({},from)};
  base=to; // the target pose the flight lands on
}
// how long the words stay hidden while the camera flies to this screen (the page asks before it moves)
J.hideMs=function(id){
  const spec=POSE[id]; if(!spec||!base) return 350; if(reduced()) return 350;
  const to=resolve(spec.tour?spec.tour[0]:spec); const from=snapshot(); if(!from) return 350;
  const pl=planFlight(from,to,false);
  return pl.m<.3?300:clamp(pl.dur*180,520,1000);
};
function stepFlight(now){
  if(!flight) return;
  const f=flight, s=clamp((now-f.t)/f.dur,0,1), e=ease(s), n=f.now;
  if(f.follow){ const u=f.from.u+(f.to.u-f.from.u)*e; const t=threadAt(u); n.x=t.x; n.z=t.z; n.u=u; }
  else { n.x=f.from.x+(f.to.x-f.from.x)*e; n.z=f.from.z+(f.to.z-f.from.z)*e; n.u=null; }
  n.D=Math.exp(Math.log(f.from.D)+(Math.log(f.to.D)-Math.log(f.from.D))*e)+f.lift*Math.sin(Math.PI*e);
  let da=((f.to.az-f.from.az+540)%360)-180; n.az=f.from.az+da*e+Math.sin(Math.PI*e)*(f.follow?10:0);
  n.fy=(f.from.fy||0)+((f.to.fy||0)-(f.from.fy||0))*e;
  n.roll=(f.roll||0)*Math.sin(Math.PI*e);
  n.pit=f.from.pit+(f.to.pit-f.from.pit)*e+Math.sin(Math.PI*e)*(f.lift>2?Math.min(16,f.lift*2.2):-6);
  if(s>=1){ flight=null; tourArrive=now; }
}
J.setOpen=function(v){ openLvl=v|0; };
J.setBorders=function(on){ bT=on?1:0; return !!on; };
J.bordersOn=function(){ return bT>0; };
let avoid=[], avT=0;
let drS=.4, vigV=0, lblDim=1, tourArrive=0, tourIdx=0, held=false, sweep=null, hiddenKey=null;
J.setScene=function(sc){
  const id=sc.id; if(id===curId) return; curId=id;
  const spec=POSE[id]; if(!spec) return;
  tour=null; tourIdx=0;
  let target;
  if(spec.tour){ tour={list:spec.tour.map(resolve),dwell:(spec.dwell||8)*1000}; target=tour.list[0]; }
  else target=resolve(spec);
  cur=target; litT=target.lit; dimT=target.dim; sectT=target.sect?1:0;
  const first=!base;
  if(first){ if(target.intro&&!reduced()){ base={x:target.x-6,z:target.z+2,D:75,pit:26,az:-28,u:null}; flight=null; if(window.__introHold) J._introTarget=target; else startFlight(target,true); } else { base=target; lit=litT; dim=dimT; } tourArrive=performance.now(); fadeUntil=performance.now()+800; return; }
  if(reduced()){ // gentle fade instead of a flight
    canvasEl.style.transition='opacity .3s ease'; canvasEl.style.opacity='0'; clearTimeout(snapTimer);
    snapTimer=setTimeout(()=>{ base=target; flight=null; lit=litT; dim=dimT; sectV=sectT; tourArrive=performance.now(); fadeUntil=performance.now()+900; canvasEl.style.transition='opacity .5s ease'; canvasEl.style.opacity='1'; },320);
    fadeUntil=performance.now()+1300; return;
  }
  startFlight(target); tourArrive=performance.now(); fadeUntil=performance.now()+600;
};
J.pointer=function(x,y){ mx=x; my=y; };
/* the opening trailer ends: fly in from far out now (2026-12-18) */
J.introAgain=function(){ const tg=J._introTarget; J._introTarget=null; if(!tg||reduced()) return; base={x:tg.x-6,z:tg.z+2,D:75,pit:26,az:-28,u:null}; flight=null; startFlight(tg,true); };
/* ---------- fly-in before a screen: which place a screen opens on, and a moment for the whole thread ---------- */
const PL={ // [place when the screen opens, place when it ends]; screens not listed have no place of their own
 's-open':['ur','ur'],'s-book1':['ur','ur'],'s-stop1':['haran','hebron'],'s-book2':['hebron','hebron'],'s-stop2':['jericho','jerusalem'],'s-book3':['jerusalem','jerusalem'],
 's-stop3':['babylon','nazareth'],'s-book5':['nazareth','nazareth'],'s-stop5':['nazareth','nazareth'],'s-book6':['nazareth','nazareth'],'s-stop6':['nazareth','nazareth'],
 's-book7':['nazareth','nazareth'],'s-stop7':['nazareth','nazareth'],'s-book8':['bethlehem','bethlehem'],'s-stop8':['bethlehem','bethlehem'],'s-recap':['bethlehem','bethlehem'],'s-closing':['bethlehem','bethlehem'],'s-adonai':['sinai','sinai']
};
const MOMENT={'s-tree':{k:'thread',moment:true,n:'The Scarlet Thread',sub:'Abraham to David. David to the exile. The exile to Christ.',hint:'Next to open the family tree'}};
J.flyNeeded=function(fromId,toId){
  if(!J.ok||reduced()||!base||PHQ.matches) return null; // phones: no map stop, the screen opens directly
  const a=PL[toId];
  if(a){ const f=PL[fromId]; if(!f||f[1]!==a[0]){ const p=PLACES[a[0]]; return {k:a[0],moment:false,n:p.n,sub:p.sub,hint:'Next to enter'}; } return null; }
  return MOMENT[toId]||null;
};
J.flyMs=function(id){
  const spec=POSE[id]; if(!spec||!base) return 1500; const to=resolve(spec.tour?spec.tour[0]:spec); const from=snapshot(); if(!from) return 1500;
  return planFlight(from,to,false).dur*1000;
};
J.hideLabel=function(k){ hiddenKey=k; };
J.hold=function(v){ held=!!v; if(!v) tourArrive=performance.now(); };
J.sweep=function(ms){ if(reduced()) return; sweep={t:performance.now(),dur:ms||4200}; };
J.busy=function(){ if(TR&&!TERR.failed&&performance.now()-TERR.t0>15000&&TERR.loaded<TERR.need){ TERR.failed=true; vectorFallback(); }
  if(TR&&!TERR.failed&&(TERR.loaded<TERR.need||performance.now()-TERR.fadeAt<1400)) return true; if(!PH&&!reduced()&&performance.now()-lastNow>30) return true; if(Math.abs(bK-bT)>.01) return true; return EX.on||!!flight||!!sweep||performance.now()<fadeUntil||Math.abs(lit-litT)>.002||Math.abs(sectV-sectT)>.01; };
J.state=function(){ return {id:curId,flying:!!flight,D:camState.D,u:camState.u,lit,labels:LABELS.length}; };
const camState={D:25,u:null,x:0,z:0};
const vigEl=document.getElementById('vig');
/* ---------- explore mode: the map is Don's to fly, outside the screen-by-screen order ---------- */
const EX={on:false,cam:{x:0,z:0,D:25,pit:50,az:0,fy:0,roll:0,u:null},tg:{x:0,z:0,D:25,pit:50,az:0},hover:null,sel:null};
const EXPRI=['jerusalem','bethlehem','nazareth','ur','babylon','haran','egypt','sinai','hebron','jericho','moab'];
function exClamp(){ const t=EX.tg; t.D=clamp(t.D,.35,46); t.pit=clamp(t.pit,14,86); t.x=clamp(t.x,BOX.x+3,BOX.z-3); t.z=clamp(t.z,BOX.y+3,BOX.w-3); }
J.explore={
  isOn:()=>EX.on,
  places:()=>PLACES,
  enter(){
    if(EX.on||!base) return false;
    const b=flight?flight.now:base, az=(b.az||0)*RAD, D=b.D, fy=b.fy||0;
    EX.cam={x:b.x+Math.sin(az)*D*fy,z:b.z-Math.cos(az)*D*fy,D:b.D,pit:b.pit,az:b.az,fy:0,roll:0,u:null};
    EX.tg={x:X(39.3),z:Z(32.6),D:25,pit:50,az:0}; EX.on=true; EX.sel=null; EX.hover=null;
    litT=1; dimT=.35; sectT=0; hiddenKey=null; return true;
  },
  exit(){
    if(!EX.on) return; EX.on=false; EX.sel=null; EX.hover=null;
    if(cur){ litT=cur.lit; dimT=cur.dim; sectT=cur.sect?1:0; }
    const to=base;
    if(reduced()||!to){ flight=null; return; }
    const from=Object.assign({},EX.cam,{u:null,fy:0}); const pl=planFlight(from,to,false);
    flight={t:performance.now(),dur:Math.min(pl.dur,4.6)*1000,from,to,follow:false,lift:pl.lift,roll:pl.roll,lit0:lit,now:Object.assign({},from)};
    tourArrive=performance.now();
  },
  rotate(dx,dy){ EX.tg.az+=dx*.3; EX.tg.pit+=dy*.25; exClamp(); },
  pan(dx,dy){ const s=EX.cam.D*2*Math.tan(camera.fov*RAD/2)/innerHeight, a=EX.cam.az*RAD, sp=Math.max(.35,Math.sin(EX.cam.pit*RAD));
    EX.tg.x+=(-dx*Math.cos(a)+dy*Math.sin(a)/sp)*s; EX.tg.z+=(-dx*Math.sin(a)-dy*Math.cos(a)/sp)*s; exClamp(); },
  zoom(f){ EX.tg.D*=f; exClamp(); },
  reset(){ EX.tg={x:X(39.3),z:Z(32.6),D:25,pit:50,az:0}; EX.sel=null; },
  flyTo(k){ const p=PLACES[k]; if(!p) return; EX.sel=k; EX.tg.x=X(p.ll[0]); EX.tg.z=Z(p.ll[1]); EX.tg.D=k==='ur'||k==='haran'||k==='babylon'||k==='egypt'||k==='sinai'||k==='nazareth'?3.4:1.5; EX.tg.pit=46; exClamp(); },
  select(k){ EX.sel=k; },
  hover(k){ EX.hover=k; },
  pick(x,y){
    camera.updateMatrixWorld(); const ui=Math.max(.62,innerHeight/1080), R=(PH?54:46)*ui; let best=null,bd=1e9;
    LABELS.forEach(L=>{ if(L.kind!=='place') return; V.copy(L.pos).project(camera); if(V.z>1) return;
      const d=Math.hypot((V.x+1)/2*innerWidth-x,(1-V.y)/2*innerHeight-y); if(d<R&&d<bd){ bd=d; best=L.k; } });
    return best;
  }
};
J.resize=function(){ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); };

const tmp={x:0,y:0,z:0}, V=new T.Vector3(), focusPt=new T.Vector3();
J.render=function(renderer,now){
  if(!base) return;
  const dt=Math.min(.05,Math.max(0,(now-(lastNow||now))/1000)); lastNow=now;
  const calmOnly=reduced()||PH&&root.classList.contains('calm');
  const T0=(now-t0)/1000; U.uTime.value=T0;
  // tour
  if(tour&&!held&&!flight&&!EX.on&&tourIdx<tour.list.length-1&&now-tourArrive>tour.dwell&&!reduced()){ tourIdx++; const nx=tour.list[tourIdx]; cur=nx; litT=nx.lit; dimT=nx.dim; startFlight(nx); tourArrive=now; }
  if(EX.on){ const k=1-Math.exp(-dt*5.5), c=EX.cam, g=EX.tg; c.x+=(g.x-c.x)*k; c.z+=(g.z-c.z)*k; c.pit+=(g.pit-c.pit)*k; c.az+=(g.az-c.az)*k; c.D=Math.exp(Math.log(c.D)+(Math.log(g.D)-Math.log(c.D))*k); }
  else stepFlight(now);
  const b=EX.on?EX.cam:(flight?flight.now:base);
  // a soft vignette while the camera travels
  { const fs=flight&&!EX.on?clamp((now-flight.t)/flight.dur,0,1):0; const vt=flight&&!EX.on?.15+.85*Math.sin(Math.PI*fs):0; vigV+=(vt-vigV)*(1-Math.exp(-dt*6)); if(vigEl){ const v=(vigV*.9).toFixed(2); if(vigEl._v!==v){ vigEl._v=v; vigEl.style.opacity=v; } } }
  // drift and pointer
  smx+=(mx-smx)*(1-Math.exp(-dt*3)); smy+=(my-smy)*(1-Math.exp(-dt*3));
  drS+=((EX.on?0:(cur?cur.dr:.4))-drS)*(1-Math.exp(-dt*1.4));
  const dr=calmOnly?0:drS;
  const drx=Math.sin(T0*.11)*.035*b.D*dr, drz=Math.cos(T0*.083)*.03*b.D*dr, daz=Math.sin(T0*.07)*4*dr+((calmOnly||EX.on)?0:smx*1.6), dpt=Math.sin(T0*.05)*1.5*dr+(calmOnly?0:-smy*1.0);
  const D=b.D, pit=clamp(b.pit+dpt,6,86)*RAD, az=(b.az+daz)*RAD, hx=Math.sin(az), hz=-Math.cos(az), fy=b.fy||0, tx=b.x+drx+hx*D*fy, tz=b.z+drz+hz*D*fy;
  const gy=hAtXZ(tx,tz)*.85;
  camera.position.set(tx-hx*D*Math.cos(pit),gy+D*Math.sin(pit),tz-hz*D*Math.cos(pit));
  camera.lookAt(tx,gy,tz); if(b.roll) camera.rotateZ(b.roll*RAD); camera.updateMatrixWorld();
  if(TR){ TU.uReady.value=(!TERR.failed&&TERR.loaded>=TERR.need)?clamp((now-TERR.fadeAt)/1200,0,1):0; const ma=az+.45, ca=Math.cos(.78); TU.uMoon.value.set(Math.sin(ma)*ca,Math.sin(.78),-Math.cos(ma)*ca); }
  if(J.sky) J.sky.position.copy(camera.position);
  camState.D=D; camState.u=b.u; camState.x=b.x; camState.z=b.z;
  // lit thread
  if(flight&&!EX.on&&flight.follow&&b.u!=null){ lit=b.u; }
  else if(flight&&!EX.on&&!flight.follow&&litT>flight.lit0+.01){ lit=flight.lit0+(litT-flight.lit0)*ease(clamp((now-flight.t)/flight.dur,0,1)); } // the thread draws itself along the way
  else lit+=(litT-lit)*(1-Math.exp(-dt*(calmOnly?20:2.4)));
  let swP=0; if(sweep){ const s0=clamp((now-sweep.t)/sweep.dur,0,1); swP=Math.sin(Math.PI*s0); lit=ease(s0); if(s0>=1){ sweep=null; lit=litT; } }
  mGlow.uniforms.uGlow.value=1+.9*swP; mGlow.uniforms.uA.value=.75+.25*swP;
  dim+=(dimT-dim)*(1-Math.exp(-dt*3)); sectV+=(sectT-sectV)*(1-Math.exp(-dt*3));
  { const lt=(EX.on||held||openLvl===0)?1:(openLvl===2?.04:.3); lineK+=(lt-lineK)*(1-Math.exp(-dt*(calmOnly?20:3))); LINEMATS.forEach(q=>{ q[0].uniforms.uA.value=q[1]*lineK*(q[2]?bK*sstep(.6,2.6,D):1); }); bK+=(bT-bK)*(1-Math.exp(-dt*8)); }
  const lm=lit>=.998?2:lit;
  threadMats.forEach(m=>{ m.uniforms.uLit.value=lm; m.uniforms.uDim.value=dim; });
  const bufH=renderer.getDrawingBufferSize(tmpV2).y, pr=renderer.getPixelRatio(), ui=Math.max(.62,innerHeight/1080);
  U.uRes.value.copy(tmpV2);
  mTrace.uniforms.uA.value=.55*sstep(8,22,D);
  const wsc=pr*ui; mTrace.uniforms.uWidth.value=(PH?10:12)*wsc; mGlow.uniforms.uWidth.value=(PH?30:44)*wsc; mCore.uniforms.uWidth.value=(PH?6:7)*wsc;
  // sprite sizes are fixed on screen: world size = pixels / screen height * view height at that distance
  const vh=2*Math.tan(camera.fov*RAD/2);
  const sz=(px,p)=>px/innerHeight*vh*camera.position.distanceTo(p);
  // head of the thread
  if(lit>.003&&lit<.997){ const t=threadAt(lit,tmp); V.set(t.x,t.y+.01,t.z); head.position.copy(V); const s=sz(70*ui,V); head.scale.set(s,s,1); head.material.opacity=1; } else head.material.opacity=0;
  // knot at the manger
  { const t=threadAt(1,tmp); V.set(t.x,t.y,t.z); knot.position.copy(V); const kk=sstep(.95,1,lit>=.998?1:lit)*(.9+.1*Math.sin(T0*2)); const s=sz((cur&&cur.fy>.6&&D<2?190:110)*ui,V); knot.scale.set(s,s,1); knot.material.opacity=kk*(D<14?1:.7); }
  // section rings
  secDots.forEach((sp,i)=>{ const a=['jerusalem','babylon','bethlehem2'][i]; const t=threadAt(ANCH[a],tmp); V.set(t.x,t.y+.02,t.z); sp.position.copy(V); const s=sz(64*ui,V); sp.scale.set(s,s,1); sp.material.opacity=sectV*.95; });
  // labels
  { const ld=(held||EX.on)?1:0; lblDim+=(ld-lblDim)*(1-Math.exp(-dt*(ld>lblDim?3.5:10))); } // captions belong to the map stop only; they leave quickly when the screen's words come in
  focusPt.set(tx,0,tz); let fk=null,fd=1e9;
  // while the big place name is on screen (the fly-in title), small labels that sit under it are hidden
  if(now-avT>250){ avT=now; avoid=[]; if(!EX.on){ ['.hud','.scene.cur .band','.scene.cur .stoptitle','.scene.cur .s4btns','.scene.cur .k4'].forEach(sel=>{ const e=document.querySelector(sel); if(e){ const r=e.getBoundingClientRect(); if(r.width>0&&r.height>0) avoid.push(r); } }); } }
  const hitAvoid=(x0,y0,x1,y1)=>{ for(const r of avoid){ if(x1>r.left-12&&x0<r.right+12&&y1>r.top-8&&y0<r.bottom+8) return 1; } return 0; };
  let flyR=null; { const fe=document.getElementById('flyin'); if(fe&&fe.classList.contains('on')){ const ft=fe.querySelector('.fyt'); if(ft){ const r=ft.getBoundingClientRect(); if(r.width>0&&r.height>0) flyR=r; } } }
  if(J.labelsReady){
    LABELS.forEach(L=>{ if(L.kind!=='place') return; const d=Math.hypot(L.pos.x-b.x,L.pos.z-b.z); if(d<fd){fd=d;fk=L;} });
    const camD=D;
    const DC={};
    if(EX.on){ const ui2=Math.max(.62,innerHeight/1080), sh=[]; const order=EX.sel?[EX.sel].concat(EXPRI.filter(k=>k!==EX.sel)):EXPRI;
      order.forEach(k=>{ const L=LABELS.find(l=>l.kind==='place'&&l.k===k); if(!L) return; V.copy(L.pos).project(camera);
        const sx=(V.x+1)/2*innerWidth, sy=(1-V.y)/2*innerHeight; let hide=false;
        for(const q of sh){ if(Math.abs(q.x-sx)<210*ui2&&Math.abs(q.y-sy)<52*ui2){ hide=true; break; } }
        if(!hide) sh.push({x:sx,y:sy}); DC[k]=hide?1:0; }); }
    const eraR=[]; if(sectT>.5&&!EX.on) LABELS.forEach(L=>{ if(L.kind==='sec'&&L.vis>.2&&L.ok){ V.copy(L.pos).project(camera); const sx=(V.x+1)/2*innerWidth, sy=(1-V.y)/2*innerHeight, ww=L.name.material.map.image.width*ui, hh=L.hN*ui; eraR.push([sx-ww/2,sy-hh/2,sx+ww/2,sy+hh/2]); } });
    LABELS.forEach(L=>{
      if(L.kind==='sec'){ { const en=ERA_NDC[L.idx]; V.set(en[0],en[1],.5).unproject(camera); V.sub(camera.position); if(V.y<-.05){ const k=(.02-camera.position.y)/V.y; L.pos.set(camera.position.x+V.x*k,.02,camera.position.z+V.z*k); L.ok=1; } else L.ok=0; } L.vis+=((sectT>.5?1:0)-L.vis)*(1-Math.exp(-dt*4)); V.copy(L.pos).project(camera); { const sx=(V.x+1)/2*innerWidth, sy=(1-V.y)/2*innerHeight, ww=L.name.material.map.image.width*ui, hh=L.hN*ui; L.ha=(L.ha||0)+(hitAvoid(sx-ww/2,sy-hh/2,sx+ww/2,sy+hh/2)-(L.ha||0))*(1-Math.exp(-dt*8)); }
        const s=sz(L.hN*ui,L.pos); L.name.position.copy(L.pos); L.name.center.set(.5,.5); L.name.scale.set(s*L.name.material.map.image.width/L.hN,s,1); L.name.material.opacity=L.vis*(1-(L.ha||0))*(L.ok?1:0); return; }
      const mxD=(EX.on&&L.kind==='place')?70:L.maxD; const want=(camD<=mxD&&camD>=L.minD)?1:0; const fade=L.kind==='place'?(want*sstep(mxD*1.0,mxD*.82,camD)):(want*sstep(L.maxD,L.maxD*.8,camD)*sstep(L.minD*.9,L.minD*1.1+.01,camD));
      L.vis+=(fade-L.vis)*(1-Math.exp(-dt*5));
      const px=.62*ui; // screen pixels per label pixel
      const sN=sz(L.hN*px,L.pos), wN=sN*L.name.material.map.image.width/L.hN;
      // a label that would be cut off by the edge of the screen is not drawn at all
      V.copy(L.pos).project(camera); const hw=wN/(vh*camera.position.distanceTo(L.pos)*camera.aspect), ef=clamp((1-(Math.abs(V.x)+hw))/.04,0,1);
      let ovT=0; if(flyR&&L.k!==hiddenKey){ const sx=(V.x+1)/2*innerWidth, sy=(1-V.y)/2*innerHeight, ww=L.name.material.map.image.width*px, hh=L.hN*px, pl=L.kind==='place', rr=pl?26*ui:0;
        const x0=pl&&L.side==='r'?sx-rr:(pl&&L.side==='l'?sx-ww-rr:sx-ww/2), x1=pl&&L.side==='r'?sx+ww+rr:(pl&&L.side==='l'?sx+rr:sx+ww/2), y0=sy-rr-hh, y1=sy+rr+hh;
        if(x1>flyR.left-30&&x0<flyR.right+30&&y1>flyR.top-20&&y0<flyR.bottom+45) ovT=1; }
      if(!ovT&&!EX.on&&avoid.length){ const sx=(V.x+1)/2*innerWidth, sy=(1-V.y)/2*innerHeight, ww=L.name.material.map.image.width*px, hh=L.hN*px, pl=L.kind==='place', rr=pl?26*ui:0;
        const x0=pl&&L.side==='r'?sx-rr:(pl&&L.side==='l'?sx-ww-rr:sx-ww/2), x1=pl&&L.side==='r'?sx+ww+rr:(pl&&L.side==='l'?sx+rr:sx+ww/2); if(hitAvoid(x0,sy-rr-hh,x1,sy+rr+hh)) ovT=1; }
      if(!ovT&&eraR.length){ const sx=(V.x+1)/2*innerWidth, sy=(1-V.y)/2*innerHeight, ww=L.name.material.map.image.width*px, hh=L.hN*px, pl=L.kind==='place', rr=pl?26*ui:0; // a place name never sits under an era box
        const x0=pl&&L.side==='r'?sx-rr:(pl&&L.side==='l'?sx-ww-rr:sx-ww/2), x1=pl&&L.side==='r'?sx+ww+rr:(pl&&L.side==='l'?sx+rr:sx+ww/2), y0=sy-rr-hh, y1=sy+rr+hh;
        for(const r of eraR){ if(x1>r[0]-10&&x0<r[2]+10&&y1>r[1]-8&&y0<r[3]+8){ ovT=1; break; } } }
      L.ho=(L.ho||0)+(ovT-(L.ho||0))*(1-Math.exp(-dt*8)); const hf=1-L.ho;
      L.hd=(L.hd||0)+((DC[L.k]||0)-(L.hd||0))*(1-Math.exp(-dt*8)); const hdf=L.kind==='place'?1-L.hd:1;
      L.name.scale.set(wN,sN,1); L.name.material.opacity=L.vis*ef*lblDim*(L.kind==='country'?.9*bK:(L.kind==='water'?.8:(EX.on?((L.k===EX.sel||L.k===EX.hover)?1:.88):(L===fk?1:.6))))*hf*hdf; L.name.position.copy(L.pos);
      const SAFE=(spr,ww)=>{ if(ww>innerWidth*.9) return; const sx=(V.x+1)/2*innerWidth; let left=sx-spr.center.x*ww; const lo=innerWidth*.05, hi=innerWidth*.95; if(left+ww>hi) left=hi-ww; if(left<lo) left=lo; spr.center.x=(sx-left)/ww; };
      if(L.kind==='place'){
        const r=26*ui; // marker radius in screen pixels
        const mk=sz((EX.on?((L.k===EX.sel||L.k===EX.hover)?62:46):34)*ui,L.pos); L.mark.scale.set(mk,mk,1); L.mark.position.copy(L.pos); L.mark.material.opacity=L.vis*.95*hf;
        const isF=(L===fk&&D<7)?1:0; L.focus+=(isF-L.focus)*(1-Math.exp(-dt*4));
        const nPx=L.hN*px, sPx=L.sub?L.sub.material.map.image.height*px:0;
        if(L.side==='b'){ L.name.center.set(.5,1+ r/nPx*.55); } else if(L.side==='l'){ L.name.center.set(1.08,.5); } else if(L.side==='r'){ L.name.center.set(-.08,.5); } else { L.name.center.set(.5,-r/nPx*.55); }
        if(L.sub){ const sS=sz(sPx,L.pos), wS=sS*L.sub.material.map.image.width/L.sub.material.map.image.height; L.sub.scale.set(wS,sS,1); L.sub.position.copy(L.pos);
          if(L.side==='b') L.sub.center.set(.5,1+(r*.55+nPx*.82)/sPx); else if(L.side==='l'){ L.sub.center.set(1.08,1+(nPx*.42)/sPx); } else if(L.side==='r'){ L.sub.center.set(-.08,1+(nPx*.42)/sPx); } else L.sub.center.set(.5,-(r*.55+nPx*.82)/sPx);
          L.sub.material.opacity=L.focus*L.vis*lblDim*(L.k===hiddenKey?0:1)*((EX.on||hiddenKey==null)?1:0)*hf*hdf; } // while a stop's own line is on screen, no other place's line shows
        SAFE(L.name,L.name.material.map.image.width*px); if(L.sub) SAFE(L.sub,L.sub.material.map.image.width*px);
        if(L.k===hiddenKey) L.name.material.opacity=0;
      } else { L.name.center.set(.5,.5); SAFE(L.name,L.name.material.map.image.width*px); }
    });
  }
  // stars show up as the last screen lifts away
  stMat.opacity=.12+.85*sstep(10,50,D);
  renderer.render(scene,camera);
};
const tmpV2=new T.Vector2();
J.screenOf=function(u){ const p=threadAt(u,{x:0,y:0,z:0}); const v=new T.Vector3(p.x,p.y,p.z).project(camera); return {x:Math.round((v.x+1)/2*innerWidth),y:Math.round((1-v.y)/2*innerHeight)}; };
J.ok=true;
})();
