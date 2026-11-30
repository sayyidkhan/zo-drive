import { Hono } from "hono";
import type { Context } from "hono";
import { cors } from "hono/cors";
import { Readable } from "node:stream";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import type { ZominAiInstallationStatus } from "./zominai/local-zominai-model-manager.js";

import { InvalidApiKeyRateLimiter } from "./auth/invalid-api-key-rate-limiter.js";
import { LocalAuthStore } from "./auth/local-auth-store.js";
import { LocalApiKeyStore, type ApiKeyScope } from "./auth/local-api-key-store.js";
import { SessionService } from "./auth/session.js";
import { LocalShareStore, type StoredShare } from "./sharing/local-share-store.js";
import { LocalFormStore, type PublishedForm } from "./forms/local-form-store.js";
import { DatabaseEngineNotInstalledError, DatabaseImportError, DatabaseQueryError, LocalDatabaseStore, isDatabaseEngineId } from "./databases/local-database-store.js";
import { LocalDatabaseApiKeyStore, type DatabaseApiKeyScope } from "./databases/local-database-api-key-store.js";
import { LocalFunctionStore } from "./functions/local-function-store.js";
import { LocalClusterCache } from "./clusters/local-cluster-cache.js";
import { LocalClusterStore } from "./clusters/local-cluster-store.js";
import { LocalAuditStore } from "./audit/local-audit-store.js";
import { handleZoDriveMcpRequest } from "./mcp.js";
import { LocalDriveStorage, NativeFileVersionConflictError, StorageQuotaConfigurationError, StorageQuotaExceededError, TrashRestoreConflictError, UnsafeDrivePathError } from "./storage/local-drive-storage.js";
import {
  accountMemberCreateSchema,
  accountMemberUpdateSchema,
  changeSharePasscodeSchema,
  clusterInvitationSchema,
  clusterMountSchema,
  clusterMountTokenSchema,
  clusterPeerUpdateSchema,
  createApiKeySchema,
  createDatabaseApiKeySchema,
  createDatabaseSchema,
  createFolderSchema,
  createNativeFileSchema,
  createShareSchema,
  credentialsSchema,
  databaseExecuteSchema,
  databaseQuerySchema,
  databaseRowsQuerySchema,
  deleteAccountSchema,
  functionCreateSchema,
  functionIdSchema,
  functionRunSchema,
  functionUpdateSchema,
  listQuerySchema,
  passwordChangeSchema,
  publishFormSchema,
  renameFolderSchema,
  sharedPasteContentSchema,
  submitFormResponseSchema,
  updateDatabaseImportSettingsSchema,
  updateFileSchema,
  updateNativeFileSchema,
  updateSharedPasteSchema,
  updateDemoModeSchema,
  updateStorageQuotaSchema,
  usernameSchema,
  zominAiChatSchema,
  zominAiModelVersionSchema,
  zominAiWarmupSchema
} from "./request-schemas.js";

export type UserResolver = (request: Request) => string | null | Promise<string | null>;

type CreateAppOptions = {
  storage: LocalDriveStorage;
  resolveUserId: UserResolver;
  allowedOrigin?: string;
  auth?: {
    store: LocalAuthStore;
    sessions: SessionService;
    secureCookies: boolean;
  };
  apiKeys?: LocalApiKeyStore;
  invalidApiKeyRateLimiter?: InvalidApiKeyRateLimiter;
  sharing?: LocalShareStore;
  forms?: LocalFormStore;
  databases?: LocalDatabaseStore;
  databaseApiKeys?: LocalDatabaseApiKeyStore;
  functions?: LocalFunctionStore;
  clusters?: LocalClusterStore;
  clusterCache?: LocalClusterCache;
  audit?: LocalAuditStore;
  maxDatabaseImportBytes?: number;
  trustProxy?: boolean;
  zominAi?: {
    canManage?: (userId: string) => Promise<boolean>;
    endpoint: string;
    fetch?: typeof fetch;
    management?: { install(version: string): Promise<void>; status(): Promise<ZominAiInstallationStatus>; uninstall(version: string): Promise<void> };
    model: string;
  };
};

