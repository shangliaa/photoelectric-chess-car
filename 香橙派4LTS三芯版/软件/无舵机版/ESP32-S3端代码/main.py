import time
from machine import I2C, Pin
import config
from motor import DualMotor
from motion import MotionController
from uart_protocol import Protocol


def run():
    bus = I2C(0, scl=Pin(config.PIN_I2C_SCL), sda=Pin(config.PIN_I2C_SDA),
              freq=config.I2C_FREQ)
    motor = DualMotor(bus)
    proto = None
    try:
        motor.stop()
        devices = bus.scan()
        print('I2C', devices)
        if config.IMU_I2C_ADDR not in devices or config.MOTOR_I2C_ADDR not in devices:
            raise OSError('CHECK_IMU_AND_MOTOR')
        motion = MotionController(bus)
        motion.motors.configure()
        proto = Protocol(motion)
        proto.send('READY,2')
        while True:
            proto.poll()
            time.sleep_ms(5)
    finally:
        for _ in range(3):
            try:
                motor.stop()
                break
            except OSError:
                time.sleep_ms(10)
        if proto:
            proto.send('ERR,HALT')


run()
