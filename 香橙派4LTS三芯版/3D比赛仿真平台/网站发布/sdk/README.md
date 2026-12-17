# OPTOMECH 控制程序

先将 demo-c.wasm 或 demo-cpp.wasm 单独导入「队伍导入 / 配置」。两队可以分别选一个，开启虚拟链路可查看 SYS 发送及执行日志。点击单步检查输出。不要把整个工具包当队伍包。

## 自己编译

解压后在此目录打开终端，安装 Python 和工具链。首次安装后可离线编译。

```
python -m pip install ziglang==0.14.1
python build.py main.c
```

C++ 改用 python build.py main.cpp。可追加同语言源文件，例如 python build.py main.cpp pid.cpp。只选一个入口。生成 drive.wasm 后与硬件、模型一起多选上传。已有 Clang + wasm-ld 也可使用 wasm32-freestanding、-nostdlib、-Wl,--no-entry，按 robot.h 导出 decide。

## 接口

每 100 ms 调用一次 void decide(void)，每次调用 motor(左,右)，百分比限 ±60，最后一次生效。复位清空静态状态。millis() 为仿真毫秒，lidar(0..359) 为顺时针毫米距离，pose(0..2) 为 x、y、航向度，goal(0..1) 为得分区坐标。count() 为可见棋子数，piece(i,k) 的 k 从 0 到 4 表示 x、y、是否己方、价值、类别。bearing(dy,dx) 返回方向角度。

只运行可信的独立计算模块，限 1 MB，无系统库、网络、文件、板级外设、中断与 RTOS。模块单步超时会终止工作线程。C++ 使用无需动态初始化的静态对象。编译错误先检查入口、头文件、未实现的外部函数。混用多种语言策略时请分队测试。

## 下位机适配实验

解压后导入 stm32.wasm 或 esp32.wasm，或运行 python build.py stm32.c 和 python build.py esp32.cpp 分别生成 drive.wasm。每次编译前保留上一份产物。只在一个翻译单元定义 OPTO_ENTRY，其他文件只定义相同平台宏再包含 board.h。把控制逻辑迁入示例回调，去掉厂商启动代码、阻塞循环、头文件及硬件初始化。不要直接上传原厂工程。

- STM32 使用 OPTO_STM32 和 control_tick()。HAL_GetTick 为仿真毫秒。GPIOA 的 PIN_0、PIN_1 分别为左右方向，SET 反转。htim1 的 TIM_CHANNEL_1、TIM_CHANNEL_2 控制左右，先 HAL_TIM_PWM_Start 再 __HAL_TIM_SET_COMPARE。PWM_PERIOD 默认 1000，300 表示 30%。HAL_TIM_PWM_Stop 停止对应输出。htim2、htim3 对应左右 16 位编码计数，支持 GET / SET_COUNTER，读差分时处理回绕。
- ESP32 使用 OPTO_ESP32，setup() 初始化一次，loop() 每 100 ms 执行。18/19 为左右方向，HIGH 反转，25/26 为 PWM。支持 pinMode、digitalWrite、digitalRead、ledcAttach(pin,hz,bits)、ledcWrite(pin,duty)、analogWrite、millis 和 micros。频率只校验正数，按 1 至 14 位分辨率换算占空比。
- encoder(0/1) 为有符号累计计数。工程联调面板填写轮径和每圈轮端计数，默认 65 mm 和 1320；按左右轮积分里程 ÷ 圆周长 × 每圈计数计算，非地面位移。即使不开启虚拟链路也有计数。硬件 JSON 字段 diameter、counts；与满速换算字段 wheelDiameter、wheelRPM 分开设置。
- 输出百分比受 ±60% 与可选链路限幅影响。SYS 每 500 ms 输出一次，PWM 负号代表反转，ENC 为原始累计计数。虚拟链路作用于输出命令。复位重建实例。未模拟中断、定时器波形、RTOS、物理串口及芯片时序。
