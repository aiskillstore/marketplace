// Push only: no provider access. Never infer a safe exclusion from CLI output.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { SubmissionContentError, topLevelName } from './discover-submission-skills.mjs';

const { CHANGED_SKILLS, SYNC_COMMIT_SHA, PUSH_BEFORE, CORRELATION_IDS, GITHUB_STEP_SUMMARY } = process.env;
const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
if (!/^[a-f0-9]{40}$/.test(SYNC_COMMIT_SHA) || git('rev-parse','HEAD') !== SYNC_COMMIT_SHA) {
  throw new Error('Content admission requires the exact push checkout');
}
const correlations = JSON.parse(CORRELATION_IDS || '[]');
function owner(path) {
  if (!correlations.length) return {};
  if (!/^[a-f0-9]{40}$/.test(PUSH_BEFORE)) throw new Error('Missing push boundary');
  const history = git('log','--format=%H',PUSH_BEFORE+'..'+SYNC_COMMIT_SHA,'--','skills/'+path).split('\n');
  if (history.length !== 1 || !history[0]) throw new Error('Ambiguous quarantine owner');
  const message = git('show','-s','--format=%B',history[0]);
  const markers = [...message.matchAll(/^AgentCrew-Publication: (\S+)$/gm)];
  const ids = [...message.matchAll(/\[submission: ([a-f0-9-]{36})\]/gi)];
  if (markers.length !== 1 || !correlations.includes(markers[0][1]) || ids.length !== 1) {
    throw new Error('Cannot bind quarantine to a trusted publication');
  }
  return { correlation:markers[0][1], submission:ids[0][1].toLowerCase() };
}

const eligible = [], held = [], seen = new Set();
for (const path of CHANGED_SKILLS.trim().split(/\s+/)) {
  if (!/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)?$/.test(path)
    || path.split('/').some(p => p === '.' || p === '..')) throw new Error('Unsafe sync root');
  const root = 'skills/'+path;
  const file = root+'/SKILL.md';
  const report = root+'/skill-report.json';
  if (![file,report].every(p => lstatSync(p).isFile())) throw new Error('Missing or unsafe sync input');
  const bytes = readFileSync(file);
  const {slug,content_hash} = JSON.parse(readFileSync(report,'utf8')).meta;
  if (typeof slug !== 'string' || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(slug) || seen.has(slug)
    || createHash('sha256').update(bytes).digest('hex') !== content_hash) {
    throw new Error('Ambiguous slug or SKILL.md integrity failure');
  }
  seen.add(slug);
  try {
    topLevelName(file,bytes.toString('utf8'),true);
    eligible.push(path);
  } catch (error) {
    if (!(error instanceof SubmissionContentError)) throw error;
    // No untrusted YAML values, paths or parser output in Actions commands.
    const reason = bytes.toString('utf8').startsWith('\uFEFF') ? 'UTF-8 BOM before ---'
      : 'Invalid SKILL.md frontmatter: require --- delimiters, valid YAML, name and description';
    held.push({slug,path,reason,content_hash,commit:SYNC_COMMIT_SHA,...owner(path)});
  }
}
writeFileSync('sync-quarantine.json',JSON.stringify(held,null,2)+'\n',{flag:'wx'});
writeFileSync('sync-admitted.txt',eligible.join(' ')+'\n',{flag:'wx'});
for (const item of held) {
  const notice = item.slug+': '+item.reason+'; fix upstream, save UTF-8 without BOM and resubmit.';
  console.warn('::warning title=Pre-write quarantine::'+notice);
  appendFileSync(GITHUB_STEP_SUMMARY,'- Quarantined '+notice+' ('+item.content_hash+')\n');
}
