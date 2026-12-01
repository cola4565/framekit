import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { TextDecoder } from 'node:util'
import { resolveAutoUpdateStatus } from '../src/shared/install-context'
import type { AutoUpdateStatus } from '../src/shared/types'

/**
 * 与 package.json 的 build.appId 保持一致。
 * electron-builder 用它计算 NSIS 的安装登记键。
 */
export const FRAMEKIT_APP_ID = 'com.framekit.desktop'

const ELECTRON_BUILDER_NS_UUID = '50e065bc-3134-11e6-9bab-38c9862bdaf3'
const UNINSTALLER_NAME = 'Uninstall FrameKit.exe'
const INSTALL_REGISTRY_VALUE = 'InstallLocation'
const REGISTRY_ROOTS = [
  'HKCU\\Software',
  'HKLM\\Software',
  'HKCU\\Software\\WOW6432Node',
  'HKLM\\Software\\WOW6432Node'
] as const

interface RegistryValueResult {
  failed: boolean
  value: string | null
}

let cachedWindowsCodePage: number | null = null
let cachedAutoUpdateStatus: {
  packaged: boolean
  status: AutoUpdateStatus
  at: number
} | null = null

/**
 * 复刻 electron-builder 的 UUID v5 计算方式。
 *
 * NSIS 安装信息写在 `Software\\<GUID>`，卸载信息写在
 * `Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\<GUID>`。
 * 这里只需要安装信息里的 InstallLocation。
 */
export function createAppGuid(appId: string = FRAMEKIT_APP_ID): string {
  const namespace = Buffer.from(ELECTRON_BUILDER_NS_UUID.replace(/-/g, ''), 'hex')
  const hash = createHash('sha1').update(namespace).update(appId).digest()
  const bytes = Buffer.from(hash.subarray(0, 16))
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function regExePath(): string {
  const systemRoot = process.env.SystemRoot || process.env.windir
  return systemRoot ? join(systemRoot, 'System32', 'reg.exe') : 'reg.exe'
}

/**
 * 执行 reg.exe 并返回原始字节。
 *
 * 不用 `encoding: 'utf8'`：reg.exe 按系统 ANSI 代码页输出，中文路径
 * 在 UTF-8 解码下会变成乱码。返回 Buffer 后再按 ACP 解码。
 */
function execReg(args: string[]): Buffer | null {
  try {
    return execFileSync(regExePath(), args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000
    })
  } catch (error) {
    // reg.exe 对“键或值不存在”返回 1，这属于正常结果，不是探测失败。
    const status = (error as { status?: number | null }).status
    return status === 1 ? Buffer.alloc(0) : null
  }
}

function readCodePage(): number {
  if (cachedWindowsCodePage !== null) return cachedWindowsCodePage
  const output = execReg([
    'query',
    'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage',
    '/v',
    'ACP'
  ])
  const text = output?.toString('latin1') ?? ''
  const match = /\bACP\s+REG_SZ\s+(\d+)/i.exec(text)
  cachedWindowsCodePage = match ? Number(match[1]) : 65001
  return cachedWindowsCodePage
}

function codePageDecoderLabel(codePage: number): string {
  switch (codePage) {
    case 932:
      return 'shift_jis'
    case 936:
      return 'gbk'
    case 949:
      return 'euc-kr'
    case 950:
      return 'big5'
    case 65001:
      return 'utf-8'
    case 1250:
      return 'windows-1250'
    case 1251:
      return 'windows-1251'
    default:
      return 'windows-1252'
  }
}

export function decodeWindowsOutput(buffer: Buffer, codePage: number = readCodePage()): string {
  try {
    return new TextDecoder(codePageDecoderLabel(codePage)).decode(buffer)
  } catch {
    return buffer.toString('utf8')
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 从 `reg query ... /v InstallLocation` 的文本里取出 REG_SZ 值。
 */
export function parseRegSzValue(output: string, valueName: string): string | null {
  const pattern = new RegExp(
    `^\\s*${escapeRegExp(valueName)}\\s+REG_SZ\\s*(.*)$`,
    'im'
  )
  const match = pattern.exec(output)
  const value = match?.[1]?.trim() ?? ''
  return value || null
}

function readInstallLocation(key: string): RegistryValueResult {
  const output = execReg(['query', key, '/v', INSTALL_REGISTRY_VALUE])
  if (output === null) return { failed: true, value: null }
  if (output.length === 0) return { failed: false, value: null }
  const text = decodeWindowsOutput(output)
  return { failed: false, value: parseRegSzValue(text, INSTALL_REGISTRY_VALUE) }
}

/**
 * 读取 NSIS 注册表里登记的安装目录。
 *
 * HKCU 是当前用户安装，HKLM 是全用户安装；WOW6432Node 兼容 32 位安装。
 * 只要有一个查询成功，就说明注册表探测本身可用。
 */
export function readRegisteredInstallDirs(
  appId: string = FRAMEKIT_APP_ID
): { dirs: string[]; failed: boolean } {
  const guid = createAppGuid(appId)
  const dirs: string[] = []
  let queried = false
  let failed = false

  for (const root of REGISTRY_ROOTS) {
    const result = readInstallLocation(`${root}\\${guid}`)
    if (result.failed) {
      failed = true
      continue
    }
    queried = true
    if (result.value) dirs.push(result.value)
  }

  return { dirs, failed: failed && !queried }
}

function canonicalDir(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    return resolve(path)
  }
}

/**
 * 当前副本的自动更新资格。
 *
 * `app.isPackaged` 只能说明“不是开发模式”，不能说明“是安装版”；
 * win-unpacked 同样是 packaged。必须再核对 NSIS 登记的 InstallLocation。
 */
export function detectAutoUpdateStatus(packaged: boolean): AutoUpdateStatus {
  const now = Date.now()
  if (
    cachedAutoUpdateStatus &&
    cachedAutoUpdateStatus.packaged === packaged &&
    now - cachedAutoUpdateStatus.at < 10_000
  ) {
    return cachedAutoUpdateStatus.status
  }

  const status = detectAutoUpdateStatusUncached(packaged)
  cachedAutoUpdateStatus = { packaged, status, at: now }
  return status
}

export function resetAutoUpdateStatusCache(): void {
  cachedAutoUpdateStatus = null
}

function detectAutoUpdateStatusUncached(packaged: boolean): AutoUpdateStatus {
  if (!packaged) return 'development'
  if (process.platform !== 'win32') return 'unsupported'

  const portable = Boolean(
    process.env.PORTABLE_EXECUTABLE_DIR || process.env.PORTABLE_EXECUTABLE_FILE
  )
  const execDir = canonicalDir(dirname(process.execPath))
  const hasUninstaller = existsSync(join(execDir, UNINSTALLER_NAME))
  const registry = readRegisteredInstallDirs()

  if (registry.failed) {
    // 注册表完全读不到时，有卸载器说明可能是安装版但无法确认；
    // 没有卸载器则按解压目录处理，避免误触发 NSIS 安装。
    return hasUninstaller ? 'unverified' : 'portable'
  }

  return resolveAutoUpdateStatus({
    packaged,
    platform: process.platform,
    execPath: join(execDir, basename(process.execPath)),
    registeredInstallDirs: registry.dirs.map(canonicalDir),
    hasUninstaller,
    portable
  })
}
