"""把每段 mp3 统一变速、去尾静音、补齐到 12fps 整帧，并拼成一条 a.raw。
输出：a.raw（24000Hz 单声道 s16le）、lens（每段帧数，12fps）、segments.json（起止帧与字幕分句）。
"""
from pathlib import Path
import subprocess as sp, imageio_ffmpeg, json, math

HERE = Path(__file__).resolve().parent
AUDIO = HERE / 'audio'
FPS = 12
ATEMPO = 1.15
ff = imageio_ffmpeg.get_ffmpeg_exe()
lines = (HERE / 'script.txt').read_text(encoding='utf-8').splitlines()
audio = b''
lens = []
segs = []
cur = 0
for i, line in enumerate(lines):
    shot, chap, title, voice = line.split('|')
    x = sp.check_output([ff, '-loglevel', 'error', '-i', str(AUDIO / f'{i:02d}.mp3'),
                         '-af', f'atempo={ATEMPO}', '-ar', '24000', '-ac', '1', '-f', 's16le', '-'])
    while len(x) > 4800 and max(memoryview(x[-960:]).cast('h')) < 100:
        x = x[:-960]
    n = math.ceil(len(x) / 4000) + 2      # 末尾补约 0.17s 停顿，便于换气和切镜
    lens.append(n)
    audio += x.ljust(n * 4000, b'\0')
    segs.append(dict(i=i, shot=shot, chap=chap, title=title, voice=voice,
                     start=cur, frames=n, start_sec=cur / FPS, dur=n / FPS))
    cur += n
(HERE / 'a.raw').write_bytes(audio)
(HERE / 'lens').write_text(json.dumps(lens))
(HERE / 'segments.json').write_text(json.dumps(segs, ensure_ascii=False, indent=1), encoding='utf-8')
print('segments', len(lens), 'frames', sum(lens), 'sec', round(sum(lens) / FPS, 1), '=', f'{int(sum(lens)/FPS//60)}:{int(sum(lens)/FPS%60):02d}')
print([round(n / FPS, 1) for n in lens])
