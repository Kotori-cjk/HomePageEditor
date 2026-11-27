# HomePageEditor

开源的本机内容编辑器，顶部可切换 HomePage 和 Space。HomePage 提供示例内容编辑，Space 用来整理可导入学习站的学科资料包。

## 启动

```powershell
cd HomePageEditor
npm run editor
```

打开 <http://localhost:8000/editor/>。

HomePage 模式读取仓库的通用示例数据。Space 模式在当前浏览器保存学科目录和附件。公开版的 GitHub 连接与发布功能保持禁用。

## 功能

- 管理站点资料、兴趣、博客、项目、外部链接与公共音乐。
- 本地草稿自动保存到 IndexedDB。
- 素材上传后在本地压缩为 WebP。
- 粘贴网易云歌曲链接后自动识别 ID、曲名、歌手、封面和公开播放权限。
- GitHub 连接和发布功能在公开版中强制关闭。

## Space 资料包

1. 在顶部切换到 **Space**，用「管理学科」新增、排序或归档学科。
2. 选择学科后新增页面，可以写 Markdown、插入本机文本、添加链接和附件。
3. 点「导出资料包」保存 JSON。在 Space 学习站的「设置 → 数据管理 → 导入学科资料包」选择该文件，即可在当前浏览器阅读。

可在编辑器重新导入资料包继续编辑。Space 旧版的完整 JSON 备份也可以导入，编辑器会读取其中的学科资料。学科资料包宜保存在本机。

按 `Ctrl+C` 停止本地编辑器。
