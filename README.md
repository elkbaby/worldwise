# WorldWise

WorldWise 是一款基于地图的旅行规划与足迹管理应用。用户可以通过点击地图或搜索地点记录旅行足迹，按国家或具体旅程查看地点，并使用时间线拖拽编排多日行程。项目还实现了本地离线数据、Outbox 同步队列、冲突处理、Marker 聚合和地图渲染优化。

## 技术栈

- React 18
- Vite
- React Router
- Context API + Reducer
- CSS Modules
- Leaflet / React Leaflet
- GeoJSON
- IndexedDB
- Service Worker
- Web Worker
- json-server

## 主要功能

### 地图记录与地点搜索

- 点击地图后反向识别所在的最小市、县或行政区。
- 搜索国家、城市、行政区、景点和具体地址。
- 搜索结果保留景点或地址精度，普通地图点击使用行政区域精度。
- 支持使用浏览器地理定位快速移动到当前位置。
- 地理编码结果缓存在 IndexedDB 中，减少重复请求。

### 旅行足迹管理

- 创建、编辑和删除地点记录。
- 记录访问日期、停留天数和旅行笔记。
- 按国家查看足迹统计。
- 将地点作为独立足迹保存，或加入某一次旅行。
- 编辑和删除旅行；删除旅行后，原有地点会保留为独立足迹。

### 多日行程规划

- 创建包含开始日期和结束日期的旅行。
- 按天展示旅行时间线。
- 将已有足迹或地图搜索结果拖入某一天。
- 在同一天内调整地点顺序，或将地点移动到其他日期。
- 拖拽过程中实时预览调整后的地图路线，松手后再保存。
- 地图 Marker 与时间线双向联动。
- 根据日期和地点顺序绘制带方向的旅行路线。
- 统计旅行地点数、国家数、活跃天数和旅行距离。

### 离线数据与同步

- 使用 IndexedDB 保存地点、旅行、待同步操作和冲突记录。
- 离线时仍可查看和修改已经保存在本地的数据。
- 新增、编辑和删除操作会进入 Outbox 队列。
- 网络恢复后自动同步待处理操作。
- 同步版本冲突时，可以选择保留本地版本或服务端版本。
- 生产环境下使用 Service Worker 缓存应用资源和已经访问过的地图瓦片。

### 地图性能优化

- 根据当前地图视口范围请求和筛选地点。
- 使用 250ms 防抖减少地图移动过程中的重复请求。
- 在 Web Worker 中执行可视点筛选和网格聚合计算。
- 根据地图缩放等级动态聚合 Marker，放大后恢复单个点位。
- 记录地图初始化耗时、视口内地点数和实际渲染数量。

## 项目架构

```text
React 页面与业务组件
        ↓
TravelContext 业务操作
        ↓
IndexedDB 实体数据 + Outbox 事务
        ↓
同步引擎 → json-server REST API

地图业务组件 Map
        ↓
LeafletMap 地图适配层
        ↓
Web Worker 视口筛选与 Marker 聚合
```

地点使用 GeoJSON 表示空间信息，同时保留扁平的 `lat`、`lng` 字段，方便 json-server 根据地图边界进行范围查询。

## 在新电脑上安装和运行

### 1. 安装必要软件