export function createApp({ storage, resolveUserId, allowedOrigin, auth, apiKeys, invalidApiKeyRateLimiter = new InvalidApiKeyRateLimiter(), sharing, forms, databases = new LocalDatabaseStore(storage.root), databaseApiKeys = new LocalDatabaseApiKeyStore({ root: storage.root }), functions = new LocalFunctionStore(storage.root, auth?.store), clusters = new LocalClusterStore({ root: storage.root }), clusterCache = new LocalClusterCache({ root: storage.root, maxBytes: 1024 * 1024 * 1024 }), audit = new LocalAuditStore({ root: storage.root }), maxDatabaseImportBytes = Number.MAX_SAFE_INTEGER, trustProxy = false, zominAi }: CreateAppOptions) {
  const app = new Hono();
  const recordAudit = async (event: Parameters<LocalAuditStore["record"]>[0]) => {
    try {
      await audit.record(event);
    } catch (error) {
      console.error("Could not persist Zo Drive audit event", error);
    }
  };
  const sessionUser = async (request: Request) => {
    if (!auth) return null;
    const payload = auth.sessions.payloadFromRequest(request);
    if (!payload || !(await auth.store.isSessionCurrent(payload.userId, payload.sessionVersion))) return null;
    return auth.store.findById(payload.userId);
  };
  const dataOwner = async (request: Request, requiredAccess: "read" | "write") => {
    const userId = await resolveUserId(request);
    if (!userId || !auth) return userId;
    const browserUser = await sessionUser(request);
    if (auth.sessions.payloadFromRequest(request) && !browserUser) return null;
    const user = browserUser ?? await auth.store.findById(userId);
    if (!user) return null;
    if (user.isDemo) {
      const ownerId = await auth.store.accountOwnerIdFor(user.id, "read");
      if (!ownerId || !(await storage.getDemoMode({ userId: ownerId })).enabled) return null;
      await ensureDemoSandbox(user.id);
    }
    return auth.store.dataOwnerIdFor(user.id, requiredAccess);
  };
  const resolveAuthenticatedUser = async (request: Request) => {
    const userId = await resolveUserId(request);
    if (!userId || !auth) return userId;
    if (auth.sessions.payloadFromRequest(request) && !(await sessionUser(request))) return null;
    return (await auth.store.findById(userId))?.id ?? null;
  };
  const resolveActiveUser: UserResolver = async (request) => {
    return dataOwner(request, request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS" ? "read" : "write");
  };
  const resolveReadUser: UserResolver = async (request) => {
    return dataOwner(request, "read");
  };
  const demoStatus = async (ownerUserId: string) => {
    const status = await storage.getDemoMode({ userId: ownerUserId });
    const demo = auth ? await auth.store.getDemoAccount(ownerUserId) : null;
    if (status.enabled && demo) await ensureDemoSandbox(demo.id);
    const usage = demo ? await storage.getUsage({ userId: demo.id }) : null;
    return { ...status, demoAccountExists: Boolean(demo), sandboxUsedBytes: usage?.usedBytes ?? 0, sandboxFileCount: usage?.fileCount ?? 0 };
  };
  const seedDemoSandbox = async (demoUserId: string) => {
    await storage.write({ userId: demoUserId, key: "Welcome to Zo Drive.md", content: Buffer.from("# Welcome to Zo Drive\n\nThis is synthetic demo data. Upload, edit, share, and delete files freely; a super-admin can reset this sandbox at any time.\n"), contentType: "text/markdown" });
    await storage.write({ userId: demoUserId, key: "Example Projects/Product launch checklist.md", content: Buffer.from("# Product launch checklist\n\n- Review the demo workspace\n- Upload a sample asset\n- Create a share link\n- Test search and Trash\n"), contentType: "text/markdown" });
  };
  const ensureDemoSandbox = async (demoUserId: string) => {
    const usage = await storage.getUsage({ userId: demoUserId });
    if (usage.usedBytes <= 1024 * 1024 * 1024 && usage.quotaBytes !== 1024 * 1024 * 1024) {
      await storage.setQuota({ userId: demoUserId, quotaBytes: 1024 * 1024 * 1024 });
    }
    if (usage.fileCount === 0) await seedDemoSandbox(demoUserId);
  };
  const resetDemoSandbox = async (demoUserId: string) => {
    await auth?.store.revokeSessions(demoUserId);
    await sharing?.removeByOwner(demoUserId);
    await forms?.removeByOwner(demoUserId);
    await databases.removeByOwner(demoUserId);
    await databaseApiKeys.removeByOwner(demoUserId);
    await functions.removeByOwner(demoUserId);
    await apiKeys?.removeByOwner(demoUserId);
    await clusters.removeByOwner(demoUserId);
    await storage.removeUser({ userId: demoUserId });
    await storage.setQuota({ userId: demoUserId, quotaBytes: 1024 * 1024 * 1024 });
    await seedDemoSandbox(demoUserId);
  };
  if (allowedOrigin) {
    const corsOptions = { credentials: true, origin: allowedOrigin };
    app.use("/objects/*", cors(corsOptions));
    app.use("/objects", cors(corsOptions));
    app.use("/folders", cors(corsOptions));
    app.use("/native-files", cors(corsOptions));
    app.use("/native-files/*", cors(corsOptions));
    app.use("/zominai", cors(corsOptions));
    app.use("/zominai/*", cors(corsOptions));
    app.use("/usage", cors(corsOptions));
    app.use("/usage/*", cors(corsOptions));
    app.use("/stars", cors(corsOptions));
    app.use("/stars/*", cors(corsOptions));
    app.use("/trash", cors(corsOptions));
    app.use("/trash/*", cors(corsOptions));
    app.use("/auth/*", cors(corsOptions));
    app.use("/api-keys", cors(corsOptions));
    app.use("/api-keys/*", cors(corsOptions));
    app.use("/shares", cors(corsOptions));
    app.use("/shares/*", cors(corsOptions));
    app.use("/settings/*", cors(corsOptions));
    app.use("/audit", cors(corsOptions));
    app.use("/shared/*", cors(corsOptions));
    app.use("/forms", cors(corsOptions));
    app.use("/forms/*", cors(corsOptions));
    app.use("/public/forms/*", cors(corsOptions));
    app.use("/databases", cors(corsOptions));
    app.use("/databases/*", cors(corsOptions));
    app.use("/functions", cors(corsOptions));
    app.use("/functions/*", cors(corsOptions));
    app.use("/public/functions/*", cors(corsOptions));
    app.use("/clusters", cors(corsOptions));
    app.use("/clusters/*", cors(corsOptions));
  }

  app.use("*", async (context, next) => {
    const client = invalidDeviceKeyClient(context.req.raw, trustProxy);
    if (!client) return await next();

    const retryAfter = invalidApiKeyRateLimiter.retryAfterSeconds(client);
    if (retryAfter > 0) return rateLimited(context, retryAfter);

    await next();
    if (context.res.status === 401) {
      const nextRetryAfter = invalidApiKeyRateLimiter.recordFailure(client);
      if (nextRetryAfter > 0) context.res = rateLimited(context, nextRetryAfter);
      return;
    }
    if (context.res.status < 400) invalidApiKeyRateLimiter.clear(client);
  });

  app.use("*", async (context, next) => {
    const method = context.req.method.toUpperCase();
    const actorUserId = await resolveAuthenticatedUser(context.req.raw);
    await next();
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(method) || context.req.path.startsWith("/auth/login") || context.req.path === "/mcp") return;
    await recordAudit({
      actorUserId,
      action: `${method} ${context.req.path}`,
      method,
      path: context.req.path,
      status: context.res.status,
      ipAddress: requestIp(context.req.raw, trustProxy),
      userAgent: context.req.header("user-agent")?.slice(0, 512) ?? null
    });
  });

  app.get("/health", (context) => context.json({ status: "ok" }));

  if (apiKeys) {
    app.all("/mcp", async (context) => {
      const readUserId = await apiKeys.userIdFromRequest(context.req.raw, "read");
      if (!readUserId) return unauthorized(context);
      return handleZoDriveMcpRequest({
        request: context.req.raw,
        storage,
        readUserId,
        requireWriteUser: () => apiKeys.userIdFromRequest(context.req.raw, "write"),
        onMutation: async (toolName) => recordAudit({
          actorUserId: readUserId,
          action: `MCP ${toolName}`,
          method: "POST",
          path: `/mcp/tools/${toolName}`,
          status: 200,
          ipAddress: requestIp(context.req.raw, trustProxy),
          userAgent: context.req.header("user-agent")?.slice(0, 512) ?? null
        }),
        onFileMoved: async (fromKey, toKey) => {
          await sharing?.renameKey({ ownerUserId: readUserId, fromKey, toKey });
          await forms?.renameKey({ ownerUserId: readUserId, fromKey, toKey });
        },
        onFileTrashed: async (key) => {
          await forms?.removeByKey({ ownerUserId: readUserId, key });
        }
      });
    });
  }

  if (zominAi) {
    const runtime = new URL(zominAi.endpoint);
    const runtimeFetch = zominAi.fetch ?? fetch;
    const runtimeUrl = (path: string) => new URL(path, runtime).toString();
    const listRuntimeModels = async (signal: AbortSignal): Promise<string[]> => {
      const response = await runtimeFetch(runtimeUrl("/v1/models"), { headers: { Accept: "application/json" }, signal });
      if (!response.ok) throw new Error("ZominAI model catalogue is unavailable");
      const body = await response.json() as { data?: Array<{ id?: unknown }> };
      return [...new Set((body.data ?? []).flatMap((item) => typeof item.id === "string" && item.id.trim() ? [item.id] : []))];
    };
    const requireRuntimeManager = async (request: Request) => {
      const userId = await requireUser(request, resolveAuthenticatedUser);
      return userId && zominAi.canManage && await zominAi.canManage(userId) ? userId : null;
    };
    if (zominAi.management) {
      app.get("/zominai/installation", async (context) => {
        if (!(await requireUser(context.req.raw, resolveReadUser))) return unauthorized(context);
        context.header("cache-control", "no-store");
        return context.json(await zominAi.management!.status());
      });
      app.post("/zominai/installation", async (context) => {
        if (!(await requireRuntimeManager(context.req.raw))) return context.json({ error: { code: "OWNER_REQUIRED", message: "Only the Zo Drive owner can install a ZominAI model." } }, 403);
        const parsed = zominAiModelVersionSchema.safeParse(await context.req.json().catch(() => null));
        if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Select the exact ZominAI model version to install." } }, 400);
        try { await zominAi.management!.install(parsed.data.version); return context.json({ accepted: true, version: parsed.data.version }, 202); } catch (error) { return context.json({ error: { code: "ZOMINAI_INSTALL_FAILED", message: error instanceof Error ? error.message : "Could not start the ZominAI installation." } }, 500); }
      });
      app.delete("/zominai/installation", async (context) => {
        if (!(await requireRuntimeManager(context.req.raw))) return context.json({ error: { code: "OWNER_REQUIRED", message: "Only the Zo Drive owner can remove a ZominAI model." } }, 403);
        const parsed = zominAiModelVersionSchema.safeParse(await context.req.json().catch(() => null));
        if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Specify the exact ZominAI model version to remove." } }, 400);
        try { await zominAi.management!.uninstall(parsed.data.version); return context.body(null, 204); } catch (error) { return context.json({ error: { code: "ZOMINAI_UNINSTALL_FAILED", message: error instanceof Error ? error.message : "Could not remove the ZominAI model." } }, 500); }
      });
    }

    app.get("/zominai/time", async (context) => {
      if (!(await requireUser(context.req.raw, resolveReadUser))) return unauthorized(context);
      const now = new Date();
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      context.header("cache-control", "no-store");
      return context.json({ iso: now.toISOString(), local: now.toLocaleString("en-GB", { dateStyle: "full", timeStyle: "long", timeZone }), timeZone });
    });

    app.get("/zominai/health", async (context) => {
      if (!(await requireUser(context.req.raw, resolveReadUser))) return unauthorized(context);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4_000);
      try {
        const models = await listRuntimeModels(controller.signal);
        const ready = models.length > 0;
        const model = models.includes(zominAi.model) ? zominAi.model : models[0] ?? zominAi.model;
        return context.json({ model, models, status: ready ? "ready" : "unavailable" }, ready ? 200 : 503);
      } catch {
        return context.json({ model: zominAi.model, models: [], status: "unavailable" }, 503);
      } finally {
        clearTimeout(timeout);
      }
    });

    app.post("/zominai/warmup", async (context) => {
      if (!(await requireUser(context.req.raw, resolveReadUser))) return unauthorized(context);
      const parsed = zominAiWarmupSchema.safeParse(await context.req.json().catch(() => ({})));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Select a valid ZominAI model" } }, 400);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 120_000);
      const abort = () => controller.abort();
      context.req.raw.signal.addEventListener("abort", abort, { once: true });
      try {
        const selectedModel = parsed.data.model ?? zominAi.model;
        if (selectedModel !== zominAi.model) {
          const models = await listRuntimeModels(controller.signal);
          if (!models.includes(selectedModel)) return context.json({ error: { code: "ZOMINAI_MODEL_UNAVAILABLE", message: "Select a model currently loaded by the private ZominAI runtime." } }, 400);
        }
        const response = await runtimeFetch(runtimeUrl("/v1/chat/completions"), {
          body: JSON.stringify({
            max_tokens: 1,
            messages: [{ content: "Reply with only: ready", role: "user" }],
            model: selectedModel,
            stream: false,
            temperature: 0
          }),
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          method: "POST",
          signal: controller.signal
        });
        if (!response.ok) return context.json({ error: { code: "ZOMINAI_UNAVAILABLE", message: "The private Bonsai runtime could not warm up." } }, 502);
        await response.arrayBuffer();
        return context.json({ model: selectedModel, status: "ready" });
      } catch {
        return context.json({ error: { code: "ZOMINAI_UNAVAILABLE", message: "The private Bonsai runtime could not warm up." } }, 503);
      } finally {
        clearTimeout(timeout);
        context.req.raw.signal.removeEventListener("abort", abort);
      }
    });

    app.post("/zominai/chat", async (context) => {
      if (!(await requireUser(context.req.raw, resolveReadUser))) return unauthorized(context);
      const parsed = zominAiChatSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a valid, bounded ZominAI chat request" } }, 400);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 300_000);
      const abort = () => controller.abort();
      context.req.raw.signal.addEventListener("abort", abort, { once: true });
      const cleanup = () => {
        clearTimeout(timeout);
        context.req.raw.signal.removeEventListener("abort", abort);
      };
      try {
        const selectedModel = parsed.data.model ?? zominAi.model;
        if (selectedModel !== zominAi.model) {
          const models = await listRuntimeModels(controller.signal);
          if (!models.includes(selectedModel)) {
            cleanup();
            return context.json({ error: { code: "ZOMINAI_MODEL_UNAVAILABLE", message: "Select a model currently loaded by the private ZominAI runtime." } }, 400);
          }
        }
        const runtimeRequest = () => runtimeFetch(runtimeUrl("/v1/chat/completions"), {
          body: JSON.stringify({ ...parsed.data, model: selectedModel, stream: parsed.data.stream ?? false }),
          headers: { Accept: parsed.data.stream ? "text/event-stream" : "application/json", "Content-Type": "application/json" },
          method: "POST",
          signal: controller.signal
        });
        if (parsed.data.stream) {
          const encoder = new TextEncoder();
          let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
          let closed = false;
          let heartbeat: ReturnType<typeof setInterval> | null = null;
          const body = new ReadableStream<Uint8Array>({
            start(streamController) {
              const enqueue = (value: Uint8Array) => {
                if (!closed) streamController.enqueue(value);
              };
              const close = () => {
                if (closed) return;
                closed = true;
                if (heartbeat) clearInterval(heartbeat);
                cleanup();
                streamController.close();
              };
              enqueue(encoder.encode(": zominai-stream-open\n\n"));
              heartbeat = setInterval(() => enqueue(encoder.encode(": zominai-keep-alive\n\n")), 5_000);
              void (async () => {
                try {
                  const response = await runtimeRequest();
                  if (!response.ok || !response.body) {
                    enqueue(encoder.encode(`event: zominai-error\ndata: ${JSON.stringify({ error: { code: "ZOMINAI_UNAVAILABLE", message: "The private Bonsai runtime rejected this request. Try a new chat or a shorter message." } })}\n\n`));
                    close();
                    return;
                  }
                  reader = response.body.getReader();
                  while (!closed) {
                    const chunk = await reader.read();
                    if (chunk.done) break;
                    enqueue(chunk.value);
                  }
                  close();
                } catch {
                  if (!closed && !controller.signal.aborted) {
                    enqueue(encoder.encode(`event: zominai-error\ndata: ${JSON.stringify({ error: { code: "ZOMINAI_UNAVAILABLE", message: "The private Bonsai runtime is unavailable. Try again shortly." } })}\n\n`));
                    close();
                  }
                }
              })();
            },
            async cancel(reason) {
              closed = true;
              if (heartbeat) clearInterval(heartbeat);
              controller.abort();
              cleanup();
              await reader?.cancel(reason);
            }
          });
          return new Response(body, { headers: { "cache-control": "no-store, no-transform", "content-type": "text/event-stream; charset=utf-8", "x-accel-buffering": "no" } });
        }
        const response = await runtimeRequest();
        if (!response.ok) {
          cleanup();
          return context.json({ error: { code: "ZOMINAI_UNAVAILABLE", message: "The private Bonsai runtime rejected this request. Try a new chat or a shorter message." } }, 502);
        }
        const body = await response.arrayBuffer();
        cleanup();
        return new Response(body, { headers: { "content-type": "application/json", "cache-control": "no-store" } });
      } catch {
        cleanup();
        return context.json({ error: { code: "ZOMINAI_UNAVAILABLE", message: "The private Bonsai runtime is unavailable. Try again shortly." } }, 503);
      }
    });
  }

  if (auth) {
    app.get("/auth/status", async (context) => {
      const userId = await resolveAuthenticatedUser(context.req.raw);
      const user = userId ? await auth.store.findById(userId) : null;
      const demoOwnerId = await auth.store.getDemoAccountOwnerId();
      const demoEnabled = demoOwnerId ? (await storage.getDemoMode({ userId: demoOwnerId })).enabled : false;
      return context.json({
        authenticated: Boolean(user),
        registrationAllowed: !(await auth.store.hasUsers()),
        user,
        demoAccount: demoEnabled ? await auth.store.getDemoAccountCredentials() : null
      });
    });

    app.post("/auth/register", async (context) => {
      const parsed = credentialsSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a username and a password of at least 6 characters" } }, 400);

      const user = await auth.store.registerInitialUser(parsed.data);
      if (!user) return context.json({ error: { code: "REGISTRATION_CLOSED", message: "An owner account already exists. Please sign in." } }, 403);
      context.header("set-cookie", auth.sessions.cookieHeader(auth.sessions.create(user.id, await auth.store.sessionVersionFor(user.id)), auth.secureCookies));
      return context.json({ user }, 201);
    });

    app.post("/auth/login", async (context) => {
      const parsed = credentialsSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_CREDENTIALS", message: "Username or password is incorrect" } }, 401);

      const user = await auth.store.authenticate(parsed.data);
      if (!user) {
        await recordAudit({ actorUserId: null, action: "LOGIN_FAILED", method: "POST", path: "/auth/login", status: 401, ipAddress: requestIp(context.req.raw, trustProxy), userAgent: context.req.header("user-agent")?.slice(0, 512) ?? null });
        return context.json({ error: { code: "INVALID_CREDENTIALS", message: "Username or password is incorrect" } }, 401);
      }
      if (user.isDemo) {
        const ownerId = await auth.store.accountOwnerIdFor(user.id, "read");
        if (!ownerId || !(await storage.getDemoMode({ userId: ownerId })).enabled) {
          await recordAudit({ actorUserId: user.id, action: "LOGIN_FAILED", method: "POST", path: "/auth/login", status: 403, ipAddress: requestIp(context.req.raw, trustProxy), userAgent: context.req.header("user-agent")?.slice(0, 512) ?? null });
          return context.json({ error: { code: "DEMO_MODE_OFF", message: "Demo Mode is not currently available" } }, 403);
        }
      }
      const sessionToken = auth.sessions.create(user.id, await auth.store.sessionVersionFor(user.id));
      context.header("set-cookie", auth.sessions.cookieHeader(sessionToken, auth.secureCookies));
      await recordAudit({ actorUserId: user.id, action: "LOGIN_SUCCEEDED", method: "POST", path: "/auth/login", status: 200, ipAddress: requestIp(context.req.raw, trustProxy), userAgent: context.req.header("user-agent")?.slice(0, 512) ?? null });
      return context.json({ user });
    });

    app.post("/auth/logout", (context) => {
      context.header("set-cookie", auth.sessions.clearCookieHeader(auth.secureCookies));
      return context.body(null, 204);
    });

    app.patch("/auth/profile", async (context) => {
      const userId = await resolveAuthenticatedUser(context.req.raw);
      if (!userId) return unauthorized(context);
      if (await auth.store.isDemoAccount(userId)) return context.json({ error: { code: "DEMO_ACCOUNT_PROTECTED", message: "Demo account sign-in details are managed by a super user" } }, 403);
      const parsed = usernameSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Username must be 3–32 letters, numbers, underscores, or hyphens" } }, 400);
      const nextUserId = parsed.data.username.trim().toLowerCase();
      if (await auth.store.isAccountOwner(userId)) {
        await storage.renameUser({ fromUserId: userId, toUserId: nextUserId });
        await sharing?.renameOwner({ fromUserId: userId, toUserId: nextUserId });
        await forms?.renameOwner({ fromUserId: userId, toUserId: nextUserId });
        await databases.renameOwner({ fromUserId: userId, toUserId: nextUserId });
        await databaseApiKeys.renameOwner({ fromUserId: userId, toUserId: nextUserId });
        await functions.renameOwner({ fromUserId: userId, toUserId: nextUserId });
        await apiKeys?.renameOwner({ fromUserId: userId, toUserId: nextUserId });
        await clusters.renameOwner({ fromUserId: userId, toUserId: nextUserId });
      }
      const user = await auth.store.renameUser(userId, nextUserId);
      if (!user) return context.json({ error: { code: "PROFILE_UPDATE_FAILED", message: "Could not update the username" } }, 409);
      context.header("set-cookie", auth.sessions.cookieHeader(auth.sessions.create(user.id, await auth.store.sessionVersionFor(user.id)), auth.secureCookies));
      return context.json({ user });
    });

    app.post("/auth/password", async (context) => {
      const userId = await resolveAuthenticatedUser(context.req.raw);
      if (!userId) return unauthorized(context);
      if (await auth.store.isDemoAccount(userId)) return context.json({ error: { code: "DEMO_ACCOUNT_PROTECTED", message: "Demo account sign-in details are managed by a super user" } }, 403);
      const parsed = passwordChangeSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Passwords must have at least 6 characters" } }, 400);
      if (!(await auth.store.changePassword(userId, parsed.data.currentPassword, parsed.data.newPassword))) {
        return context.json({ error: { code: "INVALID_CREDENTIALS", message: "Your current password is incorrect" } }, 401);
      }
      return context.body(null, 204);
    });

    app.delete("/auth/account", async (context) => {
      const userId = await resolveAuthenticatedUser(context.req.raw);
      if (!userId) return unauthorized(context);
      if (!(await auth.store.isAccountOwner(userId))) return context.json({ error: { code: "OWNER_REQUIRED", message: "Only the original account owner can delete this Drive" } }, 403);
      const parsed = deleteAccountSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter your password and DELETE MY DRIVE to permanently delete this account" } }, 400);
      if (!(await auth.store.verifyPasswordForUser(userId, parsed.data.password))) {
        return context.json({ error: { code: "INVALID_CREDENTIALS", message: "Your current password is incorrect" } }, 401);
      }
      await storage.removeUser({ userId });
      await sharing?.removeByOwner(userId);
      await forms?.removeByOwner(userId);
      await databases.removeByOwner(userId);
      await databaseApiKeys.removeByOwner(userId);
      await functions.removeByOwner(userId);
      await apiKeys?.removeByOwner(userId);
      await clusters.removeByOwner(userId);
      await auth.store.removeAccount(userId);
      context.header("set-cookie", auth.sessions.clearCookieHeader(auth.secureCookies));
      return context.body(null, 204);
    });

    app.get("/auth/users", async (context) => {
      const userId = await requireBrowserUser(context.req.raw, auth);
      if (!userId) return unauthorized(context);
      if (!(await auth.store.canManageUsers(userId))) return context.json({ error: { code: "FORBIDDEN", message: "Only super users can manage account access" } }, 403);
      return context.json({ members: await auth.store.listAccountMembers(userId) });
    });

    app.post("/auth/users", async (context) => {
      const userId = await requireBrowserUser(context.req.raw, auth);
      if (!userId) return unauthorized(context);
      const parsed = accountMemberCreateSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a unique username, password, role, and access level" } }, 400);
      const member = await auth.store.createAccountMember(userId, parsed.data);
      if (!member) return context.json({ error: { code: "USER_CREATE_FAILED", message: "Only super users can add unique account members, and each Drive can have one demo account" } }, 409);
      return context.json(member, 201);
    });

    app.patch("/auth/users/:id", async (context) => {
      const userId = await requireBrowserUser(context.req.raw, auth);
      if (!userId) return unauthorized(context);
      const parsed = accountMemberUpdateSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Choose a role or access level" } }, 400);
      const member = await auth.store.updateAccountMember(userId, context.req.param("id"), parsed.data);
      if (member === "forbidden") return context.json({ error: { code: "ACCOUNT_PROTECTED", message: "Owner and demo account access restrictions cannot be changed" } }, 403);
      if (!member) return context.json({ error: { code: "NOT_FOUND", message: "User not found or access cannot be managed" } }, 404);
      return context.json(member);
    });

    app.delete("/auth/users/:id", async (context) => {
      const userId = await requireBrowserUser(context.req.raw, auth);
      if (!userId) return unauthorized(context);
      const member = await auth.store.findById(context.req.param("id"));
      const result = await auth.store.removeAccountMember(userId, context.req.param("id"));
      if (result === "forbidden") return context.json({ error: { code: "OWNER_PROTECTED", message: "The original owner cannot be removed" } }, 403);
      if (result === "not_found") return context.json({ error: { code: "NOT_FOUND", message: "User not found or access cannot be managed" } }, 404);
      if (member?.isDemo) {
        await sharing?.removeByOwner(member.id);
        await forms?.removeByOwner(member.id);
        await databases.removeByOwner(member.id);
        await databaseApiKeys.removeByOwner(member.id);
        await functions.removeByOwner(member.id);
        await apiKeys?.removeByOwner(member.id);
        await clusters.removeByOwner(member.id);
        await storage.removeUser({ userId: member.id });
      }
      return context.body(null, 204);
    });

    app.get("/settings/demo-mode", async (context) => {
      const userId = await requireBrowserUser(context.req.raw, auth);
      if (!userId) return unauthorized(context);
      if (!(await auth.store.canManageUsers(userId))) return context.json({ error: { code: "FORBIDDEN", message: "Only super users can manage Demo Mode" } }, 403);
      const ownerUserId = await auth.store.accountOwnerIdFor(userId, "read");
      if (!ownerUserId) return context.json({ error: { code: "FORBIDDEN", message: "Demo Mode is unavailable for this account" } }, 403);
      return context.json(await demoStatus(ownerUserId));
    });

    app.put("/settings/demo-mode", async (context) => {
      const userId = await requireBrowserUser(context.req.raw, auth);
      if (!userId) return unauthorized(context);
      if (!(await auth.store.canManageUsers(userId))) return context.json({ error: { code: "FORBIDDEN", message: "Only super users can manage Demo Mode" } }, 403);
      const ownerUserId = await auth.store.accountOwnerIdFor(userId, "read");
      if (!ownerUserId) return context.json({ error: { code: "FORBIDDEN", message: "Demo Mode is unavailable for this account" } }, 403);
      const parsed = updateDemoModeSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Choose whether Demo Mode is on or off" } }, 400);
      const demo = await auth.store.getDemoAccount(userId);
      if (!demo) return context.json({ error: { code: "DEMO_ACCOUNT_REQUIRED", message: "Create a demo account in User access before enabling Demo Mode" } }, 409);
      if (parsed.data.enabled) {
        const usage = await storage.getUsage({ userId: demo.id });
        if (usage.usedBytes > 1024 * 1024 * 1024) return context.json({ error: { code: "DEMO_SANDBOX_TOO_LARGE", message: "Reset demo data or reduce the sandbox below 1 GB before enabling Demo Mode" } }, 409);
        await ensureDemoSandbox(demo.id);
      } else {
        await auth.store.revokeSessions(demo.id);
      }
      await storage.setDemoMode({ userId: ownerUserId, enabled: parsed.data.enabled });
      return context.json(await demoStatus(ownerUserId));
    });

    app.post("/settings/demo-mode/reset", async (context) => {
      const userId = await requireBrowserUser(context.req.raw, auth);
      if (!userId) return unauthorized(context);
      if (!(await auth.store.canManageUsers(userId))) return context.json({ error: { code: "FORBIDDEN", message: "Only super users can reset demo data" } }, 403);
      const ownerUserId = await auth.store.accountOwnerIdFor(userId, "read");
      const demo = await auth.store.getDemoAccount(userId);
      if (!ownerUserId || !demo) return context.json({ error: { code: "DEMO_ACCOUNT_REQUIRED", message: "Create a demo account before resetting demo data" } }, 409);
      await resetDemoSandbox(demo.id);
      return context.json(await demoStatus(ownerUserId));
    });

    app.delete("/settings/demo-mode/sessions", async (context) => {
      const userId = await requireBrowserUser(context.req.raw, auth);
      if (!userId) return unauthorized(context);
      if (!(await auth.store.canManageUsers(userId))) return context.json({ error: { code: "FORBIDDEN", message: "Only super users can end demo sessions" } }, 403);
      const demo = await auth.store.getDemoAccount(userId);
      if (!demo) return context.json({ error: { code: "DEMO_ACCOUNT_REQUIRED", message: "Create a demo account before ending demo sessions" } }, 409);
      await auth.store.revokeSessions(demo.id);
      return context.body(null, 204);
    });

    app.get("/audit", async (context) => {
      const userId = await requireBrowserUser(context.req.raw, auth);
      if (!userId) return unauthorized(context);
      if (!(await auth.store.canManageUsers(userId))) return context.json({ error: { code: "FORBIDDEN", message: "Only super users can view the audit trail" } }, 403);
      return context.json({ events: await audit.list() });
    });

    if (apiKeys) {
      app.get("/api-keys", async (context) => {
        if (await isDemoBrowserRequest(context.req.raw, auth)) return demoCredentialUnavailable(context);
        const userId = await requireAccountManager(context.req.raw, auth);
        if (!userId) return unauthorized(context);
        return context.json({ keys: await apiKeys.list(userId) });
      });

      app.post("/api-keys", async (context) => {
        if (await isDemoBrowserRequest(context.req.raw, auth)) return demoCredentialUnavailable(context);
        const userId = await requireAccountManager(context.req.raw, auth);
        if (!userId) return unauthorized(context);
        const parsed = createApiKeySchema.safeParse(await context.req.json().catch(() => null));
        if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a key name, scope, and valid expiry" } }, 400);
        if (parsed.data.expiresAt && new Date(parsed.data.expiresAt).getTime() <= Date.now()) return context.json({ error: { code: "INVALID_REQUEST", message: "Expiry must be in the future" } }, 400);
        return context.json(await apiKeys.create({ ownerUserId: userId, ...parsed.data, scopes: parsed.data.scopes as ApiKeyScope[] }), 201);
      });

      app.delete("/api-keys/:id", async (context) => {
        if (await isDemoBrowserRequest(context.req.raw, auth)) return demoCredentialUnavailable(context);
        const userId = await requireAccountManager(context.req.raw, auth);
        if (!userId) return unauthorized(context);
        if (!(await apiKeys.revoke({ id: context.req.param("id"), ownerUserId: userId }))) return context.json({ error: { code: "NOT_FOUND", message: "API key not found" } }, 404);
        return context.body(null, 204);
      });
    }

    if (sharing) {
      app.get("/shares", async (context) => {
        const userId = await requireUser(context.req.raw, resolveActiveUser);
        if (!userId) return unauthorized(context);
        const shares = await Promise.all((await sharing.listByOwner(userId)).map((share) => describeShare(storage, share)));
        return context.json({ shares: shares.filter((share): share is NonNullable<typeof share> => share !== null) });
      });

      app.post("/shares", async (context) => {
        const userId = await requireUser(context.req.raw, resolveActiveUser);
        if (!userId) return unauthorized(context);
        const parsed = createShareSchema.safeParse(await context.req.json().catch(() => null));
        if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a valid file, share setting, and optional expiry" } }, 400);
        if (parsed.data.expiresAt && new Date(parsed.data.expiresAt).getTime() <= Date.now()) return context.json({ error: { code: "INVALID_REQUEST", message: "Expiry must be in the future" } }, 400);
        const file = await storage.read({ userId, key: parsed.data.key });
        if (parsed.data.editable && file.nativeType !== "paste") {
          return context.json({ error: { code: "INVALID_REQUEST", message: "Only Zo Pastes can be shared for editing" } }, 400);
        }
        const share = await sharing.create({ ...parsed.data, ownerUserId: userId, expiresAt: parsed.data.expiresAt ?? null });
        const described = await describeShare(storage, share);
        return context.json(described, 201);
      });

      app.patch("/shares/:id/passcode", async (context) => {
        const userId = await requireUser(context.req.raw, resolveActiveUser);
        if (!userId) return unauthorized(context);
        const parsed = changeSharePasscodeSchema.safeParse(await context.req.json().catch(() => null));
        if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a valid passcode" } }, 400);
        const share = await sharing.updatePasscode({ id: context.req.param("id"), ownerUserId: userId, passcode: parsed.data.passcode });
        if (!share) return context.json({ error: { code: "NOT_FOUND", message: "Passcode-protected share link not found" } }, 404);
        return context.json(await describeShare(storage, share));
      });

      app.delete("/shares/:id", async (context) => {
        const userId = await requireUser(context.req.raw, resolveActiveUser);
        if (!userId) return unauthorized(context);
        if (!(await sharing.remove({ id: context.req.param("id"), ownerUserId: userId }))) return context.json({ error: { code: "NOT_FOUND", message: "Share link not found" } }, 404);
        return context.body(null, 204);
      });
    }

    if (forms) {
      app.post("/forms", async (context) => {
        const userId = await requireUser(context.req.raw, resolveActiveUser);
        if (!userId) return unauthorized(context);
        const parsed = publishFormSchema.safeParse(await context.req.json().catch(() => null));
        if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Select a valid Zo Form" } }, 400);
        const file = await storage.read({ userId, key: parsed.data.key });
        if (file.nativeType !== "form") return context.json({ error: { code: "INVALID_REQUEST", message: "Only Zo Forms can be published" } }, 400);
        const published = await forms.publish({ ownerUserId: userId, key: parsed.data.key });
        const form = await describePublishedForm(storage, published);
        return form ? context.json(form, 201) : context.json({ error: { code: "NOT_FOUND", message: "Form not found" } }, 404);
      });

      app.get("/forms/:id/responses", async (context) => {
        const userId = await requireUser(context.req.raw, resolveActiveUser);
        if (!userId) return unauthorized(context);
        const responses = await forms.listResponses({ formId: context.req.param("id"), ownerUserId: userId });
        if (!responses) return context.json({ error: { code: "NOT_FOUND", message: "Published form not found" } }, 404);
        return context.json({ responses: responses.map(({ id, submittedAt, answers }) => ({ id, submittedAt, answers })) });
      });
    }
  }

  if (forms) {
    app.get("/public/forms/:id", async (context) => {
      const published = await forms.find(context.req.param("id"));
      if (!published) return context.json({ error: { code: "NOT_FOUND", message: "Form not found" } }, 404);
      const form = await describePublishedForm(storage, published);
      return form ? context.json(form) : context.json({ error: { code: "NOT_FOUND", message: "Form not found" } }, 404);
    });

    app.post("/public/forms/:id/responses", async (context) => {
      const published = await forms.find(context.req.param("id"));
      if (!published) return context.json({ error: { code: "NOT_FOUND", message: "Form not found" } }, 404);
      const form = await describePublishedForm(storage, published);
      if (!form) return context.json({ error: { code: "NOT_FOUND", message: "Form not found" } }, 404);
      if (!form.settings.acceptingResponses) return context.json({ error: { code: "RESPONSES_CLOSED", message: "This form is not accepting responses" } }, 403);
      const parsed = submitFormResponseSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success || !isValidFormResponse(form, parsed.success ? parsed.data.answers : {})) return context.json({ error: { code: "INVALID_RESPONSE", message: "Complete every required question with a valid answer" } }, 400);
      const response = await forms.addResponse({ formId: published.id, answers: parsed.data.answers });
      if (!response) return context.json({ error: { code: "NOT_FOUND", message: "Form not found" } }, 404);
      return context.json({ id: response.id, submittedAt: response.submittedAt, answers: response.answers }, 201);
    });
  }

  if (sharing) {
    app.get("/shared/:id/content", async (context) => {
      const share = await sharing.findActive(context.req.param("id"));
      if (!share) return context.json({ error: { code: "NOT_FOUND", message: "Share link not found or expired" } }, 404);
      if (!(await sharing.verifyPasscode(share, context.req.header("x-zo-drive-share-passcode")))) return context.json({ error: { code: "PASSCODE_REQUIRED", message: "A valid share passcode is required" } }, 401);
      const object = await storage.read({ userId: share.ownerUserId, key: share.key });
      return new Response(Readable.toWeb(storage.createReadStream(object.filePath)) as ReadableStream, { headers: { "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(object.name)}`, "content-length": object.size.toString(), "content-type": object.contentType } });
    });

    app.get("/shared/:id/paste", async (context) => {
      const share = await sharing.findActive(context.req.param("id"));
      if (!share) return context.json({ error: { code: "NOT_FOUND", message: "Share link not found or expired" } }, 404);
      if (!share.editable) return context.json({ error: { code: "READ_ONLY", message: "This paste link is view-only" } }, 403);
      if (!(await sharing.verifyPasscode(share, context.req.header("x-zo-drive-share-passcode")))) return context.json({ error: { code: "PASSCODE_REQUIRED", message: "A valid share passcode is required" } }, 401);
      const object = await storage.read({ userId: share.ownerUserId, key: share.key });
      if (object.nativeType !== "paste") return context.json({ error: { code: "NOT_FOUND", message: "Editable paste not found" } }, 404);
      const parsed = sharedPasteContentSchema.safeParse(JSON.parse(await readFile(object.filePath, "utf8")));
      if (!parsed.success) return context.json({ error: { code: "INVALID_PASTE", message: "This paste has an unsupported format" } }, 422);
      return context.json({ content: parsed.data, revision: pasteRevision(parsed.data) });
    });

    app.put("/shared/:id/paste", async (context) => {
      const share = await sharing.findActive(context.req.param("id"));
      if (!share) return context.json({ error: { code: "NOT_FOUND", message: "Share link not found or expired" } }, 404);
      if (!share.editable) return context.json({ error: { code: "READ_ONLY", message: "This paste link is view-only" } }, 403);
      if (!(await sharing.verifyPasscode(share, context.req.header("x-zo-drive-share-passcode")))) return context.json({ error: { code: "PASSCODE_REQUIRED", message: "A valid share passcode is required" } }, 401);
      const parsed = updateSharedPasteSchema.safeParse(await context.req.json().catch(() => null));
      if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Send valid paste content and its current version" } }, 400);
      await storage.updateNativeFileIfUnchanged({ userId: share.ownerUserId, key: share.key, content: parsed.data.content, expectedRevision: parsed.data.expectedRevision });
      return context.json({ content: parsed.data.content, revision: pasteRevision(parsed.data.content) });
    });

    app.get("/shared/:id", async (context) => {
      const share = await sharing.findActive(context.req.param("id"));
      if (!share) return context.json({ error: { code: "NOT_FOUND", message: "Share link not found or expired" } }, 404);
      const object = await storage.read({ userId: share.ownerUserId, key: share.key });
      return context.json({ id: share.id, name: object.name, size: object.size, contentType: object.contentType, access: share.access, editable: Boolean(share.editable), expiresAt: share.expiresAt, requiresPasscode: share.access === "passcode", updatedAt: object.updatedAt });
    });
  }

  app.post("/clusters/invitations", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const parsed = clusterInvitationSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Choose one Drive folder to share" } }, 400);
    await storage.list({ userId, prefix: parsed.data.folder });
    return context.json(await clusters.createInvitation({ ownerUserId: userId, folder: parsed.data.folder, role: parsed.data.role, recipient: parsed.data.recipient ?? null }), 201);
  });

  app.get("/clusters/invitations", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    return userId ? context.json({ invitations: await clusters.listPendingInvitations(userId) }) : unauthorized(context);
  });

  app.delete("/clusters/invitations/:id", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const removed = await clusters.removeInvitation({ ownerUserId: userId, id: context.req.param("id") });
    return removed ? context.body(null, 204) : context.json({ error: { code: "NOT_FOUND", message: "Pending pairing key not found" } }, 404);
  });

  app.post("/cluster/invitations/accept", async (context) => {
    const parsed = clusterMountTokenSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid cluster invitation" } }, 400);
    const invitationId = invitationIdFromToken(parsed.data.inviteToken);
    if (!invitationId) return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid cluster invitation" } }, 400);
    const accepted = await clusters.acceptInvitation({ id: invitationId, token: parsed.data.inviteToken });
    return accepted ? context.json(accepted, 201) : context.json({ error: { code: "INVITATION_UNAVAILABLE", message: "This invitation was used or expired" } }, 410);
  });

  app.post("/clusters/mounts", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const parsed = clusterMountSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a valid Zo Drive URL and cluster invitation" } }, 400);
    const remoteUrl = normaliseRemoteUrl(parsed.data.remoteUrl);
    if (!remoteUrl) return context.json({ error: { code: "INVALID_REQUEST", message: "Cluster peers must use an HTTP(S) URL" } }, 400);
    const response = await fetch(`${remoteUrl}/cluster/invitations/accept`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ inviteToken: parsed.data.inviteToken }) });
    if (!response.ok) return context.json({ error: { code: "PAIRING_FAILED", message: "The remote Zo Drive rejected this invitation" } }, 400);
    const remote = await response.json() as { peerId: string; peerKey: string; folder: string; role?: "viewer" | "editor"; recipient?: string | null; author?: string | null };
    return context.json(await clusters.addMount({ ownerUserId: userId, remoteUrl, remotePeerId: remote.peerId, remotePeerKey: remote.peerKey, folder: remote.folder, role: remote.role ?? "editor", recipient: remote.recipient ?? null, author: remote.author ?? null }), 201);
  });

  app.get("/clusters/peers", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    return userId ? context.json({ peers: await clusters.listPeers(userId) }) : unauthorized(context);
  });

  app.patch("/clusters/peers/:id", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const parsed = clusterPeerUpdateSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Choose Viewer or Editor access" } }, 400);
    const peer = await clusters.updatePeerRole({ ownerUserId: userId, id: context.req.param("id"), role: parsed.data.role });
    return peer ? context.json(peer) : context.json({ error: { code: "NOT_FOUND", message: "Shared folder access not found" } }, 404);
  });

  app.delete("/clusters/peers/:id", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const removed = await clusters.removePeerByOwner({ ownerUserId: userId, id: context.req.param("id") });
    return removed ? context.body(null, 204) : context.json({ error: { code: "NOT_FOUND", message: "Shared folder access not found" } }, 404);
  });

  app.get("/clusters/mounts", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    return userId ? context.json({ mounts: await clusters.listMounts(userId) }) : unauthorized(context);
  });

  app.get("/clusters/mounts/:id/objects", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const mount = await clusters.findMount({ ownerUserId: userId, id: context.req.param("id") });
    if (!mount) return context.json({ error: { code: "NOT_FOUND", message: "Cluster mount not found" } }, 404);
    try {
      const response = await forwardClusterRequest(mount, "/objects");
      if (!response.ok) {
        const cached = response.status >= 500 ? await cachedClusterManifestResponse(clusterCache, userId, mount.id) : null;
        if (cached) return cached;
        return context.json({ error: { code: "REMOTE_UNAVAILABLE", message: "Could not read this cluster mount" } }, 502);
      }
      const payload = await response.json() as { objects: unknown[] };
      void clusterCache.putManifest({ ownerUserId: userId, mountId: mount.id, objects: payload.objects }).catch((error) => console.error("Zo Shared Drive manifest cache failed", error));
      context.header("x-zo-drive-cluster-cache", "remote");
      return context.json(payload);
    } catch {
      const cached = await cachedClusterManifestResponse(clusterCache, userId, mount.id);
      if (cached) return cached;
      return context.json({ error: { code: "REMOTE_UNAVAILABLE", message: "Could not read this cluster mount" } }, 502);
    }
  });

  app.get("/clusters/mounts/:id/access", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const mount = await clusters.findMount({ ownerUserId: userId, id: context.req.param("id") });
    if (!mount) return context.json({ error: { code: "NOT_FOUND", message: "Cluster mount not found" } }, 404);
    return clusterProxyResponse(await forwardClusterRequest(mount, "/access"));
  });

  app.post("/clusters/mounts/:id/objects", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const mount = await clusters.findMount({ ownerUserId: userId, id: context.req.param("id") });
    if (!mount) return context.json({ error: { code: "NOT_FOUND", message: "Cluster mount not found" } }, 404);
    const response = await forwardClusterRequest(mount, "/objects", context.req.raw);
    if (response.ok) void clusterCache.invalidateMount({ ownerUserId: userId, mountId: mount.id }).catch((error) => console.error("Zo Shared Drive cache invalidation failed", error));
    return clusterProxyResponse(response);
  });

  app.post("/clusters/mounts/:id/folders", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const mount = await clusters.findMount({ ownerUserId: userId, id: context.req.param("id") });
    if (!mount) return context.json({ error: { code: "NOT_FOUND", message: "Cluster mount not found" } }, 404);
    const response = await forwardClusterRequest(mount, "/folders", context.req.raw);
    if (response.ok) void clusterCache.invalidateMount({ ownerUserId: userId, mountId: mount.id }).catch((error) => console.error("Zo Shared Drive cache invalidation failed", error));
    return clusterProxyResponse(response);
  });

  app.get("/clusters/mounts/:id/objects/*", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const id = context.req.param("id");
    const mount = await clusters.findMount({ ownerUserId: userId, id });
    if (!mount) return context.json({ error: { code: "NOT_FOUND", message: "Cluster mount not found" } }, 404);
    const key = clusterObjectKeyFromPath(context.req.path, `/clusters/mounts/${id}/objects/`);
    try {
      const response = await forwardClusterRequest(mount, `/objects/${encodeURIComponent(key)}`);
      if (!response.ok || !response.body) {
        if (response.status >= 500) {
          const cached = await cachedClusterFileResponse(clusterCache, userId, mount.id, key);
          if (cached) return cached;
        }
        return clusterProxyResponse(response);
      }
      const [clientBody, cacheBody] = response.body.tee();
      const headers = new Headers(response.headers);
      headers.set("x-zo-drive-cluster-cache", "remote");
      void clusterCache.putFile({
        ownerUserId: userId,
        mountId: mount.id,
        key,
        name: key.split("/").at(-1) ?? key,
        size: positiveHeaderNumber(response.headers.get("content-length")),
        contentType: response.headers.get("content-type") ?? "application/octet-stream",
        updatedAt: response.headers.get("last-modified") ?? new Date().toISOString(),
        body: cacheBody
      }).catch((error) => console.error("Zo Shared Drive file cache failed", error));
      return new Response(clientBody, { headers, status: response.status, statusText: response.statusText });
    } catch {
      const cached = await cachedClusterFileResponse(clusterCache, userId, mount.id, key);
      if (cached) return cached;
      return context.json({ error: { code: "REMOTE_UNAVAILABLE", message: "Could not read this cluster file" } }, 502);
    }
  });

  app.patch("/clusters/mounts/:id/objects/*", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const id = context.req.param("id");
    const mount = await clusters.findMount({ ownerUserId: userId, id });
    if (!mount) return context.json({ error: { code: "NOT_FOUND", message: "Cluster mount not found" } }, 404);
    const key = clusterObjectKeyFromPath(context.req.path, `/clusters/mounts/${id}/objects/`);
    const response = await forwardClusterRequest(mount, `/objects/${encodeURIComponent(key)}`, context.req.raw);
    if (response.ok) void clusterCache.invalidateMount({ ownerUserId: userId, mountId: mount.id }).catch((error) => console.error("Zo Shared Drive cache invalidation failed", error));
    return clusterProxyResponse(response);
  });

  app.delete("/clusters/mounts/:id/objects/*", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const id = context.req.param("id");
    const mount = await clusters.findMount({ ownerUserId: userId, id });
    if (!mount) return context.json({ error: { code: "NOT_FOUND", message: "Cluster mount not found" } }, 404);
    const key = clusterObjectKeyFromPath(context.req.path, `/clusters/mounts/${id}/objects/`);
    const response = await forwardClusterRequest(mount, `/objects/${encodeURIComponent(key)}`, context.req.raw);
    if (response.ok) void clusterCache.invalidateMount({ ownerUserId: userId, mountId: mount.id }).catch((error) => console.error("Zo Shared Drive cache invalidation failed", error));
    return clusterProxyResponse(response);
  });

  app.delete("/clusters/mounts/:id", async (context) => {
    const userId = await requireClusterOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const mount = await clusters.removeMount({ ownerUserId: userId, id: context.req.param("id") });
    if (!mount) return context.json({ error: { code: "NOT_FOUND", message: "Cluster mount not found" } }, 404);
    void clusterCache.invalidateMount({ ownerUserId: userId, mountId: mount.id }).catch((error) => console.error("Zo Shared Drive cache invalidation failed", error));
    await forwardClusterRequest(mount, "/disconnect", new Request("http://cluster.local", { method: "DELETE" })).catch(() => null);
    return context.body(null, 204);
  });

  app.get("/cluster/peers/:id/objects", async (context) => {
    const key = context.req.header("authorization")?.match(/^Bearer (zcs_[A-Za-z0-9_-]+)$/)?.[1];
    const peer = key ? await clusters.authorizePeer({ id: context.req.param("id"), key }) : null;
    if (!peer) return unauthorized(context);
    const objects = await storage.list({ userId: peer.ownerUserId, prefix: peer.folder });
    const prefix = `${peer.folder}/`;
    return context.json({ objects: objects.map((object) => ({ ...object, key: object.key.startsWith(prefix) ? object.key.slice(prefix.length) : object.key })) });
  });

  app.get("/cluster/peers/:id/access", async (context) => {
    const peer = await requireClusterPeer(context, clusters);
    return peer ? context.json({ role: peer.role }) : unauthorized(context);
  });

  app.post("/cluster/peers/:id/objects", async (context) => {
    const peer = await requireClusterPeer(context, clusters);
    if (!peer) return unauthorized(context);
    if (peer.role !== "editor") return clusterReadOnly(context);
    const fileName = decodeUploadHeader(context.req.header("x-zo-drive-file-name"));
    const path = decodeUploadHeader(context.req.header("x-zo-drive-path"));
    if (!fileName || fileName.length > 1_024 || path.length > 1_024 || !context.req.raw.body) return context.json({ error: { code: "INVALID_REQUEST", message: "A valid file and relative folder are required" } }, 400);
    const relativeKey = path ? `${path.replace(/\/$/, "")}/${fileName}` : fileName;
    const object = await storage.write({ userId: peer.ownerUserId, key: clusterScopedKey(peer.folder, relativeKey), contentType: context.req.header("content-type"), content: Readable.fromWeb(context.req.raw.body as import("node:stream/web").ReadableStream) });
    return context.json(clusterObjectForPeer(peer.folder, object), 201);
  });

  app.post("/cluster/peers/:id/folders", async (context) => {
    const peer = await requireClusterPeer(context, clusters);
    if (!peer) return unauthorized(context);
    if (peer.role !== "editor") return clusterReadOnly(context);
    const parsed = createFolderSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "A valid relative folder path is required" } }, 400);
    const folder = await storage.createFolder({ userId: peer.ownerUserId, key: clusterScopedKey(peer.folder, parsed.data.path) });
    return context.json({ ...folder, key: clusterRelativeKey(peer.folder, folder.key) }, 201);
  });

  app.get("/cluster/peers/:id/objects/*", async (context) => {
    const peer = await requireClusterPeer(context, clusters);
    if (!peer) return unauthorized(context);
    const key = clusterScopedKey(peer.folder, clusterObjectKeyFromPath(context.req.path, `/cluster/peers/${context.req.param("id")}/objects/`));
    const object = await storage.read({ userId: peer.ownerUserId, key });
    return new Response(Readable.toWeb(storage.createReadStream(object.filePath)) as ReadableStream, { headers: { "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(object.name)}`, "content-length": object.size.toString(), "content-type": object.contentType, "last-modified": object.updatedAt } });
  });

  app.patch("/cluster/peers/:id/objects/*", async (context) => {
    const peer = await requireClusterPeer(context, clusters);
    if (!peer) return unauthorized(context);
    if (peer.role !== "editor") return clusterReadOnly(context);
    const parsed = updateFileSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a valid file name or relative destination" } }, 400);
    const key = clusterScopedKey(peer.folder, clusterObjectKeyFromPath(context.req.path, `/cluster/peers/${context.req.param("id")}/objects/`));
    const object = parsed.data.copyTo
      ? await storage.copyFile({ userId: peer.ownerUserId, key, destination: clusterScopedKey(peer.folder, parsed.data.copyTo), overwrite: parsed.data.overwrite })
      : parsed.data.destination
        ? await storage.moveFile({ userId: peer.ownerUserId, key, destination: clusterScopedKey(peer.folder, parsed.data.destination) })
        : await storage.renameFile({ userId: peer.ownerUserId, key, name: parsed.data.name! });
    return context.json(clusterObjectForPeer(peer.folder, object));
  });

  app.delete("/cluster/peers/:id/objects/*", async (context) => {
    const peer = await requireClusterPeer(context, clusters);
    if (!peer) return unauthorized(context);
    if (peer.role !== "editor") return clusterReadOnly(context);
    const key = clusterScopedKey(peer.folder, clusterObjectKeyFromPath(context.req.path, `/cluster/peers/${context.req.param("id")}/objects/`));
    await storage.trash({ userId: peer.ownerUserId, key });
    await forms?.removeByKey({ ownerUserId: peer.ownerUserId, key });
    return context.body(null, 204);
  });

  app.delete("/cluster/peers/:id/disconnect", async (context) => {
    const key = context.req.header("authorization")?.match(/^Bearer (zcs_[A-Za-z0-9_-]+)$/)?.[1];
    if (!key || !(await clusters.removePeer({ id: context.req.param("id"), key }))) return unauthorized(context);
    return context.body(null, 204);
  });

  app.get("/folders", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) {
      return unauthorized(context);
    }
    const parsed = listQuerySchema.pick({ prefix: true }).safeParse(context.req.query());
    if (!parsed.success) {
      return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid folder query" } }, 400);
    }
    const folders = await storage.listFolders({ userId, ...parsed.data });
    return context.json({ folders });
  });

  app.get("/databases", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    return context.json({ databases: await databases.list(userId) });
  });

  app.get("/databases/engines", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    return context.json({ engines: await databases.listEngines(userId) });
  });

  app.post("/databases/engines/:engine/install", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const engine = context.req.param("engine");
    if (!isDatabaseEngineId(engine)) return context.json({ error: { code: "ENGINE_UNAVAILABLE", message: "This database engine is not in the catalog" } }, 404);
    return context.json(await databases.installEngine({ ownerUserId: userId, engine }));
  });

  app.post("/databases/engines/:engine/update", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const engine = context.req.param("engine");
    if (!isDatabaseEngineId(engine)) return context.json({ error: { code: "ENGINE_UNAVAILABLE", message: "This database engine is not in the catalog" } }, 404);
    return context.json(await databases.updateEngine({ ownerUserId: userId, engine }));
  });

  app.post("/databases", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const parsed = createDatabaseSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a database name of up to 80 characters" } }, 400);
    return context.json(await databases.create({ ownerUserId: userId, name: parsed.data.name, engine: parsed.data.engine }), 201);
  });

  app.get("/databases/settings", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const usage = await storage.getUsage({ userId });
    return context.json(await databases.getImportSettings({ ownerUserId: userId, maxImportLimitBytes: Math.min(maxDatabaseImportBytes, usage.quotaBytes) }));
  });

  app.put("/databases/settings", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const parsed = updateDatabaseImportSettingsSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a whole-number import limit in bytes" } }, 400);
    const usage = await storage.getUsage({ userId });
    return context.json(await databases.setImportLimit({ ownerUserId: userId, importLimitBytes: parsed.data.importLimitBytes, maxImportLimitBytes: Math.min(maxDatabaseImportBytes, usage.quotaBytes) }));
  });

  app.post("/databases/import", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const form = await context.req.formData().catch(() => null);
    const file = form?.get("file");
    const name = form?.get("name");
    if (!(file instanceof File) || typeof name !== "string" || !name.trim() || name.trim().length > 80) {
      return context.json({ error: { code: "INVALID_REQUEST", message: "Choose a SQLite file and database name of up to 80 characters" } }, 400);
    }
    const usage = await storage.getUsage({ userId });
    const settings = await databases.getImportSettings({ ownerUserId: userId, maxImportLimitBytes: Math.min(maxDatabaseImportBytes, usage.quotaBytes) });
    const effectiveLimit = Math.min(settings.importLimitBytes, usage.quotaAvailableBytes);
    if (file.size > effectiveLimit) return context.json({ error: { code: "DATABASE_IMPORT_ERROR", message: effectiveLimit < settings.importLimitBytes ? "This SQLite file exceeds your available Drive storage" : "This SQLite file exceeds your configured import limit" } }, 400);
    return context.json(await databases.import({ ownerUserId: userId, name: name.trim(), bytes: new Uint8Array(await file.arrayBuffer()), importLimitBytes: effectiveLimit }), 201);
  });

  app.delete("/databases/:id", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    if (!(await databases.remove({ ownerUserId: userId, id: context.req.param("id") }))) return context.json({ error: { code: "NOT_FOUND", message: "Database not found" } }, 404);
    await databaseApiKeys.removeByDatabase({ ownerUserId: userId, databaseId: context.req.param("id") });
    return context.body(null, 204);
  });

  app.get("/databases/:id/export", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const exported = await databases.export({ ownerUserId: userId, id: context.req.param("id") });
    context.header("content-type", "application/vnd.sqlite3");
    context.header("content-disposition", `attachment; filename="${exported.database.name.replaceAll(/[^a-zA-Z0-9_-]+/g, "-") || "database"}.sqlite"`);
    const body = new ArrayBuffer(exported.bytes.byteLength);
    new Uint8Array(body).set(exported.bytes);
    return context.body(body);
  });

  app.get("/databases/:id/api-keys", async (context) => {
    if (auth && await isDemoBrowserRequest(context.req.raw, auth)) return demoCredentialUnavailable(context);
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    await databases.get({ ownerUserId: userId, id: context.req.param("id") });
    return context.json({ keys: await databaseApiKeys.list({ ownerUserId: userId, databaseId: context.req.param("id") }) });
  });

  app.post("/databases/:id/api-keys", async (context) => {
    if (auth && await isDemoBrowserRequest(context.req.raw, auth)) return demoCredentialUnavailable(context);
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const parsed = createDatabaseApiKeySchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a key name, scope, and valid expiry" } }, 400);
    if (parsed.data.expiresAt && new Date(parsed.data.expiresAt).getTime() <= Date.now()) return context.json({ error: { code: "INVALID_REQUEST", message: "Expiry must be in the future" } }, 400);
    await databases.get({ ownerUserId: userId, id: context.req.param("id") });
    return context.json(await databaseApiKeys.create({ ownerUserId: userId, databaseId: context.req.param("id"), ...parsed.data, scopes: parsed.data.scopes as DatabaseApiKeyScope[] }), 201);
  });

  app.delete("/databases/:id/api-keys/:keyId", async (context) => {
    if (auth && await isDemoBrowserRequest(context.req.raw, auth)) return demoCredentialUnavailable(context);
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    if (!(await databaseApiKeys.revoke({ id: context.req.param("keyId"), ownerUserId: userId, databaseId: context.req.param("id") }))) return context.json({ error: { code: "NOT_FOUND", message: "Database API key not found" } }, 404);
    return context.body(null, 204);
  });

  app.get("/databases/:id/tables", async (context) => {
    const userId = await requireDatabaseUser(context.req.raw, context.req.param("id"), "read", resolveActiveUser, databaseApiKeys, auth);
    if (!userId) return unauthorized(context);
    return context.json({ tables: await databases.listTables({ ownerUserId: userId, id: context.req.param("id") }) });
  });

  app.get("/databases/:id/tables/:table/rows", async (context) => {
    const userId = await requireDatabaseUser(context.req.raw, context.req.param("id"), "read", resolveActiveUser, databaseApiKeys, auth);
    if (!userId) return unauthorized(context);
    const parsed = databaseRowsQuerySchema.safeParse(context.req.query());
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid table pagination" } }, 400);
    return context.json(await databases.listRows({ ownerUserId: userId, id: context.req.param("id"), table: context.req.param("table"), ...parsed.data }));
  });

  app.post("/databases/:id/query", async (context) => {
    const parsed = databaseQuerySchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter one valid SQL statement and up to 100 parameters" } }, 400);
    const userId = await requireDatabaseUser(context.req.raw, context.req.param("id"), databaseQueryScope(parsed.data.sql), resolveActiveUser, databaseApiKeys, auth);
    if (!userId) return unauthorized(context);
    return context.json(await databases.query({ ownerUserId: userId, id: context.req.param("id"), ...parsed.data }));
  });

  app.post("/databases/:id/execute", async (context) => {
    const parsed = databaseExecuteSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Provide a valid engine request of up to 1 MB" } }, 400);
    const userId = await requireDatabaseUser(context.req.raw, context.req.param("id"), databaseExecuteScope(parsed.data), resolveActiveUser, databaseApiKeys, auth);
    if (!userId) return unauthorized(context);
    return context.json(await databases.execute({ ownerUserId: userId, id: context.req.param("id"), request: parsed.data }));
  });

  app.post("/public/functions/:id/invoke", async (context) => {
    const id = context.req.param("id");
    if (!functionIdSchema.safeParse(id).success) return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid function id" } }, 400);
    const parsed = functionRunSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Provide a valid JSON input value" } }, 400);
    const found = await functions.findPublic(id);
    if (!found) return context.json({ error: { code: "NOT_FOUND", message: "Public function not found" } }, 404);
    const run = await functions.run({ ownerUserId: found.ownerUserId, id, input: parsed.data.input, trigger: "public" });
    if (!run) return context.json({ error: { code: "NOT_FOUND", message: "Public function not found" } }, 404);
    return context.json(run);
  });

  app.use("/functions/*", async (context, next) => {
    const userId = await resolveAuthenticatedUser(context.req.raw);
    if (userId && await auth?.store.isDemoAccount(userId)) {
      return context.json({ error: { code: "DEMO_FUNCTIONS_UNAVAILABLE", message: "Zo Functions are unavailable in Demo Mode" } }, 403);
    }
    await next();
  });

  app.get("/functions", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    return context.json({ functions: await functions.list(userId) });
  });

  app.post("/functions", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const parsed = functionCreateSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a name, supported runtime, source code, and valid UTC cron expression" } }, 400);
    return context.json(await functions.create({ ownerUserId: userId, ...parsed.data }), 201);
  });

  app.patch("/functions/:id", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const id = context.req.param("id");
    if (!functionIdSchema.safeParse(id).success) return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid function id" } }, 400);
    const parsed = functionUpdateSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Provide valid function settings and source code" } }, 400);
    const fn = await functions.update({ ownerUserId: userId, id, changes: parsed.data });
    if (!fn) return context.json({ error: { code: "NOT_FOUND", message: "Function not found" } }, 404);
    return context.json(fn);
  });

  app.delete("/functions/:id", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const id = context.req.param("id");
    if (!functionIdSchema.safeParse(id).success) return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid function id" } }, 400);
    if (!(await functions.remove({ ownerUserId: userId, id }))) return context.json({ error: { code: "NOT_FOUND", message: "Function not found" } }, 404);
    return context.body(null, 204);
  });

  app.get("/functions/:id/runs", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const id = context.req.param("id");
    if (!functionIdSchema.safeParse(id).success) return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid function id" } }, 400);
    if (!(await functions.find({ ownerUserId: userId, id }))) return context.json({ error: { code: "NOT_FOUND", message: "Function not found" } }, 404);
    return context.json({ runs: await functions.listRuns({ ownerUserId: userId, functionId: id }) });
  });

  app.post("/functions/:id/run", async (context) => {
    const userId = await requireDatabaseOwner(context.req.raw, resolveActiveUser, auth);
    if (!userId) return unauthorized(context);
    const id = context.req.param("id");
    if (!functionIdSchema.safeParse(id).success) return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid function id" } }, 400);
    const parsed = functionRunSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Provide a valid JSON input value" } }, 400);
    const run = await functions.run({ ownerUserId: userId, id, input: parsed.data.input, trigger: "manual" });
    if (!run) return context.json({ error: { code: "NOT_FOUND", message: "Function not found" } }, 404);
    return context.json(run);
  });

  app.post("/folders", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) {
      return unauthorized(context);
    }
    const body = await context.req.json().catch(() => null);
    const parsed = createFolderSchema.safeParse(body);
    if (!parsed.success) {
      return context.json({ error: { code: "INVALID_REQUEST", message: "A valid folder path is required" } }, 400);
    }
    return context.json(await storage.createFolder({ userId, key: parsed.data.path }), 201);
  });

  app.patch("/folders/*", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    const parsed = renameFolderSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a valid folder name" } }, 400);
    const key = folderKeyFromPath(context.req.path);
    const files = await storage.list({ userId, prefix: key });
    const folder = await storage.renameFolder({ userId, key, name: parsed.data.name });
    await Promise.all(files.map(async (file) => {
      const nextKey = `${folder.key}${file.key.slice(key.length)}`;
      await sharing?.renameKey({ ownerUserId: userId, fromKey: file.key, toKey: nextKey });
      await forms?.renameKey({ ownerUserId: userId, fromKey: file.key, toKey: nextKey });
    }));
    return context.json(folder);
  });

  app.delete("/folders/*", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    const key = folderKeyFromPath(context.req.path);
    const files = await storage.list({ userId, prefix: key });
    await storage.trashFolder({ userId, key });
    await Promise.all(files.map((file) => forms?.removeByKey({ ownerUserId: userId, key: file.key })));
    return context.body(null, 204);
  });

  app.post("/native-files", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    const parsed = createNativeFileSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a valid Zo file name and type" } }, 400);
    const key = parsed.data.path ? `${parsed.data.path.replace(/\/$/, "")}/${parsed.data.name}` : parsed.data.name;
    return context.json(await storage.createNativeFile({ userId, key, type: parsed.data.type }), 201);
  });

  app.put("/native-files/*", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    const parsed = updateNativeFileSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid Zo-native file content" } }, 400);
    return context.json(await storage.updateNativeFile({ userId, key: nativeFileKeyFromPath(context.req.path), content: parsed.data.content }));
  });

  app.get("/objects", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) {
      return unauthorized(context);
    }

    const parsed = listQuerySchema.safeParse(context.req.query());
    if (!parsed.success) {
      return context.json({ error: { code: "INVALID_REQUEST", message: "Invalid list query" } }, 400);
    }
    const objects = await storage.list({ userId, ...parsed.data });
    return context.json({ objects });
  });

  app.get("/stars", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    return context.json({ objects: await storage.listStarred({ userId }) });
  });

  app.put("/stars/*", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    return context.json(await storage.setStarred({ userId, key: starKeyFromPath(context.req.path), starred: true }));
  });

  app.delete("/stars/*", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    await storage.setStarred({ userId, key: starKeyFromPath(context.req.path), starred: false });
    return context.body(null, 204);
  });

  app.get("/trash", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    return context.json({ items: (await storage.listTrash({ userId })).map(({ folderContentTypes: _folderContentTypes, folderStarredKeys: _folderStarredKeys, ...item }) => item) });
  });

  app.put("/trash/:id/restore", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    return context.json(await storage.restoreTrash({ userId, id: context.req.param("id") }));
  });

  app.delete("/trash/:id", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    await storage.permanentlyDeleteTrash({ userId, id: context.req.param("id") });
    return context.body(null, 204);
  });

  app.delete("/trash", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    await storage.emptyTrash({ userId });
    return context.body(null, 204);
  });

  app.post("/objects", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) {
      return unauthorized(context);
    }

    const fileName = decodeUploadHeader(context.req.header("x-zo-drive-file-name"));
    const path = decodeUploadHeader(context.req.header("x-zo-drive-path"));
    if (!fileName) return context.json({ error: { code: "INVALID_REQUEST", message: "A file name is required" } }, 400);
    if (fileName.length > 1_024 || path.length > 1_024) {
      return context.json({ error: { code: "INVALID_REQUEST", message: "The file name or folder path is too long" } }, 400);
    }
    if (!context.req.raw.body) return context.json({ error: { code: "INVALID_REQUEST", message: "A file is required" } }, 400);

    const key = path ? `${path.replace(/\/$/, "")}/${fileName}` : fileName;
    const object = await storage.write({
      userId,
      key,
      contentType: context.req.header("content-type"),
      content: Readable.fromWeb(context.req.raw.body as import("node:stream/web").ReadableStream)
    });
    return context.json(object, 201);
  });

  app.patch("/objects/*", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) return unauthorized(context);
    const parsed = updateFileSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: { code: "INVALID_REQUEST", message: "Enter a valid file name, destination, or copy destination" } }, 400);
    const key = objectKeyFromPath(context.req.path);
    const object = parsed.data.copyTo
      ? await storage.copyFile({ userId, key, destination: parsed.data.copyTo, overwrite: parsed.data.overwrite })
      : parsed.data.destination
        ? await storage.moveFile({ userId, key, destination: parsed.data.destination })
        : await storage.renameFile({ userId, key, name: parsed.data.name! });
    if (!parsed.data.copyTo) {
      if (sharing) await sharing.renameKey({ ownerUserId: userId, fromKey: key, toKey: object.key });
      if (forms) await forms.renameKey({ ownerUserId: userId, fromKey: key, toKey: object.key });
    }
    return context.json(object);
  });

  app.get("/objects/*", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) {
      return unauthorized(context);
    }

    const key = objectKeyFromPath(context.req.path);
    const object = await storage.read({ userId, key });
    return new Response(Readable.toWeb(storage.createReadStream(object.filePath)) as ReadableStream, {
      headers: {
        "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(object.name)}`,
        "content-length": object.size.toString(),
        "content-type": object.contentType,
        "last-modified": object.updatedAt
      }
    });
  });

  app.delete("/objects/*", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) {
      return unauthorized(context);
    }

    const key = objectKeyFromPath(context.req.path);
    await storage.trash({ userId, key });
    await forms?.removeByKey({ ownerUserId: userId, key });
    return context.body(null, 204);
  });

  app.get("/usage", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) {
      return unauthorized(context);
    }
    return context.json(await storage.getUsage({ userId }));
  });

  app.put("/usage/quota", async (context) => {
    const userId = await requireUser(context.req.raw, resolveActiveUser);
    if (!userId) {
      return unauthorized(context);
    }
    const payload = updateStorageQuotaSchema.parse(await context.req.json());
    return context.json(await storage.setQuota({ userId, quotaBytes: payload.quotaBytes }));
  });

  app.onError((error, context) => {
    if (error instanceof UnsafeDrivePathError || error instanceof URIError) {
      return context.json({ error: { code: "INVALID_PATH", message: "Path must be a safe relative path" } }, 400);
    }
    if (isNotFound(error)) {
      return context.json({ error: { code: "NOT_FOUND", message: "File not found" } }, 404);
    }
    if (error instanceof TrashRestoreConflictError) {
      return context.json({ error: { code: "RESTORE_CONFLICT", message: error.message } }, 409);
    }
    if (error instanceof NativeFileVersionConflictError) {
      return context.json({ error: { code: "PASTE_VERSION_CONFLICT", message: error.message } }, 409);
    }
    if (error instanceof StorageQuotaExceededError) {
      return context.json({ error: { code: "STORAGE_QUOTA_EXCEEDED", message: error.message } }, 413);
    }
    if (error instanceof StorageQuotaConfigurationError) {
      return context.json({ error: { code: "INVALID_STORAGE_QUOTA", message: error.message } }, 400);
    }
    if (error instanceof DatabaseQueryError) {
      return context.json({ error: { code: "DATABASE_QUERY_ERROR", message: error.message } }, 400);
    }
    if (error instanceof DatabaseEngineNotInstalledError) {
      return context.json({ error: { code: "DATABASE_ENGINE_NOT_INSTALLED", message: error.message } }, 409);
    }
    if (error instanceof DatabaseImportError) {
      return context.json({ error: { code: "DATABASE_IMPORT_ERROR", message: error.message } }, 400);
    }
    if (isAlreadyExists(error)) {
      return context.json({ error: { code: "ALREADY_EXISTS", message: "A file with this name already exists" } }, 409);
    }
    if (isDirectory(error)) {
      return context.json({ error: { code: "INVALID_REQUEST", message: "This operation supports files only" } }, 400);
    }
    return context.json({ error: { code: "INTERNAL_ERROR", message: "Unexpected server error" } }, 500);
  });

  return app;
}

