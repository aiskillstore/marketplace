import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { publicationValidatorRevision, assertPublicationReportNotHeld } from './resolve-approved-submission.mjs';
import { recoveredPushSync } from './recovered-push-sync.mjs';
import { publicationInScope } from './publication-scope.mjs';
import { batchEvidenceReader, reconcilePrepushReservations, readPublicationJobLog } from './publication-prepush-recovery.mjs';
import { readReservation, partLimit, splitApproval, verifySplitCommits, partNumbers, completedPartReceipt, partIdentity } from './reviewed-publication-parts.mjs';

// This exact resolver change only affects the published-update CLI, not
// batch validation. Keep all prior rejections and cooldowns in force. Any
// subsequent validator change automatically gets its own revision as usual.
const preflightRevision = publicationValidatorRevision === '29114ee2e36aa0c7971512d98493ff5381bc5783a851aac345ada27d3e28198b'
  ? '8052d25469309c2b2d74765e7e416454450d771ec51e47ddba56e932d0edc842'
  : publicationValidatorRevision;
export const preflightContext = digest => `agentcrew/publication-preflight/${createHash('sha256')
  .update(`${digest}:${preflightRevision}`).digest('hex')}`;

const repo = 'aiskillstore/marketplace';
// Keep a structured outcome even when the live CLI exits nonzero for a blocked queue.
export function reportContinuation(outcome, reason, { runIds = [], prNumbers = [], skillCount = 0 } = {}, env = process.env) {
  const result = { outcome, reason, runIds, prNumbers, skillCount };
  console.log(JSON.stringify(result));
  if (outcome === 'blocked') {
    const message = reason.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    console.warn(`::error title=Publication queue blocked::${message}`);
  }
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `outcome=${outcome}\nresult=${JSON.stringify(result)}\n`);
  if (env.GITHUB_STEP_SUMMARY) {
    const links = runIds.map(id => `- [Dependency run ${id}](https://github.com/${repo}/actions/runs/${id})`).join('\n');
    appendFileSync(env.GITHUB_STEP_SUMMARY, `## Publication queue: ${outcome}\n\n${reason}\n\n`
      + (outcome === 'dispatched' ? `Dispatched ${skillCount} skills for receiver validation. Provider, callbacks and cache must still complete.\n`
        : 'No publication was dispatched. Existing publication and provider results are unchanged.\n')
      + (links ? `\n${links}\n` : '')
      + (prNumbers.length ? `\nPRs: ${prNumbers.map(n => `#${n}`).join(', ')}\n` : ''));
  }
  return result;
}
export const maxBatchSkills = partLimit;
export function trustedMerged(pr) {
  return pr.merged_at && pr.base?.ref === 'main'
    && pr.user?.id === 254047988 && pr.user?.login === 'ai-skill-store[bot]'
    && pr.head?.repo?.full_name === repo && pr.head?.ref?.startsWith('submission/')
    && [pr.head.sha, pr.merge_commit_sha].every(s => /^[a-f0-9]{40}$/.test(s));
}
export function publicationIdentity(pr) {
  if (!trustedMerged(pr)) throw new Error('Untrusted or unmerged submission');
  const correlation = `submission-pr-${pr.number}-${pr.head.sha}-${pr.merge_commit_sha}`;
  return { correlation, digest: createHash('sha256').update(correlation).digest('hex') };
}

export function batchIdentity(correlations) {
  if (!correlations.length || correlations.length > 25 || new Set(correlations).size !== correlations.length) throw new Error('Batch requires 1..25 unique correlations');
  for (const value of correlations) if (!/^submission-pr-[1-9][0-9]*-[a-f0-9]{40}-[a-f0-9]{40}$/.test(value)) throw new Error('Invalid batch correlation');
  return createHash('sha256').update([...correlations].sort().join('\n')).digest('hex');
}

// This continuation never merges PRs or interprets advisory audit risk fields.
// Existing receiver remains the authority for immutable source/tree validation.
export function chooseAttempt({ refs, statuses, digest, merge, now, prepushSafeRefs = [] }) {
  if (refs.length >= 8) return { wait: 'outbox attempt limit; inspection required', outcome: 'blocked' };
  const attempts = refs.map(ref => readReservation(ref, digest, merge).attempt);
  if (new Set(attempts).size !== refs.length) throw new Error('Ambiguous publication attempt');
  const context = `agentcrew/publication/${digest}`;
  // Any prior receiver reservation is authoritative. Failure may include partial
  // effects; automatic continuation must not invent a safe retry from it.
  if (statuses.some(s => s.context === context || s.context.startsWith(`agentcrew/publication-attempt/${digest}/`))) {
    return { wait: 'receiver has durable evidence; reconcile before replay', outcome: 'blocked' };
  }
  const unresolved = attempts.filter((_, i) => !prepushSafeRefs.includes(refs[i].ref));
  const newest = Math.max(0, ...unresolved.map(attempt => Number(attempt.split('-')[0])));
  if (newest > now - 15 * 60_000) return { wait: 'fresh dispatch awaiting receiver', outcome: 'waiting' };
  if (unresolved.length) return { wait: 'outbox has no verified pre-push proof', outcome: 'blocked' };
  return { attempt: `${now}-${refs.length + 1}` };
}

function api(endpoint, data) {
  const args = ['api', endpoint];
  if (data) args.push('--method', 'POST', '--input', '-');
  const output = execFileSync('gh', args, {
    input: data ? JSON.stringify(data) : undefined, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  });
  return output.trim() ? JSON.parse(output) : null;
}
function pages(endpoint, request = api) {
  const values = [];
  // ponytail: bounded GitHub inventory; fail visibly at 1000 rather than silently
  // omit older pending work. Increase pagination only if this ceiling is reached.
  for (let page = 1; page <= 10; page++) {
    const batch = request(`${endpoint}${endpoint.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    values.push(...batch);
    if (batch.length < 100) return values;
  }
  throw new Error(`Inventory limit reached: ${endpoint}`);
}
export function publicationFiles(pr, request = api) {
  // GitHub serves at most 3,000 PR files. Bind the full inventory to the PR's
  // declared count, including exactly-full pages; never accept truncation.
  const detail = Number.isSafeInteger(pr.changed_files) ? pr : request(`repos/${repo}/pulls/${pr.number}`);
  if (!Number.isSafeInteger(detail.changed_files) || detail.changed_files < 1 || detail.changed_files > 3000) {
    throw new Error(`PR #${pr.number} file inventory exceeds the complete GitHub API bound`);
  }
  const files = [];
  for (let page = 1; files.length < detail.changed_files; page++) {
    const batch = request(`repos/${repo}/pulls/${pr.number}/files?per_page=100&page=${page}`);
    if (!Array.isArray(batch) || !batch.length || batch.length > 100) throw new Error('Incomplete publication file inventory');
    files.push(...batch);
  }
  if (files.length !== detail.changed_files || new Set(files.map(f => f.filename)).size !== files.length) {
    throw new Error('Incomplete or duplicate publication file inventory');
  }
  return files;
}
// A retry re-enters the original pinned workflow, including its independent
// prior-attempt write guard. Never dispatch a new sync or retry an ambiguous POST.
export function retryPublicationRead(push, runs, request) {
  const eligible = run => run?.id === push.id && Number.isSafeInteger(run.id) && run.id > 0
    && run.run_attempt === 1 && run.event === 'push' && run.status === 'completed' && run.conclusion === 'failure'
    && run.head_branch === 'main' && run.head_repository?.full_name === repo
    && run.path === '.github/workflows/sync-to-supabase.yml'
    && /^[a-f0-9]{40}$/.test(run.head_sha) && run.head_sha === push.head_sha;
  if (!eligible(push) || !Number.isFinite(Date.parse(push.created_at)) || runs.some(r => r.id !== push.id && (r.status !== 'completed'
    || !(Date.parse(r.created_at) < Date.parse(push.created_at))))) return false;
  const endpoint = `repos/${repo}/actions/runs/${push.id}`;
  const { jobs, total_count } = request(`${endpoint}/attempts/1/jobs?per_page=100`);
  if (!Array.isArray(jobs) || total_count !== jobs.length || !jobs.every(j =>
    j.run_id === push.id && j.run_attempt === 1 && j.head_sha === push.head_sha
    && j.status === 'completed' && j.conclusion === (j.name === 'sync' ? 'failure' : 'skipped'))) return false;
  const sync = jobs.filter(j => j.name === 'sync');
  if (sync.length !== 1 || !Array.isArray(sync[0].steps)) return false;
  const expected = [
    ['Guard provider write against workflow reruns', 'success'],
    ['Wait for authoritative publication completion', 'failure'],
    ['Confirm exhausted publication reads before provider write', 'success'],
    ['Sync skills to Supabase', 'skipped'],
    ['Upload provider-complete synced slugs artifact', 'skipped'],
    ['Notify skillstore - Published submissions', 'skipped'],
  ];
  for (const [name, conclusion] of expected) {
    const steps = sync[0].steps.filter(s => s.name === name);
    if (steps.length !== 1 || steps[0].conclusion !== conclusion) return false;
  }
  if (!eligible(request(endpoint))) return false;
  request(`${endpoint}/rerun-failed-jobs`, {});
  return true;
}

// Only retry explicit, pre-mutation source availability failures.
// Run it alone so a persistent 503 never rejects the next healthy batch.
function sourceOutage(failure) {
  // curl.se/libcurl/c/libcurl-errors.html: DNS/connect, timeout, empty
  // reply, send/receive. Never reinterpret a denial or TLS failure as downtime.
  return failure.state === 'failure' && failure.creator?.id === 254047988
    && failure.creator.login === 'ai-skill-store[bot]'
    && /^https:\/\/github\.com\/aiskillstore\/marketplace\/actions\/runs\/[1-9][0-9]*$/.test(failure.target_url)
    && /^No publication mutations: Source distribution verification unavailable \(HTTP (?:(?:429|50[0234]); curl exit 22|(?:unknown|2[0-9]{2}); curl exit (?:6|7|28|52|55|56))\)$/.test(failure.description);
}

// The caller scopes history to one approval and validator. Require distinct
// trusted runs throughout; a newer 503 must not mask an earlier rule failure.
function sourceRecheckAt(history) {
  if (!history.length) return null;
  const runs = new Set();
  let latest = 0;
  for (const status of history) {
    const time = Date.parse(status.created_at);
    if (!sourceOutage(status) || !Number.isFinite(time) || runs.has(status.target_url)) return null;
    runs.add(status.target_url);
    latest = Math.max(latest, time);
  }
  // 15, 30, 60, 120, 240 minutes, then at most once per six hours.
  return latest + Math.min(360, 15 * 2 ** (history.length - 1)) * 60_000;
}

export function retryableSourcePreflight(history, now) {
  const due = sourceRecheckAt(history);
  return due !== null && now >= due;
}

// Keep untrusted status text out of Actions commands.
function preflightHint(status) {
  if (status.description === 'No publication mutations: merged PR changed-file evidence does not match the exact first-parent pending diff') {
    return 'Compare both rename paths with git diff --no-renames against the first parent; resubmit the current roots with exact evidence.';
  }
  if (status.description?.endsWith(' partial re-audit must change both SKILL.md and skill-report.json')) {
    return 'For a partial content re-audit, submit both SKILL.md and skill-report.json from a new immutable source revision.';
  }
  return 'Inspect the merge commit status before resubmission.';
}

// A push workflow can be missing from the Actions list. Changes outside skills/
// (including pending-only cleanup) do not require a new provider sync.
export function pushCoversSkills(push, currentSha, read) {
  if (!/^[0-9a-f]{40}$/.test(push?.head_sha) || !/^[0-9a-f]{40}$/.test(currentSha)) return false;
  const root = read(`git/trees/${push.head_sha}`);
  return root.truncated === false && root.tree.some(t => t.path === 'skills' && t.type === 'tree' && t.sha === currentSha);
}

export function main(request = api, readJobLog = readPublicationJobLog) {
  const live = process.argv.includes('--apply');
  // Retry just the failed inventory GET once. Never replay the planner or a dispatch.
  const readInventory = endpoint => {
    try { return request(endpoint); } catch (error) {
      if (!/TLS handshake timeout|dial tcp[^\n]*i\/o timeout|connect: (connection|operation) timed out/i.test(String(error.stderr))) throw error;
      return request(endpoint);
    }
  };
  const tree = request(`repos/${repo}/git/trees/main`);
  if (tree.truncated !== false) return reportContinuation('blocked', 'Cannot verify an incomplete main tree');
  const skills = tree.tree.find(t => t.path === 'skills' && t.type === 'tree');
  const pending = tree.tree.find(t => t.path === 'pending');
  const inventory = pending ? readInventory(`repos/${repo}/git/trees/${pending.sha}?recursive=1`) : { tree: [] };
  if (inventory.truncated) throw new Error('Truncated pending inventory');
  const reports = new Map(inventory.tree.filter(t => t.path.endsWith('/skill-report.json'))
    .map(t => [`pending/${t.path}`, t.sha]));
  // Fail closed for the entire continuation, rather than skipping a candidate
  // whose old reservations/effects have not been reconciled. No dispatch here.
  for (const [reportPath, blobSha] of reports) assertPublicationReportNotHeld(reportPath, blobSha);
  // Check dependencies before the expensive PR/file inventory on every wakeup.
  // Only the completion event of the exact failed sync may request a retry.
  const syncRuns = request(`repos/${repo}/actions/workflows/sync-to-supabase.yml/runs?per_page=100`).workflow_runs;
  if (syncRuns.some(r => r.status !== 'completed')) {
    const active = syncRuns.filter(r => r.status !== 'completed');
    if (active.some(r => Date.now() - Date.parse((r.status === 'queued' ? r.updated_at : r.run_started_at) || r.created_at) > 60 * 60_000)) {
      throw new Error(`Provider sync stalled over 60 minutes: ${active.map(r => r.id).join(', ')}; inspect scoring locks and unfinished stages`);
    }
    return reportContinuation('waiting', 'Waiting for provider sync to finish before publishing another batch', { runIds: active.map(r => r.id) });
  }
  const lastPush = syncRuns.filter(r => r.event === 'push')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!lastPush) return reportContinuation('blocked', 'No provider push sync baseline in recent runs');
  const coversMain = () => pushCoversSkills(lastPush, skills?.sha, path => request(`repos/${repo}/${path}`));
  if (lastPush.conclusion !== 'success'
    && !recoveredPushSync(lastPush, syncRuns, request)) {
    if (live && process.env.COMPLETED_SYNC_ID === String(lastPush.id)
      && coversMain() && retryPublicationRead(lastPush, syncRuns, request)) {
      return reportContinuation('waiting', `Requested one retry of sync ${lastPush.id} after exhausted reads before provider write`, { runIds: [lastPush.id] });
    }
    return reportContinuation('blocked', `Previous push sync ${lastPush.id} is ${lastPush.conclusion}; inspect its effects and complete verified reconciliation before continuing`, { runIds: [lastPush.id] });
  }
  for (const workflow of ['on-pr-merge.yml', 'publish-approved-batch.yml']) {
    const active = request(`repos/${repo}/actions/workflows/${workflow}/runs?per_page=100`).workflow_runs.filter(r => r.status !== 'completed');
    if (active.length) return reportContinuation('waiting', `Waiting for ${workflow}`, { runIds: active.map(r => r.id) });
  }
  if (!coversMain()) {
    return reportContinuation('blocked', `Push sync ${lastPush.id} does not cover the current skills tree. Inspect missing or delayed sync before continuing.`, { runIds: [lastPush.id] });
  }
  if (!pending) return reportContinuation('idle', 'No pending skills');
  if (!reports.size) return reportContinuation('blocked', 'Pending contains entries without a skill report. Inspect remaining files.');
  const owners = new Map();
  const skillCounts = new Map();
  const oversized = new Map();
  // Stop when every CURRENT pending report has an exact merged owner. Scanning
  // the entire closed-PR history first always hits the 1000-item bound here.
  for (let page = 1; page <= 10 && owners.size < reports.size; page++) {
    const batch = readInventory(`repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`);
    for (const pr of batch.filter(trustedMerged).sort((a, b) => b.merged_at.localeCompare(a.merged_at))) {
      const files = publicationFiles(pr, readInventory);
      skillCounts.set(pr.number, files.filter(f => f.filename.endsWith('/skill-report.json')).length);
      if (skillCounts.get(pr.number) > maxBatchSkills) {
        oversized.set(pr.number, files.map(({filename, sha, status}) => ({filename, sha, status})));
      }
      for (const file of files) {
        if (reports.get(file.filename) === file.sha && !owners.has(file.filename)) {
          owners.set(file.filename, pr);
        }
      }
      if (owners.size === reports.size) break;
    }
    if (batch.length < 100) break;
  }
  const unmatched = [...reports.keys()].filter(p => !owners.has(p));
  if (unmatched.length) console.error(`::warning::Pending reports need provenance inspection: ${unmatched.join(', ')}`);
  const candidates = [...new Set(owners.values())].filter(publicationInScope).sort((a, b) => a.merged_at.localeCompare(b.merged_at));
  console.log(JSON.stringify({ pending: reports.size, candidates: candidates.map(p => p.number), unmatched }));
  const evidence = batchEvidenceReader({ request: path => request(`repos/${repo}/${path}`), readJobLog });
  const selected = [];
  const dispatchPart = ({ number, part, digest, count }) => {
    const inputs = { pr_numbers: String(number), reviewed_part: part, batch_id: digest };
    if (live) request(`repos/${repo}/actions/workflows/publish-approved-batch.yml/dispatches`, { ref: 'main', inputs });
    return reportContinuation(live ? 'dispatched' : 'ready', `Reviewed part ${part} of #${number}`, {
      prNumbers: [number], skillCount: count,
    });
  };
  let isolated;
  const rejected = [];
  const held = [];
  const hold = (number, reason) => {
    held.push(number);
    console.warn(`::warning::#${number}: ${reason}; reconcile before replay. Independent approvals can continue.`);
  };
  let skillCount = 0;
  candidatesLoop: for (const candidate of candidates) {
    const count = skillCounts.get(candidate.number);
    if (!count) throw new Error('Submission has no publication skills');
    // Scope reservation failures to this exact PR. Shared writer, provider,
    // ownership and inventory gates above still fail closed for the queue.
    const { correlation, digest } = publicationIdentity(candidate);
    let pr, refs, statuses, reconciled, choice;
    try {
      pr = readInventory(`repos/${repo}/pulls/${candidate.number}`);
      if (publicationIdentity(pr).digest !== digest) throw new Error('Changed approval identity');
      refs = request(`repos/${repo}/git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${digest}/`);
      statuses = pages(`repos/${repo}/commits/${pr.merge_commit_sha}/statuses`, request);
      reconciled = reconcilePrepushReservations({ refs, statuses, digest, merge: pr.merge_commit_sha, prNumber: pr.number },
        evidence);
      choice = chooseAttempt({ refs, ...reconciled, digest, merge: pr.merge_commit_sha, now: Date.now() });
    } catch {
      // Never include untrusted API/log output in Actions commands.
      hold(candidate.number, 'unverified receiver or reservation evidence');
      continue;
    }
    for (const proof of reconciled.proofs) console.log(JSON.stringify({ prepushReconciliation: proof, prNumber: pr.number }));
    if (choice.wait) {
      hold(pr.number, choice.wait);
      continue;
    }
    if (count > maxBatchSkills) {
      const read = path => request(`repos/${repo}/${path}`);
      let approval;
      try {
        approval = splitApproval(pr, oversized.get(pr.number));
        if (approval.roots) verifySplitCommits(approval, read);
      } catch {
        hold(pr.number, 'unverified split identity or inventory');
        continue;
      }
      if (!refs.length && pr.merge_commit_sha === approval.merge) {
        let nextPart, retryPart = false;
        for (const part of partNumbers(approval)) {
          const { digest: partDigest } = partIdentity(approval, part);
          try {
            const partRefs = read(`git/matching-refs/tags/agentcrew-dispatch-outbox/publication/${partDigest}/`);
            const history = statuses.filter(s => s.context === preflightContext(partDigest));
            if (history.length && sourceRecheckAt(history) === null) throw new Error('Rejected part');
            if (partRefs.length || statuses.some(s => s.context === `agentcrew/publication/${partDigest}` || s.context.startsWith(`agentcrew/publication-attempt/${partDigest}/`))) {
              if (nextPart) throw new Error('Out-of-order part receipt');
              completedPartReceipt(approval, part, partRefs, statuses, read);
            } else if (history.length) {
              // Only the first untouched part may re-enter validation. A
              // completed prefix still requires every original receipt above.
              if (nextPart) throw new Error('Out-of-order preflight');
              if (!retryableSourcePreflight(history, Date.now())) {
                rejected.push(pr.number);
                console.warn(`::warning::#${pr.number}: part ${part} waiting for automatic isolated source recheck.`);
                continue candidatesLoop;
              }
              nextPart = part;
              retryPart = true;
            } else if (!nextPart) nextPart = part;
          } catch {
            hold(pr.number, `unverified part ${part} receipt`);
            continue candidatesLoop;
          }
        }
        // Bind the remaining suffix to exact pending report owners. Never
        // renumber the original inventory after one or more parts disappear.
        if (approval.roots && !approval.roots.every((root, i) => {
          const path = root + '/skill-report.json';
          return nextPart && i >= (Number(nextPart) - 1) * maxBatchSkills
            ? owners.get(path) === candidate : !reports.has(path);
        })) {
          hold(pr.number, 'pending split ownership changed');
          continue;
        }
        if (nextPart && pr.head.sha === approval.head && pr.base.sha === approval.base && count === approval.skills
          && !statuses.some(s => s.context === preflightContext(digest))) {
          const candidatePart = { number: pr.number, part: nextPart, digest: partIdentity(approval, nextPart).digest,
            count: Math.min(maxBatchSkills, approval.skills - (Number(nextPart) - 1) * maxBatchSkills) };
          if (retryPart) {
            isolated ??= candidatePart;
            continue;
          }
          if (selected.length) break;
          return dispatchPart(candidatePart);
        }
      }
      rejected.push(pr.number);
      console.warn(`::warning::#${pr.number}: ${count} Skills; split identity, preflight or reservation requires inspection. Independent approvals can continue.`);
      continue;
    }
    // Never retry a preflight over an unresolved reservation.
    const preflights = statuses.filter(s => s.context === preflightContext(digest));
    if (preflights.length) {
      if (!refs.length && retryableSourcePreflight(preflights, Date.now())) {
        isolated ??= { number: pr.number, correlation, count };
        continue;
      }
      rejected.push(pr.number);
      const hint = !refs.length && sourceRecheckAt(preflights) !== null
        ? 'Source verification unavailable; waiting for automatic isolated recheck.'
        : preflightHint(preflights[0]);
      console.warn(`::warning::#${pr.number}: frozen publication preflight rejected. ${hint} Other independent approvals can continue.`);
      continue;
    }
    // A validator upgrade invalidates an old rejection, not the evidence
    // of an outage. Never put its first recheck back in a healthy batch.
    if (!preflights.length && statuses.some(s =>
      /^agentcrew\/publication-preflight\/[a-f0-9]{64}$/.test(s.context) && sourceOutage(s))) {
      isolated ??= { number: pr.number, correlation, count };
      continue;
    }
    if (skillCount + count > maxBatchSkills || selected.length === 25) break;
    selected.push({ number: pr.number, correlation });
    skillCount += count;
  }
  if (!selected.length && isolated) {
    if (isolated.part) return dispatchPart(isolated);
    selected.push(isolated);
    skillCount = isolated.count;
  }
  if (selected.length) {
    const inputs = { pr_numbers: selected.map(p => p.number).join(','), batch_id: batchIdentity(selected.map(p => p.correlation)) };
    if (live) request(`repos/${repo}/actions/workflows/publish-approved-batch.yml/dispatches`, { ref: 'main', inputs });
    console.log(`${live ? 'Dispatched' : 'Would dispatch'} ${skillCount} skills: ${JSON.stringify(inputs)}; receiver owns durable reservations`);
    return reportContinuation(live ? 'dispatched' : 'ready', 'Receiver owns durable reservations and final publication validation', { prNumbers: selected.map(p => p.number), skillCount });
  }
  return reportContinuation('blocked', `Remaining pending skills require inspection; no safe fresh dispatch. ${unmatched.length} reports lack verified ownership; ${rejected.length} PRs were rejected before mutation; ${held.length} held for reconciliation.`, { prNumbers: [...held, ...rejected] });
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const result = main();
  if (result.outcome === 'blocked' && process.argv.includes('--apply')) process.exitCode = 1;
}
