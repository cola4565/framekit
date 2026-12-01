/**
 * 央视高清档使用 H5 加密（h5e），分片容器是标准 TS，但 H.264 负载被改写。
 * 直接合并会得到花屏视频，必须在写入磁盘前逐片解密。
 */
export function isCctvH5eStream(url: string, pageUrl: string): boolean {
  try {
    const hostname = new URL(pageUrl).hostname.toLowerCase()
    if (hostname !== 'cctv.com' && !hostname.endsWith('.cctv.com')) return false
    return /\/h5e\//i.test(new URL(url).pathname)
  } catch {
    return false
  }
}
