"""Run with python -B. No hardware access."""
import sys
from pathlib import Path
from unittest.mock import Mock, patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'香橙派雷达节点'))
import main
from lidar_driver import TMiniPlus, _reader_loop

def check():
    clock = Mock()
    clock.monotonic.side_effect = [10, 11, 11.1, 11.2, 11.3, 11.4, 12.4, 15.5, 15.6, 16.6, 16.7, 16.8]
    first, silent, again = Mock(), Mock(), Mock()
    first.snapshot.side_effect = [([1],11.1),([1],11.1)]
    first.error = None
    silent.error = again.error = None
    silent.snapshot.return_value = (None,0)
    again.snapshot.side_effect = [([2],16.7),KeyboardInterrupt]
    link = Mock()
    def disconnect(*args):
        if args[0]==11.1:
            first.error = 'unplugged'
    link.publish.side_effect = disconnect
    with patch.object(main,'time',clock), patch.object(main,'TMiniPlus',side_effect=[
            FileNotFoundError('late USB'),first,silent,again]), patch.object(main,'Tracker') as tracker, \
         patch.object(main,'OpponentDetector'), patch.object(main,'extract_walls',return_value=[]), \
         patch.object(main,'goal_in_car_frame',return_value=None):
        try:
            main.run_node(link)
        except KeyboardInterrupt:
            pass
        assert tracker.call_count==1
        assert [x.args[0] for x in link.publish.call_args_list]==[11.1,16.7]
        assert link.publish.call_args_list[-1].args[1] is None
        assert link.invalidate.call_count==4
        for dev in [first,silent,again]:
            dev.stop.assert_called_once()
    dev = TMiniPlus.__new__(TMiniPlus)
    dev.ser = Mock()
    dev._running = True
    dev._thread = None
    dev.ser.read.side_effect = OSError('unplug')
    _reader_loop(dev)
    assert dev.error and dev.mode=='error'
    dev.ser.write.side_effect = OSError('gone')
    dev.stop()
    dev.ser.close.assert_called_once()
    print('PASS late USB, disconnect, stalled scanner, reconnect, pose lock and close')

if __name__ == '__main__':
    check()
