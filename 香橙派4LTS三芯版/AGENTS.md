# 光电象棋车工程入口

以本目录为项目根，UTF-8。先读[进度与证据](项目进度全览与规划.md)，再按任务打开以下文档。没有自动发现技能的编辑器也可直接阅读 Markdown。

- [三芯联调](.agents/skills/opto15-master-plan/SKILL.md)
- [规则与几何](.agents/skills/opto15-rules-v2/SKILL.md)
- [训练与量化](.agents/skills/k230-xiangqi-yolov8-train/SKILL.md)
- [比赛仿真与同步](.agents/skills/opto15-simulator/SKILL.md)
- [上传及回滚](改进前备份/重新烧录与上传清单.md)

活动代码分别在 软件/香橙派雷达节点、软件/K230端代码三芯版、软件/无舵机版/ESP32-S3端代码。板端同名模块分开部署。PC 回归用 python -B 软件/工具/regression.py。修改技能时保持 .agents/skills 与 .trae/skills 同名文件内容一致。总览是当前状态，备份和历史方案只用于溯源。论文初稿含独立的生成脚本，更新时同时检查 Markdown 和 Word。
涉及三端算法、通信、视觉模型、规则或机械参数的改动，同一轮按仿真技能核对完整版本与便携 HTML，重建、回归并更新总览。仿真入口见 [操作说明](3D比赛仿真平台/使用说明.md)。
