# 松饼 Demo

这是一个可在浏览器直接体验的照片拼贴原型。上传照片后，可以选择配色、构图、背景图案和贴纸，再导出 PNG。

## 在线体验

部署完成后，在 GitHub 仓库的 **Settings → Pages** 查看访问地址。首次部署需要在 Pages 的 Build and deployment 中选择 **GitHub Actions**；之后推送 `main` 或 `master` 分支上的 `dotdot-tool/` 更新会自动部署。

## 本地体验

```sh
cd dotdot-tool
python3 -m http.server 4173
```

打开 <http://127.0.0.1:4173/>。

## Demo 范围

- 拼贴编辑是纯前端静态原型，不需要安装依赖或配置服务端。
- 照片默认在浏览器本地处理；只有用户主动点「识别照片」时，图片才会发给所配置的 AI 服务。
- 当前版本提供 PNG 导出；网页版导出行为不等同于小红书客户端内的相册保存。
- 上传照片后可主动选择 Qwen3.8-Flash AI 识图；启用前需部署服务端 Worker 并配置 API Key Secret，静态页面不会保存 API Key。
- 这是课程演示原型，尚未验证小红书小工具容器内的真机兼容性。

GitHub Pages 工作流只发布 `dotdot-tool/` 目录，不包含项目中的 PRD、素材参考和审美参照。
