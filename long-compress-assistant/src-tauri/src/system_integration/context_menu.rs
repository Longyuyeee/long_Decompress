use anyhow::Result;
/// Windows 级联右键菜单集成
/// 使用空 SubCommands 值和内联 shell 子键注册经典级联菜单，
/// 并注册独立高频操作。
#[cfg(target_os = "windows")]
use winreg::enums::*;
#[cfg(target_os = "windows")]
use winreg::RegKey;

#[cfg(target_os = "windows")]
use std::ffi::c_void;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
#[cfg(target_os = "windows")]
use std::process::Command;
#[cfg(target_os = "windows")]
static REGISTRATION_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[cfg(target_os = "windows")]
const SHCNE_ASSOCCHANGED: i32 = 0x0800_0000;
#[cfg(target_os = "windows")]
const SHCNF_IDLIST: u32 = 0;

#[cfg(target_os = "windows")]
#[link(name = "shell32")]
extern "system" {
    fn SHChangeNotify(
        event_id: i32,
        flags: u32,
        item1: *const c_void,
        item2: *const c_void,
    );
}

#[cfg(target_os = "windows")]
const NATIVE_COMMAND_CLSID: &str = "{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4A}";
#[cfg(target_os = "windows")]
const CLASSIC_COMMAND_CLSID: &str = "{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4D}";
#[cfg(target_os = "windows")]
const NATIVE_COMMAND_VERB: &str = "LongDecompressNative";
#[cfg(target_os = "windows")]
const QUICK_EXTRACT_COMMAND_CLSID: &str = "{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4B}";
#[cfg(target_os = "windows")]
const QUICK_EXTRACT_COMMAND_VERB: &str = "LongDecompressNativeQuickExtract";
#[cfg(target_os = "windows")]
const QUICK_PACK_COMMAND_CLSID: &str = "{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4C}";
#[cfg(target_os = "windows")]
const QUICK_PACK_COMMAND_VERB: &str = "LongDecompressNativeQuickPack";
#[cfg(target_os = "windows")]
const LEGACY_QUICK_EXTRACT_VERB: &str = "LongDecompressQuickExtract";
#[cfg(target_os = "windows")]
const LEGACY_QUICK_PACK_VERB: &str = "LongDecompressQuickPack";
#[cfg(target_os = "windows")]
const SHELL_EXTENSION_DLL_PREFIX: &str = "long_compress_shell_extension";
#[cfg(target_os = "windows")]
const CONTEXT_MENU_QUICK_EXTRACT_PACKAGE_NAME: &str =
    "long_compress_context_menu_extract.msix";
#[cfg(target_os = "windows")]
const CONTEXT_MENU_QUICK_PACK_PACKAGE_NAME: &str = "long_compress_context_menu_pack.msix";
#[cfg(target_os = "windows")]
const CONTEXT_MENU_PACKAGE_NAME: &str = "long_compress_context_menu.msix";
#[cfg(target_os = "windows")]
const CONTEXT_MENU_REGISTRATION_SCRIPT: &str = "long_compress_context_menu_registration.ps1";
#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[cfg(target_os = "windows")]
fn context_menu_package_version() -> String {
    let mut components = env!("CARGO_PKG_VERSION").split('.');
    let major = components.next().unwrap_or("0");
    let minor = components.next().unwrap_or("0");
    let patch = components
        .next()
        .unwrap_or("0")
        .split(|character: char| !character.is_ascii_digit())
        .next()
        .unwrap_or("0");
    format!("{major}.{minor}.{patch}.0")
}

const ARCHIVE_EXTENSIONS: &[&str] = &[
    ".alz", ".egg", ".zpaq", ".001", ".z01", ".r00",
    ".zip", ".zipx", ".7z", ".rar", ".wim", ".swm", ".tar", ".ova", ".gz", ".gzip", ".tgz",
    ".tpz", ".bz2", ".bzip2", ".tbz", ".tbz2", ".xz", ".txz", ".zst", ".zstd",
    ".tzst", ".aes", ".lzma", ".lzo", ".lz4", ".br", ".lz", ".tlz", ".jar", ".xpi", ".ipa", ".apk", ".appx", ".iso", ".img",
    ".dmg", ".vhd", ".vhdx", ".qcow", ".qcow2", ".qcow2c", ".vdi", ".vmdk", ".cab",
    ".deb", ".udeb", ".rpm", ".msi", ".msp", ".msm", ".nsis", ".apfs", ".ext", ".ext2",
    ".ext3", ".ext4", ".gpt", ".mbr", ".uefif", ".cramfs", ".fat", ".ntfs", ".hfs",
    ".hfsx", ".ar", ".a", ".arj", ".z", ".udf", ".lzh", ".lha", ".squashfs", ".sfs", ".xar", ".cpio", ".ihex",
];

#[cfg(target_os = "windows")]
struct VerbDef {
    verb: &'static str,
    label: &'static str,
    cli: &'static str,
}

#[cfg(target_os = "windows")]
const COMPRESS_VERBS: &[&str] = &[
    "LongDecompress.compressZip",
    "LongDecompress.compress7z",
    "LongDecompress.compressCustom",
    "LongDecompress.compressEncrypted",
    "LongDecompress.compressSplit",
];
#[cfg(target_os = "windows")]
const GENERAL_FILE_VERBS: &[&str] = &[
    "LongDecompress.compressZip", "LongDecompress.compress7z", "LongDecompress.compressCustom",
    "LongDecompress.compressEncrypted", "LongDecompress.compressSplit", "LongDecompress.checksumCreate",
];

#[cfg(target_os = "windows")]
const ARCHIVE_VERBS: &[&str] = &[
    "LongDecompress.open", "LongDecompress.extractHere", "LongDecompress.extractTo",
    "LongDecompress.extractChoose", "LongDecompress.compressMenu", "LongDecompress.moreArchive",
    "LongDecompress.checksumCreate",
];
#[cfg(target_os = "windows")]
const MORE_ARCHIVE_VERBS: &[&str] = &[
    "LongDecompress.testArchive", "LongDecompress.repairArchive", "LongDecompress.convertArchive",
    "LongDecompress.reconfigureArchive",
];

#[cfg(target_os = "windows")]
const IMAGE_EXTENSIONS: &[&str] = &[".jpg", ".jpeg", ".png", ".webp"];
#[cfg(target_os = "windows")]
const IMAGE_VERBS: &[&str] = &[
    "LongDecompress.imageCompress", "LongDecompress.imageWebp", "LongDecompress.imageResize",
    "LongDecompress.compressMenu",
    "LongDecompress.checksumCreate",
];
#[cfg(target_os = "windows")]
const MANIFEST_VERBS: &[&str] = &["LongDecompress.checksumVerify", "LongDecompress.compressMenu", "LongDecompress.checksumCreate"];
#[cfg(target_os = "windows")]
const BACKGROUND_VERBS: &[&str] = &[
    "LongDecompress.compressZipHere",
    "LongDecompress.compress7zHere",
    "LongDecompress.compressCustomHere",
];

#[cfg(target_os = "windows")]
fn recovery_extensions() -> Vec<String> {
    vec![".rev".into()]
}

#[cfg(target_os = "windows")]
fn archive_menu_extensions() -> Vec<String> {
    let mut extensions = ARCHIVE_EXTENSIONS.iter().map(|s|s.to_string()).collect::<std::collections::BTreeSet<_>>();
    extensions.extend((0..100).map(|n|format!(".r{n:02}")));
    extensions.extend((1..100).map(|n|format!(".z{n:02}")));
    extensions.extend((1..1000).map(|n|format!(".{n:03}")));
    extensions.into_iter().collect()
}

#[cfg(target_os = "windows")]
fn verbs() -> Vec<VerbDef> {
    vec![
        VerbDef { verb: "LongDecompress.compressMenu", label: "压缩打包", cli: "" },
        VerbDef { verb: "LongDecompress.checksumVerify", label: "核对校验清单…", cli: "--checksum-verify \"%1\"" },
        VerbDef { verb: "LongDecompress.checksumCreate", label: "生成校验清单…", cli: "--checksum-create \"%1\"" },
        VerbDef { verb: "LongDecompress.compressEncrypted", label: "加密压缩…", cli: "--compress-encrypted \"%1\"" },
        VerbDef { verb: "LongDecompress.compressSplit", label: "分卷压缩…", cli: "--compress-split \"%1\"" },
        VerbDef { verb: "LongDecompress.imageCompress", label: "压缩图片…", cli: "--image-compress \"%1\"" },
        VerbDef { verb: "LongDecompress.imageWebp", label: "转换为 WebP…", cli: "--image-webp \"%1\"" },
        VerbDef { verb: "LongDecompress.imageResize", label: "缩小图片尺寸…", cli: "--image-resize \"%1\"" },
        VerbDef {
            verb: "LongDecompress.open",
            label: "浏览压缩包内容",
            cli: "--browse-archive \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.quickExtract",
            label: "一键解压（推荐）",
            cli: "--quick-extract \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.extractHere",
            label: "解压到此处",
            cli: "--extract-here \"%1\"",
        },
        VerbDef { verb: "LongDecompress.extractChoose", label: "选择解压文件夹…", cli: "--extract-choose \"%1\"" },
        VerbDef { verb: "LongDecompress.moreArchive", label: "更多操作", cli: "" },
        VerbDef { verb: "LongDecompress.repackArchiveFiles", label: "将压缩包作为文件重新打包…", cli: "--compress-custom \"%1\"" },
        VerbDef {
            verb: "LongDecompress.extractTo",
            label: "解压到同名文件夹",
            cli: "--extract-to \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.repairArchive",
            label: "检查与尝试修复...",
            cli: "--repair-archive \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.testArchive",
            label: "测试压缩包完整性",
            cli: "--test-archive \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.convertArchive",
            label: "转换压缩包格式...",
            cli: "--convert-archive \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.reconfigureArchive",
            label: "修改密码 / 调整分卷...",
            cli: "--reconfigure-archive \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.compressZip",
            label: "压缩为 ZIP",
            cli: "--compress-zip \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.compress7z",
            label: "压缩为 7Z",
            cli: "--compress-7z \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.compressCustom",
            label: "添加到压缩包…",
            cli: "--compress-custom \"%1\"",
        },
        VerbDef {
            verb: "LongDecompress.compressZipHere",
            label: "将当前文件夹压缩为 ZIP",
            cli: "--compress-zip \"%V\"",
        },
        VerbDef {
            verb: "LongDecompress.compress7zHere",
            label: "将当前文件夹压缩为 7Z",
            cli: "--compress-7z \"%V\"",
        },
        VerbDef {
            verb: "LongDecompress.compressCustomHere",
            label: "压缩当前文件夹...",
            cli: "--compress-custom \"%V\"",
        },
    ]
}

