# 启程城市入室镜头素材说明

当前网页实现为场景图片与 GSAP 过渡，不是连续穿行视频。城市地图是可拖动、缩放的二维图片；五座建筑各有真实功能入口。未调用收费服务、未创建视频账号。

## 已完成素材

`src/main/resources/static/atelier/visuals/` 中：

- `golden-city.png`：城市地图。金色玻璃、青铜框架、深蓝水面与天空、暖光步道。
- `golden-studio.png`：书桌、文档屏幕、湾景窗。
- `golden-interview.png`：窗边圆桌、里间会谈区。
- `golden-growth.png`：玻璃穹顶、植物与中央苔藓花园。
- `golden-project.png`：走廊、双屏源码工作台与玻璃项目板。
- `golden-jobs.png`：圆形观景窗、望远镜与职业星空入口。

均通过内置 ImageGen 生成。生成要求为真实建筑摄影、自然透视、蓝金色调、左侧暗墙留白、无品牌与文字；各场景主题见上表。完整生成提示词留在本聊天工具记录中。

## 以后接入视频

每间房间约 4–6 秒，16:9，1920×1080，24 或 30fps，H.264 MP4，无音轨，建议单个文件低于 8MB。将对应室内图作为首帧，不用城市鸟瞰直接生硬变成桌前。网页先用地图靠近建筑、遮罩开门，再接入室内视频。

共同提示词：Use the provided image as the exact first frame. One continuous, very slow architectural camera move. Preserve room geometry, materials, window skyline, furniture identity and blue-gold evening lighting. No cuts, no morphing, no new objects, no people, no words or UI. Natural stable perspective, no handheld shake. Keep the left dark wall quiet for real HTML controls. Ease to a completely steady final composition in the last second.

- 工作室：缓慢向桌面推进约 5%，轻微降低机位，最后停在纸张与显示器前。
- 咖啡馆：向右滑动约半米，轻轻靠近窗边圆桌，保留远处里间入口。
- 花园：沿中间通道缓慢前移，玻璃反光随视角微变，植物仅有微弱自然活动。
- 项目室：沿走廊直线推进约半米，稍向右转至双屏工作台，玻璃板透视稳定。
- 天文馆：镜头从门内缓慢靠近望远镜和圆形窗，停在可看到天空的位置，保持仪器形状。

生成后放入 `src/main/resources/static/atelier/visuals/entrances/`，在 `atelier/golden-world.js` 的 `entranceVideos` 填写各自本地 URL。播放器在 `golden-journey.js` 中；播放结束进入可操作房间，支持跳过、Esc、静音、错误回退和减弱动效。现阶段 URL 留空，不假装有视频。

## 当前过渡

工作室是拱形门展开；咖啡馆侧向揭示；花园两扇玻璃门分开；项目室由走廊透视开口展开；天文馆由圆形观景窗展开。所有过渡用静帧完成，不能等同真实透视不断变化的穿行影片。
