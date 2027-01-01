# Roam Suite：活的脑图与 PDF

**把任意大纲变成真正能编辑的脑图，就在页面里。拖动一个节点，真实的块也跟着移动。还能把页面存成文字可搜索的 PDF，全程在你的电脑上完成。**

![Roam Suite：活的脑图与 PDF](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/market.gif)

- 🧠 **输入 `/Mind map`，大纲就变成脑图。**
- ✋ **拖、写、折叠。** 改的都是真实的块，Roam 的撤销照样能用。
- 📄 **PDF 所见即所得。** 实时预览、真实文字，还能合订成带目录的一册。

![活的脑图](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/hero.webp)

**▶ 观看演示视频**（本扩展从 0:30 开始）：[https://youtu.be/adLNlHr05ag?t=30](https://youtu.be/adLNlHr05ag?t=30)

[![Roam Suite 1.1 演示](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/video-thumbnail.webp)](https://youtu.be/adLNlHr05ag?t=30)

[English](https://github.com/dragonforce2010/roam-suite-living-mindmap/blob/main/README.md)

## 和同类插件比

| | Workbench 脑图 | Plexus Diagram | Export or Import Document | **活的脑图与 PDF** |
|---|---|---|---|---|
| 在哪里 | 底部面板 | 白板块 | 一个命令 | **就在页面里，替换 `{{mindmap}}`** |
| 能否编辑大纲 | 只读 | 卡片要手动摆放 | 无 | **Tab、Enter、拖拽、Alt+↑↓、剪切粘贴，改的是真实块，⌘Z 可撤销** |
| 是否同步 | 要手动刷新 | 按需跟随 | 无 | **实时同步，折叠与大纲一致** |
| Roam 内容渲染 | 原样显示 `[[ ]]`、`{{ }}`、LaTeX | 支持 | 无 | **公式、引用、任务框、表格、图片** |
| PDF | 无 | 无 | 上传到服务器转换 | **本地生成、实时预览、可合订并带目录** |

- **页面里的脑图。** 在块里输入 `/Mind map`（或 `{{mindmap}}`），它的子块就在原地变成实时脑图。改文字、增删、移动、折叠节点，都是在改你的大纲，Roam 的撤销照常可用。
- **为思考而做，不只是看。** 分支配色；三种布局（向右、两侧、向下的组织结构图）；**F** 聚焦一个分支并显示路径；**/** 查找节点；Shift+点击多选后整组拖动；**⌘X / ⌘V** 移动分支。
- **折叠是共享的。** 在脑图里折叠，大纲里也折叠。“只显示脑图”会收起下方的大纲，同样的内容不显示两遍。
- **不止一个块。** 任意页面或块都能全屏打开；可以把 Roam 自己的大纲放在脑图旁边；还能把一个页面的**被引用**画成脑图（先是引用它的页面，再是具体的块）。
- **文字真实的 PDF。** 用浏览器的打印引擎导出：文字可选可搜，链接可点，表格、公式、任务框、页码都正确。改选项时实时预览。**合订**能把本页和它链接的页面（或整个命名空间）合成一份带封面和目录的 PDF。也能导出 Markdown 和 HTML。全程本地完成。
- **小巧、原生。** 约 140 KB，不打包脑图或 PDF 库；亮色暗色跟随 Roam；中英双语。

## 安装

1. 在 Roam 左侧栏打开 **Roam Depot**。
2. 搜索 **Roam Suite: Living Mindmap & PDF**，点击 **Install**。
3. 在任何有子块的块里输入 `/Mind map`。

## 使用

### 在脑图里编辑

![在脑图里编辑](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/edit.gif)

单击选中节点（Roam 不会进入编辑状态）。**Tab** 新增子节点，**Enter** 新增同级，**F2** 或双击编辑，**空格** 折叠，**Delete** 删除（带子节点时先预览），**⌥↑ / ⌥↓** 调整顺序，**⇧Tab** 提升一级。把节点拖到另一个节点上就成为它的子节点（按住 **Alt** 则放在它后面）。按 **?** 查看全部快捷键。

### 聚焦与查找

![聚焦与查找](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/focus.gif)

选中一个分支按 **F**，只显示这一支，左上角有返回路径。按 **/** 输入文字，匹配的节点会高亮，**Enter** 跳到下一个。

### 布局

![布局](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/layouts.gif)

布局菜单可切换“向右”“两侧”“向下（组织结构图）”，并开关分支配色。**导出** 可存为 Markdown、OPML、SVG 或 PNG。

<img src="https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/layouts.webp" alt="全屏的两侧布局" width="720">

### PDF、合订与其他格式

![PDF 导出](https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/pdf.gif)

右键页面标题或圆点 → **导出 PDF…**。选择纸张、方向、页边距、字号、圆点、页码、被引用、折叠块、属性行，右侧预览实时更新。选“连同链接的页面”或“整个命名空间”即可合订，自动加封面和目录。**打印 / 另存为 PDF** 会打开系统打印窗口；**其他格式** 可存为 Markdown 或 HTML。

<img src="https://raw.githubusercontent.com/dragonforce2010/roam-suite-living-mindmap/main/docs/media/pdf-page.webp" alt="导出的 PDF 页面" width="420">

## 它会写入什么

只写你在脑图里做的操作：对相应块的新建、编辑、移动、折叠和删除（删除分支会先预览，之后可在提示里或按 ⌘Z / Ctrl+Z 撤销）。PDF 和其他导出只读取页面，不写入任何内容。

## 致谢

原创实现。用大纲驱动脑图的思路来自 [logseq-plugin-mark-map](https://github.com/vipzhicheng/logseq-plugin-mark-map)；PDF 选项参考了 [logseq-pdf-export](https://github.com/sawhney17/logseq-pdf-export)。

**Roam Suite** 系列：[图谱医生](https://github.com/dragonforce2010/roam-suite-graph-doctor) · [活的脑图与 PDF](https://github.com/dragonforce2010/roam-suite-living-mindmap) · [听写笔记](https://github.com/dragonforce2010/roam-suite-listening-notes)

## 从源码构建

Roam Depot 会运行仓库根目录的 `build.sh`，从 `source/` 构建 `extension.js`（未压缩）。本地复现：

```bash
./build.sh
shasum -a 256 extension.js   # 与 build.json 中的 sha256 一致
```
