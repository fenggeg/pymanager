use std::process::Stdio;
use tauri::{Emitter, State};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::Mutex;

mod parser;
mod config;

use parser::{parse_list_output, PythonRuntime};
use config::{DefaultInfo, get_default_info, set_default_tag as cfg_set_default, clear_default_tag as cfg_clear_default};

/// 全局状态：记录正在运行的任务，避免并发冲突
struct TaskState {
    busy: Mutex<bool>,
}

/// 定位 pymanager 可执行文件路径
fn find_pymanager() -> Result<String, String> {
    if let Ok(p) = which::which("pymanager") {
        return Ok(p.to_string_lossy().to_string());
    }
    // 回退到 WindowsApps 常见路径
    let candidate = dirs_sys();
    if candidate.is_some() {
        return Ok(candidate.unwrap());
    }
    Err("未找到 pymanager 可执行文件，请确认已安装 Python 安装管理器".into())
}

#[cfg(windows)]
fn dirs_sys() -> Option<String> {
    use std::path::PathBuf;
    let local = std::env::var("LOCALAPPDATA").ok()?;
    let p: PathBuf = PathBuf::from(local)
        .join("Microsoft")
        .join("WindowsApps")
        .join("pymanager.exe");
    if p.exists() {
        Some(p.to_string_lossy().to_string())
    } else {
        None
    }
}

#[cfg(not(windows))]
fn dirs_sys() -> Option<String> {
    None
}

/// 构造 pymanager 命令
fn build_command(args: &[String]) -> Result<Command, String> {
    let exe = find_pymanager()?;
    let mut cmd = Command::new(&exe);
    cmd.args(args);
    cmd.stdout(Stdio::piped());
    cmd.stderr(Stdio::piped());
    cmd.creation_flags_windows();
    Ok(cmd)
}

#[cfg(windows)]
#[allow(unused_imports)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
trait WinCmdExt {
    fn creation_flags_windows(&mut self);
}

#[cfg(windows)]
impl WinCmdExt for Command {
    fn creation_flags_windows(&mut self) {
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        self.creation_flags(CREATE_NO_WINDOW);
    }
}

#[cfg(not(windows))]
trait WinCmdExt {
    fn creation_flags_windows(&mut self);
}

#[cfg(not(windows))]
impl WinCmdExt for Command {
    fn creation_flags_windows(&mut self) {}
}

