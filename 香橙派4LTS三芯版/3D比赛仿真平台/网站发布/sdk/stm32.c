#define OPTO_STM32
#define OPTO_ENTRY
#include "board.h"
// One 100 ms control interval. Compare left/right encoder progress.
void control_tick(void){
    if(HAL_GetTick()==0){
        HAL_TIM_PWM_Start(&htim1,TIM_CHANNEL_1);
        HAL_TIM_PWM_Start(&htim1,TIM_CHANNEL_2);
    }
    int delta=(short)(__HAL_TIM_GET_COUNTER(&htim2)-__HAL_TIM_GET_COUNTER(&htim3));
    int trim=delta>20?20:(delta<-20?-20:delta);
    GPIO_PinState back=lidar(0)<180?GPIO_PIN_SET:GPIO_PIN_RESET;
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_0|GPIO_PIN_1,back);
    __HAL_TIM_SET_COMPARE(&htim1,TIM_CHANNEL_1,300-trim);
    __HAL_TIM_SET_COMPARE(&htim1,TIM_CHANNEL_2,300+trim);
}
