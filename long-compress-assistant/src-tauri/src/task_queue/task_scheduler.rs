use crate::task_queue::task_queue::TaskQueue;
use crate::task_queue::models::{QueueTask, QueueTaskStatus};
use crate::task_queue::task_executor::TaskExecutor;
use std::sync::Arc;
use std::time::Duration;
use tokio::time::sleep;
use serde::{Deserialize, Serialize};
use sysinfo::System;

/// 调度器配置
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchedulerConfig {
    pub max_concurrent_tasks: usize,
    pub check_interval_ms: u64,
    pub resource_check_enabled: bool,
    pub cpu_usage_threshold: f32,
    pub memory_usage_threshold: f32,
}

impl Default for SchedulerConfig {
    fn default() -> Self {
        Self {
            max_concurrent_tasks: 4,
            check_interval_ms: 500,
            resource_check_enabled: true,
            cpu_usage_threshold: 85.0,
            memory_usage_threshold: 90.0,
        }
    }
}

/// 调度器状态
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchedulerStatus {
    pub is_running: bool,
    pub concurrent_tasks: usize,
    pub total_scheduled: usize,
    pub last_check_time: chrono::DateTime<chrono::Utc>,
}

/// 任务调度器
pub struct TaskScheduler {
    queue: Arc<TaskQueue>,
    config: SchedulerConfig,
    status: Arc<tokio::sync::RwLock<SchedulerStatus>>,
    slot_available: Arc<tokio::sync::Notify>,
}

impl TaskScheduler {
    /// 创建新的任务调度器
    pub fn new(queue: Arc<TaskQueue>, config: SchedulerConfig) -> Self {
        Self {
            queue,
            config,
            slot_available: Arc::new(tokio::sync::Notify::new()),
            status: Arc::new(tokio::sync::RwLock::new(SchedulerStatus {
                is_running: false,
                concurrent_tasks: 0,
                total_scheduled: 0,
                last_check_time: chrono::Utc::now(),
            })),
        }
    }

    /// 启动调度器
    pub async fn start(&self, executor: Arc<TaskExecutor>) -> anyhow::Result<()> {
        let mut status = self.status.write().await;
        if status.is_running {
            return Ok(());
        }

        let queue = self.queue.clone();
        let config = self.config.clone();
        let status_clone = self.status.clone();
        let slot_available = self.slot_available.clone();

        tokio::spawn(async move {
            let mut system = System::new();

            loop {
                let task_ref = queue.wait_for_pending().await;
                while status_clone.read().await.concurrent_tasks >= config.max_concurrent_tasks {
                    slot_available.notified().await;
                }

                // CPU usage needs two samples. Never enumerate processes, and
                // start a fresh interval after an idle period.
                if config.resource_check_enabled {
                    system.refresh_cpu_usage();
                }
                sleep(Duration::from_millis(config.check_interval_ms)).await;
                if config.resource_check_enabled {
                    system.refresh_cpu_usage();
                    system.refresh_memory();
                    let cpu = system.global_cpu_info().cpu_usage();
                    let memory = 100.0 * system.used_memory() as f32 / system.total_memory().max(1) as f32;
                    if cpu > config.cpu_usage_threshold || memory > config.memory_usage_threshold {
                        log::debug!("系统资源紧张，跳过本次调度: CPU={cpu:.1}%, MEM={memory:.1}%");
                        continue;
                    }
                }

                {
                    let mut task = task_ref.write().await;
                    if task.status != QueueTaskStatus::Pending {
                        continue; // Cancelled while waiting for resources.
                    }
                    task.status = QueueTaskStatus::Running;
                    log::info!("调度任务: {}", task.id);
                }
                let mut status = status_clone.write().await;
                status.concurrent_tasks += 1;
                status.total_scheduled += 1;
                status.last_check_time = chrono::Utc::now();
                drop(status);
                let executor = executor.clone();
                tokio::spawn(async move {
                    executor.execute_task(task_ref).await;
                });
            }
        });

        status.is_running = true;
        Ok(())
    }

    /// 获取调度器状态
    pub async fn get_scheduler_status(&self) -> SchedulerStatus {
        let status = self.status.read().await;
        status.clone()
    }

    /// 任务完成回调
    pub async fn on_task_completed(&self) {
        let mut status = self.status.write().await;
        if status.concurrent_tasks > 0 {
            status.concurrent_tasks -= 1;
            self.slot_available.notify_one();
        }
    }
}

/// 资源使用情况
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceUsage {
    pub cpu_usage: f32,
    pub memory_usage_mb: f32,
    pub disk_io_mbps: f32,
}

/// 资源感知调度策略
pub struct ResourceAwarePolicy {
    pub cpu_weight: f32,
    pub memory_weight: f32,
    pub io_weight: f32,
    pub min_resource_score: f32,
}

impl Default for ResourceAwarePolicy {
    fn default() -> Self {
        Self {
            cpu_weight: 0.4,
            memory_weight: 0.4,
            io_weight: 0.2,
            min_resource_score: 0.3,
        }
    }
}

impl ResourceAwarePolicy {
    /// 计算任务资源需求评分
    pub fn calculate_task_score(&self, task: &QueueTask, current_usage: &ResourceUsage) -> f32 {
        // 根据任务类型和大小估算资源需求
        let task_size = task.compression_task.total_size as f32;

        // 简化的资源需求估算
        let cpu_demand = if task_size > 100.0 * 1024.0 * 1024.0 { // 大于100MB
            0.8f32
        } else if task_size > 10.0 * 1024.0 * 1024.0 { // 大于10MB
            0.5f32
        } else {
            0.2f32
        };

        let memory_demand = if task_size > 50.0 * 1024.0 * 1024.0 { // 大于50MB
            0.7f32
        } else if task_size > 5.0 * 1024.0 * 1024.0 { // 大于5MB
            0.4f32
        } else {
            0.1f32
        };

        // 考虑当前系统负载
        let cpu_score = 1.0f32 - (current_usage.cpu_usage / 100.0).clamp(0.0, 1.0);
        let memory_score = 1.0f32 - (current_usage.memory_usage_mb / 8192.0).clamp(0.0, 1.0); // 假设8GB内存

        // 综合评分
        let score = (cpu_score * self.cpu_weight + memory_score * self.memory_weight)
            / (cpu_demand + memory_demand).max(0.1);

        score.clamp(0.0, 1.0)
    }

    /// 检查是否应该调度任务
    pub fn should_schedule_task(&self, task: &QueueTask, current_usage: &ResourceUsage) -> bool {
        let score = self.calculate_task_score(task, current_usage);
        score >= self.min_resource_score
    }
}
