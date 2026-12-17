"""根据 segments.json + script.txt 生成 SRT 字幕和《视频完整中文解说稿.md》。"""
from pathlib import Path as P
import json, re

HERE = P(__file__).resolve().parent          # 复现录屏
ROOT = HERE.parent                            # 仿真平台教学演示
segs = json.loads((HERE / 'segments.json').read_text(encoding='utf-8'))
FPS = 12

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
    res = []
    for c in out:
        while len(c) > maxlen:
            res.append(c[:maxlen]); c = c[maxlen:]
        if c: res.append(c)
    return res

def ts(sec, srt=False):
    ms = round(sec * 1000)
    h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f'{h:02d}:{m:02d}:{s:02d},{ms:03d}' if srt else f'{m:02d}:{s:02d}'

def mmss(sec):
    sec = round(sec); return f'{sec//60}:{sec%60:02d}'

entries = []
for seg in segs:
    chunks = split_subs(seg['voice'])
    ws = [len(c) for c in chunks]; tot = sum(ws)
    start = seg['start_sec']; dur = seg['frames'] / FPS
    acc = 0
    for k, c in enumerate(chunks):
        a = start + dur * acc / tot; acc += len(c)
        b = start + dur * acc / tot
        entries.append((a, b, c))
with open(ROOT / '光电象棋仿真平台完整使用教程.srt', 'w', encoding='utf-8') as f:
    for i, (a, b, c) in enumerate(entries, 1):
        f.write(f'{i}\n{ts(a, True)} --> {ts(b, True)}\n{c}\n\n')
print('srt cues', len(entries))

total = segs[-1]['start_sec'] + segs[-1]['frames'] / FPS
chaps = []
for s in segs:
    if not chaps or chaps[-1][0] != s['chap']:
        chaps.append([s['chap'], s['start_sec'], s['start_sec'] + s['frames'] / FPS, []])
    chaps[-1][2] = s['start_sec'] + s['frames'] / FPS
    chaps[-1][3].append(s)

L = []
L.append('# 光电象棋仿真平台完整使用教程 · 视频中文解说稿\n')
L.append('- 视频文件：[光电象棋仿真平台完整使用教程.mp4](光电象棋仿真平台完整使用教程.mp4)')
L.append('- 字幕文件：[光电象棋仿真平台完整使用教程.srt](光电象棋仿真平台完整使用教程.srt)')
L.append(f'- 时长：{mmss(total)}（{int(total)} 秒）；画面 1920×1080，进度条+章节标题+中文字幕')
L.append('- 配音：edge-tts `zh-CN-XiaoxiaoNeural`（+15%），统一 atempo 1.15')
L.append('- 配套文档：[新手上手指南.md](新手上手指南.md)、[自定义算法及硬件配置说明.md](自定义算法及硬件配置说明.md)、[给GPT的讲解录屏提示词.md](给GPT的讲解录屏提示词.md)\n')
L.append('## 章节时间轴\n')
L.append('| 章节 | 时间 | 主要内容 |')
L.append('| --- | --- | --- |')
brief = {
    '00 认识平台': '界面与视角、新手指引、默认 W288 三端算法试跑、组合通信、暂停与复位',
    '01 准备文件': '下载模板、文件夹结构、team.json 七个字段、轮径换算、drive.js 接口与示例、Python/C++ 策略、OBJ 外观',
    '02 上传队伍': '队伍导入/配置、文件检查四种目标、缺件红框、多选或 ZIP 上传、核对导入结果、三维装配、实车标定',
    '03 工程联调': '网页内改 Python/JS、采用编辑内容、虚拟指令链路参数、单步验证等待首包/限幅/超时停车、C/C++ wasm',
    '04 视觉模型': '甲队自备 best.onnx、输入输出与类别顺序、真实 ONNX + 虚拟相机 H、单步看检测框与 ONNX 推理、精度边界',
    '05 比赛复盘': '固定种子 2615 开赛、跟车与车载视角、暂停对照日志、终场静止计分、批量实验、导出 JSON/CSV 与回放',
    '06 总结': '完整流程复述、刷新会清空导入、只选可信文件、打开网址上手',
}
for name, a, b, items in chaps:
    L.append(f'| {name} | {mmss(a)}–{mmss(b)} | {brief.get(name, "")} |')
L.append('\n## 分镜与解说词\n')
for name, a, b, items in chaps:
    L.append(f'### {name}（{mmss(a)}–{mmss(b)}）\n')
    L.append('| 镜号 | 时间 | 画面/标题 | 解说词 |')
    L.append('| --- | --- | --- | --- |')
    for k, s in enumerate(items, 1):
        t0 = s['start_sec']; t1 = t0 + s['frames'] / FPS
        L.append(f"| {s['i']:02d} | {mmss(t0)}–{mmss(t1)} | {s['title']} | {s['voice']} |")
    L.append('')
(ROOT / '视频完整中文解说稿.md').write_text('\n'.join(L), encoding='utf-8')
print('md written', mmss(total), 'chapters', len(chaps))
