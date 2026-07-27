import { useEffect, useRef } from "react";

interface Props {
  lines: string[];
  onClear: () => void;
  taskRunning: boolean;
  onCancel: () => void;
}

export function ConsolePanel({ lines, onClear, taskRunning, onCancel }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [lines]);

  return (
    <div className="console-panel">
      <div className="console-head">
        <span className="console-title">
          控制台 {taskRunning && <span className="running-dot">●</span>}
        </span>
        <div className="console-actions">
          {taskRunning && (
            <button className="btn btn-danger btn-sm" onClick={onCancel}>
              取消
            </button>
          )}
          <button className="btn btn-ghost btn-sm" onClick={onClear}>
            清空
          </button>
        </div>
      </div>
      <div className="console-body" ref={ref}>
        {lines.length === 0 ? (
          <span className="console-empty">暂无输出。执行安装/卸载/运行操作后，日志将显示在此。</span>
        ) : (
          lines.map((l, i) => (
            <div className="console-line" key={i}>
              {l}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
