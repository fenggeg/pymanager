import { useState } from "react";
import type { PythonRuntime, DefaultInfo, DefaultSource } from "../types";

interface Props {
  runtimes: PythonRuntime[];
  loading: boolean;
  defaultInfo: DefaultInfo | null;
  onUninstall: (tag: string, opts: { purge?: boolean; yes?: boolean }) => void;
  onSetDefault: (tag: string) => void;
  onClearDefault: () => void;
  onRefreshAliases: () => void;
  taskRunning: boolean;
}

export function ListView({
  runtimes,
  loading,
  defaultInfo,
  onUninstall,
  onSetDefault,
  onClearDefault,
  onRefreshAliases,
  taskRunning,
}: Props) {
  const [filter, setFilter] = useState("");
  const [confirmTag, setConfirmTag] = useState<string | null>(null);
  const [purge, setPurge] = useState(false);
  const [defaultConfirm, setDefaultConfirm] = useState<{
    tag: string;
    name: string;
  } | null>(null);
  const [clearDefaultConfirm, setClearDefaultConfirm] = useState(false);

  const filtered = runtimes.filter(
    (r) =>
      !filter ||
      r.tag.toLowerCase().includes(filter.toLowerCase()) ||
      r.version.includes(filter) ||
      r.name.toLowerCase().includes(filter.toLowerCase())
  );

  // 判断某个运行时是否为配置文件指定的默认（区别于 pymanager 内置默认）
  const isConfiguredDefault = (r: PythonRuntime): boolean => {
    if (!defaultInfo || !defaultInfo.tag) return false;
    return r.tag_simple === defaultInfo.tag || r.tag === defaultInfo.tag;
  };

  return (
    <div className="list-view">
      <DefaultBanner
        defaultInfo={defaultInfo}
        runtimes={runtimes}
        onClearDefault={() => setClearDefaultConfirm(true)}
        onRefreshAliases={onRefreshAliases}
        taskRunning={taskRunning}
      />

      <div className="toolbar">
        <input
          className="input"
          placeholder="过滤（tag / 版本 / 名称）"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <span className="count">{filtered.length} / {runtimes.length}</span>
      </div>

      {loading && <div className="empty">加载中...</div>}
      {!loading && filtered.length === 0 && (
        <div className="empty">没有匹配的运行时</div>
      )}

      <div className="table">
        <div className="table-head">
          <div className="col-tag">Tag</div>
          <div className="col-name">名称</div>
          <div className="col-mgr">管理方</div>
          <div className="col-ver">版本</div>
          <div className="col-arch">架构</div>
          <div className="col-alias">别名</div>
          <div className="col-actions">操作</div>
        </div>
        {filtered.map((r) => {
          const configured = isConfiguredDefault(r);
          return (
            <div className="table-row" key={r.tag}>
              <div className="col-tag">
                <code>{r.tag}</code>
                {r.is_default && (
                  <span className="badge badge-default">默认</span>
                )}
                {configured && defaultInfo?.source === "config_file" && (
                  <span className="badge badge-config" title="由配置文件指定">
                    配置
                  </span>
                )}
              </div>
              <div className="col-name">{r.name}</div>
              <div className="col-mgr">{r.managed_by}</div>
              <div className="col-ver">{r.version}</div>
              <div className="col-arch">{r.arch}-bit</div>
              <div className="col-alias">
                {r.aliases.map((a) => (
                  <code key={a} className="alias-chip">{a}</code>
                ))}
              </div>
              <div className="col-actions">
                {configured ? (
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={taskRunning}
                    onClick={() => setClearDefaultConfirm(true)}
                    title="清除默认配置"
                  >
                    取消默认
                  </button>
                ) : (
                  <button
                    className="btn btn-success btn-sm"
                    disabled={taskRunning}
                    onClick={() =>
                      setDefaultConfirm({ tag: r.tag_simple, name: r.name })
                    }
                    title="设为默认版本"
                  >
                    设为默认
                  </button>
                )}
                <button
                  className="btn btn-danger btn-sm"
                  disabled={taskRunning}
                  onClick={() => setConfirmTag(r.tag)}
                >
                  卸载
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 卸载确认弹窗 */}
      {confirmTag && (
        <div className="modal-backdrop" onClick={() => setConfirmTag(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>确认卸载</h3>
            <p>即将卸载 <code>{confirmTag}</code>，此操作不可撤销。</p>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={purge}
                onChange={(e) => setPurge(e.target.checked)}
              />
              <span>--purge（同时清理缓存文件）</span>
            </label>
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setConfirmTag(null)}>
                取消
              </button>
              <button
                className="btn btn-danger"
                disabled={taskRunning}
                onClick={() => {
                  onUninstall(confirmTag, { purge, yes: true });
                  setConfirmTag(null);
                  setPurge(false);
                }}
              >
                确认卸载
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 设为默认确认弹窗 */}
      {defaultConfirm && (
        <div
          className="modal-backdrop"
          onClick={() => setDefaultConfirm(null)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>设为默认 Python 版本</h3>
            <p>
              将 <code>{defaultConfirm.tag}</code>（{defaultConfirm.name}）设为默认 Python 版本。
            </p>
            <div className="info-box modal-info">
              此操作将写入配置文件 <code>%AppData%\Python\pymanager.json</code> 的
              <code>default_tag</code> 字段。设置后 <code>py list</code> 的默认标记会立即更新；
              若要让 <code>python.exe</code> 别名也指向新版本，需点击"刷新别名"。
            </div>
            {defaultInfo?.source === "env_var" && (
              <div className="warn-box">
                ⚠ 检测到环境变量 <code>PYTHON_MANAGER_DEFAULT</code> 已设置，优先级高于配置文件。
                设置后将无法生效，请先清除该环境变量。
              </div>
            )}
            <div className="modal-actions">
              <button
                className="btn btn-ghost"
                onClick={() => setDefaultConfirm(null)}
              >
                取消
              </button>
              <button
                className="btn btn-success"
                disabled={taskRunning || defaultInfo?.source === "env_var"}
                onClick={() => {
                  onSetDefault(defaultConfirm.tag);
                  setDefaultConfirm(null);
                }}
              >
                确认设置
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 清除默认确认弹窗 */}
      {clearDefaultConfirm && (
        <div
          className="modal-backdrop"
          onClick={() => setClearDefaultConfirm(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>清除默认版本配置</h3>
            <p>
              将清除默认版本配置，恢复 pymanager 内置行为（自动选择最新稳定版）。
            </p>
            <div className="info-box modal-info">
              会从配置文件中删除 <code>default_tag</code> 字段（保留其他配置）。
              若配置文件无其他内容，将删除整个文件。
            </div>
            <div className="modal-actions">
              <button
                className="btn btn-ghost"
                onClick={() => setClearDefaultConfirm(false)}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                disabled={taskRunning}
                onClick={() => {
                  onClearDefault();
                  setClearDefaultConfirm(false);
                }}
              >
                确认清除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 顶部默认版本横幅 */
function DefaultBanner({
  defaultInfo,
  runtimes,
  onClearDefault,
  onRefreshAliases,
  taskRunning,
}: {
  defaultInfo: DefaultInfo | null;
  runtimes: PythonRuntime[];
  onClearDefault: () => void;
  onRefreshAliases: () => void;
  taskRunning: boolean;
}) {
  if (!defaultInfo) return null;

  const sourceLabel: Record<DefaultSource, string> = {
    config_file: "配置文件",
    env_var: "环境变量",
    builtin: "内置默认（最新稳定版）",
  };

  const sourceClass: Record<DefaultSource, string> = {
    config_file: "banner-config",
    env_var: "banner-env",
    builtin: "banner-builtin",
  };

  // 找到当前实际生效的运行时
  const activeRuntime = defaultInfo.tag
    ? runtimes.find(
        (r) => r.tag_simple === defaultInfo.tag || r.tag === defaultInfo.tag
      )
    : runtimes.find((r) => r.is_default);

  return (
    <div className={`default-banner ${sourceClass[defaultInfo.source]}`}>
      <div className="banner-content">
        <span className="banner-label">当前默认：</span>
        {activeRuntime ? (
          <strong>{activeRuntime.name}</strong>
        ) : defaultInfo.tag ? (
          <strong>{defaultInfo.tag}</strong>
        ) : (
          <strong>最新稳定版</strong>
        )}
        <span className={`banner-source ${sourceClass[defaultInfo.source]}`}>
          来源：{sourceLabel[defaultInfo.source]}
        </span>
        {defaultInfo.source === "env_var" && defaultInfo.env_value && (
          <code className="banner-code">PYTHON_MANAGER_DEFAULT={defaultInfo.env_value}</code>
        )}
        {defaultInfo.source === "config_file" && defaultInfo.config_path && (
          <code className="banner-code" title={defaultInfo.config_path}>
            pymanager.json
          </code>
        )}
      </div>
      <div className="banner-actions">
        <button
          className="btn btn-ghost btn-sm"
          disabled={taskRunning}
          onClick={onRefreshAliases}
          title="重建 python.exe 别名与快捷方式（py install --refresh）"
        >
          刷新别名
        </button>
        {defaultInfo.source !== "builtin" && (
          <button
            className="btn btn-ghost btn-sm"
            disabled={taskRunning}
            onClick={onClearDefault}
          >
            清除默认
          </button>
        )}
      </div>
    </div>
  );
}
