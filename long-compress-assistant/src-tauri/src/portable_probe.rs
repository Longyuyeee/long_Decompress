//! Run a copy of this test binary outside its working directory. No desktop,
//! registration calls, installer, or installed user data are needed.
use long_compress_assistant::{
    database::{config::DatabaseConfig, connection::DatabaseConnection},
    task_queue::{task_event_log::TaskEventLogger, task_persistence::TaskPersistenceManager},
    utils::{
        app_paths::{app_data_dir, preview_cache_dir},
        portable,
    },
};
use std::{env, fs, path::Path, process::Command};

const CHILD: &str = "LONG_PORTABLE_ISOLATED_DB_PROBE";

#[test]
fn portable_reopen() {
    let exe = env::current_exe().unwrap();
    if let Ok(pass) = env::var(CHILD) {
        assert_eq!(exe.file_name().unwrap(), "独立测试.exe");
        let path = exe.parent().unwrap();
        assert_ne!(env::current_dir().unwrap(), path);
        portable::initialize().unwrap();
        let data = path.join("Data");
        assert_eq!(app_data_dir(), data);
        assert_eq!(preview_cache_dir(), data.join("preview-cache"));
        assert_eq!(
            Path::new(&env::var_os("WEBVIEW2_USER_DATA_FOLDER").unwrap()),
            data.join("WebView2")
        );
        assert!(DatabaseConfig::default().path.starts_with(&data));
        assert_eq!(
            TaskEventLogger::default_log_dir().unwrap(),
            data.join("task-events")
        );
        assert_eq!(
            TaskPersistenceManager::default_storage_dir().unwrap(),
            data.join("tasks")
        );
        assert!(super::instance_socket_name_value().starts_with(&super::instance_name()));
        assert!(super::instance_name().starts_with("com.longcompress.portable."));
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap()
            .block_on(async {
                let db = DatabaseConnection::new(&app_data_dir().join("data.db"), None)
                    .await
                    .unwrap();
                if pass == "first" {
                    sqlx::query("CREATE TABLE probe(id TEXT)")
                        .execute(db.pool())
                        .await
                        .unwrap();
                    sqlx::query("INSERT INTO probe VALUES (?)")
                        .bind(super::instance_name())
                        .execute(db.pool())
                        .await
                        .unwrap();
                }
                let id: String = sqlx::query_scalar("SELECT id FROM probe")
                    .fetch_one(db.pool())
                    .await
                    .unwrap();
                assert_eq!(id, super::instance_name());
                db.pool().close().await;
            });
        return;
    }
    let root = tempfile::tempdir().unwrap();
    for name in ["便携 甲", "便携 乙"] {
        let folder = root.path().join(name);
        fs::create_dir(&folder).unwrap();
        let copy = folder.join("独立测试.exe");
        fs::copy(&exe, &copy).unwrap();
        for pass in ["first", "reopen"] {
            let result = Command::new(&copy)
                .args(["--exact", "portable_probe::portable_reopen"])
                .current_dir(root.path())
                .env(CHILD, pass)
                .status()
                .unwrap();
            assert!(result.success());
            assert!(folder.join("Data/data.db").is_file());
            assert!(!root.path().join("Data").exists());
        }
    }
}
