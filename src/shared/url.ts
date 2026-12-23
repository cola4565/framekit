const URL_PATTERN = /https?:\/\/[^\s"'<>`，。；、！？）】》」』]+/i
const TRAILING_PUNCTUATION = /[),.;!?\]}，。；、！？）】》」』]+$/u

/**
 * 从整段分享文案里提取第一个 http(s) 地址。
 * 抖音等 App 的分享文案会把链接夹在说明文字和口令中间，
 * 有时还会出现 `https\://` 这类被转义过的写法。
 */
export function extractUrlFromText(input: string): string | null {
  if (!input) return null
  const normalized = input.replace(/\\\//g, '/').replace(/\\:/g, ':')
  const match = normalized.match(URL_PATTERN)
  if (!match) return null
  const candidate = match[0].replace(TRAILING_PUNCTUATION, '')
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.href
  } catch {
    return null
  }
}