async function requireUser(request: Request, resolveUserId: UserResolver): Promise<string | null> {
  return resolveUserId(request);
}

async function requireBrowserUser(request: Request, auth: NonNullable<CreateAppOptions["auth"]>): Promise<string | null> {
  const payload = auth.sessions.payloadFromRequest(request);
  if (!payload || !(await auth.store.isSessionCurrent(payload.userId, payload.sessionVersion))) return null;
  return (await auth.store.findById(payload.userId))?.id ?? null;
}

async function isDemoBrowserRequest(request: Request, auth: NonNullable<CreateAppOptions["auth"]>): Promise<boolean> {
  const userId = await requireBrowserUser(request, auth);
  return Boolean(userId && await auth.store.isDemoAccount(userId));
}

async function requireAccountManager(request: Request, auth: NonNullable<CreateAppOptions["auth"]>): Promise<string | null> {
  const userId = await requireBrowserUser(request, auth);
  if (!userId || !(await auth.store.canManageUsers(userId))) return null;
  return auth.store.accountOwnerIdFor(userId, "write");
}

async function requireClusterOwner(request: Request, resolveUserId: UserResolver, auth: CreateAppOptions["auth"]): Promise<string | null> {
  return requireUser(request, resolveUserId);
}

async function requireDatabaseOwner(request: Request, resolveUserId: UserResolver, auth: CreateAppOptions["auth"]): Promise<string | null> {
  return requireUser(request, resolveUserId);
}

