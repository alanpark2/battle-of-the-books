export function parseServiceAccount(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('The Firebase service account is empty.')
  }
  let text = raw.trim().replace(/^\uFEFF/, '')
  if (text.startsWith("'") && text.endsWith("'")) text = text.slice(1, -1)
  if (text.startsWith('"') && text.endsWith('"') && text.slice(1, -1).trim().startsWith('{')) {
    try {
      const unwrapped = JSON.parse(text)
      if (typeof unwrapped === 'string') text = unwrapped
    } catch {
      text = text.slice(1, -1)
    }
  }

  const accept = (value) => {
    const parsed = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || !parsed.client_email || !parsed.private_key) {
      throw new Error('The Firebase service account JSON is incomplete.')
    }
    parsed.private_key = String(parsed.private_key).replace(/\\n/g, '\n')
    return parsed
  }

  try {
    return accept(text)
  } catch {
    const fixed = text.replace(/("private_key"\s*:\s*")([\s\S]*?)("\s*,)/, (_match, open, body, close) => {
      return open + body.replace(/\r?\n/g, '\\n') + close
    })
    return accept(fixed)
  }
}
