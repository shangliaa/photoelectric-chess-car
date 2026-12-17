"""初始化教学演示文件夹里的示例文件（可重复运行）。
目录约定：
  01-硬件配置、02-控制算法、03-整车模型、04-视觉模型 为分项参考副本
  05-完整队伍包 为打包好的 DemoTeam.zip
  06-多选上传 为网页多选上传用的三个文件
  07-比赛结果 由 录屏脚本/cap_match.cjs 运行比赛后生成
  08-联调示例 为虚拟链路直行策略与 C/C++ 示例编译件
"""
from pathlib import Path as P
import shutil, zipfile, json, math
JS_FALLBACK = '''function decide(obs) {
  // 读取位置、得分区和可见棋子
  var p=obs.pose, g=obs.goal, m=obs.pieces[0];
  var x=p[0], y=p[1], t=obs.time%24;
  var speed=40, side=g[0]<0 ? 1 : -1;
  // 绕到棋堆背面，再朝得分区扫推
  var tx=side*590, ty=side*(-430);
  if(t>8) ty=0;
  if(t>11) { tx=g[0]; ty=g[1]; }
  if(t>11 && t<14 && m && m.own) {
    tx=m.x; ty=m.y;
  }
  // 到边界或周期末，倒车脱离
  if(t>22 || (t>11 && x*side < -1140))
    return [-25,-25];
  var a=Math.atan2(ty-y,tx-x)*180/Math.PI;
  var e=(a-p[2]+540)%360-180;
  if(Math.abs(e)>10)
    return e>0 ? [-12,12] : [12,-12];
  return [speed-e/2,speed+e/2];
}
'''

HERE = P(__file__).resolve().parent          # 复现录屏
ROOT = HERE.parent                            # 仿真平台教学演示
PLAT = ROOT.parent                            # 3D比赛仿真平台
PUB = PLAT / '网站发布'
PROJ = PLAT.parent

for name in ['01-硬件配置', '02-控制算法', '03-整车模型', '04-视觉模型',
             '05-完整队伍包', '06-多选上传', '07-比赛结果', '08-联调示例']:
    (ROOT / name).mkdir(exist_ok=True)

# 06-多选上传：演示车 Orion 07（与录像修改后的值一致）
u = ROOT / '06-多选上传'
team = dict(name='Orion 07', mass=1.7, track=148, width=288, speed=1000, length=265, body=168)
(u / 'team.json').write_text(json.dumps(team, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

# 03 / 06 共用的简化车体 OBJ（+X 前、+Y 上，单位按毫米理解，仅作外观）
old_car = ROOT / '03-整车模型' / 'custom_car.obj'
car_text = old_car.read_text(encoding='utf-8') if old_car.exists() else ''
if not car_text:
    # 兜底：用参数生成一个和旧演示相同风格的车体
    v, f = [], []
    def part(x, y, z, a, b, c, n=4, wheel=False):
        k = len(v) + 1
        for j in [-1, 1]:
            for i in range(n):
                t = (i + .5) * 2 * math.pi / n
                hh, ll = math.cos(t) / math.cos(math.pi / n), math.sin(t) / math.cos(math.pi / n)
                v.append((x + a * hh, y + b * ll, z + j * c) if wheel else (x + a * hh, y - j * b, z + c * ll))
        for i in range(n):
            q, p = k + i, k + (i + 1) % n
            f.append([q, p, p + n, q + n])
        f.extend([list(range(k, k + n))[::-1], list(range(k + n, k + 2 * n))])
    part(-8, 39, 0, 122, 14, 64)
    for s in [-1, 1]:
        part(-40, 36, 74 * s, 36, 36, 10, 28, True)
        part(85, 34, 48 * s, 45, 6, 6)
    part(131, 30, 0, 4, 28, 144); part(-65, 68, 0, 46, 15, 42); part(-65, 95, 0, 36, 13, 36, 32)
    part(53, 91, 0, 6, 40, 9); part(60, 132, 0, 14, 14, 35); part(77, 132, 0, 5, 9, 10)
    car_text = '\n'.join('v %.3f %.3f %.3f' % p for p in v) + '\n' + '\n'.join('f ' + ' '.join(map(str, p)) for p in f) + '\n'
(ROOT / '03-整车模型' / 'custom_car.obj').write_text(car_text, encoding='utf-8')
(u / 'custom_car.obj').write_text(car_text, encoding='utf-8')

# drive.js：录像里把前进基准从 35 改成 40 后的最终版本
js_ref = ROOT / '02-控制算法' / 'drive.js'
js_text = js_ref.read_text(encoding='utf-8') if js_ref.exists() else JS_FALLBACK
if 'speed=40' not in js_text:
    js_text = JS_FALLBACK
(u / 'drive.js').write_text(js_text, encoding='utf-8')

# 01、02、03 为独立参考副本
for src, dst in [(u / 'team.json', ROOT / '01-硬件配置' / 'team.json'),
                 (u / 'drive.js', ROOT / '02-控制算法' / 'drive.js'),
                 (u / 'custom_car.obj', ROOT / '03-整车模型' / 'custom_car.obj')]:
    shutil.copyfile(src, dst)

# 02-控制算法：补充多文件 Python 工程示例（来自网站发布的 Python-Team.zip）
with zipfile.ZipFile(PUB / 'Python-Team.zip') as z:
    for n in ['main.py', 'aim.py']:
        (ROOT / '02-控制算法' / n).write_bytes(z.read(n))

# 04-视觉模型：复制工程当前使用的 best.onnx
onnx = next((PROJ / '模型训练').glob('**/v4_r2/weights/best.onnx'))
shutil.copyfile(onnx, ROOT / '04-视觉模型' / 'best.onnx')
(ROOT / '04-视觉模型' / '说明.txt').write_text(
    'best.onnx 是本工程 YOLOv8n v4 训练得到的 14 类棋子检测模型。\n'
    '网页端只允许甲队选择「自备视觉模型」上传，输入 [1,3,320,320]，输出 [1,18,2100]，\n'
    '类别顺序必须与工程 vision_yolov8.py 一致。上传后把甲队视觉切到「真实 ONNX · 渲染帧」。\n'
    '这个入口用于验证模型能否接入和跑通，不代表实车识别精度。\n', encoding='utf-8')

# 05-完整队伍包：根目录平铺三个文件，不嵌套子目录
with zipfile.ZipFile(ROOT / '05-完整队伍包' / 'DemoTeam.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for n in ['team.json', 'drive.js', 'custom_car.obj']:
        z.write(u / n, n)
with zipfile.ZipFile(ROOT / '05-完整队伍包' / 'DemoTeam.zip') as z:
    for n in z.namelist():
        assert z.read(n) == (u / n).read_bytes(), n

# 08-联调示例：虚拟链路限幅测试用的直行脚本 + 网页 SDK 里的 C/C++ 示例
(ROOT / '08-联调示例' / 'straight.js').write_text('function decide(obs){return [40,40]}\n', encoding='utf-8')
for n in ['demo-c.wasm', 'demo-cpp.wasm']:
    shutil.copyfile(PUB / 'sdk' / n, ROOT / '08-联调示例' / n)

print('示例文件已就绪：', ROOT)
