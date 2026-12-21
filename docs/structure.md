# 目录结构与分包规范

本规范是基于本脚手架的项目的统一目录约定。新增、迁移分包或调整代码目录前先读本文；`AGENTS.md` 中的约束与本文一致。

## 1. 顶层目录

```text
├── App.uvue / main.uts / manifest.json / index.html / theme.json / uni.scss
├── pages.config.json        # pages.json 的源配置（globalStyle / tabBar / easycom），pages.json 由生成器产出
├── pages/                   # 主包：tabBar 页、登录页及启动必需页面
├── packages/                # 业务分包：packages/业务域/
├── api/                     # 根公共接口：request.ts（请求封装）、file-transfer.ts（上传传输）、按业务模块的接口文件
├── services/                # 根公共业务规则、模型转换（主包与分包或多个分包共用）
├── composables/             # 根公共组合式流程（有实际复用时才建立）
├── components/              # 根公共组件：app-layout/、widget/（通用小部件）、业务域/
├── store/                   # Pinia：index.ts 注册插件，modules/ 按领域存放 store
├── router/                  # 路由鉴权：config.ts、interceptor.ts、url.ts
├── utils/                   # 与业务无关的工具：env、storage、logger
├── types/                   # 手写声明与生成声明（auto-imports / uni-pages 由工具生成）
├── assets/  static/         # 构建处理的资源 / 原样拷贝的资源
├── uni_modules/             # 第三方插件（不改其源码）
├── env/  build/  tests/  docs/
```

不提前创建无用途目录：`composables/`、`components/widget/`、分包内的 `api/`、`services/` 等在出现第一个实际文件时再建立。

## 2. 分包命名和页面入口

- 主包使用 `pages/`，只保留登录、tabBar 页及启动必需页面。主包页面按功能目录组织，如 `pages/auth/login.uvue`、`pages/me/me.uvue`。
- 业务分包使用 `packages/业务域/`，按业务域而非按页面划分，不在分包内再嵌套 `pages/`。
- 分包内按功能建目录，页面入口为 `功能/index.uvue`，路由为 `/packages/业务域/功能/index`。

```text
packages/order/
├── api/                # 分包专属接口（复用根 api/request.ts）
│   └── order.ts
├── services/           # 分包专属业务转换、规则
│   └── order.ts
├── composables/        # 包内复用的页面流程（有实际复用时才建立）
├── components/         # 包内跨不同功能目录复用的组件
├── list/
│   ├── index.uvue
│   └── controls/       # 仅 list 功能（含其子页面）使用的组件
└── detail/
    ├── index.uvue
    └── controls/
```

本仓库的 `packages/demo/`（ui、paging）是这一结构的最小示例；`pnpm run init` 的 base 模板会移除它。

## 3. 文件归属

| 文件职责或使用范围 | 位置及约束 |
| --- | --- |
| 分包专属接口 | `packages/业务域/api/`；只声明接口、参数与响应类型，复用根 `api/request.ts`，不另建请求封装 |
| 分包专属业务转换、模型和规则 | 包内 `services/`；不混入模板代码或请求传输 |
| 包内复用的加载、刷新、并发等页面流程 | 包内 `composables/`；仅在有实际复用或复杂流程时抽取 |
| 同一功能目录内页面及子页面共用的组件 | 该功能的 `controls/`；不因被多个页面引用就上提 |
| 分包内跨不同功能目录共用的组件 | 最近公共业务层的 `components/`；不因包内共享就提升到根目录 |
| 主包与分包、或多个分包共同使用的接口和规则 | 根 `api/`、`services/`、`composables/`；以实际依赖为依据 |
| 跨页面、跨业务复用的通用小部件 | 根 `components/widget/`，标签 `<fc-*>`（easycom：`^fc-(.*)$` → `components/widget/$1.uvue`） |
| 根公共业务组件 | 根 `components/业务域/`，只收纳实际多处复用的组件 |
| 仅服务一个组件的解析、映射、配置 | 与组件同目录；widget 控件的配套脚本放 `components/widget/scripts/同名.ts`，不散落到根 `services/` |

- 接口按业务模块组织：同一业务模块只建一个 API 文件（如 `api/auth.ts` 同时包含接口、类型和响应校验），不按页面或子功能拆分；`services/` 同理，同一模块的业务逻辑放一个文件，用注释分段。
- 目录已表达业务域或用途时，文件名省略重复前缀，如 `components/app-layout/layout.uvue`、`detail/controls/filter.uvue`。
- 文件名与模板标签统一小写连字符（kebab-case）；显式导入的组件变量保持 PascalCase。

## 4. 依赖边界

- 主包不得导入分包文件；分包之间不得互相导入。分包可以依赖根公共实现及本包文件。
- 主包与分包共同使用的代码留在根公共目录，不能为了让代码"跟包走"破坏主包依赖边界。
- 本包内部优先使用相对路径，公共依赖使用 `@/`。包内组件显式导入，不扩大根 `fc-*` 映射去扫描分包。
- 有真实复用需求时才提升文件归属；不复制同一业务逻辑到多个包，不建立假设性的通用层。

## 5. 鉴权默认值

`router/config.ts` 采用"默认需要登录"：只有 `PUBLIC_PAGES` 列出的页面免登录，新增页面无需登记即受保护；无法解析的跳转地址（含相对路径）按需要登录处理。

## 6. 页面注册和迁移验收

1. 新增业务分包时，在 `build/scripts/page-options.mjs` 的 `subPackages` 登记 `packages/业务域`。从主包页面高频进入的分包，在 `pages.config.json` 的 `preloadRule` 中登记预下载（示例：首页预下载 `packages/demo`）；删除分包时同步移除对应规则（`init` 生成 base 项目时自动清理）。
2. 页面扫描排除 `api/`、`services/`、`composables/`、`components/`、`controls/`、`views/`；这些目录中的 `.uvue` 不会注册为页面。`build/scripts/init-project.mjs` 生成初始 `pages.json` 时使用同一规则。
3. 修改 `pages.config.json` 后用 `pnpm generate` 更新 `pages.json` 与路由类型，不手改生成文件。
4. 移动页面时同步更新跳转、`router/config.ts`（`LOGIN_PAGE`、`TABBAR_PAGES`、`PUBLIC_PAGES`）、测试、文档和构建脚本引用；删除已无用途的旧文件，不保留双入口。
5. 运行 `pnpm check:routes`、`pnpm lint`、`pnpm type-check`、`pnpm test`；微信构建后用 `check-artifact` 确认 `app.json` 分包 root 和页面路径正确。
6. 分别记录微信、H5、Android、iOS、鸿蒙的构建与运行结果，不以目录调整或编译通过代替设备验收。
