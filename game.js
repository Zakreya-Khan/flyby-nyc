import * as T from "three";
const $ = (id) => document.getElementById(id),
  V = T.Vector3,
  pi = Math.PI,
  { cos, sin, abs, max, min, floor, round } = Math,
  clamp = (x, a, b) => min(b, max(a, x));
let seed = 3724;
function rand() {
  return (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const pick = (a) => a[floor(rand() * a.length)],
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(60, 1, 0.32, 4600),
  renderer = new T.WebGLRenderer({ antialias: true });
document.body.prepend(renderer.domElement);
function resize() {
  cam.aspect = innerWidth / innerHeight;
  cam.fov = cam.aspect < 1 ? 76 : 60;
  cam.updateProjectionMatrix();
  renderer.setPixelRatio(min(devicePixelRatio, 1.6, 1800 / innerWidth));
  renderer.setSize(innerWidth, innerHeight);
}
onresize = resize;
resize();
function mesh(geo, mat, parent = scene) {
  let m = new T.Mesh(geo, mat);
  parent.add(m);
  return m;
}
const env = { night: { value: 0 }, day: { value: 0 }, clock: { value: 0 } };
let sky = mesh(
  new T.SphereGeometry(3300, 48, 32),
  new T.ShaderMaterial({
    uniforms: env,
    side: T.BackSide,
    depthWrite: false,
    vertexShader:
      "varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `
varying vec3 v;
uniform float night,day;float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.54);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
vec3 d=normalize(v);
float h=max(0.,d.y);
vec3 c=mix(vec3(1.,.77,.58),vec3(.92,.65,.68),smoothstep(0.,.21,h));
c=mix(c,vec3(.26,.46,.74),smoothstep(.12,.57,h));
float a=distance(d,normalize(vec3(.43,.153,-1.)));
c+=vec3(.19,.16,.04)*exp(-a*4.)+vec3(.22,.23,.11)*exp(-a*14.);
vec2 uv=d.xz/(h+.04)*vec2(1.6,5.);
float n=noise(uv)*.54+noise(uv*2.7)*.27+noise(uv*6.)*.13+noise(uv*14.)*.06;
c=mix(c,vec3(1.,.85,.76),smoothstep(.53,.72,n)*.76*smoothstep(.04,.17,h));
c=mix(c,vec3(1.,1.,.87),1.-smoothstep(.038,.041,a));
vec3 blue=mix(vec3(.86,.92,1.),vec3(.18,.51,.86),smoothstep(0.,.49,h))+smoothstep(.55,.78,n)*.33;
vec3 dark=mix(vec3(.21,.17,.3),vec3(.024,.046,.14),smoothstep(0.,.36,h))+step(.998,hash(floor(d.xy*390.)))*.72;
c=mix(mix(c,blue,day),dark,night);c+=smoothstep(.029,.027,a)*vec3(.86,.91,1.)*(day+night);
gl_FragColor=vec4(c,1.);}`,
  }),
);
import entries from "./entries.png";
import heritage from "./heritage.png";
import retailPhoto from "./retail.png";
import apartment from "./facade.png";
import roadColor from "./worn_asphalt_diff.jpg";
import roadNormal from "./worn_asphalt_nor_gl.jpg";
import pathColor from "./concrete_pavement_diff.jpg";
import pathNormal from "./concrete_pavement_nor_gl.jpg";
const loader = new T.TextureLoader();
for (let [key, url] of Object.entries({
  entries,
  heritage,
  retailPhoto,
  apartment,
  roadColor,
  roadNormal,
  pathColor,
  pathNormal,
})) {
  let texture = loader.load(url);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  env[key] = { value: texture };
}
const mirror = new T.PerspectiveCamera(),
  puddle = new T.WebGLRenderTarget(600, 344, { minFilter: T.LinearFilter });
Object.assign(env, {
  mirrorMap: { value: null },
  mirrorVP: { value: new T.Matrix4() },
  reflecting: { value: 0 },
  wet: { value: 0 },
});
function reflection() {
  if (p.y > 34) {
    env.wet.value = 0;
    return;
  }
  env.wet.value = 1 - smooth(15, 34, p.y);
  mirror.copy(cam);
  mirror.position.y = 0.26 - cam.position.y;
  let d = cam.getWorldDirection(new V());
  d.y *= -1;
  mirror.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
  mirror.up.y *= -1;
  mirror.lookAt(mirror.position.clone().add(d));
  mirror.far = 410;
  mirror.updateProjectionMatrix();
  mirror.updateMatrixWorld();
  env.mirrorVP.value.multiplyMatrices(
    mirror.projectionMatrix,
    mirror.matrixWorldInverse,
  );
  env.reflecting.value = 1;
  env.mirrorMap.value = null;
  renderer.setClearColor(
    env.night.value ? 0x182449 : env.day.value ? 0xafdaff : 0xffd2af,
  );
  renderer.setRenderTarget(puddle);
  renderer.render(cityGroup, mirror);
  renderer.setRenderTarget(null);
  env.reflecting.value = 0;
  env.mirrorMap.value = puddle.texture;
}
function smooth(a, b, x) {
  let t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
let walls = new T.ShaderMaterial({
  defaultAttributeValues: { spec: [0, 0, 0, 0] },
  uniforms: env,
  vertexShader: `attribute vec4 spec;attribute vec3 tint;attribute float kind;attribute vec2 span;
varying vec3 c,p,n;varying float k;varying vec2 panel;varying vec4 meta;
void main(){meta=spec;panel=span;c=tint;p=position;n=normal;k=kind;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
  fragmentShader: `
varying vec3 c,p,n;varying float k;varying vec2 panel;varying vec4 meta;
uniform float night,day,reflecting,wet;
uniform sampler2D entries,foliage,shadowTex,apartment,heritage,retailPhoto,roadColor,roadNormal,pathColor,pathNormal,mirrorMap;
uniform mat4 lightMatrix,mirrorVP;
float hash21(vec2 v){vec3 p3=fract(v.xyx*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float shade(){
vec3 u=(lightMatrix*vec4(p+n*.27,1.)).xyz*.5+.5;
float edge=max(abs(u.x-.5),abs(u.y-.5));
if(edge>.495||night>.5||reflecting>.5)return 0.;
float occ=0.;
for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
float d=texture2D(shadowTex,u.xy+vec2(float(i),float(j))/2048.).x;
occ+=step(d+.00017,u.z);}
return (1.-smoothstep(.34,.494,edge))*occ/9.;}
vec3 atlas(sampler2D tex, vec2 uv, vec2 tile,vec2 grid){
vec2 coords=(tile+.007+fract(uv)*.986)/grid;
return textureGrad(tex,coords,dFdx(uv)/grid,dFdy(uv)/grid).rgb;}
void main(){
float dist=distance(cameraPosition,p);
if(k>14.5&&dist<112.)discard;
if(k>9.5&&k<14.5){
float q=floor(k+.1)-10.;
vec4 tree=texture2D(foliage,(vec2(mod(q,2.),floor(q/2.))+.006+panel*.988)*.5);
if(tree.a<.48)discard;
vec3 rgb=tree.rgb*vec3(.92,.82,.67)*(.5+.43*panel.y)*(1.-night*.78);
gl_FragColor=vec4(mix(rgb,vec3(.58,.54,.54),min(.33,dist*.0014)),1.);return;}
if(reflecting>.5&&p.y<.32)discard;
if(dist<1.05&&p.y>1.&&p.y<cameraPosition.y+.2&&abs(n.y)<.1)discard;
vec3 albedo=c,emission=vec3(0.),N=n;
vec3 view=normalize(cameraPosition-p);
float l=0.,shine=0.;
bool street=k>4.5&&k<7.5;
bool building=k>.5&&k<2.5&&abs(n.y)<.1;
if(building){
float id=hash21(floor(c.xy*255.+.5)+floor(abs(n.xz)*2.+.1));
float t=panel.y>.5?panel.x:p.x*n.z-p.z*n.x;
float width=panel.y>.5?panel.y:32.;
float bays=max(1.,floor(width/8.6+.5));
float office=step(1.5,k);
float variant=meta.z>1.?floor(meta.x+.5):(office>.5?2.:1.);
float nwindow=max(1.,floor(width/2.85+.5));
vec2 uv=vec2(t*nwindow/(width*4.),(p.y-4.65)/(meta.z>1.?meta.z*3.:10.65));
vec2 cell=floor(uv*vec2(4.,3.));
float light=hash21(cell+id*117.);
vec2 tile=vec2(mod(variant,2.),1.-floor(mod(variant,4.)*.5));
vec3 wall=variant>3.5?atlas(heritage,uv,tile,vec2(2.)):atlas(apartment,uv,tile,vec2(2.));
vec2 inside=abs(fract(uv*vec2(4.,3.))-.5);
float pane=(1.-smoothstep(.22,.285,inside.x))*(1.-smoothstep(.31,.38,inside.y));
if(office>.5)pane=(1.-smoothstep(.42,.5,inside.x))*(1.-smoothstep(.36,.44,inside.y));
wall*=mix(vec3(1.),c*1.36,.34);
wall*=mix(1.,.69+light*.54,pane);
vec3 ref=reflect(-view,n);
float fres=pow(1.-max(0.,dot(n,view)),3.);
float sky=clamp(.48+.61*ref.y,0.,1.);
wall+=vec3(.20,.25,.32)*pane*sky*(fres+.15);
wall+=vec3(.3,.14,.035)*office*pow(max(0.,dot(ref,normalize(vec3(.43,.15,-1.)))),24.);
emission=pane*step(.91-night*.24,light)*mix(vec3(.8,.46,.21),vec3(.74,.84,1.),step(.7,hash21(cell)))*(.17+.62*night)*(.37+.89*wall.r)*(.74+.4*hash21(cell+13.));
float kind=floor(meta.y+.5);
if(p.y<4.65&&width>3.91&&kind>.5){
float key=floor(meta.w+.5);
float unit=floor(t*bays/width);
float known=unit<4.?mod(floor((key+.19)/pow(10.,unit)),10.):9.;
key=floor(key/10000.);
float f=known<8.?known:mod(key+unit*3.,8.);
vec2 st=vec2(fract(t*bays/width),clamp((p.y-.21)/3.46,.002,.998));
float frame=abs(st.x-.5);
float val=hash21(vec2(key,unit));
vec3 trim=mix(vec3(.18,.125,.1),vec3(.55,.51,.47),val);
float mode=mod(floor(key/100.)+unit,9.);
vec2 coord=st;
if(mode<3.)coord.x=1.-coord.x;
coord.x=clamp((coord.x-.5)*(.57+.43*val)+.5,.001,.998);
vec3 shop=atlas(retailPhoto,coord,vec2(mod(f,2.),3.-floor(f*.5)),vec2(2.,4.));
if(kind==2.&&f==3.){
 float zone=mod(key+unit*5.,7.);
 if(zone<2.)shop=atlas(entries,vec2(coord.x,coord.y*.735+.039),vec2(0.,1.),vec2(2.,4.));
 else if(zone<4.)shop=atlas(retailPhoto,vec2(.18+coord.x*.64,.04+coord.y*.89),vec2(1.,0.),vec2(2.,4.));
 else if(zone<5.)shop=atlas(retailPhoto,vec2(coord.x*.57,.14+coord.y*.85),vec2(1.,2.),vec2(2.,4.));
}
if(kind==1.){
float off=t-width*.5;
vec2 door=vec2(clamp(off/3.35+.5,.001,.999),clamp((p.y-.26)/3.16,.001,.999));
vec3 home=atlas(entries,vec2(.265+.46*door.x,.713*door.y),vec2(0.,0.),vec2(2.,4.));
if(abs(off)<1.42&&p.y<3.55)wall=home*mix(vec3(.74,.82,.76),vec3(1.1,.82,.64),val);
else if(p.y<.86)wall=trim*.7;
emission*=.2;
}else{
if(kind==3.||kind==5.)shop=atlas(entries,st,vec2(0.,2.),vec2(2.,4.));
if(kind==4.)shop=atlas(entries,st,vec2(1.,3.),vec2(2.,4.));
if(kind==2.&&known>8.&&mode>6.&&f!=2.)shop=atlas(entries,vec2(coord.x,coord.y*.73),vec2(0.,1.),vec2(2.,4.));
if(kind==2.&&known>8.&&mode<1.)shop=atlas(entries,vec2(coord.x,coord.y*.68),vec2(1.,0.),vec2(2.,4.));
float finish=hash21(vec2(key+16.,unit+4.));
shop*=mix(vec3(.67,.83,.99),vec3(1.17,.96,.70),val);
if(kind==2.){
float tone=dot(shop,vec3(.21,.71,.08));
shop=mix(vec3(tone),shop,.53+finish*.73);
float glassMask=1.-smoothstep(.39,.5,frame);
vec3 reflection=vec3(.17,.23,.31)*(.45+.55*sky);
shop=mix(shop,reflection,glassMask*(.06+.29*finish+.33*fres));
}
float mullion=step(.491,frame);
if(val>.56)mullion+=step(.489,abs(fract(st.x*(3.+mod(key,4.)))-.5));
if(mullion>.5)shop=trim*.39;
wall=shop*(.65+.35*smoothstep(.0,.09,st.y))+vec3(.105,.135,.18)*fres;
emission=shop*shop*vec3(.45,.35,.29)*(.69+night*1.8);
if(p.y>3.62){wall=trim*.47;emission=vec3(0.);}
}
}
albedo=wall*(.88+.12*smoothstep(0.,20.,p.y));
} else if(street){
vec2 uv=p.xz/6.7;
vec3 grit=texture2D(roadColor,uv).rgb;
vec3 bump=texture2D(roadNormal,uv).rgb*2.-1.;
float patternA=texture2D(roadColor,uv*.37+.17).r;
float puddle=smoothstep(.22,.39,patternA+grit.r*.19);
if(k>5.5&&k<6.5){
uv=p.xz/4.6;
albedo=texture2D(pathColor,uv).rgb*vec3(.88,.88,.87);
bump=texture2D(pathNormal,uv).rgb*2.-1.;
shine=.055;
}else{
albedo=grit*vec3(.70,.74,.80)*(.94+patternA*.38);
shine=.071+.17*puddle;
if(k>6.5)albedo=mix(albedo,c*(.46+grit.r*1.1),smoothstep(.10,.25,grit.r));
}
N=normalize(vec3(bump.x*.47,1.,bump.y*.47));
if(wet>.01&&reflecting<.5){
vec4 clip=mirrorVP*vec4(p,1.);
vec2 coord=clip.xy/clip.w*.5+.5;
coord+=bump.xy*mix(.046,.009,puddle);
vec3 reflected=texture2D(mirrorMap,coord).rgb;
emission+=reflected*shine*wet*(.33+pow(1.-abs(view.y),2.)*1.32);
}
} else if(k< -5.5){
 float idx=floor(-k-5.5);
 vec2 cell=vec2(mod(idx,4.),floor(idx/4.));
 vec2 uv=(cell+vec2(.23,.15)+panel*vec2(.54,.68))/vec2(4.,3.);
 vec3 interior=atlas(heritage,uv,vec2(0.,1.),vec2(2.));
 vec3 reflected=reflect(-view,n);
 vec2 facadeUV=reflected.xy*.6+reflected.zy*.47;
 vec3 skyline=atlas(heritage,facadeUV,vec2(1.,0.),vec2(2.));
 albedo=(interior*.78+c*.21+skyline*.19)*(.54+.46*smoothstep(0.,.12,min(panel.x,1.-panel.x)));
 emission=vec3(.12,.16,.21)*smoothstep(.08,.83,reflected.y)+interior*vec3(1.,.63,.24)*night*step(.6,hash21(vec2(idx,2.)));
} else if(k< -3.5){emission=c*.92;}
else if(k< -2.5){albedo*=.82+texture2D(pathColor,p.xz*.08).rgb*.35;}
else if(k>7.5&&k<9.5){albedo*=.44+.85*texture2D(pathColor,p.xz*.63+p.yy*.24).rgb;}
vec3 sun=normalize(vec3(.75,.65,-.52));
float shadow=dist<970.?shade():0.;
l=max(0.,dot(N,sun))*(1.-shadow);
vec3 ambient=mix(vec3(.74,.78,.86),vec3(.93,.97,1.03),day)*(.96+.07*N.y);
ambient*=1.-.16*shadow;
vec3 col=albedo*(ambient+mix(vec3(.72,.46,.24),vec3(.53,.49,.45),day)*l);
col=mix(col,col*vec3(.22,.29,.44),night)+emission;
if(street&&night>.5)col+=albedo*vec3(.35,.24,.155)*(.55+.45*cos(p.z*.196+p.x*.203));
col=clamp((col-.22)*1.046+.22,0.,1.);
if(k>8.5&&k<9.5)col*=.65;
vec3 haze=mix(vec3(.74,.65,.67),vec3(1.,.775,.62),smoothstep(90.,1000.,dist));
haze=mix(mix(haze,vec3(.80,.88,.97),day),vec3(.17,.15,.26),night);col=mix(col,haze,1.-exp(-dist*.00096));
gl_FragColor=vec4(col,1.);}`,
});
let spans = [],
  glazing = [];

let pos = [],
  norm = [],
  tint = [],
  kind = [],
  indices = [],
  solid = [],
  blocks = [];
let cube = new T.BoxGeometry(),
  colors = {};
function box(x, y, z, w, h, d, color, k = 0, collide = false, geo = cube) {
  if (k <= -6) glazing.push(pos.length / 3);
  let C = (colors[color] ??= new T.Color(color).convertLinearToSRGB()),
    a = geo.attributes,
    b = pos.length / 3;
  for (let i = 0; i < a.position.count; i++) {
    pos.push(
      x + w * a.position.getX(i),
      y + h * a.position.getY(i),
      z + d * a.position.getZ(i),
    );
    norm.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i));
    tint.push(C.r, C.g, C.b);
    kind.push(k);
  }
  for (let i of geo.index.array) indices.push(b + i);
  if (collide)
    solid.push({ x, z, w: w / 2, d: d / 2, h: y + h / 2, b: y - h / 2 });
}
function flush() {
  let g = new T.BufferGeometry();
  for (let [n, a] of Object.entries({
    position: pos,
    normal: norm,
    tint,
    kind,
  }))
    g.setAttribute(n, new T.Float32BufferAttribute(a, n == "kind" ? 1 : 3));
  g.setIndex(indices);
  mesh(g, walls);
  pos = [];
  norm = [];
  tint = [];
  kind = [];
  indices = [];
}
const cyl = new T.CylinderGeometry(0.5, 0.5, 1, 12),
  cone = new T.CylinderGeometry(0, 0.5, 1, 12),
  leaf = new T.DodecahedronGeometry(0.5);
