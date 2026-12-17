#include "robot.h"
// 100 ms per call. A new match resets static variables.
void decide(void){
    if(lidar(0)<180){ motor(-18,-18); return; }
    if(!count()){ motor(-10,10); return; }
    double e=bearing(piece(0,1)-pose(1),piece(0,0)-pose(0))-pose(2);
    if(e>180)e-=360;
    if(e<-180)e+=360;
    if(e>8)motor(-12,12);
    else if(e<-8)motor(12,-12);
    else motor(25,25);
}
