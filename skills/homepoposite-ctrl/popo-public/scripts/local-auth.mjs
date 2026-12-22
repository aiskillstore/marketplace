import { constants } from 'node:fs';
import { lstat, open, readFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const pattern = /^popo_r?pat_[A-Za-z0-9_-]{43}$/;
export const validToken = (value) => pattern.test(value);

const checkFile = async (file, privateFile = false) => {
  const info = await lstat(file).catch((error) => {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  });
  if (info && (!info.isFile() || info.nlink !== 1)) {
    throw new Error('Refusing a linked or non-regular local configuration file.');
  }
  if (privateFile && info && process.platform !== 'win32' && (info.mode & 0o077) !== 0) {
    throw new Error('The Skill .env must be private. Set its file permissions to 600 first.');
  }
  return info;
};

export const loadCredential = async (skillDir, environment, origin) => {
  if (environment.POPO_TOKEN !== undefined) {
    if (!validToken(environment.POPO_TOKEN)) {
      throw new Error('POPO_TOKEN is invalid. Clear the override or replace it privately.');
    }
    return { token: environment.POPO_TOKEN, source: 'environment' };
  }
  // A local test server must never receive a saved production credential implicitly.
  if (origin !== 'https://home.popo.site') {
    throw new Error('Loopback testing requires an explicit POPO_TOKEN test credential.');
  }
  const file = path.join(skillDir, '.env');
  const info = await checkFile(file, true);
  if (!info) {
    return { token: '', source: 'none' };
  }
  if (info.size > 4096) {
    throw new Error('Invalid Skill .env. Run login to replace it.');
  }
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  let text;
  try {
    text = (await handle.readFile('utf8')).trim();
  } finally {
    await handle.close();
  }
  const token = text.startsWith('POPO_TOKEN=') ? text.slice('POPO_TOKEN='.length) : '';
  if (!validToken(token)) {
    throw new Error('Invalid Skill .env. Run login to replace it; do not print its contents.');
  }
  return { token, source: 'skill' };
};

export const saveCredential = async (skillDir, token) => {
  if (!validToken(token)) {
    throw new Error('Invalid token format. Copy the full token from My account and try again.');
  }
  const file = path.join(skillDir, '.env');
  await checkFile(file, true);
  const ignore = path.join(skillDir, '.gitignore');
  const ignoreInfo = await checkFile(ignore);
  if (ignoreInfo && ignoreInfo.size > 65536) {
    throw new Error('Review the Skill .gitignore before saving a credential.');
  }
  const rules = ignoreInfo ? await readFile(ignore, 'utf8') : '';
  if (!/(?:^|\n)\.env\n\.env\.\*\n$/.test(rules)) {
    const handle = await open(
      ignore,
      constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | constants.O_NOFOLLOW,
      0o644,
    );
    try {
      await handle.writeFile('\n.env\n.env.*\n');
    } finally {
      await handle.close();
    }
  }
  const temporary = path.join(skillDir, `.env.${randomUUID()}.tmp`);
  const handle = await open(temporary, 'wx', 0o600);
  try {
    await handle.writeFile(`POPO_TOKEN=${token}\n`);
    await handle.sync();
    await handle.close();
    await checkFile(file, true);
    await rename(temporary, file);
  } finally {
    await handle.close();
    await unlink(temporary).catch((error) => {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    });
  }
};

export const removeCredential = async (skillDir) => {
  const file = path.join(skillDir, '.env');
  if (await checkFile(file)) {
    await unlink(file);
  }
};

// A trusted host can inject a secret directly into stdin without exposing it to the model.
export const readTokenFromStdin = async (input = process.stdin) => {
  if (input.isTTY) {
    throw new Error('Private stdin requires a host-managed pipe. Use login for terminal input.');
  }
  const chunks = [];
  let size = 0;
  const timeout = setTimeout(() => {
    input.destroy(new Error('Private token input timed out.'));
  }, 30_000);
  timeout.unref();
  try {
    for await (const chunk of input) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      if (size > 256) {
        throw new Error('Token input is too long.');
      }
      chunks.push(bytes);
    }
    const token = Buffer.concat(chunks)
      .toString('utf8')
      .replace(/\r?\n$/, '');
    if (!validToken(token)) {
      throw new Error('Invalid token format.');
    }
    return token;
  } catch {
    throw new Error(
      'Could not read a valid token from private stdin. ' +
        'Use terminal login if your client cannot inject a secret directly.',
    );
  } finally {
    clearTimeout(timeout);
  }
};

export const promptForToken = (input = process.stdin, output = process.stderr) => {
  if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error(
      'Run login in your own interactive terminal. Never send a token in chat or as an argument.',
    );
  }
  return new Promise((resolve, reject) => {
    let value = '';
    const wasRaw = input.isRaw;
    const finish = (error) => {
      input.setRawMode(!!wasRaw);
      input.off('data', onData);
      input.off('end', onEnd);
      input.off('error', onError);
      input.pause();
      output.write('\n');
      if (error) {
        reject(error);
      } else {
        resolve(value.trim());
      }
      value = '';
    };
    const onEnd = () => finish(new Error('Token setup cancelled.'));
    const onError = () => finish(new Error('Could not read private terminal input.'));
    const onData = (chunk) => {
      for (const char of chunk.toString('utf8')) {
        if (char === '\u0003' || char === '\u0004') {
          onEnd();
          return;
        }
        if (char === '\r' || char === '\n') {
          finish();
          return;
        }
        if (char === '\u007f' || char === '\b') {
          value = value.slice(0, -1);
        } else if (/[A-Za-z0-9_\- ]/.test(char) && value.length < 256) {
          value += char;
        } else {
          finish(new Error('Invalid token input. Paste only the token and press Enter.'));
          return;
        }
      }
    };
    input.setRawMode(true);
    input.on('data', onData);
    input.once('end', onEnd);
    input.once('error', onError);
    input.resume();
    output.write('popo site token (hidden): ');
  });
};