leaf.setIndex(
  Array.from({ length: leaf.attributes.position.count }, (_, i) => i),
);
function tank(x, y, z) {
  for (let i of [-2, 2])
    for (let j of [-2, 2]) box(x + i, y + 2, z + j, 0.45, 4, 0.45, 0x272633);
  box(x, y + 7, z, 7, 7, 7, 0x955839, 0, false, cyl);
  for (let j = 4; j < 11; j += 2)
    box(x, y + j, z, 7.15, 0.24, 7.15, 0x392f32, 0, false, cyl);
  box(x, y + 11.7, z, 8, 2.6, 8, 0x443c42, 0, false, cone);
}
// Local grid in meters, aligned with Fifth Avenue. Origin near Empire State.
const { B, L, P, S, T: trees, N, details, taxBlocks } = CITYDATA;
function fingerprint(v) {
  let h = 2166136261;
  for (let i = 0; i < v.length; i++)
    h = Math.imul(h ^ v.charCodeAt(i), 16777619);
  return h >>> 0;
}
function character(b, id) {
  const [
    address,
    cls,
    shops,
    floors,
    zone,
    material,
    roof,
    fronts,
    biz,
    district,
    style,
  ] = details[id];
  let name = N[zone][0],
    area = name + " " + district,
    year = b.year,
    rng = fingerprint(address + id),
    variety = rng % 100;
  let village = /Greenwich|West Village|East Village/.test(area),
    soho = /SoHo|Tribeca/.test(area),
    heights = /Heights|Harlem|Inwood|Upper West|Upper East/.test(area),
    downtown = /Financial|Midtown|Battery Park City/.test(area),
    chinatown = /Chinatown/.test(area);
  let kind = 0;
  if (/Brownstone/.test(material)) kind = 5;
  else if (/Cast Iron/.test(material)) kind = 4;
  else if (/Limestone|Granite|Marble|^Stone/.test(material))
    kind = /Deco|Modern/.test(style) || b.h > 54 ? 6 : 1;
  else if (/Buff|Tan|Yellow/.test(material)) kind = 7;
  else if (/Brick/.test(material))
    kind = year > 1947 ? 7 : variety < 47 ? 0 : 3;
  else if (
    (year > 1984 && b.h > 31) ||
    (year > 1953 && cls[0] == "O") ||
    (b.h > 165 && year > 1950)
  )
    kind = 2;
  else if (/Deco/.test(style) || (downtown && b.h > 61 && year < 1950))
    kind = 6;
  else if (soho && year < 1930) kind = variety < 59 ? 4 : 3;
  else if ((heights || village) && year < 1910 && b.h < 23)
    kind = variety < 62 ? 5 : 0;
  else if (year >= 1945 && year < 1990) kind = 7;
  else if (heights && b.h > 25) kind = variety < 58 ? 1 : 7;
  else if (village || chinatown || /Lower East/.test(area))
    kind = variety < 70 ? 3 : 0;
  else kind = [0, 1, 3, 7, 1][rng % 5];
  let use = shops ? 2 : /^[OHJY]/.test(cls) ? 3 : /^[EGF]/.test(cls) ? 4 : 1;
  let rise =
    floors >= 2
      ? clamp((b.h - 4.65) / (floors - 1), 2.85, 4.8)
      : kind === 4
        ? 4.4
        : kind == 2
          ? 3.94
          : 3.37;
  let tint = new T.Color(
    [
      0xc17150, 0xd3c6b2, 0x7096ab, 0xa47a63, 0xe3e4dd, 0xad7759, 0xb9ae99,
      0xc39868,
    ][kind],
  );
  tint.multiplyScalar(0.63 + (rng % 137) / 268);
  Object.assign(b, {
    id,
    address,
    cls,
    zone,
    district,
    kind,
    use,
    rise,
    fronts,
    biz,
    rng,
    roof,
    style,
    col: tint.getHex(),
    chinatown,
    soho,
  });
}
function faceInfo(b, i) {
  let main = b.fronts.includes(i),
    idx = b.fronts.indexOf(i);
  let type = 0;
  if (main) {
    type = b.use;
    if (b.use === 1 && idx > 0) type = 0;
    if (b.use === 3 && idx > 0) type = 5;
  }
  // Store four indexed storefronts in the low digits of a per-face seed.
  let key = (1 + ((b.rng + i * 17) % 703)) * 10000;
  if (type === 2)
    for (let bay = 0; bay < 4; bay++) {
      let title = b.biz[idx + bay * b.fronts.length];
      let f = 9;
      if (title) {
        f = /PIZZA|DELI|DINER|BURGER|GRILL|CHICKEN/.test(title)
          ? 1
          : /COFFEE|ESPRESSO|CAFE|BAGEL|BAKERY|JUICE|TEA |DONUT/.test(title)
            ? 6
            : /SUSHI|RAMEN|DUMPLING|JAPAN|NOODLE/.test(title)
              ? 5
              : /MARKET|GROCERY|FRUIT|PRODUCE/.test(title)
                ? 2
                : /BOUTIQUE|CLOTH|FASHION/.test(title)
                  ? 3
                  : /BOOK|WINE|SPIRIT/.test(title)
                    ? 0
                    : [4, 6, 1, 4, 5][fingerprint(title) % 5];
      } else if (b.soho) f = [3, 0, 4, 3, 7][(b.rng + bay) % 5];
      else if (b.chinatown) f = [2, 5, 4, 1][(b.rng + bay) % 4];
      f = details[b.id][11]?.[idx + bay * b.fronts.length] ?? f;
      key += f * 10 ** bay;
    }
  return [b.kind, type, b.rise, key];
}
const signColors = [
  ["#142824", "#f6e1b0"],
  ["#691a21", "#fff1d7"],
  ["#13233b", "#e9ddaf"],
  ["#f2eddf", "#20222b"],
  ["#25211e", "#dfb072"],
  ["#124352", "#fcf4e7"],
  ["#382e30", "#f4e7d5"],
  ["#212226", "#f4f4ee"],
];
let signBatch = [],
  signMaterial = null;
const facePlane = new T.PlaneGeometry(1, 1);
function plaque(x, y, z, angle, w, h, text, id, formal = false) {
  if (!text || signBatch.length >= 256) return;
  signBatch.push({ x, y, z, angle, w, h, text, id, formal });
}
function drawSigns() {
  if (signMaterial) {
    signMaterial.map.dispose();
    signMaterial.dispose();
    signMaterial = null;
  }
  if (signMesh) {
    signMesh.geometry.dispose();
    signMesh = null;
  }
  if (!signBatch.length) return;
  let cv = document.createElement("canvas");
  cv.width = 2048;
  cv.height = 64 * Math.ceil(signBatch.length / 4);
  let ctx = cv.getContext("2d"),
    geometry = [];
  for (let [
    i,
    { x, y, z, angle, w, h, text, id, formal },
  ] of signBatch.entries()) {
    let l = (i % 4) * 512,
      t = floor(i / 4) * 64;
    let [base, ink] = signColors[id % 8];
    ctx.fillStyle = base;
    ctx.fillRect(l, t, 512, 64);
    ctx.fillStyle = ink;
    if (id % 4 < 2 && !formal) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.strokeRect(l + 6, t + 5, 500, 54);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let font =
      formal || id % 3 == 0
        ? "Georgia"
        : id % 3 == 1
          ? "Arial"
          : "Helvetica Neue";
    let label =
      formal || id % 4 === 1 || text.length < 9
        ? text.split("").join(" ")
        : text;
    ctx.font = (id % 2 == 0 ? "bold " : "") + (formal ? 34 : 40) + "px " + font;
    if (text.length < 5) ctx.font = "bold 46px Georgia";
    ctx.fillText(label, l + 256, t + 34, 467);
    let g = facePlane.clone();
    g.scale(w, h, 1).rotateY(angle).translate(x, y, z);
    let uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++)
      uv.setXY(
        k,
        (l + 3 + 506 * uv.getX(k)) / 2048,
        1 - (t + 62 - 60 * uv.getY(k)) / cv.height,
      );
    geometry.push(g);
  }
  let tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  signMaterial = new T.MeshBasicMaterial({ map: tex });
  signMesh = mesh(mergeGeometries(geometry), signMaterial, sidewalk);
  for (let g of geometry) g.dispose();
}
let signMesh;
// Greene Street studies. Number of upper window axes, floors above shop, trim, fire escapes.
const studies = {
  69: [4, 4, 0xe0cfad, [0.72]],
  72: [9, 4, 0xe2d8c0, [0.16, 0.84]],
  92: [7, 6, 0xbabbbe, []],
  102: [3, 2, 0xeadfca, []],
  125: [3, 4, 0xe3ded0, [0.5]],
  127: [3, 4, 0x34353c, [0.56]],
  132: [4, 5, 0xd7cbb4, []],
  139: [3, 1, 0x934d39, []],
};
function photoRecord(i) {
  let s = details[i][0],
    n = parseInt(s);
  if (s !== n + " GREENE ST" || !studies[n] || (n === 127 && B[i][2][1] > 2900))
    return 0;
  return n;
}
const shaftGeo = new T.CylinderGeometry(0.47, 0.5, 1, 12);
function studiedFacade(b, piece, X, Z, ax, az, len, board) {
  let rawPiece = piece;
  piece = (u, y, v, w, h, d, color, k = 0) =>
    rawPiece(
      u,
      y,
      v,
      w,
      h,
      d,
      color,
      k || (color === stone || color === metal ? 8 : 0),
    );
  let number = photoRecord(b.id),
    [cols, levels, stone, escapes] = studies[number];
  let w = len / cols,
    mid = len / 2,
    top = number === 139 ? 10 : b.h - 0.32,
    h = (top - 4.65) / levels;
  let metal = number === 127 ? 0x282833 : 0x857f74,
    glass = 0x303941;
  const cylinder = (u, y, v, r, height, c) =>
    oriented(
      X + ax * u - az * v,
      y,
      Z + az * u + ax * v,
      r,
      height,
      r,
      c,
      ax,
      az,
      0,
      shaftGeo,
    );
  const stick = (u, y, v, U, Y, V, r, c) =>
    branch(
      X + ax * u - az * v,
      y,
      Z + az * u + ax * v,
      X + ax * U - az * V,
      Y,
      Z + az * U + ax * V,
      r,
      c,
    );
  function column(u, y, d, r, H) {
    cylinder(u, y + H * 0.5, d, r, H, stone);
    for (let t of [0, H]) {
      piece(u, y + t, d, r * 1.57, 0.23, r * 1.54, stone);
      cylinder(u, y + t + (t ? -0.2 : 0.2), d, r * 1.32, 0.17, stone);
    }
  }
  let fascia = number === 139 ? stone : number === 127 ? 0x222126 : stone;
  piece(mid, 4.12, 0.16, len, 0.99, 0.38, fascia);
  piece(mid, 0.26, 0.15, len, 0.32, 0.4, stone);
  let text = b.biz[0] || String(number);
  if (number !== 139)
    board(
      mid,
      4.06,
      0.365,
      min(len * 0.65, text.length * 0.36 + 1),
      0.61,
      text,
      number === 127 || number === 72 ? 7 : 3,
      true,
    );
  let lower = number === 72 ? 9 : number === 92 ? 4 : cols;
  for (let j = 0; j <= lower; j++) {
    let u = 0.25 + ((len - 0.5) * j) / lower;
    if (number !== 139) column(u, 0.34, 0.37, 0.38, 3.31);
  }
  if (number === 139) {
    piece(mid, 2.55, 0.22, len, 4.7, 0.47, stone);
    for (let j = 0; j < 3; j++) {
      let u = w * (j + 0.5);
      piece(
        u,
        j == 2 ? 1.91 : 2.26,
        0.49,
        w * 0.63,
        j == 2 ? 3.43 : 2.02,
        0.108,
        0x202125,
      );
    }
    for (let j = 0; j <= 14; j++) {
      let a = (pi * j) / 14;
      piece(
        w * 2.5 + w * 0.34 * cos(a),
        3.6 + w * 0.34 * sin(a),
        0.55,
        0.27,
        0.29,
        0.12,
        0xded2bd,
      );
    }
    piece(mid, 11.9, 0.19, len, 4.11, 0.46, 0x37353a);
    for (let m of [-1, 1]) {
      piece(mid + m * 1.6, 11.45, 0.45, 1.52, 2.41, 0.52, 0x564e46);
      piece(mid + m * 1.6, 11.5, 0.78, 1.02, 1.66, 0.15, 0x677180);
    }
  }
  for (let level = 0; level < levels; level++) {
    let y = 4.65 + h * level;
    for (let j = 0; j < cols; j++) {
      let u = (j + 0.5) * w,
        deep = number === 72 && j >= 3 && j < 6 ? 0.47 : 0;
      let frame = number === 139 ? 0.56 : 0.78;
      piece(u, y + h * 0.49, 0.078 + deep, w, h, 0.16, stone);
      piece(u, y + h * 0.49, 0.18 + deep, w * frame, h * 0.76, 0.084, 0x292827);
      let glassColor = [glass, 0x46515b, 0x242831, 0x53565b, 0x393639][
        (j * 17 + level * 7 + number) % 5
      ];
      piece(
        u,
        y + h * 0.49,
        0.236 + deep,
        w * frame - 0.16,
        h * 0.76 - 0.17,
        0.04,
        glassColor,
        -6 - ((j * 7 + level * 3 + number) % 12),
      );
      piece(u, y + h * 0.51, 0.276 + deep, w * frame, 0.062, 0.07, metal);
      piece(u, y + h * 0.49, 0.28 + deep, 0.054, h * 0.76, 0.066, metal);
      piece(
        u,
        y + h * 0.092,
        0.29 + deep,
        w * frame + 0.12,
        0.115,
        0.29,
        stone,
      );
      if (number !== 139)
        column(j * w + 0.16, y + 0.29, 0.39 + deep, 0.31, h - 0.59);
      if (j === cols - 1 && number !== 139)
        column(len - 0.17, y + 0.29, 0.39, 0.31, h - 0.59);
    }
    piece(mid, y, 0.26, len, 0.23, 0.63, stone);
    piece(mid, y + 0.18, 0.35, len, 0.104, 0.77, stone);
    if (number === 72) piece(mid, y, 0.723, w * 3 + 0.34, 0.41, 0.89, stone);
  }
  for (let m = 0; m < 3; m++)
    piece(mid, top + m * 0.174, 0.3, len + 0.08, 0.17, 0.7 + m * 0.24, stone);
  if (number === 72) {
    for (let m of [-1, 1])
      for (let j = 0; j < 21; j++)
        piece(
          mid + m * j * 0.202,
          top + 0.59 + (20 - j) * 0.075,
          0.45,
          0.254,
          0.25,
          0.72,
          stone,
        );
    for (let j = 0; j < 54; j++)
      piece(((j + 0.5) * len) / 54, top - 0.19, 0.51, 0.16, 0.31, 0.32, stone);
  }
  for (let frac of escapes)
    for (let j = 0; j < levels; j++) {
      let u = frac * len,
        y = 5.1 + h * j,
        v = 1.62,
        r = min(2.13, len * 0.2);
      piece(u, y, 1, r * 2, 0.108, 1.39, metal);
      piece(u, y + 1, v, r * 2, 0.065, 0.064, metal);
      for (let f = -r; f <= r; f += 0.21)
        piece(u + f, y + 0.49, v, 0.033, 1, 0.036, metal);
      if (j === levels - 1) continue;
      let dir = j % 2 ? 1 : -1;
      for (let m of [-1, 1])
        stick(
          u - r * 0.76 * dir,
          y,
          1 + m * 0.35,
          u + r * 0.76 * dir,
          y + h,
          1 + m * 0.35,
          0.103,
          metal,
        );
      for (let k = 1; k < 16; k++)
        piece(
          u + r * dir * 1.52 * (k / 16 - 0.5),
          y + (h * k) / 16,
          1,
          0.25,
          0.056,
          0.77,
          metal,
        );
    }
}

function entrance(b, i, piece, X, Z, ax, az, len) {
  let [style, type, rise, variation] = faceInfo(b, i);
  if (!type) return;
  let idx = b.fronts.indexOf(i),
    number = b.address.match(/^[0-9]+[A-Z]?/)?.[0],
    mid = len / 2;
  let bays = max(1, round(len / 8.6)),
    w = len / bays,
    angle = Math.atan2(-az, ax);
  let board = (u, y, v, width, height, title, hash, formal) =>
    plaque(
      X + ax * u - az * v,
      y,
      Z + az * u + ax * v,
      angle,
      width,
      height,
      title,
      hash,
      formal,
    );
  let stone =
    style == 5
      ? 0x87533c
      : style == 4
        ? 0xe8e5de
        : style == 1
          ? 0xc3b9a7
          : 0x564f46;
  if (photoRecord(b.id) && idx === 0) {
    studiedFacade(b, piece, X, Z, ax, az, len, board);
    return;
  }
  let dark = 0x242627;
  piece(mid, 4.68, 0.129, len, 0.195, 0.33, stone);
  piece(mid, 0.202, 0.13, len, 0.22, 0.31, 0x6e685d, 8);
  if (type == 1) {
    let door = mid;
    for (let s of [-1, 1]) {
      piece(door + s * 1.03, 1.69, 0.185, 0.16, 3.08, 0.42, stone);
      piece(door + s * 1.03, 3.17, 0.22, 0.27, 0.23, 0.5, stone);
    }
    piece(door, 3.41, 0.228, 2.57, 0.25, 0.64, stone);
    if (number) board(door, 2.98, 0.37, 1.55, 0.336, number, b.rng, true);
    if (style == 5 || style == 0 || style == 3) {
      for (let j = 0; j < 4; j++)
        piece(
          door,
          0.33 + 0.093 * j,
          1.49 - j * 0.343,
          2.02,
          0.18 + 0.2 * j,
          0.374,
          stone,
        );
      for (let s of [-1, 1]) {
        for (let j = 0; j < 5; j++)
          piece(
            door + s * 1.043,
            0.84 + j * 0.12,
            1.61 - j * 0.33,
            0.058,
            0.968,
            0.058,
            dark,
          );
        let x = X + ax * (door + s * 1.043),
          z = Z + az * (door + s * 1.043);
        branch(
          x - az * 1.65,
          1.32,
          z + ax * 1.65,
          x - az * 0.21,
          1.82,
          z + ax * 0.21,
          0.08,
          dark,
        );
      }
      if (len > 5)
        for (let j = 0; j < len; j += 0.256)
          if (abs(j - door) > 1.33)
            piece(j, 0.825, 1.04, 0.036, 1.45, 0.036, dark);
      for (let s of [-1, 1])
        if (mid > 1.55)
          piece(
            door + (s * (mid + 1.33)) / 2,
            1.42,
            1.04,
            mid - 1.33,
            0.065,
            0.075,
            dark,
          );
    }
  } else {
    for (let l = 0; l < bays; l++) {
      let u = (l + 0.5) * w,
        id = (b.rng + i * 113 + l * 37) >>> 0;
      let n = idx + l * b.fronts.length;
      let shop = type == 2 ? b.biz[n] : null;
      let title = shop || (idx == 0 && l == floor(bays / 2) ? b.address : "");
      let color = parseInt(signColors[id % 8][0].slice(1), 16);
      let choice = fingerprint((shop || b.address) + id),
        slender = choice % 4 == 0;
      let frame = [0x2e302e, 0x1d2632, 0x87684d, 0xccc5bb, 0x724733, 0x3d484b][
        choice % 6
      ];
      if (type === 2) {
        let sections = 3 + (choice % 4),
          span = (w - 0.36) / sections,
          entry = (choice >>> 6) % sections,
          trans = 2.65 + (choice % 73) * 0.01;
        for (let j = 0; j <= sections; j++) {
          let col = u - w * 0.5 + 0.18 + j * span;
          piece(
            col,
            1.94,
            0.061,
            0.062 + (choice % 8) * 0.011,
            3.38,
            0.16,
            frame,
          );
          if (j == entry) {
            piece(col + span * 0.5, trans, 0.12, span, 0.084, 0.15, frame);
            piece(col + span * 0.84, 1.35, 0.22, 0.036, 0.58, 0.062, 0xcdbe92);
            piece(col + span * 0.5, 0.31, 0.09, span, 0.13, 0.19, frame);
          } else if (j < sections) {
            let sill = 0.15 + ((choice >>> 5) % 41) * 0.01;
            piece(
              col + span * 0.5,
              0.22 + sill * 0.5,
              0.082,
              span,
              sill,
              0.23,
              frame,
            );
          }
        }
        if (choice % 3) piece(u, trans, 0.082, w - 0.3, 0.088, 0.15, frame);
        if (choice % 5 === 0)
          for (let j = 0; j < 3; j++)
            piece(u, 3.43 - j * 0.095, 0.07, w - 0.26, 0.043, 0.14, frame);
      }
      piece(u, 4.107, 0.118, w, 0.984, 0.365, slender ? frame : color);
      if (slender) {
        piece(u, 4.107, 0.25, w * 0.79, 0.69, 0.23, color);
      }

      piece(u, 3.625, 0.164, w, 0.091, 0.449, 0x282320);
      for (let m of [-1, 1])
        piece(
          u + m * (w * 0.5 - 0.086),
          2.025,
          0.078,
          0.161,
          3.825,
          0.298,
          style == 4 ? stone : dark,
        );
      let cover =
        (type === 2 && (id % 3 === 0 || b.chinatown)) ||
        (type === 3 && l === floor(bays / 2));
      if (cover) {
        let depth = type == 3 ? 2.32 : 1.17;
        piece(u, 3.54, depth / 2, w - 0.29, 0.135, depth, color);
        piece(u, 3.35, depth, w - 0.29, 0.483, 0.089, color);
        if (title)
          board(u, 3.35, depth + 0.052, w - 0.38, 0.457, title, id, !shop);
        piece(u, 3.11, depth + 0.029, w - 0.28, 0.032, 0.083, 0xeed6aa);
        if (type == 3)
          for (let m of [-1, 1])
            piece(
              u + m * (w * 0.5 - 0.225),
              1.86,
              depth - 0.12,
              0.074,
              3.24,
              0.074,
              0xbeb3a1,
            );
        if (b.chinatown)
          for (let m of [-1, 1]) {
            let x = X + ax * (u + m * w * 0.36) - az * 0.93,
              z = Z + az * (u + m * w * 0.36) + ax * 0.93;
            box(x, 2.92, z, 0.43, 0.56, 0.43, 0xe0411f, -4, false, canopy);
            box(x, 2.57, z, 0.04, 0.29, 0.04, 0xe3a325);
          }
      } else if (title)
        board(
          u,
          4.107,
          slender ? 0.373 : 0.316,
          slender ? w * 0.78 : w - 0.1,
          slender ? 0.67 : 0.88,
          title,
          id,
          !shop,
        );
      if (b.soho || style == 4) {
        piece(l * w, 2.23, 0.237, 0.25, 4.4, 0.291, stone);
        piece(l * w, 4.39, 0.237, 0.445, 0.27, 0.486, stone);
      }
    }
  }
  if (style == 4 || style == 6) {
    let cols = max(1, round(len / 2.85));
    for (let j = 0; j <= cols; j++)
      piece(
        (j * len) / cols,
        b.h * 0.5 + 2.36,
        0.12,
        0.24,
        b.h - 4.72,
        0.24,
        stone,
      );
  }
  if (style == 5 || style == 4 || style == 1)
    for (let j = 0; j < 3; j++)
      piece(
        mid,
        b.h - 0.4 + j * 0.19,
        0.17 + j * 0.08,
        len + 0.12,
        0.17,
        0.28 + j * 0.17,
        stone,
      );
}

