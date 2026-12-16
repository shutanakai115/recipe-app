import { d1Select } from './cf.ts'

const sql = process.argv[2]
if (!sql) {
  console.error('使い方: node scripts/d1-local.ts "<SQL>"')
  process.exit(1)
}
console.log(JSON.stringify(d1Select('--local', sql), null, 1))
