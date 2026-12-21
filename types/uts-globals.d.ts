// uni-app x 全局类型（UniElement、UniResizeObserver、RefresherEvent、UniTouchEvent 等）与 UTSJSONObject。
// HBuilderX 编译时由内置 env.d.ts 注入；纯 CLI 下 uts2js 对 lang="uts" 代码做 Web 类型检查时读取工程根
// tsconfig.json，缺少这些声明会对 uni_modules（如 z-paging-x）报 “Cannot find name”。
// 只引入 native 全局类型与 UTSJSONObject：UTS common 全量声明会改写 Array/Date/console 等内置类型，与 vue-tsc 冲突。
// @dcloudio/uni-app-x 版本须与 @dcloudio/uni-uts-v1 依赖的版本一致，升级编译器时同步。
/// <reference types="@dcloudio/uni-app-x/types/native/global" />
/// <reference path="../node_modules/@dcloudio/uni-uts-v1/lib/uts/types/uts/common/UTSJSONObject.d.ts" />

// uni-app x 的 DOMRect 声明缺少 toJSON，与 lib.dom 的同名类型不兼容，
// 会让 getBoundingClientRectAsync().then((rect: DOMRect) => ...) 报参数类型不匹配。
// Web 端运行时返回的是浏览器原生 DOMRect（带 toJSON），按实际行为补齐。
declare module '@dcloudio/uni-app-x/types/native/DOMRect' {
  interface DOMRect {
    toJSON: () => any
  }
}

export {}
