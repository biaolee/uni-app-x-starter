# components

根 `components/` 只放已有多个实际使用处的复用组件。页面专属组件放对应功能目录的 `controls/`（不注册为页面）；分包内复用的组件放分包自己的 `components/`。完整归属规则见 `docs/structure.md`。

```
components/
├── app-layout/
│   └── layout.uvue      # <app-layout>，pages.config.json 显式映射
└── widget/              # 通用小部件（出现第一个控件时建立）
    ├── example-panel.uvue   # <fc-example-panel>
    └── scripts/             # 控件配套的类型、解析、映射：scripts/example-panel.ts
```

规则：

1. 目录表达业务域或用途，文件名省略重复前缀（`app-layout/layout.uvue`）；文件名与模板标签统一小写连字符。
2. 通用小部件放 `widget/`，标签加 `fc-` 前缀，经 `pages.config.json` 的 `"^fc-(.*)$": "@/components/widget/$1.uvue"` 自动导入，无需逐项注册或手写 import。业务专属组件放对应业务目录，不全部归入 widget。
3. `components` 下的组件只在本工程生效；可跨项目复用的插件型组件放 `uni_modules`。
4. 组件内部使用 Wot UI X 时直接写 `<wd-*>`，同样无需 import；脚本 API 与类型按 `@wot-ui/x` 子路径导入。
