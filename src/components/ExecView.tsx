import { useState } from "react";
import type { PythonRuntime } from "../types";

interface Props {
  runtimes: PythonRuntime[];
  onExec: (tag: string | null, pythonArgs: string[]) => void;
  taskRunning: boolean;
}

export function ExecView({ runtimes, onExec, taskRunning }: Props) {
  const [useDefault, setUseDefault] = useState(true);
  const [tag, setTag] = useState(runtimes[0]?.tag_simple ?? "3.14");
  const [argsText, setArgsText] = useState("--version");

  const handleRun = () => {
    const args = argsText
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    onExec(useDefault ? null : tag, args);
  };

  return (
    <div className="exec-view">
      <div className="form-section">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={useDefault}
            onChange={(e) => setUseDefault(e.target.checked)}
          />
          <span>使用默认运行时（不指定 -V）</span>
        </label>

        {!useDefault && (
          <div className="runtime-select">
            <label className="form-label">选择运行时 Tag</label>
            <select
              className="input"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            >
              {runtimes.map((r) => (
                <option key={r.tag} value={r.tag_simple}>
                  {r.name} ({r.tag_simple}, {r.arch}-bit)
                  {r.is_default ? " [默认]" : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="form-section">
        <label className="form-label">Python 参数</label>
        <input
          className="input"
          placeholder='例如 --version、-c "print(1)"、script.py'
          value={argsText}
          onChange={(e) => setArgsText(e.target.value)}
        />
        <div className="quick-args">
          {['--version', '-c "import sys; print(sys.version)"', '-m pip list'].map(
            (a) => (
              <button
                key={a}
                className="btn btn-ghost btn-sm"
                onClick={() => setArgsText(a)}
              >
                {a}
              </button>
            )
          )}
        </div>
      </div>

      <div className="form-actions">
        <button
          className="btn btn-primary"
          disabled={taskRunning}
          onClick={handleRun}
        >
          {taskRunning ? "运行中..." : "运行"}
        </button>
      </div>

      <div className="info-box">
        等价命令：<code>pymanager exec {useDefault ? "" : `-V:${tag}`} {argsText}</code>
      </div>
    </div>
  );
}
