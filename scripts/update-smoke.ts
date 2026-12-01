import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  createAppGuid,
  decodeWindowsOutput,
  parseRegSzValue,
  FRAMEKIT_APP_ID
} from '../electron/install-context'
import {
  normalizeInstallDir,
  resolveAutoUpdateStatus
} from '../src/shared/install-context'
import {
  compareVersions,
  isNewerVersion,
  normalizeVersion
} from '../src/shared/version'

assert.equal(normalizeVersion('v1.0.0'), '1.0.0')
assert.equal(normalizeVersion('  v2.3.4  '), '2.3.4')

assert.equal(compareVersions('1.0.0', '1.0.0'), 0)
assert.equal(compareVersions('1.0.1', '1.0.0'), 1)
assert.equal(compareVersions('0.9.9', '1.0.0'), -1)
assert.equal(compareVersions('1.10.0', '1.9.9'), 1)
assert.equal(compareVersions('2.0.0', '2.0.0-beta.2'), 1)
assert.equal(compareVersions('2.0.0-beta.2', '2.0.0-beta.11'), -1)
assert.equal(compareVersions('2.0.0-rc.1', '2.0.0-beta.9'), 1)

assert.equal(isNewerVersion('v1.0.1', '1.0.0'), true)
assert.equal(isNewerVersion('1.0.0', '1.0.0'), false)
assert.equal(isNewerVersion('0.9.9', '1.0.0'), false)

assert.throws(() => compareVersions('latest', '1.0.0'), /无法识别的版本号/)

const baseProbe = {
  packaged: true,
  platform: 'win32',
  execPath: 'C:\\Users\\Test\\AppData\\Local\\Programs\\FrameKit\\FrameKit.exe',
  registeredInstallDirs: [] as string[],
  hasUninstaller: false,
  portable: false
}

assert.equal(
  resolveAutoUpdateStatus({ ...baseProbe, packaged: false }),
  'development'
)
assert.equal(
  resolveAutoUpdateStatus({ ...baseProbe, platform: 'darwin' }),
  'unsupported'
)
assert.equal(
  resolveAutoUpdateStatus({ ...baseProbe, portable: true }),
  'portable'
)
assert.equal(resolveAutoUpdateStatus(baseProbe), 'portable')
assert.equal(
  resolveAutoUpdateStatus({
    ...baseProbe,
    registeredInstallDirs: ['D:\\FrameKit']
  }),
  'portable'
)
assert.equal(
  resolveAutoUpdateStatus({
    ...baseProbe,
    hasUninstaller: true
  }),
  'unregistered'
)
assert.equal(
  resolveAutoUpdateStatus({
    ...baseProbe,
    hasUninstaller: true,
    registeredInstallDirs: [
      'c:\\users\\test\\appdata\\local\\programs\\framekit\\'
    ]
  }),
  'installed'
)
assert.equal(
  resolveAutoUpdateStatus({
    ...baseProbe,
    hasUninstaller: true,
    registeredInstallDirs: ['D:\\FrameKit']
  }),
  'unregistered'
)

assert.equal(
  normalizeInstallDir('C:\\Users\\Test\\FrameKit\\'),
  'c:\\users\\test\\framekit'
)
assert.equal(
  createAppGuid(FRAMEKIT_APP_ID),
  '527fc70f-08da-5e1f-92f2-02dc2dbe3114'
)
const packageJson = JSON.parse(readFileSync('package.json', 'utf8')) as {
  build?: { appId?: string }
}
assert.equal(packageJson.build?.appId, FRAMEKIT_APP_ID)
assert.equal(
  parseRegSzValue(
    [
      '',
      'HKEY_CURRENT_USER\\Software\\527fc70f-08da-5e1f-92f2-02dc2dbe3114',
      '    InstallLocation    REG_SZ    D:\\小工具\\FrameKit',
      ''
    ].join('\r\n'),
    'InstallLocation'
  ),
  'D:\\小工具\\FrameKit'
)
assert.equal(parseRegSzValue('HKEY_CURRENT_USER\\Software\\FrameKit', 'InstallLocation'), null)
assert.equal(decodeWindowsOutput(Buffer.from([0xc4, 0xea]), 936), '年')

console.log(
  'PASS update smoke: semver, install context, registry parsing and GBK decoding'
)
