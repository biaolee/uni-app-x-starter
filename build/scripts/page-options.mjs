/**
 * 约定式路由扫描配置（vite 插件、pnpm generate 与初始化脚本共用）。
 * 主包 pages/；业务分包 packages/业务域，新增分包在 subPackages 登记。
 * 辅助目录（api/services/composables/components/controls/views）中的 .uvue 不注册为页面。
 */
export const uniPageOptions = {
  dir: 'pages',
  subPackages: ['packages/demo'],
  outDir: '.',
  homePage: 'pages/index/index',
  exclude: ['**/components/**/*.*', '**/controls/**/*.*', '**/views/**/*.*', '**/api/**/*.*', '**/services/**/*.*', '**/composables/**/*.*'],
  dts: 'types/uni-pages.d.ts'
}
