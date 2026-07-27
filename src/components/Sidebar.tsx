import type { ViewName } from "../types";

interface Props {
  view: ViewName;
  onChange: (v: ViewName) => void;
  version: string;
  runtimeCount: number;
}

const items: { key: ViewName; label: string; icon: string }[] = [
  { key: "list", label: "版本列表", icon: "📋" },
  { key: "install", label: "安装/更新", icon: "⬇️" },
  { key: "exec", label: "运行 Python", icon: "▶️" },
  { key: "help", label: "帮助", icon: "❓" },
];

export function Sidebar({ view, onChange, version, runtimeCount }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-logo">🐍</div>
        <div className="brand-text">
          <div className="brand-title">Python 版本管理器</div>
          <div className="brand-sub">pymanager GUI</div>
        </div>
      </div>

      <nav className="nav">
        {items.map((it) => (
          <button
            key={it.key}
            className={`nav-item ${view === it.key ? "active" : ""}`}
            onClick={() => onChange(it.key)}
          >
            <span className="nav-icon">{it.icon}</span>
            <span>{it.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="stat">
          <span className="stat-label">pymanager</span>
          <span className="stat-value">{version || "—"}</span>
        </div>
        <div className="stat">
          <span className="stat-label">已安装</span>
          <span className="stat-value">{runtimeCount} 个</span>
        </div>
      </div>
    </aside>
  );
}
