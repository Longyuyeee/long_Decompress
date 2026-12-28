#![allow(dead_code, unused_imports, unexpected_cfgs)]

pub mod file_association;
pub mod context_menu;
pub mod global_shortcut;
pub mod notification;
pub mod permission_manager;
pub mod platform_compatibility;

pub mod tray;
pub mod tray_idle;
pub mod window_activity;
pub mod window_memory;

pub use notification::{NOTIFIER, NotificationRequest, NotificationConfig, NotificationHistory, NotificationType};
pub use permission_manager::{PermissionManager, PermissionType, PermissionStatus};
pub use platform_compatibility::{PlatformCompatibilityChecker, SystemIntegrationFeature};

pub use tray::{setup_tray, handle_tray_event};

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum IntegrationType {
    FileAssociation,
    GlobalShortcut,
    SystemTray,
    Notification,
    Permission,
    PlatformCompatibility,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum IntegrationStatus {
    NotInitialized,
    Initializing,
    Initialized,
    Running,
    Stopped,
    NotSupported,
    Error(String),
}