const tiles = new Map(),
  cityGroup = group(),
  size = 360;
function tile(x, z) {
  let i = floor(x / size),
    j = floor(z / size),
    k = i * 1000 + j;
  if (!tiles.has(k))
    tiles.set(k, {
      i,
      j,
      x: (i + 0.5) * size,
      z: (j + 0.5) * size,
      b: [],
      s: [],
      t: [],
      facades: [],
    });
  return tiles.get(k);
}
function bounds(q) {
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    b = -Infinity;
  for (let i = 0; i < q.length; i += 2) {
    l = min(l, q[i]);
    r = max(r, q[i]);
    t = min(t, q[i + 1]);
    b = max(b, q[i + 1]);
  }
  return { x: (l + r) / 2, z: (b + t) / 2, w: (r - l) / 2, d: (b - t) / 2, q };
}
function inside(x, z, q) {
  let yes = false;
  for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) {
    if (
      q[i + 1] > z != q[j + 1] > z &&
      x < ((q[j] - q[i]) * (z - q[i + 1])) / (q[j + 1] - q[i + 1]) + q[i]
    )
      yes = !yes;
  }
  return yes;
}
function vertex(x, y, z, u, v, w, col, k) {
  let C = (colors[col] ??= new T.Color(col).convertLinearToSRGB());
  pos.push(x, y, z);
  norm.push(u, v, w);
  tint.push(C.r, C.g, C.b);
  kind.push(k);
}
function plane(q, y, col, k = 0) {
  let id = pos.length / 3,
    v = [];
  for (let i = 0; i < q.length; i += 2) {
    v.push(new T.Vector2(q[i], q[i + 1]));
    vertex(q[i], y, q[i + 1], 0, 1, 0, col, k);
  }
  for (let [a, b, c] of T.ShapeUtils.triangulateShape(v, []))
    indices.push(id + a, id + c, id + b);
}
function strip(x, z, X, Z, w, y, c, k = 0) {
  let d = Math.hypot(X - x, Z - z) || 1,
    a = (((Z - z) * w) / d) * 0.5,
    b = (((x - X) * w) / d) * 0.5,
    id = pos.length / 3;
  for (let [i, j] of [
    [x + a, z + b],
    [x - a, z - b],
    [X - a, Z - b],
    [X + a, Z + b],
  ])
    vertex(i, y, j, 0, 1, 0, c, k);
  indices.push(id, id + 1, id + 2, id, id + 2, id + 3);
}
function facade(q, h, col, k, building) {
  for (let i = 0; i < q.length; i += 2) {
    let j = (i + 2) % q.length,
      x = q[i],
      z = q[i + 1],
      X = q[j],
      Z = q[j + 1],
      len = Math.hypot(X - x, Z - z) || 1,
      a = (Z - z) / len,
      b = (x - X) / len,
      id = pos.length / 3;
    spans.push([id, len, false, faceInfo(building, i)]);
    for (let [u, y, w] of [
      [x, 0, z],
      [x, h, z],
      [X, h, Z],
      [X, 0, Z],
    ])
      vertex(u, y, w, a, 0, b, col, k);
    indices.push(id, id + 1, id + 2, id, id + 2, id + 3);
  }
  plane(
    q,
    h,
    new T.Color()
      .setRGB(0.98, 0.95, 0.92)
      .convertLinearToSRGB()
      .multiplyScalar(0.25 + 0.0028 * building.roof)
      .convertSRGBToLinear()
      .getHex(),
    -3,
  );
}
for (let [code, q] of L)
  plane(q, 0, code == 1 ? 0xb8ada4 : 0x86847b, code == 1 ? 6 : 0);
for (let [name, q] of P) plane(q, 0.06, 0x769b57);
const lakes = [
  [-325, -4350, 337, 216],
  [-422, -3298, 202, 91],
  [-582, -3765, 132, 46],
  [-144, -2195, 96, 47],
  [-185, -5800, 146, 84],
];
for (let [x, z, w, d] of lakes) {
  let q = [];
  for (let i = 0; i < 60; i++) {
    let a = (i * pi) / 30,
      s = 1 + 0.08 * sin(5 * a) + 0.05 * sin(a * 8);
    q.push(x + w * cos(a) * s, z + d * sin(a) * s);
  }
  plane(q, 0.095, 0x35889e, -2);
}
const onLake = (x, z) =>
  lakes.some(([u, v, w, d]) => ((x - u) / w) ** 2 + ((z - v) / d) ** 2 < 1.12);
const water = mesh(
  new T.PlaneGeometry(55000, 55000),
  new T.ShaderMaterial({
    uniforms: env,
    vertexShader:
      "varying vec3 v;void main(){v=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}",
    fragmentShader: `
uniform float clock,night,day;varying vec3 v;
void main(){
vec3 D=normalize(v-cameraPosition);
vec2 p=v.xz;
float s=sin(p.y*2.+sin(p.x*.43+clock*1.3)+clock*2.)+sin(p.y*3.6+sin(p.x*.7-clock)+clock);
float glint=pow(max(0.,dot(normalize(vec2(.43,-1.)),normalize(D.xz))),85.)*smoothstep(.6,1.9,s);
s*=1.-smoothstep(160.,1330.,distance(cameraPosition,v))*.92;glint*=1.-smoothstep(360.,1340.,distance(cameraPosition,v));vec3 c=mix(vec3(.095,.32,.41),vec3(.75,.65,.64),pow(1.+D.y,3.))+vec3(.036,.052,.061)*s;
c+=glint*vec3(1.,.79,.46);c=mix(c,vec3(.99,.76,.65),smoothstep(800.,3450.,distance(v,cameraPosition)));
gl_FragColor=vec4(mix(c*(1.-day*vec3(.3,.03,-.18)),c*vec3(.11,.18,.32),night),1.);}`,
  }),
);
sky.renderOrder = -3;
water.renderOrder = -2;
water.material.depthWrite = false;
water.rotation.x = -pi / 2;
water.position.y = -0.65;
let mainland = L.filter((a) => a[0] == 1).map((a) => bounds(a[1]));
function contains(b, x, z) {
  return abs(x - b.x) <= b.w && abs(z - b.z) <= b.d && inside(x, z, b.q);
}
let areas = N.map(([name, q]) => ({ ...bounds(q), name }));
for (let [id, [h, year, q]] of B.entries()) {
  let b = bounds(q);
  Object.assign(b, { h, year, b: 0 });
  character(b, id);
  if (h == 36 && abs(b.x + 1161) < 60 && abs(b.z - 8160) < 60) continue;
  if (
    (h == 378 && abs(b.x) < 50) ||
    (h == 289 && abs(b.x - 590) < 20) ||
    (h == 429 && b.z > 4000)
  )
    continue;
  tile(b.x, b.z).b.push(b);
}
for (let [name, w, t, dir, q] of S) {
  for (let i = 2; i < q.length; i += 2) {
    let [x, z, X, Z] = q.slice(i - 2, i + 2),
      len = Math.hypot(X - x, Z - z);
    if (len < 1) continue;
    if (
      t == 14 ||
      t == 4 ||
      name.includes("FERRY") ||
      name.includes(" FERRY") ||
      t == 3 ||
      name.includes("TUNNEL")
    )
      continue;
    let road = t == 1 || t == 2 || t == 3 || t == 9;
    tile((x + X) / 2, (z + Z) / 2).s.push({
      x,
      z,
      X,
      Z,
      w: road ? w : 3,
      len,
      name,
      dir,
      road,
      dx: (X - x) / len,
      dz: (Z - z) / len,
    });
  }
}
for (let a of trees) tile(a[0], a[1]).t.push(a);
for (let [name, q] of P) {
  let b = bounds(q);
  for (let i = 0; i < min(28000, (b.w * b.d) / 32); i++) {
    let x = b.x + (rand() - 0.5) * 2 * b.w,
      z = b.z + (rand() - 0.5) * 2 * b.d;
    if (
      inside(x, z, q) &&
      !onLake(x, z) &&
      sin(x * 0.021) + cos(z * 0.019) > -0.78
    )
      tile(x, z).t.push([x, z, 10 + rand() * 13]);
  }
}
function finish() {
  if (!pos.length) return null;
  let g = new T.BufferGeometry();
  for (let [n, a] of Object.entries({
    position: pos,
    normal: norm,
    tint,
    kind,
  }))
    g.setAttribute(n, new T.Float32BufferAttribute(a, n == "kind" ? 1 : 3));
  g.setIndex(indices);
  let data = new Float32Array((pos.length / 3) * 2);
  for (let [idx, len, leaf] of spans)
    data.set(
      leaf ? [0, 0, 1, 0, 1, 1, 0, 1] : [len, len, len, len, 0, len, 0, len],
      idx * 2,
    );
  if (spans.some((row) => row[3])) {
    let specs = new Float32Array((pos.length / 3) * 4);
    for (let [idx, len, leaf, code] of spans)
      if (code) for (let i = 0; i < 4; i++) specs.set(code, (idx + i) * 4);
    g.setAttribute("spec", new T.BufferAttribute(specs, 4));
  }
  spans = [];
  for (let start of glazing) data.set(cube.attributes.uv.array, start * 2);
  glazing = [];
  g.setAttribute("span", new T.BufferAttribute(data, 2));
  let m = mesh(g, walls, cityGroup);
  pos = [];
  norm = [];
  tint = [];
  kind = [];
  indices = [];
  return m;
}
function roadMark(s) {
  let { x, z, X, Z, dx, dz, len, w } = s;
  if (w < 6 || len < 24 || !s.road) return;
  for (let j = -w * 0.4; j <= w * 0.4; j += 1.25)
    strip(
      X - dx * 7 + j * dz,
      Z - dz * 7 - j * dx,
      X - dx * 10 + j * dz,
      Z - dz * 10 - j * dx,
      0.64,
      0.18,
      0xfff8e7,
      7,
    );
  for (let i = 10; i < len - 7; i += 10)
    strip(
      x + i * dx,
      z + i * dz,
      x + (i + 4) * dx,
      z + (i + 4) * dz,
      0.19,
      0.17,
      w > 13 ? 0xffc668 : 0xeae6db,
      7,
    );
  for (let j = -w * 0.4; j <= w * 0.4; j += 1.25)
    strip(
      x + dx * 7 + j * dz,
      z + dz * 7 - j * dx,
      x + dx * 10 + j * dz,
      z + dz * 10 - j * dx,
      0.64,
      0.18,
      0xfff8e7,
      7,
    );
}
function makeTile(t, detail) {
  seed = abs(t.i * 27451 + t.j * 98127) + 43;
  if (!detail) {
    for (let b of t.b) {
      facade(b.q, b.h, b.col, b.kind == 2 ? 2 : 1, b);
    }
    for (let s of t.s)
      strip(
        s.x,
        s.z,
        s.X,
        s.Z,
        s.w,
        0.13,
        s.road ? 0x494855 : 0xbdac89,
        s.road ? 5 : 0,
      );
    for (let [x, z, h] of t.t)
      if (h > 12) {
        let g = farTree;
        box(x, h * 0.66, z, h * 0.7, h * 0.83, h * 0.7, 0x537736, 15, false, g);
      }
    t.base = finish();
    return;
  }
  for (let s of t.s) roadMark(s);
  for (let b of t.b) {
    let { x, z, h, w, d, q } = b;
    if (h > 10 && w + d > 20) {
      for (let j = 0; j < q.length; j += 2) {
        let i = (j + 2) % q.length;
        strip(q[j], q[j + 1], q[i], q[i + 1], 0.84, h + 0.18, 0xc2bbae);
      }
      if (w > 13 && d > 13 && inside(x, z, q))
        for (let i = -1; i <= 1; i += 2) {
          box(x + i * 5, h + 1, z + 5, 4, 2, 4, 0xc3c1b9);
          box(x + i * 5, h + 2.12, z + 5, 3, 0.22, 3, 0x363d42, 0, false, cyl);
        }
    }
    if (w < 4 || d < 4 || h < 7 || !inside(x, z, q)) continue;
    box(x, h + 1, z, min(w, 7), 2, min(d, 6), 0xada7a0);
    if (w + d > 21) {
      box(x + 2, h + 2.27, z, 2, 0.48, 2, 0x454449, 0, false, cyl);
      if (rand() < 0.24 && w > 8 && h < 135) tank(x - w * 0.39, h, z);
      if (h > 65) {
        box(x, h + 3, z, w * 0.93, 6, d * 0.78, 0x756e6d);
        box(x, h + 11, z, 0.29, 16, 0.29, 0x36343c);
      }
    }
  }
  for (let [x, z, h] of t.t) {
    box(x, h * 0.25, z, 0.48, h * 0.5, 0.48, 0x553b2c, 15);
    box(
      x,
      h * 0.72,
      z,
      h * 0.68,
      h * 0.76,
      h * 0.65,
      pick([0x436939, 0x548347, 0x77923f, 0x889840, 0xb48b36, 0xb66932]),
      15,
      false,
      canopy,
    );
  }
  t.detail = finish();
}
let farTree = new T.OctahedronGeometry(0.5);
farTree.setIndex(Array.from({ length: 24 }, (_, i) => i));
let canopy = new T.IcosahedronGeometry(0.5);
canopy.setIndex(Array.from({ length: 60 }, (_, i) => i));
function disposeTile(t, k) {
  if (t[k]) {
    cityGroup.remove(t[k]);
    t[k].geometry.dispose();
    t[k] = null;
  }
}
let lastTile = "",
  nearby = [],
  roads = [],
  pending = [];
function stream(force = false) {
  let key = round(p.x / 145) + "," + round(p.z / 145);
  if (force || lastTile != key) {
    lastTile = key;
    pending = [];
    nearby = [];
    roads = [];
    for (let t of tiles.values()) {
      let dist = Math.hypot(p.x - t.x, p.z - t.z);
      if (dist < 720) {
        nearby.push(...t.b);
        roads.push(...t.s);
      }
      for (let [k, R] of [
        ["base", 2220],
        ["detail", 770],
      ]) {
        if (
          dist < R &&
          !t[k] &&
          (t.b.length || t.s.length || (k == "detail" && t.t.length))
        )
          pending.push([dist, t, k]);
        if (dist > R + 270) disposeTile(t, k);
      }
    }
    pending.sort((a, b) => b[0] - a[0]);
    refreshTraffic();
  }
  let start = performance.now();
  while (pending.length && (force || performance.now() - start < 6)) {
    let [d, t, k] = pending.pop();
    makeTile(t, k == "detail");
  }
}
finish();
function landmark(x, z, levels, col, glass) {
  let y = 0;
  for (let [w, d, h, k = 1] of levels) {
    box(x, y + h / 2, z, w, h, d, col, k ? glass : 0, true);
    if (w > 12) {
      box(x, y + h, z, w + 1, 1.4, d + 1, 0xf0dabb, -4);
      if (!glass || glass == 1)
        for (let j = -3; j <= 3; j++)
          box(x + w * j * 0.137, y + h / 2, z, 1.6, h, d + 1, col);
    }
    y += h;
  }
}
landmark(
  -5,
  0,
  [
    [138, 57, 42],
    [86, 52, 34],
    [61, 47, 198],
    [51, 40, 31],
    [41, 32, 15],
    [33, 31, 14],
    [21, 21, 13, 0],
    [12, 12, 29, 0],
    [5, 5, 31, 0],
    [2, 2, 36, 0],
  ],
  0xecd3ad,
  1,
);
landmark(
  591,
  -730,
  [
    [62, 61, 56],
    [48, 48, 110],
    [39, 38, 72],
  ],
  0xede0ce,
  1,
);
for (let i = 0; i < 9; i++) {
  let w = 43 - 4.5 * i;
  box(591, 240 + i * 6, -730, w, 7, w, 0xdde0e2, 0, true, cyl);
  box(591, 243 + i * 6, -730, w + 0.2, 0.75, w + 0.2, 0xffdea2, -4, false, cyl);
}
box(591, 302, -730, 1.6, 34, 1.6, 0xdde3df);
for (let i = 0; i < 42; i++) {
  let w = 62 - abs(i - 21) * 0.75;
  box(-127, i * 10 + 5, 4567, w, 10, w, 0x5b839d, 2, true);
}
box(-127, 424, 4567, 46, 9, 46, 0x89accb, 0, true);
box(-127, 485, 4567, 3.1, 116, 3.1, 0xb5c4cb, -4, true);
function bridge(x, z, X, Z, h, t, col) {
  let len = Math.hypot(X - x, Z - z),
    dx = (X - x) / len,
    dz = (Z - z) / len;
  strip(x, z, X, Z, 29, h, col);
  strip(x, z, X, Z, 1, h + 0.15, 0xffe099);
  for (let a of [0.28, 0.72]) {
    let u = x + a * (X - x),
      v = z + a * (Z - z);
    for (let s of [-1, 1])
      box(u + s * dz * 13, t / 2, v - s * dx * 13, 11, t, 11, col, 0, true);
    for (let y of [t * 0.8, t * 0.97])
      box(u, y, v, abs(dz) * 26 + 10, 7, abs(dx) * 26 + 10, col, 0, true);
  }
  for (let i = 0; i < len; i += 9) {
    let a = i / len,
      y =
        h +
        3 +
        (t - h - 5) *
          (a < 0.28
            ? a / 0.28
            : a > 0.72
              ? (1 - a) / 0.28
              : (a - 0.5) / 0.22) **
            2;
    let u = x + dx * i,
      v = z + dz * i;
    solid.push({ x: u, z: v, h, w: 8, d: 12, b: h - 4 });
    for (let s of [-1, 1]) {
      box(
        u + s * dz * 13,
        (y + h) / 2,
        v - s * dx * 13,
        0.48,
        y - h,
        0.48,
        col,
      );
      box(
        u + s * dz * 13,
        y,
        v - s * dx * 13,
        abs(dx) * 9 + 1,
        1.4,
        abs(dz) * 9 + 1,
        col,
      );
    }
  }
  finish();
}
bridge(910, 4412, 2320, 4810, 40, 85, 0xbb9771);
bridge(1270, 3760, 2735, 4900, 43, 103, 0x577087);
bridge(2000, 2930, 3590, 2760, 45, 101, 0x677485);
bridge(-2410, -11565, -4430, -11040, 64, 184, 0x9ca6ae);
bridge(1230, -2030, 3040, -2320, 42, 96, 0xab9175);
bridge(-2100, -15000, -2440, -15530, 39, 58, 0x557071);
function pedestal(x, z) {
  for (let [y, w, h] of [
    [6, 64, 12],
    [16, 39, 9],
    [30, 25, 22],
    [44, 33, 6],
  ])
    box(x, y, z, w, h, w, 0xb9a18b, 0, true);
  let green = 0x589c89;
  box(
    x,
    61,
    z,
    21,
    30,
    21,
    green,
    0,
    true,
    new T.CylinderGeometry(0.27, 0.5, 1, 10),
  );
  box(x, 78, z, 8, 10, 8, green, 0, false, canopy);
  for (let i = 0; i < 7; i++) {
    box(
      x + 6 * cos(i * 0.9),
      84,
      z + 6 * sin(i * 0.9),
      2,
      6,
      2,
      green,
      0,
      false,
      cone,
    );
    box(x - 7 - i, 71 + i * 2.3, z, 5, 5, 5, green);
  }
  box(x - 13, 87, z, 3, 9, 3, green);
  box(x - 13, 93, z, 5, 7, 5, 0xffc739, -4, false, canopy);
}
pedestal(-1161, 8160);
finish();
// Silhouettes keep the skyline visible beyond the high-detail tiles.
for (let [h, , q] of B)
  if (h > 64) {
    let b = bounds(q);
    if (h == 378 || h == 289 || h == 429) continue;
    if (inside(b.x, b.z, q))
      box(
        b.x,
        h * 0.45,
        b.z,
        max(2, b.w * 0.67),
        h * 0.9,
        max(2, b.d * 0.67),
        0x7f8190,
        2,
      );
  }
