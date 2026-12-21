/**
 * H5 同源代理前缀（VITE_H5_USE_PROXY=true 时使用）。
 * 开发由 vite.config.ts、生产由 build/deploy/nginx.conf.template 转发并剥离该前缀，
 * 后端收到的路径与直连 VITE_SERVER_BASEURL 时一致。
 * 不能与工程根目录同名（根目录 api/ 是源码，vite 开发服务器以 /api/... 提供模块）。
 */
export const H5_PROXY_PREFIX = '/proxy-api'
