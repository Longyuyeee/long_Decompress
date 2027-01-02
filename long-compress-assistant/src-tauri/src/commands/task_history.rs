use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, QueryBuilder, Sqlite};


#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskFailureV1 {
    pub schema_version: u32,
    pub category: String,
    pub stage: String,
    pub evidence: String,
}

fn classify_failure(record: &TaskHistoryRecord) -> Option<TaskFailureV1> {
    if record.status != "failed" { return None; }
    let message = record.error_message.as_deref().unwrap_or_default();
    if message.contains("[archive-output:Pre-checking:output-conflict]") {
        return Some(TaskFailureV1{schema_version:1,category:"output-conflict".into(),stage:"Pre-checking".into(),evidence:"recorded-marker".into()});
    }
    for code in ["output-conflict", "publication-failed", "rollback-incomplete"] {
        if message.contains(&format!("[archive-output:Publishing:{code}]")) {
            return Some(TaskFailureV1 {
                schema_version: 1, category: code.into(),
                stage: "Publishing".into(), evidence: "recorded-marker".into(),
            });
        }
    }
    if message.contains("[archive-output:Verifying:verification-failed]") {
        return Some(TaskFailureV1 {
            schema_version: 1, category: "verification-failed".into(),
            stage: "Verifying".into(), evidence: "recorded-marker".into(),
        });
    }
    // Only accept markers emitted at the two confirmed source-snapshot boundaries.
    for stage in ["Pre-checking", "Extracting"] {
        for code in ["source-changed", "source-missing", "source-unavailable", "source-invalid"] {
            if message.contains(&format!("[archive-source:{stage}:{code}]")) {
                return Some(TaskFailureV1 {
                    schema_version: 1,
                    category: code.into(),
                    stage: stage.into(),
                    evidence: "recorded-marker".into(),
                });
            }
        }
    }
    if let Some(category) = ["damaged", "ambiguous-data"].into_iter()
        .find(|code| message.contains(&format!("[archive-extraction:{code}]"))) {
        return Some(TaskFailureV1 {
            schema_version: 1, category: category.into(),
            stage: "Extracting".into(), evidence: "recorded-marker".into(),
        });
    }
    let marker = message.split_once("[archive-inspection:")
        .and_then(|(_, tail)| tail.split_once(']').map(|(code, _)| code));
    let io_category = message.split_once("[archive-io:").and_then(|(_, tail)| tail.split_once(']').map(|(code, _)| code))
        .filter(|code| matches!(*code, "disk-full" | "target-busy" | "permission" | "io"));
    let category = io_category.or_else(|| marker.filter(|code| matches!(*code,
        "damaged" | "missing-volume" | "incomplete" | "permission" | "timeout" |
        "engine-unavailable" | "engine-start" | "io" | "ambiguous-data" | "rar-later-data" | "password-encoding" | "zstd-dictionary" | "unsupported"
    ))).unwrap_or("unknown");
    let observed = record.failure.as_ref().filter(|failure| failure.schema_version == 1)
        .map(|failure| failure.stage.as_str()).filter(|stage| matches!(*stage,
            "Pre-checking" | "Extracting" | "Compressing" | "Verifying" | "Finalizing" | "password-attempt" |
            "Probing" | "Encoding" | "Transforming" | "Validating" | "Publishing" | "still-encoding"
        ));
    let inspection = marker.is_some() || message.contains("归档检测失败：");
    Some(TaskFailureV1 {
        schema_version: 1,
        category: category.into(),
        stage: if inspection { "inspection" } else { observed.unwrap_or("unknown") }.into(),
        evidence: if marker.is_some() || (io_category.is_some() && observed.is_none()) { "recorded-marker" }
            else if observed.is_some() && !inspection { "observed-stage" } else { "unknown" }.into(),
    })
}

// Bound each read, not the lifetime of the user's saved history.
const MAX_HISTORY_PAGE: i64 = 500;
const MAX_SOURCE_PATHS: usize = 128;
const MAX_LOGS: usize = 200;
const MAX_TEXT_CHARS: usize = 4_096;
const MAX_METRIC_LABEL_CHARS: usize = 128;

