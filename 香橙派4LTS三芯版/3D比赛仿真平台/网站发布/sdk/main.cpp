#include "robot.h"
class Drive {
    int frames=0;
public:
    void tick(){
        ++frames;
        if (frames%60<4 || lidar(0)<160) {motor(-15,-15);return;}
        if (!count()) {motor(12,-12);return;}
        double e=bearing(piece(0,1)-pose(1),piece(0,0)-pose(0))-pose(2);
        while(e>180)e-=360;
        while(e<-180)e+=360;
        double turn=__builtin_fmin(14.,__builtin_fmax(-14.,e*.42));
        double speed=__builtin_fabs(e)<14?28:0;
        motor(speed-turn,speed+turn);
    }
};
static Drive drive;
void decide(){drive.tick();}
