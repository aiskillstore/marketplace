import { runDeviceBindFlow } from './shared/device.mjs';
import { setSkillVersion } from './shared/auth.mjs';

const consoles = { cn: 'https://klingai.com', sg: 'https://kling.ai' };
const region = process.argv[2];
if (!Object.hasOwn(consoles, region)) throw new Error('Region must be cn or sg');
setSkillVersion();
try {
  await runDeviceBindFlow({ bindBase: consoles[region] });
  console.log('凭证已保存，请运行 --auth-status 检查。');
} catch (error) {
  // Some server errors contain the exchange response. Never print the raw error.
  const code = error.bindCode || 'BIND_UNAVAILABLE';
  console.error('未完成可灵账号授权 (' + code + ')。请检查授权页、账号区域及网络。');
  process.exitCode = 1;
}