finish();
function refreshTraffic() {
  let options = roads.filter(
    (s) => s.z < 5850 && s.road && s.len > 48 && s.w >= 6,
  );
  for (let [idx, a] of cars.entries()) {
    if (a === ride) continue;
    if (idx >= options.length * 2) {
      a.s = null;
      a.car.visible = false;
      continue;
    }
    if (
      (a.s &&
        abs(a.car.position.x - p.x) < 290 &&
        abs(a.car.position.z - p.z) < 290) ||
      a === ride
    )
      continue;
    a.s = options[(idx * 43) % options.length];
    a.car.visible = !!a.s;
    if (a.s) {
      a.offset = rand() * a.s.len;
      a.dir = a.s.dir == "TF" ? -1 : a.s.dir == "FT" ? 1 : pick([-1, 1]);
      a.car.rotation.y = Math.atan2(-a.s.dx * a.dir, -a.s.dz * a.dir);
    }
  }
}
function traffic(dt) {
  for (let a of cars)
    if (a.s) {
      let { car, dir, v, s } = a;
      a.offset += dt * v * dir;
      if (a.offset < 0 || a.offset > s.len) {
        let endX = dir > 0 ? s.X : s.x,
          endZ = dir > 0 ? s.Z : s.z;
        let next = roads.find(
          (b) =>
            b !== s &&
            b.road &&
            b.len > 10 &&
            b.name == s.name &&
            ((b.x == endX && b.z == endZ && b.dir != "TF") ||
              (b.X == endX && b.Z == endZ && b.dir != "FT")),
        );
        if (next) {
          a.s = s = next;
          dir = a.dir = s.x == endX && s.z == endZ ? 1 : -1;
          a.offset = dir == 1 ? 0 : s.len;
          car.rotation.y = Math.atan2(-s.dx * dir, -s.dz * dir);
        } else {
          if (ride === a) {
            ride = null;
            perched = false;
            vy = 12;
            active = true;
          }
          a.offset = (a.offset + s.len) % s.len;
        }
      }

      car.position.set(
        s.x + s.dx * a.offset - s.dz * dir * min(2.2, s.w * 0.176),
        0.14,
        s.z + s.dz * a.offset + s.dx * dir * min(2.2, s.w * 0.176),
      );
      car.visible =
        abs(car.position.x - p.x) < 330 && abs(car.position.z - p.z) < 330;
    }
}
function locationText() {
  let best = 92,
    street = "";
  for (let s of roads) {
    let x = p.x - s.x,
      z = p.z - s.z,
      t = clamp(x * s.dx + z * s.dz, 0, s.len),
      d = Math.hypot(x - s.dx * t, z - s.dz * t);
    if (d < best && s.road && s.name) {
      best = d;
      street = s.name;
    }
  }
  let area =
    areas.find((a) => contains(a, p.x, p.z))?.name ||
    (p.x < 0 ? "Hudson River" : "East River");
  if (p.z > 5800)
    area = p.z > 7600 && p.x < 0 ? "Liberty Island" : "New York Harbor";
  if (p.x > 1650 && p.z < -1250 && p.z > -4200) area = "Roosevelt Island";
  $("place").textContent = area.split("-")[0].replace(" (Central)", "");
  $("street").textContent = street || "MANHATTAN";
}
const launches = [
  [81, 205, 656],
  [-280, 94, -2150],
  [1440, 112, 3440],
  [-1070, 206, 3510],
  [-415, 135, -6100],
  [-2825, 116, -9770],
  [81, 205, 656],
];
const routes = [
  [
    "Fifth Avenue",
    [
      [81, 195, 452],
      [81, 169, 186],
      [81, 139, -49],
      [81, 125, -262],
      [81, 111, -500],
      [81, 132, -785],
      [81, 159, -1050],
      [81, 146, -1330],
      [81, 130, -1640],
      [81, 93, -2050],
    ],
  ],
  [
    "Central Park",
    [
      [-280, 84, -2320],
      [-358, 61, -2550],
      [-512, 49, -2820],
      [-435, 44, -3140],
      [-389, 37, -3380],
      [-545, 46, -3710],
      [-372, 60, -3990],
      [-233, 31, -4300],
      [-456, 29, -4540],
      [-605, 62, -4870],
      [-405, 77, -5200],
      [-200, 65, -5690],
    ],
  ],
  [
    "Bridge Run",
    [
      [1440, 107, 3640],
      [1570, 116, 3900],
      [1740, 130, 4200],
      [1790, 106, 4490],
      [1690, 79, 4735],
      [1450, 88, 5010],
      [1230, 101, 5330],
      [990, 104, 5660],
      [720, 95, 5940],
    ],
  ],
  [
    "Harbor Sprint",
    [
      [-1070, 192, 3710],
      [-1060, 153, 4100],
      [-937, 102, 4490],
      [-811, 80, 4950],
      [-682, 94, 5390],
      [-611, 98, 5790],
      [-530, 63, 6300],
      [-690, 47, 6920],
      [-920, 82, 7530],
      [-1161, 129, 8160],
    ],
  ],
  [
    "Harlem Heights",
    [
      [-415, 115, -6360],
      [-497, 105, -6740],
      [-682, 129, -7110],
      [-865, 143, -7460],
      [-1160, 123, -7780],
      [-1370, 113, -8180],
      [-1250, 94, -8510],
      [-961, 104, -8840],
      [-985, 112, -9180],
      [-1210, 121, -9560],
      [-1480, 109, -10000],
    ],
  ],
  [
    "Inwood Crossing",
    [
      [-2825, 90, -10000],
      [-2870, 72, -10410],
      [-3005, 100, -10800],
      [-3190, 132, -11120],
      [-3290, 156, -11420],
      [-3250, 123, -11700],
      [-3000, 81, -12100],
      [-2830, 63, -12500],
      [-2800, 81, -13000],
      [-2760, 112, -13510],
      [-2480, 134, -14010],
      [-2060, 120, -14490],
      [-1820, 82, -14820],
      [-1540, 70, -15100],
    ],
  ],
  ["Free flight", []],
];
const prizes = [
  [81, 198, 322],
  [-5, 466, 0],
  [591, 344, -730],
  [-127, 575, 4567],
  [-1161, 120, 8160],
  [-318, 49, -4318],
  [-550, 90, -3190],
  [-1460, 190, -7010],
  [-1920, 145, -9150],
  [-3020, 154, -11405],
  [-1950, 118, -14700],
  [1610, 126, 4610],
];

scene.add(new T.HemisphereLight(0xfff6fa, 0xb7aacc, 1.78));
let light = new T.DirectionalLight(0xffdbac, 2.15);
light.position.set(5, 6, -3);
scene.add(light);
function group(parent = scene) {
  let g = new T.Group();
  parent.add(g);
  return g;
}
const bird = group(),
  wings = [],
  mats = {};
