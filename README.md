# 霍格沃茨纪念册

有些人记得第一次学会的魔咒，有些人还记得寝室里自己的那张床。这是玩家为《哈利波特：魔法觉醒》做的一本纪念册。我们把熟悉的校袍、魔杖、卡面和寝室收在一起，希望停服以后，大家还能回来看看，找到属于自己的那段霍格沃茨时光。

[纪念册首页 · hpm.pub](https://hpm.pub/) · [魔咒卡册与影片](https://hpm.pub/cards.html) · [下载影音和素材包](https://github.com/auenger/hpm/releases/tag/memorial-assets)

## 可以看什么

- **魔咒卡牌**。按中文名、咒语、卡牌编号搜索，或分咒语卡、召唤卡、伙伴卡浏览。点开一张卡，就能切换它的卡面、故事插画、表情 GIF、动态卡面和已归档的教学视频。
- **影片放映室**。直接播放游戏影像和卡牌演示，也可以保存文件。
- **三维寝室与换装镜**。选择四学院寝室，移动角色，给角色换装、染发，选择魔杖和随身伙伴。点击「使用」后，搭配与寝室保存在当前浏览器。

## 本地启动

项目是静态 HTML、CSS、JavaScript 和 Three.js。使用 Node.js 20 或更新版本。运行以下命令即可构建并打开本地预览服务。

```sh
npm run dev
```

打开 <http://127.0.0.1:4178/>。首次构建会从本项目的 GitHub Release 下载约 841 MiB 的三维预览资源，逐包校验 SHA-256 后解压。构建环境需要有 `unzip`。素材缓存在 `.asset-cache/`，后续构建可以复用。

```sh
npm run build
npm run preview
```

构建输出为 `dist/`，其中 `index.html` 是纪念首页，`cards.html` 是卡册，`dorm.html` 是三维寝室。网页由静态文件服务器直接托管。视频单独存放在 GitHub Releases，浏览到视频时才会加载。

## 部署至 Cloudflare Pages

| 设置 | 值 |
| --- | --- |
| Git 仓库 | `auenger/hpm` |
| 生产分支 | `main` |
| 框架预设 | None |
| 根目录 | 仓库根目录 |
| 构建命令 | `npm run build` |
| 构建输出目录 | `dist` |
| Node.js 版本 | `NODE_VERSION=22` |

Git 连接成功后，推送到 `main` 会触发生产部署。在 Pages 项目的「Custom domains」中可以绑定自己的域名。

## 完整本地素材馆

已经备有完整提取目录的玩家可以运行 `npm run dev:archive`，在 <http://127.0.0.1:4177/> 使用原尺寸贴图、素材索引与可编辑模型。macOS 也可以双击「打开纪念册.command」。Release 中的分卷均为独立 ZIP，解压到同一项目根目录可保留原相对路径。公开仓库保留站点和展示资源，离线素材制作工具由维护者在本地保存。

这是玩家制作的非官方纪念项目。游戏名称、角色、美术、音乐和影像归各自权利人所有。

## 使用许可与权利联系

本站仅供玩家纪念和非商业交流。项目原创代码、工具及文字适用[非商业使用许可](LICENSE)，游戏素材权利归各自权利人，第三方软件保留原许可。权利问题可通过 [GitHub Issues](https://github.com/auenger/hpm/issues) 联系维护者。

网站图标来源为[游戏中文官网](https://www.harrypottermagicawakened.com/cn/)：favicon 使用官网原文件，触屏图标由官网下载区使用的应用图标缩放，分享预览使用官网分享图。

### 巫师档案与纪念烟花

在寝室打开「巫师档案」即可查看当前装扮、填写编号与入学资料。个人资料保存在当前浏览器。首页使用游戏活动中的烟花粒子贴图，学院取自当前寝室。勾选地区统计后，站点使用 Cloudflare 提供的网络国家或地区代码，中国大陆可细分到省级。D1 保存点击编号、学院与地区代码。重复提交同一编号只计一次。

本地运行 `npm run dev` 可以试放烟花，计数随本地服务重启清零。部署共享计数时，在 Cloudflare Pages 绑定名为 `FIREWORKS` 的 D1 数据库并执行 `scripts/fireworks.sql`。站点页面、素材及角色渲染继续以静态文件提供，仅 `/api/fireworks` 使用 Pages Function。
