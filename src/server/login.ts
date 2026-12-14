import { verifyPassphrase } from '~/lib/auth-crypto'
import { getDb } from '~/db/client'
import { households } from '~/db/schema'
import { clearedSessionCookie, sessionCookie } from './session'

function seeOther(location: string, cookie?: string) {
  const headers = new Headers({ Location: location })
  if (cookie) headers.append('Set-Cookie', cookie)
  return new Response(null, { status: 303, headers })
}

// JS が無くても動くように、/login のフォームはここへそのまま POST する
export async function handleLogin(request: Request): Promise<Response> {
  const form = await request.formData()
  const passphrase = String(form.get('passphrase') ?? '')
  if (!passphrase) return seeOther('/login?error=1')

  const rows = await getDb()
    .select({ id: households.id, passphraseHash: households.passphraseHash })
    .from(households)
  for (const row of rows) {
    if (await verifyPassphrase(passphrase, row.passphraseHash)) {
      return seeOther('/dishes', await sessionCookie(row.id))
    }
  }
  return seeOther('/login?error=1')
}

export function handleLogout(): Response {
  return seeOther('/login', clearedSessionCookie())
}
