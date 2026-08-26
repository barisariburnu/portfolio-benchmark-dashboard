// Runtime-only Prisma configuration. Keep this dependency-free so the slim
// production image can deploy committed migrations without shipping the full
// build toolchain or resolving @prisma/config from a global installation.
const runtimeConfig = {
  datasource: {
    url: process.env.DATABASE_URL,
  },
}

export default runtimeConfig
