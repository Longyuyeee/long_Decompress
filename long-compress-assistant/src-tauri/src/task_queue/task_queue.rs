use crate::task_queue::models::{QueueTask, QueueTaskStatus, SharedQueueTask};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{Notify, RwLock};
use anyhow::{Result, anyhow};

pub struct TaskQueue {
    pub tasks: RwLock<HashMap<String, SharedQueueTask>>,
    pub max_size: usize,
    pending: Notify,
}

impl TaskQueue {
    pub fn new(max_size: usize) -> Self {
        Self {
            tasks: RwLock::new(HashMap::new()),
            max_size,
            pending: Notify::new(),
        }
    }

    pub async fn add_task(&self, task: QueueTask) -> Result<()> {
        let mut tasks = self.tasks.write().await;
        if tasks.len() >= self.max_size {
            return Err(anyhow!("队列已满"));
        }
        let id = task.id.clone();
        let pending = task.status == QueueTaskStatus::Pending;
        tasks.insert(id, Arc::new(RwLock::new(task)));
        if pending {
            self.pending.notify_one();
        }
        Ok(())
    }

    pub async fn get_task(&self, task_id: &str) -> Option<SharedQueueTask> {
        let tasks = self.tasks.read().await;
        tasks.get(task_id).cloned()
    }

    pub async fn update_task_status(&self, task_id: &str, status: QueueTaskStatus) -> Result<()> {
        if let Some(task_ref) = self.get_task(task_id).await {
            let mut task = task_ref.write().await;
            task.status = status;
            if task.status == QueueTaskStatus::Pending {
                self.pending.notify_one();
            }
            Ok(())
        } else {
            Err(anyhow!("任务未找到"))
        }
    }

    // One scheduler per queue. notify_one keeps a permit if work arrives
    // between the scan and await. Always rescan for coalesced or stale wakes.
    pub(super) async fn wait_for_pending(&self) -> SharedQueueTask {
        loop {
            if let Some(task) = self.get_next_task().await {
                return task;
            }
            self.pending.notified().await;
        }
    }

    pub async fn get_next_task(&self) -> Option<SharedQueueTask> {
        let tasks = self.tasks.read().await;
        for task_ref in tasks.values() {
            let task = task_ref.read().await;
            if task.status == QueueTaskStatus::Pending {
                return Some(task_ref.clone());
            }
        }
        None
    }

    pub async fn get_all_tasks(&self) -> HashMap<String, SharedQueueTask> {
        let tasks = self.tasks.read().await;
        tasks.clone()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::task_queue::models::{TaskPriority, TaskType};
    use tokio::time::{timeout, Duration};

    fn task() -> QueueTask {
        QueueTask::new(TaskType::Compress, TaskPriority::Medium, Default::default())
    }

    #[tokio::test]
    async fn idle_queue_wakes_on_insert_and_requeue_but_not_on_cancellation() {
        let queue = TaskQueue::new(2);
        let work = task();
        let id = work.id.clone();
        let wait = queue.wait_for_pending();
        tokio::pin!(wait);
        assert!(timeout(Duration::from_millis(10), &mut wait).await.is_err());
        queue.add_task(work).await.unwrap();
        let ready = timeout(Duration::from_secs(1), wait).await.unwrap();
        assert_eq!(ready.read().await.id, id);
        queue.update_task_status(&id, QueueTaskStatus::Cancelled).await.unwrap();
        let wait = queue.wait_for_pending();
        tokio::pin!(wait);
        assert!(timeout(Duration::from_millis(10), &mut wait).await.is_err());
        queue.update_task_status(&id, QueueTaskStatus::Pending).await.unwrap();
        assert!(Arc::ptr_eq(&ready, &timeout(Duration::from_secs(1), wait).await.unwrap()));
    }

    #[tokio::test]
    async fn a_burst_drains_even_when_notifications_coalesce() {
        let queue = TaskQueue::new(3);
        for _ in 0..3 {
            queue.add_task(task()).await.unwrap();
        }
        for _ in 0..3 {
            let ready = timeout(Duration::from_secs(1), queue.wait_for_pending()).await.unwrap();
            ready.write().await.status = QueueTaskStatus::Running;
        }
        assert!(timeout(Duration::from_millis(10), queue.wait_for_pending()).await.is_err());
    }
}
