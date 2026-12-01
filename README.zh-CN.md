# Roam Suite: Living Mindmap & PDF（活的脑图与 PDF）

**住在页面里、直接编辑真实块的脑图，以及文字可搜索的 PDF 导出。适用于 [Roam Research](https://roamresearch.com)。**

![活的脑图](docs/media/hero.webp)

**▶ 在 YouTube 观看 1 分 28 秒演示视频**（本扩展从 0:29 开始）：[https://youtu.be/9U-l6uJ6n90?t=29](https://youtu.be/9U-l6uJ6n90?t=29)

[![Roam Suite 1.0 演示视频](docs/media/video-thumbnail.webp)](https://youtu.be/9U-l6uJ6n90?t=29)

[English](README.md)

## 亮点

- **在页面里，而不是弹窗。** 给任意块加上 `{{mindmap}}`，它的子块就在原地显示为脑图；改大纲，脑图立刻跟着变。
- **在图上直接编辑。** Enter 新增同级、Tab 新增子级、F2 或双击编辑、Delete 删除，把节点拖到另一个节点上即可改层级。每次改动都是普通的块改动，⌘Z 可撤销。
- **节点由 Roam 渲染。** 公式、链接、标签、块引用和笔记里看到的一模一样。
- **真文本 PDF。** 任意页面或块通过浏览器打印引擎导出：文字可选中、可搜索，链接可点，支持表格、公式和页码；全程本地完成。
- **小巧。** 约 86 KB，不打包任何脑图或 PDF 库。
- **中英文界面。**

## 安装

1. 在 Roam 左侧栏打开 **Roam Depot**。
2. 搜索 **Roam Suite: Living Mindmap & PDF**，点击 **Install**。

## 使用

### 页面里的脑图

![在图上编辑大纲](docs/media/edit.gif)

1. 在某个块里输入 `/Mind map`（或直接写 `{{mindmap}}`），它的子块就成为脑图。
2. 点选节点后用键盘操作：

| 按键 | 作用 |
| --- | --- |
| Enter | 在下方新增同级 |
| Tab | 新增子级 |
| F2 / 双击 | 编辑文字（Enter 保存，Esc 取消） |
| 空格 | 折叠/展开分支（只影响脑图） |
| Delete | 删除（有子节点的分支会先预览） |
| 方向键 | 在节点间移动 |
| ⌘Z / Ctrl+Z | 撤销 |

3. 把节点拖到另一个节点上即成为其子级；按住 Alt 则放在它后面作为同级。拖动空白处平移，⌘+滚轮缩放。

### 全屏与导出

![全屏、两侧布局、导出](docs/media/full.gif)

点击脑图里的 ⤢、右键圆点 → *作为脑图打开*，或右键页面标题打开整页。工具栏可切换向右/两侧布局、展开或折叠层级，并导出 **Markdown**、**OPML**（MindNode、XMind 等）、**SVG** 和 **PNG**。

### PDF 导出

![PDF 选项](docs/media/pdf.gif)

右键页面标题或圆点 → **导出 PDF…**，选择纸张、页边距、字号、圆点、页码、被引用块、折叠块和属性行，点击**打印 / 另存为 PDF**，在打印窗口中选择“另存为 PDF”。

<img src="docs/media/pdf-page.webp" alt="导出的 PDF 页面" width="420">

## 写入了什么

只有你在脑图里做的编辑（以及插入的 `{{mindmap}}`）。每张脑图的折叠状态和布局保存在扩展自己的设置里，不写进块。

## 致谢

原创实现。大纲驱动脑图的想法来自 [logseq-plugin-mark-map](https://github.com/vipzhicheng/logseq-plugin-mark-map)，PDF 选项参考 [logseq-pdf-export](https://github.com/sawhney17/logseq-pdf-export)。

**Roam Suite** 系列：[Graph Doctor](https://github.com/dragonforce2010/roam-suite-graph-doctor) · [Living Mindmap & PDF](https://github.com/dragonforce2010/roam-suite-living-mindmap) · [Listening Notes](https://github.com/dragonforce2010/roam-suite-listening-notes)

## 从源码构建

Roam Depot 会运行仓库根目录的 `build.sh`，从 `source/` 构建 `extension.js`（未压缩）。本地复现：

```bash
./build.sh
shasum -a 256 extension.js   # 与 build.json 中的 sha256 一致
```
