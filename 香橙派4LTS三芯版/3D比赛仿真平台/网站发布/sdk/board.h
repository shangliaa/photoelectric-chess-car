#pragma once
#include "robot.h"
// Virtual pin map: direction pins 18/19, PWM pins 25/26. HIGH = reverse.
#define LEFT_DIR 18
#define RIGHT_DIR 19
#define LEFT_PWM 25
#define RIGHT_PWM 26
#ifdef __cplusplus
extern "C" {
#endif
API(encoder) int encoder(int wheel);
API(drive_io) void drive_io(int family, int left, int right, int fullLeft, int fullRight);
#ifdef __cplusplus
}
#endif
static inline int limit_duty(unsigned int d,int max){return d>(unsigned int)max?max:(int)d;}
#ifdef OPTO_STM32
typedef struct {unsigned int id;} TIM_HandleTypeDef;
typedef enum {GPIO_PIN_RESET, GPIO_PIN_SET} GPIO_PinState;
typedef enum {HAL_OK,HAL_ERROR} HAL_StatusTypeDef;
#define GPIOA 1
#define GPIO_PIN_0 1
#define GPIO_PIN_1 2
#define TIM_CHANNEL_1 0
#define TIM_CHANNEL_2 4
#define TIM_CHANNEL_ALL 0x3c
#ifndef PWM_PERIOD
#define PWM_PERIOD 1000
#endif
extern TIM_HandleTypeDef htim1,htim2,htim3;
extern int opto_dir[2],opto_pwm[2],opto_enable[2],opto_offset[2];
#ifdef OPTO_ENTRY
TIM_HandleTypeDef htim1={1},htim2={2},htim3={3};
int opto_dir[2],opto_pwm[2],opto_enable[2],opto_offset[2];
#endif
static inline unsigned int HAL_GetTick(void){return millis();}
static inline void HAL_GPIO_WritePin(int port,int pins,GPIO_PinState value){
 if(port!=GPIOA)__builtin_trap();
 for(int i=0;i<2;i++)if(pins&(1<<i))opto_dir[i]=(value==GPIO_PIN_SET);
}
static inline GPIO_PinState HAL_GPIO_ReadPin(int port,int pin){
 if(port!=GPIOA||(pin!=1&&pin!=2))__builtin_trap();
 return opto_dir[pin-1]?GPIO_PIN_SET:GPIO_PIN_RESET;
}
static inline int pwm_index(TIM_HandleTypeDef *t,int ch){
 if(t->id!=1||(ch!=0&&ch!=4))__builtin_trap();
 return ch/4;
}
static inline HAL_StatusTypeDef HAL_TIM_PWM_Start(TIM_HandleTypeDef *t,int ch){opto_enable[pwm_index(t,ch)]=1;return HAL_OK;}
static inline HAL_StatusTypeDef HAL_TIM_PWM_Stop(TIM_HandleTypeDef *t,int ch){opto_enable[pwm_index(t,ch)]=0;return HAL_OK;}
static inline void __HAL_TIM_SET_COMPARE(TIM_HandleTypeDef *t,int ch,unsigned int d){opto_pwm[pwm_index(t,ch)]=limit_duty(d,PWM_PERIOD);}
static inline int enc_index(TIM_HandleTypeDef *t){if(t->id!=2&&t->id!=3)__builtin_trap();return t->id-2;}
static inline unsigned int __HAL_TIM_GET_COUNTER(TIM_HandleTypeDef *t){int i=enc_index(t);return (encoder(i)+opto_offset[i])&65535;}
static inline void __HAL_TIM_SET_COUNTER(TIM_HandleTypeDef *t,unsigned int d){int i=enc_index(t);opto_offset[i]=(int)(d&65535)-encoder(i);}
#ifdef OPTO_ENTRY
void control_tick(void);
void decide(void){
 control_tick();
 drive_io(1,opto_enable[0]*opto_pwm[0]*(opto_dir[0]?-1:1),opto_enable[1]*opto_pwm[1]*(opto_dir[1]?-1:1),PWM_PERIOD,PWM_PERIOD);
}
#endif
#elif defined(OPTO_ESP32)
#define OUTPUT 1
#define HIGH 1
#define LOW 0
extern int opto_dir[2],opto_pwm[2],opto_max[2];
static inline unsigned long micros(){return (unsigned long)millis()*1000;}
static inline void pinMode(int pin,int mode){if(mode!=OUTPUT||(pin!=18&&pin!=19))__builtin_trap();}
static inline void digitalWrite(int pin,int level){if(pin!=18&&pin!=19)__builtin_trap();opto_dir[pin-18]=!!level;}
static inline int digitalRead(int pin){if(pin!=18&&pin!=19)__builtin_trap();return opto_dir[pin-18];}
static inline bool ledcAttach(int pin,unsigned int hz,int bits){
 if((pin!=25&&pin!=26)||!hz||bits<1||bits>14)return false;
 opto_max[pin-25]=(1<<bits)-1;return true;
}
static inline bool ledcWrite(int pin,unsigned int duty){
 if((pin!=25&&pin!=26)||!opto_max[pin-25])return false;
 opto_pwm[pin-25]=limit_duty(duty,opto_max[pin-25]);return true;
}
static inline void analogWrite(int pin,int duty){if(pin!=25&&pin!=26)__builtin_trap();opto_max[pin-25]=255;ledcWrite(pin,duty<0?0:duty);}
#ifdef OPTO_ENTRY
int opto_dir[2],opto_pwm[2],opto_max[2];
void setup();void loop();
void decide(){
 static bool ready;
 if(!ready){setup();ready=true;}
 loop();
 drive_io(2,opto_pwm[0]*(opto_dir[0]?-1:1),opto_pwm[1]*(opto_dir[1]?-1:1),opto_max[0]?opto_max[0]:255,opto_max[1]?opto_max[1]:255);
}
#endif
#else
#error Define OPTO_STM32 or OPTO_ESP32 before including board.h
#endif
