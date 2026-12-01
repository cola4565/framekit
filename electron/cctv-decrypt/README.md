# 央视 H5E 解密器

本目录是 [cctv-h5e-decrypt](https://github.com/xiaoxi-ij478/cctv-h5e-decrypt) 的固定副本，
用于解密央视网高清档使用的 H5 加密（h5e）HLS 分片。

上游版本：1.1.1（提交时仓库 HEAD），许可：MIT，见同目录 `LICENSE`。

对上游代码的改动：

- 去掉 `js-crc` 依赖，改用本地 `crc32.ts` 实现 CRC-32/MPEG-2。
- 删除 Worker 的浏览器分支与未使用代码，改为 `node:worker_threads` 入口。
- 保持解密算法与 NAL 拆分逻辑与上游一致。
- 修复 TS 重封装时新建适配字段却未同步包头标志的问题，避免填充字节被 ffmpeg 当成 H.264 画面数据。

`scripts/build-cctv-worker.mjs` 会把 `worker.ts` 单独打包为
`out/main/cctvDecryptWorker.js`，打包时复制到 `resources/cctvDecryptWorker.js`。
