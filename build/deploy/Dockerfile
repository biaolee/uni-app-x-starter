# ============================================================================
# uni-app x H5 镜像构建模板（多阶段：pnpm 构建 -> nginx 托管）
# 构建（在工程根目录执行，构建上下文为工程根）：
#   docker build -f build/deploy/Dockerfile -t uni-app-x-h5:latest .
#   （可选测试环境产物）docker build --build-arg BUILD_MODE=test -f build/deploy/Dockerfile -t uni-app-x-h5:test .
# 运行（API_UPSTREAM 为 /proxy-api 反向代理的后端地址，可带基础路径、末尾不加 /）：
#   docker run -d -p 8080:80 -e API_UPSTREAM=https://api.acme.cn --name uni-app-x-h5 uni-app-x-h5:latest
# 说明：仅当构建时 VITE_H5_USE_PROXY=true，前端才经 /proxy-api 走本 nginx；否则直连 VITE_SERVER_BASEURL。
#       后端主机名在请求时用容器自身 DNS 解析，后端暂不可达不会阻止 nginx 启动。
# ============================================================================

# ---------- 阶段 1：构建 H5 产物 ----------
FROM node:24.19.0-alpine AS builder

# 启用 pnpm（版本与 packageManager / lockfile 保持一致）
RUN corepack enable && corepack prepare pnpm@12.6.0 --activate

WORKDIR /app

# 先拷贝依赖清单，充分利用 Docker 层缓存（补丁路径须与 pnpm-workspace.yaml 登记一致）
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY build/patches ./build/patches
RUN pnpm install --frozen-lockfile

# 拷贝源码并构建（BUILD_MODE=production | test）
ARG BUILD_MODE=production
COPY . .
RUN if [ "$BUILD_MODE" = "test" ]; then pnpm build:h5:test; else pnpm release:h5; fi

# ---------- 阶段 2：nginx 托管静态产物 ----------
FROM nginx:1.27-alpine AS runtime

# 官方镜像启动时对 templates/*.template 做 envsubst（只替换已定义的环境变量，nginx 自身的 $host 等不受影响）
ENV API_UPSTREAM=http://backend:8080 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY build/deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=builder /app/dist/build/h5 /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
