import { useEffect, useState } from "react";
import * as api from "../api/pymanager";

const COMMANDS = ["", "install", "list", "uninstall", "exec"] as const;

export function HelpView() {
  const [cmd, setCmd] = useState<(typeof COMMANDS)[number]>("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .getHelp(cmd || undefined)
      .then(setText)
      .catch((e) => setText(`加载失败: ${e}`))
      .finally(() => setLoading(false));
  }, [cmd]);

  return (
    <div className="help-view">
      <div className="toolbar">
        <label className="form-label">选择命令：</label>
        <select
          className="input"
          value={cmd}
          onChange={(e) => setCmd(e.target.value as any)}
        >
          {COMMANDS.map((c) => (
            <option key={c} value={c}>
              {c === "" ? "总览（pymanager help）" : `pymanager help ${c}`}
            </option>
          ))}
        </select>
      </div>

      <pre className="help-output">
        {loading ? "加载中..." : text}
      </pre>
    </div>
  );
}
