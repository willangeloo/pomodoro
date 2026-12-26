//! Reads and writes the data file. Knows nothing about its contents.

use std::{
    fs::{self, File},
    io::{self, ErrorKind, Write},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

const DATA_FILE: &str = "data.json";
const TEMP_FILE: &str = "data.json.tmp";

/// The saved text, or `None` when nothing was saved yet.
pub fn load(dir: &Path) -> io::Result<Option<String>> {
    match fs::read_to_string(dir.join(DATA_FILE)) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

/// Writes to a temporary file and renames it, so a crash never leaves half a data file.
pub fn save(dir: &Path, text: &str) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let temp = dir.join(TEMP_FILE);
    let mut file = File::create(&temp)?;
    file.write_all(text.as_bytes())?;
    file.sync_all()?;
    drop(file);
    fs::rename(temp, dir.join(DATA_FILE))
}

/// Renames the data file to `data.unreadable-<time>.json` and returns the new path.
pub fn set_aside(dir: &Path) -> io::Result<PathBuf> {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis());
    let copy = dir.join(format!("data.unreadable-{millis}.json"));
    fs::rename(dir.join(DATA_FILE), &copy)?;
    Ok(copy)
}

/// Copies the data file to `data.<label>.json` and returns the new path. Never overwrites.
pub fn keep_copy(dir: &Path, label: &str) -> io::Result<PathBuf> {
    if !label.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err(ErrorKind::InvalidInput.into());
    }
    let contents = fs::read(dir.join(DATA_FILE))?;
    let copy = dir.join(format!("data.{label}.json"));
    let mut file = File::create_new(&copy)?;
    let written = file.write_all(&contents).and_then(|()| file.sync_all());
    if let Err(error) = written {
        // Half a copy would look like a good one.
        drop(file);
        let _ = fs::remove_file(&copy);
        return Err(error);
    }
    Ok(copy)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// An empty folder that is removed at the end of the test.
    struct TempDir(PathBuf);

    impl TempDir {
        fn new(name: &str) -> Self {
            let dir =
                std::env::temp_dir().join(format!("pomodoro-test-{}-{name}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            Self(dir)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn p_f5_01_first_run_has_no_data() {
        let dir = TempDir::new("first-run");
        assert_eq!(load(&dir.0).unwrap(), None);
    }

    #[test]
    fn p_f5_01_p_f2_06_saved_text_is_read_back_and_replaced() {
        let dir = TempDir::new("round-trip");
        save(&dir.0, "first").unwrap();
        save(&dir.0, "Revisão 🍅 日本語").unwrap();
        assert_eq!(load(&dir.0).unwrap().as_deref(), Some("Revisão 🍅 日本語"));
        assert!(!dir.0.join(TEMP_FILE).exists());
    }

    #[test]
    fn p_f5_04_unreadable_file_is_an_error_and_is_kept_when_set_aside() {
        let dir = TempDir::new("set-aside");
        fs::create_dir_all(&dir.0).unwrap();
        let bad = [0xff, 0xfe, 0x00, 0x80];
        fs::write(dir.0.join(DATA_FILE), bad).unwrap();
        assert!(load(&dir.0).is_err());

        let copy = set_aside(&dir.0).unwrap();
        assert_eq!(fs::read(copy).unwrap(), bad);
        assert_eq!(load(&dir.0).unwrap(), None);
    }

    #[test]
    fn p_f15_02_a_copy_is_kept_and_the_data_file_stays() {
        let dir = TempDir::new("keep-copy");
        save(&dir.0, "Revisão 🍅").unwrap();
        let copy = keep_copy(&dir.0, "v1-20261226-131022-123").unwrap();
        assert!(copy.ends_with("data.v1-20261226-131022-123.json"));
        save(&dir.0, "second").unwrap();
        assert!(keep_copy(&dir.0, "v1-20261226-131022-123").is_err());
        assert_eq!(fs::read_to_string(copy).unwrap(), "Revisão 🍅");
        assert_eq!(load(&dir.0).unwrap().as_deref(), Some("second"));
    }

    #[test]
    fn p_f15_02_copying_a_missing_file_or_with_an_odd_label_fails() {
        let dir = TempDir::new("no-copy");
        assert!(keep_copy(&dir.0, "v1").is_err());
        save(&dir.0, "data").unwrap();
        assert!(keep_copy(&dir.0, "../v1").is_err());
    }

    #[test]
    fn p_f5_04_setting_aside_a_missing_file_fails() {
        let dir = TempDir::new("missing");
        assert!(set_aside(&dir.0).is_err());
    }
}
