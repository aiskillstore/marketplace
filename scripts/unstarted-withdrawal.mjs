import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const repo = 'aiskillstore/marketplace';

// A burst of safety withdrawals can replace a queued sync before it starts.
// This is NOT a successful baseline. Scan back to the real successful push
// and let the ordinary detector inspect the entire accumulated Git diff.
export function unstartedWithdrawal(run, jobs, git = args => execFileSync('git', args, {encoding:'utf8'})) {
  const sha = run?.head_sha;
  const slug = /^Apply reviewed Skill distribution withdraw: ([a-z0-9][a-z0-9._-]*)$/.exec(run?.head_commit?.message)?.[1];
  if (!slug || !/^[a-f0-9]{40}$/.test(sha) || run.event !== 'push' || run.status !== 'completed'
    || run.head_branch !== 'main' || run.head_repository?.full_name !== repo || run.run_attempt !== 1
    || run.path !== '.github/workflows/sync-to-supabase.yml'
    || run.actor?.login !== 'ai-skill-store[bot]' || run.actor?.id !== 254047988
    || !Array.isArray(jobs?.jobs) || jobs.total_count !== jobs.jobs.length) return false;
  if (run.conclusion === 'cancelled') {
    if (jobs.total_count !== 0) return false;
  } else {
    const sync = jobs.jobs.filter(job => job.name === 'sync');
    if (run.conclusion !== 'failure' || sync.length !== 1 || sync[0].conclusion !== 'failure'
      || jobs.jobs.some(job => job !== sync[0] && job.conclusion !== 'skipped')) return false;
    const exactly = (name, result) => {
      const steps = sync[0].steps?.filter(s => s.name === name);
      return steps?.length === 1 && steps[0].conclusion === result;
    };
    if (!exactly('Wait for authoritative publication completion','success')
      || !exactly('Find last successful sync commit','failure')
      || !exactly('Sync skills to Supabase','skipped')) return false;
  }
  // diff-tree without -m emits nothing for merges. Require exactly one new
  // marker and the complete deletion of one matching community Skill root.
  const diff = git(['diff-tree','--no-commit-id','--no-renames','-r','--name-status','-z',sha]).split('\0');
  if (diff.pop() !== '' || diff.shift() !== 'A' || diff.shift() !== `governance/distribution/${slug}.json`) return false;
  const root = diff[1]?.match(/^skills\/([a-z0-9][a-z0-9._-]*)\/([a-z0-9][a-z0-9._-]*)\//);
  if (!root || root[1] + '-' + root[2] !== slug || diff.length % 2 !== 0) return false;
  const deleted = new Set();
  for (let i = 0; i < diff.length; i += 2) {
    if (diff[i] !== 'D' || !diff[i+1].startsWith(root[0])) return false;
    deleted.add(diff[i+1].slice(root[0].length));
  }
  return deleted.has('SKILL.md') && deleted.has('skill-report.json')
    && git(['ls-tree',sha,'--',root[0].slice(0,-1)]) === '';
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { run, jobs } = JSON.parse(readFileSync(0, 'utf8'));
  process.exitCode = Number.isSafeInteger(run?.id) && String(run.id) === process.argv[2]
    && unstartedWithdrawal(run, jobs) ? 0 : 1;
}
