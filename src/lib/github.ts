import "server-only";

const headers = (): HeadersInit => ({
  Accept: "application/vnd.github+json",
  "User-Agent": "smatech-lms",
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
});

export function parseGithubUser(url: string): string | null {
  const m = url.trim().match(/^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39})\/?$/);
  return m ? m[1] : null;
}

export function parseGithubRepo(url: string): { owner: string; repo: string } | null {
  const m = url
    .trim()
    .match(/^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/);
  return m ? { owner: m[1], repo: m[2] } : null;
}

/** Checks the GitHub profile exists and the repo exists and is public. Returns an error message or null. */
export async function checkGithub(profileUrl: string, repoUrl: string): Promise<string | null> {
  const user = parseGithubUser(profileUrl);
  if (!user) return "GitHub profile must look like https://github.com/your-username";
  const repo = parseGithubRepo(repoUrl);
  if (!repo) return "Course repo must look like https://github.com/your-username/repo-name";

  try {
    const u = await fetch(`https://api.github.com/users/${user}`, { headers: headers(), cache: "no-store" });
    if (u.status === 404) return `GitHub user "${user}" was not found`;
    const r = await fetch(`https://api.github.com/repos/${repo.owner}/${repo.repo}`, {
      headers: headers(),
      cache: "no-store",
    });
    if (r.status === 404)
      return `Repo ${repo.owner}/${repo.repo} was not found or is private. Make it public so your mentor can review it.`;
    if (r.ok) {
      const data = (await r.json()) as { private?: boolean };
      if (data.private) return "Your course repo is private. Make it public so your mentor can review it.";
    }
    // Rate-limited or GitHub down: don't block signup.
    return null;
  } catch {
    return null;
  }
}
