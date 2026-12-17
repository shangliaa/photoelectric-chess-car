#define OPTO_ESP32
#define OPTO_ENTRY
#include "board.h"
void setup(){
    pinMode(LEFT_DIR,OUTPUT);
    pinMode(RIGHT_DIR,OUTPUT);
    ledcAttach(LEFT_PWM,20000,8);
    ledcAttach(RIGHT_PWM,20000,8);
}
void loop(){
    bool turn=lidar(0)<180 || millis()%4000>=3300;
    digitalWrite(LEFT_DIR,turn?HIGH:LOW);
    digitalWrite(RIGHT_DIR,LOW);
    ledcWrite(LEFT_PWM,turn?35:80);
    ledcWrite(RIGHT_PWM,turn?35:80);
}
