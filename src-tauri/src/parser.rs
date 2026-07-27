use serde::{Deserialize, Serialize};

/// 一个已安装的 Python 运行时
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PythonRuntime {
    /// 原始 Tag，例如 "3.14[-64]"
    pub tag: String,
    /// 简化 Tag（去除平台后缀），例如 "3.14"
    pub tag_simple: String,
    /// 显示名称，例如 "Python 3.14.5"
    pub name: String,
    /// 管理方，例如 "PythonCore"
    pub managed_by: String,
    /// 版本号，例如 "3.14.5"
    pub version: String,
    /// 是否为默认运行时（带 * 标记）
    pub is_default: bool,
    /// 别名可执行文件列表
    pub aliases: Vec<String>,
    /// 架构位数（64 / 32），从 Tag 推断
    pub arch: String,
}

/// 解析 `pymanager list` 的表格输出
pub fn parse_list_output(output: &str) -> Vec<PythonRuntime> {
    let mut runtimes = Vec::new();
    let lines: Vec<&str> = output.lines().collect();

    // 找到表头行，确定各列起始位置
    let header_idx = lines
        .iter()
        .position(|l| l.trim_start().starts_with("Tag") && l.contains("Name"))
        .unwrap_or(0);

    if header_idx >= lines.len() {
        return runtimes;
    }

    let header = lines[header_idx];
    let col_starts = find_column_starts(header);

    for line in lines.iter().skip(header_idx + 1) {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some(rt) = parse_row(line, &col_starts) {
            runtimes.push(rt);
        }
    }

    runtimes
}

/// 列定义
struct ColumnStarts {
    tag: usize,
    name: usize,
    managed_by: usize,
    version: usize,
    #[allow(dead_code)]
    alias: usize,
}

/// 通过表头关键字定位每列起始字符偏移
fn find_column_starts(header: &str) -> ColumnStarts {
    let find = |key: &str| -> usize {
        header
            .to_lowercase()
            .find(&key.to_lowercase())
            .unwrap_or(0)
    };
    ColumnStarts {
        tag: find("Tag"),
        name: find("Name"),
        managed_by: find("Managed By"),
        version: find("Version"),
        alias: find("Alias"),
    }
}

/// 解析一行数据
fn parse_row(line: &str, cols: &ColumnStarts) -> Option<PythonRuntime> {
    // 由于列宽可能因数据而变，采用"按列起始偏移切片 + trim"策略
    // 但更稳健的做法是按多个空格分割。这里结合两种方式。
    let tag_raw = slice_from(line, cols.tag, cols.name).trim().to_string();
    if tag_raw.is_empty() || tag_raw.starts_with('-') {
        return None;
    }

    let name = slice_from(line, cols.name, cols.managed_by).trim().to_string();
    let managed_by = slice_from(line, cols.managed_by, cols.version).trim().to_string();
    let version_and_alias = &line[cols.version.min(line.len())..];
    let (version, alias_str) = split_version_alias(version_and_alias);

    // 解析默认标记与架构
    let (tag_clean, is_default) = strip_default_marker(&tag_raw);
    let (tag_simple, arch) = split_tag_arch(&tag_clean);

    let aliases = alias_str
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    Some(PythonRuntime {
        tag: tag_clean,
        tag_simple,
        name,
        managed_by,
        version,
        is_default,
        aliases,
        arch,
    })
}

/// 安全切片：从 start 到 end（若 end <= start 则取到行尾）
fn slice_from(line: &str, start: usize, end: usize) -> &str {
    let s = start.min(line.len());
    if end <= start || end >= line.len() {
        &line[s..]
    } else {
        &line[s..end]
    }
}

/// 从 "Version  Alias" 段中分离版本号与别名
fn split_version_alias(s: &str) -> (String, String) {
    // 版本号形如 3.14.5，别名段以多个空格分隔
    // 找到第一个"两个及以上空格"作为分隔
    let bytes = s.as_bytes();
    let mut split_at = s.len();
    let mut i = 0;
    while i + 1 < bytes.len() {
        if bytes[i] == b' ' && bytes[i + 1] == b' ' {
            // 跳过连续空格，确认这是列分隔
            let mut j = i;
            while j < bytes.len() && bytes[j] == b' ' {
                j += 1;
            }
            if j > i + 1 {
                split_at = i;
                break;
            }
        }
        i += 1;
    }
    let version = s[..split_at].trim().to_string();
    let alias = s[split_at..].trim().to_string();
    (version, alias)
}

/// 去除默认标记 " *"
fn strip_default_marker(tag: &str) -> (String, bool) {
    let trimmed = tag.trim();
    if let Some(stripped) = trimmed.strip_suffix('*') {
        (stripped.trim().to_string(), true)
    } else {
        (trimmed.to_string(), false)
    }
}

/// 从 "3.14[-64]" 中提取简化 tag "3.14" 与架构 "64"
fn split_tag_arch(tag: &str) -> (String, String) {
    let mut tag_simple = tag.to_string();
    let mut arch = "64".to_string();

    if let Some(bracket_start) = tag.rfind("[-") {
        if let Some(bracket_end) = tag[bracket_start..].find(']') {
            let inner = &tag[bracket_start + 2..bracket_start + bracket_end];
            arch = inner.to_string();
            tag_simple = tag[..bracket_start].trim().to_string();
        }
    } else if tag.ends_with("-32") {
        arch = "32".to_string();
        tag_simple = tag[..tag.len() - 3].to_string();
    } else if tag.ends_with("-64") {
        arch = "64".to_string();
        tag_simple = tag[..tag.len() - 3].to_string();
    }

    (tag_simple, arch)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_sample() {
        let sample = "Tag           Name           Managed By  Version  Alias\n\
3.14[-64]  *  Python 3.14.5  PythonCore  3.14.5   python3[-64].exe, python3.14[-64].exe\n\
3.11[-64]     Python 3.11.9  PythonCore  3.11.9   python3.11[-64].exe\n";
        let runtimes = parse_list_output(sample);
        assert_eq!(runtimes.len(), 2);
        assert_eq!(runtimes[0].tag_simple, "3.14");
        assert!(runtimes[0].is_default);
        assert_eq!(runtimes[0].arch, "64");
        assert_eq!(runtimes[0].version, "3.14.5");
        assert_eq!(runtimes[1].tag_simple, "3.11");
        assert!(!runtimes[1].is_default);
        assert_eq!(runtimes[1].aliases.len(), 1);
    }
}
