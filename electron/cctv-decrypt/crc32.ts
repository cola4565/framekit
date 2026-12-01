/**
 * CRC-32/MPEG-2（MPEG-2 传输流的 PSI 校验）。
 *
 * 参数：poly=0x04C11DB7、init=0xFFFFFFFF、refin=false、refout=false、xorout=0。
 * 输出按大端顺序写成 4 字节，供 PAT / PMT 校验使用。
 */
export interface Crc32 {
  update(data: Uint8Array): void
  array(): number[]
}

const TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index << 24
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 0x80000000) !== 0 ? (value << 1) ^ 0x04c11db7 : value << 1
    }
    table[index] = value >>> 0
  }
  return table
})()

class Crc32Mpeg2 implements Crc32 {
  private crc = 0xffffffff

  update(data: Uint8Array): void {
    let crc = this.crc
    for (const byte of data) {
      crc = ((crc << 8) ^ TABLE[((crc >>> 24) ^ byte) & 0xff]) >>> 0
    }
    this.crc = crc
  }

  array(): number[] {
    const value = this.crc >>> 0
    return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
  }
}

export function createCrc32Mpeg2(): Crc32 {
  return new Crc32Mpeg2()
}
