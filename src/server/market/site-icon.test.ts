import assert from 'node:assert/strict'
import test from 'node:test'
import { personalImage, publicSiteIcon } from './site-icon'
test('only local public icon files or the configured bucket are allowed', () => {
  assert.equal(
    publicSiteIcon('https://github.com/test/demo', 'https://external.invalid/img'),
    '/site-icons/github.com.png',
  )
  assert.equal(publicSiteIcon('https://unknown.invalid/secret', null), null)
  assert.equal(publicSiteIcon('https://github.com.invalid/', null), null)
  assert.equal(personalImage({ webp: 'javascript:alert(1)' }), null)
  assert.equal(personalImage({ text: 'X', color: '#FFFFFF' }), null)
  const webp = Buffer.from('RIFF0000WEBP').toString('base64')
  assert.equal(personalImage({ webp }), 'data:image/webp;base64,' + webp)
})

test('locally verified icons replace unreadable legacy assets', () => {
  assert.equal(
    publicSiteIcon('https://www.aminer.cn/', 'https://example.test/storage/v1/object/public/old'),
    '/site-icons/www.aminer.cn.png',
  )
})
