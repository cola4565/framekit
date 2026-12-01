import { parentPort } from 'node:worker_threads'
import { Decrypter } from './decrypter.js'
import { MPEGTS } from './mpegts.js'

interface StartMessage {
  type: 'start'
}

interface DecryptMessage {
  type: 'decrypt'
  buffer: Uint8Array
}

interface EndMessage {
  type: 'end'
}

type WorkerRequest = StartMessage | DecryptMessage | EndMessage

interface ReadyResponse {
  type: 'ready'
}

interface DecryptedResponse {
  type: 'decrypted'
  buffer: Uint8Array
}

interface EndedResponse {
  type: 'ended'
}

interface ErrorResponse {
  type: 'error'
  message: string
}

type WorkerResponse = ReadyResponse | DecryptedResponse | EndedResponse | ErrorResponse

let decrypter: Decrypter | null = null

function send(response: WorkerResponse, transfer: ArrayBuffer[] = []): void {
  parentPort?.postMessage(response, transfer)
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function handle(message: WorkerRequest): Promise<void> {
  if (message.type === 'start') {
    if (decrypter) throw new Error('央视解密器已经启动')
    const instance = new Decrypter()
    await instance.beginDecryptSession()
    decrypter = instance
    send({ type: 'ready' })
    return
  }

  if (!decrypter) throw new Error('央视解密器尚未启动')

  if (message.type === 'decrypt') {
    const source = message.buffer
    const tsFile = new MPEGTS(source as Uint8Array<ArrayBuffer>)
    decrypter.decryptTsBuffer(tsFile)
    const decrypted = tsFile.dump()
    send({ type: 'decrypted', buffer: decrypted }, [decrypted.buffer])
    return
  }

  decrypter.endDecryptSession()
  decrypter = null
  send({ type: 'ended' })
}

parentPort?.on('message', (message: WorkerRequest) => {
  void handle(message).catch((error: unknown) => {
    decrypter = null
    send({ type: 'error', message: errorMessage(error) })
  })
})
