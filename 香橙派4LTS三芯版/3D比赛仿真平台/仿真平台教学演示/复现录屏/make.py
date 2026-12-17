"""把截图/连续帧 + 配音合成为 1920x1080 讲解录屏（12fps 画面 + 中文字幕 + 章节标题 + 进度条）。
用法：
  python make.py             # 渲染完整视频
  python make.py preview 3 25 33   # 只把指定分段的中间帧导出到 preview/ 供检查
"""
from pathlib import Path as P
from PIL import Image, ImageDraw, ImageFont
import json, subprocess as sp, io, imageio_ffmpeg, sys, math, re, os

HERE = P(__file__).resolve().parent
SHOTS = HERE / 'shots'
OUT = HERE / 'preview'
OUT.mkdir(exist_ok=True)
FPS = 12
TOTAL_W, TOTAL_H = 1920, 1080
GREEN = '#c2f665'
BG = '#0c141c'

F_TITLE = ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc', 36)
F_CHIP = ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc', 25)
F_SUB = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 27)

segs = json.loads((HERE / 'segments.json').read_text(encoding='utf-8'))
lens = json.loads((HERE / 'lens').read_text())
TOTAL = sum(lens)

# ---------- 每段的分镜配置 ----------
# zoom: (目标宽度, 中心x, 中心y)，坐标均为 1600x900 原图；boxes: 高亮框 (x,y,w,h)
S = {
 0:  dict(),
 1:  dict(boxes=[(14,136,42,233),(0,652,1248,87),(1248,58,352,816)]),
 2:  dict(seq='guideflow'),
 3:  dict(boxes=[(136,690,41,34),(1266,372,317,35)]),
 4:  dict(seq='quickrun'),
 5:  dict(zoom=(1220,610,750), boxes=[(17,690,112,34),(72,655,1120,26)]),
 6:  dict(zoom=(880,800,380)),
 7:  dict(),
 8:  dict(zoom=(1050,500,330)),
 9:  dict(zoom=(1050,515,330), localseq=True),
 10: dict(zoom=(1050,515,330), localseq=True),
 11: dict(zoom=(800,567,611)),
 12: dict(zoom=(900,620,330), boxes=[(566,366,230,44)]),
 13: dict(zoom=(1100,520,260)),
 14: dict(zoom=(1100,520,490)),
 15: dict(zoom=(1050,520,450), localseq=True),
 16: dict(zoom=(920,620,400), boxes=[(341,256,453,236)]),
 17: dict(),
 18: dict(zoom=(1040,800,430)),
 19: dict(zoom=(800,567,480), boxes=[(343,378,449,145)]),
 20: dict(zoom=(800,567,390), boxes=[(340,392,455,75)]),
 21: dict(zoom=(820,567,400), boxes=[(340,425,455,64)]),
 22: dict(zoom=(900,660,220), boxes=[(401,65,450,66)]),
 23: dict(zoom=(820,567,300), boxes=[(342,76,451,312)]),
 24: dict(zoom=(850,567,450)),
 25: dict(zoom=(1040,600,440)),
 26: dict(zoom=(1020,600,410)),
 27: dict(zoom=(1020,600,410)),
 28: dict(zoom=(1020,600,440)),
 29: dict(zoom=(1150,575,770), boxes=[(2,741,1144,131)]),
 30: dict(zoom=(1150,575,770), boxes=[(2,741,1144,131)]),
 31: dict(zoom=(900,600,400), boxes=[(340,425,455,64)]),
 32: dict(zoom=(820,567,450), boxes=[(340,375,455,210)]),
 33: dict(zoom=(1000,800,660), boxes=[(342,642,458,44)]),
 34: dict(zoom=(760,1360,255), boxes=[(1262,141,325,235)]),
 35: dict(zoom=(1150,575,770), boxes=[(2,778,1144,96)]),
 36: dict(zoom=(820,567,400), boxes=[(340,425,455,64)]),
 37: dict(seq='matchrun', range=(20,220)),
 38: dict(boxes=[(0,739,1248,135),(1262,442,325,86)]),
 39: dict(zoom=(1000,500,260), boxes=[(401,65,450,66)]),
 40: dict(zoom=(820,800,450), boxes=[(596,342,408,216)]),
 41: dict(zoom=(1220,610,740), boxes=[(70,657,1110,26),(2,741,1216,131)]),
 42: dict(),
 43: dict(),
}

