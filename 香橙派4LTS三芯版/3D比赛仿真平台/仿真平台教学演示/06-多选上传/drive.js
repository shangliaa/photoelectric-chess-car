function decide(obs) {
  // 读取位置、得分区和可见棋子
  var p=obs.pose, g=obs.goal, m=obs.pieces[0];
  var x=p[0], y=p[1], t=obs.time%24;
  var speed=40, side=g[0]<0 ? 1 : -1;
  // 绕到棋堆背面，再朝得分区扫推
  var tx=side*590, ty=side*(-430);
  if(t>8) ty=0;
  if(t>11) { tx=g[0]; ty=g[1]; }
  if(t>11 && t<14 && m && m.own) {
    tx=m.x; ty=m.y;
  }
  // 到边界或周期末，倒车脱离
  if(t>22 || (t>11 && x*side < -1140))
    return [-25,-25];
  var a=Math.atan2(ty-y,tx-x)*180/Math.PI;
  var e=(a-p[2]+540)%360-180;
  if(Math.abs(e)>10)
    return e>0 ? [-12,12] : [12,-12];
  return [speed-e/2,speed+e/2];
}