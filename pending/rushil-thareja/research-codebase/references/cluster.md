# From login node to GPU results

## Choose the execution path

Check the site's handbook and existing submission scripts first. Identify the scheduler,
account, permitted partitions, GPU types, time limit, quota and shared paths. On Slurm,
inspect `sinfo -o "%P %G %l %a"` and `squeue -u "$USER"`. A GPU name in inventory
doesn't guarantee access. Never SSH to a worker to bypass the queue.

| Context | Action |
|---|---|
| Login node | Edit, inspect queues and preview. Submit only within authorization. Keep training, dataset scans and GPU probes on workers. |
| Existing allocation | Check remaining time and assigned resources with `scontrol show job "$SLURM_JOB_ID"`. Use an allowed job step. Avoid nested submissions. |
| Dedicated workstation | Confirm ownership, visible devices and budget before local execution. |
| PBS, LSF, Kubernetes or another site | Use the site's native project template. Translate resource limits, logging and cancellation. The helper supports Slurm only. |
| Unknown | Prepare a preview. Resolve the site and allocation before running. |

## Size the run

Prefer the smallest permitted device that fits model, optimizer, activations and a safety margin.
Measure peak memory and throughput at the intended precision and sequence length on a small dev subset.
If memory runs out, reduce the microbatch or checkpoint activations before changing hardware.
Keep effective batch size fixed for a controlled comparison. Compare queue delay plus runtime and
GPU-hours per useful sample. A larger GPU can be slower to obtain or more expensive per result.
For heterogeneous comparisons, use separate jobs per GPU type and record actual device and software.

Budget the entire sweep including failed attempts. Two GPUs for 30 minutes consume up to one
GPU-hour of runtime per attempt. Verify site billing weights separately. Follow the project's
compute policy for quotas and paid resources. A wall limit bounds runtime, not the total bill.

## Submit from a shared project root

The skill's `scripts/gpu_job.py` needs Python 3.11+ and a Slurm site using GPU GRES.
Use a pinned, clean checkout that stays unchanged while queued. Verify the environment, dataset,
and output paths are available on the worker. Slurm may inherit your environment. Start from a
clean shell, follow site secret controls and never pass tokens on the command line or dump the environment.

```bash
python3 scripts/gpu_job.py 2026-12-16-batch-size \
  --partition gpu --gpu a100 --count 1 --minutes 10 --cpus 4 --memory-gb 16 \
  -- .venv/bin/python scripts/run_train.py --batch-size 32
```

Replace names and training command for your site. Omit `--gpu` for any allowed GPU.
`--memory-gb` requests host RAM. Add `--account` and `--qos` if needed.
Review the preview, then insert `--submit` before `--` to enqueue once. Record the returned job ID.
The helper requests one node and one task. For two GPUs on one node use `--count 2` and a
distributed program such as `.venv/bin/torchrun --standalone --nproc-per-node=2 scripts/run_train.py`
with one process per device. Check rank assignment and restrict shared writes to rank zero.
Requesting more devices alone does not parallelize code. For independent trials use separate
jobs or a site job array with a concurrency limit and unique per-task outputs.

For a permitted interactive smoke test, adapt
`srun --partition=gpu --gres=gpu:a100:1 --time=00:10:00 --pty bash -l`.
Inside the allocation check the framework sees the requested count and expected model before work.
Respect scheduler device mappings. Never override CUDA_VISIBLE_DEVICES. Exit when done.

## Monitor and recover

- Use `squeue -j JOBID` for pending reasons and `sacct -j JOBID --format=JobID,State,ExitCode,Elapsed,AllocTRES,MaxRSS`
  for accounting where enabled. MaxRSS measures host memory. Collect GPU peak memory from the framework.
- Logs go to `experiments/<run>/raw/<jobid>.log`. Write checkpoints and metrics under the exported
  `RUN_DIR` (a separate raw subdirectory per job). Save progress atomically on shared storage.
- Cancel only the intended job with `scancel JOBID`. Check terminal state and logs before resubmitting.
  After preemption or timeout, verify checkpoint, code, seed, data and remaining budget before resuming.
- A job ID confirms submission only. Verify exit status, complete metrics and sample counts before
  merging variants into one entry. Include job IDs, requested and observed devices, environment,
  wall time and actual quota or cost. Keep site-sensitive details out of public reports.

[Slurm GPU resources](https://slurm.schedmd.com/gres.html) · [sbatch options](https://slurm.schedmd.com/sbatch.html)