/// 运行命令并捕获全部输出（用于 list / help 等快速命令）
async fn run_capture(args: &[String]) -> Result<(String, String, i32), String> {
    let mut cmd = build_command(args)?;
    let output = cmd.output().await.map_err(|e| format!("执行失败: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    let code = output.status.code().unwrap_or(-1);
    Ok((stdout, stderr, code))
}

/// 运行命令并流式推送 stdout/stderr 行（用于 install / uninstall 等长任务）
async fn run_streaming(
    app: tauri::AppHandle,
    event_name: &str,
    args: &[String],
) -> Result<i32, String> {
    let mut cmd = build_command(args)?;
    let mut child = cmd.spawn().map_err(|e| format!("启动失败: {e}"))?;

    let stdout = child.stdout.take().ok_or("无法读取 stdout")?;
    let stderr = child.stderr.take().ok_or("无法读取 stderr")?;

    let event_stdout = format!("{event_name}-stdout");
    let event_stderr = format!("{event_name}-stderr");

    let app_out = app.clone();
    let event_out = event_stdout.clone();
    let stdout_task = tokio::spawn(async move {
        let mut reader = BufReader::new(stdout).lines();
        while let Ok(Some(line)) = reader.next_line().await {
            let _ = app_out.emit(&event_out, &line);
        }
    });

    let app_err = app.clone();
    let event_err = event_stderr.clone();
    let stderr_task = tokio::spawn(async move {
        let mut reader = BufReader::new(stderr).lines();
        while let Ok(Some(line)) = reader.next_line().await {
            let _ = app_err.emit(&event_err, &line);
        }
    });

    let status = child.wait().await.map_err(|e| format!("等待失败: {e}"))?;
    let _ = stdout_task.await;
    let _ = stderr_task.await;
    let code = status.code().unwrap_or(-1);
    let done_event = format!("{event_name}-done");
    let _ = app.emit(&done_event, code);
    Ok(code)
}

/// 获取已安装的 Python 运行时列表
#[tauri::command]
async fn list_runtimes(filter: Option<String>) -> Result<Vec<PythonRuntime>, String> {
    let mut args = vec!["list".to_string()];
    if let Some(f) = filter {
        if !f.trim().is_empty() {
            args.push(f);
        }
    }
    let (stdout, _stderr, code) = run_capture(&args).await?;
    if code != 0 {
        return Err(format!("pymanager list 返回非零状态码: {code}"));
    }
    Ok(parse_list_output(&stdout))
}

/// 获取 pymanager 版本信息
#[tauri::command]
async fn get_version() -> Result<String, String> {
    let (stdout, _stderr, _code) = run_capture(&["--version".to_string()]).await?;
    Ok(stdout.trim().to_string())
}

/// 获取帮助文本
#[tauri::command]
async fn get_help(cmd: Option<String>) -> Result<String, String> {
    let mut args = vec!["help".to_string()];
    if let Some(c) = cmd {
        if !c.trim().is_empty() {
            args.push(c);
        }
    }
    let (stdout, stderr, _code) = run_capture(&args).await?;
    Ok(if stdout.is_empty() { stderr } else { stdout })
}

/// 安装指定 tag 的 Python 运行时（流式输出）
#[tauri::command]
async fn install_runtime(
    app: tauri::AppHandle,
    state: State<'_, TaskState>,
    tag: String,
    update: bool,
    yes: bool,
    verbose: u8,
) -> Result<i32, String> {
    let mut args = vec!["install".to_string(), tag];
    if update {
        args.push("--update".to_string());
    }
    if yes {
        args.push("-y".to_string());
    }
    for _ in 0..verbose {
        args.push("-v".to_string());
    }
    run_with_lock(&state, move || {
        let app = app.clone();
        let args = args.clone();
        async move { run_streaming(app, "install", &args).await }
    })
    .await
}

/// 卸载指定 tag 的 Python 运行时（流式输出）
#[tauri::command]
async fn uninstall_runtime(
    app: tauri::AppHandle,
    state: State<'_, TaskState>,
    tag: String,
    purge: bool,
    yes: bool,
) -> Result<i32, String> {
    let mut args = vec!["uninstall".to_string(), tag];
    if purge {
        args.push("--purge".to_string());
    }
    if yes {
        args.push("-y".to_string());
    }
    run_with_lock(&state, move || {
        let app = app.clone();
        let args = args.clone();
        async move { run_streaming(app, "uninstall", &args).await }
    })
    .await
}

/// 执行 Python 运行时（流式输出）
#[tauri::command]
async fn exec_runtime(
    app: tauri::AppHandle,
    state: State<'_, TaskState>,
    tag: Option<String>,
    python_args: Vec<String>,
) -> Result<i32, String> {
    let mut args = vec!["exec".to_string()];
    if let Some(t) = tag {
        if !t.trim().is_empty() {
            args.push(format!("-V:{t}"));
        }
    }
    args.extend(python_args);
    run_with_lock(&state, move || {
        let app = app.clone();
        let args = args.clone();
        async move { run_streaming(app, "exec", &args).await }
    })
    .await
}

/// 取消当前任务（通过设置标志位，实际进程终止依赖 OS）
#[tauri::command]
async fn cancel_task(state: State<'_, TaskState>) -> Result<bool, String> {
    let mut busy = state.busy.lock().await;
    *busy = false;
    Ok(true)
}

/// 查询当前默认版本信息（来源：环境变量 / 配置文件 / 内置默认）
#[tauri::command]
async fn get_default_config() -> Result<DefaultInfo, String> {
    get_default_info()
}

/// 设置默认 Python 版本 tag（写入 pymanager.json）
#[tauri::command]
async fn set_default(tag: String) -> Result<(), String> {
    cfg_set_default(&tag)
}

/// 清除默认版本配置（恢复 pymanager 内置默认行为）
#[tauri::command]
async fn clear_default() -> Result<(), String> {
    cfg_clear_default()
}

/// 刷新别名与快捷方式（py install --refresh，流式输出）
#[tauri::command]
async fn refresh_aliases(
    app: tauri::AppHandle,
    state: State<'_, TaskState>,
) -> Result<i32, String> {
    let args = vec!["install".to_string(), "--refresh".to_string()];
    run_with_lock(&state, move || {
        let app = app.clone();
        let args = args.clone();
        async move { run_streaming(app, "refresh", &args).await }
    })
    .await
}

/// 辅助：加锁运行长任务
async fn run_with_lock<F, Fut, T>(state: &State<'_, TaskState>, f: F) -> Result<T, String>
where
    F: FnOnce() -> Fut,
    Fut: std::future::Future<Output = Result<T, String>>,
{
    let mut busy = state.busy.lock().await;
    if *busy {
        return Err("已有任务正在运行，请等待完成或取消".into());
    }
    *busy = true;
    drop(busy);

    let result = f().await;

    let mut busy = state.busy.lock().await;
    *busy = false;
    result
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(TaskState {
            busy: Mutex::new(false),
        })
        .invoke_handler(tauri::generate_handler![
            list_runtimes,
            get_version,
            get_help,
            install_runtime,
            uninstall_runtime,
            exec_runtime,
            cancel_task,
            get_default_config,
            set_default,
            clear_default,
            refresh_aliases,
        ])
        .run(tauri::generate_context!())
        .expect("启动 Tauri 应用失败");
}