运行项目前，请先在电脑上安装：

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/)，建议使用 Node.js 18 或 Node.js 20
- [Visual Studio Code](https://code.visualstudio.com/)，可选但推荐

安装 Node.js 时会同时安装 npm，因此不需要单独安装 npm。

安装完成后，可以在终端检查版本：

```bash
git --version
node --version
npm --version
```

### 2. 从 GitHub 克隆项目

打开系统终端或 VS Code 终端，执行：

```bash
git clone https://github.com/elkbaby/worldwise.git
cd worldwise
```

如果是在系统终端中克隆，可以使用下面的命令在 VS Code 中打开项目：

```bash
code .
```

如果系统提示找不到 `code` 命令，也可以直接打开 VS Code，再通过“文件 → 打开文件夹”选择 `worldwise` 文件夹。

### 3. 安装项目依赖

在项目根目录执行：

```bash
npm install
```

该命令会根据 `package.json` 自动安装 React、Vite、Leaflet、json-server 等全部依赖，不需要分别安装。

### 4. 启动本地后端

在 VS Code 中打开第一个终端，执行：

```bash
npm run server
```

json-server 默认运行在：

```text
http://localhost:9000
```

请保持该终端持续运行。

### 5. 启动前端开发服务器

在 VS Code 中新建第二个终端，执行：

```bash
npm run dev
```

前端通常运行在：

```text
http://localhost:5173
```

如果 5173 端口已被占用，Vite 会在终端中显示实际使用的新端口，请以终端输出为准。

### 6. 登录演示账号

```text
邮箱：jack@example.com
密码：qwerty
```

### 完整命令汇总

首次在新电脑运行：

```bash
git clone https://github.com/elkbaby/worldwise.git
cd worldwise
npm install
```

之后每次运行，只需要打开两个终端：

```bash
# 终端一
npm run server
```

```bash
# 终端二
npm run dev
```

## 生产构建

执行代码检查、测试和生产构建：

```bash
npm run lint
npm test
npm run build
```

构建结果会生成在 `dist` 目录中。

本地预览生产构建：

```bash
npm run preview
```

预览时如果需要读写旅行数据，仍需在另一个终端保持 json-server 运行：

```bash
npm run server
```

## npm 命令说明

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm run server` | 在 9000 端口启动 json-server |
| `npm run lint` | 执行 ESLint 代码检查 |
| `npm test` | 运行旅行路线、地点精度和拖拽排序等单元测试 |
| `npm run build` | 生成生产环境构建文件 |
| `npm run preview` | 本地预览生产构建结果 |

## 目录结构

```text
worldwise/
├── data/                  # json-server 演示数据
├── public/                # 图标、图片和 Service Worker
├── src/
│   ├── components/        # 页面功能组件与地图组件
│   ├── contexts/          # 用户、旅行和地图交互状态
│   ├── hooks/             # 地理定位、URL 坐标等自定义 Hook
│   ├── pages/             # 页面布局和路由页面
│   ├── services/          # IndexedDB 与地理编码服务
│   ├── utils/             # 路线、距离、统计和排序逻辑
│   └── workers/           # 地图空间计算 Web Worker
├── package.json
└── vite.config.js
```

## 离线功能说明

“离线优先”表示业务数据会先保存到浏览器 IndexedDB，再通过 Outbox 与服务端同步，但不代表所有功能第一次使用时都完全不需要网络：

- 第一次访问应用仍需要网络加载资源。
- 未访问过的地图区域可能没有可用的离线瓦片。
- 地点搜索和首次反向地理编码依赖在线 Nominatim 服务。
- Service Worker 只在生产构建环境中注册，`npm run dev` 开发模式不会启用完整离线缓存。

## 常见问题

### `npm` 命令不存在

请确认已安装 Node.js，并重新打开终端后执行：

```bash
node --version
npm --version
```

### 页面可以打开，但没有数据或保存失败

请确认另一个终端中的 json-server 正在运行：

```bash
npm run server
```

并检查 `http://localhost:9000/records` 是否可以访问。

### 地点搜索显示 `Failed to fetch`

地点搜索和地址识别依赖网络，请检查当前网络是否可以访问 OpenStreetMap Nominatim 服务。

### 端口被占用

Vite 会自动选择其他前端端口。json-server 的默认端口为 9000，如果该端口被占用，需要先关闭占用程序，或者修改 `package.json` 中的 `server` 命令。

## 项目限制

- json-server 只用于本地开发和项目演示，不是生产级后端。
- 当前同步冲突属于前端乐观版本检测，生产环境应由服务端提供原子版本校验。
- 当前点位聚合适用于项目演示规模，十万级空间数据应进一步采用空间数据库、矢量瓦片或 WebGL 渲染方案。
