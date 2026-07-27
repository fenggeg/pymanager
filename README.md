# Python 版本管理器 (PyManager GUI)

Windows Python 安装管理器（`pymanager`）的可视化界面，基于 **Tauri 2 + React + TypeScript + Rust** 架构。

## 功能特性

- **版本列表**：可视化展示已安装的 Python 运行时，支持过滤、显示 Tag / 名称 / 管理方 / 版本 / 架构 / 别名 / 默认标记
- **安装 / 更新**：选择常用版本 Tag 或自定义 Tag，支持 `--update`、`-y`、`-v` 选项
- **卸载**：带确认弹窗，支持 `--purge` 清理缓存
- **运行 Python**：选择运行时并传入参数执行，等价于 `pymanager exec`
- **帮助**：查看 `pymanager help [cmd]` 各子命令帮助
- **实时控制台**：流式输出 stdout / stderr，显示退出码，支持取消与清空

## 环境要求

- Node.js 18+（推荐 24）
- Rust 1.77+（含 cargo）
- Windows 10/11（已安装 `pymanager`，通常随 Python 3.13+ 的官方安装包提供）

## 快速开始

```powershell
# 安装前端依赖
npm install

# 开发模式（同时启动 Vite 与 Tauri 窗口）
npm run tauri dev

# 类型检查
npm run lint

# 打包为 MSI / NSIS 安装程序
npm run tauri build
```

打包产物位于 `src-tauri/target/release/bundle/`。

## 架构说明

```
pymanager/
├── src/                          # React 前端
│   ├── api/pymanager.ts          #   Tauri invoke 封装 + 事件订阅
│   ├── components/               #   UI 组件（Sidebar/ListView/InstallView/...）
│   ├── styles/global.css         #   暗色主题样式
│   ├── App.tsx                   #   主应用与状态管理
│   ├── main.tsx                  #   入口
│   └── types.ts                  #   共享类型
├── src-tauri/                    # Rust 后端
│   ├── src/
│   │   ├── lib.rs                #   Tauri 命令：list/install/uninstall/exec/help
│   │   ├── parser.rs             #   pymanager list 表格输出解析器（含单元测试）
│   │   └── main.rs               #   入口
│   ├── capabilities/default.json #   权限配置（允许调用 pymanager）
│   ├── icons/                    #   应用图标
│   ├── Cargo.toml                #   Rust 依赖
│   └── tauri.conf.json           #   Tauri 应用与打包配置
├── package.json
├── vite.config.ts
└── tsconfig.json
```

### 后端命令（Rust → pymanager）

| Tauri Command        | 等价 CLI                              | 说明                     |
| -------------------- | ------------------------------------- | ------------------------ |
| `list_runtimes`      | `pymanager list [filter]`             | 解析表格为结构化 JSON    |
| `get_version`        | `pymanager --version`                 | 获取管理器版本           |
| `get_help`           | `pymanager help [cmd]`                | 获取帮助文本             |
| `install_runtime`    | `pymanager install <tag> [--update]`  | 流式输出，事件 `install` |
| `uninstall_runtime`  | `pymanager uninstall <tag> [--purge]` | 流式输出，事件 `uninstall` |
| `exec_runtime`       | `pymanager exec [-V:tag] [args...]`   | 流式输出，事件 `exec`    |
| `cancel_task`        | -                                     | 释放任务锁               |

### 流式事件

长任务（install/uninstall/exec）通过 Tauri 事件推送：
- `<event>-stdout`：stdout 行
- `<event>-stderr`：stderr 行
- `<event>-done`：退出码（完成后自动取消订阅）

## 注意事项

- `pymanager` 通常位于 `%LOCALAPPDATA%\Microsoft\WindowsApps\pymanager.exe`，后端通过 `which` 定位，回退到该路径。
- Rust 端使用 `CREATE_NO_WINDOW` 标志避免弹出控制台窗口。
- 任务并发通过 `Mutex<bool>` 串行化，防止同时运行多个 pymanager 长任务。
- 解析器对 `pymanager list` 的表格列宽变化具有鲁棒性（按表头关键字定位 + 双空格列分隔）。
