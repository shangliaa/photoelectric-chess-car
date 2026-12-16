function decide(obs) {
  var target = obs.pieces[0];
  if (!target) return [-10,10];
  var p = obs.pose;
  var angle = Math.atan2(target.y-p[1],target.x-p[0])*180/Math.PI;
  var err = (angle-p[2]+540)%360-180;
  if (Math.abs(err)<7) return [20,20];
  return err>0 ? [-12,12] : [12,-12];
}