function part(parent, x, y, z, w, h, d, col, geo = cube) {
  let m = mesh(
    geo,
    (mats[col] ??= new T.MeshStandardMaterial({
      color: col,
      flatShading: true,
      side: T.DoubleSide,
    })),
    parent,
  );
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  return m;
}
let egg = new T.SphereGeometry(0.5, 28, 18);
function down(x, y, z, w, h, d, c, iridescence = 0) {
  let mat = new T.MeshPhysicalMaterial({
    color: c,
    roughness: iridescence ? 0.38 : 0.78,
    iridescence,
    iridescenceIOR: 1.55,
    iridescenceThicknessRange: [240, 490],
    sheen: 0.36,
    sheenColor: new T.Color(0x7a8aa0),
  });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
vec2 v=gl_FragCoord.xy;
float g=fract(52.982*fract(dot(v,vec2(.06711,.005837))));
diffuseColor.rgb*=.91+.14*g;`,
    );
  };
  let m = mesh(egg, mat, bird);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  return m;
}
down(0, 0, 0, 0.62, 0.55, 1.33, 0x677386);
down(0, 0.204, -0.405, 0.475, 0.71, 0.57, 0x155855, 0.85).rotation.x = -0.21;
down(0, 0.5, -0.53, 0.429, 0.467, 0.51, 0x324154, 0.31);
down(0, 0.461, -0.813, 0.117, 0.108, 0.23, 0x6b625b);
const featherMat = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.74,
  side: T.DoubleSide,
});
function fan(parent, fn) {
  let xyz = [],
    rgb = [],
    tri = [];
  function feather(x, y, z, w, d, sweep, c, angle = 0) {
    let idx = xyz.length / 3,
      tone = new T.Color(c);
    for (let j = 0; j <= 12; j++) {
      let t = j / 12,
        width =
          w * (0.68 + 0.32 * sin(pi * t)) * Math.sqrt(max(0.001, 1 - t ** 10));
      for (let i = -3; i <= 3; i++) {
        let u = i / 3,
          a = u * width * 0.5;
        xyz.push(
          x + sweep * t + a,
          y +
            (0.028 * sin(pi * t) - 0.019 * abs(u) - 0.04 * t * t) *
              min(1, d * 3.2) +
            angle * t,
          z + t * d - ((a * sweep) / max(0.25, d)) * 0.38,
        );
        let l =
          (0.67 + 0.38 * t) *
          (1 - 0.29 * abs(u)) *
          (i == 0 ? 1.25 : 1) *
          (0.97 + 0.04 * sin(j * 71 + i));
        rgb.push(tone.r * l, tone.g * l, tone.b * l);
        if (i < 3 && j < 12) {
          let f = idx + j * 7 + i + 3;
          tri.push(f, f + 7, f + 1, f + 1, f + 7, f + 8);
        }
      }
    }
  }
  fn(feather);
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.setIndex(tri);
  g.computeVertexNormals();
  mesh(g, featherMat, parent);
}
fan(bird, (f) => {
  for (let i = -5; i <= 5; i++)
    f(
      i * 0.023,
      -0.041 - abs(i) * 0.004,
      0.21,
      0.128,
      0.99 - abs(i) * 0.025,
      i * 0.047,
      0x27303c,
      -0.036,
    );
  for (let j = 0; j < 6; j++)
    for (let i = -4; i <= 4; i++)
      f(
        i * 0.05,
        0.16 + 0.022 * j - abs(i) * 0.013,
        0.4 - j * 0.105,
        0.133,
        0.38,
        0,
        j < 2 ? 0x576173 : 0x727f90,
        -0.085 + 0.011 * j,
      );
});
for (let s of [-1, 1]) {
  down(s * 0.195, 0.525, -0.59, 0.054, 0.079, 0.082, 0xe99b41);
  down(s * 0.211, 0.525, -0.602, 0.044, 0.044, 0.044, 0x050809);
  let arm = group(bird);
  arm.position.set(0.134 * s, 0.066, -0.284);
  arm.scale.x = s;
  wings.push(arm);
  fan(arm, (f) => {
    for (let i = 0; i < 14; i++) {
      let t = i / 13;
      f(
        i * 0.093,
        0.01 + 0.046 * t,
        0,
        0.215,
        0.94 - 0.78 * t * t,
        0.145 + 0.776 * t ** 2,
        i < 7 ? 0x4d596a : 0x283342,
        -0.048 + 0.066 * t,
      );
    }
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 15; i++) {
        let t = i / 14;
        f(
          0.084 * i,
          0.083 + j * 0.026 + 0.012 * t,
          -0.067,
          0.164,
          (0.79 - 0.588 * t * t) * (1 - 0.164 * j),
          (0.108 + 0.365 * t * t) * (1 - j * 0.15),
          i == 6 || i == 7 || i == 10 || i == 11
            ? 0x263047
            : j > 2
              ? 0x9ca9b6
              : 0x8997a5,
          -0.024,
        );
      }
    for (let i = 0; i < 23; i++)
      f(
        0.054 * i,
        0.165,
        -0.129 + 0.09 * (i / 23) ** 2,
        0.117,
        0.215,
        0.063,
        0x9fabb7,
        -0.02,
      );
  });
}
bird.scale.setScalar(0.69);

let flock = [];
for (let i = 0; i < 29; i++) {
  let f = group();
  f.position.set(
    81 + (i < 16 ? -1 : 1) * (35 + rand() * 72),
    226 + rand() * 25,
    395 + rand() * 65,
  );
  for (let s of [-1, 1])
    part(f, s * 0.75, 0, 0, 1.65, 0.17, 0.52, 0x3a3645, leaf);
  flock.push(f);
}
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const contactCanvas = document.createElement("canvas");
contactCanvas.width = contactCanvas.height = 128;
const brush = contactCanvas.getContext("2d"),
  gradient = brush.createRadialGradient(64, 64, 5, 64, 64, 64);
gradient.addColorStop(0, "rgba(7,9,15,.95)");
gradient.addColorStop(0.6, "rgba(8,11,15,.64)");
gradient.addColorStop(1, "rgba(5,7,13,0)");
brush.fillStyle = gradient;
brush.fillRect(0, 0, 128, 128);
const aoMaterial = new T.MeshBasicMaterial({
  map: new T.CanvasTexture(contactCanvas),
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
});
const contactPlane = new T.PlaneGeometry(1, 1).rotateX(-pi / 2);
const carMat = new T.MeshPhongMaterial({
  side: T.DoubleSide,
  vertexColors: true,
  specular: 0x494952,
  shininess: 64,
});
carMat.onBeforeCompile = (shader) => {
  shader.uniforms.panelTex = env.apartment;
  shader.uniforms.dark = env.night;
  shader.fragmentShader =
    "uniform sampler2D panelTex; uniform float dark;\n" +
    shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
vec3 refl=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
vec3 city=texture2D(panelTex,vec2(fract(atan(refl.x,refl.z)*1.25)*.48,fract(refl.y)*.48)).rgb;
float facing=1.-max(0.,dot(normal,normalize(vViewPosition)));
float pane=step(diffuseColor.r,.026)*step(.035,diffuseColor.b);
float metal=step(.022,diffuseColor.r);
outgoingLight*=.67-.46*dark;
outgoingLight*=1.-.72*pane;float skylight=smoothstep(.38,.99,refl.y);
vec3 envColor=mix(city,vec3(.53,.65,.84),skylight);
outgoingLight+=(.025+.085*pane+.29*pow(facing,2.))*envColor*(1.-.7*dark)*(pane+metal);
outgoingLight*=.68+.32*smoothstep(-.9,.14,refl.y);

if(diffuseColor.r>1.05)outgoingLight=diffuseColor.rgb*vec3(1.,.96,.84);
#include <opaque_fragment>`,
    );
};
function model(paint, taxi, type) {
  let parts = [],
    black = 0x10151b,
    chrome = 0xb3b7b9,
    glass = 0x192f43;
  function emit(g, c, x, y, z) {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute("uv");
    g.translate(x, y, z);
    let color = new T.Color(c),
      arr = [];
    if (c == 0xfff3ce || c == 0xff1e12) color.multiplyScalar(1.12);
    for (let j = 0; j < g.attributes.position.count; j++)
      arr.push(color.r, color.g, color.b);
    g.setAttribute("color", new T.Float32BufferAttribute(arr, 3));
    parts.push(g);
  }
  function panel(x, y, z, w, h, d, c, r = 0) {
    emit(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
    );
  }
  function rim(x, y, z, r, w, c) {
    emit(new T.CylinderGeometry(r, r, w, 16).rotateZ(pi / 2), c, x, y, z);
  }
  const van = type === 3,
    suv = type === 1,
    wagon = type === 2,
    sport = type === 4;
  let L = van ? 2.54 : sport ? 2.24 : wagon ? 2.29 : 2.37,
    half = van ? 1.014 : suv ? 0.983 : 0.939,
    R = suv || van ? 0.372 : 0.337,
    wb = van ? 1.58 : sport ? 1.35 : 1.46;
  let roof = van ? 2.21 : suv ? 1.72 : wagon ? 1.56 : sport ? 1.31 : 1.476,
    waist = van ? 1.12 : suv ? 1.052 : sport ? 0.878 : 0.963;
  const arch = R + 0.066,
    dark = 0x111317,
    lens = 0x233449,
    trim = 0x9ca5ae;
  function surface(rows, c, flip = false) {
    let points = [],
      ix = [];
    let cols = rows[0].length;
    for (let j = 0; j < rows.length; j++)
      for (let i = 0; i < cols; i++) {
        points.push(...rows[j][i]);
        if (j && i) {
          let a = j * cols + i;
          ix.push(a - cols - 1, a - cols, a, a - cols - 1, a, a - 1);
        }
      }
    let geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geo.setIndex(flip ? ix.reverse() : ix);
    geo.computeVertexNormals();
    emit(geo, c, 0, 0, 0);
  }
  function pipe(points, r, col) {
    let crv = new T.CatmullRomCurve3(points.map((a) => new V(...a)));
    emit(
      new T.TubeGeometry(crv, max(2, points.length * 2), r, 5, false),
      col,
      0,
      0,
      0,
    );
  }
  const zList = [-L, -L + 0.039, -L + 0.11, -L + 0.23, -L + 0.33];
  for (let center of [-wb, wb]) {
    zList.push(center - arch - 0.035);
    for (let i = 0; i <= 16; i++)
      zList.push(center - arch * cos((i * pi) / 16));
    zList.push(center + arch + 0.035);
    if (center < 0) zList.push(-0.95, -0.6, 0, 0.6, 0.95);
  }
  zList.push(L - 0.28, L - 0.15, L - 0.06, L);
  const flare = (z) =>
    Math.sin(clamp(1 - abs(abs(z) - wb) / 0.86, 0, 1) * pi * 0.5);
  const widthAt = (z) =>
    half + 0.019 * flare(z) - 0.165 * max(0, 1 - (L - abs(z)) / 0.39) ** 2;
  const belt = (z) =>
    waist +
    0.045 * z +
    0.041 * flare(z) -
    0.13 * max(0, 1 - (L + z) / 0.51) ** 2 -
    0.105 * max(0, 1 - (L - z) / 0.24) ** 2;
  const lower = (z) => {
    let dz = abs(abs(z) - wb);
    return dz <= arch + 0.0001
      ? R + Math.sqrt(max(0, arch * arch - dz * dz))
      : 0.208 + (0.045 * abs(z)) / L;
  };
  for (let m of [-1, 1]) {
    surface(
      zList.map((z) => {
        let w = widthAt(z),
          y = belt(z),
          bot = lower(z);
        return [
          [(w - 0.054) * m, bot, z],
          [(w - 0.015) * m, bot + 0.047, z],
          [w * m, bot + (y - bot) * 0.5, z],
          [(w + 0.006) * m, y - 0.086, z],
          [(w - 0.015) * m, y - 0.03, z],
          [(w - 0.058) * m, y, z],
          [(w - 0.16) * m, y + 0.023, z],
          [0.43 * m, y + 0.038, z],
          [0, y + 0.045, z],
        ];
      }),
      paint,
      m < 0,
    );
    for (let center of [-wb, wb]) {
      let row = Array.from({ length: 17 }, (_, i) => {
        let a = (i * pi) / 16,
          z = center - arch * cos(a);
        return [m * (widthAt(z) - 0.021), R + sin(a) * arch + 0.017, z];
      });
      pipe(row, 0.017, suv ? dark : paint);
      surface(
        row.map(([x, y, z]) => [
          [x, y, z],
          [x * 0.67, y - 0.005, z],
        ]),
        black,
        m > 0,
      );
    }
  }
  for (let dir of [-1, 1]) {
    let z = L * dir,
      w = widthAt(z),
      y = belt(z);
    surface(
      [
        [
          [-w + 0.052, 0.24, z],
          [0, 0.22, z],
          [w - 0.052, 0.24, z],
        ],
        [
          [-w, 0.47, z],
          [0, 0.49, z + dir * 0.04],
          [w, 0.47, z],
        ],
        [
          [-w + 0.058, y, z],
          [0, y + 0.045, z],
          [w - 0.058, y, z],
        ],
      ],
      paint,
      dir < 0,
    );
    panel(0, 0.268, z, 1.63, 0.127, 0.098, dark, 0.042);
  }
  panel(0, 0.284, 0, 1.61, 0.2, 4.27, black, 0.065);
  const F = van ? -1.65 : sport ? -1.1 : -1.19,
    A = van ? -0.933 : suv ? -0.555 : sport ? -0.52 : -0.364;
  const C = van ? 2.22 : suv || wagon ? 1.74 : sport ? 0.72 : 0.891,
    D = van ? 2.36 : suv || wagon ? 2.112 : sport ? 1.68 : 1.77;
  let capW = half - (van ? 0.105 : suv ? 0.157 : 0.211);
  function cabin(t, a, m) {
    const y0 = belt(t) + 0.013,
      y1 = roof - 0.061;
    return [
      m * ((half - 0.073) * (1 - a) + capW * a + 0.018 * sin(pi * a)),
      y0 + (y1 - y0) * a,
      t,
    ];
  }
  for (let m of [-1, 1]) {
    let z0 = van ? 0.13 : 0.246,
      z1 = van ? 0.17 : 0.188;
    let lowerEdge = [],
      upperEdge = [];
    for (let [u, v, r, s, col] of [
      [F, F + 0.084, A, A + 0.064, paint],
      [F + 0.084, z0 - 0.062, A + 0.064, z1 - 0.069, glass],
      [z0 - 0.062, z0 + 0.063, z1 - 0.069, z1 + 0.069, dark],
      [z0 + 0.063, D - 0.215, z1 + 0.069, C - 0.159, van ? paint : glass],
      [D - 0.215, D, C - 0.159, C, paint],
    ]) {
      let rows = [];
      for (let t of [0, 0.3, 0.65, 1]) {
        let low = u + (v - u) * t,
          high = r + (s - r) * t;
        lowerEdge.push(cabin(low, 0, m));
        upperEdge.push(cabin(high, 1, m));
        rows.push([0, 0.5, 1].map((a) => cabin(low + (high - low) * a, a, m)));
      }
      surface(rows, col, m > 0);
    }
    pipe(lowerEdge, 0.021, chrome);
    pipe(upperEdge, 0.022, paint);
    if (suv || wagon) pipe([cabin(1.32, 0, m), cabin(1.19, 1, m)], 0.04, dark);
    for (let z of [F + 0.112, z0, 1.111]) {
      let w = widthAt(z);
      pipe(
        [
          [m * (w - 0.02), 0.32, z],
          [m * (w + 0.006), 0.569, z],
          [m * (w + 0.006), belt(z) - 0.071, z],
          [m * (w - 0.061), belt(z), z],
        ],
        0.007,
        dark,
      );
    }
    pipe(
      [
        [m * (half - 0.03), 0.257, -wb + 0.44],
        [m * half, 0.227, 0],
        [m * (half - 0.03), 0.257, wb - 0.44],
      ],
      0.031,
      van ? black : paint,
    );
    for (let z of [0.041, 1.07])
      panel(
        m * (widthAt(z) + 0.013),
        belt(z) - 0.126,
        z,
        0.05,
        0.045,
        0.196,
        chrome,
        0.02,
      );
    panel(
      m * (half + 0.04),
      waist + 0.05,
      F + 0.125,
      0.244,
      0.112,
      0.181,
      paint,
      0.055,
    );
    panel(
      m * (half + 0.04),
      waist + 0.05,
      F + 0.217,
      0.195,
      0.088,
      0.021,
      glass,
      0.01,
    );
  }
  for (let [u, v, sgn] of [
    [F, A, -1],
    [D, C, 1],
  ]) {
    let rows = [];
    for (let a of [0, 0.45, 1]) {
      let [w, y, z] = cabin(u + (v - u) * a, a, 1);
      rows.push(
        [-1, -0.9, -0.56, 0, 0.56, 0.9, 1].map((k) => [
          k * w,
          y + (0.059 + 0.014 * a) * (1 - k * k),
          z + sgn * 0.109 * (1 - k * k),
        ]),
      );
    }
    surface(rows, glass, sgn == -1);
    pipe(rows[0], 0.024, dark);
    pipe(rows[2], 0.034, paint);
  }
  surface(
    [A - 0.07, A + 0.06, (A + C) * 0.5, C - 0.056, C + 0.061].map((z, i) =>
      [-1, -0.94, -0.67, 0, 0.67, 0.94, 1].map((t) => [
        t * capW,
        roof +
          0.036 * (1 - t * t) -
          0.044 * Math.abs(t) ** 5 -
          0.017 * abs(i - 2),
        z,
      ]),
    ),
    paint,
    true,
  );
  if (suv || wagon || van) {
    panel(0, roof - 0.029, C + 0.116, 1.55, 0.079, 0.286, paint, 0.037);
    for (let m of [-1, 1])
      pipe(
        [
          [m * 0.671, roof + 0.021, A + 0.18],
          [m * 0.671, roof + 0.076, A + 0.39],
          [m * 0.671, roof + 0.076, C - 0.36],
          [m * 0.671, roof + 0.014, C - 0.09],
        ],
        0.024,
        chrome,
      );
  }
  let nose = waist - 0.305;
  if (suv || van) {
    panel(0, nose - 0.09, -L - 0.048, 0.94, 0.31, 0.066, dark, 0.026);
    for (let n = -6; n <= 6; n++)
      panel(
        n * 0.072,
        nose - 0.09,
        -L - 0.09,
        0.021,
        0.27,
        0.021,
        van ? trim : chrome,
      );
  } else if (sport) {
    panel(0, nose - 0.11, -L - 0.056, 0.75, 0.134, 0.064, black, 0.04);
    panel(0, nose - 0.06, -L - 0.098, 0.72, 0.014, 0.014, trim);
  } else {
    panel(0, nose - 0.085, -L - 0.049, 1.015, 0.291, 0.068, black, 0.03);
    for (let i = 0; i < 6; i++)
      panel(
        0,
        nose - 0.207 + i * 0.047,
        -L - 0.091,
        0.984,
        0.011,
        0.016,
        i === 5 ? chrome : 0x4f5658,
      );
  }
  panel(0, 0.345, -L - 0.061, 1.26, 0.132, 0.047, dark, 0.02);
  for (let dir of [-1, 1]) {
    panel(0, 0.485, L * dir + dir * 0.103, 0.386, 0.166, 0.021, 0xe2a132);
    for (let j = -3; j <= 3; j++)
      panel(
        j * 0.043,
        0.491,
        L * dir + dir * 0.118,
        0.019,
        0.079,
        0.009,
        0x1c2529,
      );
  }
  for (let m of [-1, 1]) {
    let a = m * 0.478,
      b = m * 0.767,
      c = m * 0.906;
    for (let [z, dir, y, color] of [
      [-L, -1, nose, 0xfff3ce],
      [L, 1, waist - 0.148, 0xff1e12],
    ]) {
      let shape = [
        [a, y - 0.07, z + dir * 0.055],
        [b, y - 0.08, z + dir * 0.025],
        [c, y - 0.02, z - dir * 0.155],
        [m * 0.955, y + 0.01, z - dir * 0.31],
      ];
      surface(
        shape.map(([x, Y, Z]) => [
          [x, Y, Z],
          [x, Y + 0.128, Z],
        ]),
        dir < 0 ? lens : 0xab0815,
      );
      pipe(shape, 0.018, color);
      pipe(
        shape.slice(0, 3).map(([x, Y, Z]) => [x, Y + 0.092, Z]),
        0.021,
        color,
      );
    }
    for (let z of [-wb, wb]) {
      let w = half - 0.081;
      rim(m * w, R, z, R, 0.205, 0x101317);
      emit(
        new T.TorusGeometry(R * 0.845, R * 0.147, 6, 28).rotateY(pi * 0.5),
        0x141519,
        m * (w + 0.078),
        R,
        z,
      );
      rim(m * (w + 0.119), R, z, R * 0.703, 0.015, 0x80868b);
      rim(m * (w + 0.131), R, z, R * 0.612, 0.012, 0x282d35);
      for (let j = 0; j < 10; j++) {
        let a = j * pi * 0.2;
        emit(
          new T.BoxGeometry(0.026, 0.184, 0.025).rotateX(a + 0.167),
          chrome,
          m * (w + 0.143),
          R + 0.133 * cos(a),
          z + 0.133 * sin(a),
        );
      }
      rim(m * (w + 0.152), R, z, 0.065, 0.019, 0xa5a8aa);
      rim(m * (w + 0.163), R, z, 0.039, 0.013, black);
    }
    if (taxi) {
      rim(half * m, 0.683, -0.375, 0.213, 0.031, black);
      panel((half + 0.019) * m, 0.754, -0.375, 0.016, 0.05, 0.227, paint);
      panel((half + 0.019) * m, 0.67, -0.375, 0.016, 0.173, 0.064, paint);
      for (let i = 0; i < 9; i++)
        panel(
          (half + 0.011) * m,
          0.675 + (i % 2) * 0.048,
          0.315 + i * 0.074,
          0.014,
          0.045,
          0.074,
          black,
        );
    }
  }
  if (taxi) {
    panel(0, roof + 0.086, 0.341, 0.87, 0.09, 0.438, dark);
    panel(0, roof + 0.215, 0.341, 0.699, 0.19, 0.326, 0xfff3ce, 0.041);
    for (let m of [-1, 1])
      for (let i = -2; i < 3; i++)
        panel(
          i * 0.102,
          roof + 0.22,
          0.341 + m * 0.166,
          0.063,
          0.075,
          0.011,
          0x231c14,
        );
  }
  let out = mergeGeometries(parts);
  for (let g of parts) g.dispose();
  return out;
}
const types = [
  [0xffb90d, 0, true],
  [0x161c28, 0],
  [0xf3f3f2, 1],
  [0x852324, 4],
  [0x183a55, 2],
  [0x666d75, 0],
  [0xffb311, 1, true],
  [0xd4d4ce, 3],
  [0x292730, 1],
  [0x95999f, 2],
  [0xbfc3c7, 4],
  [0x172926, 0],
  [0x41444b, 3],
  [0x234463, 0],
];
const fleet = types.map(([color, type, taxi]) => model(color, taxi, type));

function vehicle(i, parent = scene) {
  let car = group(parent);
  car.userData.type = types[i][1];
  let chassis = mesh(fleet[i], carMat, car),
    shade = mesh(contactPlane, aoMaterial, car);
  shade.position.y = 0.052;
  shade.scale.set(4.45, 1, 8.2);
  return car;
}
let cars = [];
for (let i = 0; i < 195; i++)
  cars.push({
    car: vehicle(i % 4 == 0 ? (i % 8 == 0 ? 0 : 6) : 1 + (i % 13)),
    dir: 1,
    v: 8 + rand() * 6,
  });
const parked = group();
const birdShade = mesh(contactPlane, aoMaterial);
birdShade.scale.set(3.2, 1, 1.8);

let bagels = [],
  found = [];
try {
  found = JSON.parse(localStorage.flybyHarvest2 || "[]");
} catch {}
for (let loc of prizes) {
  let g = group();
  g.position.set(...loc);
  let bread = mesh(
    new T.TorusGeometry(4.5, 2.35, 12, 36),
    new T.MeshStandardMaterial({ color: 0xf79c36, roughness: 0.82 }),
    g,
  );
  for (let i = 0; i < 27; i++) {
    let t = rand() * pi * 2,
      u = rand() * 2 - 1;
    part(
      g,
      (4.5 + u) * cos(t),
      (4.5 + u) * sin(t),
      2.25,
      0.32,
      0.68,
      0.25,
      0xffefb5,
      leaf,
    ).rotation.z = t;
  }
  mesh(
    new T.TorusGeometry(9, 0.18, 6, 60),
    new T.MeshBasicMaterial({ color: 0xffdc52 }),
    g,
  );
  bagels.push(g);
}

const ring = group();
for (let [r, t, c] of [
  [13, 0.54, 0xffb619],
  [12.48, 0.17, 0xfff7b1],
  [13.7, 0.08, 0xffe582],
])
  mesh(
    new T.TorusGeometry(r, t, 8, 96),
    new T.MeshBasicMaterial({ color: c }),
    ring,
  );
for (let i = 0; i < 12; i++) {
  let a = (i * pi) / 6,
    m = mesh(cube, new T.MeshBasicMaterial({ color: 0xfff4bc }), ring);
  m.position.set(13 * cos(a), 13 * sin(a), 0);
  m.scale.set(1.5, 0.34, 1.2);
  m.rotation.z = a;
}
let p = new V(),
  heading = 0,
  v = 0,
  vy = 0,
  bank = 0,
  time = 0,
  elapsed = 0,
  index = 0,
  r = 0,
  target,
  paused = false,
  active = false,
  perched = false,
  ride = null,
  keys = {},
  toastTime = 0,
  muted = true,
  ctx,
  volume,
  records = {};
try {
  records = JSON.parse(localStorage.flybyManhattan2 || "{}");
} catch {}
function notify(s, t = 2) {
  $("toast").textContent = s;
  toastTime = t;
}
function beep(freq) {
  if (!ctx || muted) return;
  let o = ctx.createOscillator(),
    g = ctx.createGain();
  o.frequency.value = freq;
  o.connect(g);
  g.connect(ctx.destination);
  g.gain.setValueAtTime(0.085, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.36);
  o.start();
  o.stop(ctx.currentTime + 0.38);
}
function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    let buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
      a = buf.getChannelData(0),
      src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    src.buffer = buf;
    src.loop = true;
    src.connect(filter);
    filter.frequency.value = 540;
    volume = ctx.createGain();
    volume.gain.value = 0;
    filter.connect(volume);
    volume.connect(ctx.destination);
    src.start();
  }
  muted = !muted;
  soundIcon();
  beep(520);
}
function soundIcon() {
  $("sound").innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3zM' +
    (muted ? "17 9l5 6m0-6l-5 6" : "17 8q4 4 0 8m3-11q6 7 0 14") +
    '"/></svg>';
}
soundIcon();
let cockpit = false;
function toggleView() {
  cockpit = !cockpit;
  elevation = 0;
  zoom = 1;
  notify(
    cockpit ? "First person  ·  Drag to look around" : "Chase camera",
    1.4,
  );
}
$("eye").onclick = toggleView;
function streetStart() {
  start(6, [81, 2.15, 334]);
  orbit = 0.24;
  notify("");
}
function gate() {
  bagels.forEach((g, i) => (g.visible = r == 6 && !found.includes(i)));
  let path = routes[r][1];
  target = path[index] ? new V(...path[index]) : null;
  ring.visible = !!target;
  if (target) ring.position.copy(target);
  $("name").textContent = routes[r][0];
  $("mode").textContent = target ? "Checkpoint race" : "Bagel hunt";
  $("progress").innerHTML = path
    .map((_, i) => '<i class="' + (i < index ? "full" : "") + '"></i>')
    .join("");
  $("status").textContent = target
    ? index + " / " + path.length
    : found.length + " / 12";
}
function start(i, point) {
  inspected = -1;
  orbit = elevation = 0;
  zoom = 1;
  r = i;
  index = elapsed = v = vy = bank = 0;
  active = perched = false;
  ride = null;
  heading = [0, 0, pi, pi, 0, 0, 0][r];
  p.set(...(point || launches[r]));
  stream(true);
  traffic(0);
  gate();
  notify(r == 6 ? "Find the golden bagels marked on your map" : "", 4);
  resume();
}
function resume() {
  if (!target && r != 6) {
    r = 6;
    index = 0;
    gate();
  }
  paused = false;
  $("overlay").hidden = true;
  keys = {};
}
function panel(title, body, buttons) {
  $("panel").scrollTop = 0;
  $("panel").classList.remove("wide");
  paused = true;
  keys = {};
  $("overlay").hidden = false;
  $("panel").innerHTML =
    "<small>Flyby &nbsp; / &nbsp; New York City</small><h1>" +
    title +
    "</h1>" +
    body;
  for (let [label, fn, style] of buttons) {
    let b = document.createElement("button");
    b.textContent = label;
    b.className = style || "";
    b.onclick = fn;
    $("panel").append(b);
  }
}
function menu() {
  $("hud").hidden = false;
  panel(
    "Flight paused",
    "<p>Hold W to accelerate. Release to glide. Steer with A / D, climb with Space, dive with S and boost with Shift. Hold X to brake. Descend onto a rooftop or a moving car to land. Space takes off.</p><p>G takes you to street level. F switches cameras. Drag to look around, scroll to zoom, and press H to hide the display. M opens fast travel. T changes the time of day. R restarts your route. Esc resumes.</p>",
    [
      ["Resume flight", resume, "primary"],
      ["Browse this block · B", currentBlock],
      ["Street level · Fifth Avenue", streetStart],
      ["City map & races", atlas],
      ...(found.length == 12
        ? [
            [
              "Play bagel hunt again",
              () => {
                found = [];
                try {
                  localStorage.flybyHarvest2 = "[]";
                } catch {}
                start(6);
              },
            ],
          ]
        : []),
      ["Restart flight", () => start(r)],
      [
        muted ? "Enable sound" : "Mute sound",
        () => {
          audio();
          menu();
        },
      ],
    ],
  );
}
const ports = [
  ["Fifth Avenue · Street level", 81, 342],
  ["Inwood", -1885, -14680],
  ["Washington Heights", -2010, -11550],
  ["Harlem", -380, -8100],
  ["Columbia University", -1440, -7060],
  ["Central Park", -307, -3300],
  ["Upper West Side", -1333, -3950],
  ["Upper East Side", 687, -4280],
  ["Times Square", -454, -882],
  ["Hudson Yards", -1340, 390],
  ["Empire State", 81, 587],
  ["East Village", 1375, 2210],
  ["SoHo", -122, 3420],
  ["Brooklyn Bridge", 1610, 4650],
  ["World Trade Center", -310, 4970],
  ["Battery Park", 245, 5810],
  ["Liberty Island", -1161, 8390],
  ["Marble Hill", -1915, -15400],
  ["Roosevelt Island", 1910, -2860],
  ["Randall’s Island", 2190, -6490],
  ["Governors Island", 730, 7490],
];
function flyTo(x, z) {
  if (x == 81 && z == 342) {
    streetStart();
    return;
  }
  let y = 165;
  if (z == 8390) {
    start(6, [-1161, 75, 8390]);
    return;
  }
  if (x == -1885) {
    start(6, [-1885, 137, -14680]);
    heading = pi;
    return;
  }
  if (x == -454 && z == -882) {
    start(6, [-503, 3.2, -851]);
    return;
  }
  for (let [h, , q] of B) {
    let b = bounds(q);
    if (abs(x - b.x) < b.w + 38 && abs(z - b.z) < b.d + 38) y = max(y, h + 62);
  }
  for (let b of solid)
    if (abs(x - b.x) < b.w + 30 && abs(z - b.z) < b.d + 30)
      y = max(y, b.h + 45);
  start(6, [x, y, z]);
}
const cleanName = (t) =>
  t
    .toUpperCase()
    .replace(/(\d+)(ST|ND|RD|TH)\b/g, "$1")
    .replace(
      /\b(WEST|EAST|STREET|AVENUE|FIFTH|FIRST|SECOND|THIRD|FOURTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH)\b/g,
      (k) =>
        ({
          WEST: "W",
          EAST: "E",
          AVENUE: "AVE",
          STREET: "ST",
          FIRST: 1,
          SECOND: 2,
          THIRD: 3,
          FOURTH: 4,
          FIFTH: 5,
          SIXTH: 6,
          SEVENTH: 7,
          EIGHTH: 8,
          NINTH: 9,
          TENTH: 10,
        })[k],
    )
    .replace(/[^A-Z0-9]/g, "");
