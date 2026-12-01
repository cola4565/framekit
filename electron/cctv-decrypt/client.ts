import { app } from 'electron'
import { existsSync } from 'node:fs'
import { join, sep } from 'node:path'
import { Worker } from 'node:worker_threads'

type WorkerResponse =
  | { type: 'ready' }
  | { type: 'decrypted'; buffer: Uint8Array }
  | { type: 'ended' }
  | { type: 'error'; message: string }

interface PendingRequest {
  expected: WorkerResponse['type']
  resolve: (response: WorkerResponse) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

const START_TIMEOUT_MS = 60_000
const DECRYPT_TIMEOUT_MS = 120_000

/**
 * 央视高清流使用 H5 加密（h5e），普通 HLS 下载器拿到的会是花屏分片。
 * 这里把官方的解密模块放进独立 Worker，避免 CPU 解密阻塞主进程。
 */
export class CctvH5eDecryptWorker {
  private worker: Worker | null = null
  private pending: PendingRequest[] = []
  private failed = false

  static resolvePath(): string {
    const override = process.env.FRAMEKIT_CCTV_WORKER_PATH
    if (override) return override
    if (app.isPackaged) {
      const resourcePath = join(process.resourcesPath, 'cctvDecryptWorker.js')
      if (existsSync(resourcePath)) return resourcePath
    }
    return join(__dirname, 'cctvDecryptWorker.js').replace(
      `app.asar${sep}`,
      `app.asar.unpacked${sep}`
    )
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker
    if (this.failed) throw new Error('央视解密进程已经退出')

    const worker = new Worker(CctvH5eDecryptWorker.resolvePath())
    worker.on('message', (response: WorkerResponse) => this.onMessage(response))
    worker.on('error', (error) =>
      this.fail(error instanceof Error ? error : new Error(String(error)))
    )
    worker.on('exit', (code) => {
      if (this.worker === worker) {
        this.fail(new Error(`央视解密进程退出（${code}）`))
      }
    })
    this.worker = worker
    return worker
  }

  private onMessage(response: WorkerResponse): void {
    const pending = this.pending.shift()
    if (!pending) return
    clearTimeout(pending.timer)

    if (response.type === 'error') {
      pending.reject(new Error(response.message))
      return
    }
    if (response.type !== pending.expected) {
      pending.reject(new Error(`央视解密进程返回了意外的消息：${response.type}`))
      return
    }
    pending.resolve(response)
  }

  private fail(error: Error): void {
    this.failed = true
    const worker = this.worker
    this.worker = null
    if (worker) void worker.terminate()
    while (this.pending.length > 0) {
      const pending = this.pending.shift()
      if (!pending) continue
      clearTimeout(pending.timer)
      pending.reject(error)
    }
  }

  private request(
    message: Record<string, unknown>,
    expected: WorkerResponse['type'],
    transfer: ArrayBuffer[] = []
  ): Promise<WorkerResponse> {
    const worker = this.ensureWorker()
    return new Promise<WorkerResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.fail(new Error('央视高清流解密超时'))
      }, expected === 'ready' ? START_TIMEOUT_MS : DECRYPT_TIMEOUT_MS)
      this.pending.push({ expected, resolve, reject, timer })
      worker.postMessage(message, transfer)
    })
  }

  async start(): Promise<void> {
    await this.request({ type: 'start' }, 'ready')
  }

  async decrypt(buffer: Uint8Array): Promise<Uint8Array> {
    const copy = Uint8Array.from(buffer)
    const response = await this.request({ type: 'decrypt', buffer: copy }, 'decrypted', [
      copy.buffer
    ])
    if (response.type !== 'decrypted') throw new Error('央视高清流解密失败')
    return response.buffer
  }

  async close(): Promise<void> {
    const worker = this.worker
    if (!worker) return
    try {
      await this.request({ type: 'end' }, 'ended')
    } catch {
      // 解密失败或任务取消时直接终止 Worker。
    } finally {
      this.worker = null
      await worker.terminate()
    }
  }
}