def frames_for(i, seg, sp):
    shot = seg['shot']
    if sp.get('seq'):
        d = SHOTS / (sp['seq'] + '_frames')
        fs = sorted(d.glob('*.jpg'), key=lambda p: int(p.stem))
        if sp.get('range'):
            a, b = sp['range']; fs = [f for f in fs if a <= int(f.stem) < b]
        if sp['seq'] == 'guideflow':
            # 0 新手指引首页，随后切到接入指南
            fs = [fs[0]] * 8 + fs[1:-1] + [fs[-1]] * 12
        return [str(f) for f in fs]
    if sp.get('locoalseq'):
        flat = sorted(SHOTS.glob(shot + '_[0-9]*.jpg'), key=lambda p: int(p.stem.split('_')[-1]))
        return [str(flat[0])] * 3 + [str(f) for f in flat] + [str(SHOTS / (shot + '.jpg'))] * 8
    return [str(SHOTS / (shot + '.jpg'))]

def ease(u):
    u = max(0.0, min(1.0, u))
    return 1 - (1 - u) ** 2

_pic_cache = {}
def load_pic(path):
    if path not in _pic_cache:
        if len(_pic_cache) > 24:
            _pic_cache.pop(next(iter(_pic_cache)))
        _pic_cache[path] = Image.open(path).convert('RGB')
    return _pic_cache[path]

def view_pic(path, sp, j):
    """按分镜配置裁剪缩放，并叠加高亮框，返回 1664x936。"""
    pic = load_pic(path)
    if pic.size != (1600, 900):
        pic = pic.resize((1600, 900), Image.Resampling.BILINEAR)
    boxes = sp.get('boxes') or []
    z = sp.get('zoom')
    if z:
        zw, zx, zy = z
        u = ease(j / 10.0) if j < 10 else 1.0
        cw = 1600 - u * (1600 - zw)
        cx = 800 + u * (zx - 800)
        cy = 450 + u * (zy - 450)
        ch = cw * 9 / 16
        left = max(0.0, min(1600 - cw, cx - cw / 2))
        top = max(0.0, min(900 - ch, cy - ch / 2))
        im = pic.copy()
        d = ImageDraw.Draw(im)
        for (x, y, w, h) in boxes:
            d.rounded_rectangle((x - 4, y - 4, x + w + 4, y + h + 4), 9, outline='#ffcb66', width=3)
        im = im.crop((round(left), round(top), round(left + cw), round(top + ch)))
        return im.resize((1664, 936), Image.Resampling.BILINEAR)
    im = pic.copy()
    if boxes:
        d = ImageDraw.Draw(im)
        for (x, y, w, h) in boxes:
            d.rounded_rectangle((x - 4, y - 4, x + w + 4, y + h + 4), 9, outline='#ffcb66', width=3)
    return im.resize((1664, 936), Image.Resampling.BILINEAR)

def base_frame(view, chap, title):
    a = Image.new('RGB', (TOTAL_W, TOTAL_H), BG)
    a.paste(view, (128, 0))
    d = ImageDraw.Draw(a)
    d.rounded_rectangle((126, 952, 352, 1002), 14, fill=GREEN)
    d.text((239, 977), chap, font=F_CHIP, anchor='mm', fill='#101820')
    d.text((374, 978), title, font=F_TITLE, anchor='lm', fill='white')
    return a

def split_subs(text, maxlen=42):
    parts = re.findall(r'[^。；！？]+[。；！？]?', text)
    out = []
    for p in parts:
        p = p.strip()
        if not p: continue
        if len(p) <= maxlen:
            out.append(p); continue
        pieces = re.split(r'(?<=[，、：])', p)
        cur = ''
        for c in pieces:
            if len(cur) + len(c) > maxlen and cur:
                out.append(cur); cur = c
            else:
                cur += c
        if cur: out.append(cur)
    # 仍然超长的硬切
    res = []
    for c in out:
        while len(c) > maxlen:
            res.append(c[:maxlen]); c = c[maxlen:]
        if c: res.append(c)
    return res