async function requireDatabaseUser(request: Request, databaseId: string, scope: DatabaseApiKeyScope, resolveUserId: UserResolver, databaseApiKeys: LocalDatabaseApiKeyStore, auth: CreateAppOptions["auth"]): Promise<string | null> {
  if (!request.headers.has("authorization")) {
    if (!auth) return requireUser(request, resolveUserId);
    const userId = auth.sessions.userIdFromCookie(request);
    return userId ? auth.store.accountOwnerIdFor(userId, scope) : null;
  }
  const credential = await databaseApiKeys.authorize(request, scope);
  return credential?.databaseId === databaseId ? credential.ownerUserId : null;
}

function databaseQueryScope(sql: string): DatabaseApiKeyScope {
  return /^\s*(select|explain)\b/i.test(sql) ? "read" : "write";
}

function databaseExecuteScope(request: Record<string, unknown>): DatabaseApiKeyScope {
  if (typeof request.operation === "string" && ["get", "scan", "listTables", "search"].includes(request.operation)) return "read";
  if (typeof request.command === "string" && ["BITCOUNT", "EXISTS", "GET", "HGET", "HGETALL", "HLEN", "HMGET", "HSCAN", "KEYS", "LLEN", "LRANGE", "MGET", "PING", "SCARD", "SCAN", "SMEMBERS", "STRLEN", "TTL", "TYPE", "XINFO", "XLEN", "XRANGE", "ZCARD", "ZRANGE", "ZSCORE"].includes(request.command.toUpperCase())) return "read";
  if (typeof request.query === "string") {
    const query = request.query.trim();
    if (/^(select|show|describe|explain|return)\b/i.test(query)) return "read";
    if (/^match\b/i.test(query) && !/\b(create|delete|drop|merge|remove|set)\b/i.test(query)) return "read";
  }
  return "write";
}

