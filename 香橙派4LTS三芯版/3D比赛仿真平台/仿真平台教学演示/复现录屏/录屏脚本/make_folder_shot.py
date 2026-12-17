from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
out = Path(__file__).resolve().parent.parent / 'shots' / 'folder.jpg'
out.parent.mkdir(exist_ok=True)
W, H = 1600, 900
im = Image.new('RGB', (W, H), '#101a24')
d = ImageDraw.Draw(im)
d.rectangle([0, 0, W, 64], fill='#22344a')
f_title = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 28)
f_body = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 27)
f_bold = ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc', 27)
f_small = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 24)
d.rectangle([0, 64, W, 68], fill='#34c759')
d.text((46, 16), '仿真平台教学演示    /    3D比赛仿真平台', font=f_title, fill='#c9f37a')
dirs = [
    ('01-硬件配置', ['team.json']),
    ('02-控制算法', ['aim.py', 'drive.js', 'drive.py', 'main.py']),
    ('03-整车模型', ['custom_car.obj']),
    ('04-视觉模型', ['best.onnx', '说明.txt']),
    ('05-完整队伍包', ['DemoTeam.zip']),
    ('06-多选上传', ['custom_car.obj', 'drive.js', 'team.json']),
    ('07-比赛结果', ['match-2615.json', 'telemetry-2615.csv']),
    ('08-联调示例', ['demo-c.wasm', 'demo-cpp.wasm', 'straight.js']),
]
y = 94
for name, files in dirs:
    d.text((56, y), '■  ' + name, font=f_bold, fill='#e6f2fb')
    y += 42
    d.text((118, y), '    '.join(files), font=f_small, fill='#9fb6c9')
    y += 48
d.rounded_rectangle([1010, 150, 1530, 420], radius=16, fill='#16283a', outline='#2c4a66', width=2)
notes = ['上传时最常用的是：', '', '06-多选上传', '  team.json      硬件参数', '  drive.js       控制策略',
         '  custom_car.obj 整车外观', '', '懒人做法：直接用 05 的 DemoTeam.zip', '视觉模型单独在 04 目录里选']
y = 178
for i, t in enumerate(notes):
    d.text((1044, y), t, font=f_bold if i in (0, 3) else f_body, fill='#c9f37a' if i == 0 else '#d7e6f2')
    y += 42 if t else 20
d.text((56, H - 46), '教学演示配套文件 · 与录像中的文件名一一对应', font=f_small, fill='#6f8aa3')
im.save(out, quality=93)
print('saved', out)
