export type ProductRelease = {
  version: `v${string}`;
  date: string;
  changes: string[];
};

export const GUI_VERSION = "1.46.2";
export const CLI_VERSION = "1.3.0";
export const ZOMINAI_VERSION = "1.11.0";

export const GUI_CHANGELOG: ProductRelease[] = [
  { version: "v1.46.2", date: "2026-11-30", changes: ["Disabled Zo Functions in Demo Mode."] },
  { version: "v1.46.1", date: "2026-11-27", changes: ["Warm ZominAI again when reopening chat after the local model has gone idle."] },
  {
    version: "v1.46.0",
    date: "2026-08-12",
    changes: ["Added the authenticated Zo Drive MCP endpoint and presented GUI, CLI, and MCP as three interfaces to the same private Drive."]
  },
  {
    version: "v1.45.1",
    date: "2026-08-05",
    changes: ["Recorded demo sign-in attempts rejected while Demo Mode is off in the super-admin audit trail."]
  },
  {
    version: "v1.45.0",
    date: "2026-08-05",
    changes: ["Upgraded Demo Mode to an isolated writable 1 GB sandbox with manual reset, emergency session termination, credential protection, and an account-wide audit trail."]
  },
  {
    version: "v1.44.0",
    date: "2026-08-05",
    changes: ["Added a super-admin Demo Mode that enforces a reversible 1 GB account-wide storage cap across the browser, API, and CLI."]
  },
  {
    version: "v1.43.2",
    date: "2026-07-30",
    changes: ["Moved the public Zo Drive walkthrough to YouTube for more reliable playback."]
  },
  {
    version: "v1.43.1",
    date: "2026-07-25",
    changes: ["Fixed the public Zo Drive walkthrough video so hosted browsers receive it as a playable MP4."]
  },
  {
    version: "v1.43.0",
    date: "2026-07-24",
    changes: ["Added a public architecture page explaining Zo Drive's stack, Zo Computer ownership model, external CLI access, and Shared Drive cluster flow."]
  },
  {
    version: "v1.42.26",
    date: "2026-07-24",
    changes: ["Consolidated the release history into durable product milestones and removed repetitive visual-tweak notes."]
  },
  {
    version: "v1.42.25",
    date: "2026-07-24",
    changes: ["Completed the cobalt landing experience with an animated remote-access terminal, source link, and a clear six-product ownership story.", "Reworked Zo Shared Drives with nested folder views, a compact share-or-join workflow, full-width workspace, and a Zo Transfer-style collaboration header."]
  },
  {
    version: "v1.42.0",
    date: "2026-07-23",
    changes: ["Added the selectable six-product suite, ownership comparison, remote CLI access guidance, and product walkthroughs to the landing page."]
  },
  {
    version: "v1.38.0",
    date: "2026-07-22",
    changes: ["Added Shared Drive offline cache, folder lifecycle controls, User access roles, browser themes, and the ZominAI workspace with read-only Drive tools."]
  },
  {
    version: "v1.10.0",
    date: "2026-07-21",
    changes: ["Added persistent Zo Database runtimes and workspaces, scoped HTTPS access, Zo Functions, Zo Paste links, and Shared Drive pairing and permissions."]
  },
  {
    version: "v0.3.0",
    date: "2026-07-20",
    changes: ["Added scoped, revocable, expiry-aware device credentials in the API Keys workspace."]
  }
];

export const CLI_CHANGELOG: ProductRelease[] = [
  {
    version: "v1.3.0",
    date: "2026-07-22",
    changes: ["Added terminal command families for Zo Paste, Zo Transfer, Zo Shared Drives, Zo Databases, and Zo Functions, with CRUD operations and JSON output for automation."]
  },
  {
    version: "v1.2.0",
    date: "2026-07-20",
    changes: ["Added familiar Drive file operations, dry runs, progress reporting, file inspection, server-side copy and move, Trash-backed removal, and health checks."]
  },
  {
    version: "v1.1.0",
    date: "2026-07-20",
    changes: ["Added secure interactive configuration for the Zo Drive URL and a scoped device API key, stored with owner-only permissions."]
  },
  {
    version: "v1.0.0",
    date: "2026-07-20",
    changes: ["Replaced password-based terminal login with scoped, revocable per-device API keys."]
  }
];

export const ZOMINAI_CHANGELOG: ProductRelease[] = [
  { version: "v1.11.0", date: "2026-11-27", changes: ["Release model memory after 60 idle seconds and warm the selected model each time chat opens."] },
  {
    version: "v1.10.0",
    date: "2026-07-24",
    changes: ["Added owner-only managed installation and removal for the selected Bonsai model version, stored outside Drive quota."]
  },
  {
    version: "v1.9.0",
    date: "2026-07-23",
    changes: ["Added deterministic recursive Drive inventory summaries and model warm-up with explicit ready and retry states."]
  },
  {
    version: "v1.7.0",
    date: "2026-07-22",
    changes: ["Added authenticated time and Drive tools, streaming cancellation, reliable follow-up context, response-speed metadata, and retryable runtime failures."]
  },
  {
    version: "v1.5.0",
    date: "2026-07-22",
    changes: ["Added runtime-backed model selection, bounded custom system instructions, and authenticated read-only storage and file-count answers."]
  },
  {
    version: "v1.0.0",
    date: "2026-07-22",
    changes: ["Established the private local-AI product with a Bonsai runtime, browser-local chat history, and read-only Drive context."]
  }
];