function invitationIdFromToken(token: string): string | null {
  const compactId = token.match(/^zci_([a-f0-9]{32})_[A-Za-z0-9_-]+$/)?.[1];
  return compactId ? `${compactId.slice(0, 8)}-${compactId.slice(8, 12)}-${compactId.slice(12, 16)}-${compactId.slice(16, 20)}-${compactId.slice(20)}` : null;
}

function normaliseRemoteUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.pathname = url.pathname.replace(/\/$/, "");
    url.search = ""; url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch { return null; }
}

async function requireClusterPeer(context: Context, clusters: LocalClusterStore) {
  const key = context.req.header("authorization")?.match(/^Bearer (zcs_[A-Za-z0-9_-]+)$/)?.[1];
  const id = context.req.param("id");
  return key && id ? clusters.authorizePeer({ id, key }) : null;
}

function clusterScopedKey(folder: string, relativeKey: string): string {
  const safeFolder = clusterSafeRelativeKey(folder);
  const safeRelativeKey = clusterSafeRelativeKey(relativeKey);
  return `${safeFolder}/${safeRelativeKey}`;
}

function clusterRelativeKey(folder: string, key: string): string {
  const prefix = `${clusterSafeRelativeKey(folder)}/`;
  if (!key.startsWith(prefix)) throw new UnsafeDrivePathError("Cluster path is outside the shared folder");
  return key.slice(prefix.length);
}

