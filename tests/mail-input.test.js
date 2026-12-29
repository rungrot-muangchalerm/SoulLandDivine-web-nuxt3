import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync(new URL('../utils/mail-input.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } })
const { mailRecipients, validEmailReward, validMailQuantity } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputText).toString('base64'))

test('personal UID resolves against the selected server, including mixed forms', () => {
  assert.deepEqual(mailRecipients('001| 042 |100100089|1001:099', '1001').map(x => x.uid),
    [100100001, 100100042, 100100089, 100100099])
  assert.deepEqual(mailRecipients('001', '1002'), [{ serverId: 1002, uid: 100200001 }])
  assert.deepEqual(mailRecipients('1001:100100001', '1001'), mailRecipients('1', '1001'))
})

test('refuse wrong realm, typos, duplicate aliases and empty UID', () => {
  for (const uid of ['001|100100001','1001000001','1002:001','100200001','000','0','001|','-1','1e2','001.2']) {
    assert.throws(() => mailRecipients(uid, '1001'), uid)
  }
  assert.throws(() => mailRecipients('001',''))
  assert.throws(() => mailRecipients('99999','21474'))
})

test('positive Int64 quantities retain precision while item IDs and ring years stay Int32', () => {
  for (const type of ['1','2','9']) {
    for (const qty of ['1','2147483648','9007199254740993','9223372036854775807']) {
      assert.ok(validMailQuantity(qty,type))
      assert.ok(validEmailReward('501:' + type + ':' + qty))
    }
    for (const qty of ['0','-1','1.5','1e6','9223372036854775808','99999999999999999999']) {
      assert.equal(validEmailReward('501:' + type + ':' + qty), false)
    }
  }
  assert.ok(validEmailReward('123:3:2@1500000'))
  for (const invalid of ['2147483648:2:1','123:3:1@2147483648','123:3:9223372036854775807@1']) {
    assert.equal(validEmailReward(invalid),false)
  }
})
