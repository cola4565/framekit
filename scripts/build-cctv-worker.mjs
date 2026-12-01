import { build } from 'esbuild'
import { resolve } from 'node:path'

/**
 * 央视 H5E 解密器必须作为独立 Worker 文件加载。
 *
 * 不能把它并进主进程入口，否则 Rolldown 会抽出共享 chunk，
 * 打包后 Worker 在 resources 目录里找不到主进程的 index.js。
 * 这里用 esbuild 单独打成一个自包含的 CommonJS 文件。
 */
await build({
  entryPoints: [resolve('electron/cctv-decrypt/worker.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: resolve('out/main/cctvDecryptWorker.js'),
  logLevel: 'warning'
})