function clusterSafeRelativeKey(value: string): string {
  if (typeof value !== "string" || value.trim() === "" || value.startsWith("/") || value.includes("\\") || value.includes("\0")) throw new UnsafeDrivePathError("Cluster path must be a safe relative path");
  const segments = value.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) throw new UnsafeDrivePathError("Cluster path contains unsafe segments");
  return segments.join("/");
}

function clusterObjectKeyFromPath(path: string, prefix: string): string {
  if (!path.startsWith(prefix)) throw new UnsafeDrivePathError("Invalid cluster object path");
  return decodeURIComponent(path.slice(prefix.length));
}

function clusterObjectForPeer(folder: string, object: { key: string }) {
  return { ...object, key: clusterRelativeKey(folder, object.key) };
}

async function cachedClusterManifestResponse(cache: LocalClusterCache, ownerUserId: string, mountId: string): Promise<Response | null> {
  const cached = await cache.getManifest({ ownerUserId, mountId });
  if (!cached) return null;
  return new Response(JSON.stringify({ objects: cached.objects }), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-zo-drive-cluster-cache": "stale",
      "x-zo-drive-cluster-cache-at": cached.cachedAt
    }
  });
}

async function cachedClusterFileResponse(cache: LocalClusterCache, ownerUserId: string, mountId: string, key: string): Promise<Response | null> {
  const cached = await cache.getFile({ ownerUserId, mountId, key });
  if (!cached) return null;
  return new Response(Readable.toWeb(createReadStream(cached.filePath)) as ReadableStream, {
    headers: {
      "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(cached.name)}`,
      "content-length": cached.size.toString(),
      "content-type": cached.contentType,
      "last-modified": cached.updatedAt,
      "x-zo-drive-cluster-cache": "stale"
    }
  });
}

