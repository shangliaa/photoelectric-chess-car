# 复现录屏 · 脚本与素材说明

本目录保存《光电象棋仿真平台完整使用教程》的完整制作链路，**无需重新录屏即可重新渲染视频**，也可以按需重新采集素材或修改解说词重配。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `script.txt` | 44 段分镜脚本，格式 `画面key|章节|标题|解说词` |
| `voice.py` | 用 edge-tts（`zh-CN-XiaoxiaoNeural`，+15%）生成 `audio/NN.mp3`；已有文件会跳过 |
| `audio/` | 已合成的 44 段配音（3 MB），离线重渲染时直接复用 |
| `sound.py` | 把 mp3 统一变速到 1.15 倍、去尾静音、补 12fps 整帧，生成 `a.raw`、`lens`、`segments.json` |
| `make.py` | 用 `shots/` 画面 + `a.raw` 配音合成 1920×1080 视频（章节标题、进度条、烧录字幕、缩放高亮）→ `preview_full.mp4` |
| `srt.py` | 生成上级目录的 `光电象棋仿真平台完整使用教程.srt` 与 `视频完整中文解说稿.md` |
| `shots/` | 录屏素材：网页截图、连续帧（`quickrun_frames`、`matchrun_frames` 20~219、`guideflow_frames`）、本地编辑器截图 |
| `init.py` | 重新生成 01~08 目录的示例文件（team.json、DemoTeam.zip、best.onnx 副本等） |
| `录屏脚本/` | Playwright 采集脚本：`common.cjs`、`cap_ui.cjs`、`cap_python.cjs`、`cap_onnx.cjs`、`cap_quick.cjs`、`cap_match.cjs`、`make_folder_shot.py` |

## 最快：直接重新渲染（不需要联网）

依赖：Python 3（已装 `Pillow`、`imageio-ffmpeg`、`edge-tts`）、Windows 自带字体 `msyh.ttc` / `msyhbd.ttc`。

```powershell
cd 3D比赛仿真平台\仿真平台教学演示\复现录屏
python -B sound.py        # 生成 a.raw / lens / segments.json（约 2 秒）
python -B make.py         # 合成 preview_full.mp4（约 6~8 分钟，打印帧进度）
python -B srt.py          # 生成上级目录的 .srt 与解说稿 .md
# 最后把 preview_full.mp4 复制到上级目录并改名：
copy preview_full.mp4 ..\光电象棋仿真平台完整使用教程.mp4
```

> 画面 12fps 逐帧合成后由 ffmpeg 输出 30fps；编码参数见 `make.py` 中 ffmpeg 命令行（libx264 veryfast / crf 20）。

## 只改文案重配音

1. 修改 `script.txt` 里对应行的解说词（保持 `|` 分隔的四列）。
2. 删除 `audio/` 里对应编号的 mp3（或整目录清空），联网运行 `python -B voice.py`。
3. 依次运行 `sound.py` → `make.py` → `srt.py`。
4. 若增删了分段，需要同步调整 `script.txt` 数量（`sound.py` 按行数处理），并检查 `make.py` 中 `S` 字典的段落下标。

## 重新采集网页素材（网站更新后）

依赖：Node.js、`playwright-core`（在 `3D比赛仿真平台/node_modules`，`common.cjs` 通过 `网站发布/test.cjs` 解析）、Chrome（路径 `C:/Program Files/Google/Chrome/Application/chrome.exe`）。

```powershell
# 在任意目录运行均可，common.cjs 会自动定位项目根与 dist
node 录屏脚本\cap_ui.cjs       # 首页/指引/使用说明/配置/轮径换算/上传/三维装配/实车标定/工程联调
node 录屏脚本\cap_python.cjs   # Python 多文件、C 示例 wasm
node 录屏脚本\cap_onnx.cjs     # 自备视觉模型 ONNX 上传、单步推理
node 录屏脚本\cap_quick.cjs    # 默认 W288 单步、4× 试跑、暂停、组合通信
node 录屏脚本\cap_match.cjs    # Orion 07 完整对局，同时导出 07-比赛结果/match-2615.json 与 telemetry-2615.csv
python 录屏脚本\make_folder_shot.py   # 重新生成 shots/folder.jpg
```

说明：

- 采集脚本把截图写到 `复现录屏/shots/`，会覆盖同名文件；`cap_match.cjs` 还会把对局结果写入 `../07-比赛结果/`。
- 本地编辑器截图（`json/rename/speededit/edit/code.jpg` 等）迁移自上一版录屏素材，`init.py` 生成的 sample 文件内容与之保持一致；如需重拍，按同样 1600×900 布局截取后替换。
- 网页 UI 文案或布局若变化，需要同步调整 `录屏脚本/*.cjs` 里的选择器与 `make.py` 中 `S` 的 `zoom/boxes` 坐标。
- 首次采集默认三端工程需在页内初始化 Python 引擎；ONNX 模型加载可能等待数十秒，脚本已放宽超时。

## 素材裁剪说明

为控制体积，`shots/matchrun_frames/` 只保留了分镜实际用到的第 20~219 帧（原采集共 402 帧，文件名保持原编号）；`make.py` 的 `range` 按帧编号过滤，若重新采集完整 402 帧也可直接复用，想换时间范围改 `S[37]` 的 `range` 即可。
