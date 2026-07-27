use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

/// 默认版本的来源
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum DefaultSource {
    /// 用户配置文件 pymanager.json 中的 default_tag
    ConfigFile,
    /// 环境变量 PYTHON_MANAGER_DEFAULT
    EnvVar,
    /// 未配置，使用 pymanager 内置默认（最新稳定版）
    Builtin,
}

/// 默认版本信息
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DefaultInfo {
    /// 当前默认 tag（简化形式，如 "3.11"），若为 None 表示使用内置默认
    pub tag: Option<String>,
    /// 来源
    pub source: DefaultSource,
    /// 配置文件路径（若存在）
    pub config_path: Option<String>,
    /// 环境变量值（若存在）
    pub env_value: Option<String>,
}

/// pymanager.json 的配置结构（仅关心 default_tag，其余键保留）
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PyManagerConfig {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_tag: Option<String>,
    /// 保留所有其他键，避免写入时丢失用户自定义配置
    #[serde(flatten)]
    pub other: BTreeMap<String, serde_json::Value>,
}

/// 获取用户配置文件路径：%AppData%\Python\pymanager.json
pub fn config_path() -> Result<PathBuf, String> {
    let appdata = std::env::var("APPDATA")
        .map_err(|_| "无法读取 APPDATA 环境变量".to_string())?;
    let mut p = PathBuf::from(appdata);
    p.push("Python");
    p.push("pymanager.json");
    Ok(p)
}

/// 读取配置文件（若不存在则返回空配置）
pub fn read_config() -> Result<(PyManagerConfig, PathBuf), String> {
    let path = config_path()?;
    if !path.exists() {
        return Ok((
            PyManagerConfig {
                default_tag: None,
                other: BTreeMap::new(),
            },
            path,
        ));
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| format!("读取配置文件失败: {e}"))?;
    let cfg: PyManagerConfig = if content.trim().is_empty() {
        PyManagerConfig {
            default_tag: None,
            other: BTreeMap::new(),
        }
    } else {
        serde_json::from_str(&content)
            .map_err(|e| format!("解析配置文件失败: {e}"))?
    };
    Ok((cfg, path))
}

/// 写入配置文件（自动创建父目录）
pub fn write_config(cfg: &PyManagerConfig, path: &PathBuf) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建配置目录失败: {e}"))?;
    }
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("序列化配置失败: {e}"))?;
    fs::write(path, json).map_err(|e| format!("写入配置文件失败: {e}"))?;
    Ok(())
}

/// 查询当前默认版本信息（综合环境变量与配置文件，环境变量优先级更高）
pub fn get_default_info() -> Result<DefaultInfo, String> {
    let env_value = std::env::var("PYTHON_MANAGER_DEFAULT").ok();
    let path = config_path()?;

    if let Some(v) = &env_value {
        if !v.trim().is_empty() {
            return Ok(DefaultInfo {
                tag: Some(v.trim().to_string()),
                source: DefaultSource::EnvVar,
                config_path: if path.exists() {
                    Some(path.to_string_lossy().to_string())
                } else {
                    None
                },
                env_value: Some(v.clone()),
            });
        }
    }

    let (cfg, _) = read_config()?;
    if let Some(tag) = &cfg.default_tag {
        if !tag.trim().is_empty() {
            return Ok(DefaultInfo {
                tag: Some(tag.trim().to_string()),
                source: DefaultSource::ConfigFile,
                config_path: Some(path.to_string_lossy().to_string()),
                env_value: None,
            });
        }
    }

    Ok(DefaultInfo {
        tag: None,
        source: DefaultSource::Builtin,
        config_path: if path.exists() {
            Some(path.to_string_lossy().to_string())
        } else {
            None
        },
        env_value: None,
    })
}

/// 设置默认 tag（写入配置文件）。若环境变量已设置则返回错误提示。
pub fn set_default_tag(tag: &str) -> Result<(), String> {
    let tag = tag.trim().to_string();
    if tag.is_empty() {
        return Err("tag 不能为空".into());
    }

    // 若环境变量已设置，提示用户先清除
    if let Ok(v) = std::env::var("PYTHON_MANAGER_DEFAULT") {
        if !v.trim().is_empty() {
            return Err(format!(
                "环境变量 PYTHON_MANAGER_DEFAULT 已设置为 '{v}'，优先级高于配置文件。请先清除该环境变量再通过配置文件设置默认版本。"
            ));
        }
    }

    let (mut cfg, path) = read_config()?;
    cfg.default_tag = Some(tag);
    write_config(&cfg, &path)
}

/// 清除默认 tag（从配置文件删除 default_tag 键，保留其他配置）
pub fn clear_default_tag() -> Result<(), String> {
    let (mut cfg, path) = read_config()?;
    if cfg.default_tag.is_none() && !path.exists() {
        return Ok(());
    }
    cfg.default_tag = None;
    // 若配置文件除 default_tag 外无其他内容，则删除文件保持干净
    if cfg.other.is_empty() {
        if path.exists() {
            fs::remove_file(&path).map_err(|e| format!("删除配置文件失败: {e}"))?;
        }
    } else {
        write_config(&cfg, &path)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_config_serialize_preserves_other_keys() {
        let raw = r#"{"default_tag":"3.11","shebang_templates":{"/usr/bin/python":"py"}}"#;
        let cfg: PyManagerConfig = serde_json::from_str(raw).unwrap();
        assert_eq!(cfg.default_tag.as_deref(), Some("3.11"));
        assert!(cfg.other.contains_key("shebang_templates"));

        let out = serde_json::to_string(&cfg).unwrap();
        let reparsed: PyManagerConfig = serde_json::from_str(&out).unwrap();
        assert_eq!(reparsed.default_tag, cfg.default_tag);
        assert!(reparsed.other.contains_key("shebang_templates"));
    }

    #[test]
    fn test_config_clear_default_keeps_others() {
        let raw = r#"{"default_tag":"3.11","shebang_templates":{"/usr/bin/python":"py"}}"#;
        let mut cfg: PyManagerConfig = serde_json::from_str(raw).unwrap();
        cfg.default_tag = None;
        let out = serde_json::to_string(&cfg).unwrap();
        assert!(!out.contains("default_tag"));
        assert!(out.contains("shebang_templates"));
    }
}
