import time
from vision_yolov8 import Vision
from uart_comm import UartComm
from radar_link import RadarLink
from strategy import Strategy


def run():
    comm = UartComm()
    vision = None
    try:
        comm.stop()
        radar = RadarLink()
        vision = Vision()
        strategy = Strategy(comm,radar)
        try:
            from ybUtils.YbKey import YbKey
            key = YbKey()
        except Exception as exc:
            key = None
            print('NO BUTTON: monitor only',exc)
        armed = False
        released = time.ticks_ms()
        clock = time.clock()
        while True:
            clock.tick()
            radar.poll()
            comm.poll()
            img = vision.snapshot()
            pieces = vision.find_my_pieces(img)
            radar.poll()
            comm.poll()
            if key:
                if key.is_pressed():
                    if armed:
                        if strategy.started is None:
                            strategy.start()
                        else:
                            strategy.halt('BUTTON')
                    armed = False
                    released = time.ticks_ms()
                elif time.ticks_diff(time.ticks_ms(),released)>200:
                    armed = True
            strategy.run_once(pieces)
            vision.clear_osd()
            vision.draw_blobs(img,pieces)
            if strategy.target_piece:
                vision.draw_blobs(img,[strategy.target_piece],color=(255,0,0))
            vision.draw_string(0,0,'%s %s %.1f' % (
                strategy.state,strategy.reason,clock.fps()))
            vision.draw_string(0,28,'HB:%d P:%d ESP:%d N:%d C:%d' % (
                radar.alive, bool(radar.pose_field()),comm.online(),
                radar.rx_count,strategy.attempts))
            vision.show_image()
    finally:
        comm.stop()
        if vision:
            vision.deinit()


run()
