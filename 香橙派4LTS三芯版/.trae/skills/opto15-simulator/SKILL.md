---
name: opto15-simulator
description: 维护光电象棋车 3D 比赛仿真。修改三端控制、通信、标定、推板、计分、训练模型或赛场时，用它同步完整版、离线 HTML 和回归记录，并区分硬件实测与仿真证据。
---

# 仿真与活动工程同步

先读项目根的项目进度全览与规划.md、AGENTS.md、3D比赛仿真平台/使用说明.md。工作路径以下均相对项目根。保留板端与 PC 的独立部署。活动源码在软件下，历史备份只溯源。

## 按变化范围核对

- 香橙派墙面定位、目标摘要、K230 雷达解析与动作、ESP32 协议与运动变动时，对照三端活动文件和 3D比赛仿真平台/bridge.py，检查硬件替身、角度正负、轴中点、编码器、时间、序号、重启及失联。只读入可信本地算法模块，勿直接运行板端 main.py 或打开真实串口。完整版每次复位重新读入，适配器修改需重启服务。
- 棋子标签、模型、标定和传感器改动同时检查 bridge.py、src/world.js、src/scene.js、src/main.js 和训练技能。同步类别次序、RGB 输入、补边、阈值、投影和 H 的坐标系。禁止用理想标签掩盖推理失败。实车 H 与仿真 H 分开。
- 推板、底盘、比赛规则和战术改动时对照规则技能，核对 build.cjs 的两版 STL、碰撞包络、score、src/pilot.js、src/config.js、src/index.html、队伍样例、回放格式及界面单位。直驱便携控制只近似工程策略，写明差异。必要时升级 schema 并保留旧回放读取。
- 把代码和网页的变化放在同一次任务内。手工维护源文件后重新构建 index.html，不直接改生成的 HTML。纯板端驱动变化若无需网页改动，在总览写明依据。

## 验证与交付

1. 项目根运行 python -B 软件/工具/regression.py。切入 3D比赛仿真平台，运行 python -B sync.py --verify。依赖缺失用 npm ci 和 requirements.txt，临时文件优先 E 盘。检查源码摘要和返回码，发现失败修复后重测。
2. 涉及界面、通信或模型时检查本机与 file 两种入口。用 python -B server.py --quiet --port 18762 启动独立测试服务，依次运行 node tests/view.cjs、node tests/import.cjs。用 node tests/replay.cjs 核对存档与批量。浏览器测试默认 Windows 本机 Chrome，其他系统调整可执行路径。若全部参数与控制逻辑已变，保留旧档，node tests/match.cjs --online --save 可重生成工程样本，复核分数后更新断言和证据。
3. 检查工程红白镜像、原配置 CALIBRATE、虚拟 H、仅心跳、断串口、遮挡、轮速限幅、随机不重叠、压线与叠放、终场和加赛。验证范围和未测项据实记录。更新总览、操作说明和对应技能，保持 .agents 与 .trae 两份相同。仅 PC 文件变化无需烧录，板端变化另补上传清单。

## 公网版同步

网页发布目录为 3D比赛仿真平台/网站发布。默认甲队 W288 三端工程，乙队随机。检查 build.cjs 的源文件替换、team-tools.js、samples.cjs 与 extra.html 说明一致，运行 node build.cjs、node test.cjs、python -B archive.py。保留旧包，按 release.json 核对变更。公开发布时仅上传 dist 中的运行资源，重部署后用 python -B verify_public.py https://shangliyuqian-optomech-chess-car.ms.show/ 核对匿名下载，记录提交与测试范围。切勿包含访客队伍文件或凭据。

## 2026-12-26 接手要点

W288 Vision 负责实拍审核和训练，OPTOMECH 负责比赛模拟。甲队工程控制器可对虚拟相机画面运行 v4 ONNX。几何投影、ONNX 和板端 Kmodel 的结果分开报告。12 场固定布局对照使用几何框，回放瞬时比分不等于终场得分。仅更新说明文字时无需重建引擎或烧录。

后续状态以[项目进度全览与规划](../../../项目进度全览与规划.md)中最新带日期记录为准。
