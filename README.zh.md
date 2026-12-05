# dsh-file-shelf（中转站）

在 DeepSeek Harness 左侧栏放一个**文件中转站**：把磁盘上任意文件钉进去，点一下用它自己的程序打开；从站里删掉不会动磁盘上的文件。

> 状态：**已知 0.2.x 可用**（开发与实测环境：DeepSeek Harness **0.2.0-rc.2**，Windows 桌面版）。打开文件走的是 DSH 自带的 `/open-in-app/*` 路由，若将来宿主改了这个内部接口，"打开"会退化成"复制路径"，其余功能（加/列/删/存储）不受影响。

## 长什么样

左侧栏账号行上面多一张卡片：

```
▤  中转站  3   ▾
```

展开就是架子本身：

```
全部条目 3
────────────────────────────
一条龙 flow.py        PY · py     ✕
脚本清单              MD · py     ✕
论文初稿.pdf          PDF · 桌面   ✕
────────────────────────────
[ + 文件 ]   [ 刷新 ]
```

- 点名字 → 用系统默认程序打开
- **右键行 → 在资源管理器里定位**（打开所在文件夹并选中该文件）；文件被移走的话，打开它原来所在的目录
- `✕` → 只从站里移除，**不动磁盘文件**
- `+ 文件` → 系统文件选择框（支持 Ctrl 多选），选完立刻进站
- `刷新` → 重新从磁盘读一遍（在别的窗口加过东西时用）
- 鼠标悬停看完整路径；右边灰字是 `类型 · 上级目录`

## 还有两个入口

- **右侧栏的 `＋`**：右侧栏「文件」树每行行尾、以及「文档预览」顶部工具条上，都有一个灰色 `＋`，点一下就把该路径加进驿站（成功会短暂变绿 `✓`）。正在 DSH 里翻文件时顺手。
- **给 agent 的工具**：宿主半注册了 `shelf_add`，可以直接对我说"把 `E:\AFM data\py\flow.py` 放进中转站"。（参数 `{ path, note }`）

## 几个设计取舍

- **整个 DSH 只有一个中转站**，不按对话分抽屉 —— 归档对话、开新会话、切工作区都不会把文件"弄丢"。
- **存的是绝对路径，不是文件副本**：不复制、不改名、不删除；文件被移走/删掉时，条目还在，点开会提示"打不开"并把路径复制到剪贴板。
- **存储**就是一个 JSON：`~/.dsh/shelf.json`

  ```json
  { "items": [ { "path": "E:\\AFM data\\py\\flow.py", "note": "", "added": "2026-12-05 12:10" } ] }
  ```

  旧版按会话存的结构会在读取时自动摊平、去重。

## 安装

应用内：**插件 → Add plugin →** 粘贴本仓库地址（或 npm 包名）**→ Install → Enable now**，然后**重启一次 DSH**（宿主半只在启动时加载）。

```sh
# 命令行，desktop profile
dsh plugin --profile desktop add https://github.com/sdlhs/dsh-file-shelf
```

手动安装：把文件夹放到 `~/.dsh/plugins/dsh-file-shelf`，在 `~/.dsh/profiles/desktop/package.json` 的 `dependencies` 里加

```json
"dsh-file-shelf": "link:C:/Users/<你>/.dsh/plugins/dsh-file-shelf"
```

并把 `"dsh-file-shelf"` 追加到 `dsh.profile.bundles`，重启应用。

## 停用 / 卸载

- 停用：新建 `~/.dsh/shelf.disabled` 再重启（宿主半会跳过路由与工具）。
- 卸载：删掉 `dependencies`/`bundles` 两处，以及 `~/.dsh/profiles/desktop/cordis.patch.yml` 里对应 `- insert:` 块。

## 已知限制

- **"打开"是 Windows 优先的**：走 DSH 的 `open-in-app` 路由（Explorer / 默认关联程序）；macOS/Linux 上会退化为复制路径。
- **选择框是浏览器的文件输入**，不是 Win32 原生对话框 —— 这是故意的：DSH 的沙箱会挡住宿主进程 spawn 出来的 GUI 对话框。
- **符号链接 / 网络路径**按原样保存，不做解析。
- 路由挂在 DSH web 服务的 `/plugins/dsh-file-shelf/*`，仅本机可访问（与 web UI 一致）。

## 许可证

MIT
