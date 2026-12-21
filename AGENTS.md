# 项目执行约束

完整规范见 `docs/structure.md`（目录与分包）和 `docs/quality.md`（检查与交付）。以下为必须遵守的要点。

## 目录与分包

- 主包 `pages/` 只放登录、tabBar 及启动必需页面；业务分包使用 `packages/业务域/`，页面入口为 `功能/index.uvue`，不在分包内嵌套 `pages/`。
- 新增分包在 `build/scripts/page-options.mjs` 的 `subPackages` 登记；`api/`、`services/`、`composables/`、`components/`、`controls/`、`views/` 不注册为页面。
- 分包专属接口放包内 `api/`（复用根 `api/request.ts`），业务转换放包内 `services/`；同一功能目录内共享的组件放该功能的 `controls/`，跨功能目录实际复用才提升到最近公共层的 `components/`。
- 主包不得导入分包代码，分包之间不得互相导入；主包与分包共用的代码留在根 `api/`、`services/`、`composables/`、`components/`。
- 同一业务模块只建一个 API 文件和一个 services 文件，用注释分段，不按页面或子功能拆分。
- 不提前创建无用途目录，不建立假设性的通用层。

## 组件

- 通用小部件放 `components/widget/`，文件名小写连字符，标签加 `fc-` 前缀（`widget/example-panel.uvue` → `<fc-example-panel>`），经 easycom 自动导入，不手写 import；配套脚本放 `components/widget/scripts/`。
- 模板标签统一小写连字符；显式导入的组件变量保持 PascalCase。
- 不修改 `uni_modules` 第三方源码。

## 鉴权与路由

- `router/config.ts` 默认需要登录，免登录页面登记在 `PUBLIC_PAGES`；业务页面不重复做登录判断。
- 移动页面时同步更新跳转、`router/config.ts`、测试与文档，修改源配置后用 `pnpm generate` 重新生成 `pages.json`，不手改生成文件。

## 验收

提交前运行 `pnpm check:routes`、`pnpm lint`、`pnpm type-check`、`pnpm test`。分别报告各端编译与运行结果，未执行项如实标注，不以编译成功代替设备验收。
