import installedRelease from './skill.json' with { type: 'json' };

export { installedRelease };

// Published Skill releases use three numeric components, without prerelease tags.
const stableVersion = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;

export async function checkVersion(origin) {
  try {
    const response = await fetch(new URL('/skills/popo-public/release.json', origin), {
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      throw new Error('Skill release unavailable');
    }
    const { name, version, sha256, archivePath } = await response.json();
    if (
      name !== installedRelease.name ||
      typeof version !== 'string' ||
      !stableVersion.test(version) ||
      typeof sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(sha256) ||
      archivePath !== `/skills/popo-public/releases/${version}/popo-public.zip`
    ) {
      throw new Error('Invalid Skill release');
    }
    const order = version.localeCompare(installedRelease.version, 'en', { numeric: true });
    const status = order === 0 ? 'current' : order > 0 ? 'update_available' : 'ahead';
    return { ...installedRelease, latestVersion: version, status, archivePath, sha256 };
  } catch {
    return { ...installedRelease, latestVersion: null, status: 'unavailable' };
  }
}