function positiveHeaderNumber(value: string | null): number {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

async function forwardClusterRequest(mount: { remoteUrl: string; remotePeerId: string; remotePeerKey: string }, path: string, request?: Request): Promise<Response> {
  const headers = new Headers({ authorization: `Bearer ${mount.remotePeerKey}` });
  for (const name of ["content-type", "x-zo-drive-file-name", "x-zo-drive-path"]) {
    const value = request?.headers.get(name);
    if (value) headers.set(name, value);
  }
  const init: RequestInit = { method: request?.method ?? "GET", headers };
  if (request?.body) {
    init.body = request.body;
    (init as RequestInit & { duplex: "half" }).duplex = "half";
  }
  return fetch(`${mount.remoteUrl}/cluster/peers/${encodeURIComponent(mount.remotePeerId)}${path}`, init);
}

function clusterProxyResponse(response: Response): Response {
  return new Response(response.body, { headers: response.headers, status: response.status, statusText: response.statusText });
}

function unauthorized(context: Context) {
  return context.json({ error: { code: "UNAUTHORIZED", message: "Authentication is required" } }, 401);
}

function demoCredentialUnavailable(context: Context) {
  return context.json({ error: { code: "DEMO_CREDENTIALS_UNAVAILABLE", message: "Credential management is not available in Demo Mode" } }, 403);
}

function requestIp(request: Request, trustProxy: boolean): string | null {
  if (!trustProxy) return null;
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 128) ?? null;
}

