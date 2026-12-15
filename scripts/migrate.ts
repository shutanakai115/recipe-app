import { d1Migrate, targetFromArgs } from './cf.ts'

console.log(d1Migrate(targetFromArgs('使い方: node scripts/migrate.ts (--local | --remote)')))