_sub_cache = {}
def sub_layer(text, idx):
    key = (text, idx)
    if key not in _sub_cache:
        if len(_sub_cache) > 400: _sub_cache.clear()
        layer = Image.new('RGB', (TOTAL_W, 52), BG)
        ImageDraw.Draw(layer).text((TOTAL_W // 2, 26), text, font=F_SUB, anchor='mm', fill='#d3e2ef')
        _sub_cache[key] = layer
    return _sub_cache[key]

def sub_schedule(seg):
    chunks = split_subs(seg['voice'])
    n = seg['frames']
    ws = [len(c) for c in chunks]
    tot = sum(ws)
    acc = 0
    bounds = []
    for w in ws:
        a = round(n * acc / tot); acc += w
        b = round(n * acc / tot)
        bounds.append((a, max(b, a + 1)))
    bounds[-1] = (bounds[-1][0], n)
    return chunks, bounds

def compose_all():
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    outpath = HERE / 'preview_full.mp4'
    proc = sp.Popen([ff, '-loglevel', 'error', '-y',
                     '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', str(FPS), '-i', '-',
                     '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', str(HERE / 'a.raw'),
                     '-af', 'loudnorm=I=-16:TP=-1.5:LRA=9', '-ar', '48000',
                     '-c:a', 'aac', '-b:a', '128k',
                     '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
                     '-r', '30', '-movflags', '+faststart', str(outpath)], stdin=sp.PIPE)
    done = 0
    for i, seg in enumerate(segs):
        spc = S.get(i, {})
        paths = frames_for(i, seg, spc)
        n = seg['frames']
        chunks, bounds = sub_schedule(seg)
        cache = {}
        last_base_key = None
        last_base = None
        for j in range(n):
            fidx = min(len(paths) - 1, int(j * len(paths) / n))
            path = paths[fidx]
            # 静态片段（无缩放动画且同一张图）复用底板
            animating = ('zoom' in spc) and j < 10
            key = (path, 'anim' if animating else 'still')
            if key == last_base_key and not animating:
                base = last_base
            else:
                view = view_pic(path, spc, j)
                base = base_frame(view, seg['chap'], seg['title'])
                if not animating and 'zoom' in spc:
                    last_base_key, last_base = key, base
                elif not animating and 'zoom' not in spc:
                    last_base_key, last_base = key, base
            a = base.copy()
            d = ImageDraw.Draw(a)
            d.rectangle((0, 936, TOTAL_W, 942), fill='#33424a')
            d.rectangle((0, 936, TOTAL_W * (seg['start'] + j + 1) / TOTAL, 942), fill=GREEN)
            # 当前字幕
            si = len(chunks) - 1
            for k, (a0, b0) in enumerate(bounds):
                if a0 <= j < b0:
                    si = k; break
            a.paste(sub_layer(chunks[si], si), (0, 1016))
            b = io.BytesIO()
            a.save(b, 'JPEG', quality=92)
            proc.stdin.write(b.getvalue())
            done += 1
            if done % 240 == 0:
                print(f'  {done}/{TOTAL} frames  ({done/TOTAL*100:.0f}%)', flush=True)
    proc.stdin.close()
    code = proc.wait()
    assert code == 0, code
    print('video written', outpath, outpath.stat().st_size)

def preview(indices):
    for i in indices:
        seg = segs[i]; spc = S.get(i, {})
        paths = frames_for(i, seg, spc)
        chunks, bounds = sub_schedule(seg)
        n = seg['frames']
        j = min(n - 1, 20 if 'zoom' in spc else n // 2)
        view = view_pic(paths[min(len(paths) - 1, int(j * len(paths) / n))], spc, j)
        a = base_frame(view, seg['chap'], seg['title'])
        d = ImageDraw.Draw(a)
        d.rectangle((0, 936, TOTAL_W, 942), fill='#33424a')
        d.rectangle((0, 936, TOTAL_W * (seg['start'] + j + 1) / TOTAL, 942), fill=GREEN)
        si = next(k for k, (a0, b0) in enumerate(bounds) if a0 <= j < b0)
        a.paste(sub_layer(chunks[si], si), (0, 1016))
        a.save(OUT / f'seg{i:02d}.jpg', quality=92)
        print('preview', i, seg['shot'], chunks[si])

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'preview':
        preview([int(x) for x in sys.argv[2:]])
    else:
        compose_all()
