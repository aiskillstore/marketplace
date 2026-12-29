// Fixed output vocabulary. Never render event fields, errors, credentials or authorization URLs.
const messages = Object.freeze({
  auth_start: '请在可灵官方浏览器页面完成本次授权。',
  auth_rejected: '授权已取消、超时或未获批准。',
  failed: '未完成绑定，请核对浏览器、区域和安全凭据库。',
  browser: '未能打开授权页面，请检查默认浏览器。',
  updated: '请更新授权组件后重新绑定。',
  bound: '凭据已保存到系统凭据库；绑定未提交任何生成任务。'
});
export function log(name) {
  if (typeof name === 'string' && Object.hasOwn(messages,name)) process.stderr.write(messages[name]+'\n');
}
