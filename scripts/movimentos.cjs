// Ilustrações vetoriais originais do EvoLift. Gerar com node scripts/movimentos.cjs.
const {createCanvas,Path2D}=require('@napi-rs/canvas')
const sharp=require('sharp')
const path=require('node:path')
const canvas=createCanvas(720,720), c=canvas.getContext('2d')
const ink='#192038',steel='#8998b3',light='#d4dcea',skin='#ffbf91',shade='#d48966'
const violet='#7250e4',navy='#323b58',white='#ffffff'
const polar=([x,y],length,a)=>[x+length*Math.cos(a),y+length*Math.sin(a)]
const shift=([x,y],dx,dy)=>[x+dx,y+dy]
function group([x,y],angle,draw){
  c.save();c.translate(x,y);c.rotate(angle);draw();c.restore()
}
function shape(d,fill,stroke=ink,w=1.8){
  const p=new Path2D(d)
  c.fillStyle=fill;c.fill(p)
  if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke(p)}
}
function disk([x,y],r,color,edge=ink,ry=r){
  c.beginPath();c.ellipse(x,y,r,ry,0,0,Math.PI*2)
  c.fillStyle=color;c.fill()
  if(edge){c.lineWidth=1.8;c.strokeStyle=edge;c.stroke()}
}
function line(from,to,w,col,border=ink){
  c.beginPath();c.moveTo(...from);c.lineTo(...to)
  if(border){c.lineWidth=w+3.5;c.strokeStyle=border;c.stroke()}
  c.lineWidth=w;c.strokeStyle=col;c.stroke()
}
const rail=(a,b,w=8)=>line(a,b,w,light)
const pad=(a,b,w=13)=>line(a,b,w,navy)
function axis(p,r=8){disk(p,r,steel);disk(p,r*.4,white)}
function link(a,b,r,s,col,curve=0){
  const length=Math.hypot(a[0]-b[0],a[1]-b[1])
  group(a,Math.atan2(b[1]-a[1],b[0]-a[0]),()=>{
    const l=length
    shape('M 0 '+(-r)+' Q '+l*.4+' '+(-r-curve)+' '+l+' '+(-s)+
      ' a '+s+' '+s+' 0 0 1 0 '+2*s+' Q '+l*.4+' '+(r+curve)+' 0 '+r+' a '+r+' '+r+' 0 0 1 0 '+(-2*r),col)
  })
}
function arm(a,b,d,far=false){
  const color=far?shade:skin
  link(a,b,11,7,color,4);link(b,d,7,5,color,5)
  disk(b,6.6,color,null);disk(d,8,color)
}
function foot(p,angle=0){
  group(p,angle,()=>{
    shape('M-8 -5 L4 -5 Q9 0 22 3 Q29 4 28 11 L-9 11Z',ink)
    line([-7,9],[26,9],3,white,null);line([7,2],[12,0],2,white,null)
  })
}
function leg(h,k,f,angle=0,far=false){
  const col=far?shade:skin
  link(k,f,10,6,col,7);link(h,k,16,10,col,5)
  link(h,[(2*k[0]+h[0])/3,(2*k[1]+h[1])/3],18,15,far?ink:navy)
  if(angle===Math.PI)group(f,0,()=>{c.scale(-1,1);foot([0,0])})
  else foot(f,angle)
}
function torso(hip,tilt=0){
  group(hip,tilt,()=>{
    shape('M-10 -70 L-9 -94 L8 -97 L10 -67Z',shade)
    shape('M-18 -100 Q-21 -123 0 -124 Q19 -124 17 -106 L21 -98 L17 -96 Q17 -84 9 -84 L-2 -86Z',skin)
    shape('M-14 -90 Q-29 -126 -4 -127 Q8 -130 20 -123 Q22 -110 5 -111 L0 -103 Q-9 -111 -9 -102 L-8 -95Z',ink)
    disk([12,-103],1.4,ink,null)
    shape('M-17 0 Q-13 -22 -22 -60 Q-25 -78 -10 -80 L11 -80 Q29 -69 22 -47 L17 -25 L20 -4 Q7 3 -17 0Z',violet)
    shape('M-20 -58 Q-7 -20 13 -6 L-16 -4Z','#5037b0',null)
    line([13,-69],[19,-64],3,white,null)
  })
  return polar(hip,66,tilt-Math.PI/2)
}
function seat(x){
  rail([x,230],[x,312],12)
  pad([x-22,228],[x+43,228])
  for(let y=258;y<300;y+=12)disk([x,y],2,ink,null)
}
function base(){
  disk([180,319],150,'#e9edf7',null,8)
  rail([44,314],[316,314],9)
}
function stack(x,t){
  rail([x-16,310],[x-16,50]);rail([x+16,310],[x+16,50])
  rail([x-16,49],[x+16,49]);axis([x,49],12)
  for(let i=0;i<10;i++){
    const y=298-i*11-(i>=5?t*48:0)
    pad([x-14,y],[x+14,y],8)
    if(i===5)disk([x,y],3,'#c4b6ff',null)
  }
}
function seated(t,row){
  base()
  const x=row?116:134,hip=[x,207],a=row?.19:-.08
  seat(x);stack(row?289:51,t)
  if(row){
    rail([166,165],[210,311]);pad([158,126],[149,175],16)
  } else {
    rail([85,311],[91,119]);pad([96,113],[103,198],16)
  }
  leg(shift(hip,6,-4),[x+84,205],[x+93,293],0,true)
  const shoulder=torso(hip,a)
  leg(hip,[x+73,210],[x+67,298])
  // O cotovelo segue a intersecção de dois arcos de comprimento fixo.
  const center=row?[190,290]:[193,48],length=row?128:98
  const grip=polar(center,length,row?-1.12-.75*t:1.86-.88*t)
  const dx=grip[0]-shoulder[0],dy=grip[1]-shoulder[1],dist=Math.hypot(dx,dy)
  const off=Math.sqrt(Math.max(0,58*58-dist*dist/4))
  const elbow=[shoulder[0]+dx/2-dy*off/dist,shoulder[1]+dy/2+dx*off/dist]
  if(!row){
    // Projeção lateral do cotovelo que se afasta do tronco na descida.
    elbow[0]-=41*(1-t)
    elbow[1]-=31*(1-t)
  }
  rail(center,row?[280,309]:[53,48],9)
  rail(center,grip);axis(center)
  pad(shift(grip,0,-15),shift(grip,0,15),6)
  arm(shoulder,elbow,grip);axis(grip,4)
}
function fly(t){
  // Vista elevada para mostrar a convergência dos dois braços.
  disk([180,186],158,'#f2f4fa',null,146)
  rail([180,41],[180,279],16)
  rail([119,42],[241,42],9)
  pad([135,80],[225,80],27)
  for(const s of [-1,1]){
    const hip=[180+16*s,184],k=[180+39*s,229]
    leg(hip,k,[180+42*s,282],s===1?.9:2.23,s===-1)
  }
  shape('M151 187 L133 114 Q136 86 180 89 Q224 86 227 114 L209 187 Q181 202 151 187Z',violet)
  line([178,131],[178,169],3,'#5633be',null)
  disk([180,103],22,skin,ink,26);disk([180,92],24,ink,ink,19)
  for(const s of [-1,1]){
    const start=[180+s*36,116],a=.07+t*1.58
    const point=(p,r,b)=>shift(p,s*r*Math.cos(b),r*Math.sin(b))
    const elbow=point(start,59,a),hand=point(elbow,57,a+.3)
    const pivot=[180+s*57,42],joint=point(pivot,90,a-.25)
    rail(pivot,joint);rail(joint,hand);axis(pivot);axis(joint,6)
    pad(shift(hand,0,-13),shift(hand,0,13),6)
    arm(start,elbow,hand);disk(hand,3,ink)
  }
}
function french(t){
  base();stack(58,t)
  const h=[182,195]
  leg(h,[229,237],[228,298],0,true)
  leg(h,[159,244],[129,296],.07)
  const shoulder=torso(h,.53),elbow=polar(shoulder,59,-1.03)
  const hand=polar(elbow,55,-3.25+t*2.2)
  line([58,49],hand,3,ink,null)
  line(shift(hand,8,-9),shift(hand,-8,9),6,steel)
  arm(shoulder,elbow,hand)
  axis(hand,5)
}
function cableLateralRaise(t){
  base()
  stack(59,t)
  const pulley=[101,281]
  rail([95,311],[95,50],9)
  rail([74,50],[95,50])
  rail([95,281],pulley,12)
  axis(pulley,8)
  leg([169,183],[158,240],[150,298],Math.PI,true)
  leg([191,183],[200,240],[207,298])
  shape('M151 184 L148 140 Q131 104 173 100 L192 100 Q229 104 212 144 L210 184Z',violet)
  disk([181,80],19,skin,ink,24)
  shape('M163 84 Q150 54 181 54 Q210 53 199 84 L194 70 Q180 76 167 70Z',ink)
  for(const x of [174,188])disk([x,83],1.5,ink,null)
  arm([151,117],[132,171],[142,216],true)
  const shoulder=[208,117]
  const angle=1.82-1.94*t
  const elbow=polar(shoulder,53,angle)
  const hand=polar(elbow,49,angle+.18)
  const hook=polar(hand,17,Math.atan2(pulley[1]-hand[1],pulley[0]-hand[0]))
  line(pulley,hook,2.5,ink,null)
  shape('M'+hook.join(' ')+' L'+shift(hand,-4,-9).join(' ')+' L'+shift(hand,4,9).join(' ')+' Z',steel,ink,2)
  arm(shoulder,elbow,hand)
}
function press(t){
  base()
  rail([163,308],[328,143],12);rail([322,153],[322,306])
  rail([68,309],[88,237]);pad([36,174],[109,265],18)
  pad([109,265],[156,244],15)
  leg([131,239],[196,246],[218,296],0,true)
  const hip=[121,240],shoulder=torso(hip,-.69)
  const footPos=polar(hip,99+56*t,-Math.PI/4)
  const platform=shift(footPos,15,-10)
  const carriage=shift(platform,37,37)
  rail(platform,carriage,10)
  pad(shift(platform,-47,-47),shift(platform,36,36),11)
  axis(carriage,26)
  const knee=polar(hip,79,-Math.PI/4-Math.acos((99+56*t)/158))
  leg(hip,knee,footPos,-2.35)
  arm(shoulder,[73,236],[117,264]);axis([117,264],5)
}
function calf(t){
  base();seat(104)
  rail([35,310],[35,124]);pad([44,123],[70,208])
  rail([72,269],[316,269],10)
  const hip=[97,206],shoulder=torso(hip,-.27)
  const f=[255,199],angle=-1.85+.81*t
  const wall=polar(f,27,angle)
  rail([wall[0]+19,wall[1]],[wall[0]+19,268],14)
  pad([wall[0]+13,wall[1]-44],[wall[0]+13,wall[1]+6],11)
  axis([wall[0]+19,268],12)
  leg(hip,[176,194],f,angle)
  arm(shoulder,[65,189],[110,229]);axis([110,229],6)
}
function standingCalf(t){
  base();stack(58,t)
  rail([102,313],[102,33],10)
  pad([185,297],[247,297],20)
  const ankle=[175+6*t,284-17*t],hip=shift(ankle,0,-117)
  leg(shift(hip,11,-4),shift(ankle,14,-62),shift(ankle,11,-4),-.16+.79*t,true)
  const shoulder=torso(hip,-.05)
  leg(hip,shift(ankle,3,-59),ankle,-.16+.79*t)
  const y=shoulder[1]-15
  rail([102,y],[221,y]);axis([102,y],11);pad([146,y],[191,y],12)
  rail([220,y],[220,y+36]);pad([220,y+15],[220,y+42],7)
  arm(shoulder,shift(shoulder,14,44),[220,y+25])
}
function pushdown(t){
  base();stack(69,t)
  rail([105,308],[105,32],11)
  rail([71,32],[183,32],10)
  pad([119,112],[119,190],15)
  const hip=[155,192],a=-.22
  leg(shift(hip,7,0),[208,233],[232,298],0,true)
  leg(hip,[190,238],[212,298])
  const shoulder=torso(hip,a)
  const elbow=polar(shoulder,49,1.02)
  const hand=polar(elbow,50,-.84+1.79*t)
  const offset=[14,-5]
  const far=p=>shift(p,...offset)
  arm(far(shoulder),far(elbow),far(hand),true)
  const hook=shift(hand,7,-3)
  line([183,32],hook,2,ink,null)
  axis([183,32],11)
  disk(shift(hook,(183-hook[0])*.1,(32-hook[1])*.1),4,navy)
  arm(shoulder,elbow,hand)
  const tip=shift(hand,-7,3)
  rail(tip,shift(hand,21,-8),5)
  axis(tip,5)
}
const scenes={
  'triceps-barra-costas':pushdown,
  'panturrilha-em-pe':standingCalf,
  'supino-maquina-sentado':t=>seated(t,false),
  'remada-maquina-apoio':t=>seated(t,true),
  'voador-aberto':fly,
  'elevacao-lateral-smith':cableLateralRaise, // ID preservado para fichas e históricos existentes.
  'triceps-frances-polia-barra':french,
  'leg-press-unilateral':press,
  'panturrilha-leg-sentado':calf
}
async function render(id,draw){
  const frames=[],delays=[]
  for(let i=0;i<24;i++){
    c.resetTransform();c.scale(2,2);c.lineCap='round';c.lineJoin='round'
    c.fillStyle=white;c.fillRect(0,0,360,360)
    draw((1-Math.cos(i*Math.PI/12))/2)
    frames.push(await sharp(canvas.toBuffer('image/png')).resize(360).removeAlpha().raw().toBuffer())
    delays.push(i%12===0?420:80)
  }
  const raw={width:360,height:360*frames.length,channels:3,pageHeight:360}
  const gif=await sharp(Buffer.concat(frames),{raw}).gif({colours:80,dither:0,delay:delays,loop:0}).toBuffer()
  require('fs').writeFileSync(path.join(__dirname,'../public/exercises',id+'.gif'),gif)
}
async function main(){
  for(const [id,draw] of Object.entries(scenes)){
    if(!process.argv[2]||id===process.argv[2])await render(id,draw)
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
