<div align="center">

# HomePageEditor

<p>轻巧、零依赖的本机双模式内容工作室<br>面向个人 Homepage 演示编排与 Colorful Seika Space 学科资料整理</p>

<p>
  <a href="#homepage-模式">HomePage 模式</a> ·
  <a href="#space-模式">Space 模式</a> ·
  <a href="#快速启动">快速启动</a> ·
  <a href="https://github.com/Kotori-cjk/Kotori-cjk.github.io">Kotori Homepage</a> ·
  <a href="https://github.com/Kotori-cjk/space">Colorful Seika Space</a>
</p>

<p><img src="docs/readme-cover.png" alt="HomePageEditor 封面插画" width="760"></p>
<p><sub>窗外樱满枝，案头执羽落墨——先把文字、乐曲与学科书架整理妥当，再从容启程。</sub></p>

</div>

---

## 概览

`HomePageEditor` 是一套纯原生 HTML / CSS / JavaScript 与轻量 Node 服务驱动的本机内容编辑器，无需前端构建工具链或外部数据库。打开工作台即可在顶部导航一键切换两种创作模式：

| 模式 | 路径 | 数据来源与流向 | 核心用途 |
| --- | --- | --- | --- |
| **HomePage** | `/editor/` | 读取 `sample-content/`，草稿存 `IndexedDB` | 个人主页、随笔、项目与歌单的本地演示编辑与实时预览 |
| **Space** | `/editor/space/` | 读写当前浏览器 `IndexedDB` | 维护学科卡片、多页 Markdown 读本与附件，导出 JSON 资料包 |

```mermaid
flowchart LR
  S["npm run editor (localhost:8000)"] --> H["HomePage 模式 (/editor/)"]
  S --> P["Space 模式 (/editor/space/)"]
  H -->|25 步撤销 + 本地 WebP + 网易云代理| V["桌面 / 手机实时预览 (安全禁用发布)"]
  P -->|学科书架 + Markdown 页 + 附件| J["导出 kotori-seika-subjects.json"]
```

---

## HomePage 模式

- **全栏目可视化编排**：涵盖站点资料（Hero、简介与默认视觉）、兴趣切片、Markdown 博客随笔（`markdown-it`）、项目一览、外部链接、公共音乐清单与本地素材库。
- **本机草稿与双端预览**：编辑变更自动暂存于浏览器 `IndexedDB`，支持至多 25 步撤销、放弃草稿还原，以及桌面端与手机端实时整站预览弹窗。
- **图片本地 WebP 压缩**：上传图片后直接在浏览器端压缩转换为 WebP，并纳入本地素材库预览。
- **网易云链接自动识别**：本地 Node 服务内置仅限本机访问的代理接口（`/api/netease-song`、`/api/netease-cover`），粘贴单曲链接或 ID 即可自动填写曲名、歌手、封面与公开外链播放权限。
- **开源演示安全边界**：本公开仓库在源码层强制禁用 GitHub Token 连接与远程仓库原子发布功能，不含私人仓库配置。

---

## Space 模式

专为 [Colorful Seika Space](https://github.com/Kotori-cjk/space) 打造的学科资料包工作台：

- **学科卡片管理**：支持新增、编辑（名称、图标、分类、配色、简介）、调序、归档与恢复，并可自定义卡片跳转地址。
- **多页学科读本**：为每个学科建立多个页面，支持编写 Markdown 正文、导入本地 `.md` / `.txt` 文本、填写外部或站内相对路径链接，以及附加可下载的本地文件。
- **侧栏项目链接维护**：点击「编辑项目链接」即可可视化增删与排序 Space 侧栏项目，支持勾选「仅在本机预览显示」。
- **资料包无缝往返**：点击「导出资料包」生成 `kotori-seika-subjects.json`，在 Space 的 **设置 → 数据管理 → 导入学科资料包** 导入阅读；编辑器亦可重新导入资料包或 Space 完整备份继续维护（资料包建议保存在本机）。

---

## 快速启动

```powershell
git clone https://github.com/Kotori-cjk/HomePageEditor.git
cd HomePageEditor
npm run editor
```

打开浏览器访问 <http://localhost:8000/editor/>，在顶部切换 **HomePage** 与 **Space** 模式；在终端按 `Ctrl+C` 停止本机服务。

---

## 目录结构

```text
HomePageEditor/
├── docs/readme-cover.png          # README 封面插画
├── editor/
│   ├── index.html · editor.js     # HomePage 模式工作台
│   └── space/                     # Space 学科与资料包编辑器
├── sample-content/content/        # HomePage 模式通用示例数据
├── scripts/editor-server.mjs      # 本机静态资源与网易云信息代理服务
└── vendor/                        # 本地打包的 markdown-it 依赖
```

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
