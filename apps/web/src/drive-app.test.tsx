import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DatabaseEngine, DatabaseEngineId, DriveDatabase } from "@zo-drive/types";

import { DriveApp, formulaDisplay } from "./drive-app.js";

Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:preview") });
Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.history.pushState({}, "", "/");
});

describe("DriveApp", () => {
  it("shows a public landing page with Drive and documentation entry points", () => {
    render(<DriveApp />);

    expect(screen.getByRole("heading", { name: "Own the cloud. Keep the leverage." })).toBeInTheDocument();
    expect(document.querySelector(".landing-particle-field")).toBeInTheDocument();
    expect(document.querySelector(".landing-particle-field")).toHaveClass("z-0");
    expect(screen.getByText("Data stays on your Zo")).toBeInTheDocument();
    expect(screen.getByText("Folder-preserving uploads")).toBeInTheDocument();
    expect(screen.getByText("GUI, CLI & MCP access")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "A cloud should increase your agency, not your dependency." })).toBeInTheDocument();
    expect(screen.getByLabelText("The ownership advantage")).toHaveTextContent("Storage you control");
    expect(screen.getByLabelText("The ownership advantage")).toHaveTextContent("01");
    expect(screen.getByLabelText("The ownership advantage")).toHaveTextContent("04");
    const productVideo = screen.getByLabelText("Watch Zo Drive in 58 seconds");
    expect(productVideo).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/YzoNZ2LS8Eg?rel=0");
    expect(productVideo).toHaveAttribute("title", "Zo Drive product walkthrough");
    const productVideoSection = productVideo.closest("section");
    expect(productVideoSection).not.toBeNull();
    expect(productVideoSection!.compareDocumentPosition(screen.getByLabelText("Zo Drive product suite")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("The Zo Drive edge")).not.toBeInTheDocument();
    expect(screen.getByText("Decentralised cloud, on your Zo")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Choose Zo Drive mode" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "GUI" })).toHaveAttribute("href", expect.stringContaining("?app=1"));
    expect(screen.getByRole("link", { name: "CLI" })).toHaveAttribute("href", expect.stringContaining("?docs=1&mode=cli"));
    expect(screen.getByRole("link", { name: "Sign in to Zo Drive" })).toHaveAttribute("href", expect.stringContaining("?login=1"));
    expect(screen.getByRole("link", { name: "Read the docs" })).toHaveAttribute("href", expect.stringContaining("?docs=1"));
    expect(screen.getByRole("link", { name: "View source" })).toHaveAttribute("href", "https://github.com/sayyidkhan/zo-drive");
    expect(screen.getByRole("link", { name: "View source" })).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "View source" })).toHaveAttribute("rel", "noreferrer");
    expect(screen.getByRole("heading", { name: "Manage visually. Automate precisely. Connect agents directly." })).toBeInTheDocument();
    expect(screen.getByLabelText("Zo Drive interfaces")).toHaveTextContent("One Drive. Three ways to work.");
    expect(screen.getByRole("link", { name: "Explore MCP" })).toHaveAttribute("href", expect.stringContaining("#mcp"));
    expect(screen.getByText(/including browser-only ZominAI/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore GUI" })).toHaveAttribute("href", expect.stringContaining("?docs=1"));
    expect(screen.getByRole("link", { name: "Explore CLI" })).toHaveAttribute("href", expect.stringContaining("?docs=1&mode=cli"));
    expect(screen.getByRole("heading", { name: "Work locally. Keep Zo authoritative." })).toBeInTheDocument();
    expect(screen.getByLabelText("Remote local-machine access")).toHaveTextContent("Your local machine");
    expect(screen.getByLabelText("Remote local-machine access").querySelector(".zo-remote-terminal")).toHaveTextContent("Ready for the next job");
    expect(screen.getByRole("link", { name: "Read the remote CLI guide" })).toHaveAttribute("href", expect.stringContaining("?docs=1&mode=cli"));
    expect(screen.getByText("Built-in tools")).toBeInTheDocument();
    expect(screen.getByText("6 tools")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "One home. Six focused tools." })).toBeInTheDocument();
    expect(screen.getByText("Every product has a clear job. Together they form one owner-controlled system around the same identity, files and private context, without handing your data to a new SaaS vendor at every step.")).toBeInTheDocument();
    expect(screen.getByLabelText("Zo Drive product suite")).toHaveTextContent("Zo Shared Drives");
    expect(within(screen.getByLabelText("Zo Drive product suite")).getByRole("link", { name: "Open Zo Databases" })).toHaveAttribute("href", expect.stringContaining("section=databases"));
    expect(screen.getAllByRole("tab", { name: "GUI version" })).toHaveLength(1);
    expect(screen.getAllByRole("tab", { name: "Cost comparison" })).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Select Zo Paste"));
    fireEvent.click(screen.getByRole("tab", { name: "Cost comparison" }));
    expect(screen.getByText("Existing SaaS")).toBeInTheDocument();
    expect(screen.getByLabelText("Zo Paste monthly cost saving")).toHaveTextContent("Avoid another subscription");
    fireEvent.click(screen.getByLabelText("Select Zo Transfer"));
    fireEvent.click(screen.getByRole("tab", { name: "Cost comparison" }));
    expect(screen.getByLabelText("Zo Transfer monthly cost saving")).toHaveTextContent("Save US$25/month");
    expect(within(screen.getByLabelText("Zo Transfer feature views")).getByText("WeTransfer Ultimate")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Select Zo Paste"));
    expect(screen.getByText("launch-notes.md")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Select Zo Transfer"));
    expect(screen.getByText("launch-brief.pdf")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Select Zo Functions"));
    expect(within(screen.getByLabelText("Zo Functions feature views")).getByText("Every Monday, 09:00 UTC")).toBeInTheDocument();
    expect(screen.getByLabelText("Next feature view in 5 seconds")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Select Zo Databases"));
    expect(screen.getByText("product.sqlite")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Select Zo Shared Drives"));
    expect(screen.getByText("Amira")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Select ZominAI"));
    expect(screen.getByText("Read-only Drive tools")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Six subscriptions become one private suite." })).toBeInTheDocument();
    expect(screen.getByLabelText("Fragmented SaaS subscriptions")).toHaveTextContent("US$104+");
    expect(screen.getByLabelText("Fragmented SaaS subscriptions")).toHaveTextContent("US$25 / month");
    expect(screen.getByLabelText("Zo Drive private suite")).toHaveTextContent("US$0");
    expect(screen.getByLabelText("Zo Drive private suite")).toHaveTextContent("US$0");
    expect(screen.queryByText("Each comparison above is explained in the matching product section.")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "The workspace you own. The work you can move." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Zo Drive" })).toHaveAttribute("href", expect.stringContaining("?login=1"));
    expect(screen.getByRole("link", { name: "See how it works" })).toHaveAttribute("href", "#killer-features");
  });

  it("serves the Neumorphic landing concept at landing-page-2", () => {
    window.history.pushState({}, "", "/landing-page-2");
    render(<DriveApp />);

    expect(screen.getByRole("heading", { name: "Your cloud has a home." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Six controls. One console." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Six bills become one private system." })).toBeInTheDocument();
    expect(screen.getByLabelText("Regular SaaS products")).toHaveTextContent("WeTransfer Ultimate");
    expect(screen.getByLabelText("Zo Drive product suite")).toHaveTextContent("ZominAI");
    expect(screen.getByRole("link", { name: "Open Drive" })).toHaveAttribute("href", expect.stringContaining("?login=1"));
    expect(screen.getByRole("link", { name: "Open Zo Paste" })).toHaveAttribute("href", expect.stringContaining("section=pastes"));
  });

  it("keeps the Zo Remix hero above the product-platform landing at landing-page-3", () => {
    window.history.pushState({}, "", "/landing-page-3");
    render(<DriveApp />);

    expect(screen.getByRole("heading", { name: "Your cloud, under your control." })).toBeInTheDocument();
    const whyZoHeading = screen.getByRole("heading", { name: "A cloud should increase your agency, not your dependency." });
    const interfaceHeading = screen.getByRole("heading", { name: "One Drive. Two ways to work." });
    const pricingHeading = screen.getByRole("heading", { name: "Six subscriptions become one private suite." });
    const productHeading = screen.getByRole("heading", { name: "One home. Six focused tools." });
    expect(whyZoHeading.compareDocumentPosition(interfaceHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(interfaceHeading.compareDocumentPosition(productHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(productHeading.compareDocumentPosition(pricingHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("link", { name: "Explore GUI" })).toHaveAttribute("href", expect.stringContaining("mode=gui"));
    expect(screen.getByRole("link", { name: "Explore CLI" })).toHaveAttribute("href", expect.stringContaining("mode=cli"));
    expect(screen.getByRole("article", { name: "Fragmented SaaS pricing" })).toHaveTextContent("US$104+ / month");
    expect(screen.getByRole("article", { name: "Zo product pricing" })).toHaveTextContent("US$0 extra / feature");
    expect(screen.getByRole("heading", { name: "One home. Six focused tools." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Share the work. Keep the source." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "One system to operate." })).toBeInTheDocument();
    const sectionNavigation = screen.getByRole("navigation", { name: "Zo Drive section navigation" });
    expect(within(sectionNavigation).getByRole("link", { name: "Why Zo" })).toHaveAttribute("href", "#why-zo");
    expect(within(sectionNavigation).getByRole("link", { name: "Products" })).toHaveAttribute("href", "#products");
    expect(within(sectionNavigation).getByRole("link", { name: "Teams" })).toHaveAttribute("href", "#teams");
    expect(within(sectionNavigation).getByRole("link", { name: "Operators" })).toHaveAttribute("href", "#operators");
    expect(screen.getByRole("link", { name: "Open Zo Drive documentation" })).toHaveAttribute("href", expect.stringContaining("docs=1"));
    expect(screen.getByRole("link", { name: "Open Zo Drive from final call to action" })).toHaveClass("lp3-primary-cta");
    expect(screen.getByRole("contentinfo", { name: "Zo Drive footer" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Sign in to Zo Drive/ })).toHaveAttribute("href", expect.stringContaining("login=1"));
    expect(screen.queryByRole("heading", { name: "Enjoy building your own system." })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Explore Zo Paste" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Zo Paste/ })).toBeInTheDocument();
    expect(screen.getByText("Markdown and code")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Zo Transfer/ }));
    expect(screen.getByText("Passcodes and expiry")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /ZominAI/ }));
    expect(screen.getByText("Read-only tools")).toBeInTheDocument();
    expect(screen.getByText("Ask your Drive without granting write access")).toBeInTheDocument();
    expect(screen.queryByText("Markdown and code")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open ZominAI" })).toHaveAttribute("href", expect.stringContaining("section=zominai"));
  });

  it("documents separate GUI and CLI workflows", () => {
    const originalPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    try {
      window.history.pushState({}, "", "?docs=1&mode=gui");
      render(<DriveApp />);

      expect(screen.getByRole("heading", { name: "Run your private cloud from one workspace." })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Share files on your terms" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Create Zo Originals and secure pastes" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Deliver files with Zo Transfer" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Collaborate on selected folders" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Run private databases beside your files" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Automate with Zo Functions" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Ask about your Drive without granting write access" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Connect Codex, Claude, or Cursor without installing the CLI" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "GUI version 1.46.2" })).toBeInTheDocument();
      expect(screen.getByText("Product")).toBeInTheDocument();
      expect(screen.getByRole("navigation", { name: "Choose documentation product" })).toBeInTheDocument();
      expect(screen.getByRole("navigation", { name: "Documentation sections" })).toHaveTextContent("Zo Originals");
      expect(screen.getByRole("link", { name: "ZominAI" })).toHaveAttribute("href", expect.stringContaining("?docs=1&product=zominai"));
      for (const modeSwitch of screen.getAllByRole("navigation", { name: "Choose Zo Drive mode" })) {
        expect(modeSwitch).toHaveTextContent("GUI");
        expect(modeSwitch).toHaveTextContent("CLI");
      }
      expect(screen.getByRole("link", { name: "Landing page" })).toHaveAttribute("href", "/");
      expect(screen.getByRole("link", { name: "GUI releases version 1.46.2" })).toHaveAttribute("href", expect.stringContaining("?releases=1&mode=gui"));
      expect(screen.queryByRole("heading", { name: "GUI changelog" })).not.toBeInTheDocument();
      expect(screen.getAllByRole("link", { name: "GUI" })[0]).toHaveAttribute("aria-current", "page");

      cleanup();
      window.history.pushState({}, "", "?docs=1&mode=cli");
      render(<DriveApp />);

      expect(screen.getByRole("heading", { name: "Operate your Drive from the terminal." })).toBeInTheDocument();
      expect(screen.getAllByRole("link", { name: "CLI" })[0]).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("heading", { name: "Install zo-drive on your machine" })).toBeInTheDocument();
      expect(screen.getByText(/npm link inside apps\/cli/)).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Connect your local computer to Zo" })).toBeInTheDocument();
      expect(screen.getByText(/Zo Drive API key: \[input hidden\]/)).toBeInTheDocument();
      expect(screen.getAllByText(/zo-drive configure/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/without exposing either in shell history/)).toBeInTheDocument();
      expect(screen.getByText(/You do not need SSH, Tailscale/)).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "CLI version 1.3.0" })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "CLI changelog" })).not.toBeInTheDocument();
      expect(screen.getAllByText(/zo-drive exists/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/zo-drive health/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/zo-drive stat/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/zo-drive mv/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText(/zo-drive rm/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/cli-v Git release tag/)).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Automate uploads in code" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Work with your Drive like a real filesystem" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Validate before transferring or deleting" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Check health and capacity before automation" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Operate Zo Originals from the CLI" })).toBeInTheDocument();
      expect(screen.getByText(/ZominAI remains deliberately browser-only/)).toBeInTheDocument();
      expect(screen.getAllByText(/@zo-drive\/sdk/).length).toBeGreaterThanOrEqual(1);

      cleanup();
      window.history.pushState({}, "", "?releases=1&mode=gui");
      render(<DriveApp />);

      expect(screen.getByRole("heading", { name: "GUI changelog" })).toBeInTheDocument();
      expect(screen.getByText("Latest: v1.46.2")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Documentation" })).toHaveAttribute("href", expect.stringContaining("?docs=1&mode=gui"));

      cleanup();
      window.history.pushState({}, "", "?releases=1&mode=cli");
      render(<DriveApp />);

      expect(screen.getByRole("heading", { name: "CLI changelog" })).toBeInTheDocument();
      expect(screen.getAllByText("CLI v1.2.0").length).toBeGreaterThanOrEqual(1);

      cleanup();
      window.history.pushState({}, "", "?docs=1&product=zominai");
      render(<DriveApp />);

      expect(screen.getByRole("heading", { name: "Private local AI for your Drive." })).toBeInTheDocument();
      expect(screen.getByText("ZominAI documentation · v1.11.0")).toBeInTheDocument();
      expect(screen.getAllByRole("link", { name: "ZominAI" })[0]).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("heading", { name: "ZominAI version 1.11.0" })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "ZominAI changelog" })).toBeInTheDocument();

      cleanup();
      window.history.pushState({}, "", "?docs=1&product=zominai&page=changelog");
      render(<DriveApp />);

      expect(screen.getByRole("heading", { name: "ZominAI changelog" })).toBeInTheDocument();
      expect(screen.getByText("Latest: v1.11.0")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Documentation" })).toHaveAttribute("href", expect.stringContaining("?docs=1&product=zominai"));

      cleanup();
      window.history.pushState({}, "", "?docs=1&mode=zominai");
      render(<DriveApp />);

      expect(screen.getByRole("heading", { name: "Private local AI for your Drive." })).toBeInTheDocument();
    } finally {
      window.history.pushState({}, "", originalPath);
    }
  });

  it("calculates safe spreadsheet formulas", () => {
    expect(formulaDisplay("=SUM(A1:A3)+B1", { A1: "2", A2: "=A1*3", A3: "4", B1: "1" })).toBe("13");
    expect(formulaDisplay("=A1/A2", { A1: "8", A2: "2" })).toBe("4");
    expect(formulaDisplay("=NOT_A_FORMULA()", {})).toBe("#ERROR");
  });

  it("shows owner registration instead of the drive when no account exists", async () => {
    const authClient = {
      getAuthStatus: vi.fn().mockResolvedValue({ authenticated: false, registrationAllowed: true, user: null }),
      login: vi.fn(),
      logout: vi.fn(),
      registerInitialUser: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn()
    };

    render(<DriveApp authClient={authClient} />);

    expect(await screen.findByText("Create your owner account")).toBeInTheDocument();
    expect(screen.queryByText("My Drive")).not.toBeInTheDocument();
  });

  it("keeps the landing page public when an unauthenticated visitor opens the workspace URL", async () => {
    const authClient = {
      getAuthStatus: vi.fn().mockResolvedValue({ authenticated: false, registrationAllowed: false, user: null }),
      login: vi.fn(),
      logout: vi.fn(),
      registerInitialUser: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn()
    };

    window.history.pushState({}, "", "?app=1");
    render(<DriveApp authClient={authClient} />);

    expect(await screen.findByRole("heading", { name: "Own the cloud. Keep the leverage." })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Sign in to Zo Drive" })).not.toBeInTheDocument();
    expect(authClient.getAuthStatus).toHaveBeenCalledTimes(1);
  });

  it("opens the sign-in form only from the dedicated login route", async () => {
    const authClient = {
      getAuthStatus: vi.fn().mockResolvedValue({ authenticated: false, registrationAllowed: false, user: null }),
      login: vi.fn(),
      logout: vi.fn(),
      registerInitialUser: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn()
    };

    window.history.pushState({}, "", "?login=1");
    render(<DriveApp authClient={authClient} />);

    expect(await screen.findByRole("heading", { name: "Sign in to Zo Drive" })).toBeInTheDocument();
  });

  it("shows public demo credentials on the sign-in page and fills them on request", async () => {
    const authClient = {
      getAuthStatus: vi.fn().mockResolvedValue({ authenticated: false, registrationAllowed: false, user: null, demoAccount: { username: "demo", password: "public-demo" } }),
      login: vi.fn().mockResolvedValue({ id: "demo", username: "demo", access: "read", role: "regular", isOwner: false, isDemo: true }),
      logout: vi.fn(),
      registerInitialUser: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn()
    };

    window.history.pushState({}, "", "?login=1");
    render(<DriveApp authClient={authClient} />);

    const credentials = await screen.findByRole("region", { name: "Demo account credentials" });
    expect(credentials).toHaveTextContent("demo");
    expect(credentials).toHaveTextContent("public-demo");
    expect(credentials).toHaveTextContent("writable demo sandbox");
    fireEvent.click(screen.getByRole("button", { name: "Use demo credentials" }));
    expect(screen.getByRole("textbox", { name: "Username" })).toHaveValue("demo");
    expect(screen.getByLabelText("Password")).toHaveValue("public-demo");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(authClient.login).toHaveBeenCalledWith({ username: "demo", password: "public-demo" }));
  });

  it("shows credential features to demo users without requesting credential payloads", async () => {
    const listApiKeys = vi.fn().mockResolvedValue([]);
    const listDatabaseApiKeys = vi.fn().mockResolvedValue([]);
    const database = { id: "11111111-1111-4111-8111-111111111111", name: "demo-data", engine: "sqlite" as const, createdAt: "2026-08-05T00:00:00.000Z", updatedAt: "2026-08-05T00:00:00.000Z", sizeBytes: 0 };
    const client = {
      list: vi.fn().mockResolvedValue([]),
      getUsage: vi.fn().mockResolvedValue({ fileCount: 0, usedBytes: 0, quotaBytes: 1024 * 1024 * 1024, quotaAvailableBytes: 1024 * 1024 * 1024, minQuotaBytes: 1024 * 1024 * 1024, maxQuotaBytes: 1024 * 1024 * 1024, totalBytes: 1024 * 1024 * 1024, availableBytes: 1024 * 1024 * 1024, systemUsedBytes: 0, categories: [] }),
      listFolders: vi.fn().mockResolvedValue([]),
      listStarred: vi.fn().mockResolvedValue([]),
      listTrash: vi.fn().mockResolvedValue([]),
      createFolder: vi.fn(),
      createNativeFile: vi.fn(),
      saveNativeFile: vi.fn(),
      setQuota: vi.fn(),
      publishForm: vi.fn(),
      listFormResponses: vi.fn().mockResolvedValue([]),
      rename: vi.fn(),
      createShare: vi.fn(),
      upload: vi.fn(),
      delete: vi.fn(),
      restoreTrash: vi.fn(),
      permanentlyDeleteTrash: vi.fn(),
      emptyTrash: vi.fn(),
      download: vi.fn(),
      star: vi.fn(),
      unstar: vi.fn(),
      updateSharePasscode: vi.fn(),
      listShares: vi.fn().mockResolvedValue([]),
      revokeShare: vi.fn(),
      createApiKey: vi.fn(),
      listApiKeys,
      revokeApiKey: vi.fn(),
      createDatabase: vi.fn(),
      createDatabaseApiKey: vi.fn(),
      deleteDatabase: vi.fn(),
      executeDatabase: vi.fn(),
      exportDatabase: vi.fn(),
      getDatabaseImportSettings: vi.fn().mockResolvedValue({ importLimitBytes: 1024 * 1024, minImportLimitBytes: 1024, maxImportLimitBytes: 1024 * 1024 * 1024 }),
      importDatabase: vi.fn(),
      installDatabaseEngine: vi.fn(),
      listDatabaseApiKeys,
      listDatabaseEngines: vi.fn().mockResolvedValue([{ engine: "sqlite", name: "SQLite", protocol: "sql", installed: true, packageName: "sqlite", installedVersion: "1", updateAvailable: false }]),
      listDatabases: vi.fn().mockResolvedValue([database]),
      listDatabaseRows: vi.fn().mockResolvedValue({ columns: [], rows: [], total: 0 }),
      listDatabaseTables: vi.fn().mockResolvedValue([]),
      queryDatabase: vi.fn(),
      revokeDatabaseApiKey: vi.fn(),
      setDatabaseImportLimit: vi.fn(),
      updateDatabaseEngine: vi.fn()
    };
    const authClient = {
      getAuthStatus: vi.fn().mockResolvedValue({ authenticated: true, registrationAllowed: false, user: { id: "demo", username: "demo", access: "write", role: "regular", isOwner: false, isDemo: true } }),
      login: vi.fn(), logout: vi.fn(), registerInitialUser: vi.fn(), updateProfile: vi.fn(), changePassword: vi.fn(), deleteAccount: vi.fn()
    };

    window.history.pushState({}, "", "?app=1&section=api-keys");
    const apiKeysView = render(<DriveApp client={client} authClient={authClient} />);

    expect(await screen.findByRole("heading", { name: "API Keys is not available in Demo Mode" })).toBeInTheDocument();
    expect(screen.getByText(/available in regular Zo Drive accounts/)).toBeInTheDocument();
    expect(listApiKeys).not.toHaveBeenCalled();

    apiKeysView.unmount();
    window.history.pushState({}, "", `?app=1&section=databases&databaseView=instances&database=${database.id}&databasePanel=access`);
    render(<DriveApp client={client} authClient={authClient} />);
    expect(await screen.findByRole("heading", { name: "Database credentials is not available in Demo Mode" })).toBeInTheDocument();
    expect(listDatabaseApiKeys).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Zo Functions" }));
    expect(await screen.findByText("Zo Functions are unavailable in Demo Mode.")).toBeInTheDocument();
  });

  it("renders documentation without checking the visitor's sign-in session", () => {
    const authClient = {
      getAuthStatus: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      registerInitialUser: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn()
    };

    window.history.pushState({}, "", "?docs=1&mode=gui");
    render(<DriveApp authClient={authClient} />);

    expect(screen.getByRole("heading", { name: "Run your private cloud from one workspace." })).toBeInTheDocument();
    expect(authClient.getAuthStatus).not.toHaveBeenCalled();
  });

  it("shows storage usage, folders, and files supplied by the shared SDK", async () => {
    let sqliteInstalled = false;
    const client = {
      list: vi.fn().mockResolvedValue([
        { key: "Notes/hello.txt", name: "hello.txt", size: 5, contentType: "text/plain", updatedAt: "2026-01-01T00:00:00.000Z" },
        { key: "photo.jpg", name: "photo.jpg", size: 10, contentType: "image/jpeg", updatedAt: "2026-01-01T00:00:00.000Z" },
        { key: "guide.pdf", name: "guide.pdf", size: 20, contentType: "application/pdf", updatedAt: "2026-01-01T00:00:00.000Z" }
      ]),
      getUsage: vi.fn().mockResolvedValue({ fileCount: 28, usedBytes: 15, quotaBytes: 100 * 1024 * 1024 * 1024, quotaAvailableBytes: 100 * 1024 * 1024 * 1024 - 15, minQuotaBytes: 1024 * 1024 * 1024, maxQuotaBytes: Math.floor(512 * 1024 * 1024 * 1024 * 0.8), totalBytes: 512 * 1024 * 1024 * 1024, availableBytes: 512 * 1024 * 1024 * 1024 - 200, systemUsedBytes: 200, categories: [{ id: "photos", bytes: 10, fileCount: 1 }, { id: "documents", bytes: 5, fileCount: 1 }, { id: "videos", bytes: 0, fileCount: 0 }, { id: "audio", bytes: 0, fileCount: 0 }, { id: "archives", bytes: 0, fileCount: 0 }, { id: "other", bytes: 0, fileCount: 0 }, { id: "trash", bytes: 0, fileCount: 4 }, { id: "databases", bytes: 0, fileCount: 8 }, { id: "functions", bytes: 0, fileCount: 3 }, { id: "zo-originals", bytes: 0, fileCount: 11 }] }),
      listFolders: vi.fn().mockResolvedValue([{ key: "Notes", name: "Notes", updatedAt: "2026-01-01T00:00:00.000Z" }]),
      listStarred: vi.fn().mockResolvedValue([{ key: "photo.jpg", name: "photo.jpg", size: 10, contentType: "image/jpeg", updatedAt: "2026-01-01T00:00:00.000Z", starred: true }]),
      listTrash: vi.fn().mockResolvedValue([{ id: "trash-123", originalKey: "Archive/report.pdf", name: "report.pdf", size: 25, contentType: "application/pdf", starred: false, trashedAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-01-31T00:00:00.000Z" }]),
      createFolder: vi.fn(),
      renameFolder: vi.fn().mockResolvedValue({ key: "Ideas", name: "Ideas", updatedAt: "2026-01-01T00:00:00.000Z" }),
      deleteFolder: vi.fn(),
      createNativeFile: vi.fn().mockResolvedValue({ key: "Strategy", name: "Strategy", size: 1, contentType: "application/vnd.zo.document+json", nativeType: "document", updatedAt: "2026-01-01T00:00:00.000Z", starred: false }),
      saveNativeFile: vi.fn().mockResolvedValue({ key: "Strategy", name: "Strategy", size: 1, contentType: "application/vnd.zo.document+json", nativeType: "document", updatedAt: "2026-01-01T00:00:00.000Z", starred: false }),
      setQuota: vi.fn().mockResolvedValue({ fileCount: 2, usedBytes: 15, quotaBytes: 200 * 1024 * 1024 * 1024, quotaAvailableBytes: 200 * 1024 * 1024 * 1024 - 15, minQuotaBytes: 1024 * 1024 * 1024, maxQuotaBytes: Math.floor(512 * 1024 * 1024 * 1024 * 0.8), totalBytes: 512 * 1024 * 1024 * 1024, availableBytes: 512 * 1024 * 1024 * 1024 - 200, systemUsedBytes: 200, categories: [{ id: "photos", bytes: 10, fileCount: 1 }, { id: "documents", bytes: 5, fileCount: 1 }, { id: "videos", bytes: 0, fileCount: 0 }, { id: "audio", bytes: 0, fileCount: 0 }, { id: "archives", bytes: 0, fileCount: 0 }, { id: "other", bytes: 0, fileCount: 0 }, { id: "trash", bytes: 0, fileCount: 0 }] }),
      getDemoMode: vi.fn().mockResolvedValue({ enabled: false, quotaBytes: 100 * 1024 * 1024 * 1024, normalQuotaBytes: 100 * 1024 * 1024 * 1024, demoAccountExists: true, sandboxUsedBytes: 0, sandboxFileCount: 0 }),
      setDemoMode: vi.fn().mockResolvedValue({ enabled: true, quotaBytes: 1024 * 1024 * 1024, normalQuotaBytes: 100 * 1024 * 1024 * 1024, demoAccountExists: true, sandboxUsedBytes: 256, sandboxFileCount: 2 }),
      resetDemoSandbox: vi.fn().mockResolvedValue({ enabled: true, quotaBytes: 1024 * 1024 * 1024, normalQuotaBytes: 100 * 1024 * 1024 * 1024, demoAccountExists: true, sandboxUsedBytes: 256, sandboxFileCount: 2 }),
      endDemoSessions: vi.fn().mockResolvedValue(undefined),
      listAuditEvents: vi.fn().mockResolvedValue([]),
      publishForm: vi.fn(),
      listFormResponses: vi.fn().mockResolvedValue([]),
      rename: vi.fn().mockResolvedValue({ key: "Strategy 2026", name: "Strategy 2026", size: 1, contentType: "application/vnd.zo.document+json", nativeType: "document", updatedAt: "2026-01-01T00:00:00.000Z", starred: false }),
      createShare: vi.fn().mockResolvedValue({ id: "transfer-123", key: "photo.jpg", name: "photo.jpg", size: 10, contentType: "image/jpeg", access: "public", kind: "transfer", expiresAt: null, createdAt: "2026-01-01T00:00:00.000Z" }),
      upload: vi.fn(),
      delete: vi.fn(),
      restoreTrash: vi.fn(),
      permanentlyDeleteTrash: vi.fn(),
      emptyTrash: vi.fn(),
      download: vi.fn((key: string) => Promise.resolve(key === "Strategy" ? new Response(JSON.stringify({ format: "zo-native", type: "document", version: 1, blocks: [] }), { headers: { "content-type": "application/vnd.zo.document+json" } }) : new Response(new Blob(["image bytes"], { type: "image/jpeg" })))),
      star: vi.fn(),
      unstar: vi.fn(),
      updateSharePasscode: vi.fn(),
      listShares: vi.fn().mockResolvedValue([{ id: "share-123", key: "photo.jpg", name: "photo.jpg", size: 10, contentType: "image/jpeg", access: "passcode", kind: "share", expiresAt: null, createdAt: "2026-01-01T00:00:00.000Z" }]),
      revokeShare: vi.fn(),
      createApiKey: vi.fn(),
      listApiKeys: vi.fn().mockResolvedValue([]),
      revokeApiKey: vi.fn(),
      createClusterInvitation: vi.fn().mockResolvedValue({ id: "11111111-1111-4111-8111-111111111111", folder: "Projects/Shared", role: "editor", recipient: null, createdAt: "2026-07-21T00:00:00.000Z", expiresAt: "2026-07-21T00:15:00.000Z", token: "zci_11111111111141118111111111111111_example" }),
      createClusterMount: vi.fn(),
      createClusterFolder: vi.fn(),
      deleteClusterInvitation: vi.fn(),
      deleteClusterMount: vi.fn(),
      deleteClusterObject: vi.fn(),
      deleteClusterPeer: vi.fn(),
      downloadClusterObject: vi.fn().mockResolvedValue(new Response(new Blob(["shared PDF"], { type: "application/pdf" }))),
      getClusterMountAccess: vi.fn().mockResolvedValue({ role: "editor" }),
      listClusterInvitations: vi.fn().mockResolvedValue([{ id: "22222222-2222-4222-8222-222222222222", folder: "Notes", role: "viewer", recipient: "Maya", createdAt: "2026-07-21T00:00:00.000Z", expiresAt: "2026-07-21T00:15:00.000Z" }]),
      listClusterMounts: vi.fn().mockResolvedValue([{ id: "33333333-3333-4333-8333-333333333333", remoteUrl: "https://alice.example/drive", remotePeerId: "44444444-4444-4444-8444-444444444444", folder: "Team plans", role: "viewer", recipient: null, author: "alice", createdAt: "2026-07-21T00:00:00.000Z" }]),
      listClusterObjects: vi.fn().mockResolvedValue([{ key: "remote-plan.pdf", name: "remote-plan.pdf", size: 42, contentType: "application/pdf", updatedAt: "2026-07-21T01:00:00.000Z", starred: false }]),
      listClusterPeers: vi.fn().mockResolvedValue([]),
      renameClusterObject: vi.fn(),
      updateClusterPeerRole: vi.fn(),
      uploadClusterObject: vi.fn(),
      listDatabases: vi.fn<() => Promise<DriveDatabase[]>>().mockResolvedValue([
        { id: "db-11111111-1111-4111-8111-111111111111", name: "app-data", engine: "sqlite", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", sizeBytes: 4096 },
        { id: "db-33333333-3333-4333-8333-333333333333", name: "archive-cache", engine: "redis", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", sizeBytes: 2048 }
      ]),
      listDatabaseEngines: vi.fn<() => Promise<DatabaseEngine[]>>(() => Promise.resolve([{ engine: "sqlite", name: "SQLite", packageName: "sqlite", availableVersion: "3.0.0", installedVersion: sqliteInstalled ? "3.0.0" : null, protocol: "sql", installed: sqliteInstalled, installedAt: sqliteInstalled ? "2026-07-20T00:00:00.000Z" : null, updatedAt: null, updateAvailable: false, workspaceAvailable: true }])),
      installDatabaseEngine: vi.fn((engine: DatabaseEngineId) => { if (engine === "sqlite") sqliteInstalled = true; return Promise.resolve({ engine, name: engine === "sqlite" ? "SQLite" : "Redis", packageName: engine, availableVersion: "3.0.0", installedVersion: "3.0.0", protocol: "sql" as const, installed: true, installedAt: "2026-07-20T00:00:00.000Z", updatedAt: null, updateAvailable: false, workspaceAvailable: engine === "sqlite" }); }),
      updateDatabaseEngine: vi.fn((engine: DatabaseEngineId) => Promise.resolve({ engine, name: engine === "sqlite" ? "SQLite" : "Redis", packageName: engine, availableVersion: "3.0.0", installedVersion: "3.0.0", protocol: "sql" as const, installed: true, installedAt: "2026-07-20T00:00:00.000Z", updatedAt: "2026-07-21T00:00:00.000Z", updateAvailable: false, workspaceAvailable: engine === "sqlite" })),
      createDatabase: vi.fn(),
      deleteDatabase: vi.fn(),
      importDatabase: vi.fn(),
      exportDatabase: vi.fn().mockResolvedValue(new Blob(["sqlite database"])),
      getDatabaseImportSettings: vi.fn().mockResolvedValue({ importLimitBytes: 100 * 1024 * 1024, minImportLimitBytes: 1024 * 1024, maxImportLimitBytes: 100 * 1024 * 1024 * 1024 }),
      setDatabaseImportLimit: vi.fn(),
      listDatabaseApiKeys: vi.fn().mockResolvedValue([]),
      createDatabaseApiKey: vi.fn().mockResolvedValue({ id: "key-11111111-1111-4111-8111-111111111111", databaseId: "db-11111111-1111-4111-8111-111111111111", name: "Production backend", prefix: "zdb_test", scopes: ["read", "write"], createdAt: "2026-01-01T00:00:00.000Z", expiresAt: null, lastUsedAt: null, apiKey: "zdb_test_value" }),
      revokeDatabaseApiKey: vi.fn(),
      listDatabaseTables: vi.fn().mockResolvedValue([{ name: "tasks", schema: "CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT)" }]),
      listDatabaseRows: vi.fn().mockResolvedValue({ columns: ["id", "title"], rows: [{ id: 1, title: "Ship Database Engines" }], total: 1 }),
      queryDatabase: vi.fn().mockResolvedValue({ columns: ["title"], rows: [{ title: "Ship Database Engines" }], changes: 0, lastInsertRowid: null }),
      executeDatabase: vi.fn().mockResolvedValue({ engine: "redis", result: "PONG" }),
      listFunctions: vi.fn().mockResolvedValue([
        { id: "fn-11111111-1111-4111-8111-111111111111", name: "greet", runtime: "javascript", source: "export default async function handler(input) { return input; }", visibility: "private", cron: null, enabled: true, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", lastRunAt: null, lastRunStatus: null },
        { id: "fn-22222222-2222-4222-8222-222222222222", name: "archive-worker", runtime: "python", source: "def handler(input): return input", visibility: "private", cron: null, enabled: false, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", lastRunAt: null, lastRunStatus: null }
      ]),
      createFunction: vi.fn(),
      updateFunction: vi.fn(),
      deleteFunction: vi.fn(),
      runFunction: vi.fn(),
      listFunctionRuns: vi.fn().mockResolvedValue([{ id: "run-11111111-1111-4111-8111-111111111111", functionId: "fn-11111111-1111-4111-8111-111111111111", startedAt: "2026-07-21T00:00:00.000Z", finishedAt: "2026-07-21T00:00:00.143Z", status: "success", output: { greeting: "Hello, Zo" }, logs: "", trigger: "manual" }])
    };

    const authClient = {
      getAuthStatus: vi.fn().mockResolvedValue({ authenticated: true, registrationAllowed: false, user: { id: "owner", username: "sayyid", access: "write", role: "super", isOwner: true } }),
      login: vi.fn(),
      logout: vi.fn(),
      registerInitialUser: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn(),
      listAccountMembers: vi.fn().mockResolvedValue([{ id: "owner", username: "sayyid", access: "write", role: "super", isOwner: true, isDemo: false, createdAt: "2026-01-01T00:00:00.000Z" }]),
      createAccountMember: vi.fn().mockResolvedValue({ id: "demo", username: "demo", access: "write", role: "regular", isOwner: false, isDemo: true, createdAt: "2026-07-22T00:00:00.000Z" }),
      updateAccountMember: vi.fn(),
      deleteAccountMember: vi.fn()
    };

    render(<DriveApp client={client} authClient={authClient} />);

    expect(await screen.findByRole("link", { name: "Back to Zo Drive landing page" })).toHaveAttribute("href", "/");
    expect(await screen.findByText("2 files")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveAttribute("title", "Sign out");
    expect(screen.getByRole("button", { name: "ZominAI" })).toHaveAttribute("title", "Open ZominAI chat");
    expect(screen.getByTestId("search-controls")).toHaveClass("order-3", "basis-full");
    expect(screen.getByTestId("search-controls")).toContainElement(screen.getByRole("textbox", { name: "Search files" }));
    expect(screen.getByTestId("search-controls")).toContainElement(screen.getByRole("button", { name: "Advanced search" }));
    expect(screen.getByRole("button", { name: "Open upload menu" })).toBeInTheDocument();
    expect(screen.getByTestId("header-actions")).toHaveClass("order-2", "ml-auto");
    expect(screen.getByTestId("header-actions")).toContainElement(screen.getByRole("button", { name: "ZominAI" }));
    expect(screen.getByTestId("header-actions")).toContainElement(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByTestId("header-actions")).toContainElement(screen.getByRole("button", { name: "Sign out" }));
    expect(screen.getByTestId("drive-workspace")).toHaveClass("h-dvh", "overflow-hidden");
    expect(document.getElementById("drive-navigation")).toHaveClass("md:overflow-y-auto");
    expect(screen.getByTestId("storage-card")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add photo.jpg to Starred" })).not.toHaveClass("md:opacity-0");
    expect(screen.getByRole("button", { name: "Share photo.jpg" })).not.toHaveClass("md:opacity-0");
    expect(screen.getByRole("button", { name: "Move photo.jpg to Trash" })).not.toHaveClass("md:opacity-0");
    fireEvent.click(screen.getByRole("button", { name: "Collapse navigation" }));
    expect(document.getElementById("drive-navigation")).toHaveClass("md:overflow-visible");
    expect(screen.getByRole("button", { name: "New" })).toHaveAttribute("title", "New");
    expect(screen.getByRole("button", { name: "My Drive" })).toHaveAttribute("title", "My Drive");
    expect(screen.getByRole("button", { name: "Zo Databases" })).toHaveAttribute("title", "Zo Databases");
    expect(screen.getByRole("button", { name: "Zo Shared Drives" })).toHaveAttribute("title", "Zo Shared Drives");
    expect(screen.getByRole("button", { name: "New" })).toHaveAttribute("data-tooltip", "New");
    expect(screen.getByRole("button", { name: "Recent" })).toHaveAttribute("data-tooltip", "Recent");
    expect(screen.getByRole("button", { name: "Zo Databases" })).toHaveAttribute("data-tooltip", "Zo Databases");
    expect(screen.getByRole("button", { name: "Zo Shared Drives" })).toHaveAttribute("data-tooltip", "Zo Shared Drives");
    expect(screen.getByRole("button", { name: "Zo Databases" })).toHaveClass("after:content-[attr(data-tooltip)]");
    expect(screen.getByRole("button", { name: "Zo Shared Drives" })).toHaveClass("after:content-[attr(data-tooltip)]");
    fireEvent.click(screen.getByRole("button", { name: "Expand navigation" }));
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
    let finishFirstWarmup!: () => void;
    let warmupCalls = 0;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input).includes("/zominai/health")) {
        return new Response(JSON.stringify({ model: "Bonsai-8B-Q1_0.gguf", models: ["Bonsai-8B-Q1_0.gguf", "Bonsai-27B-Q4_K_M.gguf"], status: "ready" }), { status: 200 });
      }
      if (String(input).includes("/zominai/warmup")) {
        warmupCalls += 1;
        if (warmupCalls <= 2) return await new Promise<Response>((resolve) => { finishFirstWarmup = () => resolve(new Response(JSON.stringify({ model: "Bonsai-8B-Q1_0.gguf", status: "ready" }), { status: 200 })); });
        return new Response(JSON.stringify({ model: "Bonsai-8B-Q1_0.gguf", status: "ready" }), { status: 200 });
      }
      if (String(input).includes("/zominai/chat")) {
        return new Response(JSON.stringify({ choices: [{ message: { content: "Hello from your local Bonsai runtime." } }] }), { status: 200 });
      }
      throw new Error("Unavailable local service");
    });
    fireEvent.click(screen.getByRole("button", { name: "ZominAI" }));
    const zominAiDrawer = await screen.findByRole("complementary", { name: "ZominAI chat" });
    expect(zominAiDrawer).toHaveClass("md:relative", "md:w-[var(--zominai-drawer-width)]", "md:border-l", "md:border-slate-200", "duration-500");
    expect(screen.getByLabelText("ZominAI conversation").parentElement).toHaveClass("min-h-0");
    expect(screen.getByLabelText("ZominAI conversation").parentElement?.parentElement).toHaveClass("flex", "min-h-0", "flex-1", "flex-col");
    expect(screen.getByRole("button", { name: "Resize ZominAI chat" })).toHaveClass("w-5", "cursor-col-resize", "group");
    expect(screen.getAllByAltText("ZominAI Pegasus")).toHaveLength(1);
    expect(await screen.findByLabelText("ZominAI warm-up status")).toHaveTextContent("Warming up my system");
    expect(screen.getByRole("textbox", { name: "Message ZominAI" })).toBeDisabled();
    await act(async () => finishFirstWarmup());
    expect(await screen.findByLabelText("ZominAI ready")).toBeInTheDocument();
    expect(screen.getAllByAltText("ZominAI Pegasus")).toHaveLength(2);
    expect(within(screen.getByLabelText("ZominAI conversation")).getByAltText("ZominAI Pegasus")).toHaveClass("size-20", "rounded-3xl");
    expect(fetchSpy).toHaveBeenCalledWith("http://localhost:3000/zominai/warmup", expect.objectContaining({ body: JSON.stringify({ model: "Bonsai-8B-Q1_0.gguf" }), method: "POST" }));
    fireEvent.click(screen.getByRole("button", { name: "Close ZominAI chat" }));
    expect(warmupCalls).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "ZominAI" }));
    expect(await screen.findByLabelText("ZominAI warm-up status")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message ZominAI" })).toBeDisabled();
    expect(warmupCalls).toBe(2);
    await act(async () => finishFirstWarmup());
    expect(await screen.findByLabelText("ZominAI ready")).toBeInTheDocument();
    const modelSelector = screen.getByRole("combobox", { name: "ZominAI model" });
    expect(modelSelector).toHaveValue("Bonsai-8B-Q1_0.gguf");
    expect(within(modelSelector).getAllByRole("option")).toHaveLength(2);
    fireEvent.change(modelSelector, { target: { value: "Bonsai-27B-Q4_K_M.gguf" } });
    expect(modelSelector).toHaveValue("Bonsai-27B-Q4_K_M.gguf");
    await waitFor(() => expect(window.localStorage.getItem("zo-drive:zominai:v1")).toContain("Bonsai-27B-Q4_K_M.gguf"));
    expect(screen.getByRole("button", { name: "Refresh ZominAI connection" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New ZominAI chat" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "ZominAI chat history" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Toggle ZominAI chat history" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Open upload menu" })).toHaveClass("md:inline-flex");
    expect(screen.getByTestId("dashboard-actions")).toContainElement(screen.getByRole("button", { name: "Open upload menu" }));
    expect(screen.getByTestId("dashboard-actions")).toContainElement(screen.getByRole("button", { name: "List view" }));
    fireEvent.click(screen.getByRole("button", { name: "Toggle ZominAI chat history" }));
    expect(screen.getByRole("navigation", { name: "ZominAI chat history" })).toHaveClass("absolute");
    expect(screen.getByRole("button", { name: "Toggle ZominAI chat history" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("textbox", { name: "Message ZominAI" })).toBeEnabled();
    expect(screen.getByLabelText("ZominAI context used")).toHaveTextContent("Context used");
    expect(screen.getByRole("button", { name: "Compact ZominAI context" })).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "Hello ZominAI" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    expect(await screen.findByText("Hello from your local Bonsai runtime.")).toBeInTheDocument();
    expect(screen.getByLabelText("ZominAI response metrics")).toHaveTextContent("Completed in");
    expect(screen.getByLabelText("ZominAI response metrics")).toHaveTextContent("TPS unavailable");
    expect(fetchSpy).toHaveBeenCalledWith("http://localhost:3000/zominai/chat", expect.objectContaining({ method: "POST" }));
    const firstChatRequest = fetchSpy.mock.calls.find(([input]) => String(input).includes("/zominai/chat"));
    const greetingRequest = JSON.parse(String(firstChatRequest?.[1]?.body)) as { model: string; tool_choice?: string; tools?: unknown[] };
    expect(greetingRequest).toMatchObject({ model: "Bonsai-27B-Q4_K_M.gguf" });
    expect(greetingRequest.tool_choice).toBeUndefined();
    expect(greetingRequest.tools).toBeUndefined();
    expect(window.localStorage.getItem("zo-drive:zominai:chats:v1")).toContain("Hello ZominAI");
    fireEvent.click(screen.getByRole("button", { name: "Rename chat Hello ZominAI" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Chat title" }), { target: { value: "Runtime check" } });
    fireEvent.click(screen.getByRole("button", { name: "Save chat title" }));
    expect(screen.getByRole("button", { name: "Rename chat Runtime check" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "New ZominAI chat" }));
    expect(screen.getByText("Ask about your Drive")).toBeInTheDocument();
    fetchSpy.mockReset();
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "Your Zo Computer has 512 GB of disk capacity." } }] }), { status: 200 }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "How much storage do I have on this machine?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    expect(await screen.findByText("Your Zo Computer has 512 GB of disk capacity.")).toBeInTheDocument();
    expect(client.getUsage).toHaveBeenCalled();
    const storageRequest = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as { messages: Array<{ content: string; role: string }>; stream: boolean; tool_choice?: string; tools?: unknown[] };
    expect(storageRequest.stream).toBe(true);
    expect(storageRequest).toMatchObject({ stream_options: { include_usage: true } });
    expect(storageRequest.tool_choice).toBeUndefined();
    expect(storageRequest.tools).toBeUndefined();
    expect(storageRequest.messages[0]).toEqual(expect.objectContaining({ role: "system", content: expect.stringContaining("get_storage_usage tool") }));
    fireEvent.click(screen.getByRole("button", { name: "New ZominAI chat" }));
    fetchSpy.mockReset();
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ iso: "2026-07-22T15:30:00.000Z", local: "Wednesday, 22 July 2026 at 15:30:00 UTC", timeZone: "UTC" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "The Zo Computer time is 15:30 UTC on 22 July 2026." } }] }), { status: 200 }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "What is the date and time on this machine?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    expect(await screen.findByText("The Zo Computer time is 15:30 UTC on 22 July 2026.")).toBeInTheDocument();
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain("/zominai/time");
    const timeRequest = JSON.parse(String(fetchSpy.mock.calls[1]?.[1]?.body)) as { messages: Array<{ content: string; role: string }>; tools?: unknown[] };
    expect(timeRequest.tools).toBeUndefined();
    expect(timeRequest.messages[0]?.content).toContain("2026-07-22T15:30:00.000Z");
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "You asked for the date and time on this machine." } }] }), { status: 200 }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "What did I ask you about?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    expect(await screen.findByText("You asked for the date and time on this machine.")).toBeInTheDocument();
    const followUpRequest = JSON.parse(String(fetchSpy.mock.calls[2]?.[1]?.body)) as { messages: Array<{ content: string; role: string }> };
    expect(followUpRequest.messages).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: "user", content: "What is the date and time on this machine?" }),
      expect.objectContaining({ role: "assistant", content: "The Zo Computer time is 15:30 UTC on 22 July 2026." }),
      expect.objectContaining({ role: "user", content: "What did I ask you about?" })
    ]));
    fireEvent.click(screen.getByRole("button", { name: "New ZominAI chat" }));
    fetchSpy.mockReset();
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "Your Zo Drive contains 28 files. That is the Drive count, not every operating-system file." } }] }), { status: 200 }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "How many files do I have on my system?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    expect(await screen.findByText("Your Zo Drive contains 28 files. That is the Drive count, not every operating-system file.")).toBeInTheDocument();
    const fileCountRequest = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as { messages: Array<{ content: string; role: string }>; tools?: unknown[] };
    expect(fileCountRequest.tools).toBeUndefined();
    expect(fileCountRequest.messages[0]?.content).toContain('"fileCount":28');
    expect(fileCountRequest.messages[0]?.content).toContain("not a count of every operating-system file");
    fireEvent.click(screen.getByRole("button", { name: "New ZominAI chat" }));
    client.list.mockClear();
    fetchSpy.mockReset();
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "guide.pdf is the largest file at 20 B." } }] }), { status: 200 }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "Tell me which file has the biggest file size." } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    expect(await screen.findByText("guide.pdf is the largest file at 20 B.")).toBeInTheDocument();
    expect(client.list).toHaveBeenCalledWith({ prefix: undefined });
    const largestFileRequest = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as { messages: Array<{ content: string; role: string }>; tools?: unknown[] };
    const largestFileContent = largestFileRequest.messages[0]?.content ?? "";
    expect(largestFileRequest.tools).toBeUndefined();
    expect(largestFileContent).toContain("current recursive Zo Drive file inventory");
    expect(largestFileContent).toContain('"largestFile":{"contentType":"application/pdf","key":"guide.pdf"');
    expect(largestFileContent).toContain('"totalBytes":35');
    expect(largestFileContent.indexOf('"key":"guide.pdf"')).toBeLessThan(largestFileContent.indexOf('"key":"photo.jpg"'));
    fireEvent.click(screen.getByRole("button", { name: "New ZominAI chat" }));
    fetchSpy.mockReset();
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "", tool_calls: [{ id: "drive-list", function: { name: "list_drive", arguments: "{}" } }] } }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "Your Drive has the files I found." } }] }), { status: 200 }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "What is in my Drive?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    expect(await screen.findByText("Your Drive has the files I found.")).toBeInTheDocument();
    expect(client.list).toHaveBeenCalledWith({ prefix: undefined });
    const toolFollowUp = JSON.parse(String(fetchSpy.mock.calls[1]?.[1]?.body)) as { messages: Array<{ role: string; tool_call_id?: string; tool_calls?: Array<{ type?: string }> }> };
    expect(toolFollowUp.messages).toEqual(expect.arrayContaining([expect.objectContaining({ role: "tool", tool_call_id: "drive-list" })]));
    expect(toolFollowUp.messages).toEqual(expect.arrayContaining([expect.objectContaining({ role: "assistant", tool_calls: [expect.objectContaining({ type: "function" })] })]));
    fireEvent.click(screen.getByRole("button", { name: "New ZominAI chat" }));
    fetchSpy.mockReset();
    fetchSpy.mockResolvedValueOnce(new Response('data: {"choices":[{"delta":{"content":"Streamed"}}]}\n\ndata: {"choices":[{"delta":{"content":" response."}}]}\n\ndata: {"choices":[],"usage":{"completion_tokens":12},"timings":{"predicted_n":12,"predicted_ms":500,"predicted_per_second":24}}\n\ndata: [DONE]\n\n', { headers: { "content-type": "text/event-stream" }, status: 200 }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "Stream this reply" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    expect(await screen.findByText("Streamed response.")).toBeInTheDocument();
    expect(screen.getAllByLabelText("ZominAI response metrics").at(-1)).toHaveTextContent("Completed in");
    expect(screen.getAllByLabelText("ZominAI response metrics").at(-1)).toHaveTextContent("24.0 tok/s");
    fireEvent.click(screen.getByRole("button", { name: "New ZominAI chat" }));
    fetchSpy.mockReset();
    fetchSpy.mockImplementationOnce(async (_input, init) => await new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Stopped", "AbortError")), { once: true });
    }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "Keep thinking until I stop you" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop ZominAI response" }));
    expect(await screen.findByText("Response stopped.")).toBeInTheDocument();
    expect(screen.getAllByLabelText("ZominAI response metrics").at(-1)).toHaveTextContent("Stopped after");
    expect(screen.getByRole("button", { name: "Retry message to ZominAI" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "New ZominAI chat" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete chat New chat" }));
    expect(screen.queryByRole("button", { name: "Delete chat New chat" })).not.toBeInTheDocument();
    fetchSpy.mockResolvedValue(new Response('event: zominai-error\ndata: {"error":{"code":"ZOMINAI_UNAVAILABLE","message":"The private Bonsai runtime is unavailable. Try again shortly."}}\n\n', { headers: { "content-type": "text/event-stream" }, status: 200 }));
    fireEvent.change(screen.getByRole("textbox", { name: "Message ZominAI" }), { target: { value: "Are you there?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message to ZominAI" }));
    expect(await screen.findByLabelText("ZominAI not ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry message to ZominAI" })).toHaveTextContent("Try again");
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "I am back online." } }] }), { status: 200 }));
    fireEvent.click(screen.getByRole("button", { name: "Retry message to ZominAI" }));
    expect(await screen.findByText("I am back online.")).toBeInTheDocument();
    expect(screen.getAllByText("Are you there?")).toHaveLength(1);
    expect(screen.queryByText(/I could not connect to ZominAI/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry message to ZominAI" })).not.toBeInTheDocument();
    expect(await screen.findByLabelText("ZominAI ready")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ZominAI" }));
    expect(screen.queryByRole("complementary", { name: "ZominAI chat" })).not.toBeInTheDocument();
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ state: "downloading", downloadedBytes: 1, expectedBytes: 2, progress: 0.5, detail: "Downloading", updatedAt: "2026-07-21T00:00:00.000Z" }), { status: 200 }));
    fireEvent.click(screen.getByRole("button", { name: "ZominAI" }));
    expect(await screen.findByRole("heading", { name: "Install Bonsai 8B once on this Zo Computer." })).toBeInTheDocument();
    fetchSpy.mockRestore();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByRole("link", { name: "Landing page" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Documentation" })).toHaveAttribute("href", expect.stringContaining("?docs=1&mode=gui"));
    expect(screen.getByRole("button", { name: "ZominAI settings" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ZominAI settings" }));
    expect((await screen.findAllByRole("heading", { name: "ZominAI settings" })).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("heading", { name: /ZominAI Pronounced ZOH-min A\.I\./ })).toBeInTheDocument();
    expect(screen.getByText("Inspired by Google Gemini.")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "ZominAI resources" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /PrismML overview/ })).toHaveAttribute("href", "https://prismml.com/");
    expect(screen.getByRole("link", { name: /Bonsai model & licence/ })).toHaveAttribute("href", "https://huggingface.co/prism-ml/Bonsai-27B-gguf");
    expect(screen.getByRole("link", { name: /Runtime installation docs/ })).toHaveAttribute("href", "https://github.com/ggml-org/llama.cpp/blob/master/docs/install.md");
    expect(screen.getByRole("button", { name: "ZominAI menu: Check runtime" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "ZominAI menu: Talk to ZominAI" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ZominAI menu: Install or repair" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ZominAI menu: Preferences" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ZominAI menu: Remove version" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "ZominAI menu: Install or repair" }));
    expect(screen.getByText("Managed runtime")).toBeInTheDocument();
    expect(screen.getByText(/browser does not need WebGPU/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bonsai 8B model" })).toHaveAttribute("href", "https://huggingface.co/prism-ml/Bonsai-8B-gguf");
    expect(screen.getByRole("link", { name: /PrismML overview/ })).toHaveAttribute("href", "https://prismml.com/");
    expect(screen.getByRole("link", { name: /Bonsai model & licence/ })).toHaveAttribute("href", "https://huggingface.co/prism-ml/Bonsai-27B-gguf");
    expect(screen.getByRole("link", { name: /Runtime installation docs/ })).toHaveAttribute("href", "https://github.com/ggml-org/llama.cpp/blob/master/docs/install.md");
    fireEvent.click(screen.getByRole("button", { name: "ZominAI menu: Preferences" }));
    const systemInstructions = screen.getByRole("textbox", { name: "ZominAI system instructions" });
    expect(systemInstructions).toHaveAttribute("maxLength", "2000");
    expect((systemInstructions as HTMLTextAreaElement).value).toContain("Answer directly");
    fireEvent.change(systemInstructions, { target: { value: "Reply as a concise operator." } });
    expect(screen.getByText("28 / 2,000 characters")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "ZominAI runtime address" }), { target: { value: "http://127.0.0.1:9000" } });
    await waitFor(() => expect(window.localStorage.getItem("zo-drive:zominai:v1")).toContain("Reply as a concise operator."));
    fireEvent.click(screen.getByRole("button", { name: "ZominAI menu: Remove version" }));
    fireEvent.click(screen.getByRole("button", { name: "Uninstall ZominAI browser settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm uninstall ZominAI" }));
    await waitFor(() => expect(window.localStorage.getItem("zo-drive:zominai:v1")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByRole("button", { name: "User access" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Demo Mode" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Audit trail" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Theme" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Demo Mode" }));
    expect(await screen.findByRole("heading", { name: "A safe, bounded Drive for demonstrations." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset demo data" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "End all demo sessions" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Turn Demo Mode on" }));
    await waitFor(() => expect(client.setDemoMode).toHaveBeenCalledWith(true));
    expect(await screen.findByText("The 1 GB cap is active.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.click(screen.getByRole("button", { name: "User access" }));
    expect(await screen.findByText("Demo credentials are public")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Demo account" }));
    expect(screen.getByRole("combobox", { name: "New user access" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "New user role" })).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "New user username" }), { target: { value: "demo" } });
    fireEvent.change(screen.getByRole("textbox", { name: "New user password" }), { target: { value: "public-demo" } });
    fireEvent.click(screen.getByRole("button", { name: "Add user" }));
    await waitFor(() => expect(authClient.createAccountMember).toHaveBeenCalledWith({ username: "demo", password: "public-demo", access: "write", role: "regular", isDemo: true }));
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Theme" }));
    expect(await screen.findByRole("heading", { name: "Choose your Drive theme." })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use Zo Computer" }));
    expect(screen.getByTestId("drive-workspace")).toHaveAttribute("data-drive-theme", "zo-computer");
    expect(window.localStorage.getItem("zo-drive:theme:v1")).toBe("zo-computer");
    fireEvent.click(screen.getByRole("button", { name: "Use Zo Drive" }));
    expect(screen.getByTestId("drive-workspace")).toHaveAttribute("data-drive-theme", "zo-drive");
    fireEvent.click(screen.getByRole("button", { name: "Use Google Drive" }));
    expect(screen.getByTestId("drive-workspace")).toHaveAttribute("data-drive-theme", "google-drive");
    expect(window.localStorage.getItem("zo-drive:theme:v1")).toBe("google-drive");
    fireEvent.click(screen.getByRole("button", { name: "Use Zo Light" }));
    expect(screen.getByTestId("drive-workspace")).toHaveAttribute("data-drive-theme", "zo-light");
    expect(window.localStorage.getItem("zo-drive:theme:v1")).toBe("zo-light");
    fireEvent.click(screen.getByRole("button", { name: "Use Zo Dark" }));
    expect(screen.getByTestId("drive-workspace")).toHaveAttribute("data-drive-theme", "zo-dark");
    expect(window.localStorage.getItem("zo-drive:theme:v1")).toBe("zo-dark");
    fireEvent.click(screen.getByRole("button", { name: "Use Zo System" }));
    expect(screen.getByTestId("drive-workspace")).toHaveAttribute("data-drive-theme", "zo-system");
    expect(window.localStorage.getItem("zo-drive:theme:v1")).toBe("zo-system");
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.click(screen.getByRole("button", { name: "API Keys" }));
    expect(await screen.findByRole("heading", { name: "API Keys" })).toBeInTheDocument();
    expect(screen.getByText("Zo Drive URL")).toBeInTheDocument();
    expect(screen.getByText("http://localhost:3000/")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy Zo Drive URL" })).toBeInTheDocument();
    for (const expiry of ["10 minutes", "1 hour", "12 hours", "1 day", "7 days", "10 days", "14 days"]) {
      expect(screen.getByRole("option", { name: expiry })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: "API Keys" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "List view" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Grid view" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Zo Databases" }));
    expect(await screen.findByRole("heading", { name: "Zo Databases" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Build with Zo Databases" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /View your databases/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Zo Shared Drives" }));
    expect(await screen.findByRole("heading", { name: "Zo Shared Drives" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open upload menu" })).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Share folders with Zo Shared Drives" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Share folders with Zo Shared Drives" }).closest("section")).toHaveClass("w-full");
    expect(screen.getByRole("heading", { name: "Share folders with Zo Shared Drives" }).closest("section")).not.toHaveClass("max-w-3xl");
    expect(screen.getByRole("tab", { name: "Shared Folders" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Connected Folders" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tab", { name: "Share a folder" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Private by default")).toBeInTheDocument();
    expect(screen.getByText("Inspired by Synology NAS Drive.")).toBeInTheDocument();
    expect(screen.getByText("How Shared Drives work")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Connected Folders" }));
    expect(screen.getByRole("tab", { name: "Connected Folders" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("Shared by alice")).toBeInTheDocument();
    expect(screen.getByText("Read only")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search files" }), { target: { value: "remote-plan" } });
    const sharedDriveSearchResults = await screen.findByRole("region", { name: "Shared Drive file search results" });
    await waitFor(() => expect(sharedDriveSearchResults).toHaveTextContent("remote-plan.pdf"));
    fireEvent.change(screen.getByRole("textbox", { name: "Search files" }), { target: { value: "" } });
    fireEvent.click(screen.getByRole("tab", { name: "Shared Folders" }));
    expect(screen.getByRole("heading", { name: "Exposed folders" })).toBeInTheDocument();
    expect(screen.getByText("Pending pairing keys")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel key" })).toBeInTheDocument();
    fireEvent.click(await screen.findByLabelText("Share folder Notes"));
    fireEvent.click(screen.getByRole("button", { name: "Create 1 pairing key" }));
    await waitFor(() => expect(client.createClusterInvitation).toHaveBeenCalledWith({ folder: "Notes", role: "editor", recipient: null }));
    expect(await screen.findByText("Send this to your collaborator")).toBeInTheDocument();
    expect(screen.getAllByText("Zo Drive URL").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("button", { name: "Copy current Zo Drive URL" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Join a folder" }));
    expect(screen.getByText(/Your own folders remain private/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Zo Functions" }));
    expect(await screen.findByRole("heading", { name: "Zo Functions" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open upload menu" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search files" }), { target: { value: "greet" } });
    expect(await screen.findByText("1 matching")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search files" }), { target: { value: "missing-function" } });
    expect(await screen.findByText("No functions match “missing-function”.")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search files" }), { target: { value: "" } });
    expect(await screen.findByRole("heading", { name: "Run small jobs without another service." })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Editor" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("group", { name: "Function editor actions" })).toHaveClass("justify-end");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Invocation timeline" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Function runs" }));
    expect(await screen.findByRole("heading", { name: "Test run" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recent runs" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Logs" }));
    expect(await screen.findByRole("heading", { name: "Invocation timeline" })).toBeInTheDocument();
    const invocation = await screen.findByRole("button", { name: /Run now from Zo Drive/ });
    expect(invocation).toHaveTextContent("Took 143 ms");
    expect(invocation).toHaveTextContent('Result: {"greeting":"Hello, Zo"}');
    fireEvent.click(invocation);
    expect(screen.getByText("Function output")).toBeInTheDocument();
    expect(screen.getAllByText((_, element) => element?.tagName === "CODE" && element.textContent?.includes('"greeting": "Hello, Zo"') === true).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: "Editor" }));
    fireEvent.click(screen.getByRole("button", { name: /Public endpoint/ }));
    expect(screen.getByText("/public/functions/fn-11111111-1111-4111-8111-111111111111/invoke", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Save changes to activate this endpoint publicly.")).toBeInTheDocument();
    expect(screen.getByLabelText("Public function request body")).toHaveTextContent('"input": {');
    expect(screen.getByText(/Send parameters inside/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open crontab.guru cron helper" })).toHaveAttribute("href", "https://crontab.guru/");

    fireEvent.click(screen.getByRole("button", { name: "Zo Databases" }));
    expect(await screen.findByRole("heading", { name: "Zo Databases" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open upload menu" })).not.toBeInTheDocument();
    expect(screen.getByText("Open-source database catalog")).toBeInTheDocument();
    expect(screen.getByText("DuckDB")).toBeInTheDocument();
    expect(screen.getByText("Redis")).toBeInTheDocument();
    expect(screen.getByText("Kuzu")).toBeInTheDocument();
    expect(screen.getByText("LanceDB")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Install Redis" }));
    await waitFor(() => expect(client.installDatabaseEngine).toHaveBeenCalledWith("redis"));
    expect(await screen.findByRole("button", { name: "Create Redis database" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update Redis" })).toBeInTheDocument();
    expect(screen.getByTestId("database-engine-actions-redis")).toHaveClass("grid", "grid-cols-[minmax(0,1fr)_2.75rem]");
    expect(screen.getByTestId("database-engine-actions-duckdb").querySelector("button")).toHaveClass("w-full");
    fireEvent.click(screen.getByRole("button", { name: "Install SQLite" }));
    await waitFor(() => expect(client.installDatabaseEngine).toHaveBeenCalledWith("sqlite"));
    fireEvent.click(await screen.findByRole("button", { name: "Create SQLite database" }));
    expect(screen.getByRole("heading", { name: "Your instances" }).closest("aside")?.parentElement).toHaveClass("mt-8");
    expect(screen.getByRole("button", { name: "Import SQLite file" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import limit: 100.0 MB" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search files" }), { target: { value: "app-data" } });
    expect(await screen.findByText("app-data")).toBeInTheDocument();
    expect(screen.queryByText("archive-cache")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search files" }), { target: { value: "" } });
    fireEvent.click(await screen.findByRole("button", { name: /app-data sqlite/i }));
    expect(await screen.findByRole("button", { name: "Back to your databases" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Your instances" })).not.toBeInTheDocument();
    expect(await screen.findByText("tasks")).toBeInTheDocument();
    expect(await screen.findByText("Ship Database Engines")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "SQL editor" }));
    fireEvent.click(screen.getByRole("button", { name: "Run query" }));
    await waitFor(() => expect(client.queryDatabase).toHaveBeenCalledWith(expect.objectContaining({ id: "db-11111111-1111-4111-8111-111111111111" })));
    fireEvent.click(screen.getByRole("button", { name: "Backend access" }));
    expect(await screen.findByRole("heading", { name: "Connect from your backend" })).toBeInTheDocument();
    expect(screen.getByText("Query endpoint")).toBeInTheDocument();
    expect(screen.getByText("Node.js example")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "My Drive" }));
    const notes = await screen.findByText("Notes");
    expect(notes).toBeInTheDocument();
    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    expect(screen.getByTestId("drive-entries")).toHaveClass("w-full", "min-w-0", "max-w-full");
    expect(screen.getByText("15 B used of 100.0 GB")).toBeInTheDocument();
    fireEvent.click(screen.getByText("guide.pdf"));
    expect(await screen.findByRole("dialog", { name: "Preview guide.pdf" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View PDF full screen" }));
    expect(await screen.findByRole("dialog", { name: "Full screen PDF guide.pdf" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(await screen.findByRole("dialog", { name: "Preview guide.pdf" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close preview" }));
    fireEvent.click(screen.getByRole("button", { name: "View storage breakdown" }));
    expect(await screen.findByRole("dialog", { name: "Storage breakdown" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Storage breakdown content" })).toHaveClass("overflow-y-auto");
    expect(screen.getByText("Photos")).toBeInTheDocument();
    expect(screen.getByText(/Zo system files & other machine data/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Set storage limit to 200 GB" }));
    await waitFor(() => expect(client.setQuota).toHaveBeenCalledWith(200 * 1024 * 1024 * 1024));
    fireEvent.click(screen.getByRole("button", { name: "Close storage breakdown" }));

    fireEvent.click(screen.getByRole("button", { name: /Zo Transfer/ }));
    expect(await screen.findByRole("heading", { name: "Zo Transfer" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open upload menu" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search files" }), { target: { value: "photo.jpg" } });
    expect(await screen.findByRole("heading", { name: "Search results" })).toBeInTheDocument();
    expect(screen.getAllByText("photo.jpg").length).toBeGreaterThan(0);
    fireEvent.change(screen.getByRole("textbox", { name: "Search files" }), { target: { value: "" } });
    expect(screen.getByText("Send a file with Zo Transfer")).toBeInTheDocument();
    expect(screen.getByText("Payment-gated downloads are not enabled yet.")).toBeInTheDocument();
    const transferViews = within(screen.getByRole("tablist", { name: "Zo Transfer views" }));
    expect(transferViews.getByRole("tab", { name: "Transfer To" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(transferViews.getByRole("tab", { name: "Active Transfers" }));
    expect(await screen.findByRole("heading", { name: "Active transfers" })).toBeInTheDocument();
    expect(screen.getByText("No active transfers yet.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Send a file with Zo Transfer" })).not.toBeInTheDocument();
    fireEvent.click(transferViews.getByRole("tab", { name: "Transfer To" }));
    expect(await screen.findByText("Send a file with Zo Transfer")).toBeInTheDocument();
    await waitFor(() => expect(client.list).toHaveBeenCalledWith({}));
    fireEvent.click(screen.getByText("photo.jpg"));
    fireEvent.click(screen.getByRole("button", { name: "Create public link" }));
    await waitFor(() => expect(client.createShare).toHaveBeenCalledWith(expect.objectContaining({ access: "public", key: "photo.jpg", kind: "transfer" })));
    fireEvent.click(screen.getByText("Passcode"));
    fireEvent.change(screen.getByLabelText("Transfer passcode"), { target: { value: "transfer-secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Create protected link" }));
    await waitFor(() => expect(client.createShare).toHaveBeenLastCalledWith(expect.objectContaining({ access: "passcode", key: "photo.jpg", kind: "transfer", passcode: "transfer-secret" })));
    fireEvent.click(screen.getByRole("button", { name: "My Drive" }));

    fireEvent.click(screen.getByRole("button", { name: "Zo Paste" }));
    expect(await screen.findByRole("heading", { name: "Zo Paste" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open upload menu" })).not.toBeInTheDocument();
    expect(screen.getByText("Inspired by Pastebin.")).toBeInTheDocument();
    await waitFor(() => expect(client.list).toHaveBeenLastCalledWith(expect.objectContaining({ type: "paste" })));
    fireEvent.click(screen.getByRole("button", { name: "My Drive" }));

    fireEvent.click(screen.getByRole("button", { name: "Recent" }));
    expect(await screen.findByRole("heading", { name: "Recent" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open upload menu" })).toBeInTheDocument();
    expect(await screen.findByText("Last activity")).toBeInTheDocument();
    expect(screen.getByText("Notes")).toBeInTheDocument();
    expect(await screen.findByText("remote-plan.pdf")).toBeInTheDocument();
    expect(screen.getByText("Shared by alice")).toBeInTheDocument();
    expect(screen.getByText("Read only")).toBeInTheDocument();
    expect(screen.getByTestId("recent-filters")).toHaveClass("grid", "grid-cols-2");
    expect(screen.getByRole("combobox", { name: "Recent file type" })).toHaveClass("w-full");
    expect(screen.getByRole("combobox", { name: "Recent modified date" })).toHaveClass("w-full");
    expect(screen.getByRole("combobox", { name: "Recent source" })).toHaveClass("w-full");
    fireEvent.click(screen.getByText("remote-plan.pdf"));
    expect(await screen.findByRole("dialog", { name: "Preview remote-plan.pdf" })).toBeInTheDocument();
    await waitFor(() => expect(client.downloadClusterObject).toHaveBeenCalledWith({ id: "33333333-3333-4333-8333-333333333333", key: "remote-plan.pdf" }));
    fireEvent.click(screen.getByRole("button", { name: "Close preview" }));
    fireEvent.click(screen.getByRole("button", { name: "Shared with others" }));
    expect(screen.getByRole("button", { name: "Open upload menu" })).toBeInTheDocument();
    expect(await screen.findByText("remote-plan.pdf")).toBeInTheDocument();
    expect(screen.getByText("Shared by alice · Read only")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Shared with me" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("region", { name: "Links shared by you" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Share links" }));
    expect(await screen.findByRole("region", { name: "Links shared by you" })).toBeInTheDocument();
    expect(screen.queryByText("remote-plan.pdf")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Shared with me" }));
    expect(await screen.findByText("remote-plan.pdf")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recent" }));
    expect(await screen.findByRole("button", { name: "Share photo.jpg" })).not.toHaveClass("md:opacity-0");
    fireEvent.change(screen.getByLabelText("Recent file type"), { target: { value: "image" } });
    await waitFor(() => expect(client.list).toHaveBeenLastCalledWith(expect.objectContaining({ type: "image" })));
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    fireEvent.click(screen.getByRole("button", { name: "My Drive" }));

    fireEvent.click(screen.getByRole("button", { name: "Advanced search" }));
    expect(await screen.findByRole("dialog", { name: "Advanced search" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("File type"), { target: { value: "document" } });
    fireEvent.change(screen.getByLabelText("Has the words"), { target: { value: "strategy" } });
    fireEvent.click(screen.getByLabelText("Only starred files"));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(client.list).toHaveBeenLastCalledWith(expect.objectContaining({ contentQuery: "strategy", starred: true, type: "document" })));

    fireEvent.click(screen.getByRole("button", { name: "Advanced search" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(screen.getByText("photo.jpg")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Add photo.jpg to Starred" }));
    await waitFor(() => expect(client.star).toHaveBeenCalledWith("photo.jpg"));
    fireEvent.click(screen.getByRole("button", { name: "Starred" }));
    expect(await screen.findByRole("heading", { name: "Starred" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open upload menu" })).toBeInTheDocument();
    expect(await screen.findByText("photo.jpg")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "My Drive" }));

    fireEvent.click(screen.getByRole("button", { name: "New" }));
    fireEvent.click(screen.getByRole("button", { name: "New folder" }));
    fireEvent.change(screen.getByLabelText("Folder name"), { target: { value: "Ideas" } });
    fireEvent.click(screen.getByRole("button", { name: "Create folder" }));
    await waitFor(() => expect(client.createFolder).toHaveBeenCalledWith("Ideas"));

    fireEvent.click(screen.getByRole("button", { name: "Rename folder Notes" }));
    expect(await screen.findByRole("dialog", { name: "Rename folder" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("New folder name"), { target: { value: "Plans" } });
    fireEvent.click(screen.getByRole("button", { name: "Rename folder" }));
    await waitFor(() => expect(client.renameFolder).toHaveBeenCalledWith("Notes", "Plans"));

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Move folder Notes to Trash" }));
    await waitFor(() => expect(client.deleteFolder).toHaveBeenCalledWith("Notes"));
    confirm.mockRestore();

    fireEvent.click(screen.getByRole("button", { name: "New" }));
    expect(screen.getByAltText("Document illustration")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New Zo Video" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "New Zo Document" }));
    expect(await screen.findByRole("dialog", { name: "Create Zo Document" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Document name"), { target: { value: "Strategy" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(client.createNativeFile).toHaveBeenCalledWith({ name: "Strategy", path: undefined, type: "document" }));
    expect(await screen.findByRole("dialog", { name: "Edit Zo Document" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Format bold" })).toBeInTheDocument();
    const documentContent = screen.getByLabelText("Document content");
    documentContent.innerHTML = "<p>Build a focused strategy.</p>";
    fireEvent.input(documentContent);
    await waitFor(() => expect(client.saveNativeFile).toHaveBeenCalledWith("Strategy", expect.objectContaining({ blocks: ["Build a focused strategy."] })), { timeout: 2_000 });
    fireEvent.change(screen.getByLabelText("File name"), { target: { value: "Strategy 2026" } });
    await waitFor(() => expect(client.rename).toHaveBeenCalledWith("Strategy", "Strategy 2026"), { timeout: 2_000 });
    fireEvent.click(screen.getByRole("button", { name: "Close editor" }));

    fireEvent.click(await screen.findByText("Notes"));
    expect(await screen.findByText("hello.txt")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Back to My Drive" }));
    expect(await screen.findByRole("heading", { name: "Files" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Shared with others" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Share links" }));
    expect(await screen.findByRole("heading", { name: "Links shared by you" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Links shared by you" })).toHaveClass("rounded-2xl");
    expect(screen.getByRole("button", { name: "Change passcode" })).toHaveClass("col-span-3");
    fireEvent.click(await screen.findByRole("button", { name: "View photo.jpg" }));
    await waitFor(() => expect(client.download).toHaveBeenCalledWith("photo.jpg"));

    fireEvent.click(screen.getByRole("button", { name: "Trash" }));
    expect(await screen.findByRole("heading", { name: "Trash" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open upload menu" })).toBeInTheDocument();
    await waitFor(() => expect(client.listTrash).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: "Restore report.pdf" })).toHaveClass("text-slate-400");
    expect(screen.getByRole("button", { name: "Restore report.pdf" }).parentElement).toHaveClass("justify-end");
    expect(screen.getByRole("button", { name: "Permanently delete report.pdf" })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Account menu"));
    fireEvent.click(screen.getByRole("button", { name: "Profile & controls" }));
    expect(await screen.findByRole("heading", { name: "Profile & controls" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your private Drive, under your control." })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Danger zone" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "List view" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Grid view" })).not.toBeInTheDocument();

    window.history.pushState({}, "", "?section=databases&database=db-11111111-1111-4111-8111-111111111111&databasePanel=access");
    cleanup();
    render(<DriveApp client={client} authClient={authClient} />);
    expect(await screen.findByRole("heading", { name: "Zo Databases" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Connect from your backend" })).toBeInTheDocument();
    const restoredRoute = new URLSearchParams(window.location.search);
    expect(restoredRoute.get("section")).toBe("databases");
    expect(restoredRoute.get("database")).toBe("db-11111111-1111-4111-8111-111111111111");
    expect(restoredRoute.get("databasePanel")).toBe("access");

    client.listDatabases.mockResolvedValue([{ id: "db-22222222-2222-4222-8222-222222222222", name: "cache", engine: "redis", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", sizeBytes: 1024 }]);
    client.listDatabaseEngines.mockResolvedValue([{ engine: "redis", name: "Redis", packageName: "redis", availableVersion: "7.0.15", installedVersion: "7.0.15", protocol: "redis", installed: true, installedAt: "2026-01-01T00:00:00.000Z", updatedAt: null, updateAvailable: false, workspaceAvailable: true }]);
    client.executeDatabase.mockImplementation(({ request }: { request: Record<string, unknown> }) => Promise.resolve({ engine: "redis", result: request.command === "SCAN" ? ["0", ["customer:1"]] : request.command === "TYPE" ? "string" : request.command === "GET" ? "Ada" : "PONG" }));
    window.history.pushState({}, "", "?section=databases&database=db-22222222-2222-4222-8222-222222222222&databasePanel=run");
    cleanup();
    render(<DriveApp client={client} authClient={authClient} />);
    fireEvent.click(await screen.findByRole("button", { name: "Zo Databases" }));
    expect(await screen.findByRole("button", { name: "Native workspace" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Native request JSON")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run request" }));
    await waitFor(() => expect(client.executeDatabase).toHaveBeenCalledWith({ id: "db-22222222-2222-4222-8222-222222222222", request: { command: "PING", args: [] } }));
    expect(await screen.findByLabelText("Database request result")).toHaveTextContent('"PONG"');
    fireEvent.click(screen.getByRole("button", { name: "View records" }));
    await waitFor(() => expect(client.executeDatabase).toHaveBeenCalledWith({ id: "db-22222222-2222-4222-8222-222222222222", request: { command: "SCAN", args: ["0", "COUNT", "100"] } }));
    expect(await screen.findByText("customer:1")).toBeInTheDocument();
    expect(screen.getByText("Ada")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Backend access" }));
    expect(await screen.findByRole("heading", { name: "Connect from your backend" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Native workspace" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete database" }));
    expect(screen.getByText("Permanently delete cache?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete permanently" }));
    await waitFor(() => expect(client.deleteDatabase).toHaveBeenCalledWith("db-22222222-2222-4222-8222-222222222222"));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(authClient.logout).toHaveBeenCalledTimes(1));
  }, 30_000);

  it("keeps an upload progress bar visible until the upload finishes", async () => {
    let completeUpload!: (value: { key: string; name: string; size: number; contentType: string; updatedAt: string; starred: boolean }) => void;
    let reportProgress!: (progress: { loaded: number; total: number }) => void;
    const upload = vi.fn(({ onProgress }: { onProgress?: (progress: { loaded: number; total: number }) => void }) => new Promise<{ key: string; name: string; size: number; contentType: string; updatedAt: string; starred: boolean }>((resolve) => { completeUpload = resolve; reportProgress = onProgress ?? (() => undefined); }));
    const client = {
      list: vi.fn().mockResolvedValue([]),
      getUsage: vi.fn().mockResolvedValue({ fileCount: 0, usedBytes: 0, quotaBytes: 100 * 1024 * 1024 * 1024, quotaAvailableBytes: 100 * 1024 * 1024 * 1024, minQuotaBytes: 1024 * 1024 * 1024, maxQuotaBytes: Math.floor(512 * 1024 * 1024 * 1024 * 0.8), totalBytes: 512 * 1024 * 1024 * 1024, availableBytes: 512 * 1024 * 1024 * 1024, systemUsedBytes: 0, categories: [{ id: "photos", bytes: 0, fileCount: 0 }, { id: "videos", bytes: 0, fileCount: 0 }, { id: "documents", bytes: 0, fileCount: 0 }, { id: "audio", bytes: 0, fileCount: 0 }, { id: "archives", bytes: 0, fileCount: 0 }, { id: "other", bytes: 0, fileCount: 0 }, { id: "trash", bytes: 0, fileCount: 0 }] }),
      listFolders: vi.fn().mockResolvedValue([]),
      listStarred: vi.fn().mockResolvedValue([]),
      listTrash: vi.fn().mockResolvedValue([]),
      createFolder: vi.fn(),
      createNativeFile: vi.fn(),
      saveNativeFile: vi.fn(),
      setQuota: vi.fn(),
      publishForm: vi.fn(),
      listFormResponses: vi.fn().mockResolvedValue([]),
      rename: vi.fn(),
      createShare: vi.fn(),
      upload,
      delete: vi.fn(),
      restoreTrash: vi.fn(),
      permanentlyDeleteTrash: vi.fn(),
      emptyTrash: vi.fn(),
      download: vi.fn(),
      star: vi.fn(),
      unstar: vi.fn(),
      updateSharePasscode: vi.fn(),
      listShares: vi.fn().mockResolvedValue([]),
      revokeShare: vi.fn(),
      createApiKey: vi.fn(),
      listApiKeys: vi.fn().mockResolvedValue([]),
      revokeApiKey: vi.fn()
    };
    const authClient = {
      getAuthStatus: vi.fn().mockResolvedValue({ authenticated: true, registrationAllowed: false, user: { id: "owner", username: "sayyid" } }),
      login: vi.fn(),
      logout: vi.fn(),
      registerInitialUser: vi.fn(),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      deleteAccount: vi.fn()
    };

    window.history.pushState({}, "", "?section=user-access");
    render(<DriveApp client={client} authClient={authClient} />);
    await screen.findByText("Your drive is ready for its first file");
    expect(new URLSearchParams(window.location.search).get("section")).toBe("my-drive");

    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.queryByRole("button", { name: "User access" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Demo Mode" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));

    fireEvent.change(screen.getByLabelText("Upload files"), {
      target: { files: [new File(["contents"], "draft.txt", { type: "text/plain" })] }
    });

    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("status")).toHaveTextContent("Uploading 1 file");
    expect(screen.getByRole("status")).toHaveTextContent("draft.txt");
    reportProgress({ loaded: 4, total: 8 });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("4 B of 8 B"));
    expect(screen.getByRole("status")).toHaveTextContent("50%");

    completeUpload({ key: "draft.txt", name: "draft.txt", size: 8, contentType: "text/plain", updatedAt: "2026-01-01T00:00:00.000Z", starred: false });
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  }, 30_000);
});
