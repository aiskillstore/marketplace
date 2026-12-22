export const successfulPush = {
  id: 901, event: 'push', status: 'completed', conclusion: 'success',
  head_sha: 'b'.repeat(40), created_at: '2026-11-05T00:00:00Z',
};
export const publicationRoot = (...entries) => ({
  truncated: false,
  tree: [{ path: 'skills', type: 'tree', sha: 'e'.repeat(40) }, ...entries],
});
