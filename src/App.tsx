import { useEffect, useState, useCallback } from "react";
import type { PythonRuntime, ViewName, DefaultInfo } from "./types";
import * as api from "./api/pymanager";
import { Sidebar } from "./components/Sidebar";
import { ListView } from "./components/ListView";
import { InstallView } from "./components/InstallView";
import { ExecView } from "./components/ExecView";
import { HelpView } from "./components/HelpView";
import { ConsolePanel } from "./components/ConsolePanel";

export default function App() {
  const [view, setView] = useState<ViewName>("list");
  const [runtimes, setRuntimes] = useState<PythonRuntime[]>([]);
  const [defaultInfo, setDefaultInfo] = useState<DefaultInfo | null>(null);
  const [version, setVersion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consoleLines, setConsoleLines] = useState<string[]>([]);
  const [taskRunning, setTaskRunning] = useState(false);

  const refreshList = useCallback(async (filter?: string) => {
    setLoading(true);
    setError(null);
    try {
      const [list, info] = await Promise.all([
        api.listRuntimes(filter),
        api.getDefaultConfig(),
      ]);
      setRuntimes(list);
      setDefaultInfo(info);
    } catch (e: any) {
      setError(String(e));
      setRuntimes([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    api.getVersion().then(setVersion).catch(() => setVersion("未知"));
    refreshList();
  }, [refreshList]);

  const appendConsole = useCallback((line: string) => {
    setConsoleLines((prev) => [...prev, line]);
  }, []);

  const clearConsole = useCallback(() => setConsoleLines([]), []);

  const handleInstall = useCallback(
    async (tag: string, opts: { update?: boolean; yes?: boolean; verbose?: number }) => {
      setTaskRunning(true);
      setConsoleLines([]);
      appendConsole(`$ pymanager install ${tag} ${opts.update ? "--update" : ""} ${opts.yes ? "-y" : ""}`.trim());
      const un = await api.subscribeTask(
        "install",
        (l) => appendConsole(l),
        (l) => appendConsole(`[stderr] ${l}`),
        (code) => {
          appendConsole(`\n[完成] 退出码: ${code}`);
          setTaskRunning(false);
          refreshList();
        }
      );
      try {
        await api.installRuntime(tag, opts);
      } catch (e: any) {
        appendConsole(`[错误] ${e}`);
        setTaskRunning(false);
      }
      return un;
    },
    [appendConsole, refreshList]
  );

  const handleUninstall = useCallback(
    async (tag: string, opts: { purge?: boolean; yes?: boolean }) => {
      setTaskRunning(true);
      setConsoleLines([]);
      appendConsole(`$ pymanager uninstall ${tag} ${opts.purge ? "--purge" : ""} ${opts.yes ? "-y" : ""}`.trim());
      await api.subscribeTask(
        "uninstall",
        (l) => appendConsole(l),
        (l) => appendConsole(`[stderr] ${l}`),
        (code) => {
          appendConsole(`\n[完成] 退出码: ${code}`);
          setTaskRunning(false);
          refreshList();
        }
      );
      try {
        await api.uninstallRuntime(tag, opts);
      } catch (e: any) {
        appendConsole(`[错误] ${e}`);
        setTaskRunning(false);
      }
    },
    [appendConsole, refreshList]
  );

  const handleExec = useCallback(
    async (tag: string | null, pythonArgs: string[]) => {
      setTaskRunning(true);
      setConsoleLines([]);
      const tagPart = tag ? `-V:${tag}` : "";
      appendConsole(`$ pymanager exec ${tagPart} ${pythonArgs.join(" ")}`.trim());
      await api.subscribeTask(
        "exec",
        (l) => appendConsole(l),
        (l) => appendConsole(`[stderr] ${l}`),
        (code) => {
          appendConsole(`\n[完成] 退出码: ${code}`);
          setTaskRunning(false);
        }
      );
      try {
        await api.execRuntime(tag, pythonArgs);
      } catch (e: any) {
        appendConsole(`[错误] ${e}`);
        setTaskRunning(false);
      }
    },
    [appendConsole]
  );

  const handleSetDefault = useCallback(
    async (tag: string) => {
      appendConsole(`$ 设置默认版本: ${tag}`);
      try {
        await api.setDefault(tag);
        appendConsole(`[成功] 已写入 default_tag="${tag}" 到 pymanager.json`);
        // 刷新列表与默认信息
        await refreshList();
      } catch (e: any) {
        appendConsole(`[错误] ${e}`);
        setError(String(e));
      }
    },
    [appendConsole, refreshList]
  );

  const handleClearDefault = useCallback(async () => {
    appendConsole(`$ 清除默认版本配置`);
    try {
      await api.clearDefault();
      appendConsole(`[成功] 已清除 default_tag 配置`);
      await refreshList();
    } catch (e: any) {
      appendConsole(`[错误] ${e}`);
      setError(String(e));
    }
  }, [appendConsole, refreshList]);

  const handleRefreshAliases = useCallback(async () => {
    setTaskRunning(true);
    setConsoleLines([]);
    appendConsole(`$ pymanager install --refresh`);
    await api.subscribeTask(
      "refresh",
      (l) => appendConsole(l),
      (l) => appendConsole(`[stderr] ${l}`),
      (code) => {
        appendConsole(`\n[完成] 退出码: ${code}`);
        setTaskRunning(false);
        refreshList();
      }
    );
    try {
      await api.refreshAliases();
    } catch (e: any) {
      appendConsole(`[错误] ${e}`);
      setTaskRunning(false);
    }
  }, [appendConsole, refreshList]);

  const handleCancel = useCallback(async () => {
    await api.cancelTask();
    appendConsole("[已请求取消]");
    setTaskRunning(false);
  }, [appendConsole]);

  return (
    <div className="app">
      <Sidebar
        view={view}
        onChange={setView}
        version={version}
        runtimeCount={runtimes.length}
      />
      <main className="main">
        <header className="topbar">
          <h1>{titleFor(view)}</h1>
          <button
            className="btn btn-ghost"
            onClick={() => refreshList()}
            disabled={loading}
          >
            {loading ? "刷新中..." : "刷新列表"}
          </button>
        </header>

        {error && <div className="error-banner">{error}</div>}

        <section className="content">
          {view === "list" && (
            <ListView
              runtimes={runtimes}
              loading={loading}
              defaultInfo={defaultInfo}
              onUninstall={handleUninstall}
              onSetDefault={handleSetDefault}
              onClearDefault={handleClearDefault}
              onRefreshAliases={handleRefreshAliases}
              taskRunning={taskRunning}
            />
          )}
          {view === "install" && (
            <InstallView
              runtimes={runtimes}
              onInstall={handleInstall}
              taskRunning={taskRunning}
            />
          )}
          {view === "exec" && (
            <ExecView
              runtimes={runtimes}
              onExec={handleExec}
              taskRunning={taskRunning}
            />
          )}
          {view === "help" && <HelpView />}
        </section>

        <ConsolePanel
          lines={consoleLines}
          onClear={clearConsole}
          taskRunning={taskRunning}
          onCancel={handleCancel}
        />
      </main>
    </div>
  );
}

function titleFor(v: ViewName): string {
  switch (v) {
    case "list":
      return "已安装的 Python 版本";
    case "install":
      return "安装 / 更新 Python";
    case "exec":
      return "运行 Python";
    case "help":
      return "帮助";
  }
}