function clusterReadOnly(context: Context) {
  return context.json({ error: { code: "READ_ONLY", message: "This shared folder is view-only" } }, 403);
}

function rateLimited(context: Context, retryAfter: number) {
  context.header("retry-after", retryAfter.toString());
  return context.json({ error: { code: "RATE_LIMITED", message: "Too many failed API key attempts. Try again later." } }, 429);
}

function invalidDeviceKeyClient(request: Request, trustProxy: boolean): string | null {
  const authorization = request.headers.get("authorization");
  const apiKey = authorization?.match(/^Bearer (zdk_[A-Za-z0-9_-]+)$/)?.[1];
  const path = new URL(request.url).pathname;
  if (!apiKey || path === "/health" || path.startsWith("/auth/") || path.startsWith("/api-keys") || path.startsWith("/public/") || path.startsWith("/shared/")) return null;

  const forwardedFor = trustProxy ? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() : undefined;
  if (forwardedFor) return `ip:${forwardedFor}`;
  return `key:${createHash("sha256").update(apiKey).digest("hex")}`;
}

function pasteRevision(content: unknown): string {
  const paste = content as Record<string, unknown>;
  return createHash("sha256").update(JSON.stringify({ format: paste.format, type: paste.type, version: paste.version, language: paste.language, tags: paste.tags, text: paste.text })).digest("hex");
}

function objectKeyFromPath(path: string): string {
  const encodedKey = path.replace(/^\/objects\//, "");
  return decodeURIComponent(encodedKey);
}

function folderKeyFromPath(path: string): string {
  const encodedKey = path.replace(/^\/folders\//, "");
  return decodeURIComponent(encodedKey);
}

function starKeyFromPath(path: string): string {
  const encodedKey = path.replace(/^\/stars\//, "");
  return decodeURIComponent(encodedKey);
}

function nativeFileKeyFromPath(path: string): string {
  const encodedKey = path.replace(/^\/native-files\//, "");
  return decodeURIComponent(encodedKey);
}

function decodeUploadHeader(value: string | undefined): string {
  return value ? decodeURIComponent(value) : "";
}

function isNotFound(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

function isAlreadyExists(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST";
}

function isDirectory(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === "object" && error !== null && "code" in error && error.code === "EISDIR";
}

async function describeShare(storage: LocalDriveStorage, share: StoredShare) {
  try {
    const object = await storage.read({ userId: share.ownerUserId, key: share.key });
    return { id: share.id, key: share.key, name: object.name, size: object.size, contentType: object.contentType, access: share.access, editable: Boolean(share.editable), kind: share.kind === "transfer" ? "transfer" : "share", expiresAt: share.expiresAt, createdAt: share.createdAt };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

type PublicForm = {
  id: string;
  shortCode: string;
  title: string;
  description: string;
  theme: string;
  banner: "none" | "botanical" | "fireworks";
  questions: Array<{
    id: string;
    title: string;
    description: string;
    type: "short-answer" | "paragraph" | "multiple-choice" | "checkboxes" | "dropdown" | "linear-scale" | "rating" | "multiple-choice-grid" | "checkbox-grid" | "date" | "time";
    options: string[];
    required: boolean;
    rows: string[];
    columns: string[];
    scaleMin: number;
    scaleMax: number;
    scaleMinLabel: string;
    scaleMaxLabel: string;
    ratingIcon: "star" | "heart" | "thumb";
  }>;
  settings: { acceptingResponses: boolean; confirmationMessage: string; showProgressBar: boolean };
};

const formThemes = new Set(["violet", "ocean", "forest", "sunset", "rose"]);
const formQuestionTypes = new Set(["short-answer", "paragraph", "multiple-choice", "checkboxes", "dropdown", "linear-scale", "rating", "multiple-choice-grid", "checkbox-grid", "date", "time"]);

async function describePublishedForm(storage: LocalDriveStorage, published: PublishedForm): Promise<PublicForm | null> {
  try {
    const file = await storage.read({ userId: published.ownerUserId, key: published.key });
    if (file.nativeType !== "form") return null;
    const content = JSON.parse(await readFile(file.filePath, "utf8")) as Record<string, unknown>;
    const questions = Array.isArray(content.questions) ? content.questions.flatMap((item): PublicForm["questions"] => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const question = item as Record<string, unknown>;
      if (typeof question.id !== "string" || typeof question.title !== "string" || typeof question.type !== "string" || !formQuestionTypes.has(question.type)) return [];
      return [{
        id: question.id,
        title: question.title,
        description: typeof question.description === "string" ? question.description : "",
        type: question.type as PublicForm["questions"][number]["type"],
        options: Array.isArray(question.options) ? question.options.filter((option): option is string => typeof option === "string").slice(0, 50) : [],
        required: question.required === true,
        rows: Array.isArray(question.rows) ? question.rows.filter((item): item is string => typeof item === "string").slice(0, 50) : [],
        columns: Array.isArray(question.columns) ? question.columns.filter((item): item is string => typeof item === "string").slice(0, 50) : [],
        scaleMin: typeof question.scaleMin === "number" && Number.isInteger(question.scaleMin) && question.scaleMin >= 0 && question.scaleMin < 10 ? question.scaleMin : 1,
        scaleMax: typeof question.scaleMax === "number" && Number.isInteger(question.scaleMax) && question.scaleMax > 0 && question.scaleMax <= 10 ? question.scaleMax : 5,
        scaleMinLabel: typeof question.scaleMinLabel === "string" ? question.scaleMinLabel : "",
        scaleMaxLabel: typeof question.scaleMaxLabel === "string" ? question.scaleMaxLabel : "",
        ratingIcon: question.ratingIcon === "heart" || question.ratingIcon === "thumb" ? question.ratingIcon : "star"
      }];
    }) : [];
    return {
      id: published.id,
      shortCode: published.shortCode,
      title: typeof content.title === "string" && content.title.trim() ? content.title.trim() : "Untitled form",
      description: typeof content.description === "string" ? content.description : "",
      theme: typeof content.theme === "string" && formThemes.has(content.theme) ? content.theme : "violet",
      banner: content.banner === "botanical" || content.banner === "fireworks" ? content.banner : content.theme === "ocean" ? "botanical" : content.theme === "violet" ? "fireworks" : "none",
      questions,
      settings: {
        acceptingResponses: content.settings && typeof content.settings === "object" && !Array.isArray(content.settings) && (content.settings as Record<string, unknown>).acceptingResponses === false ? false : true,
        confirmationMessage: content.settings && typeof content.settings === "object" && !Array.isArray(content.settings) && typeof (content.settings as Record<string, unknown>).confirmationMessage === "string" ? (content.settings as Record<string, unknown>).confirmationMessage as string : "Your response has been recorded.",
        showProgressBar: Boolean(content.settings && typeof content.settings === "object" && !Array.isArray(content.settings) && (content.settings as Record<string, unknown>).showProgressBar === true)
      }
    };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

function isValidFormResponse(form: PublicForm, answers: Record<string, string | string[]>): boolean {
  return form.questions.every((question) => {
    const answer = answers[question.id];
    if (question.required && (answer === undefined || answer === "" || (Array.isArray(answer) && answer.length === 0))) return false;
    if (answer === undefined) return true;
    if (["short-answer", "paragraph", "date", "time", "linear-scale", "rating"].includes(question.type)) return typeof answer === "string";
    if (question.type === "multiple-choice-grid" || question.type === "checkbox-grid") {
      const values = Array.isArray(answer) ? answer : [answer];
      return values.every((value) => typeof value === "string" && value.includes("::"));
    }
    const values = Array.isArray(answer) ? answer : [answer];
    return values.every((value) => typeof value === "string" && question.options.includes(value));
  });
}
