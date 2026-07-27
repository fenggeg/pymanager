import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { PythonRuntime, DefaultInfo } from "../types";

/** 获取已安装运行时列表 */
export async function listRuntimes(filter?: string): Promise<PythonRuntime[]> {
  return invoke<PythonRuntime[]>("list_runtimes", { filter: filter ?? null });
}

/** 获取 pymanager 版本 */
export async function getVersion(): Promise<string> {
  return invoke<string>("get_version");
}

/** 获取帮助文本 */
export async function getHelp(cmd?: string): Promise<string> {
  return invoke<string>("get_help", { cmd: cmd ?? null });
}

/** 安装运行时（流式） */
export async function installRuntime(
  tag: string,
  opts: { update?: boolean; yes?: boolean; verbose?: number }
): Promise<number> {
  return invoke<number>("install_runtime", {
    tag,
    update: !!opts.update,
    yes: !!opts.yes,
    verbose: opts.verbose ?? 0,
  });
}

/** 卸载运行时（流式） */
export async function uninstallRuntime(
  tag: string,
  opts: { purge?: boolean; yes?: boolean }
): Promise<number> {
  return invoke<number>("uninstall_runtime", {
    tag,
    purge: !!opts.purge,
    yes: !!opts.yes,
  });
}

/** 执行运行时（流式） */
export async function execRuntime(
  tag: string | null,
  pythonArgs: string[]
): Promise<number> {
  return invoke<number>("exec_runtime", { tag, pythonArgs });
}

/** 取消任务 */
export async function cancelTask(): Promise<boolean> {
  return invoke<boolean>("cancel_task");
}

/** 订阅流式任务事件 */
export async function subscribeTask(
  eventBase: string,
  onStdout: (line: string) => void,
  onStderr: (line: string) => void,
  onDone: (code: number) => void
): Promise<UnlistenFn> {
  const un1 = await listen<string>(`${eventBase}-stdout`, (e) =>
    onStdout(e.payload)
  );
  const un2 = await listen<string>(`${eventBase}-stderr`, (e) =>
    onStderr(e.payload)
  );
  const un3 = await listen<number>(`${eventBase}-done`, (e) => {
    onDone(e.payload);
    un1();
    un2();
    un3();
  });
  return un3;
}

/** 查询当前默认版本信息 */
export async function getDefaultConfig(): Promise<DefaultInfo> {
  return invoke<DefaultInfo>("get_default_config");
}

/** 设置默认 Python 版本 tag（写入 pymanager.json） */
export async function setDefault(tag: string): Promise<void> {
  await invoke<void>("set_default", { tag });
}

/** 清除默认版本配置（恢复内置默认） */
export async function clearDefault(): Promise<void> {
  await invoke<void>("clear_default");
}

/** 刷新别名与快捷方式（py install --refresh，流式） */
export async function refreshAliases(): Promise<number> {
  return invoke<number>("refresh_aliases");
}

