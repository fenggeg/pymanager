export interface PythonRuntime {
  tag: string;
  tag_simple: string;
  name: string;
  managed_by: string;
  version: string;
  is_default: boolean;
  aliases: string[];
  arch: string;
}

export interface TaskEvent {
  line: string;
  done: boolean;
  code: number;
}

export type ViewName = "list" | "install" | "exec" | "help";

/** 默认版本来源 */
export type DefaultSource = "config_file" | "env_var" | "builtin";

/** 默认版本信息 */
export interface DefaultInfo {
  /** 当前默认 tag（简化形式，如 "3.11"），null 表示使用内置默认 */
  tag: string | null;
  /** 来源 */
  source: DefaultSource;
  /** 配置文件路径（若存在） */
  config_path: string | null;
  /** 环境变量值（若存在） */
  env_value: string | null;
}

