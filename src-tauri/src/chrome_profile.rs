//! Local, dedicated Chrome profile lifecycle. Browser launching is deliberately a seam:
//! callers receive a launch request and may provide a platform adapter later.
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    path::{Path, PathBuf},
};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChromeProfile {
    pub name: String,
    pub path: PathBuf,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ManualLoginRequest {
    pub executable: Option<PathBuf>,
    pub profile_path: PathBuf,
    pub url: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChromeProfileManager {
    root: PathBuf,
}

impl ChromeProfileManager {
    pub fn new(root: impl Into<PathBuf>) -> io::Result<Self> {
        let root = root.into();
        fs::create_dir_all(&root)?;
        let root = root.canonicalize()?;
        Ok(Self { root })
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn profile(&self, name: &str) -> io::Result<ChromeProfile> {
        validate_name(name)?;
        Ok(ChromeProfile {
            name: name.to_owned(),
            path: self.root.join(name),
        })
    }

    pub fn create(&self, name: &str) -> io::Result<ChromeProfile> {
        let profile = self.profile(name)?;
        fs::create_dir_all(&profile.path)?;
        Ok(profile)
    }

    /// Remove only the validated profile directory, never the profile root.
    pub fn reset(&self, name: &str) -> io::Result<()> {
        let profile = self.profile(name)?;
        if profile.path.exists() {
            fs::remove_dir_all(profile.path)?;
        }
        Ok(())
    }

    /// Returns a request for a host adapter; this function never starts a browser.
    pub fn open_manual_login(
        &self,
        name: &str,
        url: impl Into<String>,
        executable: Option<PathBuf>,
    ) -> io::Result<ManualLoginRequest> {
        let profile = self.create(name)?;
        Ok(ManualLoginRequest {
            executable,
            profile_path: profile.path,
            url: url.into(),
        })
    }
}

fn validate_name(name: &str) -> io::Result<()> {
    if name.is_empty()
        || name == "."
        || name == ".."
        || name.len() > 64
        || !name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "invalid Chrome profile name",
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn manager() -> ChromeProfileManager {
        let root =
            std::env::temp_dir().join(format!("content-automation-profile-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        ChromeProfileManager::new(root).unwrap()
    }
    #[test]
    fn creates_and_resets_only_profile() {
        let m = manager();
        let p = m.create("facebook").unwrap();
        fs::write(p.path.join("Cookies"), b"local-only").unwrap();
        assert!(p.path.exists());
        m.reset("facebook").unwrap();
        assert!(!p.path.exists());
        assert!(m.root().exists());
    }
    #[test]
    fn rejects_traversal_and_nested_paths() {
        let m = manager();
        for n in ["..", ".", "../escape", "a/b", "a\\b", ""] {
            assert!(m.profile(n).is_err(), "{n}");
        }
    }
    #[test]
    fn manual_login_is_a_request_not_a_launch() {
        let m = manager();
        let r = m
            .open_manual_login("fb", "https://facebook.com", None)
            .unwrap();
        assert!(r.profile_path.exists());
        assert_eq!(r.url, "https://facebook.com");
    }
}
