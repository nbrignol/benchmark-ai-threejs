const T=THREE,$=s=>document.querySelector(s), canvas=$('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:true}),camera=new T.PerspectiveCamera(64,1,.05,60)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const menu=new T.Scene(),room=new T.Scene(),V=T.Vector3
let scene=menu,active=false,count=0,time=0
room.background=new T.Color(0x151930)
room.fog=new T.FogExp2(0x202442,.046)
const group=(p,x=0,y=0,z=0)=>{let g=new T.Group();p.add(g);g.position.set(x,y,z);return g}
function mesh(p,geo,color,x,y,z){
 let m=new T.Mesh(geo,color.isMaterial?color:new T.MeshStandardMaterial({color,flatShading:true}))
 p.add(m);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;return m
}
const cube=new T.BoxGeometry(),rock=new T.DodecahedronGeometry(1),rand=Math.random
function box(p,c,x,y,z,w,h,d){let m=mesh(p,cube,c,x,y,z);m.scale.set(w,h,d);return m}
function stone(p,c,x,y,z,w,h,d){let m=mesh(p,rock,c,x,y,z);m.scale.set(w,h,d);return m}
function light(p,c,power,r,x,y,z){let l=new T.PointLight(c,power,r);p.add(l);l.position.set(x,y,z);return l}
function sky(p,power){
 p.add(new T.HemisphereLight(0xb3caff,0x806595,power))
 let sun=new T.DirectionalLight(0x99baff,1.3);sun.position.set(-5,9,4);p.add(sun)
 sun.castShadow=true;sun.shadow.mapSize.set(1024,1024)
 Object.assign(sun.shadow.camera,{left:-12,right:12,bottom:-12,top:12});sun.shadow.normalBias=.035
}
sky(menu,.49);sky(room,.88)
// Chamfered masonry, batched per wall
const shape=new T.Shape()
;[[-.45,-.5],[.45,-.5],[.5,-.41],[.5,.42],[.46,.5],[-.44,.5],[-.5,.39],[-.5,-.42]].forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y))
const block=new T.ExtrudeGeometry(shape,{depth:.8,bevelSegments:1,bevelSize:.045,bevelThickness:.1}).center()
function masonry(p,items){
 let batch=new T.InstancedMesh(block,new T.MeshStandardMaterial({flatShading:true}),items.length),o=new T.Object3D()
 items.forEach(([x,y,z,w,h,d,angle=0],i)=>{
 o.position.set(x,y,z);o.scale.set(w*.91,h*.91,d);o.rotation.set(angle,0,(rand()-.5)*.032);o.updateMatrix()
 batch.setMatrixAt(i,o.matrix);batch.setColorAt(i,new T.Color().setHSL(.625+rand()*.04,.14,.132+rand()*.094))
 })
 batch.castShadow=batch.receiveShadow=true;p.add(batch)
}
function wall(p,width,rows){
 box(p,0x222033,0,0,-.48,width,rows,.45)
 let items=[]
 for(let j=0;j<rows;j++){
 let x=-width/2-(j%2)
 while(x<width/2){let w=1.35+rand()*.9;items.push([x+w/2,j-(rows-1)/2,rand()*.13,w,1,.68]);x+=w}
 }
 masonry(p,items)
}
wall(menu,46,16)
let tex=document.createElement('canvas');tex.width=tex.height=128
let ctx=tex.getContext('2d'),gradient=ctx.createRadialGradient(64,64,0,64,64,64)
;[1,.53,.2,.05,0].forEach((a,i)=>gradient.addColorStop(i/4,'rgba(255,255,255,'+a+')'))
ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128)
const glow=new T.CanvasTexture(tex)
function halo(p,c,size,y,opacity){
 let sprite=new T.Sprite(new T.SpriteMaterial({map:glow,color:c,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}))
 sprite.position.set(0,y,.19);sprite.scale.setScalar(size);p.add(sprite)
}
let fires=[]
function torch(p,x,y,z){
 let g=group(p,x,y,z),iron=0x302536
 box(g,iron,0,-.61,-.36,.34,.72,.15)
 box(g,iron,0,-.76,-.13,.14,.14,.62)
 box(g,0x6a351c,0,-.55,0,.15,1.21,.15)
 for(let [yy,r,b,h,c] of [[-.08,.31,.16,.34,iron],[.08,.33,.33,.09,0xb96c2d],[-.22,.19,.19,.07,0xd18c42],[-.97,.11,.11,.13,iron]])
 mesh(g,new T.CylinderGeometry(r,b,h,8),c,0,yy,0)
 let f=group(g,0,.12)
 for(let i=0;i<5;i++){
 let m=mesh(f,new T.OctahedronGeometry(),new T.MeshBasicMaterial({color:[0xff5911,0xff9314,0xffbb22,0xffe754,0xfffbb1][i]}),(i%2?1:-1)*(.13-i*.03),.36-i*.045,i*.058)
 m.scale.set(.24-i*.03,.63-i*.08,.17);m.rotation.z=i%2?.28:-.24
 }
 halo(g,0xff7312,3.8,.46,.58)
 let l=light(g,0xff8a30,6,6,0,.58,.21)
 let sparks=Array.from({length:15},()=>mesh(g,new T.OctahedronGeometry(.022),new T.MeshBasicMaterial({color:0xffbc41}),0,0,0))
 fires.push({p,f,l,sparks});return g
}
const sides=[-1,1].map(s=>{let g=group(menu);masonry(g,Array.from({length:12},(_,i)=>[0,i-5.5,.5,1.32,1,.78]));torch(g,0,-.26,1.34);return g})
function resize(){
 let a=innerWidth/innerHeight
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight)
 camera.aspect=a;camera.fov=scene===menu?55:Math.max(66,86-16*a);camera.updateProjectionMatrix()
 if(scene===menu){
 let height=Math.max(8,6/a);camera.position.set(0,0,height/.983+1.35)
 sides.forEach((g,i)=>{g.position.x=(i?1:-1)*Math.min(7,height*a*.373);g.position.y=a<1?1.72:0})
 }
}
onresize=resize;resize()
let floor=[]
for(let x=-5;x<=5;x++)for(let z=-5;z<=5;z++)floor.push([x*1.6,-.24,z*1.6,1.6,1.6,.48,-Math.PI/2])
masonry(room,floor)
box(room,0x191729,0,-.55,0,18,.3,18)
for(let i=0;i<4;i++){
 let side=group(room);side.rotation.y=i*Math.PI/2
 wall(group(side,0,4,-9.25),19,8)
 for(let x of [-7,-3.6,3.6,7]){
 let col=group(side,x,0,-8.5)
 masonry(col,Array.from({length:8},(_,k)=>[0,k+.5,0,1.08,1,1]))
 for(let y of [.23,4.6,5])box(col,0x58546a,0,y,0,1.35,.4,1.32)
 if(Math.abs(x)<4 && i%2===0)torch(col,0,2.4,.95)
 }
 for(let x of [-1,0,1]){
 box(side,0x141530,x,4.8,-8.68,.78,3,.4)
 box(side,new T.MeshBasicMaterial({color:0x8996ff}),x,4.8,-8.45,.42,2.6,.07)
 }
 for(let k=0;k<32;k++){
 let r=.06+rand()*.21
 stone(side,0x59536a,rand()*16-8,r*.35,-8+rand(),r,r*.65,r).rotation.y=k
 }
}
box(room,0x29273b,0,8,0,19,.3,19)
const altar=group(room,0,0,-7.55)
for(let [y,w,h] of [[.14,3,.28],[.39,2.6,.23],[.81,2.15,.7],[1.24,2.7,.21]])
 box(altar,0x776b7b,0,y,0,w,h,1.1)
