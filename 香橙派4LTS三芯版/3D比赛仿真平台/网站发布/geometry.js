// Wheel axle is the origin. Metres, same axes as the Rapier scene.
export function hull(s){
 const half=s.width/2000, rake=half*(s.slope===undefined||s.slope===14 ? .249:Math.tan(s.slope*Math.PI/180))
 const tilt=s.slope===undefined||s.slope===14 ? .244:s.slope*Math.PI/180
 const rear=s.length/1000-.122-rake
 return [[(.097-rear)/2,.052,0,rear+.097,.093,s.body/1000,0],
 ...[-1,1].map(j=>[.122+rake/2,.0125,j*half/2,.009,.019,Math.hypot(half,rake)+.001,j*tilt])]
}
