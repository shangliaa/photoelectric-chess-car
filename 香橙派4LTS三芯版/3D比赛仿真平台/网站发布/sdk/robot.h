#pragma once
#ifdef __cplusplus
extern "C" {
#endif
#define API(name) __attribute__((import_module("robot"), import_name(#name)))
API(millis) int millis(void);
API(lidar) int lidar(int angle);
API(pose) double pose(int axis); // x,y,heading
API(goal) double goal(int axis);
API(count) int count(void);
API(piece) double piece(int index,int field); // x,y,own,value,id
API(bearing) double bearing(double dy,double dx); // degrees
API(motor) void motor(double left,double right);
__attribute__((export_name("decide"))) void decide(void);
#ifdef __cplusplus
}
#endif