box(altar,0xa41f3a,0,1.36,0,.85,.04,1.16)
box(altar,0xa41f3a,0,.89,.58,.85,.96,.04)
box(altar,0xffbf55,0,.85,.62,.27,.27,.04).rotation.z=.785
for(let x of [-1,-.77,.77,1]){
 let h=rand()*.28+.18
 box(altar,0xffdfae,x,1.35+h/2,0,.14,h,.14)
 stone(altar,new T.MeshBasicMaterial({color:0xffed87}),x,1.43+h,0,.05,.13,.05)
}
light(altar,0xff9933,4,4,0,2,.75)
function skeleton(x,z){
 let g=group(room,x,.105,z),c=0xd6c4a4;g.rotation.y=1
 stone(g,c,0,.1,-.81,.26,.23,.27)
 box(g,c,0,.08,-.61,.26,.21,.23)
 for(let s of [-1,1]){
 stone(g,0x201c29,s*.102,.295,-.76,.08,.05,.089)
 for(let k=0;k<5;k++)box(g,c,s*.16,0,-.4+k*.113,.29-k*.023,.09,.062).rotation.y=-s*.19
 for(let [xx,zz,a,len] of [[.45,-.21,-.58,.51],[.62,.24,.14,.47],[.23,.65,-.27,.64],[.34,1.31,-.07,.62]]){
 box(g,c,s*xx,0,zz,.096,.095,len).rotation.y=s*a
 stone(g,c,s*(xx+Math.sin(a)*len/2),0,zz+len*.45,.09,.08,.09)
 }
 stone(g,c,s*.11,0,.28,.16,.1,.13)
 }
 box(g,c,0,0,-.11,.1,.12,.87)
}
skeleton(-2,2.7);skeleton(5,-4)
const gems=[[-3,0],[0,-4],[3,-1]].map(([x,z])=>{
 let g=group(room,x*1.6,1,z*1.6)
 let ruby=mesh(g,new T.OctahedronGeometry(.46),new T.ShaderMaterial({
 uniforms:{t:{value:0}},
 vertexShader:`varying vec3 n; varying vec3 v;varying vec3 p;
 void main(){p=position;n=normalMatrix*normal;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}`,
 fragmentShader:`varying vec3 n;varying vec3 v;varying vec3 p; uniform float t;
 void main(){float edge=pow(1.-abs(dot(normalize(n),normalize(v))),2.);
 float shine=smoothstep(.92,1.,sin(p.y*8.+p.x*5.-t*3.));
 gl_FragColor=vec4(vec3(.86+.26*n.x,.025,.13)+vec3(.32,.23,.22)*(n.y+.6)+edge*.67+shine*.45,1.);}`
 }),0,0,0)
 ruby.scale.y=1.48
 halo(g,0xff0038,2.7,0,.68)
 light(g,0xff0033,3,3,0,0,0)
 let dust=Array.from({length:24},()=>mesh(g,new T.OctahedronGeometry(.028),new T.MeshBasicMaterial({color:0xff7086}),0,0,0))
 return {g,ruby,dust}
})
const marker=box(room,new T.MeshBasicMaterial({color:0xffdc87,transparent:true,opacity:.22}),0,.015,0,1.5,.015,1.5)
marker.visible=false
let yaw=0,pitch=-.24,down,target,ray=new T.Raycaster(),plane=new T.Plane(new V(0,1,0),0)
function pick(e){
 ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
 let q=ray.ray.intersectPlane(plane,new V())
 marker.visible=false
 if(q&&Math.max(Math.abs(q.x),Math.abs(q.z))<8.8){
 q.x=Math.round(q.x/1.6)*1.6;q.z=Math.round(q.z/1.6)*1.6
 if(q.z===-8&&Math.abs(q.x)<=1.6)return
 marker.position.set(q.x,.015,q.z);marker.visible=true;q.y=1.65;return q
 }
}
canvas.onpointerdown=e=>{
 if(!active)return
 canvas.setPointerCapture(e.pointerId)
 down={x:e.clientX,y:e.clientY,yaw,pitch}
}
canvas.onpointermove=e=>{
 if(!active)return
 if(!down){pick(e);return}
 let dx=e.clientX-down.x,dy=e.clientY-down.y
 if(Math.hypot(dx,dy)>6)down.drag=true
 if(down.drag){
 marker.visible=false;yaw=down.yaw-dx*4/innerWidth;pitch=T.MathUtils.clamp(down.pitch-dy*2/innerHeight,-1.47,.85)
 }
}
canvas.onpointercancel=()=>down=null
canvas.onpointerup=e=>{
 if(active&&down&&!down.drag){
 let q=pick(e)
 if(q)target=q
 }
 down=null
}
$('#play').onclick=()=>{
 $('#play').disabled=true;$('#veil').style.opacity=1
 setTimeout(()=>{
 $('#home').hidden=true;scene=room;resize();camera.position.set(0,1.65,6.4)
 $('aside').hidden=$('p').hidden=false;active=true;$('#veil').style.opacity=0
 },480)
}
$('#trio').innerHTML=$('aside svg').outerHTML.repeat(3)
let clock=new T.Clock()
function frame(){
 requestAnimationFrame(frame)
 let dt=Math.min(.06,clock.getDelta());time+=dt
 for(let {p,f,l,sparks} of fires){
 if(p!==scene)continue
 let t=time*6+l.id
 f.scale.y=.98+.11*Math.sin(t)+.07*Math.sin(t*2.7);f.rotation.z=Math.sin(t)*.12;l.intensity=6*f.scale.y
 sparks.forEach((s,i)=>{let u=(time*.58+i*.373)%1;s.position.set(Math.sin(i*31+t*.26)*u*.6,.5+u*1.65,.12);s.scale.setScalar(1.45-u)})
 }
 if(scene===room){
 camera.rotation.set(pitch,yaw,0,'YXZ')
 if(target){
 let d=camera.position.distanceTo(target)
 camera.position.lerp(target,Math.min(1,dt*4.8/(d||1)))
 if(d<.01){target=null;marker.visible=false}
 }
 gems.forEach(({g,ruby,dust},i)=>{
 if(!g.visible)return
 let t=time+i
 g.position.y=1.05+Math.sin(t*2)*.14;ruby.rotation.y=t*1.65;ruby.material.uniforms.t.value=t
 if(!g.taken&&Math.hypot(camera.position.x-g.position.x,camera.position.z-g.position.z)<1.17){
 g.taken=time;$('span').textContent=++count+' / 3'
 if(count===3){active=false;setTimeout(()=>$('#win').hidden=false,760)}
 }
 let u=g.taken?(time-g.taken)*1.5:0
 if(g.taken){
 g.position.y+=u*.6;ruby.scale.setScalar(Math.max(0,1-u*1.8));g.children[1].material.opacity=.7*(1-u)
 if(u>=1)g.visible=false
 }
 dust.forEach((s,k)=>{
 let a=k*2.4+t,r=.52+.14*Math.sin(k)+u*1.1
 s.position.set(Math.sin(a)*r,((k/24+time*.45)%1-.5)*(1.8+u),Math.cos(a)*r)
 s.scale.setScalar(1-u)
 })
 })
 }
 renderer.render(scene,camera)
}
frame()
