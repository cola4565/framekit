export type ResourceKind = 'image' | 'video' | 'audio' | 'other'

export type DiscoverySource =
  | 'html'
  | 'css'
  | 'meta'
  | 'jsonld'
  | 'script'
  | 'network'
  | 'direct'

export interface MediaResource {
  id: string
  url: string
  kind: ResourceKind
  source: DiscoverySource
  pageUrl: string
  filename: string
  extension: string
  mime?: string
  size?: number
  width?: number
  height?: number
  duration?: number
  poster?: string
  label?: string
  discoveryLabel: string
  isStream: boolean
  audioUrl?: string
  audioMime?: string
  qualityId?: number
  qualityLabel?: string
  codec?: string
  mergeAudio?: boolean
  groupId?: string
}

export interface ParseStats {
  images: number
  videos: number
  audios: number
  others: number
  total: number
  knownBytes: number
}

export interface ParseResult {
  pageUrl: string
  finalUrl: string
  title: string
  description?: string
  siteName?: string
  favicon?: string
  mode: 'quick' | 'deep'
  resources: MediaResource[]
  stats: ParseStats
  warnings: string[]
  elapsedMs: number
}

export interface ParseProgress {
  stage: 'fetch' | 'parse' | 'browser' | 'network' | 'merge' | 'done'
  message: string
  percent: number
}

export interface ParseOptions {
  deep: boolean
}

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'done'
  | 'error'
  | 'canceled'

export interface DownloadRequest {
  id: string
  url: string
  filename: string
  kind: ResourceKind
  pageUrl: string
  audioUrl?: string
  audioMime?: string
  isStream?: boolean
  cookie?: string
}

export interface DownloadProgress {
  id: string
  url: string
  filename: string
  kind: ResourceKind
  status: DownloadStatus
  received: number
  total?: number
  /** HLS 等流式任务按分片进度计算的百分比；普通下载不设置。 */
  percent?: number
  speed: number
  error?: string
  filePath?: string
  destination: string
  startedAt?: number
  finishedAt?: number
  message?: string
  phase?: 'download' | 'merge'
  fileMissing?: boolean
}

export interface StartDownloadsResult {
  queued: number
  destination: string
}

/**
 * 自动更新资格。
 *
 * 只有安装器（Windows NSIS）登记在注册表 InstallLocation 中的副本
 * 才能走应用内静默更新；解压目录、便携版和复制出来的目录一律只能
 * 下载安装包，避免安装器按默认路径再装一份。
 */
export type AutoUpdateStatus =
  | 'installed'
  | 'portable'
  | 'unregistered'
  | 'unverified'
  | 'development'
  | 'unsupported'

export interface UpdateCheckResult {
  currentVersion: string
  latestVersion: string
  releaseTag: string
  releaseName: string
  releaseNotes: string
  releaseUrl: string
  publishedAt: string
  hasUpdate: boolean
  downloadUrl: string | null
  downloadName: string | null
  canAutoUpdate?: boolean
  /** 当前副本的自动更新资格，用于界面给出准确的手动安装提示。 */
  autoUpdateStatus?: AutoUpdateStatus
  /** 更新信息来自哪个通道：api / web / feed，便于排查限流问题。 */
  source?: 'api' | 'web' | 'feed'
}

export interface UpdateSettings {
  source: 'github' | 'custom'
  feedUrl: string
  mirror: string
  proxy: string
}

export interface UpdateDownloadState {
  phase: 'downloading' | 'downloaded' | 'error'
  percent: number
  transferred: number
  total: number
  bytesPerSecond: number
  message?: string
}

export type WindowCloseAction = 'minimize' | 'quit'

export interface FramekitApi {
  platform: NodeJS.Platform
  getAppVersion: () => Promise<string>
  respondToClose?: (action: WindowCloseAction) => Promise<boolean>
  onCloseRequest?: (callback: () => void) => () => void
  checkForUpdates: () => Promise<UpdateCheckResult>
  getUpdateSettings?: () => Promise<UpdateSettings>
  saveUpdateSettings?: (settings: Partial<UpdateSettings>) => Promise<UpdateSettings>
  downloadUpdate?: () => Promise<void>
  installUpdate?: () => Promise<void>
  onUpdateProgress?: (callback: (state: UpdateDownloadState) => void) => () => void
  getBilibiliAuthStatus: () => Promise<boolean>
  loginBilibili: () => Promise<boolean>
  getAigeiAuthStatus: () => Promise<boolean>
  loginAigei: () => Promise<boolean>
  getDouyinAuthStatus: () => Promise<boolean>
  loginDouyin: () => Promise<boolean>
  getWeiboAuthStatus?: () => Promise<boolean>
  loginWeibo?: () => Promise<boolean>
  parsePage: (url: string, options: ParseOptions) => Promise<ParseResult>
  onParseProgress: (callback: (progress: ParseProgress) => void) => () => void
  chooseDirectory: () => Promise<string | null>
  startDownloads: (
    requests: DownloadRequest[],
    destination: string
  ) => Promise<StartDownloadsResult>
  cancelDownload: (id: string) => Promise<void>
  removeDownload: (id: string) => Promise<{ removed: boolean; deletedFile: boolean }>
  listDownloads: () => Promise<DownloadProgress[]>
  clearDownloads: () => Promise<void>
  verifyDownloads: (ids: string[]) => Promise<string[]>
  onDownloadProgress: (callback: (progress: DownloadProgress) => void) => () => void
  revealFile: (filePath: string) => Promise<void>
  openExternal: (url: string) => Promise<void>
  copyText: (text: string) => Promise<void>
  readClipboard: () => Promise<string>
}
