import type { AutoUpdateStatus } from './types'

export interface AutoUpdateProbe {
  packaged: boolean
  platform: string
  execPath: string
  registeredInstallDirs: readonly string[]
  hasUninstaller: boolean
  portable: boolean
}

/**
 * 统一目录比较格式。
 *
 * Windows 文件系统大小写不敏感，安装器写入注册表的路径可能带尾部分隔符，
 * 也可能使用正斜杠。这里只做字符串层面的规范化，便于在渲染层/测试中复用。
 */
export function normalizeInstallDir(path: string): string {
  return path
    .trim()
    .replace(/\//g, '\\')
    .replace(/\\+$/, '')
    .toLowerCase()
}

export function sameInstallDir(left: string, right: string): boolean {
  if (!left || !right) return false
  return normalizeInstallDir(left) === normalizeInstallDir(right)
}

function dirnameWindows(path: string): string {
  const normalized = path.trim().replace(/\//g, '\\')
  const index = normalized.lastIndexOf('\\')
  if (index < 0) return ''
  if (index === 2 && /^[A-Za-z]:/.test(normalized)) return normalized.slice(0, 3)
  return normalized.slice(0, index)
}

/**
 * 判断当前进程是否允许应用内自动更新。
 *
 * 行业通行规则是“谁安装、谁更新”：安装器负责记录安装位置，
 * 更新器只允许替换同一个位置。解压包和便携版没有这个登记，
 * 直接调用 NSIS 更新器会被当成首次安装，装到默认目录。
 */
export function resolveAutoUpdateStatus(probe: AutoUpdateProbe): AutoUpdateStatus {
  if (!probe.packaged) return 'development'
  if (probe.platform !== 'win32') return 'unsupported'
  if (probe.portable) return 'portable'

  const execDir = dirnameWindows(probe.execPath)
  if (probe.registeredInstallDirs.some((dir) => sameInstallDir(dir, execDir))) {
    return 'installed'
  }

  // 旁边没有卸载器：典型的 win-unpacked / 解压目录。
  // 即使机器上另有安装版登记，也不要把当前解压目录误判成“复制目录”。
  if (!probe.hasUninstaller) return 'portable'

  return 'unregistered'
}
