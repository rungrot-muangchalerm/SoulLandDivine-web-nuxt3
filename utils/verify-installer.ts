export async function verifyInstaller(
  file: Blob,
  expected: { size: number, sha256: string },
  signal: AbortSignal,
  progress: (bytes: number) => void,
) {
  if (!Number.isSafeInteger(expected.size) || expected.size <= 0 || !/^[a-f0-9]{64}$/i.test(expected.sha256)) {
    throw new Error('Invalid installer manifest')
  }
  if (file.size !== expected.size) return 'size'
  const { createSHA256 } = await import('hash-wasm')
  const hash = await createSHA256()
  // Read one slice at a time so a mobile browser never buffers the entire installer.
  for (let offset = 0; offset < file.size;) {
    signal.throwIfAborted()
    const end = Math.min(offset + 2 * 1024 * 1024, file.size)
    const chunk = await file.slice(offset, end).arrayBuffer()
    signal.throwIfAborted()
    if (chunk.byteLength !== end - offset) throw new Error('Incomplete read')
    hash.update(new Uint8Array(chunk))
    progress(end)
    offset = end
  }
  return hash.digest() === expected.sha256.toLowerCase() ? 'ok' : 'mismatch'
}
