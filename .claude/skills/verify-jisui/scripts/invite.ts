import { d1Exec } from '../../../../scripts/cf.ts'
import { inviteSql, q } from '../../../../scripts/create-household.ts'

const invite = await inviteSql(q('hh_demo'))
d1Exec('--local', invite.line)
console.log(`/join?t=${invite.token}`)
