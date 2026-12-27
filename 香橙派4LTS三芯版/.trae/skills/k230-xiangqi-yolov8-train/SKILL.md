---
name: k230-xiangqi-yolov8-train
description: 检查或更新 K230 红白象棋 YOLOv8n v4 数据、训练、独立评估、量化和部署。
---

# 视觉训练与部署

先读“模型训练/yolov8训练/进度记录.md”首节、data.yaml 和“软件/K230端代码三芯版/vision_yolov8.py”。核对 0–6 为 bai、7–13 为 hong 的完整类别顺序。当前模型输入 320，画面 640 × 480。旧 v2 流水线和 hei 标签示例留作历史。

1. 从 yolov8训练 运行，核对 data.yaml 的 path 指向当前机器。用 scripts/make_labels_v4_single.py、rescue_v4_single.py 检查单棋。make_synth_v4.py 合成，predict_mixed_v4.py 以 r1b 伪标注混合图。先按拍摄批次隔离人工测试集，测试图不得进入合成、拟合、校准和伪标注训练。
2. 需要重建才使用 split_dataset_v4.py 或 merge_resplit_v4.py --include-synth --include-mixed。现有 dataset 默认拒绝重建，明确设置 OPTO_REBUILD=1 会先改名归档。清点图像和标签后再启动 train_yolov8.py，使用新 --name。默认训练路径以运行输出为准。
3. scripts/eval_v4.py --pt 路径 --split test 评估 PyTorch。记录独立人工混合图与原混合来源评估的差异。export_onnx.py --pt 路径 --imgsz 320 --opset 12 后，用 onnx_to_kmodel.py --onnx 路径 --output 新文件名。用跨阵营和场景校准样本，核对 PTQ 数量。不要覆盖 v4。
4. 在 K230 以 /sdcard/yolov8/best_yolov8.kmodel 加载，核对字节与摘要，验证检测输出、解码筛选、地面坐标、锁定和真实推进五个环节。分开报告 mAP、回放保留率和整车有效进区率。

## 2026-12-26 接手要点

W288 Vision 使用本地工作区。复核时区分初检无框、复查有候选、人工确认及当前仍无框四种状态。按实际框数检查漏标，文件名前缀和已审核状态都不能证明整幅图已标全。多方向和分块推理可辅助排查，候选出现比例不能作为召回率。

短轮次 CPU 微调只验证流程。保留 v4 和既有环境，补齐红方单棋后逐枚核对混拍样本。将相似连拍归入同一集合，独立测试集不得参与筛选或训练。新实验单独输出，原图、标注库、权重和运行目录留在本机。

后续状态以[项目进度全览与规划](../../../项目进度全览与规划.md)中最新带日期记录为准。
