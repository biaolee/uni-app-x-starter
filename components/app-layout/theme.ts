// 不从包入口 '@wot-ui/x' 导入：入口会再导出全部 .vue 组件，vue-tsc 随之检查组件源码，
// 而 2.5.1 的 wd-upload 在 Vue 3.5 的 computed 重载下存在类型错误。业务侧同理按子路径导入。
import { defineTheme } from '@wot-ui/x/styles/theme-config'

/**
 * Wot UI X 品牌主题（由 app-layout 的 wd-config-provider 注入）。
 * 品牌色与 theme.json 的 tabSelectedColor、assets/styles/variables.scss 的 $brand-primary 保持一致；
 * surface（单元格、导航栏等容器底色）与 theme.json 的 navBackgroundColor、theme.scss 的 --app-card-bg 保持一致。
 * 更换配色时几处同步修改。主题值必须是具体颜色，不能写 var(...) 或 Sass 变量。
 */
export const appThemeConfig = defineTheme({
  light: {
    colors: {
      brand: '#1989fa',
      brandActive: '#1677d9',
      surface: '#ffffff'
    }
  },
  dark: {
    colors: {
      brand: '#4da8ff',
      brandActive: '#3a8fe0',
      // Wot 默认深色容器为纯黑，与脚手架深色卡片 / 原生导航栏不一致
      surface: '#1e2023'
    }
  }
})
