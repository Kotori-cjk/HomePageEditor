# HomePageEditor

开源的本地 Homepage 内容编辑器演示版。此公开版本不包含任何个人站点地址、GitHub 仓库目标、联系方式或发布凭据，并固定禁用 GitHub 连接与发布。

## 启动

```powershell
cd HomePageEditor
npm run editor
```

打开 <http://localhost:8000/editor/>。

编辑器只读取仓库内的通用示例数据。可以体验内容管理、本地草稿、预览、素材处理和网易云歌曲信息识别，但不能连接或修改任何 GitHub 仓库。

## 功能

- 管理站点资料、兴趣、博客、项目、外部链接与公共音乐。
- 本地草稿自动保存到 IndexedDB。
- 素材上传后在本地压缩为 WebP。
- 粘贴网易云歌曲链接后自动识别 ID、曲名、歌手、封面和公开播放权限。
- GitHub 连接和发布功能在公开版中强制关闭。

按 `Ctrl+C` 停止本地编辑器。
