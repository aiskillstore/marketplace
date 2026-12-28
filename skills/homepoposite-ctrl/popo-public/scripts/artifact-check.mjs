const assertPath = (name) => {
  const parts = name.replaceAll('\\', '/').toLowerCase().split('/');
  if (
    parts.some(
      (part) =>
        part === '..' ||
        /^popo-device-[a-f0-9]{16}$/.test(part) ||
        /^\.env(?:\.|$)/.test(part) ||
        ['.git', '.agents', '.codex', '.claude'].includes(part),
    )
  ) {
    throw new Error(
      'The ZIP includes credentials or assistant configuration. ' +
        'Package only the built website, excluding .env files and Skill directories.',
    );
  }
};

// Inspect both directory and local names: ZIP readers can disagree on mismatched headers.
export const checkArtifact = (bytes, isZip, token) => {
  if (token && bytes.includes(Buffer.from(token))) {
    throw new Error(
      'The artifact contains the current token. Remove it before you pop these files.',
    );
  }
  if (!isZip) {
    return;
  }
  const invalid = () => {
    throw new Error(
      'Cannot safely inspect this ZIP. Rebuild a standard, unencrypted ZIP of the deployable files.',
    );
  };
  let end = bytes.length - 22;
  const minimum = Math.max(0, end - 65535);
  for (; end >= minimum; end--) {
    if (
      bytes.readUInt32LE(end) === 0x06054b50 &&
      end + 22 + bytes.readUInt16LE(end + 20) === bytes.length
    ) {
      break;
    }
  }
  if (end < minimum || bytes.readUInt16LE(end + 4) || bytes.readUInt16LE(end + 6)) {
    invalid();
  }
  const count = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16);
  if (
    !count ||
    count > 5000 ||
    bytes.readUInt16LE(end + 8) !== count ||
    offset + bytes.readUInt32LE(end + 12) !== end
  ) {
    invalid();
  }
  for (let index = 0; index < count; index++) {
    if (
      offset + 46 > end ||
      bytes.readUInt32LE(offset) !== 0x02014b50 ||
      bytes.readUInt16LE(offset + 8) & 1
    ) {
      invalid();
    }
    const length = bytes.readUInt16LE(offset + 28);
    const next =
      offset + 46 + length + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
    const local = bytes.readUInt32LE(offset + 42);
    if (next > end || local + 30 > offset || bytes.readUInt32LE(local) !== 0x04034b50) {
      invalid();
    }
    const localLength = bytes.readUInt16LE(local + 26);
    if (local + 30 + localLength > offset || bytes.readUInt16LE(local + 6) & 1) {
      invalid();
    }
    const name = bytes.subarray(offset + 46, offset + 46 + length).toString('utf8');
    const localName = bytes.subarray(local + 30, local + 30 + localLength).toString('utf8');
    assertPath(name);
    assertPath(localName);
    if (name !== localName || !length) {
      invalid();
    }
    offset = next;
  }
  if (offset !== end) {
    invalid();
  }
};