fn default_workload_kind() -> String {
    "archive".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskHistoryLog {
    pub timestamp: String,
    pub message: String,
    pub severity: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ImageFileMetricsV1 {
    pub format: String,
    pub encoded_width: u64,
    pub encoded_height: u64,
    pub visible_width: u64,
    pub visible_height: u64,
    pub orientation: u8,
    pub frame_count: u64,
    pub has_alpha: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ImageMediaMetricsV1 {
    pub input: ImageFileMetricsV1,
    pub output: ImageFileMetricsV1,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct MediaMetricsV1 {
    pub width: Option<u64>,
    pub height: Option<u64>,
    pub frame_count: Option<u64>,
    pub duration_ms: Option<u64>,
    pub page_count: Option<u64>,
    pub video_codec: Option<String>,
    pub audio_codec: Option<String>,
    pub container: Option<String>,
    pub has_alpha: Option<bool>,
    #[serde(default)]
    pub image: Option<ImageMediaMetricsV1>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct DeliveryCounts {
    pub written: u64,
    pub renamed: u64,
    pub overwritten: u64,
    pub skipped: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct TaskHistoryMetricsV1 {
    pub schema_version: u32,
    pub input_bytes: u64,
    pub output_bytes: u64,
    pub savings_ratio: f64,
    pub media: Option<MediaMetricsV1>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub delivery: Option<DeliveryCounts>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskHistoryRecord {
    #[serde(default)]
    pub archive_output: Option<super::compression::PublishedArchiveOutput>,
    #[serde(default)]
    pub execution_config: Option<serde_json::Value>,
    #[serde(default)]
    pub retry_of_task_id: Option<String>,
    #[serde(default)]
    pub failure: Option<TaskFailureV1>,
    pub id: String,
    pub name: String,
    pub task_type: String,
    #[serde(default = "default_workload_kind")]
    pub workload_kind: String,
    #[serde(default)]
    pub metrics: Option<TaskHistoryMetricsV1>,
    pub status: String,
    pub source_paths: Vec<String>,
    pub output_path: String,
    pub format: Option<String>,
    pub started_at: Option<String>,
    pub completed_at: String,
    pub duration_ms: i64,
    pub processed_bytes: i64,
    pub total_bytes: i64,
    pub error_message: Option<String>,
    pub logs: Vec<TaskHistoryLog>,
}

#[derive(Debug, FromRow)]
struct TaskHistoryRow {
    archive_output: Option<String>,
    execution_config: Option<String>,
    retry_of_task_id: Option<String>,
    failure: Option<String>,
    id: String,
    name: String,
    task_type: String,
    workload_kind: Option<String>,
    metrics: Option<String>,
    status: String,
    source_paths: String,
    output_path: String,
    format: Option<String>,
    started_at: Option<String>,
    completed_at: String,
    duration_ms: i64,
    processed_bytes: i64,
    total_bytes: i64,
    error_message: Option<String>,
    logs: String,
}

fn truncate_text(value: &str) -> String {
    value.chars().take(MAX_TEXT_CHARS).collect()
}

fn redact_sensitive_text(value: &str) -> String {
    let lower = value.to_ascii_lowercase();
    let ascii_markers = ["password:", "password=", "pwd:", "pwd="];
    let localized_markers = ["密码：", "密码:", "密码「"];
    let marker = ascii_markers
        .iter()
        .filter_map(|marker| lower.find(marker).map(|index| (index, marker.len())))
        .chain(
            localized_markers
                .iter()
                .filter_map(|marker| value.find(marker).map(|index| (index, marker.len()))),
        )
        .min_by_key(|(index, _)| *index);

    if let Some((index, marker_len)) = marker {
        format!("{}{} [已隐藏]", &value[..index], &value[index..index + marker_len])
    } else {
        value.to_string()
    }
}

fn is_high_frequency_log(message: &str) -> bool {
    message.contains("字典攻击进度")
        || (message.contains("候选 [")
            && (message.contains("未匹配") || message.contains("验证异常")))
}

fn retain_auditable_logs(logs: Vec<TaskHistoryLog>) -> Vec<TaskHistoryLog> {
    if logs.len() <= MAX_LOGS {
        return logs;
    }

    let last = logs.len() - 1;
    let priorities: Vec<bool> = logs.iter().enumerate()
        .map(|(index, log)| {
            index == 0
                || index == last
                || !log.severity.eq_ignore_ascii_case("info")
                || !is_high_frequency_log(&log.message)
        })
        .collect();
    let priority_count = priorities.iter().filter(|&&priority| priority).count();
    let sample_priority = priority_count >= MAX_LOGS;
    let (available, sample_count) = if sample_priority {
        (priority_count, MAX_LOGS)
    } else {
        (logs.len() - priority_count, MAX_LOGS - priority_count)
    };
    // These positions are relative to the sampled group, in original order.
    let mut sample_positions = (0..sample_count)
        .map(|position| position * (available - 1) / (sample_count - 1).max(1));
    let mut next_sample = sample_positions.next();
    let mut position = 0;
    let mut retained = Vec::with_capacity(MAX_LOGS);
    for (log, priority) in logs.into_iter().zip(priorities) {
        if priority == sample_priority {
            if next_sample == Some(position) {
                retained.push(log);
                next_sample = sample_positions.next();
            }
            position += 1;
        } else if priority {
            retained.push(log);
        }
    }
    retained
}

fn sanitize_record(mut record: TaskHistoryRecord) -> Result<TaskHistoryRecord, String> {
    if !matches!(record.task_type.as_str(), "compression" | "decompression") {
        return Err("不支持的任务类型".to_string());
    }
    if !matches!(record.workload_kind.as_str(), "archive" | "image" | "video" | "pdf") {
        return Err("不支持的工作负载类型".to_string());
    }
    if !matches!(record.status.as_str(), "completed" | "failed" | "cancelled") {
        return Err("只能保存已结束任务".to_string());
    }
    if record.id.trim().is_empty() {
        return Err("任务 ID 不能为空".to_string());
    }

    record.name = truncate_text(record.name.trim());
    if record.task_type != "compression" || record.workload_kind != "archive" || record.status != "completed" {
        record.archive_output = None;
    }
    record.execution_config = record.execution_config.and_then(|config|
        super::history_execution_config::sanitize(config, &record.task_type, &record.workload_kind));
    if let Some(id) = &record.retry_of_task_id {
        if id.is_empty() || id.len() > 128 || id == &record.id
            || !id.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_')) {
            return Err("无效的原任务编号".to_string());
        }
    }
    record.output_path = truncate_text(record.output_path.trim());
    record.format = record.format.map(|value| truncate_text(value.trim()));
    record.error_message = record.error_message.map(|value| {
        truncate_text(redact_sensitive_text(value.trim()).trim())
    });
    if record.status == "failed" {
        let reason = record
            .error_message
            .as_deref()
            .filter(|value| !value.is_empty())
            .unwrap_or("任务失败：执行流程未返回具体错误原因")
            .to_string();
        record.error_message = Some(reason.clone());
        record.logs.retain(|log| !log.message.starts_with("最终失败原因："));
        record.logs.push(TaskHistoryLog {
            timestamp: record.completed_at.clone(),
            message: format!("最终失败原因：{reason}"),
            severity: "error".to_string(),
        });
    }
    record.source_paths = record
        .source_paths
        .into_iter()
        .take(MAX_SOURCE_PATHS)
        .map(|path| truncate_text(path.trim()))
        .filter(|path| !path.is_empty())
        .collect();
    record.logs = retain_auditable_logs(record.logs)
        .into_iter()
        .map(|mut log| {
            log.message = truncate_text(redact_sensitive_text(log.message.trim()).trim());
            log.severity = truncate_text(log.severity.trim());
            log
        })
        .collect();
    record.duration_ms = record.duration_ms.max(0);
    record.processed_bytes = record.processed_bytes.max(0);
    record.total_bytes = record.total_bytes.max(0);
    if let Some(metrics) = record.metrics.as_mut() {
        if metrics.schema_version != 1 {
            return Err("不支持的任务指标版本".to_string());
        }
        if record.workload_kind == "archive" && metrics.media.is_some() {
            return Err("归档任务不能写入媒体指标".to_string());
        }
        metrics.savings_ratio = if metrics.input_bytes > 0 {
            (metrics.input_bytes as f64 - metrics.output_bytes as f64)
                / metrics.input_bytes as f64
        } else {
            0.0
        };
        if let Some(media) = metrics.media.as_mut() {
            if media.image.is_some() && record.workload_kind != "image" {
                return Err("只有图片任务可以写入图片输入/输出事实".to_string());
            }
            for label in [&mut media.video_codec, &mut media.audio_codec, &mut media.container] {
                *label = label
                    .take()
                    .map(|value| value.chars().take(MAX_METRIC_LABEL_CHARS).collect());
            }
            if let Some(image) = media.image.as_mut() {
                sanitize_image_facts(&mut image.input)?;
                sanitize_image_facts(&mut image.output)?;
            }
        }
    }
    Ok(record)
}

fn sanitize_image_facts(facts: &mut ImageFileMetricsV1) -> Result<(), String> {
    facts.format = facts.format.trim().to_ascii_lowercase();
    if !matches!(facts.format.as_str(), "jpeg" | "png" | "webp") {
        return Err("图片指标格式必须是 jpeg、png 或 webp".to_string());
    }
    if facts.encoded_width == 0
        || facts.encoded_height == 0
        || facts.visible_width == 0
        || facts.visible_height == 0
        || facts.frame_count == 0
        || !(1..=8).contains(&facts.orientation)
    {
        return Err("图片指标包含无效的尺寸、方向或帧数".to_string());
    }
    Ok(())
}

#[tauri::command]
pub async fn save_task_history(record: TaskHistoryRecord) -> Result<(), String> {
    let pool = crate::database::connection::get_pool()
        .await
        .map_err(|error| format!("任务历史数据库不可用: {error}"))?;
    save_task_history_to_pool(&pool, record).await
}

async fn save_task_history_to_pool(
    pool: &sqlx::SqlitePool,
    record: TaskHistoryRecord,
) -> Result<(), String> {
    let mut record = sanitize_record(record)?;
    record.failure = classify_failure(&record);
    let failure = record.failure.as_ref().map(serde_json::to_string).transpose()
        .map_err(|error| format!("序列化失败信息失败: {error}"))?;
    let source_paths = serde_json::to_string(&record.source_paths)
        .map_err(|error| format!("序列化来源路径失败: {error}"))?;
    let logs = serde_json::to_string(&record.logs)
        .map_err(|error| format!("序列化任务日志失败: {error}"))?;
    let metrics = record.metrics.as_ref()
        .map(serde_json::to_string)
        .transpose()
        .map_err(|error| format!("序列化任务指标失败: {error}"))?;
    let updated_at = Utc::now().to_rfc3339();

    sqlx::query(
        r#"
        INSERT INTO task_operation_history (
            id, name, task_type, workload_kind, metrics, status, source_paths, output_path, format,
            started_at, completed_at, duration_ms, processed_bytes, total_bytes,
            error_message, logs, updated_at, failure, retry_of_task_id, execution_config, archive_output
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            task_type = excluded.task_type,
            workload_kind = excluded.workload_kind,
            metrics = excluded.metrics,
            status = excluded.status,
            source_paths = excluded.source_paths,
            output_path = excluded.output_path,
            format = excluded.format,
            started_at = excluded.started_at,
            completed_at = excluded.completed_at,
            duration_ms = excluded.duration_ms,
            processed_bytes = excluded.processed_bytes,
            total_bytes = excluded.total_bytes,
            error_message = excluded.error_message,
            logs = excluded.logs,
            updated_at = excluded.updated_at,
            failure = excluded.failure,
            retry_of_task_id = excluded.retry_of_task_id,
            execution_config = excluded.execution_config,
            archive_output = excluded.archive_output
        "#,
    )
    .bind(&record.id)
    .bind(&record.name)
    .bind(&record.task_type)
    .bind(&record.workload_kind)
    .bind(metrics)
    .bind(&record.status)
    .bind(source_paths)
    .bind(&record.output_path)
    .bind(&record.format)
    .bind(&record.started_at)
    .bind(&record.completed_at)
    .bind(record.duration_ms)
    .bind(record.processed_bytes)
    .bind(record.total_bytes)
    .bind(&record.error_message)
    .bind(logs)
    .bind(updated_at)
    .bind(failure)
    .bind(&record.retry_of_task_id)
    .bind(record.execution_config.as_ref().map(serde_json::to_string).transpose()
        .map_err(|error| format!("保存任务设置失败: {error}"))?)
    .bind(record.archive_output.as_ref().map(serde_json::to_string).transpose()
        .map_err(|error| format!("保存归档产物失败: {error}"))?)
    .execute(pool)
    .await
    .map_err(|error| format!("保存任务历史失败: {error}"))?;

    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryCursor {
    completed_at: String,
    id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryPage {
    records: Vec<TaskHistoryRecord>,
    next_cursor: Option<HistoryCursor>,
    logs_omitted: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct HistoryQuery {
    text: String,
    task_type: Option<String>,
    status: Option<String>,
    since: Option<String>,
    failure_category: Option<String>,
}

// Match the same recorded categories used by the history detail view, including
// records saved before structured failure metadata existed.
fn history_failure_category_sql() -> String {
    let categories = ["rollback-incomplete", "output-conflict", "publication-failed", "verification-failed",
        "source-changed", "source-missing", "source-unavailable", "source-invalid", "disk-full", "target-busy", "damaged",
        "missing-volume", "incomplete", "permission", "timeout", "engine-unavailable", "engine-start", "io", "ambiguous-data", "rar-later-data", "password-encoding", "zstd-dictionary", "unsupported"];
    let accepted = categories.iter().map(|value| format!("'{value}'")).collect::<Vec<_>>().join(",");
    let mut expression = format!("CASE WHEN status != 'failed' THEN NULL WHEN json_valid(failure) THEN CASE WHEN json_extract(failure, '$.schemaVersion') = 1 AND json_extract(failure, '$.category') IN ({accepted}) THEN json_extract(failure, '$.category') END END");
    let mut fallback = String::from("CASE WHEN status != 'failed' THEN NULL ");
    for category in categories {
        let markers = match category {
            "output-conflict" => vec!["[archive-output:Pre-checking:output-conflict]".into(), "[archive-output:Publishing:output-conflict]".into()],
            "rollback-incomplete" | "publication-failed" => vec![format!("[archive-output:Publishing:{category}]")],
            "verification-failed" => vec![format!("[archive-output:Verifying:{category}]")],
            "source-changed" | "source-missing" | "source-unavailable" | "source-invalid" => vec![format!("[archive-source:Pre-checking:{category}]"), format!("[archive-source:Extracting:{category}]")],
            "disk-full" | "target-busy" => vec![format!("[archive-io:{category}]")],
            "permission" | "io" => vec![format!("[archive-io:{category}]"), format!("[archive-inspection:{category}]")],
            "damaged" | "ambiguous-data" => vec![format!("[archive-extraction:{category}]"), format!("[archive-inspection:{category}]")],
            _ => vec![format!("[archive-inspection:{category}]")],
        };
        for marker in markers { fallback.push_str(&format!("WHEN instr(COALESCE(error_message, ''), '{marker}') > 0 THEN '{category}' ")); }
    }
    fallback.push_str("ELSE 'unknown' END");
    expression = format!("COALESCE(({expression}), ({fallback}))");
    expression
}

#[tauri::command]
pub async fn list_task_history_page(limit: Option<i64>, cursor: Option<HistoryCursor>, query: Option<HistoryQuery>, omit_logs: Option<bool>, newer: Option<bool>) -> Result<HistoryPage, String> {
    let pool = crate::database::connection::get_pool().await
        .map_err(|error| format!("任务历史数据库不可用: {error}"))?;
    history_query_direction_from_pool(&pool, limit.unwrap_or(100), cursor, query.unwrap_or_default(), omit_logs.unwrap_or(false), newer.unwrap_or(false)).await
}

async fn history_logs_from_pool(pool: &sqlx::SqlitePool, id: &str) -> Result<Vec<TaskHistoryLog>, String> {
    let row: Option<(String,)> = sqlx::query_as("SELECT logs FROM task_operation_history WHERE id = ?")
        .bind(id).fetch_optional(pool).await.map_err(|error| format!("读取任务日志失败: {error}"))?;
    let (raw,) = row.ok_or_else(|| "历史记录已不存在，请刷新列表".to_string())?;
    let mut logs: Vec<TaskHistoryLog> = serde_json::from_str(&raw).map_err(|error| format!("解析任务日志失败: {error}"))?;
    for log in &mut logs { log.message = redact_sensitive_text(&log.message); }
    Ok(logs)
}

#[tauri::command]
pub async fn get_task_history_logs(id: String) -> Result<Vec<TaskHistoryLog>, String> {
    let pool = crate::database::connection::get_pool().await
        .map_err(|error| format!("任务历史数据库不可用: {error}"))?;
    history_logs_from_pool(&pool, &id).await
}

#[tauri::command]
pub async fn list_task_history(limit: Option<i64>) -> Result<Vec<TaskHistoryRecord>, String> {
    let pool = crate::database::connection::get_pool()
        .await
        .map_err(|error| format!("任务历史数据库不可用: {error}"))?;
    list_task_history_from_pool(&pool, limit).await
}

async fn list_task_history_from_pool(
    pool: &sqlx::SqlitePool,
    limit: Option<i64>,
) -> Result<Vec<TaskHistoryRecord>, String> {
    Ok(history_page_from_pool(pool, limit.unwrap_or(MAX_HISTORY_PAGE), None).await?.records)
}

async fn history_page_from_pool(pool: &sqlx::SqlitePool, limit: i64, cursor: Option<HistoryCursor>) -> Result<HistoryPage, String> {
    history_query_from_pool(pool, limit, cursor, HistoryQuery::default()).await
}

async fn history_query_from_pool(pool: &sqlx::SqlitePool, limit: i64, cursor: Option<HistoryCursor>, query: HistoryQuery) -> Result<HistoryPage, String> {
    history_query_with_logs_from_pool(pool, limit, cursor, query, false).await
}

async fn history_query_with_logs_from_pool(pool: &sqlx::SqlitePool, limit: i64, cursor: Option<HistoryCursor>, query: HistoryQuery, omit_logs: bool) -> Result<HistoryPage, String> {
    history_query_direction_from_pool(pool, limit, cursor, query, omit_logs, false).await
}

fn history_filters<'a>(sql: &mut QueryBuilder<'a, Sqlite>, query: &'a HistoryQuery) {
    if let Some(value) = &query.task_type { sql.push(" AND task_type = ").push_bind(value); }
    if let Some(value) = &query.status { sql.push(" AND status = ").push_bind(value); }
    if let Some(value) = &query.since { sql.push(" AND julianday(completed_at) >= julianday(").push_bind(value).push(")"); }
    if let Some(value) = &query.failure_category {
        sql.push(" AND (").push(history_failure_category_sql()).push(") = ").push_bind(value);
    }
    let text = query.text.trim().to_lowercase();
    if !text.is_empty() {
        // instr treats %, _ and backslashes as literal filename characters.
        sql.push(" AND (instr(lower(name), ").push_bind(text.clone()).push(") > 0");
        for column in ["output_path", "format", "error_message"] {
            sql.push(" OR instr(lower(COALESCE(").push(column).push(", '')), ").push_bind(text.clone()).push(") > 0");
        }
        sql.push(" OR EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(source_paths) THEN source_paths ELSE '[]' END) WHERE instr(lower(value), ")
            .push_bind(text.clone()).push(") > 0))");
    }
}

async fn history_query_direction_from_pool(pool: &sqlx::SqlitePool, limit: i64, cursor: Option<HistoryCursor>, query: HistoryQuery, omit_logs: bool, newer: bool) -> Result<HistoryPage, String> {
    let limit = limit.clamp(1, MAX_HISTORY_PAGE);
    let logs_column = if omit_logs { "'[]' AS logs" } else { "logs" };
    let mut sql = QueryBuilder::<Sqlite>::new(format!(
        r#"
        SELECT id, name, task_type, workload_kind, metrics, status, source_paths, output_path, format,
               started_at, completed_at, duration_ms, processed_bytes, total_bytes,
               error_message, {logs_column}, failure, retry_of_task_id, execution_config, archive_output
        FROM task_operation_history
        WHERE 1=1
        "#,
    ));
    if let Some(cursor) = &cursor {
        let comparison = if newer { " > " } else { " < " };
        sql.push(" AND (COALESCE(julianday(completed_at), 0)").push(comparison).push("COALESCE(julianday(").push_bind(&cursor.completed_at)
            .push("), 0) OR (COALESCE(julianday(completed_at), 0) = COALESCE(julianday(").push_bind(&cursor.completed_at)
            .push("), 0) AND id").push(comparison).push_bind(&cursor.id).push("))");
    }
    history_filters(&mut sql, &query);
    sql.push(if newer { " ORDER BY COALESCE(julianday(completed_at), 0) ASC, id ASC LIMIT " } else { " ORDER BY COALESCE(julianday(completed_at), 0) DESC, id DESC LIMIT " }).push_bind(limit + 1);
    let mut rows = sql.build_query_as::<TaskHistoryRow>()
    .fetch_all(pool)
    .await
    .map_err(|error| format!("读取任务历史失败: {error}"))?;

    let has_more = rows.len() > limit as usize;
    rows.truncate(limit as usize);
    let next_cursor = if has_more { rows.last().map(|row| HistoryCursor {
        completed_at: row.completed_at.clone(), id: row.id.clone(),
    }) } else { None };
    if newer { rows.reverse(); }
    let records = rows.into_iter()
        .map(|row| {
            Ok(TaskHistoryRecord {
                archive_output: row.archive_output.and_then(|value| serde_json::from_str(&value).ok()),
                execution_config: row.execution_config.and_then(|value| serde_json::from_str(&value).ok()),
                retry_of_task_id: row.retry_of_task_id,
                failure: row.failure.and_then(|value| serde_json::from_str(&value).ok()),
                id: row.id,
                name: row.name,
                task_type: row.task_type,
                workload_kind: row.workload_kind.unwrap_or_else(default_workload_kind),
                metrics: row.metrics
                    .map(|metrics| serde_json::from_str(&metrics)
                        .map_err(|error| format!("解析任务指标失败: {error}")))
                    .transpose()?,
                status: row.status,
                source_paths: serde_json::from_str(&row.source_paths)
                    .map_err(|error| format!("解析任务来源失败: {error}"))?,
                output_path: row.output_path,
                format: row.format,
                started_at: row.started_at,
                completed_at: row.completed_at,
                duration_ms: row.duration_ms,
                processed_bytes: row.processed_bytes,
                total_bytes: row.total_bytes,
                error_message: row.error_message.map(|value| redact_sensitive_text(&value)),
                logs: serde_json::from_str::<Vec<TaskHistoryLog>>(&row.logs)
                    .map_err(|error| format!("解析任务日志失败: {error}"))?
                    .into_iter().map(|mut log| { log.message = redact_sensitive_text(&log.message); log }).collect(),
            })
        })
        .collect::<Result<Vec<_>, String>>()?;
    Ok(HistoryPage { records, next_cursor, logs_omitted: omit_logs })
}

#[tauri::command]
pub async fn delete_task_history(id: String) -> Result<(), String> {
    let pool = crate::database::connection::get_pool()
        .await
        .map_err(|error| format!("任务历史数据库不可用: {error}"))?;
    sqlx::query("DELETE FROM task_operation_history WHERE id = ?")
        .bind(id)
        .execute(&pool)
        .await
        .map_err(|error| format!("删除任务历史失败: {error}"))?;
    Ok(())
}

#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct HistoryClearScope {
    count: u64,
    revision: String,
}

#[derive(Debug, Serialize)]
pub struct HistoryClearPreview {
    all: HistoryClearScope,
    matching: HistoryClearScope,
}

// Reuse the list's predicates, including literal search, category fallbacks and
// the exact date boundary. Read only row versions, never logs or file contents.
async fn history_clear_preview(
    connection: &mut sqlx::SqliteConnection,
    query: &HistoryQuery,
) -> Result<HistoryClearPreview, String> {
    let mut all = blake3::Hasher::new();
    let mut matching = blake3::Hasher::new();
    let (mut total, mut hits) = (0, 0);
    let mut after: Option<i64> = None;
    const CHUNK: i64 = 512;
    loop {
        let mut sql = QueryBuilder::<Sqlite>::new(
            "SELECT rowid, id, updated_at, CASE WHEN 1=1",
        );
        history_filters(&mut sql, query);
        sql.push(" THEN 1 ELSE 0 END FROM task_operation_history");
        if let Some(row) = after {
            sql.push(" WHERE rowid > ").push_bind(row);
        }
        sql.push(" ORDER BY rowid LIMIT ").push_bind(CHUNK);
        let rows = sql.build_query_as::<(i64, String, String, i64)>()
            .fetch_all(&mut *connection).await
            .map_err(|error| format!("无法核对历史记录：{error}"))?;
        for (row, id, version, hit) in &rows {
            after = Some(*row);
            let append = |stamp: &mut blake3::Hasher| {
                stamp.update(&row.to_le_bytes());
                for field in [id, version] {
                    stamp.update(&(field.len() as u64).to_le_bytes());
                    stamp.update(field.as_bytes());
                }
            };
            append(&mut all);
            total += 1;
            if *hit == 1 {
                append(&mut matching);
                hits += 1;
            }
        }
        if rows.len() < CHUNK as usize { break; }
    }
    Ok(HistoryClearPreview {
        all: HistoryClearScope { count: total, revision: all.finalize().to_hex().to_string() },
        matching: HistoryClearScope { count: hits, revision: matching.finalize().to_hex().to_string() },
    })
}

#[tauri::command]
pub async fn preview_task_history_clear(query: HistoryQuery) -> Result<HistoryClearPreview, String> {
    let pool = crate::database::connection::get_pool().await
        .map_err(|error| format!("任务历史数据库不可用：{error}"))?;
    let mut tx = pool.begin().await.map_err(|error| error.to_string())?;
    let preview = history_clear_preview(&mut tx, &query).await?;
    tx.commit().await.map_err(|error| error.to_string())?;
    Ok(preview)
}

// Some(preview) means that the user must confirm the changed set again.
// The version check and DELETE share a single SQLite transaction.
async fn clear_history_in_pool(
    pool: &sqlx::SqlitePool, query: &HistoryQuery, all: bool, expected: &HistoryClearScope,
) -> Result<Option<HistoryClearPreview>, String> {
    let mut tx = pool.begin().await.map_err(|error| error.to_string())?;
    let current = history_clear_preview(&mut tx, query).await?;
    let scope = if all { &current.all } else { &current.matching };
    if scope != expected || scope.count == 0 {
        tx.rollback().await.map_err(|error| error.to_string())?;
        return Ok(Some(current));
    }
    let mut sql = QueryBuilder::<Sqlite>::new("DELETE FROM task_operation_history WHERE 1=1");
    if !all { history_filters(&mut sql, query); }
    let removed = sql.build().execute(&mut *tx).await
        .map_err(|error| format!("未能清理历史记录：{error}"))?;
    if removed.rows_affected() != expected.count {
        tx.rollback().await.map_err(|error| error.to_string())?;
        return Err("实际条数与确认数量不符，已取消删除。".into());
    }
    tx.commit().await.map_err(|error| error.to_string())?;
    Ok(None)
}

#[tauri::command]
pub async fn clear_task_history(
    query: HistoryQuery, all: bool, expected: HistoryClearScope,
) -> Result<Option<HistoryClearPreview>, String> {
    let pool = crate::database::connection::get_pool().await
        .map_err(|error| format!("任务历史数据库不可用：{error}"))?;
    clear_history_in_pool(&pool, &query, all, &expected).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[tokio::test]
    async fn history_clear_review_limits_scope_across_pages_and_rejects_same_count_changes() {
        let dir = tempfile::tempdir().unwrap();
        let db = crate::database::connection::DatabaseConnection::new(&dir.path().join("history.db"), None).await.unwrap();
        let pool = db.pool();
        sqlx::query("WITH RECURSIVE numbers(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM numbers WHERE n<515)
            INSERT INTO task_operation_history (id, name, task_type, status, source_paths, completed_at, updated_at)
            SELECT n, '资料.zip', 'compression', 'completed', CASE WHEN n<515 THEN '[\"A%_B\"]' ELSE '[\"other\"]' END,
                   '2026-12-10T00:00:00Z', 'v1' FROM numbers").execute(pool).await.unwrap();
        let query = HistoryQuery { text: "%_".into(), status: Some("completed".into()), ..Default::default() };
        let mut connection = pool.acquire().await.unwrap();
        let initial = history_clear_preview(&mut connection, &query).await.unwrap();
        drop(connection);
        assert_eq!((initial.matching.count, initial.all.count), (514, 515));
        sqlx::query("UPDATE task_operation_history SET updated_at='v2' WHERE id='514'").execute(pool).await.unwrap();
        let changed = clear_history_in_pool(pool, &query, false, &initial.matching).await.unwrap().unwrap();
        assert_eq!(changed.all.count, 515);
        assert_ne!(changed.matching, initial.matching);
        sqlx::query("UPDATE task_operation_history SET updated_at='v3' WHERE id='515'").execute(pool).await.unwrap();
        assert!(clear_history_in_pool(pool, &query, true, &changed.all).await.unwrap().is_some());
        assert!(clear_history_in_pool(pool, &query, false, &changed.matching).await.unwrap().is_none());
        let remaining: Vec<String> = sqlx::query_scalar("SELECT id FROM task_operation_history").fetch_all(pool).await.unwrap();
        assert_eq!(remaining, ["515"]);
    }

    #[tokio::test]
    async fn history_clear_review_rolls_back_when_one_row_cannot_be_removed() {
        let dir = tempfile::tempdir().unwrap();
        let db = crate::database::connection::DatabaseConnection::new(&dir.path().join("rollback.db"), None).await.unwrap();
        let pool = db.pool();
        sqlx::query("INSERT INTO task_operation_history (id,name,task_type,status,completed_at,updated_at) VALUES
            ('a','a.zip','compression','completed','t','1'), ('b','b.zip','compression','completed','t','2')")
            .execute(pool).await.unwrap();
        let query = HistoryQuery::default();
        let mut connection = pool.acquire().await.unwrap();
        let initial = history_clear_preview(&mut connection, &query).await.unwrap();
        drop(connection);
        sqlx::query("CREATE TRIGGER keep_b BEFORE DELETE ON task_operation_history WHEN old.id='b' BEGIN SELECT RAISE(IGNORE); END")
            .execute(pool).await.unwrap();
        assert!(clear_history_in_pool(pool, &query, true, &initial.all).await.is_err());
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM task_operation_history").fetch_one(pool).await.unwrap();
        assert_eq!(count, 2);
    }

    #[tokio::test]
    async fn recovery1542_precheck_conflict_survives_history_filtering() {
        let dir=tempfile::tempdir().unwrap();let db=crate::database::connection::DatabaseConnection::new(&dir.path().join("precheck.db"),None).await.unwrap();
        let message="[archive-output:Pre-checking:output-conflict] 原目标保留";
        let record=serde_json::from_value(serde_json::json!({"id":"precheck","name":"out.zip","taskType":"compression","workloadKind":"archive","status":"failed","sourcePaths":["D:/source.zip"],"outputPath":"D:/out.zip","completedAt":"2026-10-21T00:00:00Z","durationMs":1,"processedBytes":0,"totalBytes":0,"logs":[],"errorMessage":message,"failure":{"schemaVersion":1,"category":"unknown","stage":"Compressing","evidence":"observed-stage"}})).unwrap();
        save_task_history_to_pool(db.pool(),record).await.unwrap();
        let page=history_query_from_pool(db.pool(),100,None,HistoryQuery{failure_category:Some("output-conflict".into()),..Default::default()}).await.unwrap();
        assert_eq!(page.records.len(),1);let saved=page.records[0].failure.as_ref().unwrap();assert_eq!(saved.stage,"Pre-checking");assert_eq!(saved.evidence,"recorded-marker");assert_eq!(page.records[0].error_message.as_deref(),Some(message));
    }


    #[tokio::test]
    async fn zip_member_failure_is_filterable_at_the_extraction_stage() {
        let dir = tempfile::tempdir().unwrap();
        let db = crate::database::connection::DatabaseConnection::new(&dir.path().join("zip.db"), None).await.unwrap();
        for category in ["damaged", "ambiguous-data"] {
            let message = format!("[archive-extraction:{category}] ZIP 校验失败: Invalid checksum");
            let record = serde_json::from_value(serde_json::json!({
                "id":category, "name":"资料.zip", "taskType":"decompression", "workloadKind":"archive",
                "status":"failed", "sourcePaths":["D:/资料.zip"], "outputPath":"D:/out",
                "completedAt":"2026-10-19T00:00:00Z", "durationMs":1, "processedBytes":0,
                "totalBytes":4096, "logs":[], "errorMessage":message,
                "failure":{"schemaVersion":1,"category":"unknown","stage":"Pre-checking","evidence":"observed-stage"}
            })).unwrap();
            save_task_history_to_pool(db.pool(), record).await.unwrap();
            let page = history_query_from_pool(db.pool(), 100, None, HistoryQuery {
                failure_category: Some(category.into()), ..Default::default()
            }).await.unwrap();
            assert_eq!(page.records.len(), 1);
            assert_eq!(page.records[0].error_message.as_deref(), Some(message.as_str()));
            let saved = page.records[0].failure.as_ref().unwrap();
            assert_eq!(saved.category, category);
            assert_eq!(saved.stage, "Extracting");
            assert_eq!(saved.evidence, "recorded-marker");
        }
    }

    #[tokio::test]
    async fn io1516_categories_survive_persistence_filters_and_observed_stages() {
        let dir = tempfile::tempdir().unwrap();
        let db = crate::database::connection::DatabaseConnection::new(&dir.path().join("io.db"), None).await.unwrap();
        for category in ["disk-full", "target-busy", "permission", "io"] {
            let record = serde_json::from_value(serde_json::json!({
                "id":category, "name":"source.zip", "taskType":"compression", "workloadKind":"archive",
                "status":"failed", "sourcePaths":["D:/source.bin"], "outputPath":"D:/out.zip",
                "completedAt":"2026-10-19T00:00:00Z", "durationMs":1, "processedBytes":1024,
                "totalBytes":4096, "logs":[], "errorMessage":format!("[archive-io:{category}] original filesystem detail"),
                "failure":{"schemaVersion":1,"category":"unknown","stage":"Compressing","evidence":"observed-stage"}
            })).unwrap();
            save_task_history_to_pool(db.pool(), record).await.unwrap();
            let page = history_query_from_pool(db.pool(), 100, None, HistoryQuery {
                failure_category: Some(category.into()), ..Default::default()
            }).await.unwrap();
            assert_eq!(page.records.len(), 1, "{category}");
            let saved = page.records[0].failure.as_ref().unwrap();
            assert_eq!(saved.category, category);
            assert_eq!(saved.stage, "Compressing");
            assert_eq!(saved.evidence, "observed-stage");
        }
    }

    #[tokio::test]
    async fn unsupported_egg_feature_keeps_final_cause_in_history_queries() {
        let dir=tempfile::tempdir().unwrap();
        let db=crate::database::connection::DatabaseConnection::new(&dir.path().join("egg-history.db"),None).await.unwrap();
        let message="[archive-inspection:unsupported] EGG AZO 尚不在本版读取范围，不应反复尝试密码";
        let record=serde_json::from_value(serde_json::json!({"id":"egg-method","name":"azo.egg","taskType":"decompression","workloadKind":"archive","status":"failed","sourcePaths":["D:/azo.egg"],"outputPath":"D:/out","completedAt":"2026-10-18T00:00:00Z","durationMs":1,"processedBytes":0,"totalBytes":0,"logs":[],"errorMessage":message})).unwrap();
        save_task_history_to_pool(db.pool(),record).await.unwrap();
        let page=history_query_from_pool(db.pool(),100,None,HistoryQuery{failure_category:Some("unsupported".into()),..Default::default()}).await.unwrap();
        assert_eq!(page.records.len(),1);assert_eq!(page.records[0].failure.as_ref().unwrap().category,"unsupported");assert_eq!(page.records[0].error_message.as_deref(),Some(message));
    }

    #[tokio::test]
    async fn password_encoding_failure_keeps_its_category_in_history_queries() {
        let dir = tempfile::tempdir().unwrap();
        let db = crate::database::connection::DatabaseConnection::new(&dir.path().join("encoding-history.db"), None).await.unwrap();
        let message = "[archive-inspection:password-encoding] CP932 无法无损表示此密码";
        let record = serde_json::from_value(serde_json::json!({
            "id":"encoding", "name":"old.zip", "taskType":"decompression", "workloadKind":"archive",
            "status":"failed", "sourcePaths":["D:/old.zip"], "outputPath":"D:/out",
            "completedAt":"2026-10-17T00:00:00Z", "durationMs":1, "processedBytes":0,
            "totalBytes":0, "logs":[], "errorMessage":message
        })).unwrap();
        save_task_history_to_pool(db.pool(), record).await.unwrap();
        let page = history_query_from_pool(db.pool(), 100, None, HistoryQuery { failure_category: Some("password-encoding".into()), ..Default::default() }).await.unwrap();
        assert_eq!(page.records.len(), 1);
        assert_eq!(page.records[0].failure.as_ref().unwrap().category, "password-encoding");
        assert_eq!(page.records[0].error_message.as_deref(), Some(message));
    }

    #[tokio::test]
    async fn dictionary_history_filters_include_legacy_unknown_with_explicit_marker() {
        let dir = tempfile::tempdir().unwrap();
        let db = crate::database::connection::DatabaseConnection::new(&dir.path().join("dict.db"), None).await.unwrap();
        for id in ["current", "legacy"] {
            let record = serde_json::from_value(serde_json::json!({
                "id":id, "name":"订单.zip", "taskType":"decompression", "workloadKind":"archive",
                "status":"failed", "sourcePaths":["D:/订单.zip"], "outputPath":"D:/out",
                "completedAt":"2026-12-27T00:00:00Z", "durationMs":1, "processedBytes":0,
                "totalBytes":0, "logs":[], "errorMessage":"[archive-inspection:zstd-dictionary] 请选择字典",
                "executionConfig":{"kind":"archive-extraction","schemaVersion":1,"outputDirectory":"D:/out",
                    "extractToSubfolder":false,"zstdDictionaryRequired":true,"zstdDictionaryPath":"D:/private.dict"}
            })).unwrap();
            save_task_history_to_pool(db.pool(), record).await.unwrap();
        }
        sqlx::query("UPDATE task_operation_history SET failure=json_set(failure,'$.category','unknown') WHERE id='legacy'")
            .execute(db.pool()).await.unwrap();
        for (category, count) in [("zstd-dictionary", 2), ("unknown", 0)] {
            let page = history_query_from_pool(db.pool(), 100, None, HistoryQuery {
                failure_category: Some(category.into()), ..Default::default()
            }).await.unwrap();
            assert_eq!(page.records.len(), count);
            for record in page.records {
                let config = record.execution_config.unwrap();
                assert_eq!(config["zstdDictionaryRequired"], true);
                assert!(config.get("zstdDictionaryPath").is_none());
                if record.id == "current" { assert_eq!(record.failure.unwrap().category, category); }
            }
        }
    }

    #[tokio::test]
    async fn dictionary_history_crosses_650_mixed_records_in_both_directions() {
        let dir = tempfile::tempdir().unwrap();
        let db = crate::database::connection::DatabaseConnection::new(&dir.path().join("mixed.db"), None).await.unwrap();
        let time = "2026-12-27T00:00:00Z";
        let mut expected = Vec::new();
        for i in 0..660 {
            let id = format!("row-{i:04}");
            let kind = i % 6;
            let message = match kind {
                4 => "unknown",
                5 => "[archive-inspection:damaged] 已截断",
                _ => "[archive-inspection:zstd-dictionary] 请选择字典",
            };
            let record = serde_json::from_value(serde_json::json!({
                "id":id, "name":"订单.zip", "taskType":"decompression", "workloadKind":"archive",
                "status":if kind == 3 { "completed" } else { "failed" },
                "sourcePaths":["D:/订单.zip"], "outputPath":"D:/out","completedAt":time,
                "durationMs":1,"processedBytes":0,"totalBytes":0,"logs":[],"errorMessage":message
            })).unwrap();
            save_task_history_to_pool(db.pool(), record).await.unwrap();
            if kind == 1 {
                sqlx::query("UPDATE task_operation_history SET failure=NULL WHERE id=?")
                    .bind(&id).execute(db.pool()).await.unwrap();
            }
            if kind == 2 {
                sqlx::query("UPDATE task_operation_history SET failure=json_set(failure,'$.category','damaged') WHERE id=?")
                    .bind(&id).execute(db.pool()).await.unwrap();
            }
            if kind <= 1 { expected.push(id); }
        }
        let query = HistoryQuery { failure_category: Some("zstd-dictionary".into()), ..Default::default() };
        for newer in [false, true] {
            let mut cursor = None;
            let mut ids = Vec::new();
            loop {
                let mut page = history_query_direction_from_pool(db.pool(), 50, cursor, query.clone(), true, newer).await.unwrap();
                if newer { page.records.reverse(); }
                ids.extend(page.records.into_iter().map(|row| row.id));
                assert!(ids.len() <= expected.len());
                cursor = page.next_cursor;
                if cursor.is_none() { break; }
            }
            if !newer { ids.reverse(); }
            assert_eq!(ids, expected);
        }
    }

    #[tokio::test]
    async fn incomplete_volume_failure_survives_reopen_and_filtering() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("volume-history.db");
        let db = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let message = "[archive-inspection:incomplete] 无法读取完整 ZIP 卷组：Missing ZIP volumes: 资料.zip.002";
        let record = serde_json::from_value(serde_json::json!({
            "id":"missing-volume", "name":"资料.zip.001", "taskType":"decompression", "workloadKind":"archive",
            "status":"failed", "sourcePaths":["D:/资料.zip.001"], "outputPath":"D:/output",
            "completedAt":"2026-10-11T00:00:00Z", "durationMs":1, "processedBytes":0,
            "totalBytes":0, "logs":[], "errorMessage":message
        })).unwrap();
        save_task_history_to_pool(db.pool(), record).await.unwrap();
        db.pool().close().await;
        let reopened = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let query = HistoryQuery { failure_category: Some("incomplete".into()), ..Default::default() };
        let page = history_query_from_pool(reopened.pool(), 100, None, query).await.unwrap();
        assert_eq!(page.records.len(), 1);
        assert_eq!(page.records[0].failure.as_ref().unwrap().category, "incomplete");
        assert_eq!(page.records[0].error_message.as_deref(), Some(message));
    }

    #[tokio::test]
    async fn four_compression_snapshots_survive_database_reopen_without_secrets() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("snapshots.db");
        let db = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let samples = [
            ("archive", serde_json::json!({"schemaVersion":1,"kind":"archive-compression","outputDirectory":"D:/out","passwordRequired":true,"settings":{"format":"zip","level":8,"filename":"照片","splitArchive":false,"splitSize":"100","keepStructure":true,"verifyAfter":true,"createSolidArchive":false,"fastPack":true,"password":"never-save","deleteAfter":true}})),
            ("image", serde_json::json!({"schemaVersion":1,"kind":"image-compression","settings":{"mode":"lossy","quality":80,"resizeMode":"keep","maxWidth":1920,"maxHeight":1080,"outputFormat":"webp","preserveMetadata":false,"outputDirectory":"","conflictPolicy":"rename"}})),
            ("video", serde_json::json!({"schemaVersion":1,"kind":"video-compression","outputDirectory":"D:/视频","settings":{"preset":"balanced","quality":76,"maxWidth":null,"maxHeight":null}})),
            ("pdf", serde_json::json!({"schemaVersion":1,"kind":"pdf-optimization","outputDirectory":"","mode":"compatible-image-optimization","allowLargerOutput":true,"confirmedLossyImageChanges":true})),
        ];
        for (workload, config) in &samples {
            let record = serde_json::from_value(serde_json::json!({
                "id":workload,"name":"source","taskType":"compression","workloadKind":workload,
                "status":"failed","sourcePaths":["D:/source"],"outputPath":"D:/output","completedAt":"2026-10-10T00:00:00Z",
                "durationMs":1,"processedBytes":0,"totalBytes":0,"logs":[],"errorMessage":"原始失败原因",
                "executionConfig":config,
            })).unwrap();
            save_task_history_to_pool(db.pool(), record).await.unwrap();
        }
        db.pool().close().await;
        let reopened = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
        assert_eq!(rows.len(), 4);
        for record in &rows {
            let config = record.execution_config.as_ref().unwrap();
            let original = &samples.iter().find(|(workload, _)| *workload == record.workload_kind).unwrap().1;
            assert_eq!(config, &super::super::history_execution_config::sanitize(original.clone(), "compression", &record.workload_kind).unwrap());
            let encoded = config.to_string();
            assert!(!encoded.contains("never-save"));
            assert!(!encoded.contains("deleteAfter"));
            assert!(!encoded.contains("confirmedLossyImageChanges"));
            assert_eq!(record.error_message.as_deref(), Some("原始失败原因"));
        }
        let mut invalid = rows[0].clone();
        invalid.execution_config = Some(serde_json::json!({"schemaVersion":99,"kind":"future"}));
        assert!(sanitize_record(invalid).unwrap().execution_config.is_none());
        let mut wrong_workload = rows.iter().find(|row| row.workload_kind == "video").unwrap().clone();
        wrong_workload.workload_kind = "archive".into();
        assert!(sanitize_record(wrong_workload).unwrap().execution_config.is_none());
    }

    #[tokio::test]
    async fn summary_defers_logs_without_deleting_them_and_missing_detail_is_explicit() {
        let dir = tempfile::tempdir().unwrap();
        let db = crate::database::connection::DatabaseConnection::new(&dir.path().join("summary.db"), None).await.unwrap();
        let record = serde_json::from_value(serde_json::json!({
            "id": "summary", "name": "资料.zip", "taskType": "decompression", "status": "failed",
            "sourcePaths": ["C:/资料.zip"], "outputPath": "C:/output", "completedAt": "2026-10-10T00:00:00Z",
            "durationMs": 1, "processedBytes": 0, "totalBytes": 0,
            "errorMessage": "文件损坏", "logs": [{"timestamp": "2026-10-10T00:00:00Z", "message": "原始引擎失败详情", "severity": "error"}]
        })).unwrap();
        save_task_history_to_pool(db.pool(), record).await.unwrap();
        let summary = history_query_with_logs_from_pool(db.pool(), 100, None, HistoryQuery::default(), true).await.unwrap();
        assert!(summary.logs_omitted);
        assert!(summary.records[0].logs.is_empty());
        assert_eq!(summary.records[0].error_message.as_deref(), Some("文件损坏"));
        let logs = history_logs_from_pool(db.pool(), "summary").await.unwrap();
        assert_eq!(logs.len(), 2, "failed history also retains the final failure reason");
        assert_eq!(logs[0].message, "原始引擎失败详情");
        assert_eq!(logs[1].message, "最终失败原因：文件损坏");
        let legacy = history_page_from_pool(db.pool(), 100, None).await.unwrap();
        assert!(!legacy.logs_omitted);
        assert_eq!(legacy.records[0].logs.len(), 2);
        assert!(history_logs_from_pool(db.pool(), "missing").await.unwrap_err().contains("不存在"));
    }

    #[tokio::test]
    async fn saving_over_500_records_does_not_delete_earlier_failures() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("retention.db");
        let db = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        for index in 0..505 {
            let record = serde_json::from_value(serde_json::json!({
                "id": format!("record-{index:04}"), "name": "资料.zip", "taskType": "decompression", "status": "failed",
                "sourcePaths": ["C:/资料.zip"], "outputPath": "C:/output", "completedAt": "2026-09-23T00:00:00Z",
                "durationMs": 1, "processedBytes": 0, "totalBytes": 0,
                "errorMessage": "[archive-inspection:damaged] original failure", "logs": []
            })).unwrap();
            save_task_history_to_pool(db.pool(), record).await.unwrap();
        }
        db.pool().close().await;
        let reopened = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM task_operation_history")
            .fetch_one(reopened.pool()).await.unwrap();
        assert_eq!(count.0, 505, "saving a new task must not silently delete old failures");
        let first = history_page_from_pool(reopened.pool(), 100, None).await.unwrap();
        assert_eq!(first.records[0].id, "record-0504");
        assert_eq!(first.records.len(), 100);
        let backward = history_query_direction_from_pool(reopened.pool(), 100, Some(HistoryCursor {
            completed_at: first.records[99].completed_at.clone(), id: first.records[99].id.clone(),
        }), HistoryQuery::default(), true, true).await.unwrap();
        assert_eq!(backward.records.len(), 99);
        assert_eq!(backward.records[0].id, "record-0504");
        assert_eq!(backward.records[98].id, "record-0406");
        assert!(backward.next_cursor.is_none());
        let backward_page = history_query_direction_from_pool(reopened.pool(), 100, Some(HistoryCursor {
            completed_at: first.records[0].completed_at.clone(), id: "record-0000".into(),
        }), HistoryQuery::default(), true, true).await.unwrap();
        assert_eq!(backward_page.records[0].id, "record-0100");
        assert_eq!(backward_page.records[99].id, "record-0001");
        assert_eq!(backward_page.next_cursor.unwrap().id, "record-0100");
        assert_eq!(first.records[0].error_message.as_deref(), Some("[archive-inspection:damaged] original failure"));
        let mut ids: HashSet<String> = first.records.iter().map(|r| r.id.clone()).collect();
        let mut cursor = first.next_cursor;
        while cursor.is_some() {
            let page = history_page_from_pool(reopened.pool(), 100, cursor).await.unwrap();
            for record in page.records { assert!(ids.insert(record.id), "no duplicate across equal timestamps"); }
            cursor = page.next_cursor;
        }
        assert_eq!(ids.len(), 505);
        assert!(ids.contains("record-0000"));

        // New rows ahead of the cursor cannot shift older pages, and deleting
        // the cursor row must not prevent reading the next page.
        let first = history_page_from_pool(reopened.pool(), 100, None).await.unwrap();
        let mut newest = first.records[0].clone();
        newest.id = "zz-new".into();
        save_task_history_to_pool(reopened.pool(), newest).await.unwrap();
        sqlx::query("DELETE FROM task_operation_history WHERE id = ?")
            .bind(&first.next_cursor.as_ref().unwrap().id).execute(reopened.pool()).await.unwrap();
        let second = history_page_from_pool(reopened.pool(), 100, first.next_cursor).await.unwrap();
        assert_eq!(second.records[0].id, "record-0404");
        assert_eq!(second.records[99].id, "record-0305");
        assert_eq!(history_page_from_pool(reopened.pool(), 1, None).await.unwrap().records[0].id, "zz-new");
        assert_eq!(history_page_from_pool(reopened.pool(), 0, None).await.unwrap().records.len(), 1);
        assert_eq!(history_page_from_pool(reopened.pool(), 99999, None).await.unwrap().records.len(), 500);

        // A filename beyond the first five pages is found without loading them.
        // Literal %, _, Unicode and decoded Windows paths remain searchable.
        sqlx::query("UPDATE task_operation_history SET name = '旧照片_100%.zip', failure = NULL, source_paths = ? WHERE id IN ('record-0000', 'record-0001')")
            .bind(serde_json::json!(["D:\\旅行\\旧照片_100%.zip"]).to_string())
            .execute(reopened.pool()).await.unwrap();
        let query = HistoryQuery { text: "旧照片_100%".into(), task_type: Some("decompression".into()),
            status: Some("failed".into()), failure_category: Some("damaged".into()),
            since: Some("2026-09-23T08:00:00+08:00".into()) };
        let first = history_query_from_pool(reopened.pool(), 1, None, query.clone()).await.unwrap();
        assert_eq!(first.records[0].id, "record-0001");
        let next = history_query_from_pool(reopened.pool(), 1, first.next_cursor, query.clone()).await.unwrap();
        assert_eq!(next.records[0].id, "record-0000");
        assert!(next.next_cursor.is_none());
        let path_query = HistoryQuery { text: "D:\\旅行\\".into(), ..query.clone() };
        assert_eq!(history_query_from_pool(reopened.pool(), 100, None, path_query).await.unwrap().records.len(), 2);
        let absent = HistoryQuery { status: Some("completed".into()), ..query };
        assert!(history_query_from_pool(reopened.pool(), 100, None, absent).await.unwrap().records.is_empty());
    }

    #[tokio::test]
    async fn structured_failure_survives_database_reopen_and_terminal_update() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("failure.db");
        let connection = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let mut record: TaskHistoryRecord = serde_json::from_value(serde_json::json!({
            "id": "failure", "name": "test.rar", "taskType": "decompression", "status": "failed",
            "sourcePaths": ["C:/test.rar"], "outputPath": "C:/output", "completedAt": "2026-09-12T00:00:00Z",
            "durationMs": 1, "processedBytes": 0, "totalBytes": 0,
            "errorMessage": "[archive-inspection:timeout] inspection timed out", "logs": [],
            "failure": { "schemaVersion": 1, "category": "damaged", "stage": "Extracting", "evidence": "observed-stage" }
        })).unwrap();
        save_task_history_to_pool(connection.pool(), record.clone()).await.unwrap();
        connection.pool().close().await;
        let reopened = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
        let failure = rows[0].failure.as_ref().unwrap();
        assert_eq!(failure.category, "timeout", "backend marker overrides caller category");
        assert_eq!(failure.stage, "inspection", "inspection overrides stale observed stage");
        assert_eq!(failure.evidence, "recorded-marker");
        record.error_message = Some("output failed".into());
        record.failure.as_mut().unwrap().stage = "Publishing".into();
        save_task_history_to_pool(reopened.pool(), record.clone()).await.unwrap();
        let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
        let failure = rows[0].failure.as_ref().unwrap();
        assert_eq!(failure.category, "unknown");
        assert_eq!(failure.stage, "Publishing");
        assert_eq!(failure.evidence, "observed-stage");
        use crate::services::compression_service::CompressionError;
        for (error, stage) in [
            (CompressionError::SourceChangedDuringPrecheck, "Pre-checking"),
            (CompressionError::SourceChangedDuringExtraction, "Extracting"),
        ] {
            record.error_message = Some(error.to_string());
            save_task_history_to_pool(reopened.pool(), record.clone()).await.unwrap();
            let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
            let failure = rows[0].failure.as_ref().unwrap();
            assert_eq!(failure.category, "source-changed");
            assert_eq!(failure.stage, stage);
            assert_eq!(failure.evidence, "recorded-marker");
        }
        for stage in ["Pre-checking", "Extracting"] {
            for code in ["source-missing", "source-unavailable", "source-invalid"] {
                record.status = "failed".into();
                record.error_message = Some(CompressionError::SourceAccess {
                    stage, code, detail: "original access detail".into(),
                }.to_string());
                save_task_history_to_pool(reopened.pool(), record.clone()).await.unwrap();
                let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
                let failure = rows[0].failure.as_ref().unwrap();
                assert_eq!(failure.category, code);
                assert_eq!(failure.stage, stage);
                assert_eq!(failure.evidence, "recorded-marker");
                assert!(rows[0].error_message.as_ref().unwrap().contains("original access detail"));
            }
        }
        record.error_message = Some(CompressionError::VerificationFailed(anyhow::anyhow!("original verifier detail")).to_string());
        record.status = "failed".into();
        save_task_history_to_pool(reopened.pool(), record.clone()).await.unwrap();
        let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
        let failure = rows[0].failure.as_ref().unwrap();
        assert_eq!(failure.category, "verification-failed");
        assert_eq!(failure.stage, "Verifying");
        assert_eq!(failure.evidence, "recorded-marker");
        assert!(rows[0].error_message.as_ref().unwrap().contains("original verifier detail"));
        for code in ["output-conflict", "publication-failed"] {
            record.status = "failed".into();
            record.error_message = Some(CompressionError::PublicationFailed {
                code, cause: anyhow::anyhow!("publication detail"),
            }.to_string());
            save_task_history_to_pool(reopened.pool(), record.clone()).await.unwrap();
            let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
            let failure = rows[0].failure.as_ref().unwrap();
            assert_eq!(failure.category, code);
            assert_eq!(failure.stage, "Publishing");
            assert_eq!(failure.evidence, "recorded-marker");
        }
        record.status = "failed".into();
        record.error_message = Some(CompressionError::RollbackIncomplete("恢复目录：C:/recovery；原始详情".into()).to_string());
        save_task_history_to_pool(reopened.pool(), record.clone()).await.unwrap();
        let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
        assert_eq!(rows[0].failure.as_ref().unwrap().category, "rollback-incomplete");
        assert_eq!(rows[0].failure.as_ref().unwrap().stage, "Publishing");
        assert!(rows[0].error_message.as_ref().unwrap().contains("C:/recovery"));
        record.status = "completed".into();
        save_task_history_to_pool(reopened.pool(), record).await.unwrap();
        assert!(list_task_history_from_pool(reopened.pool(), None).await.unwrap()[0].failure.is_none());
        reopened.pool().close().await;
    }

    #[tokio::test]
    async fn retry_origin_survives_reopen_without_overwriting_original_and_old_secrets_are_redacted() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("retry.db");
        let connection = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let original: TaskHistoryRecord = serde_json::from_value(serde_json::json!({
            "id":"original-task", "name":"source.zip", "taskType":"decompression", "status":"failed",
            "sourcePaths":["C:/source.zip"], "outputPath":"C:/old-output", "completedAt":"2026-10-10T00:00:00Z",
            "durationMs":10,"processedBytes":0,"totalBytes":100,"errorMessage":"source damaged","logs":[]
        })).unwrap();
        assert!(original.retry_of_task_id.is_none());
        save_task_history_to_pool(connection.pool(), original.clone()).await.unwrap();
        let mut retry = original;
        retry.id = "new-task".into();
        retry.retry_of_task_id = Some("original-task".into());
        retry.status = "completed".into();
        retry.error_message = None;
        retry.output_path = "C:/new-output".into();
        retry.execution_config = Some(serde_json::json!({
            "schemaVersion": 1, "kind": "archive-extraction",
            "outputDirectory": "D:/saved-root", "extractToSubfolder": false,
        }));
        save_task_history_to_pool(connection.pool(), retry.clone()).await.unwrap();
        // Simulate an old on-disk record without rewriting or reading user data.
        sqlx::query("UPDATE task_operation_history SET logs = ? WHERE id = 'original-task'")
            .bind(r#"[{"timestamp":"now","severity":"info","message":"密码验证通过：本次解压使用密码「old-secret」"}]"#)
            .execute(connection.pool()).await.unwrap();
        connection.pool().close().await;
        let reopened = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
        assert_eq!(rows.len(), 2);
        let old = rows.iter().find(|row| row.id == "original-task").unwrap();
        assert_eq!(old.status, "failed");
        assert_eq!(old.output_path, "C:/old-output");
        assert!(old.retry_of_task_id.is_none());
        assert!(old.execution_config.is_none());
        let restored = rows.iter().find(|row| row.id == "new-task").unwrap().execution_config.as_ref().unwrap();
        assert_eq!(restored["outputDirectory"], "D:/saved-root");
        assert_eq!(restored["extractToSubfolder"], false);
        assert!(!old.logs[0].message.contains("old-secret"));
        assert_eq!(rows.iter().find(|row| row.id == "new-task").unwrap().retry_of_task_id.as_deref(), Some("original-task"));
        retry.retry_of_task_id = Some(retry.id.clone());
        assert!(sanitize_record(retry).is_err());
        reopened.pool().close().await;
    }

    #[tokio::test]
    async fn archive_manifest_survives_database_reopen_and_failed_updates_clear_it() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("manifest.db");
        let connection = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let manifest = serde_json::json!({"primaryPath":"C:/a.zip.001","split":true,"totalBytes":30,
            "files":[{"path":"C:/a.zip.001","bytes":20},{"path":"C:/a.zip.002","bytes":10}]});
        let mut record: TaskHistoryRecord = serde_json::from_value(serde_json::json!({
            "id":"manifest", "name":"a.zip", "taskType":"compression", "status":"completed",
            "sourcePaths":["C:/source"], "outputPath":"C:/a.zip.001", "completedAt":"2026-10-11T00:00:00Z",
            "durationMs":10,"processedBytes":100,"totalBytes":100,"logs":[], "archiveOutput":manifest
        })).unwrap();
        save_task_history_to_pool(connection.pool(), record.clone()).await.unwrap();
        connection.pool().close().await;
        let reopened = crate::database::connection::DatabaseConnection::new(&path, None).await.unwrap();
        let rows = list_task_history_from_pool(reopened.pool(), None).await.unwrap();
        assert_eq!(serde_json::to_value(rows[0].archive_output.as_ref().unwrap()).unwrap(), manifest);
        record.status = "failed".into();
        save_task_history_to_pool(reopened.pool(), record).await.unwrap();
        assert!(list_task_history_from_pool(reopened.pool(), None).await.unwrap()[0].archive_output.is_none());
        reopened.pool().close().await;
    }

    #[test]
    fn failed_history_always_ends_with_a_final_reason() {
        let record = TaskHistoryRecord {
                failure: None,
                retry_of_task_id: None,
                execution_config: None,
                archive_output: None,
            id: "failed-task".into(),
            name: "damaged.rar".into(),
            task_type: "decompression".into(),
            workload_kind: "archive".into(),
            metrics: None,
            status: "failed".into(),
            source_paths: vec!["C:/damaged.rar".into()],
            output_path: "C:/output".into(),
            format: Some("rar".into()),
            started_at: None,
            completed_at: Utc::now().to_rfc3339(),
            duration_ms: 10,
            processed_bytes: 0,
            total_bytes: 0,
            error_message: None,
            logs: vec![TaskHistoryLog {
                timestamp: "now".into(),
                message: "正在检测归档".into(),
                severity: "info".into(),
            }],
        };

        let sanitized = sanitize_record(record).expect("failed history should be accepted");
        assert!(sanitized.error_message.as_deref().is_some_and(|reason| {
            reason.contains("未返回具体错误原因")
        }));
        assert!(sanitized.logs.last().is_some_and(|log| {
            log.severity == "error" && log.message.starts_with("最终失败原因：")
        }));
    }

    #[test]
    fn sanitizes_sensitive_logs_and_limits_payload() {
        let record = TaskHistoryRecord {
                failure: None,
                retry_of_task_id: None,
                execution_config: None,
                archive_output: None,
            id: "task-1".into(),
            name: "sample.zip".into(),
            task_type: "compression".into(),
            workload_kind: "archive".into(),
            metrics: Some(TaskHistoryMetricsV1 {
                delivery: None,
                schema_version: 1, input_bytes: 1_200, output_bytes: 600,
                savings_ratio: 99.0, media: None,
            }),
            status: "completed".into(),
            source_paths: vec!["C:/data".into()],
            output_path: "C:/sample.zip".into(),
            format: Some("zip".into()),
            started_at: None,
            completed_at: Utc::now().to_rfc3339(),
            duration_ms: -5,
            processed_bytes: -1,
            total_bytes: 12,
            error_message: None,
            logs: vec![
                TaskHistoryLog { timestamp: "now".into(), message: "开始压缩".into(), severity: "info".into() },
                TaskHistoryLog { timestamp: "now".into(), message: "password: top-secret".into(), severity: "info".into() },
                TaskHistoryLog { timestamp: "now".into(), message: "压缩完成".into(), severity: "success".into() },
            ],
        };

        let sanitized = sanitize_record(record).expect("record should be valid");
        assert_eq!(sanitized.logs.len(), 3);
        assert!(sanitized.logs.iter().all(|log| !log.message.contains("top-secret")));
        assert!(sanitized.logs[1].message.contains("[已隐藏]"));
        assert_eq!(sanitized.duration_ms, 0);
        assert_eq!(sanitized.processed_bytes, 0);
        assert_eq!(sanitized.metrics.unwrap().savings_ratio, 0.5);
    }

    #[test]
    fn preserves_safe_password_workflow_logs() {
        assert_eq!(
            redact_sensitive_text("保险箱候选 [1/2] → 未匹配"),
            "保险箱候选 [1/2] → 未匹配"
        );
        assert_eq!(
            redact_sensitive_text("密码验证通过：本次解压使用密码「open-sesame」"),
            "密码验证通过：本次解压使用密码「 [已隐藏]"
        );
        assert_eq!(
            redact_sensitive_text("解压密码：open-sesame"),
            "解压密码： [已隐藏]"
        );
    }

    #[test]
    fn history_log_sampling_with_one_remaining_slot_keeps_the_first_progress_event() {
        let logs = (0..=MAX_LOGS)
            .map(|index| TaskHistoryLog {
                timestamp: index.to_string(),
                message: "候选 [1/2] → 未匹配".into(),
                severity: if matches!(index, 17 | 117) { "info" } else { "warning" }.into(),
            })
            .collect();
        let retained = retain_auditable_logs(logs);
        assert_eq!(
            retained.into_iter().map(|log| log.timestamp).collect::<Vec<_>>(),
            (0..=MAX_LOGS).filter(|&index| index != 117).map(|index| index.to_string()).collect::<Vec<_>>(),
        );
    }

    #[test]
    fn long_dictionary_history_preserves_milestones_and_samples_candidates() {
        let mut logs = vec![TaskHistoryLog {
            timestamp: "0".into(),
            message: "正在检索密码保险箱...".into(),
            severity: "info".into(),
        }];
        for index in 1..=391 {
            logs.push(TaskHistoryLog {
                timestamp: index.to_string(),
                message: format!("内置字典候选 [{index}/391] · 8 字符 → 未匹配"),
                severity: "info".into(),
            });
            if index == 200 {
                logs.push(TaskHistoryLog {
                    timestamp: "milestone".into(),
                    message: "字典尝试阶段检查点".into(),
                    severity: "warning".into(),
                });
            }
        }
        logs.push(TaskHistoryLog {
            timestamp: "end".into(),
            message: "所有候选均未匹配，等待手动输入".into(),
            severity: "warning".into(),
        });

        let retained = retain_auditable_logs(logs);

        assert_eq!(retained.len(), MAX_LOGS);
        assert_eq!(retained.first().unwrap().message, "正在检索密码保险箱...");
        assert!(retained.iter().any(|log| log.message == "字典尝试阶段检查点"));
        assert_eq!(retained.last().unwrap().message, "所有候选均未匹配，等待手动输入");
        assert!(retained.iter().any(|log| log.message.contains("候选 [1/391]")));
        assert!(retained.iter().any(|log| log.message.contains("候选 [391/391]")));
    }

    #[test]
    fn rejects_non_terminal_status() {
        let record = TaskHistoryRecord {
                failure: None,
                retry_of_task_id: None,
                execution_config: None,
                archive_output: None,
            id: "task-1".into(), name: "task".into(), task_type: "decompression".into(),
            workload_kind: "archive".into(), metrics: None,
            status: "running".into(), source_paths: vec![], output_path: String::new(),
            format: None, started_at: None, completed_at: Utc::now().to_rfc3339(),
            duration_ms: 0, processed_bytes: 0, total_bytes: 0, error_message: None, logs: vec![],
        };
        assert!(sanitize_record(record).is_err());
    }

    #[test]
    fn old_json_defaults_to_archive_without_inventing_metrics() {
        let json = serde_json::json!({
            "id": "legacy-task", "name": "legacy.zip", "taskType": "compression",
            "status": "completed", "sourcePaths": ["C:/source"],
            "outputPath": "C:/legacy.zip", "format": "zip", "startedAt": null,
            "completedAt": Utc::now().to_rfc3339(), "durationMs": 10,
            "processedBytes": 12, "totalBytes": 12, "errorMessage": null, "logs": []
        });
        let record: TaskHistoryRecord = serde_json::from_value(json).unwrap();
        assert_eq!(record.workload_kind, "archive");
        assert!(record.metrics.is_none());
    }

    #[test]
    fn rejects_media_metrics_on_archive_history() {
        let record = TaskHistoryRecord {
                failure: None,
                retry_of_task_id: None,
                execution_config: None,
                archive_output: None,
            id: "task-media".into(), name: "task".into(), task_type: "compression".into(),
            workload_kind: "archive".into(),
            metrics: Some(TaskHistoryMetricsV1 {
                delivery: None,
                schema_version: 1, input_bytes: 12, output_bytes: 8, savings_ratio: 0.0,
                media: Some(MediaMetricsV1 {
                    width: Some(1), height: Some(1), frame_count: None, duration_ms: None,
                    page_count: None, video_codec: None, audio_codec: None,
                    container: Some("png".into()), has_alpha: Some(true),
                    image: None,
                }),
            }),
            status: "completed".into(), source_paths: vec![], output_path: String::new(),
            format: None, started_at: None, completed_at: Utc::now().to_rfc3339(),
            duration_ms: 0, processed_bytes: 0, total_bytes: 0, error_message: None, logs: vec![],
        };
        assert!(sanitize_record(record).is_err());
    }

    #[test]
    fn preserves_verified_video_publication_facts() {
        let json = serde_json::json!({
            "id": "video-task", "name": "movie.mp4", "taskType": "compression",
            "workloadKind": "video", "status": "completed",
            "sourcePaths": ["C:/source.mov"], "outputPath": "C:/movie.compressed.mp4",
            "format": "mp4", "startedAt": null, "completedAt": Utc::now().to_rfc3339(),
            "durationMs": 2000, "processedBytes": 22769, "totalBytes": 22769,
            "errorMessage": null, "logs": [],
            "metrics": {
                "schemaVersion": 1, "inputBytes": 22769, "outputBytes": 12000,
                "savingsRatio": 99,
                "media": {
                    "width": 360, "height": 640, "durationMs": 1000,
                    "videoCodec": "h264", "audioCodec": "aac", "container": "mp4"
                }
            }
        });
        let record: TaskHistoryRecord = serde_json::from_value(json).unwrap();
        let sanitized = sanitize_record(record).unwrap();
        let metrics = sanitized.metrics.unwrap();
        let media = metrics.media.unwrap();

        assert_eq!(metrics.savings_ratio, (22_769_f64 - 12_000_f64) / 22_769_f64);
        assert_eq!(media.duration_ms, Some(1_000));
        assert_eq!(media.video_codec.as_deref(), Some("h264"));
        assert_eq!(media.audio_codec.as_deref(), Some("aac"));
        assert_eq!(media.container.as_deref(), Some("mp4"));
        assert!(media.image.is_none());
    }

    #[test]
    fn preserves_verified_image_input_and_output_facts() {
        let json = serde_json::json!({
            "id": "image-task", "name": "converted.png", "taskType": "compression",
            "workloadKind": "image", "status": "completed",
            "sourcePaths": ["C:/source.jpg"], "outputPath": "C:/converted.png",
            "format": "png", "startedAt": null, "completedAt": Utc::now().to_rfc3339(),
            "durationMs": 20, "processedBytes": 1200, "totalBytes": 1200,
            "errorMessage": null, "logs": [],
            "metrics": {
                "schemaVersion": 1, "inputBytes": 1200, "outputBytes": 700,
                "savingsRatio": 99,
                "media": {
                    "image": {
                        "input": {
                            "format": "JPEG", "encodedWidth": 640, "encodedHeight": 360,
                            "visibleWidth": 360, "visibleHeight": 640, "orientation": 6,
                            "frameCount": 1, "hasAlpha": false
                        },
                        "output": {
                            "format": "png", "encodedWidth": 360, "encodedHeight": 640,
                            "visibleWidth": 360, "visibleHeight": 640, "orientation": 1,
                            "frameCount": 1, "hasAlpha": false
                        }
                    }
                }
            }
        });
        let record: TaskHistoryRecord = serde_json::from_value(json).unwrap();
        let sanitized = sanitize_record(record).expect("verified image facts should persist");
        let metrics = sanitized.metrics.unwrap();
        assert_eq!(metrics.savings_ratio, 500.0 / 1200.0);
        let image = metrics.media.unwrap().image.unwrap();
        assert_eq!(image.input.format, "jpeg");
        assert_eq!(image.input.orientation, 6);
        assert_eq!(image.output.format, "png");
        assert_eq!(
            (image.output.visible_width, image.output.visible_height),
            (360, 640)
        );
    }

    #[test]
    fn rejects_invalid_or_unknown_image_facts() {
        let invalid: Result<ImageFileMetricsV1, _> = serde_json::from_value(serde_json::json!({
            "format": "jpeg", "encodedWidth": 640, "encodedHeight": 360,
            "visibleWidth": 360, "visibleHeight": 640, "orientation": 0,
            "frameCount": 1, "hasAlpha": false
        }));
        let mut invalid = invalid.unwrap();
        assert!(sanitize_image_facts(&mut invalid).is_err());

        let unknown: Result<ImageFileMetricsV1, _> = serde_json::from_value(serde_json::json!({
            "format": "jpeg", "encodedWidth": 640, "encodedHeight": 360,
            "visibleWidth": 360, "visibleHeight": 640, "orientation": 6,
            "frameCount": 1, "hasAlpha": false, "browserWidth": 360
        }));
        assert!(unknown.is_err());
    }

    #[tokio::test]
    async fn real_image_terminal_history_survives_sqlite_close_and_reopen() {
        use crate::services::image_compression_service::{
            compress_single_image, plan_image_destination, ImageCompressionMode,
            ImageCompressionOutcome, ImageCompressionRequest, ImageConflictPolicy,
            ImageDestinationPlan, ImageFileFormat,
        };
        use std::path::Path;
        use std::sync::atomic::AtomicBool;

        let source = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("test-results")
            .join("media-fixture-audit")
            .join("fixtures")
            .join("images")
            .join("transparent.png");
        if !source.exists() {
            eprintln!("fixture is absent; run npm run test:fixtures:media:images");
            return;
        }
        let temp = tempfile::tempdir().unwrap();
        let ImageDestinationPlan::Ready { destination } = plan_image_destination(
            &source,
            Some(temp.path()),
            ImageFileFormat::Png,
            ImageConflictPolicy::Rename,
            &[],
        )
        .unwrap() else {
            panic!("empty output directory must be ready");
        };
        let outcome = compress_single_image(
            &ImageCompressionRequest {
                size_goal: None,
                source: source.clone(),
                destination: destination.clone(),
                mode: ImageCompressionMode::Lossless,
                quality: 82,
                target_format: ImageFileFormat::Png,
                max_dimensions: None,
                preserve_metadata: true,
                only_if_smaller: false,
            },
            &AtomicBool::new(false),
        )
        .unwrap();
        let ImageCompressionOutcome::Published { input, output } = outcome else {
            panic!("real PNG must publish for history verification");
        };
        let image_fact =
            |facts: crate::services::image_compression_service::ImageCompressionFacts| {
                ImageFileMetricsV1 {
                    format: match facts.format {
                        ImageFileFormat::Jpeg => "jpeg",
                        ImageFileFormat::Png => "png",
                        ImageFileFormat::WebP => "webp",
                    }
                    .to_string(),
                    encoded_width: u64::from(facts.encoded_width),
                    encoded_height: u64::from(facts.encoded_height),
                    visible_width: u64::from(facts.visible_width),
                    visible_height: u64::from(facts.visible_height),
                    orientation: facts.orientation,
                    frame_count: u64::from(facts.frame_count),
                    has_alpha: facts.has_alpha,
                }
            };
        let input_bytes = input.encoded_bytes;
        let output_bytes = output.encoded_bytes;
        let savings_ratio = if input_bytes == 0 {
            0.0
        } else {
            ((input_bytes as f64 - output_bytes as f64) / input_bytes as f64).clamp(0.0, 1.0)
        };
        let completed = TaskHistoryRecord {
                failure: None,
                retry_of_task_id: None,
                execution_config: None,
                archive_output: None,
            id: "real-image-completed".into(),
            name: "transparent.png".into(),
            task_type: "compression".into(),
            workload_kind: "image".into(),
            metrics: Some(TaskHistoryMetricsV1 {
                delivery: None,
                schema_version: 1,
                input_bytes,
                output_bytes,
                savings_ratio,
                media: Some(MediaMetricsV1 {
                    width: None,
                    height: None,
                    frame_count: None,
                    duration_ms: None,
                    page_count: None,
                    video_codec: None,
                    audio_codec: None,
                    container: None,
                    has_alpha: None,
                    image: Some(ImageMediaMetricsV1 {
                        input: image_fact(input),
                        output: image_fact(output),
                    }),
                }),
            }),
            status: "completed".into(),
            source_paths: vec![source.to_string_lossy().into_owned()],
            output_path: destination.to_string_lossy().into_owned(),
            format: Some("png".into()),
            started_at: Some("2026-08-28T01:00:00Z".into()),
            completed_at: "2026-08-28T01:00:01Z".into(),
            duration_ms: 1_000,
            processed_bytes: input_bytes as i64,
            total_bytes: input_bytes as i64,
            error_message: None,
            logs: vec![],
        };
        let terminal_without_metrics =
            |id: &str, status: &str, error: Option<&str>, second: u8| TaskHistoryRecord {
                failure: None,
                retry_of_task_id: None,
                execution_config: None,
                archive_output: None,
                id: id.into(),
                name: "photo.webp".into(),
                task_type: "compression".into(),
                workload_kind: "image".into(),
                metrics: None,
                status: status.into(),
                source_paths: vec![source.to_string_lossy().into_owned()],
                output_path: temp
                    .path()
                    .join(format!("{id}.webp"))
                    .to_string_lossy()
                    .into_owned(),
                format: Some("webp".into()),
                started_at: Some("2026-08-28T01:00:00Z".into()),
                completed_at: format!("2026-08-28T01:00:0{second}Z"),
                duration_ms: i64::from(second) * 1_000,
                processed_bytes: 0,
                total_bytes: 0,
                error_message: error.map(str::to_string),
                logs: vec![],
            };

        let database_path = temp.path().join("image-history.db");
        let connection = crate::database::connection::DatabaseConnection::new(&database_path, None)
            .await
            .unwrap();
        save_task_history_to_pool(connection.pool(), completed)
            .await
            .unwrap();
        save_task_history_to_pool(
            connection.pool(),
            terminal_without_metrics("real-image-failed", "failed", Some("真实编码失败"), 2),
        )
        .await
        .unwrap();
        save_task_history_to_pool(
            connection.pool(),
            terminal_without_metrics("real-image-cancelled", "cancelled", None, 3),
        )
        .await
        .unwrap();
        connection.pool().close().await;
        drop(connection);

        let reopened = crate::database::connection::DatabaseConnection::new(&database_path, None)
            .await
            .unwrap();
        let records = list_task_history_from_pool(reopened.pool(), Some(10))
            .await
            .unwrap();
        assert_eq!(
            records
                .iter()
                .map(|record| record.status.as_str())
                .collect::<Vec<_>>(),
            vec!["cancelled", "failed", "completed"]
        );
        let completed = records
            .iter()
            .find(|record| record.id == "real-image-completed")
            .unwrap();
        let metrics = completed.metrics.as_ref().unwrap();
        assert_eq!(
            metrics.input_bytes,
            std::fs::metadata(&source).unwrap().len()
        );
        assert_eq!(
            metrics.output_bytes,
            std::fs::metadata(&destination).unwrap().len()
        );
        assert!((metrics.savings_ratio - savings_ratio).abs() < f64::EPSILON);
        assert_eq!(
            metrics
                .media
                .as_ref()
                .unwrap()
                .image
                .as_ref()
                .unwrap()
                .output
                .format,
            "png"
        );
        assert!(database_path.is_file());
        assert!(std::fs::metadata(database_path).unwrap().len() > 0);
    }
}