let directory;
function findStreet() {
  panel(
    "Street finder",
    '<input id="find" placeholder="Address, business or neighborhood" aria-label="Search Manhattan" style="box-sizing:border-box;width:100%;background:white;border:none;border-radius:10px;padding:13px;color:#192338;font:16px system-ui;user-select:text"><div id="results" style="max-height:43vh;overflow:auto;margin:10px 0"></div>',
    [
      ["Browse current block · B", currentBlock],
      ["Back to map", atlas],
      ["Resume", resume],
    ],
  );
  directory ??= details.flatMap(([addr, , , , zone, , , front, biz], i) =>
    addr && front.length
      ? [
          {
            i,
            addr,
            area: N[zone][0],
            a: cleanName(addr),
            n: cleanName(N[zone][0]),
            b: biz.map(cleanName),
          },
        ]
      : [],
  );
  const input = $("find"),
    list = $("results");
  input.oninput = () => {
    list.replaceChildren();
    let q = cleanName(input.value),
      seen = new Set();
    let rows = q
      ? directory
          .filter(
            (d) =>
              d.a.includes(q) ||
              d.n.includes(q) ||
              d.b.some((b) => b.includes(q)),
          )
          .map((d) => [
            d,
            d.a === q
              ? 0
              : d.a.startsWith(q)
                ? 1
                : d.b.some((b) => b.includes(q))
                  ? 2
                  : d.a.includes(q)
                    ? 3
                    : 4,
          ])
          .sort((a, b) => a[1] - b[1])
          .map((t) => t[0])
      : [
          "72 GREENE ST",
          "75 GREENE ST",
          "125 GREENE ST",
          "139 GREENE ST",
          "129 W 119 ST",
          "24 PELL ST",
          "63 WALL ST",
          "256 5 AVE",
          "86 BEDFORD ST",
          "144 W 70 ST",
          "538 W 181 ST",
        ].map((s) => directory.find((d) => d.addr === s));
    for (let d of rows) {
      if (!d || seen.has(d.addr)) continue;
      seen.add(d.addr);
      const btn = document.createElement("button"),
        sub = document.createElement("div");
      btn.style.cssText =
        "width:100%;height:auto;text-align:left;padding:10px 14px;white-space:normal";
      btn.textContent = d.addr;
      sub.style.cssText = "font:13px system-ui;opacity:.8;margin-top:3px";
      sub.textContent =
        details[d.i][8][d.b.findIndex((b) => q && b.includes(q))] ||
        (photoRecord(d.i) ? "Photo reference · SoHo" : d.area);
      btn.append(sub);
      btn.onclick = () => visit(d.i);
      let row = document.createElement("div");
      row.style.cssText = "display:flex;align-items:center;gap:4px";
      row.append(btn, frontageLink(d.i));
      list.append(row);
      if (seen.size === 16) break;
    }
    if (!seen.size)
      list.textContent = "No matching frontage. Try a shorter search.";
    list.scrollTop = 0;
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") list.querySelector("button")?.click();
  };
  input.oninput();
  input.focus();
}
let inspected = -1;
const geoPoint = (x, z) => [
  40.74844 + (-0.484 * x - 0.875 * z) / 111055 / (0.875 ** 2 + 0.484 ** 2),
  -73.985664 + (0.875 * x - 0.484 * z) / 84400 / (0.875 ** 2 + 0.484 ** 2),
];
function streetURL(i) {
  let { x, z, mx, mz } = viewpoint(i);
  let [lat, lon] = geoPoint(x, z),
    [a, b] = geoPoint(mx, mz);
  let bearing =
    ((Math.atan2((b - lon) * Math.cos((lat * pi) / 180), a - lat) * 180) / pi +
      360) %
    360;
  return (
    "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" +
    lat.toFixed(6) +
    "%2C" +
    lon.toFixed(6) +
    "&heading=" +
    bearing.toFixed(1) +
    "&pitch=11&fov=80"
  );
}
function frontageLink(i) {
  let a = document.createElement("a");
  a.href = streetURL(i);
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = "Street View ↗";
  a.style.cssText =
    "text-align:center;color:#ffdb72;font-size:12px;text-decoration:none;padding:12px 4px;min-width:94px";
  a.title = "Open nearby imagery on Google Maps";
  return a;
}
function blockPanel(i) {
  let d = details[i],
    block = taxBlocks[i];
  let ids = details.flatMap((v, k) =>
    v[0] && v[7].length && block && taxBlocks[k] == block ? [k] : [],
  );
  if (!ids.length) ids = [i];
  const label = (k) => details[k][0].replace(/^\S+ /, "");
  ids.sort(
    (a, b) =>
      label(a).localeCompare(label(b)) ||
      parseInt(details[a][0]) - parseInt(details[b][0]),
  );
  panel(
    "Block " + (block || "view"),
    '<div id="blockRows" style="max-height:49vh;overflow:auto"></div>',
    [
      ["Street finder", findStreet],
      ["Resume", resume],
    ],
  );
  let list = $("blockRows");
  for (let k of ids) {
    let row = document.createElement("div"),
      btn = document.createElement("button"),
      sub = document.createElement("div");
    row.style.cssText = "display:flex;align-items:center;gap:4px";
    if (i === k) btn.className = "primary";
    btn.textContent = details[k][0];
    sub.style.cssText = "font:12px system-ui;margin-top:5px;opacity:.84";
    sub.textContent = [
      photoRecord(k) ? "Photo reference" : "Estimated façade",
      details[k][5],
      details[k][8].join(" · "),
    ]
      .filter(Boolean)
      .join(" · ");
    btn.append(sub);
    btn.onclick = () => visit(k);
    row.append(btn, frontageLink(k));
    list.append(row);
  }
  list.querySelector(".primary")?.scrollIntoView({ block: "nearest" });
}
function currentBlock() {
  if (
    inspected >= 0 &&
    Math.hypot(p.x - B[inspected][2][0], p.z - B[inspected][2][1]) < 70
  )
    return blockPanel(inspected);
  let best = Infinity,
    index = -1;
  for (let [i, d] of details.entries()) {
    if (!(d[0] && d[7].length && taxBlocks[i])) continue;
    let q = B[i][2],
      j = d[7][0],
      dist = (p.x - q[j]) ** 2 + (p.z - q[j + 1]) ** 2;
    if (dist < best) {
      best = dist;
      index = i;
    }
  }
  if (index >= 0) blockPanel(index);
}

const viewpointCache = new Map();
function viewpoint(i) {
  if (viewpointCache.has(i)) return viewpointCache.get(i);
  let d = details[i],
    q = B[i][2],
    j = d[7][0],
    k = (j + 2) % q.length,
    mx = (q[j] + q[k]) / 2,
    mz = (q[j + 1] + q[k + 1]) / 2,
    nx = q[k + 1] - q[j + 1],
    nz = q[j] - q[k],
    L = Math.hypot(nx, nz) || 1;
  nx /= L;
  nz /= L;
  let best = Infinity,
    x = mx + nx * 10,
    z = mz + nz * 10,
    angle = Math.atan2(nz, nx);
  for (let t of tiles.values())
    for (let s of t.s) {
      if (!s.road || abs(nx * s.dx + nz * s.dz) > 0.7) continue;
      let u = clamp((mx - s.x) * s.dx + (mz - s.z) * s.dz, 0, s.len),
        X = s.x + u * s.dx,
        Z = s.z + u * s.dz;
      let dist = Math.hypot(X - mx, Z - mz);
      if (dist > 48 || (X - mx) * nx + (Z - mz) * nz < 3) continue;
      let score = dist + (d[0].endsWith(s.name) ? 0 : 14);
      if (score >= best) continue;
      let dir = s.dir == "TF" ? -1 : 1,
        offset = clamp(u - dir * dist * 0.7, 0, s.len) - u;
      best = score;
      x = X + s.dx * offset;
      z = Z + s.dz * offset;
      angle = Math.atan2(dir * s.dx, -dir * s.dz);
    }
  let pt = { x, z, mx, mz, angle };
  viewpointCache.set(i, pt);
  return pt;
}
function visit(i) {
  const { x, z, mx, mz, angle } = viewpoint(i),
    d = details[i];
  start(6, [x, 1.58, z]);
  inspected = i;
  cockpit = true;
  heading = angle;
  let a = Math.atan2(mx - x, z - mz) - angle;
  orbit = Math.atan2(sin(a), cos(a));
  elevation = photoRecord(i) ? -0.43 : -0.21;
  notify([d[0], d[5], "B · Browse block"].filter(Boolean).join("  ·  "), 5);
}
function mountFind() {
  let btn = document.createElement("button");
  btn.className = "primary";
  btn.textContent = "Find an address or business";
  btn.id = "finder";
  btn.onclick = findStreet;
  $("ports").before(btn);
}

function atlas() {
  panel(
    "Manhattan",
    '<div class="layout"><div><canvas id=atlas width=620 height=1400></canvas></div><section><small>Fast travel</small><select id=ports><option disabled selected>Choose a destination</option>' +
      ports
        .map(([n], i) => '<option value="' + i + '">' + n + "</option>")
        .join("") +
      "</select><p>Tap anywhere on the map to fly from that spot.</p><small>Flight routes</small><div id=list></div></section></div>",
    [],
  );
  $("panel").classList.add("wide");
  mountFind();
  for (let [i, [title]] of routes.entries()) {
    let b = document.createElement("button");
    b.innerHTML =
      title +
      '<span style="float:right">' +
      (records[i] ? records[i] + " s" : "↗") +
      "</span>";
    if (r == i) b.className = "primary";
    b.onclick = () => start(i);
    $("list").append(b);
  }
  let back = document.createElement("button");
  back.textContent = "Resume";
  back.onclick = resume;
  $("list").append(back);
  $("ports").onchange = (e) => flyTo(...ports[e.target.value].slice(1));
  let a = $("atlas");
  drawMap(a, true);
  a.onclick = (e) =>
    flyTo(
      clamp((e.offsetX / a.clientWidth) * 11160 - 6180, -4650, 3900),
      clamp((e.offsetY / a.clientHeight) * 25200 - 16200, -16000, 8800),
    );
}
function drawMap(canvas, big = false) {
  let c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  c.save();
  c.clearRect(0, 0, w, h);
  if (!big) {
    c.translate(160, 160);
    c.beginPath();
    c.arc(0, 0, 160, 0, pi * 2);
    c.clip();
  }
  c.fillStyle = "#234865";
  c.fillRect(-w, -h, 2 * w, 2 * h);
  if (big) {
    c.scale(1 / 18, 1 / 18);
    c.translate(6180, 16200);
  } else {
    c.rotate(-heading);
    c.scale(0.46, 0.46);
    c.translate(-p.x, -p.z);
  }
  function shape(q, col) {
    c.fillStyle = col;
    c.beginPath();
    for (let i = 0; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]);
    c.fill();
  }
  if (big) {
    for (let [id, q] of L) shape(q, id == 1 ? "#99a4ac" : "#314a57");
    for (let [, q] of P) shape(q, "#4f9568");
    c.strokeStyle = "#516178";
    c.lineWidth = 14;
    c.beginPath();
    for (let [, w, , , q] of S)
      if (w >= 10) {
        c.moveTo(q[0], q[1]);
        for (let i = 2; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]);
      }
    c.stroke();
    c.font = "bold 395px Arial";
    c.fillStyle = "white";
    c.shadowColor = "#16202d";
    c.shadowBlur = 7;
    for (let i of [1, 2, 3, 5, 8, 12, 15, 16]) {
      let [name, x, z] = ports[i];
      c.fillText(name, x + 430, z);
    }
    c.shadowBlur = 0;
  } else {
    for (let b of mainland)
      if (abs(p.x - b.x) < b.w + 370 && abs(p.z - b.z) < b.d + 370)
        shape(b.q, "#868f96");
    for (let b of garden)
      if (abs(p.x - b.x) < b.w + 370 && abs(p.z - b.z) < b.d + 370)
        shape(b.q, "#4d835c");
    for (let b of nearby)
      if (abs(p.x - b.x) < 370 && abs(p.z - b.z) < 370)
        shape(b.q, b.h > 90 ? "#273349" : "#475367");
    c.strokeStyle = "#c2c6be";
    c.lineWidth = 5;
    c.beginPath();
    for (let s of roads)
      if (s.road) {
        c.moveTo(s.x, s.z);
        c.lineTo(s.X, s.Z);
      }
    c.stroke();
  }
  if (target || big)
    for (let [i, [, path]] of routes.entries()) {
      if (!path.length || (!big && i != r)) continue;
      c.strokeStyle = r == i ? "#ffdc51" : "#ffc692";
      c.lineWidth = big ? 60 : 5;
      c.setLineDash(big ? [] : [12, 10]);
      c.beginPath();
      if (!big) c.moveTo(p.x, p.z);
      for (let [x, y, z] of path.slice(big ? 0 : index)) c.lineTo(x, z);
      c.stroke();
      if (!big) {
        c.fillStyle = "#ffdb49";
        c.beginPath();
        c.arc(target.x, target.z, 17, 0, 7);
        c.fill();
      }
    }
  if (r == 6 || big)
    for (let g of bagels) {
      if (found.includes(bagels.indexOf(g))) continue;
      c.beginPath();
      c.arc(g.position.x, g.position.z, big ? 108 : 16, 0, 7);
      c.fillStyle = "#ffb831";
      c.fill();
      c.strokeStyle = "#fff7c2";
      c.lineWidth = big ? 32 : 3;
      c.setLineDash([]);
      c.stroke();
    }
  c.translate(p.x, p.z);
  c.rotate(heading);
  let scale = big ? 15 : 1.5;
  c.scale(scale, scale);
  c.fillStyle = "white";
  c.shadowColor = "#152138";
  c.shadowBlur = 6;
  c.beginPath();
  c.moveTo(0, -24);
  c.lineTo(18, 19);
  c.lineTo(0, 11);
  c.lineTo(-18, 19);
  c.fill();
  c.restore();
}
const garden = P.map(([, q]) => bounds(q));
let orbit = 0,
  elevation = 0,
  zoom = 1,
  drag = null;
const view = renderer.domElement;
view.style.touchAction = "none";
view.onpointerdown = (e) => {
  if (!paused) {
    view.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, orbit, elevation];
  }
};
view.onpointermove = (e) => {
  if (drag) {
    orbit = drag[2] - (e.clientX - drag[0]) * 0.007;
    elevation = clamp(drag[3] + (e.clientY - drag[1]) * 0.004, -0.32, 1.05);
  }
};
view.onlostpointercapture = () => (drag = null);
view.onwheel = (e) => {
  zoom = clamp(zoom + e.deltaY * 0.001, 0.81, 2.15);
};
let mood = 0;
function cycle() {
  mood = (mood + 1) % 3;
  env.night.value = +(mood == 1);
  env.day.value = +(mood == 2);
  light.intensity = [2.15, 0.82, 2.7][mood];
  light.color.set([0xffdbac, 0x99bfff, 0xffffec][mood]);
  notify(["Golden hour", "Midnight", "Clear skies"][mood]);
}
$("light").onclick = cycle;

function rFinished() {
  active = false;
  v = vy = 0;
}
function win() {
  rFinished();
  let t = elapsed.toFixed(2),
    best = !records[r] || +t < +records[r];
  if (best) {
    records[r] = t;
    try {
      localStorage.flybyManhattan2 = JSON.stringify(records);
    } catch {}
  }
  panel(
    best ? "Personal best!" : "Race complete",
    "<p>" +
      routes[r][0] +
      " &nbsp; • &nbsp; " +
      index +
      ' rings<br><strong style="font-size:36px">' +
      t +
      " s</strong><br>Best time &nbsp; " +
      records[r] +
      " s</p>",
    [
      ["Next route", () => start((r + 1) % 6), "primary"],
      ["Race again", () => start(r)],
      [
        "Explore from here",
        () => {
          r = 6;
          index = 0;
          gate();
          resume();
        },
      ],
      ["City map", atlas],
    ],
  );
}
$("pause").onclick = menu;
$("routes").onclick = $("map").onclick = $("mission").onclick = atlas;
$("sound").onclick = audio;
const key = (e) =>
  ({ arrowup: "w", arrowdown: "s", arrowleft: "a", arrowright: "d" })[
    e.key.toLowerCase()
  ] || e.key.toLowerCase();
