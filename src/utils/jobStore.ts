import type { Job, JobStatus } from "../types.js";

class JobStore {
  private jobs = new Map<string, Job>();

  set(job: Job): void {
    this.jobs.set(job.id, job);
  }

  get(id: string): Job | undefined {
    return this.jobs.get(id);
  }

  update(id: string, patch: Partial<Job>): Job | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const updated = { ...job, ...patch, updatedAt: new Date() };
    this.jobs.set(id, updated);
    return updated;
  }

  list(): Job[] {
    return [...this.jobs.values()].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
  }

  /** Clean up completed/errored jobs older than `maxAgeMs` (default 1h) */
  gc(maxAgeMs = 3_600_000): void {
    const cutoff = Date.now() - maxAgeMs;
    for (const [id, job] of this.jobs) {
      if (
        (job.status === "done" || job.status === "error") &&
        job.updatedAt.getTime() < cutoff
      ) {
        this.jobs.delete(id);
      }
    }
  }
}

export const jobStore = new JobStore();
