import { useState } from "react";
import type { PythonRuntime } from "../types";

interface Props {
  runtimes: PythonRuntime[];
  onInstall: (
    tag: string,
    opts: { update?: boolean; yes?: boolean; verbose?: number }
  ) => void;
  taskRunning: boolean;
}

const COMMON_TAGS = [
  "3.14",
  "3.13",
  "3.12",
  "3.11",
  "3.10",
  "3.9",
  "3.8",
];

export function InstallView({ runtimes, onInstall, taskRunning }: Props) {
  const [tag, setTag] = useState("3.13");
  const [update, setUpdate] = useState(false);
  const [yes, setYes] = useState(true);
  const [verbose, setVerbose] = useState(0);

  const installedTags = new Set(runtimes.map((r) => r.tag_simple));

  return (
    <div className="install-view">
      <div className="form-section">
        <label className="form-label">选择要安装的版本 Tag</label>
        <div className="tag-chips">
          {COMMON_TAGS.map((t) => (
            <button
              key={t}
              className={`tag-chip ${tag === t ? "active" : ""} ${
                installedTags.has(t) ? "installed" : ""
              }`}
              onClick={() => setTag(t)}
            >
              {t}
              {installedTags.has(t) && <span className="dot">●</span>}
            </button>
          ))}
        </div>
        <input
          className="input"
          placeholder="或自定义 Tag，例如 3.14[-64]、Company\\3.12"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
        />
        <p className="hint">
          已安装的版本会显示圆点标记。可使用 --update 更新已安装版本。
        </p>
      </div>

      <div className="form-section">
        <label className="checkbox">
          <input type="checkbox" checked={update} onChange={(e) => setUpdate(e.target.checked)} />
          <span>--update（更新已安装的运行时到最新补丁版本）</span>
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={yes} onChange={(e) => setYes(e.target.checked)} />
          <span>-y / --yes（自动确认所有提示）</span>
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={verbose > 0}
            onChange={(e) => setVerbose(e.target.checked ? 1 : 0)}
          />
          <span>-v / --verbose（详细输出）</span>
        </label>
      </div>

      <div className="form-actions">
        <button
          className="btn btn-primary"
          disabled={taskRunning || !tag.trim()}
          onClick={() => onInstall(tag.trim(), { update, yes, verbose })}
        >
          {taskRunning ? "执行中..." : update ? "更新" : "安装"}
        </button>
      </div>

      <div className="info-box">
        <strong>提示：</strong> 安装过程会在底部控制台实时输出日志。
        Tag 格式可参考 <code>pymanager help install</code>。
      </div>
    </div>
  );
}
