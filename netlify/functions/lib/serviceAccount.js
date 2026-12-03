export function describeFirebaseSetupFailure(error, raw) {
  const length = typeof raw === 'string' ? raw.trim().length : 0
  const message = String(error?.message || '')
  if (!length) {
    return 'The function cannot see FIREBASE_SERVICE_ACCOUNT. Put the one-line JSON on the Production context, or on all contexts, and turn on the Functions scope. A value saved only under another label does not reach this function. Then redeploy.'
  }
  if (/JSON|Unexpected token|incomplete|empty|End of data/i.test(message)) {
    return `FIREBASE_SERVICE_ACCOUNT reached the function but is not valid JSON (${length} characters). Replace it with the one-line value from PowerShell, then redeploy.`
  }
  if (/private key|PEM|DECODER|unsupported|parse private/i.test(message)) {
    return `The JSON arrived (${length} characters) but Firebase could not read the private key. Paste the one-line PowerShell value again, then redeploy.`
  }
  const safe = message
    .replace(/-----BEGIN[\s\S]*?-----END[^-]*-----/g, '[key]')
    .replace(/[A-Za-z0-9+/=]{40,}/g, '[redacted]')
    .slice(0, 160)
  return `Firebase rejected the account (${length} characters received). ${safe}`.trim()
}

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
