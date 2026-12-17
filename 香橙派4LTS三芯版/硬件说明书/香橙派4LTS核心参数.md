# 香橙派 4 LTS 核心参数（实机采集）

> 采集时间：2026-11-19，通过 SSH（`OrangePi4LTS` = 192.168.5.5）从实机采集
> 用途：光电赛赛题一"智能车光电象棋对抗"雷达节点（RK3399 平台，职责：定位 + 球门 + 对方车避撞）

## 一、板卡与系统

| 项目 | 参数 |
|---|---|
| 板型 | OrangePi 4 LTS |
| SoC | Rockchip RK3399（6 核：2×Cortex-A72 + 4×Cortex-A53，big.LITTLE） |
| GPU | Mali-T860 MP4（出厂标配，实机未读到具体版本号） |
| 系统 | Ubuntu 20.04.6 LTS (Focal Fossa)，aarch64 |
| 内核 | Linux 5.10.43（厂商 #3.0.0 SMP，2022-03-07 编译） |
| 主机名 | orangepi4-lts |

## 二、内存

| 项目 | 参数 |
|---|---|
| 物理内存 | 4GB LPDDR4（系统可见 3.8GiB） |
| 实时占用 | 已用 1.3Gi / 可用 2.4Gi（含缓存） |
| Swap | 0B（未启用） |

## 三、存储（⚠️ 需关注）

| 项目 | 参数 |
|---|---|
| 存储介质 | eMMC 16GB（mmcblk2） |
| 分区 | mmcblk2p1 挂载 / ，14.4G |
| **使用率** | **已用 73%，剩 3.7G 可用**（2026-11-19 清理：卸载 QQ/ToDesk + 清缓存后从 83% 降至 73%） |
| 备注 | 后续装包注意余量；v3 模型训练放 PC 端做，不占板载空间 |

## 四、CPU 频率

| 核心 | 最大频率 |
|---|---|
| A53 小核（cpu0–cpu3） | 1.416 GHz |
| A72 大核（cpu4–cpu5） | 1.8 GHz |

## 五、网络

| 接口 | 状态 |
|---|---|
| wlan0 | **UP，192.168.5.5/24**（当前 SSH 走此口，比赛现场需固定此 IP 或改有线） |
| eth0 | DOWN（网口可用但未插线） |

## 六、外设与接口

| 项目 | 参数 |
|---|---|
| USB | USB3.0 ×2（Bus 002/006）、USB2.0 ×2（Bus 001/005 为 OTG 类）；当前接有 2.4G 无线键鼠接收器、触摸屏（OpenWare Multi-Touch）、鼠标 |
| 串口 | 板载 `/dev/ttyS2`；USB 转串口设备当前未接（雷达接好会出现 `/dev/ttyUSB*`，配合 udev 规则固定为 `/dev/ttyUSB_lidar`） |
| PWM | pwmchip0 / pwmchip1 / pwmchip2 三组可用 |
| 温度 | 实测 64.4°C（运行中，属正常偏温；长期高负载建议加散热） |

## 七、Python 运行环境

| 项目 | 参数 |
|---|---|
| Python | 3.8.10 |
| pyserial | 3.5（雷达通信依赖，✅ 已装） |
| numpy | 1.24.3（✅ 已装） |
| matplotlib | ❌ **未安装**（`tools/lidar_view.py` 点云可视化需要，`pip3 install matplotlib` 即可；注意 eMMC 只剩 2.4G） |

## 八、与本项目的关键结论

1. **SSH 免密已配**：Windows 侧 `ssh OrangePi4LTS` 直连（VS Code Remote-SSH 同配置）
2. **代码位置**：`~/opi_lidar/`，桌面 `代码` 文件夹为软链接自动同步；备份 `~/opi_lidar_backup_20261119.tar.gz`
3. **雷达接线前准备**：接好雷达 USB 后 `ls /dev/ttyUSB*` 确认设备，再按 README 配 udev 规则固定为 `/dev/ttyUSB_lidar`
4. **eMMC 余量紧张**：装 matplotlib 前可先 `sudo apt clean` 清缓存；避免再装大型包
5. **比赛现场网络**：香橙派当前走 WiFi；赛场若无同网段 WiFi，K230↔香橙派的调试链路只靠 UART3 串口（代码已按串口摘要设计，不影响比赛运行，仅影响调试便利性）
