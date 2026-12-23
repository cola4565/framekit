import assert from 'node:assert/strict'
import {
  canonicalDouyinVideoUrl,
  extractDouyinAwemeId,
  isDouyinPageUrl,
  isDouyinVideoUrl,
  parseDouyinShareHtml
} from '../electron/douyin'

const awemeId = '7720513130685615402'
const shortUrl = 'https://v.douyin.com/VvCdpJqHmyQ/'
const shareUrl =
  `https://www.iesdouyin.com/share/video/${awemeId}/?region=CN&mid=7720513430268873491&utm_source=copy`
const videoUrl = `https://www.douyin.com/video/${awemeId}`

assert.equal(isDouyinVideoUrl(shortUrl), true, 'v.douyin.com 短链应识别为抖音视频')
assert.equal(isDouyinVideoUrl(shareUrl), true, 'iesdouyin 分享页应识别为抖音视频')
assert.equal(isDouyinVideoUrl(videoUrl), true, '抖音标准视频页应识别为抖音视频')
assert.equal(
  isDouyinVideoUrl(`https://www.douyin.com/discover?modal_id=${awemeId}`),
  true,
  '带 modal_id 的弹层地址应识别为抖音视频'
)
assert.equal(isDouyinVideoUrl('https://www.douyin.com/'), false, '抖音首页不算视频地址')
assert.equal(isDouyinVideoUrl('https://example.com/video/123'), false, '非抖音域名不算视频地址')
assert.equal(isDouyinPageUrl(shareUrl), true, 'iesdouyin 分享页应带上抖音请求头')

assert.equal(extractDouyinAwemeId(shortUrl), null)
assert.equal(extractDouyinAwemeId(shareUrl), awemeId)
assert.equal(extractDouyinAwemeId(videoUrl), awemeId)
assert.equal(canonicalDouyinVideoUrl(shareUrl), videoUrl)
assert.equal(canonicalDouyinVideoUrl(shortUrl), null)
assert.equal(
  canonicalDouyinVideoUrl(`https://www.iesdouyin.com/share/note/${awemeId}/`),
  `https://www.douyin.com/note/${awemeId}`
)

const shareHtml = `<html><script>window._ROUTER_DATA = ${JSON.stringify({
  loaderData: {
    'video_(id)/page': {
      videoInfoRes: {
        item_list: [
          {
            aweme_id: awemeId,
            desc: '成事的四个步骤，每一步都反人性 #dou上热门',
            author: { nickname: 'TED演讲精选' },
            video: {
              width: 1440,
              height: 1080,
              duration: 304762,
              cover: {
                url_list: ['https://p26-sign.douyinpic.com/cover.webp']
              },
              bit_rate: [
                {
                  bit_rate: 800000,
                  play_addr: { url_list: ['https://aweme.snssdk.com/low.mp4'] }
                },
                {
                  bit_rate: 2000000,
                  play_addr: { url_list: ['https://aweme.snssdk.com/high.mp4'] }
                }
              ]
            }
          }
        ]
      }
    }
  }
})}</script></html>`

const parsed = parseDouyinShareHtml(shareHtml, awemeId)
assert.ok(parsed, '应能从 _ROUTER_DATA 解析分享页视频')
assert.equal(parsed.url, 'https://aweme.snssdk.com/high.mp4', '应优先选择更高码率的地址')
assert.equal(parsed.awemeId, awemeId)
assert.equal(parsed.title, '成事的四个步骤，每一步都反人性 #dou上热门')
assert.equal(parsed.width, 1440)
assert.equal(parsed.height, 1080)
assert.equal(parsed.duration, 304.762)
assert.equal(parsed.poster, 'https://p26-sign.douyinpic.com/cover.webp')

const progressiveHtml = `<script>window._ROUTER_DATA = ${JSON.stringify({
  item_list: [
    {
      desc: '单文件视频',
      video: {
        play_addr: { url_list: ['https://aweme.snssdk.com/playwm/?video_id=demo'] }
      }
    }
  ]
})}</script>`
const progressive = parseDouyinShareHtml(progressiveHtml)
assert.ok(progressive)
assert.equal(progressive.url, 'https://aweme.snssdk.com/playwm/?video_id=demo')
assert.equal(parseDouyinShareHtml('<html>没有播放数据</html>'), null)

console.log('PASS douyin smoke: 短链 / iesdouyin 分享页识别与 _ROUTER_DATA 解析')