onkeydown = (e) => {
  if (e.target?.tagName == "INPUT" && e.key != "Escape") return;
  if (e.key == "/") {
    e.preventDefault();
    findStreet();
    return;
  }
  let k = key(e);
  if (e.repeat) return;
  if (k === "b") {
    currentBlock();
    return;
  }
  if (k == "f" && !paused) toggleView();
  else if (k == "g" && !paused) streetStart();
  else if (k == "escape") paused ? resume() : menu();
  else if (k == "m") paused ? resume() : atlas();
  else if (k == "h") $("hud").hidden = !$("hud").hidden;
  else if (k == "t") cycle();
  else if (k == "r") start(r);
  else if (!paused) keys[k] = true;
};
onkeyup = (e) => (keys[key(e)] = false);
onblur = () => {
  if (active && !paused) menu();
  keys = {};
};
for (let el of document.querySelectorAll("[data-k]")) {
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    if (el.dataset.k == "w") {
      active = true;
      if (perched) {
        ride = null;
        perched = false;
        vy = 11;
      }
      v = max(15, v);
    }
    keys[el.dataset.k] = true;
    el.classList.add("on");
  };
  el.onlostpointercapture = () => {
    keys[el.dataset.k] = false;
    el.classList.remove("on");
  };
}
const sunCam = new T.OrthographicCamera(-725, 725, 725, -725, 2, 4400);
const depth = new T.WebGLRenderTarget(2048, 2048);
depth.depthTexture = new T.DepthTexture(2048, 2048);
const depthMat = new T.MeshBasicMaterial({ side: T.DoubleSide });
Object.assign(env, {
  shadowTex: { value: depth.depthTexture },
  lightMatrix: { value: new T.Matrix4() },
});
let shadowRadius = 0;
let shadowPos = new V(1e6, 0, 0);
function shadows() {
  let radius = p.y < 60 ? 155 : 725;
  if (
    (shadowRadius == radius &&
      Math.hypot(p.x - shadowPos.x, p.z - shadowPos.z) < radius * 0.23) ||
    env.night.value
  )
    return;
  shadowRadius = radius;
  Object.assign(sunCam, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
  });
  sunCam.updateProjectionMatrix();
  shadowPos.set(p.x, radius == 155 ? 10 : 70, p.z);
  sunCam.position.copy(shadowPos).add(new V(1390, 1190, -960));
  sunCam.lookAt(shadowPos);
  sunCam.updateMatrixWorld();
  env.lightMatrix.value.multiplyMatrices(
    sunCam.projectionMatrix,
    sunCam.matrixWorldInverse,
  );
  cityGroup.traverse((m) => {
    if (m.isMesh) m.material = depthMat;
  });
  renderer.setRenderTarget(depth);
  renderer.render(cityGroup, sunCam);
  renderer.setRenderTarget(null);
  cityGroup.traverse((m) => {
    if (m.isMesh) m.material = walls;
  });
}
const glimmer = document.createElement("canvas");
glimmer.width = glimmer.height = 128;
const gc = glimmer.getContext("2d"),
  glo = gc.createRadialGradient(64, 64, 0, 64, 64, 64);
for (let [t, a] of [
  [0, 0.93],
  [0.07, 0.53],
  [0.23, 0.18],
  [0.55, 0.04],
  [1, 0],
])
  glo.addColorStop(t, "rgba(255,255,255," + a + ")");
gc.fillStyle = glo;
gc.fillRect(0, 0, 128, 128);
const gleamMap = new T.CanvasTexture(glimmer);
const gleams = [0xffdfad, 0xff4822, 0x30ffcb].map(
  (color) =>
    new T.SpriteMaterial({
      map: gleamMap,
      color,
      blending: T.AdditiveBlending,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
);
function gleam(parent, x, y, z, size, i = 0) {
  let m = new T.Sprite(gleams[i]);
  parent.add(m);
  m.position.set(x, y, z);
  m.scale.setScalar(size);
}
const tracks = new T.InstancedMesh(contactPlane, aoMaterial, 140);
tracks.frustumCulled = false;
scene.add(tracks);
const traceMat = new T.MeshBasicMaterial({
  map: gleamMap,
  color: 0xffc48c,
  blending: T.AdditiveBlending,
  transparent: true,
  depthWrite: false,
  opacity: 0.47,
});
const traceRed = traceMat.clone();
traceRed.color.set(0xff2311);

function attachLights() {
  for (let a of cars) {
    let on = a.car.visible && p.y < 24 && a.car.position.distanceTo(p) < 56;
    if (on && !a.bulbs) {
      let lights = (a.bulbs = group(a.car));
      let type = a.car.userData.type;
      lights.scale.z = type == 3 ? 1.08 : type == 4 ? 0.957 : 1.025;
      lights.position.y = type == 3 ? 0.06 : type == 1 ? -0.04 : -0.119;
      for (let m of [-1, 1]) {
        gleam(lights, 0.72 * m, 0.818, -2.409, 1.56);
        gleam(lights, 0.716 * m, 0.84, 2.426, 0.83, 1);
        let s = mesh(contactPlane, traceMat, lights);
        s.position.set(0.71 * m, 0.058, -3.6);
        s.scale.set(2.5, 1, 6.2);
        s = mesh(contactPlane, traceRed, lights);
        s.position.set(0.71 * m, 0.056, 2.8);
        s.scale.set(1.38, 1, 4.5);
      }
    }
    if (a.bulbs) a.bulbs.visible = on;
  }
  gleams[0].opacity = env.day.value ? 0.24 : env.night.value ? 0.91 : 0.61;
  traceMat.opacity = env.night.value ? 0.86 : 0.41;
  traceRed.opacity = env.night.value ? 0.64 : 0.26;
}
function planter(x, z, a, b) {
  oriented(x, 0.57, z, 1.8, 0.75, 0.78, 0x353836, a, b, 8);
  oriented(x, 0.95, z, 1.9, 0.085, 0.88, 0x55524c, a, b);
  oriented(x, 1, z, 1.79, 0.049, 0.76, 0x201510, a, b);
  for (let j = -1; j <= 1; j++)
    for (let i = 0; i < 3; i++)
      leafy(
        x + j * a * 0.55,
        1.26,
        z + j * b * 0.55,
        0.89,
        0.875,
        i * 1.05,
        10,
      );
}

import modelFile0 from "./people/aisha_formal.glb";
import modelFile1 from "./people/andre_casual.glb";
import modelFile2 from "./people/arjun_smart.glb";
import modelFile3 from "./people/emma_casual.glb";
import modelFile4 from "./people/kenji_formal.glb";
import modelFile5 from "./people/mei_casual.glb";
import modelFile6 from "./people/noah_smart.glb";
import modelFile7 from "./people/olivia_smart.glb";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as rigClone } from "three/addons/utils/SkeletonUtils.js";
const crowd = group(),
  walkers = [],
  walkerFiles = [
    modelFile0,
    modelFile1,
    modelFile2,
    modelFile3,
    modelFile4,
    modelFile5,
    modelFile6,
    modelFile7,
  ];
const rigLoader = new GLTFLoader();
const peopleReady = Promise.all(
  walkerFiles.map(async (bytes, i) => {
    const gl = await rigLoader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      "",
    );
    let root = gl.scene;
    root.traverse((m) => {
      if (m.isMesh) {
        m.frustumCulled = false;
        m.material.roughness = 0.82;
        m.material.metalness = 0;
      }
    });
    walkers[i] = {
      root,
      clip: gl.animations.find((a) => a.name == "Walk"),
      pool: [],
    };
  }),
).catch((e) => console.error("Pedestrian model", e));
let peds = [],
  lastPed = new V(1e6, 0, 0),
  dummy = new T.Object3D();
function pedestrians() {
  crowd.visible = tracks.visible = p.y < 95;
  if (!crowd.visible) return;
  if (Math.hypot(lastPed.x - p.x, lastPed.z - p.z) > 70) {
    lastPed.copy(p);
    peds = [];
    let list = roads
      .filter((s) => s.road && s.len > 28)
      .sort(
        (a, b) =>
          Math.hypot((a.x + a.X) / 2 - p.x, (a.z + a.Z) / 2 - p.z) -
          Math.hypot((b.x + b.X) / 2 - p.x, (b.z + b.Z) / 2 - p.z),
      );
    for (let s of list.slice(0, 26)) {
      let n = s.w > 11 ? 12 : 6;
      for (let i = 0; i < n; i++) {
        let r = abs(sin(s.x * 312.72 + s.z * 98.1 + i * 152.1) * 43247.7) % 1;
        peds.push({
          s,
          along: r * s.len,
          side: i % 2 ? 1 : -1,
          dir: i % 4 > 1 ? -1 : 1,
          pace: 1.04 + 0.45 * ((r * 13) % 1),
          model: floor(r * 123) % 8,
          offset: ((r * 37) % 1) * 1.28,
          scale: 0.926 + 0.133 * ((r * 7) % 1),
        });
      }
    }
  }
  let candidates = [];
  for (let ped of peds) {
    let { s, along, side, dir, pace } = ped,
      u = (((along + time * pace * dir) % s.len) + s.len) % s.len;
    let offset = (s.w * 0.5 + 1.92 + ped.offset) * side;
    let x = s.x + s.dx * u - s.dz * offset,
      z = s.z + s.dz * u + s.dx * offset;
    let dx = x - p.x,
      dz = z - p.z,
      d = dx * dx + dz * dz;
    if (
      d > 108 ** 2 ||
      (d > 50 &&
        dx * sin(heading + orbit) - dz * cos(heading + orbit) <
          0.12 * Math.sqrt(d))
    )
      continue;
    candidates.push({ ped, x, z, d });
  }
  candidates.sort((a, b) => a.d - b.d);
  tracks.count = 0;
  for (let asset of walkers) if (asset) asset.used = 0;
  for (let { ped, x, z, d } of candidates.slice(0, 42)) {
    let asset = walkers[ped.model];
    if (!asset || asset.used >= 8) continue;
    let { s, dir, scale, pace } = ped;
    let k = asset.used++,
      actor = asset.pool[k];
    if (!actor) {
      let person = rigClone(asset.root),
        model = group(crowd);
      model.add(person);
      let mixer = new T.AnimationMixer(person);
      let act = mixer.clipAction(asset.clip);
      act.play();
      let dye = pick([0xffffff, 0x9dcbff, 0xe1bea4, 0xcba0ac, 0x7abca8]);
      person.traverse((m) => {
        if (m.isMesh && m.name.includes("Outfit")) {
          m.material = m.material.clone();
          m.material.color.set(dye);
        }
      });
      actor = asset.pool[k] = { model, mixer };
    }
    let { model, mixer } = actor;
    model.visible = true;
    model.position.set(x, 0.245, z);
    model.rotation.y = Math.atan2(s.dx * dir, s.dz * dir);
    model.scale.setScalar(scale);
    if (d < 900 || counter % 3 == 0 || actor.last !== ped)
      mixer.setTime(((time * pace) / 1.34 + ped.along) % asset.clip.duration);
    actor.last = ped;
    dummy.position.set(x, 0.271, z);
    dummy.scale.set(1.24, 1, 1.08);
    dummy.updateMatrix();
    tracks.setMatrixAt(tracks.count++, dummy.matrix);
  }
  for (let asset of walkers)
    if (asset)
      for (let j = asset.used; j < asset.pool.length; j++)
        asset.pool[j].model.visible = false;
  tracks.instanceMatrix.needsUpdate = true;
}

const ads = [];
function billboard(x, y, z, w, h, angle, i) {
  let a = document.createElement("canvas");
  a.width = 512;
  a.height = 768;
  let c = a.getContext("2d"),
    pal = ["#e72758", "#0065ee", "#8725dd", "#ec5518", "#00b394", "#111528"],
    g = c.createLinearGradient(0, 0, 510, 768);
  g.addColorStop(0, pal[i % 6]);
  g.addColorStop(1, pal[(i + 2) % 6]);
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 768);
  c.fillStyle = "#ffffff32";
  for (let j = 0; j < 10; j++) {
    c.beginPath();
    c.arc(256, 370, 32 * j, 0, 7);
    c.lineWidth = 10;
    c.strokeStyle = "#ffffff35";
    c.stroke();
  }
  c.fillStyle = "white";
  c.textAlign = "center";
  c.font = "bold 36px Arial";
  c.fillText("NEW YORK CITY", 256, 70);
  c.font = "italic 1000 105px Arial";
  c.fillText(
    ["FLYBY", "NIGHT", "EAST", "LIVE", "DIVE", "SOAR"][i % 6],
    256,
    410,
  );
  c.font = "bold 26px Arial";
  c.fillText("B R O A D W A Y", 256, 713);
  let tex = new T.CanvasTexture(a);
  tex.colorSpace = T.SRGBColorSpace;
  let m = mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }),
  );
  m.position.set(x, y, z);
  m.rotation.y = angle;
  ads.push(m);
}
for (let i = 0; i < 16; i++) {
  let z = -862 - i * 20,
    x = -486;
  billboard(x, 19 + (i % 4) * 3, z, 18, 28, -pi * 0.5, i);
  billboard(
    -523 - max(0, -z - 938) * 0.255,
    25,
    z,
    18,
    38,
    pi * 0.5 + 0.23,
    i + 3,
  );
}
billboard(-528, 37, -1102, 26, 68, 0, 4);
const ferries = [];
for (let [x, z, X, Z] of [
  [-1280, 4350, -2410, -4300],
  [1410, 5620, -335, 7540],
  [2790, 3720, 2230, 850],
  [-1450, 6030, -30, 7250],
]) {
  let f = group();
  part(f, 0, 1, 0, 15, 4, 53, 0x284152);
  part(f, 0, 5, 0, 14, 5, 44, 0xeb8237);
  part(f, 0, 9, 0, 12, 4, 35, 0xfff1d6);
  part(f, 0, 9, 0, 12.2, 1.8, 35.2, 0x36546a);
  part(f, 0, 12, -7, 9, 3, 12, 0xfff7e6);
  ferries.push({ x, z, X, Z, f, d: Math.hypot(X - x, Z - z) });
}
import leavesUrl from "./leaves.png";
env.foliage = { value: loader.load(leavesUrl) };
const sidewalk = group();
let pavementMesh,
  streetCenter = new V(1e6, 0, 0);
