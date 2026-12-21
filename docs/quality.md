# 质量与交付

基准日期：2026-12-21。当前锁定 Node 24.19.x、pnpm 12.6.0、DCloud 5030920261208003（5.39）、Vue 3.5.13、Wot UI X 2.5.1（npm，精确版本）。锁文件与 build/patches 是交付的一部分。升级任一编译器、Vue 或组件库依赖时重新验证页面生成、编译类型兼容和 Web 运行。

## 本次验证结果

2026-12-21 在 Windows 工作区（DCloud 5.39、Wot UI X 2.5.1）完成以下检查：

- 冻结安装、doctor、路由一致性、ESLint、vue-tsc（业务代码与 Node 侧两份配置）通过。
- 22 个测试文件、150 项测试通过，包含实际 UTS 编译器回归及生成 base 项目的类型检查和全部继承测试。
- nginx 模板经 nginx 1.27.5 `nginx -t` 与实际托管 H5 产物验证：入口不缓存、`/assets/` 强缓存且缺失返回 404、安全响应头在 200/4xx/502 上均存在，5 个页面无 CSP 违规；无头 Chromium 验证旧分块 404 时刷新一次即加载成功，持续 404 时只刷新一次不循环。Docker 镜像构建未在本机执行。
- Web 测试/生产构建、微信小程序生产构建通过；日志门禁未发现编译错误，生产产物检查未发现演示 token 生成代码。微信产物按页面引用 `node-modules/@wot-ui/x` 组件，总体积约 1.3 MB。
- 无头 Chromium 冒烟覆盖 5 个页面、Wot 输入框/开关、tabBar、演示登录和刷新持久化，报告 errors 为空；另以浅色/深色两种系统主题截图人工核对组件样式与主题切换。报告与截图位于 test-results/web-smoke；构建日志位于 test-results/builds。

Web 与微信构建日志、`dev:h5` 开发服务器及浏览器控制台均无告警（2026-12-21 消除 z-paging-x 的 UTS 类型告警、uni-pages 解析告警、Sass `@import` 弃用告警与 favicon 404，见 README「UTS 类型检查」）。Web 端按官方默认走 VDOM（未创建 `.vapor`），Wot UI X 以 Vapor 为设计目标，H5 端表现以本次冒烟为准。本机未配置 HBuilderX CLI，Android/iOS/鸿蒙编译与真机测试未执行；微信开发者工具及真机也未验收。当前生产 API 为模板示例值，check:release web 会按预期拒绝发布，业务项目须替换真实配置。

## 性能基线

2026-12-21 在 DCloud 5.39、Wot UI X 2.5.1 下测得（升级组件库、编译器或新增依赖后对照，增长明显时先查原因）：

| 指标 | 基线 | 说明 |
| --- | --- | --- |
| H5 首页冷启动 | 18 个请求，JS/CSS 解压后约 1.0 MB | 生产构建，本机无网络延迟时首次内容绘制约 200–280 ms |
| H5 运行时 chunk（`index-*.js`） | 约 295 KB（gzip 约 104 KB） | Vue + uni H5 框架 |
| H5 布局 chunk（`layout-*.js`） | 约 548 KB（gzip 约 87 KB） | 主要是 Wot UI X 生成的全量主题解析器，所有 `wd-*` 组件经 `use-global-config` 依赖，项目侧无法裁剪 |
| 微信小程序主包 | 约 1.1 MB / 2 MB 上限 | `common/vendor.js` 约 615 KB；业务页面必须放分包 |
| 微信小程序演示分包 | 约 117 KB | `packages/demo`，首页经 `preloadRule` 预下载 |

H5 启动分两段提示：JS 下载与框架启动阶段由 `index.html` 的 `.app-boot` 占位（纯 CSS，框架外壳挂载后自动隐藏，启动前底色跟随系统深浅色）；页面代码按需加载阶段由 uni 内置 `.uni-async-loading` 接手，两者位置一致。

测量方法：`pnpm build:h5` 后查看 `dist/build/h5/assets` 各文件大小（`gzip -c 文件 | wc -c` 得传输体积）；`pnpm build:mp-weixin` 后用 `du -sk dist/build/mp-weixin` 减去分包目录得主包体积，上传前以微信开发者工具的代码质量面板为准。

## 本地检查

```bash
pnpm install --frozen-lockfile
pnpm run doctor
pnpm generate
pnpm check:routes
pnpm lint
pnpm type-check
pnpm test
pnpm build:h5:test
pnpm exec playwright install chromium
pnpm smoke:web
pnpm build:h5
pnpm build:mp-weixin
```

构建依次执行，避免多个生成器同时写 pages.json。Web 默认使用项目 CLI；HBuilderX Web 内置编译链与项目补丁不同，不能仅凭 IDE 构建退出码判定兼容。`check-build.mjs` 检查日志中的编译错误并保留 test-results/builds 日志；第三方 Sass/UTS 警告需结合对应平台运行验收。浏览器 runner 使用无头 Chromium，默认启动本地静态服务，也接受 SMOKE_BASE_URL 指向正在运行的测试环境；脚手架 demo profile 覆盖所有页面、输入/开关、tabBar、demo 登录、刷新持久化和 console/page/network 错误。base profile 校验页面、登录壳和 tabBar，正式后端集成由业务项目补充。

## 发布与 CI

`pnpm check:release web` 校验 production 正式鉴权、HTTPS API、上传配置；Web 不要求微信 AppID。`mp-weixin` 额外要求自己的微信 AppID，`app-android/app-ios/app-harmony` 额外要求 DCloud AppID。示例域名和示例 ID 必须替换，失败是正常的模板防误发布行为。`pnpm release:h5`、`pnpm release:mp-weixin` 再执行构建及产物检查，不执行部署。

默认 GitHub workflow 是质量编译与 demo 测试，并非生产发布；生产检查依赖业务实际配置，在发布脚本中强制执行。产物必须包含注册页面/tabBar，不能残留演示 token。浏览器报告与截图保存到 test-results/web-smoke，失败时上传 CI artifact。

原生 CI 默认关闭。启用需设置仓库变量 ENABLE_NATIVE_CI=true 和 HBUILDERX_CLI_PATH，为每个目标准备带 self-hosted、hbuilderx-5.39、对应 app-* 标签的独立 runner；iOS 使用具备 Apple SDK 的 macOS runner，鸿蒙配置官方 SDK。原生编译不代表签名、上架或真机通过：登录、回跳、持久化、主题、分页与三类上传均需目标设备验证。

## 运行约定

共享响应码集中在 api/request.ts 的 unwrapResponse。403 表示权限不足，401/40001/40002 表示会话过期。会话 revision 隔离旧登录/profile/401 响应，失效登录 Promise 拒绝，调用方负责提示。没有 refresh-token、RBAC 或租户框架。

router/url.ts 从生成的注册页面验证登录回跳，保留内部 URL 原始 query；外部/未知/非法目标回首页，tabBar query 不传给 switchTab。新增页面后执行 generate/check:routes。

storage 记录按应用、环境和 v1 隔离。损坏、不兼容或旧的无命名空间数据不会恢复，不做隐式迁移；Pinia 与公共 storage 共用适配器。存储失败不阻断业务。

日志默认本地，可显式配置 adapter。递归敏感键、异常文本、URL query/用户信息脱敏；请求不上传凭证或业务 body。日志失败不阻断请求；外部上报、采样与数据留存策略由业务项目配置。