#[cfg(target_os = "windows")]
fn checksum_menu_entries(root: &str) -> Vec<(String, &'static str, &'static str)> {
    let mut entries = vec![(format!(r"{}\*\shell\LongDecompressChecksumCreate", root),
        "Long解压：生成校验清单…", "--checksum-create \"%1\"")];
    for extension in [".sfv", ".md5", ".sha256"] {
        entries.push((format!(r"{}\SystemFileAssociations\{}\shell\LongDecompressChecksumVerify", root, extension),
            "Long解压：核对校验清单…", "--checksum-verify \"%1\""));
    }
    entries
}

#[cfg(target_os = "windows")]
fn register_checksum_menu(hkcu: &RegKey, root: &str, app_path: &str) -> Result<()> {
    for (path, label, cli) in checksum_menu_entries(root) {
        reg_direct_shell_entry(hkcu, &path, label, cli, app_path)?;
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn checksum_menu_is_current(hkcu: &RegKey, root: &str, app_path: &str) -> bool {
    checksum_menu_entries(root).iter().all(|(path, _, cli)| legacy_direct_entry_is_current(hkcu, path, cli, app_path))
}

/// 在 Windows 注册表中添加全部级联右键菜单
#[cfg(target_os = "windows")]
pub fn register_context_menu(app_path: &str) -> Result<()> {
    let _guard = REGISTRATION_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    register_context_menu_unlocked(app_path)
}

#[cfg(target_os = "windows")]
fn register_context_menu_unlocked(app_path: &str) -> Result<()> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);

    // Windows 11 uses a dynamic IExplorerCommand menu. Registering the legacy
    // CommandStore cascade at the same time makes Explorer merge two menu
    // providers and can produce duplicated or malformed "Show more options"
    // entries. Always clean both implementations first, then install exactly
    // one implementation for the current Windows version.
    unregister_legacy_menu(&hkcu)?;
    unregister_native_menu(&hkcu)?;

    if is_windows_11_or_newer() {
        let native_result = (|| -> Result<bool> {
            if !register_sparse_identity_package(app_path)? {
                return Ok(false);
            }
            register_native_menu(&hkcu, app_path)?;
            {
                let clsid_path = format!(r"Software\Classes\CLSID\{}", NATIVE_COMMAND_CLSID);
                let clsid_key = hkcu.open_subkey_with_flags(clsid_path, KEY_SET_VALUE)?;
                clsid_key.set_value("SparsePackageRegistered", &1u32)?;
                clsid_key.set_value("MenuSchemaVersion", &2u32)?;
            }
            Ok(true)
        })();
        match native_result {
            Ok(true) => {}
            Ok(false) => {
                unregister_native_menu(&hkcu)?;
                register_classic_command_menu(&hkcu, app_path)?;
            }
            Err(error) => {
                // Public unsigned builds cannot deploy the Windows 11 sparse
                // identity package. Remove every partial native registration
                // before falling back to the classic "Show more options" menu.
                log::warn!("Windows 11 primary context-menu registration failed: {error}");
                if let Err(cleanup_error) = unregister_sparse_identity_package() {
                    log::warn!(
                        "Windows 11 identity-package cleanup after fallback failed: {cleanup_error}"
                    );
                }
                unregister_native_menu(&hkcu)?;
                register_classic_command_menu(&hkcu, app_path)?;
            }
        }
    } else {
        register_classic_command_menu(&hkcu, app_path)?;
    }

    notify_shell_associations_changed();
    if !context_menu_is_current(&hkcu, app_path) {
        anyhow::bail!("Windows context menu registration is incomplete");
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn notify_shell_associations_changed() {
    // SAFETY: SHCNE_ASSOCCHANGED with SHCNF_IDLIST requires both item pointers
    // to be null. The call only invalidates Explorer's association cache.
    unsafe {
        SHChangeNotify(
            SHCNE_ASSOCCHANGED,
            SHCNF_IDLIST,
            std::ptr::null(),
            std::ptr::null(),
        );
    }
}

#[cfg(target_os = "windows")]
fn is_windows_11_or_newer() -> bool {
    RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion")
        .and_then(|key| key.get_value::<String, _>("CurrentBuildNumber"))
        .ok()
        .and_then(|build| build.parse::<u32>().ok())
        .is_some_and(|build| build >= 22_000)
}

#[cfg(target_os = "windows")]
fn shell_extension_path(app_path: &str) -> std::path::PathBuf {
    let version = env!("CARGO_PKG_VERSION")
        .replace(|character: char| !character.is_ascii_alphanumeric(), "_");
    let dll_name = format!("{}_{}.dll", SHELL_EXTENSION_DLL_PREFIX, version);
    let executable = std::path::Path::new(app_path);
    let installed = executable
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("resources")
        .join(&dll_name);
    if installed.exists() {
        installed
    } else {
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join(dll_name)
    }
}

#[cfg(target_os = "windows")]
fn register_native_menu(hkcu: &RegKey, app_path: &str) -> Result<()> {
    register_command_menu(hkcu, app_path, false)
}

#[cfg(target_os = "windows")]
fn register_classic_command_menu(hkcu: &RegKey, app_path: &str) -> Result<()> {
    register_command_menu(hkcu, app_path, true)
}

#[cfg(target_os = "windows")]
fn register_command_menu(hkcu: &RegKey, app_path: &str, classic: bool) -> Result<()> {
    let dll_path = shell_extension_path(app_path);
    if !dll_path.is_file() {
        anyhow::bail!(
            "Windows shell extension is missing: {}",
            dll_path.display()
        );
    }

    for (clsid, label) in [
        (NATIVE_COMMAND_CLSID, "Long解压 Windows 11 原生菜单"),
        (CLASSIC_COMMAND_CLSID, "Long解压分类菜单"),
        (QUICK_EXTRACT_COMMAND_CLSID, "Long解压一键解压"),
        (QUICK_PACK_COMMAND_CLSID, "Long解压一键打包"),
    ] {
        let clsid_path = format!(r"Software\Classes\CLSID\{}", clsid);
        let (clsid_key, _) = hkcu.create_subkey(&clsid_path)?;
        clsid_key.set_value("", &label)?;
        // Every class can be activated independently. Keeping the application
        // path on each registration also makes repair/migration self-contained.
        clsid_key.set_value("ApplicationPath", &app_path)?;
        let (server_key, _) = hkcu.create_subkey(format!(r"{}\InprocServer32", clsid_path))?;
        server_key.set_value("", &dll_path.to_string_lossy().as_ref())?;
        server_key.set_value("ThreadingModel", &"Apartment")?;
    }

    for class in ["*", "Directory"] {
        let verb_path = format!(
            r"Software\Classes\{}\shell\{}",
            class, NATIVE_COMMAND_VERB
        );
        let (verb_key, _) = hkcu.create_subkey(&verb_path)?;
        verb_key.set_value("MUIVerb", &"Long解压")?;
        verb_key.set_value("Icon", &format!(r#""{}""#, app_path))?;
        verb_key.set_value("ExplorerCommandHandler", &if classic { CLASSIC_COMMAND_CLSID } else { NATIVE_COMMAND_CLSID })?;
        verb_key.set_value("MultiSelectModel", &"Player")?;
    }

    register_native_verb(
        hkcu,
        "*",
        QUICK_EXTRACT_COMMAND_VERB,
        "一键解压到同名文件夹",
        QUICK_EXTRACT_COMMAND_CLSID,
        app_path,
    )?;
    for class in ["*", "Directory"] {
        register_native_verb(
            hkcu,
            class,
            QUICK_PACK_COMMAND_VERB,
            "一键打包为 ZIP",
            QUICK_PACK_COMMAND_CLSID,
            app_path,
        )?;
    }
    let root = hkcu.open_subkey_with_flags(format!(r"Software\Classes\CLSID\{}", NATIVE_COMMAND_CLSID), KEY_SET_VALUE)?;
    root.set_value("MenuProvider", &if classic { "classic" } else { "native" })?;
    reg_shell_entry(hkcu, r"Software\Classes\directory\Background\shell\LongDecompress", &verbs(), BACKGROUND_VERBS, app_path)?;
    Ok(())
}

#[cfg(target_os = "windows")]
fn context_menu_resource_path(app_path: &str, file_name: &str) -> std::path::PathBuf {
    let executable = std::path::Path::new(app_path);
    let installed = executable
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("resources")
        .join(file_name);
    if installed.exists() {
        installed
    } else {
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join(file_name)
    }
}

#[cfg(target_os = "windows")]
fn invoke_sparse_package_script(action: &str, app_path: Option<&str>) -> Result<bool> {
    let lookup_path = app_path
        .map(std::borrow::ToOwned::to_owned)
        .or_else(|| std::env::current_exe().ok().map(|path| path.to_string_lossy().into_owned()))
        .unwrap_or_default();
    let script = context_menu_resource_path(&lookup_path, CONTEXT_MENU_REGISTRATION_SCRIPT);
    if !script.is_file() {
        return Ok(false);
    }

    let mut command = Command::new("powershell.exe");
    command.args([
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-WindowStyle",
        "Hidden",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
    ]);
    command.arg(&script).args(["-Action", action]);
    if action == "Install" {
        let Some(app_path) = app_path else {
            anyhow::bail!("Application path is required to register the identity package");
        };
        let quick_extract_package =
            context_menu_resource_path(app_path, CONTEXT_MENU_QUICK_EXTRACT_PACKAGE_NAME);
        let quick_pack_package =
            context_menu_resource_path(app_path, CONTEXT_MENU_QUICK_PACK_PACKAGE_NAME);
        let menu_package = context_menu_resource_path(app_path, CONTEXT_MENU_PACKAGE_NAME);
        if !quick_extract_package.is_file() || !quick_pack_package.is_file() || !menu_package.is_file() {
            return Ok(false);
        }
        let external_location = std::path::Path::new(app_path)
            .parent()
            .unwrap_or_else(|| std::path::Path::new("."));
        command
            .arg("-MenuPackagePath")
            .arg(menu_package)
            .arg("-QuickExtractPackagePath")
            .arg(quick_extract_package)
            .arg("-QuickPackPackagePath")
            .arg(quick_pack_package)
            .arg("-ExternalLocation")
            .arg(external_location)
            .arg("-PackageVersion")
            .arg(context_menu_package_version());
    }
    let status = command.creation_flags(CREATE_NO_WINDOW).status()?;
    if !status.success() {
        anyhow::bail!("identity package script exited with status {status}");
    }
    Ok(true)
}

#[cfg(target_os = "windows")]
fn register_sparse_identity_package(app_path: &str) -> Result<bool> {
    invoke_sparse_package_script("Install", Some(app_path))
}

#[cfg(target_os = "windows")]
fn unregister_sparse_identity_package() -> Result<bool> {
    invoke_sparse_package_script("Uninstall", None)
}

#[cfg(target_os = "windows")]
fn register_native_verb(
    hkcu: &RegKey,
    class: &str,
    verb: &str,
    label: &str,
    clsid: &str,
    app_path: &str,
) -> Result<()> {
    let verb_path = format!(r"Software\Classes\{}\shell\{}", class, verb);
    let (verb_key, _) = hkcu.create_subkey(verb_path)?;
    verb_key.set_value("MUIVerb", &label)?;
    verb_key.set_value("Icon", &format!(r#""{}""#, app_path))?;
    verb_key.set_value("ExplorerCommandHandler", &clsid)?;
    verb_key.set_value("MultiSelectModel", &"Player")?;
    Ok(())
}

#[cfg(target_os = "windows")]
fn unregister_native_menu(hkcu: &RegKey) -> Result<()> {
    delete_tree_if_present(hkcu, &format!(r"Software\Classes\CLSID\{}", CLASSIC_COMMAND_CLSID))?;
    // Remove the first native-menu prototype during migration.
    delete_tree_if_present(
        hkcu,
        r"Software\Classes\*\shell\LongDecompressQuickExtract",
    )?;
    for class in ["*", "Directory"] {
        delete_tree_if_present(
            hkcu,
            &format!(r"Software\Classes\{}\shell\{}", class, NATIVE_COMMAND_VERB),
        )?;
        delete_tree_if_present(
            hkcu,
            &format!(r"Software\Classes\{}\shell\{}", class, QUICK_PACK_COMMAND_VERB),
        )?;
    }
    delete_tree_if_present(
        hkcu,
        &format!(r"Software\Classes\*\shell\{}", QUICK_EXTRACT_COMMAND_VERB),
    )?;
    for clsid in [
        NATIVE_COMMAND_CLSID,
        QUICK_EXTRACT_COMMAND_CLSID,
        QUICK_PACK_COMMAND_CLSID,
    ] {
        delete_tree_if_present(
            hkcu,
            &format!(r"Software\Classes\CLSID\{}", clsid),
        )?;
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn unregister_legacy_menu(hkcu: &RegKey) -> Result<()> {
    for (path, _, _) in checksum_menu_entries(r"Software\Classes") { delete_tree_if_present(hkcu, &path)?; }
    for extension in IMAGE_EXTENSIONS {
        delete_tree_if_present(hkcu, &format!(r"Software\Classes\SystemFileAssociations\{}\shell\LongDecompress", extension))?;
    }
    for extension in [".sfv", ".md5", ".sha256"] {
        delete_tree_if_present(hkcu, &format!(r"Software\Classes\SystemFileAssociations\{}\shell\LongDecompress", extension))?;
    }
    for extension in recovery_extensions() {
        delete_tree_if_present(hkcu, &format!(r"Software\Classes\SystemFileAssociations\{}\shell\LongDecompress", extension))?;
    }
    let store_base = r"Software\Microsoft\Windows\CurrentVersion\Explorer\CommandStore\shell";
    for verb in verbs() {
        delete_tree_if_present(hkcu, &format!("{}\\{}", store_base, verb.verb))?;
    }
    for entry in [
        r"Software\Classes\*\shell\LongDecompress",
        r"Software\Classes\*\shell\LongDecompressQuickExtract",
        r"Software\Classes\*\shell\LongDecompressQuickPack",
        r"Software\Classes\directory\shell\LongDecompress",
        r"Software\Classes\directory\shell\LongDecompressQuickPack",
        r"Software\Classes\directory\Background\shell\LongDecompress",
        r"Software\Classes\directory\Background\shell\LongDecompressQuickPack",
    ] {
        delete_tree_if_present(hkcu, entry)?;
    }
    for extension in archive_menu_extensions() {
        delete_tree_if_present(
            hkcu,
            &format!(
                r"Software\Classes\SystemFileAssociations\{}\shell\LongDecompress",
                extension
            ),
        )?;
        delete_tree_if_present(
            hkcu,
            &format!(
                r"Software\Classes\SystemFileAssociations\{}\shell\{}",
                extension, LEGACY_QUICK_EXTRACT_VERB
            ),
        )?;
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn reg_shell_entry(
    hkcu: &RegKey,
    path: &str,
    all_verbs: &[VerbDef],
    selected_verbs: &[&str],
    app_path: &str,
) -> Result<()> {
    let (key, _) = hkcu.create_subkey(path)?;
    key.set_value("MUIVerb", &menu_title(path, selected_verbs))?;
    key.set_value("Icon", &format!(r#""{}""#, app_path))?;
    key.set_value("MultiSelectModel", &"Document")?;
    key.set_value("SubCommands", &"")?;
    key.set_value("Position", &"Top")?;

    let submenu_path = format!(r"{}\shell", path);
    for (index, verb_name) in selected_verbs.iter().enumerate() {
        let verb = all_verbs
            .iter()
            .find(|candidate| candidate.verb == *verb_name)
            .ok_or_else(|| anyhow::anyhow!("unknown Explorer context-menu verb: {verb_name}"))?;
        // Prefixes make Explorer's registry enumeration deterministic while
        // the stable verb name remains available for diagnostics.
        let verb_path = format!(r"{}\{:02}.{}", submenu_path, index + 1, verb.verb);
        if let Some(children) = submenu_verbs(verb.verb) {
            reg_shell_entry(hkcu, &verb_path, all_verbs, children, app_path)?;
            continue;
        }
        let (verb_key, _) = hkcu.create_subkey(&verb_path)?;
        verb_key.set_value("MUIVerb", &verb.label)?;
        verb_key.set_value("Icon", &format!(r#""{}""#, app_path))?;
        verb_key.set_value("MultiSelectModel", &"Document")?;

        let (command_key, _) = hkcu.create_subkey(format!(r"{}\command", verb_path))?;
        command_key.set_value("", &format!(r#""{}" {}"#, app_path, verb.cli))?;
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn submenu_verbs(verb: &str) -> Option<&'static [&'static str]> {
    match verb {
        "LongDecompress.moreArchive" => Some(MORE_ARCHIVE_VERBS),
        "LongDecompress.compressMenu" => Some(COMPRESS_VERBS),
        _ => None,
    }
}

#[cfg(target_os = "windows")]
fn menu_title(path: &str, selected: &[&str]) -> &'static str {
    if selected == MORE_ARCHIVE_VERBS { "更多操作" }
    else if path.ends_with("LongDecompress.compressMenu") { "压缩打包" }
    else { "Long解压" }
}

#[cfg(target_os = "windows")]
fn reg_direct_shell_entry(
    hkcu: &RegKey,
    path: &str,
    label: &str,
    cli: &str,
    app_path: &str,
) -> Result<()> {
    let (key, _) = hkcu.create_subkey(path)?;
    key.set_value("MUIVerb", &label)?;
    key.set_value("Icon", &format!(r#""{}""#, app_path))?;
    key.set_value("MultiSelectModel", &"Document")?;
    key.set_value("Position", &"Top")?;
    let (command_key, _) = hkcu.create_subkey(format!(r"{}\command", path))?;
    command_key.set_value("", &format!(r#""{}" {}"#, app_path, cli))?;
    Ok(())
}

#[cfg(target_os = "windows")]
pub fn refresh_context_menu_if_present(app_path: &str) -> Result<bool> {
    let _guard = REGISTRATION_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let legacy_present = hkcu
        .open_subkey(r"Software\Classes\*\shell\LongDecompress")
        .is_ok();
    let native_present = hkcu
        .open_subkey(format!(
            r"Software\Classes\*\shell\{}",
            NATIVE_COMMAND_VERB
        ))
        .is_ok();
    let classic_class_present = hkcu.open_subkey(format!(r"Software\Classes\CLSID\{}", CLASSIC_COMMAND_CLSID)).is_ok();
    if !legacy_present && !native_present && !classic_class_present {
        return Ok(false);
    }
    // Startup retries only repair stale registration. Deleting a current menu
    // again races the frontend's settings synchronization and Explorer queries.
    if !context_menu_is_current(&hkcu, app_path) {
        register_context_menu_unlocked(app_path)?;
    }
    Ok(true)
}

/// 从 Windows 注册表中移除所有右键菜单
#[cfg(target_os = "windows")]
pub fn unregister_context_menu() -> Result<()> {
    let _guard = REGISTRATION_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if is_windows_11_or_newer() {
        unregister_sparse_identity_package()?;
    }
    unregister_legacy_menu(&hkcu)?;
    unregister_native_menu(&hkcu)?;
    notify_shell_associations_changed();
    Ok(())
}

#[cfg(target_os = "windows")]
fn delete_tree_if_present(hkcu: &RegKey, path: &str) -> Result<()> {
    match hkcu.delete_subkey_all(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

#[cfg(target_os = "windows")]
fn native_package_registration_is_current(
    signed_packages_present: bool,
    sparse_package_registered: bool,
) -> bool {
    signed_packages_present && sparse_package_registered
}

#[cfg(target_os = "windows")]
fn legacy_shell_entry_is_current(
    hkcu: &RegKey,
    path: &str,
    all_verbs: &[VerbDef],
    selected_verbs: &[&str],
    app_path: &str,
) -> bool {
    let Ok(root) = hkcu.open_subkey(path) else {
        return false;
    };
    if root
        .get_value::<String, _>("MUIVerb")
        .map(|label| label != menu_title(path, selected_verbs))
        .unwrap_or(true)
        || root
            .get_value::<String, _>("Position")
            .map(|position| !position.eq_ignore_ascii_case("Top"))
            .unwrap_or(true)
        || root
            .get_value::<String, _>("SubCommands")
            .map(|value| !value.is_empty())
            .unwrap_or(true)
    {
        return false;
    }

    if hkcu.open_subkey(format!(r"{}\shell", path))
        .map(|shell| shell.enum_keys().filter_map(Result::ok).count() != selected_verbs.len())
        .unwrap_or(true) { return false; }

    selected_verbs.iter().enumerate().all(|(index, verb_name)| {
        let Some(verb) = all_verbs
            .iter()
            .find(|candidate| candidate.verb == *verb_name)
        else {
            return false;
        };
        if let Some(children) = submenu_verbs(verb.verb) {
            return legacy_shell_entry_is_current(hkcu, &format!(r"{}\shell\{:02}.{}", path, index+1, verb.verb), all_verbs, children, app_path);
        }
        let command_path = format!(
            r"{}\shell\{:02}.{}\command",
            path,
            index + 1,
            verb.verb
        );
        let expected_command = format!(r#""{}" {}"#, app_path, verb.cli);
        hkcu.open_subkey(command_path)
            .and_then(|key| key.get_value::<String, _>(""))
            .map(|command| command.eq_ignore_ascii_case(&expected_command))
            .unwrap_or(false)
    })
}

#[cfg(target_os = "windows")]
fn legacy_direct_entry_is_current(hkcu: &RegKey, path: &str, cli: &str, app_path: &str) -> bool {
    let expected_command = format!(r#""{}" {}"#, app_path, cli);
    hkcu.open_subkey(path)
        .and_then(|key| key.get_value::<String, _>("Position"))
        .map(|position| position.eq_ignore_ascii_case("Top"))
        .unwrap_or(false)
        && hkcu
            .open_subkey(format!(r"{}\command", path))
            .and_then(|key| key.get_value::<String, _>(""))
            .map(|command| command.eq_ignore_ascii_case(&expected_command))
            .unwrap_or(false)
}

#[cfg(target_os = "windows")]
pub fn is_context_menu_registered() -> bool {
    let _guard = REGISTRATION_LOCK.lock().unwrap_or_else(|error| error.into_inner());
    let Ok(exe_path) = std::env::current_exe() else { return false };
    context_menu_is_current(&RegKey::predef(HKEY_CURRENT_USER), &exe_path.to_string_lossy())
}

#[cfg(target_os = "windows")]
fn context_menu_is_current(hkcu: &RegKey, exe_string: &str) -> bool {

    {
        let clsid_path = format!(r"Software\Classes\CLSID\{}", NATIVE_COMMAND_CLSID);
        let classic = hkcu.open_subkey(&clsid_path).and_then(|key| key.get_value::<String,_>("MenuProvider")).is_ok_and(|provider| provider == "classic");
        let expected_dll = shell_extension_path(&exe_string).to_string_lossy().into_owned();
        if !std::path::Path::new(&expected_dll).is_file() { return false; }
        let root_registered = hkcu
            .open_subkey(&clsid_path)
            .and_then(|key| key.get_value::<String, _>("ApplicationPath"))
            .map(|path| path.eq_ignore_ascii_case(&exe_string))
            .unwrap_or(false)
            && hkcu
                .open_subkey(format!(r"{}\InprocServer32", clsid_path))
                .and_then(|key| key.get_value::<String, _>(""))
                .map(|path| path.eq_ignore_ascii_case(&expected_dll))
                .unwrap_or(false)
            && ["*", "Directory"].iter().all(|class| {
                hkcu.open_subkey(format!(
                    r"Software\Classes\{}\shell\{}",
                    class, NATIVE_COMMAND_VERB
                ))
                .and_then(|key| key.get_value::<String, _>("ExplorerCommandHandler"))
                .map(|handler| handler == if classic { CLASSIC_COMMAND_CLSID } else { NATIVE_COMMAND_CLSID })
                .unwrap_or(false)
            });
        let quick_extract_registered = hkcu
            .open_subkey(format!(
                r"Software\Classes\*\shell\{}",
                QUICK_EXTRACT_COMMAND_VERB
            ))
            .and_then(|key| key.get_value::<String, _>("ExplorerCommandHandler"))
            .map(|handler| handler == QUICK_EXTRACT_COMMAND_CLSID)
            .unwrap_or(false);
        let quick_pack_registered = ["*", "Directory"].iter().all(|class| {
            hkcu.open_subkey(format!(
                r"Software\Classes\{}\shell\{}",
                class, QUICK_PACK_COMMAND_VERB
            ))
            .and_then(|key| key.get_value::<String, _>("ExplorerCommandHandler"))
            .map(|handler| handler == QUICK_PACK_COMMAND_CLSID)
            .unwrap_or(false)
        });
        let signed_packages_present = [
            CONTEXT_MENU_PACKAGE_NAME,
            CONTEXT_MENU_QUICK_EXTRACT_PACKAGE_NAME,
            CONTEXT_MENU_QUICK_PACK_PACKAGE_NAME,
        ]
        .iter()
        .all(|name| context_menu_resource_path(&exe_string, name).is_file());
        let sparse_package_registered = hkcu
            .open_subkey(&clsid_path)
            .and_then(|key| key.get_value::<u32, _>("SparsePackageRegistered"))
            .map(|registered| registered == 1)
            .unwrap_or(false);
        let full_menu_registered = hkcu.open_subkey(&clsid_path)
            .and_then(|key| key.get_value::<u32,_>("MenuSchemaVersion"))
            .map(|version| version == 2).unwrap_or(false);
        let package_registration_is_current = native_package_registration_is_current(
            signed_packages_present,
            sparse_package_registered,
        );
        if root_registered
            && quick_extract_registered
            && quick_pack_registered
        {
            if classic {
                return hkcu.open_subkey(format!(r"Software\Classes\CLSID\{}\InprocServer32", CLASSIC_COMMAND_CLSID))
                    .and_then(|key| key.get_value::<String,_>(""))
                    .is_ok_and(|path| path.eq_ignore_ascii_case(&expected_dll))
                    && hkcu.open_subkey(format!(r"Software\Classes\CLSID\{}", CLASSIC_COMMAND_CLSID))
                        .and_then(|key| key.get_value::<String,_>("ApplicationPath"))
                        .is_ok_and(|path| path.eq_ignore_ascii_case(exe_string))
                    && legacy_shell_entry_is_current(hkcu, r"Software\Classes\directory\Background\shell\LongDecompress", &verbs(), BACKGROUND_VERBS, exe_string);
            }
            if package_registration_is_current && full_menu_registered { return true; }
        }
    }

    // Static cascades are stale: their wildcard/type roots can duplicate.
    false
}

#[cfg(target_os = "windows")]
fn any_menu_present(hkcu: &RegKey) -> bool {
    [r"Software\Classes\*\shell\LongDecompress", r"Software\Classes\*\shell\LongDecompressNative",
        r"Software\Classes\Directory\shell\LongDecompress", r"Software\Classes\Directory\shell\LongDecompressNative",
        r"Software\Classes\directory\Background\shell\LongDecompress",
        r"Software\Classes\CLSID\{D4BBA0B2-6A58-4D40-8B79-BA50C54E8D4D}"]
        .iter().any(|path| hkcu.open_subkey(path).is_ok())
        || checksum_menu_entries(r"Software\Classes").iter().any(|(path,_,_)|hkcu.open_subkey(path).is_ok())
        || archive_menu_extensions().iter().chain(IMAGE_EXTENSIONS.iter().map(|s|s.to_string()).collect::<Vec<_>>().iter())
            .any(|ext| hkcu.open_subkey(format!(r"Software\Classes\SystemFileAssociations\{}\shell\LongDecompress",ext)).is_ok())
}

/// Readiness and location are separate from the saved user preference.
pub fn context_menu_location() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        let _guard = REGISTRATION_LOCK.lock().unwrap_or_else(|error| error.into_inner());
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let Ok(exe) = std::env::current_exe() else { return "missing"; };
        if !context_menu_is_current(&hkcu, &exe.to_string_lossy()) {
            return if any_menu_present(&hkcu) { "stale" } else { "missing" };
        }
        if hkcu.open_subkey(format!(r"Software\Classes\CLSID\{}", NATIVE_COMMAND_CLSID))
            .and_then(|key|key.get_value::<String,_>("MenuProvider")).is_ok_and(|provider|provider=="native") { "native" }
        else if is_windows_11_or_newer() { "classic" } else { "classic-direct" }
    }
    #[cfg(not(target_os = "windows"))]
    { "unsupported" }
}

// 非 Windows 空实现
#[cfg(not(target_os = "windows"))]
pub fn register_context_menu(_app_path: &str) -> Result<()> {
    Ok(())
}
#[cfg(not(target_os = "windows"))]
pub fn unregister_context_menu() -> Result<()> {
    Ok(())
}
#[cfg(not(target_os = "windows"))]
pub fn is_context_menu_registered() -> bool {
    false
}
#[cfg(not(target_os = "windows"))]
pub fn refresh_context_menu_if_present(_app_path: &str) -> Result<bool> {
    Ok(false)
}

#[cfg(all(test, target_os = "windows"))]
mod tests {
    use super::{
        legacy_direct_entry_is_current, legacy_shell_entry_is_current,
        native_package_registration_is_current, reg_direct_shell_entry, reg_shell_entry, verbs,
        RegKey, ARCHIVE_EXTENSIONS, ARCHIVE_VERBS, BACKGROUND_VERBS, COMPRESS_VERBS,
        HKEY_CURRENT_USER, KEY_SET_VALUE, LEGACY_QUICK_EXTRACT_VERB, LEGACY_QUICK_PACK_VERB,
        NATIVE_COMMAND_CLSID, NATIVE_COMMAND_VERB, QUICK_EXTRACT_COMMAND_CLSID,
        QUICK_EXTRACT_COMMAND_VERB, QUICK_PACK_COMMAND_CLSID, QUICK_PACK_COMMAND_VERB,
    };

    const INSTALLER_TEMPLATE: &str = include_str!("../../installer.nsi");
    const SHELL_EXTENSION_SOURCE: &str = include_str!("../../shell-extension/src/lib.rs");
    const IDENTITY_PACKAGE_MANIFEST: &str =
        include_str!("../../windows-context-menu/AppxManifest.xml.template");
    const IDENTITY_PACKAGE_BUILD_SCRIPT: &str =
        include_str!("../../../scripts/build-context-menu-package.ps1");
    const INSTALLED_RELEASE_TEST_SCRIPT: &str =
        include_str!("../../../scripts/test-installed-release.ps1");
    const PUBLIC_UPDATE_TEST_SCRIPT: &str = include_str!("../../../scripts/test-public-update.ps1");
    const CONTEXT_MENU_SOURCE: &str = include_str!("context_menu.rs");

    #[test]
    fn windows_11_uses_one_menu_provider_at_a_time() {
        assert!(CONTEXT_MENU_SOURCE.contains("unregister_legacy_menu(&hkcu)?;"));
        assert!(CONTEXT_MENU_SOURCE.contains("unregister_native_menu(&hkcu)?;"));
        assert!(CONTEXT_MENU_SOURCE.contains("register_native_menu(&hkcu, app_path)?;"));
        assert!(CONTEXT_MENU_SOURCE.contains("register_classic_command_menu(&hkcu, app_path)?;"));
        assert!(CONTEXT_MENU_SOURCE.contains(
            "if !register_sparse_identity_package(app_path)?"
        ));
        assert!(CONTEXT_MENU_SOURCE.contains(
            "Windows 11 primary context-menu registration failed"
        ));
    }

    #[test]
    fn shell_commands_quote_paths_and_include_quick_extract() {
        let verbs = verbs();
        assert!(verbs
            .iter()
            .all(|verb| { !verb.cli.contains("%1") || verb.cli.contains("\"%1\"") }));
        assert!(verbs.iter().any(|verb| {
            verb.verb == "LongDecompress.quickExtract" && verb.cli == "--quick-extract \"%1\""
        }));
        assert!(verbs.iter().any(|verb| {
            verb.verb == "LongDecompress.open"
                && verb.label == "浏览压缩包内容"
                && verb.cli == "--browse-archive \"%1\""
        }));
    }

    #[test]
    fn classic_menu_extensions_match_public_decompression_scope() {
        for document in [".docx", ".xlsx", ".pptx", ".odt", ".ods", ".epub"] {
            assert!(
                !ARCHIVE_EXTENSIONS.contains(&document),
                "document container must not be exposed as an archive: {document}"
            );
        }
        for withdrawn in [".chm", ".ppkg"] {
            assert!(
                !ARCHIVE_EXTENSIONS.contains(&withdrawn),
                "unvalidated format must not be exposed: {withdrawn}"
            );
        }
        for validated in [".arj", ".udf", ".qcow2", ".vmdk", ".apfs", ".hfsx", ".cramfs", ".ihex"] {
            assert!(
                ARCHIVE_EXTENSIONS.contains(&validated),
                "validated format is missing from Explorer integration: {validated}"
            );
        }
    }

    #[test]
    fn legacy_menu_uses_per_user_inline_subcommands() {
        let all_verbs = verbs();
        for selected in [COMPRESS_VERBS, ARCHIVE_VERBS, BACKGROUND_VERBS] {
            assert!(!selected.is_empty());
            assert!(selected.iter().all(|name| {
                all_verbs.iter().any(|candidate| candidate.verb == *name)
            }));
        }
        assert!(CONTEXT_MENU_SOURCE.contains("key.set_value(\"SubCommands\", &\"\")"));
        assert_eq!(
            CONTEXT_MENU_SOURCE
                .matches("let store_base = r\"Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\CommandStore")
                .count(),
            1
        );
        assert!(CONTEXT_MENU_SOURCE.contains("map(|value| !value.is_empty())"));
    }

    #[test]
    fn legacy_menu_registry_roundtrip_contains_real_subcommands() {
        struct RegistryCleanup(String);
        impl Drop for RegistryCleanup {
            fn drop(&mut self) {
                let _ = RegKey::predef(HKEY_CURRENT_USER).delete_subkey_all(&self.0);
            }
        }

        let test_root = format!(
            r"Software\Classes\LongDecompress.ContextMenuTest.{}",
            std::process::id()
        );
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let _cleanup = RegistryCleanup(test_root.clone());
        let _ = hkcu.delete_subkey_all(&test_root);
        let menu_path = format!(r"{}\shell\LongDecompress", test_root);
        let app_path = r"C:\Program Files\LongDecompress\Long解压.exe";
        let all_verbs = verbs();

        reg_shell_entry(
            &hkcu,
            &menu_path,
            &all_verbs,
            ARCHIVE_VERBS,
            app_path,
        )
        .expect("register test cascade");

        assert!(legacy_shell_entry_is_current(
            &hkcu,
            &menu_path,
            &all_verbs,
            ARCHIVE_VERBS,
            app_path,
        ));
        let root = hkcu.open_subkey(&menu_path).expect("open cascade root");
        assert_eq!(
            root.get_value::<String, _>("SubCommands")
                .expect("cascade marker"),
            ""
        );
        assert_eq!(
            root.get_value::<String, _>("Position")
                .expect("top-level group position"),
            "Top"
        );
        let writable_root = hkcu
            .open_subkey_with_flags(&menu_path, KEY_SET_VALUE)
            .expect("open cascade root for stale-registration probe");
        writable_root
            .delete_value("Position")
            .expect("remove group position for stale-registration probe");
        assert!(!legacy_shell_entry_is_current(
            &hkcu,
            &menu_path,
            &all_verbs,
            ARCHIVE_VERBS,
            app_path,
        ));
        writable_root
            .set_value("Position", &"Top")
            .expect("restore group position");
        let submenu = hkcu
            .open_subkey(format!(r"{}\shell", menu_path))
            .expect("open inline submenu");
        assert_eq!(
            submenu.enum_keys().filter_map(Result::ok).count(),
            ARCHIVE_VERBS.len()
        );

        let quick_path = format!(r"{}\shell\{}", test_root, LEGACY_QUICK_PACK_VERB);
        reg_direct_shell_entry(
            &hkcu,
            &quick_path,
            "一键打包为 ZIP",
            "--quick-pack \"%1\"",
            app_path,
        )
        .expect("register direct quick action");
        assert!(legacy_direct_entry_is_current(
            &hkcu,
            &quick_path,
            "--quick-pack \"%1\"",
            app_path,
        ));
        assert_eq!(
            hkcu.open_subkey(&quick_path)
                .expect("open direct quick action")
                .get_value::<String, _>("Position")
                .expect("quick action group position"),
            "Top"
        );
        hkcu.open_subkey_with_flags(&quick_path, KEY_SET_VALUE)
            .expect("open quick action for stale-registration probe")
            .delete_value("Position")
            .expect("remove quick action group position");
        assert!(!legacy_direct_entry_is_current(
            &hkcu,
            &quick_path,
            "--quick-pack \"%1\"",
            app_path,
        ));
    }

    #[test]
    fn installed_release_checks_validate_real_legacy_submenus() {
        for script in [INSTALLED_RELEASE_TEST_SCRIPT, PUBLIC_UPDATE_TEST_SCRIPT] {
            assert!(script.contains("Get-ClassicContextMenuCascadeStatus"));
            assert!(script.contains("Join-Path $root 'shell'"));
            assert!(script.contains("missing empty SubCommands value"));
            assert!(script.contains("quickActions=$quickActionCount"));
        }
        assert!(INSTALLED_RELEASE_TEST_SCRIPT.contains(
            "classic context-menu submenus are complete and target current executable"
        ));
        assert!(PUBLIC_UPDATE_TEST_SCRIPT
            .contains("updated release registers complete legacy submenus"));
        assert!(PUBLIC_UPDATE_TEST_SCRIPT
            .contains("updated context menu remains complete after updater cleanup"));
        assert!(include_str!("../main.rs").contains("schedule_context_menu_refresh_retries"));
    }

    #[test]
    fn nsis_uninstaller_cleans_every_registered_context_menu_key() {
        assert!(INSTALLER_TEMPLATE.contains("!insertmacro RemoveLongDecompressContextMenu"));
        assert!(INSTALLER_TEMPLATE.contains(
            r#"Delete /REBOOTOK "$INSTDIR\\{{this.[1]}}""#
        ));
        for verb in verbs() {
            let key = format!(
                "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\CommandStore\\shell\\{}",
                verb.verb
            );
            assert!(
                INSTALLER_TEMPLATE.contains(&key),
                "NSIS cleanup is missing CommandStore verb {key}"
            );
        }
        for extension in ARCHIVE_EXTENSIONS {
            let key = format!(
                "Software\\Classes\\SystemFileAssociations\\{}\\shell\\LongDecompress",
                extension
            );
            assert!(
                INSTALLER_TEMPLATE.contains(&key),
                "NSIS cleanup is missing archive association {key}"
            );
        }
        assert!(INSTALLER_TEMPLATE.contains(NATIVE_COMMAND_CLSID));
        assert!(INSTALLER_TEMPLATE.contains(NATIVE_COMMAND_VERB));
        assert!(INSTALLER_TEMPLATE.contains(QUICK_EXTRACT_COMMAND_CLSID));
        assert!(INSTALLER_TEMPLATE.contains(QUICK_EXTRACT_COMMAND_VERB));
        assert!(INSTALLER_TEMPLATE.contains(QUICK_PACK_COMMAND_CLSID));
        assert!(INSTALLER_TEMPLATE.contains(QUICK_PACK_COMMAND_VERB));
        for key in [
            format!(r"Software\Classes\*\shell\{}", LEGACY_QUICK_PACK_VERB),
            format!(r"Software\Classes\directory\shell\{}", LEGACY_QUICK_PACK_VERB),
            format!(
                r"Software\Classes\directory\Background\shell\{}",
                LEGACY_QUICK_PACK_VERB
            ),
        ] {
            assert!(
                INSTALLER_TEMPLATE.contains(&key),
                "NSIS cleanup is missing direct quick-pack action {key}"
            );
        }
        for extension in ARCHIVE_EXTENSIONS {
            let key = format!(
                r"Software\Classes\SystemFileAssociations\{}\shell\{}",
                extension, LEGACY_QUICK_EXTRACT_VERB
            );
            assert!(
                INSTALLER_TEMPLATE.contains(&key),
                "NSIS cleanup is missing direct quick-extract action {key}"
            );
        }
        assert!(INSTALLER_TEMPLATE.contains("SHChangeNotify(i 0x08000000"));
        assert!(SHELL_EXTENSION_SOURCE.contains(NATIVE_COMMAND_CLSID));
    }

    #[test]
    fn nsis_installer_migrates_legacy_brand_identity() {
        assert!(INSTALLER_TEMPLATE.contains(
            r#"!define LEGACY_PRODUCTNAME "胧解压·方便助手""#
        ));
        assert!(INSTALLER_TEMPLATE.contains("LEGACY_MANUPRODUCTKEY"));
        assert!(INSTALLER_TEMPLATE.contains(
            r#"Delete "$INSTDIR\${LEGACY_PRODUCTNAME}.exe""#
        ));
        assert!(INSTALLER_TEMPLATE.contains(
            r#"DeleteRegKey SHCTX "${LEGACY_UNINSTKEY}""#
        ));
    }

    #[test]
    fn nsis_overlay_upgrade_removes_stale_context_menu_binaries() {
        assert!(INSTALLER_TEMPLATE.contains(
            r#"Delete "$INSTDIR\resources\long_compress_shell_extension_*.dll""#
        ));
        // In a single-quoted NSIS argument, double quotes are literal.
        // A dollar immediately before a quote generates a compiler warning
        // and can break cleanup when either path contains spaces.
        let cleanup = r#"ExecWait '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\resources\long_compress_context_menu_registration.ps1" -Action Uninstall' $0"#;
        let (install, uninstall) = INSTALLER_TEMPLATE
            .split_once("!macro RemoveLongDecompressContextMenu")
            .unwrap();
        assert!(install.contains(cleanup), "missing overlay menu cleanup");
        assert!(uninstall.contains(cleanup), "missing uninstall menu cleanup");
        for package in [
            "long_compress_context_menu_extract.msix",
            "long_compress_context_menu_pack.msix",
            "long_compress_context_menu.msix",
        ] {
            assert!(
                INSTALLER_TEMPLATE.contains(&format!(
                    r#"Delete "$INSTDIR\resources\{}""#,
                    package
                )),
                "overlay cleanup is missing {package}"
            );
        }
    }

    #[test]
    fn nsis_preserves_opt_in_auto_start_on_update_and_cleans_it_on_uninstall() {
        let run_key = r#"Software\Microsoft\Windows\CurrentVersion\Run"#;
        let (install, uninstall) = INSTALLER_TEMPLATE
            .split_once("Section Uninstall")
            .expect("installer must contain an uninstall section");

        assert!(!install.contains(&format!(
            r#"DeleteRegValue HKCU "{}" "${{PRODUCTNAME}}""#,
            run_key
        )));
        for value in [r#""LongDecompress""#, r#""${LEGACY_PRODUCTNAME}""#] {
            assert!(
                install.contains(&format!(
                    r#"DeleteRegValue HKCU "{}" {}"#,
                    run_key, value
                )),
                "NSIS safety migration is missing auto-start value {value}"
            );
        }
        for value in [r#""${PRODUCTNAME}""#, r#""LongDecompress""#, r#""${LEGACY_PRODUCTNAME}""#] {
            assert!(
                uninstall.contains(&format!(
                    r#"DeleteRegValue HKCU "{}" {}"#,
                    run_key, value
                )),
                "NSIS uninstall cleanup is missing auto-start value {value}"
            );
        }
    }

    #[test]
    fn unsigned_native_menu_is_never_treated_as_current() {
        assert!(!native_package_registration_is_current(false, false));
        assert!(!native_package_registration_is_current(false, true));
        assert!(!native_package_registration_is_current(true, false));
        assert!(native_package_registration_is_current(true, true));
    }

    #[test]
    fn passive_updater_restarts_unless_validation_opts_out() {
        assert!(INSTALLER_TEMPLATE.contains(r#""/NR""#));
        assert!(INSTALLER_TEMPLATE.contains("restart_passive:"));
        assert!(INSTALLER_TEMPLATE.contains(
            r#"nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" """#
        ));
    }

    #[test]
    fn native_menu_forwards_every_primary_shell_action() {
        for flag in [
            "--quick-extract",
            "--extract-here",
            "--extract-to",
            "--test-archive",
            "--quick-pack",
            "--compress-zip",
            "--compress-7z",
            "--compress-custom",
        ] {
            assert!(SHELL_EXTENSION_SOURCE.contains(flag), "native menu is missing {flag}");
        }
        for extension in ARCHIVE_EXTENSIONS {
            // Numbered volumes are recognized by pattern, including later members.
            let pattern = match *extension {
                ".001" => Some("ext.len() >= 3 && ext.bytes().all(|b| b.is_ascii_digit())"),
                ".r00" => Some("ext.strip_prefix('r')"),
                ".z01" => Some("ext.strip_prefix('z')"),
                _ => None,
            };
            if let Some(pattern) = pattern {
                assert!(SHELL_EXTENSION_SOURCE.contains(pattern), "missing volume pattern for {extension}");
                continue;
            }
            let extension_without_dot = extension.trim_start_matches('.');
            assert!(
                SHELL_EXTENSION_SOURCE.contains(&format!(r#""{}""#, extension_without_dot)),
                "native menu archive detection is missing {extension}"
            );
        }
    }

    #[test]
    fn identity_package_exposes_dedicated_primary_commands() {
        for clsid in [QUICK_EXTRACT_COMMAND_CLSID, QUICK_PACK_COMMAND_CLSID] {
            let without_braces = clsid.trim_matches(['{', '}']);
            assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains(without_braces));
            assert!(SHELL_EXTENSION_SOURCE.contains(clsid));
        }
        assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains("LongDecompressQuickExtract"));
        assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains("LongDecompressQuickPack"));
        assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains("LongCompressAssistant.ContextMenu.QuickExtract"));
        assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains("LongCompressAssistant.ContextMenu.QuickPack"));
        assert_eq!(
            IDENTITY_PACKAGE_MANIFEST
                .lines()
                .filter(|line| line.trim() == "<Application")
                .count(),
            1
        );
        assert_eq!(IDENTITY_PACKAGE_MANIFEST.matches("__APP_EXECUTABLE__").count(), 1);
        assert!(IDENTITY_PACKAGE_MANIFEST.contains("__PACKAGE_NAME__"));
        assert!(IDENTITY_PACKAGE_MANIFEST.contains("__CONTEXT_MENU_ITEMS__"));
        assert!(IDENTITY_PACKAGE_MANIFEST.contains("windows.fileExplorerContextMenus"));
        assert!(IDENTITY_PACKAGE_MANIFEST.contains("ProcessorArchitecture=\"x64\""));
        assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains("$stagedResourceDirectory"));
        assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains("Copy-Item -LiteralPath $shellDll.FullName"));
        assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains(".Replace('__APP_EXECUTABLE__'"));
        assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains("long_compress_context_menu_extract.msix"));
        assert!(IDENTITY_PACKAGE_BUILD_SCRIPT.contains("long_compress_context_menu_pack.msix"));
        assert!(super::context_menu_package_version().ends_with(".0"));
    }
}

#[cfg(all(test, target_os = "windows"))]
mod explorer_checksum_1528_tests {
    use super::*;
    #[test]
    fn explorer_checksum_1528_registry_roundtrip() {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let root = format!(r"Software\LongDecompressTests\Checksum1528-{}", uuid::Uuid::new_v4());
        struct Cleanup(String);
        impl Drop for Cleanup { fn drop(&mut self) { let _ = RegKey::predef(HKEY_CURRENT_USER).delete_subkey_all(&self.0); } }
        let _cleanup = Cleanup(root.clone());
        let app = r"C:\中文 路径\Long解压.exe";
        register_checksum_menu(&hkcu, &root, app).unwrap();
        assert!(checksum_menu_is_current(&hkcu, &root, app));
        let entries = checksum_menu_entries(&root);
        assert_eq!(entries.len(), 4);
        for (path, label, cli) in &entries {
            let key = hkcu.open_subkey(path).unwrap();
            assert_eq!(key.get_value::<String,_>("MUIVerb").unwrap(), *label);
            assert_eq!(key.get_value::<String,_>("MultiSelectModel").unwrap(), "Document");
            let command = key.open_subkey("command").unwrap().get_value::<String,_>("").unwrap();
            assert_eq!(command, format!(r#""{}" {}"#, app, cli));
            delete_tree_if_present(&hkcu, path).unwrap();
        }
        assert!(!checksum_menu_is_current(&hkcu, &root, app));
        assert!(entries.iter().all(|(path,_,_)| hkcu.open_subkey(path).is_err()));
    }
    #[test]
    fn explorer_checksum_1528_uninstaller_cleans_exact_entries() {
        let nsis = include_str!("../../installer.nsi");
        for (path,_,_) in checksum_menu_entries(r"Software\Classes") {
            assert!(nsis.contains(&format!("DeleteRegKey HKCU \"{}\"", path)), "{}",path);
        }
    }
}

#[cfg(all(test, windows))]
mod explorer1740_tests {
    use super::*;
    #[test]
    fn explorer1740_real_classic_registry_groups_and_stale_repair() {
        let root=format!(r"Software\LongDecompressTests\Explorer1740.{}",std::process::id());
        let hkcu=RegKey::predef(HKEY_CURRENT_USER);
        struct Cleanup(String);impl Drop for Cleanup{fn drop(&mut self){let _=RegKey::predef(HKEY_CURRENT_USER).delete_subkey_all(&self.0);}}
        let _cleanup=Cleanup(root.clone());let all=verbs();
        for (label,selected) in [("ordinary",COMPRESS_VERBS),("archive",ARCHIVE_VERBS),("image",IMAGE_VERBS)]{
            let path=format!(r"{}\{}",root,label);let exe=r"C:\Program Files\中文 路径\Long解压.exe";
            reg_shell_entry(&hkcu,&path,&all,selected,exe).unwrap();assert!(legacy_shell_entry_is_current(&hkcu,&path,&all,selected,exe));
            let packing = if selected.contains(&"LongDecompress.compressMenu") { submenu_verbs("LongDecompress.compressMenu").unwrap() } else { selected };
            assert!(packing.contains(&"LongDecompress.compressZip"));assert!(packing.contains(&"LongDecompress.compress7z"));assert!(packing.contains(&"LongDecompress.compressEncrypted"));assert!(packing.contains(&"LongDecompress.compressSplit"));
            let shell=hkcu.open_subkey(format!(r"{}\shell",path)).unwrap();assert_eq!(shell.enum_keys().count(),selected.len());
            for (index,name) in selected.iter().enumerate(){let verb=all.iter().find(|v|v.verb==*name).unwrap();if verb.cli.is_empty(){continue}let command=shell.open_subkey(format!(r"{:02}.{}\command",index+1,name)).unwrap().get_value::<String,_>("").unwrap();assert_eq!(command,format!("\"{exe}\" {}",verb.cli));}
            assert!(!legacy_shell_entry_is_current(&hkcu,&path,&all,selected,r"C:\stale.exe"));
        }
        assert!(!COMPRESS_VERBS.contains(&"LongDecompress.extractHere"));assert!(ARCHIVE_VERBS.contains(&"LongDecompress.extractChoose"));assert!(IMAGE_VERBS.contains(&"LongDecompress.imageCompress"));
        for ext in [".r00",".r99",".z02",".001",".999"] { assert!(archive_menu_extensions().contains(&ext.to_owned())); assert!(!recovery_extensions().contains(&ext.to_owned())); }
        let installer=include_str!("../../installer.nsi");for ext in IMAGE_EXTENSIONS {assert!(installer.contains(&format!(r"SystemFileAssociations\{}\shell\LongDecompress",ext)));}
    }
}

#[cfg(all(test, windows))]
mod explorer_menu_audit_tests {
    use super::*;

    #[test]
    fn windows_shell_checks_classic_provider_and_desktop_menus_and_detects_stale_children() {
        let temp = tempfile::Builder::new().prefix("Long 菜单-").tempdir().unwrap();
        // The Shell expands short path components when constructing PIDLs.
        // Give it a long input so the exact path assertion is meaningful.
        let resolved = temp.path().canonicalize().unwrap();
        let directory = std::path::PathBuf::from(resolved.to_string_lossy().trim_start_matches(r"\\?\"));
        let root = format!(r"Software\LongDecompressTests\MenuAudit.{}", uuid::Uuid::new_v4());
        struct Cleanup(String);
        impl Drop for Cleanup { fn drop(&mut self) { let _ = RegKey::predef(HKEY_CURRENT_USER).delete_subkey_all(&self.0); } }
        let _cleanup = Cleanup(root.clone());
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let all = verbs();
        let probe = directory.join("receiver.rs");
        let exe = directory.join("菜单 接收.exe");
        std::fs::write(&probe, r#"fn main(){std::fs::write(std::env::current_exe().unwrap().with_extension("args"),std::env::args().skip(1).collect::<Vec<_>>().join("\n")).unwrap();}"#).unwrap();
        assert!(Command::new("rustc").args(["--crate-name","menu_probe"]).arg(&probe).arg("-o").arg(&exe).creation_flags(CREATE_NO_WINDOW).status().unwrap().success());
        for (profile, selected) in [
            ("ordinary", GENERAL_FILE_VERBS), ("archive", ARCHIVE_VERBS),
            ("image", IMAGE_VERBS), ("manifest", MANIFEST_VERBS), ("directory", COMPRESS_VERBS),
        ] {
            let path = format!(r"{}\{}\shell\LongDecompress", root, profile);
            reg_shell_entry(&hkcu, &path, &all, selected, &exe.to_string_lossy()).unwrap();
            assert!(legacy_shell_entry_is_current(&hkcu, &path, &all, selected, &exe.to_string_lossy()));
            // An upgrade must reject extra obsolete children, not just check
            // that each expected command exists somewhere in the registry.
            let stale = format!(r"{}\shell\99.obsolete", path);
            hkcu.create_subkey(&stale).unwrap();
            assert!(!legacy_shell_entry_is_current(&hkcu, &path, &all, selected, &exe.to_string_lossy()));
            hkcu.delete_subkey_all(&stale).unwrap();
            // Old type-specific and wildcard cascades become two identical
            // Long menus in the real Shell. The new provider is registered
            // once, under the wildcard (or Directory), and classifies at runtime.
            hkcu.delete_subkey_all(&path).unwrap();
            if profile == "ordinary" || profile == "directory" {
                let (menu,_) = hkcu.create_subkey(format!(r"{}\{}\shell\LongDecompressNative", root, profile)).unwrap();
                menu.set_value("MUIVerb", &"Long解压").unwrap();
                menu.set_value("ExplorerCommandHandler", &CLASSIC_COMMAND_CLSID).unwrap();
                menu.set_value("MultiSelectModel", &"Player").unwrap();
            }
        }
        let dll = shell_extension_path(&exe.to_string_lossy());
        assert!(dll.is_file(), "build the current shell extension before this test");
        let (class,_) = hkcu.create_subkey(format!(r"{}\Software\Classes\CLSID\{}", root, CLASSIC_COMMAND_CLSID)).unwrap();
        class.set_value("ApplicationPath", &exe.to_string_lossy().as_ref()).unwrap();
        let (server,_) = class.create_subkey("InprocServer32").unwrap();
        server.set_value("", &dll.to_string_lossy().as_ref()).unwrap();
        server.set_value("ThreadingModel", &"Apartment").unwrap();
        let fixture = hkcu.open_subkey_with_flags(&root, KEY_ALL_ACCESS).unwrap();
        register_classic_command_menu(&fixture, &exe.to_string_lossy()).unwrap();
        assert!(context_menu_is_current(&fixture, &exe.to_string_lossy()));
        let target = fixture.open_subkey_with_flags(format!(r"Software\Classes\CLSID\{}", CLASSIC_COMMAND_CLSID), KEY_SET_VALUE).unwrap();
        target.set_value("ApplicationPath", &r"C:\stale-version.exe").unwrap();
        assert!(!context_menu_is_current(&fixture, &exe.to_string_lossy()));
        target.set_value("ApplicationPath", &exe.to_string_lossy().as_ref()).unwrap();
        for sample in ["ordinary.txt", "archive.zip", "image.png", "manifest.sha256"] { std::fs::write(directory.join(sample), b"menu selection").unwrap(); }
        std::fs::create_dir(directory.join("folder.zip")).unwrap();
        let report = directory.join("menu.json");
        let script = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../scripts/test-explorer-menu-catalog.ps1");
        // A clean runner has no prior installation. Shell may consult the
        // actual per-user association cache even when handed a test hive.
        // Exercise the same registration routine as an installed application
        // on a disposable hosted runner, never on a developer's desktop.
        let hosted = std::env::var("GITHUB_ACTIONS").as_deref() == Ok("true")
            && std::env::var("RUNNER_ENVIRONMENT").as_deref() == Ok("github-hosted")
            && std::env::var("LONG_TEST_MENU_REGISTRATION").as_deref() == Ok("1");
        // Desktop Windows must pass both the production provider and the
        // system HMENU. Hosted Server has no supported Explorer desktop.
        // Decide before invoking either probe; never retry a failed HMENU
        // as a passing provider test.
        let hosted_server = hosted && RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE)
            .open_subkey(r"SYSTEM\CurrentControlSet\Control\ProductOptions").unwrap()
            .get_value::<String, _>("ProductType").unwrap() == "ServerNT";
        if hosted {
            for clsid in [NATIVE_COMMAND_CLSID, CLASSIC_COMMAND_CLSID, QUICK_EXTRACT_COMMAND_CLSID, QUICK_PACK_COMMAND_CLSID] {
                assert_eq!(
                    hkcu.open_subkey(format!(r"Software\Classes\CLSID\{}", clsid)).err().unwrap().kind(),
                    std::io::ErrorKind::NotFound,
                    "test account already has a shell extension"
                );
            }
            register_classic_command_menu(&hkcu, &exe.to_string_lossy()).unwrap();
            notify_shell_associations_changed();
            assert!(context_menu_is_current(&hkcu, &exe.to_string_lossy()));
            println!("Classic menu registered for the disposable Windows test user");
        }
        let probe_menu = |provider: bool| {
            let mut shell = Command::new("powershell.exe");
            shell.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"])
                .arg(&script).arg("-RegistryRoot").arg(&root).arg("-SampleDirectory").arg(&directory)
                .arg("-ReportPath").arg(&report).arg("-ProbeExecutable").arg(&exe).arg("-IsolatedCom");
            if provider { shell.arg("-ProviderOnly"); }
            if report.exists() { std::fs::remove_file(&report).unwrap(); }
            shell.creation_flags(CREATE_NO_WINDOW).output()
        };
        let read_report = |name: &str, output: std::io::Result<std::process::Output>| {
            let output = output.unwrap();
            assert!(output.status.success(), "{name}\n{}\n{}", String::from_utf8_lossy(&output.stdout), String::from_utf8_lossy(&output.stderr));
            check_menu_report(name, &std::fs::read_to_string(&report).unwrap())
        };
        let provider = probe_menu(true);
        if hosted {
            unregister_native_menu(&hkcu).unwrap();
            delete_tree_if_present(&hkcu, r"Software\Classes\Directory\Background\shell\LongDecompress").unwrap();
            notify_shell_associations_changed();
        }
        let expected: serde_json::Value = serde_json::from_str(include_str!(
            "../../../scripts/fixtures/classic-windows-shell.json"
        )).unwrap();
        assert_eq!(read_report("classic-command-provider", provider), expected, "provider differs from Windows 11 menu");
        if !hosted_server {
            let desktop = read_report("classic-windows-shell", probe_menu(false));
            assert_eq!(desktop, expected, "desktop and provider menus differ");
        }
    }

    fn check_menu_report(name: &str, text: &str) -> serde_json::Value {
        let menu: serde_json::Value = serde_json::from_str(text.trim_start_matches('\u{feff}')).unwrap();
        fn leaves(node: &serde_json::Value, labels: &mut Vec<String>) {
            for entry in node.as_array().unwrap() {
                if entry["Children"].as_array().unwrap().is_empty() { labels.push(entry["Label"].as_str().unwrap().replace('&', "")); }
                else { leaves(&entry["Children"], labels); }
            }
        }
        let mut summary = serde_json::Map::new();
        for (profile, count) in [("ordinary",6), ("archive",14), ("image",9), ("manifest",7), ("directory",5)] {
            let mut labels = Vec::new(); leaves(&menu[profile], &mut labels);
            assert_eq!(labels.len(), count, "Windows dropped {profile} menu items: {labels:?}");
            assert_eq!(labels.iter().collect::<std::collections::HashSet<_>>().len(), count, "duplicate action in {profile}");
            let root_children = menu[profile][0]["Children"].as_array().unwrap();
            if ["archive", "image", "manifest"].contains(&profile) { assert!(root_children.iter().any(|item|item["Label"]=="压缩打包")); }
            if profile == "archive" { assert!(root_children.iter().any(|item|item["Label"]=="更多操作")); }
            for label in ["压缩为 ZIP", "压缩为 7Z", "添加到压缩包…", "加密压缩…", "分卷压缩…"] { assert!(labels.iter().any(|v|v==label), "{profile}: {labels:?}"); }
            if profile != "directory" { assert!(labels.iter().any(|v|v=="生成校验清单…")); }
            summary.insert(profile.into(), serde_json::json!({"count":labels.len(),"labels":labels}));
        }
        let output_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../test-results/explorer-menu-audit");
        std::fs::create_dir_all(&output_dir).unwrap();
        std::fs::write(output_dir.join(format!("{name}.json")), serde_json::to_vec_pretty(&summary).unwrap()).unwrap();
        std::fs::write(output_dir.join(format!("{name}-tree.json")), text).unwrap();
        summary.into()
    }
}