const nameplates = new Map();
function streetSign(name, x, y, z, angle) {
  if (!nameplates.has(name)) {
    let cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 96;
    let c = cv.getContext("2d");
    c.fillStyle = "#0a533f";
    c.fillRect(0, 0, 512, 96);
    c.lineWidth = 4;
    c.strokeStyle = "#e2e7df";
    c.strokeRect(5, 5, 502, 86);
    c.font = "bold 55px Arial";
    c.fillStyle = "#faf9ef";
    c.textAlign = "center";
    c.fillText(name, 256, 68, 472);
    let tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    nameplates.set(name, new T.MeshBasicMaterial({ map: tex }));
  }
  for (let angle2 of [angle, angle + pi]) {
    let board = mesh(signGeo, nameplates.get(name), sidewalk);
    board.position.set(x + sin(angle2) * 0.018, y, z + cos(angle2) * 0.018);
    board.rotation.y = angle2;
  }
}
const signGeo = new T.PlaneGeometry(1.95, 0.365);
function oriented(x, y, z, w, h, d, color, ax, az, k = 0, geometry = cube) {
  let i = pos.length;
  box(0, y, 0, w, h, d, color, k, false, geometry);
  for (; i < pos.length; i += 3) {
    let a = pos[i],
      b = pos[i + 2];
    pos[i] = x + ax * a - az * b;
    pos[i + 2] = z + az * a + ax * b;
    a = norm[i];
    b = norm[i + 2];
    norm[i] = ax * a - az * b;
    norm[i + 2] = az * a + ax * b;
  }
}
function branch(x, y, z, X, Y, Z, r, color) {
  let axis = new V(X - x, Y - y, Z - z),
    q = new T.Quaternion().setFromUnitVectors(
      new V(0, 1, 0),
      axis.clone().normalize(),
    ),
    v = new V(),
    i = pos.length;
  box(0, 0, 0, r, axis.length(), r, color, 8, false, limb);
  for (; i < pos.length; i += 3) {
    v.fromArray(pos, i).applyQuaternion(q);
    pos[i] = v.x + (x + X) / 2;
    pos[i + 1] = v.y + (y + Y) / 2;
    pos[i + 2] = v.z + (z + Z) / 2;
    v.fromArray(norm, i).applyQuaternion(q).toArray(norm, i);
  }
}
const limb = new T.CylinderGeometry(0.23, 0.5, 1, 7);
function leafy(x, y, z, w, h, a, k) {
  let start = pos.length / 3;
  for (let [u, v] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]) {
    vertex(
      x + (u - 0.5) * w * cos(a),
      y + (v - 0.5) * h,
      z + (u - 0.5) * w * sin(a),
      -sin(a),
      0,
      cos(a),
      0xffffff,
      k,
    );
  }
  spans.push([start, 1, true]);
  indices.push(
    start,
    start + 1,
    start + 2,
    start,
    start + 2,
    start + 3,
    start,
    start + 2,
    start + 1,
    start,
    start + 3,
    start + 2,
  );
}
function treeDetail(x, z, h, dist) {
  let top = h * 0.78,
    base = h * 0.36,
    shade = pick([10, 10, 10, 11, 12, 12, 13]);
  branch(x, 0, z, x + 0.13, h * 0.74, z, 0.06 * h, 0x654132);
  for (let i = 0; i < 7; i++) {
    let a = i * 2.39 + x,
      X = x + cos(a) * h * 0.21,
      Z = z + sin(a) * h * 0.21,
      Y = h * (0.61 + 0.19 * rand());
    branch(x, base + i * 0.1, z, X, Y, Z, h * 0.025, 0x593c30);
    if (dist < 68)
      branch(
        (x + X) / 2,
        (Y + base) / 2,
        (z + Z) / 2,
        X + 0.6,
        Y + 1,
        Z - 0.6,
        h * 0.016,
        0x6b503a,
      );
    leafy(X, Y, Z, h * 0.41, h * 0.44, a, shade);
    leafy(X, Y, Z, h * 0.38, h * 0.36, a + 1.52, shade);
  }
  for (let i = 0; i < 3; i++)
    leafy(x, top, z, h * 0.64, h * 0.51, i * 1.05, shade);
  if (dist < 90) {
    let a = mesh(contactPlane, aoMaterial, sidewalk);
    a.scale.set(h * 0.88, 1, h * 0.82);
    a.position.set(x, 0.287, z);
  }
}
function furniture(s) {
  let { x, z, X, Z, len, dx, dz, w, name } = s;
  if (!s.road || len < 28 || w < 5) return;
  let angle = Math.atan2(-dz, dx);
  for (let side of [-1, 1]) {
    let ax = dx * side,
      az = dz * side,
      ox = side > 0 ? x : X,
      oz = side > 0 ? z : Z;
    let loc = (l, v) => [ox + l * ax - v * az, oz + l * az + v * ax];
    function piece(l, y, v, a, b, c, col, k = 0, g = cube) {
      let [u, r] = loc(l, v);
      oriented(u, y, r, a, b, c, col, ax, az, k, g);
    }
    let curb = w * 0.5;
    piece(len / 2, 0.129, curb + 0.14, len - 19, 0.284, 0.28, 0xb5ada0, 8);
    piece(len / 2, 0.128, curb + 2.04, len - 19, 0.24, 3.54, 0xc9b793, 6);
    piece(len / 2, 0.15, curb - 0.19, len - 19, 0.015, 0.34, 0x393739, 9);
    piece(len / 2, 0.166, curb - 2.53, len - 23, 0.012, 0.112, 0xf0e8db, 7);
    for (let j = 11; j < len - 11; j += 3.5)
      piece(j, 0.274, curb + 0.14, 0.024, 0.008, 0.284, 0x413e3b);
    for (let j = 13; j < len - 11; j += 23) {
      piece(j, 0.16, curb - 0.275, 0.93, 0.03, 0.45, 0x171b1e);
      for (let i = -4; i <= 4; i++)
        piece(j + i * 0.094, 0.182, curb - 0.275, 0.034, 0.02, 0.446, 0x60615f);
    }
    if (w > 8)
      for (let j = 18; j < len - 13; j += 7.1) {
        if (rand() < 0.4) continue;
        let [a, b] = loc(j, curb - 1.25);
        if (Math.hypot(a - p.x, b - p.z) > 119) continue;
        let car = vehicle(
          pick([1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13]),
          parked,
        );
        car.scale.set(
          0.98 + rand() * 0.045,
          0.948 + rand() * 0.093,
          0.91 + rand() * 0.138,
        );
        car.position.set(a, 0.14, b);
        car.rotation.y =
          Math.atan2(-ax, -az) +
          ((s.dir == "TF" && side > 0) || (s.dir == "FT" && side < 0) ? pi : 0);
      }
    let v = curb + 0.68;
    piece(11, 3.25, v, 0.155, 6.5, 0.155, 0x414b4c, 0, cyl);
    piece(11, 0.71, v, 0.36, 1, 0.36, 0x333940, 0, cyl);
    piece(11, 6.3, v - 2.25, 0.135, 0.145, 4.62, 0x485055);
    piece(11, 5.63, v - 4.25, 0.46, 1.29, 0.41, 0xfbb02d);
    for (let j = 0; j < 3; j++) {
      piece(11, 6.0 - j * 0.378, v - 4.25, 0.49, 0.32, 0.345, 0x151718);
      for (let m of [-1, 1]) {
        piece(
          11 + m * 0.259,
          6 - j * 0.378,
          v - 4.25,
          0.06,
          0.234,
          0.234,
          j == (abs(dx) > 0.5 ? 0 : 2)
            ? j == 0
              ? 0xff2415
              : 0x00f5ae
            : 0x312f2c,
          j == (abs(dx) > 0.5 ? 0 : 2) ? -4 : 0,
          canopy,
        );
        piece(
          11 + m * 0.339,
          6.135 - j * 0.378,
          v - 4.25,
          0.21,
          0.04,
          0.31,
          0x272b2c,
        );
      }
    }
    piece(11, 2.67, v - 0.35, 0.42, 0.67, 0.61, 0xe6a426);
    piece(11, 2.67, v - 0.35, 0.46, 0.52, 0.55, 0x171719);
    for (let m of [-1, 1])
      piece(11 + m * 0.239, 2.7, v - 0.35, 0.035, 0.23, 0.183, 0xff6720, -4);
    let [gx, gz] = loc(11.32, v - 4.25);
    gleam(
      sidewalk,
      gx,
      abs(dx) > 0.5 ? 6 : 5.24,
      gz,
      1.05,
      abs(dx) > 0.5 ? 1 : 2,
    );
    if (len > 42) {
      for (let h = 23; h < len - 12; h += 26) {
        let [a, b] = loc(h, v + 0.41);
        planter(a, b, ax, az);
        for (let j = -1; j <= 1; j++) {
          piece(
            h + 3 + j * 0.16,
            0.75,
            v + 0.47,
            0.112,
            0.925,
            0.124,
            0x384345,
            0,
            cyl,
          );
        }
        for (let j = -2; j <= 2; j++) {
          piece(
            h + 4.7,
            0.673,
            v + 0.5 + j * 0.11,
            2.09,
            0.069,
            0.095,
            0x7b4933,
          );
          piece(
            h + 4.7,
            0.982 + j * 0.104,
            v + 0.189,
            2.09,
            0.085,
            0.064,
            0x814b31,
          );
        }
        for (let j of [-0.8, 0.8])
          piece(h + 4.7 + j, 0.525, v + 0.39, 0.09, 0.633, 0.525, 0x21292c);
      }
    }
    let [u, b] = loc(11.8, v);
    streetSign(name, u, 3.81, b, angle);
    let cross = roads.find(
      (a) =>
        a.road &&
        abs(a.dx * ax + a.dz * az) < 0.45 &&
        Math.hypot(a.x - ox, a.z - oz) < 4,
    );
    if (cross) {
      let [sx, sz] = loc(11, v - 0.87);
      streetSign(cross.name, sx, 4.22, sz, angle + pi * 0.5);
    }
    let l = 15.4;
    for (let [y, r, h, col] of [
      [0.37, 0.55, 0.165, 0x212729],
      [0.75, 0.345, 0.73, 0x292b2c],
      [1.08, 0.471, 0.09, 0xa6a49c],
      [1.21, 0.382, 0.19, 0x928e83],
      [1.34, 0.112, 0.1, 0x36322c],
    ])
      piece(l, y, v, r, h, r, col, 0, cyl);
    piece(l, 0.814, v, 0.576, 0.19, 0.217, 0x666660);
    piece(l, 0.814, v - 0.18, 0.218, 0.228, 0.235, 0xaea89c);
    piece(14, 0.76, v, 0.63, 1, 0.63, 0x1c3030, 0, cyl);
    piece(14, 1.26, v, 0.68, 0.089, 0.68, 0x384444, 0, cyl);
    piece(14, 1.31, v, 0.55, 0.04, 0.55, 0x090d0f, 0, cyl);
    for (let i = 0; i < 14; i++)
      piece(
        14 + 0.31 * sin(i * 0.45),
        0.77,
        v + 0.31 * cos(i * 0.45),
        0.043,
        0.94,
        0.043,
        0x475353,
      );
    for (let j = 19; j < len - 8; j += 32) {
      piece(j, 4.48, v, 0.144, 8.9, 0.144, 0x424849, 0, cyl);
      piece(j, 8.88, v - 1.26, 0.089, 0.122, 2.71, 0x505659);
      piece(j, 8.86, v - 2.67, 0.47, 0.184, 0.86, 0x39414a);
      piece(j, 8.75, v - 2.67, 0.39, 0.08, 0.81, 0xffe5ab, -4);
      let [gx, gz] = loc(j, v - 2.67);
      gleam(sidewalk, gx, 8.656, gz, 3.8);
    }
  }
  let l = len * 0.43;
  oriented(
    x + dx * l,
    0.157,
    z + dz * l,
    0.92,
    0.032,
    0.92,
    0x1f2021,
    dx,
    dz,
    0,
    cyl,
  );
  for (let j = -4; j <= 4; j++)
    oriented(
      x + dx * l - dz * j * 0.083,
      0.181,
      z + dz * l + dx * j * 0.083,
      0.71 - abs(j) * 0.07,
      0.017,
      0.042,
      0x4f5150,
      dx,
      dz,
    );
}
function frontage(b) {
  let { q, h } = b;
  for (let i = 0; i < q.length; i += 2) {
    let j = (i + 2) % q.length,
      x = q[i],
      z = q[i + 1],
      X = q[j],
      Z = q[j + 1],
      len = Math.hypot(X - x, Z - z);
    if (len < 4 || h < 6) continue;
    let ax = (x - X) / len,
      az = (z - Z) / len;
    let a = X + ax * len * 0.5 - az * 2,
      r = Z + az * len * 0.5 + ax * 2;
    if (Math.hypot(p.x - a, p.z - r) > 123) continue;
    if (nearby.some((c) => c !== b && contains(c, a, r))) continue;
    function piece(l, y, v, w, height, d, color, k = 0) {
      oriented(
        X + ax * l - az * v,
        y,
        Z + az * l + ax * v,
        w,
        height,
        d,
        color,
        ax,
        az,
        k,
      );
    }
    entrance(b, i, piece, X, Z, ax, az, len);
    if (!b.fronts.includes(i) || photoRecord(b.id)) continue;
    for (let y = 4.65 + b.rise; y < h && y < 39; y += b.rise) {
      piece(len / 2, y, 0.061, len, 0.135, 0.18, 0x827b74);
      if (
        y < 24 &&
        h < 48 &&
        len > 8 &&
        len < 20 &&
        (b.kind == 0 || b.kind == 3 || b.kind == 4)
      ) {
        piece(len / 2, y - 2.7, 0.71, 4.8, 0.105, 1.42, 0x242427);
        piece(len / 2, y - 1.81, 1.42, 4.83, 0.063, 0.06, 0x141616);
        for (let a = -2.4; a < 2.45; a += 0.24)
          piece(len / 2 + a, y - 2.24, 1.42, 0.032, 0.925, 0.032, 0x252326);
        for (let m of [-1, 1])
          piece(len / 2 + m * 2.4, y - 1.81, 0.71, 0.047, 0.06, 1.42, 0x141616);
      }
    }
  }
}
function streets() {
  if (
    Math.hypot(streetCenter.x - p.x, streetCenter.z - p.z) < 48 &&
    abs(streetCenter.y - p.y) < 45 &&
    p.y > 120 == streetCenter.y > 120
  )
    return;
  streetCenter.copy(p);
  if (pavementMesh) {
    cityGroup.remove(pavementMesh);
    pavementMesh.geometry.dispose();
    pavementMesh = null;
  }
  signBatch = [];
  sidewalk.clear();
  parked.clear();
  if (p.y > 120) {
    drawSigns();
    return;
  }
  let old = seed;
  for (let s of roads)
    if (Math.hypot(s.x - p.x, s.z - p.z) < 192) {
      seed = abs(s.x * 351 + s.z * 127) + 1;
      furniture(s);
    }
  for (let b of nearby
    .slice()
    .sort(
      (a, b) =>
        Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z),
    ))
    if (Math.hypot(b.x - p.x, b.z - p.z) < 162) {
      seed = floor(abs(b.x * 211 + b.z * 91)) + 1;
      frontage(b);
    }
  for (let t of tiles.values())
    if (abs(t.x - p.x) < 365 && abs(t.z - p.z) < 365)
      for (let [x, z, h] of t.t) {
        let d = Math.hypot(x - p.x, z - p.z);
        if (d < 164) {
          seed = floor(abs(x * 133 + z * 25)) + 2;
          treeDetail(x, z, h, d);
        }
      }
  drawSigns();
  pavementMesh = finish();
  seed = old;
}

function life() {
  streets();
  attachLights();
  birdShade.visible = p.y < 6;
  birdShade.position.set(p.x, 0.3, p.z);
  birdShade.rotation.y = -heading;
  pedestrians();
  for (let m of ads)
    m.visible = Math.hypot(p.x - m.position.x, p.z - m.position.z) < 850;
  for (let { f, x, z, X, Z, d } of ferries) {
    let u = (0.25 + (time * 12) / d) % 2,
      t = u < 1 ? u : 2 - u;
    f.position.set(x + (X - x) * t, 0.28 * sin(time), z + (Z - z) * t);
    f.rotation.y = Math.atan2(x - X, z - Z) + (u < 1 ? 0 : pi);
    f.visible = p.distanceTo(f.position) < 1450;
  }
}

streetStart();
function guide(t) {
  let d = t.clone().sub(p),
    a = Math.atan2(d.x, -d.z) - heading;
  a = Math.atan2(sin(a), cos(a));
  $("guide").textContent =
    (a < -0.21 ? "◀  " : a > 0.21 ? "▶  " : "◆  ") +
    round(d.length() * 3.28) +
    " ft   ·   " +
    (d.y > 8
      ? "Climb " + round(d.y * 3.28) + " ft"
      : d.y < -8
        ? "Dive " + round(-d.y * 3.28) + " ft"
        : "Level");
}
function hud() {
  $("speed").textContent = round(Math.hypot(v, vy) * 2.237);
  $("alt").textContent = round(p.y * 3.281);
  if (counter % 10 == 1) locationText();
  if (target && index)
    $("status").textContent =
      elapsed.toFixed(1) + "s  ·  " + index + "/" + routes[r][1].length;
  drawMap($("radar"));
  let c = $("compass").getContext("2d");
  c.clearRect(0, 0, 600, 100);
  c.textAlign = "center";
  c.fillStyle = "white";
  c.shadowColor = "#27324499";
  c.shadowBlur = 7;
  let a = (heading * 180) / pi + 28.95;
  for (let i = round(a / 5) - 11; i < round(a / 5) + 12; i++) {
    let x = 300 + (i * 5 - a) * 5;
    c.globalAlpha = clamp(1.6 - abs(x - 300) / 160, 0, 1);
    if (i % 9 == 0) {
      c.font = "bold 26px Arial";
      c.fillText(
        ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][(((i / 9) % 8) + 8) % 8],
        x,
        38,
      );
    } else c.fillRect(x, 24, 2, i % 3 ? 8 : 15);
  }
  c.globalAlpha = 1;
  c.fillStyle = "#ffda57";
  c.beginPath();
  c.moveTo(289, 58);
  c.lineTo(311, 58);
  c.lineTo(300, 71);
  c.fill();
  if (target) {
    let d = target.clone().sub(p),
      angle = Math.atan2(d.x, -d.z) - heading;
    angle = Math.atan2(sin(angle), cos(angle));
    if (abs(angle) > 0.69 || abs(d.y) > Math.hypot(d.x, d.z) * 0.51)
      notify(
        (abs(angle) > 0.69
          ? angle > 0
            ? "Turn right ↗"
            : "↖ Turn left"
          : d.y > 0
            ? "Climb ↑"
            : "Dive ↓") +
          "  ·  " +
          round(d.length() * 3.28) +
          " ft",
        0.15,
      );
  }
}
function step(dt) {
  time += dt;
  toastTime -= dt;
  if (toastTime < 0) $("toast").textContent = "";
  for (let f of flock) {
    f.position.x += dt * 4;
    if (f.position.x > 190) f.position.x = -190;
    for (let m of f.children)
      m.rotation.z =
        Math.sign(m.position.x) * (0.28 + 0.43 * sin(time * 6 + f.position.z));
  }
  traffic(dt);
  env.clock.value = time;
  let turn = (keys.d ? 1 : 0) - (keys.a ? 1 : 0),
    up = keys[" "],
    down = keys.s;
  if (keys.w || keys.shift || up || down) active = true;
  if (up && perched) {
    perched = false;
    ride = null;
    vy = 10;
    v = 9;
  }
  bank += (turn - bank) * min(1, dt * 5);
  heading += turn * dt * 1.48;
  if (active && !perched) {
    let low = r == 6 && p.y < 16;
    v +=
      ((keys.x
        ? 0
        : keys.shift
          ? 105
          : keys.w
            ? low
              ? 16
              : 36
            : low
              ? 6
              : 15) -
        v) *
      dt *
      2.45;
    vy += ((up ? (low ? 8 : 24) : down ? (low ? -6 : -29) : 0) - vy) * dt * 4;
    let old = p.clone();
    p.x += sin(heading) * dt * v;
    p.z -= cos(heading) * dt * v;
    p.y += vy * dt;
    let floorY = 0.59,
      hit = null;
    for (let b of nearby) {
      if (p.y > b.h + 0.37 || !contains(b, p.x, p.z)) continue;
      if (old.y >= b.h + 0.31) {
        floorY = max(floorY, b.h + 0.37);
        continue;
      }
      if (!contains(b, old.x, p.z)) p.x = old.x;
      else if (!contains(b, p.x, old.z)) p.z = old.z;
      else {
        p.x = old.x;
        p.z = old.z;
      }
      v *= 0.74;
      notify("Space to climb over obstacles", 0.5);
    }
    for (let b of solid) {
      if (
        abs(p.x - b.x) > b.w + 0.35 ||
        abs(p.z - b.z) > b.d + 0.35 ||
        p.y > b.h + 0.4 ||
        p.y < b.b - 0.3
      )
        continue;
      if (old.y >= b.h + 0.29 && vy <= 0) floorY = max(floorY, b.h + 0.37);
      else {
        if (old.y > b.h + 0.28 && vy > 0) continue;
        if (abs(old.x - b.x) > b.w + 0.35) p.x = old.x;
        if (abs(old.z - b.z) > b.d + 0.35) p.z = old.z;
        if (old.y < b.b - 0.29) p.y = old.y;
        v *= 0.7;
        notify("Space to climb over obstacles", 0.55);
      }
    }
    for (let a of cars)
      if (
        a.car.visible &&
        abs(a.car.position.x - p.x) < 1.65 &&
        abs(a.car.position.z - p.z) < 2.8 &&
        p.y < [1.98, 2.22, 2.02, 2.72, 1.77][a.car.userData.type] &&
        vy <= 0
      ) {
        floorY = [1.98, 2.22, 2.02, 2.72, 1.77][a.car.userData.type];
        hit = a;
      }
    if (p.y <= floorY) {
      p.y = floorY;
      perched = true;
      ride = hit;
      v = vy = 0;
      notify(
        hit
          ? "Hitching a ride!   ·   Space to launch"
          : "Landed   ·   Space to launch",
        3,
      );
    }
    if (p.y > 660) {
      p.y = 660;
      vy = 0;
    }
    if (p.x < -4800 || p.x > 4100 || p.z < -16100 || p.z > 8980) {
      heading += pi;
      p.x = clamp(p.x, -4799, 4099);
      p.z = clamp(p.z, -16099, 8979);
      notify("Returning to Manhattan");
    }
  }
  if (ride) {
    p.x = ride.car.position.x;
    p.z = ride.car.position.z;
    heading = -ride.car.rotation.y;
    v = ride.v;
  }
  if (target) {
    if (index) elapsed += dt;
    ring.lookAt(p);
    if (p.distanceTo(target) < 14) {
      beep(430 + index * 57);
      index++;
      gate();
      if (!target) win();
      else
        notify(
          index == 1
            ? "Race started"
            : "Gate " + index + "  ·  " + elapsed.toFixed(1) + " s",
          1,
        );
    }
  }
  if (r == 6) {
    let nearest = Infinity,
      goal;
    bagels.forEach((g, i) => {
      if (found.includes(i)) return;
      g.lookAt(p);
      let dist = g.position.distanceTo(p);
      g.visible = dist < 1400;
      if (dist < 10) {
        found.push(i);
        try {
          localStorage.flybyHarvest2 = JSON.stringify(found);
        } catch {}
        beep(850);
        gate();
        notify(
          found.length == 12
            ? "Complete! All 12 bagels collected"
            : "Bagel collected  ·  " + found.length + " / 12",
          3,
        );
      } else if (dist < nearest) {
        nearest = dist;
        goal = g.position;
      }
    });
    if (goal && p.y < 13)
      $("guide").textContent =
        "Street level  ·  " + (cockpit ? "First person" : "Chase camera");
    else if (goal) guide(goal);
    else $("guide").textContent = "All bagels collected!";
  } else if (target && active) guide(target);
  else $("guide").textContent = "";
  if (volume) volume.gain.value = muted ? 0 : v * 0.003;
  bird.position.copy(p);
  bird.position.y += perched ? 0 : 0.055 * sin(time * 2.6);
  bird.rotation.order = "YXZ";
  bird.rotation.set(vy * 0.013, -heading, -bank * 0.59, "YXZ");
  for (let [i, m] of wings.entries()) {
    m.rotation.z =
      (i ? 1 : -1) *
      (perched
        ? -1.27
        : 0.23 +
          (up || keys.w ? 0.49 : 0.095) *
            sin(time * (up || keys.w ? 10 : 2.6)));
    m.rotation.y = (i ? -1 : 1) * (perched ? 1.19 : 0.02);
  }
  let back = cam.aspect < 1 ? 5.9 : 4.35,
    tilt = vy * 0.013;
  cam.position.set(
    p.x - sin(heading) * back,
    p.y + 1.87 - tilt * 3,
    p.z + cos(heading) * back,
  );
  cam.rotation.set(-0.174 + tilt, -heading, -bank * 0.065, "YXZ");
  if (!drag && (active || turn || r != 6)) {
    orbit *= Math.exp(-dt * 6);
    elevation *= Math.exp(-dt * 6);
  }
  if (abs(orbit) + abs(elevation) > 0.0001 || zoom != 1) {
    let a = heading + orbit,
      tilt2 = tilt - elevation,
      d = back * zoom;
    cam.position.set(
      p.x - sin(a) * d * cos(elevation),
      max(0.65, p.y + 1.87 * zoom - tilt * 3 + d * sin(elevation)),
      p.z + cos(a) * d * cos(elevation),
    );
    cam.lookAt(p.x, p.y + 0.86 * zoom, p.z);
  }
  bird.visible = !cockpit;
  if (cockpit) {
    cam.position.copy(p);
    cam.position.y += 0.22;
    cam.rotation.set(
      tilt - 0.023 - elevation,
      -heading - orbit,
      -bank * 0.075,
      "YXZ",
    );
  }
  sky.position.copy(cam.position);
}
let last = performance.now(),
  counter = 0;
function frame(now) {
  let dt = min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) {
    stream();
    while (dt > 0.016) {
      step(0.016);
      dt -= 0.016;
    }
    step(dt);
    if (counter++ % 2 == 0) hud();
    life();
    shadows();
    reflection();
    renderer.render(scene, cam);
  } else if (volume) volume.gain.value = 0;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
