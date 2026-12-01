//! Public release metadata only. No account state, credentials, or frontend URLs.
use serde::{Deserialize, Serialize};
use std::{sync::Arc, time::Duration};
use tauri::Manager;
use tokio::sync::OnceCell;

const API: &str =
    "https://api.github.com/repos/benson-singapore/authenticator-4-desktop/releases/latest";
const RELEASES: &str = "https://github.com/benson-singapore/authenticator-4-desktop/releases/tag/";

#[derive(Clone, Default, Serialize)]
pub struct ReleaseUpdate {
    pub tag: Option<String>,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    draft: bool,
    prerelease: bool,
}

pub struct Updates {
    version: String,
    result: OnceCell<ReleaseUpdate>,
    endpoint: String,
}

fn validated_update(current: &str, release: Release) -> Option<String> {
    let tag = release.tag_name;
    // Restrict tags to stable SemVer plus optional v; never trust html_url.
    if release.draft
        || release.prerelease
        || tag.len() > 128
        || !tag
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b".-+".contains(&b))
    {
        return None;
    }
    let latest = semver::Version::parse(tag.strip_prefix('v').unwrap_or(&tag)).ok()?;
    let current = semver::Version::parse(current).ok()?;
    if !latest.pre.is_empty() || latest.cmp_precedence(&current).is_le() {
        return None;
    }
    Some(tag)
}

async fn fetch_update(version: &str, endpoint: &str) -> Option<String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("Google-Auth-Manager-update-check")
        .build()
        .ok()?;
    fetch_from(&client, endpoint, version).await
}

async fn fetch_from(client: &reqwest::Client, endpoint: &str, version: &str) -> Option<String> {
    let response = client
        .get(endpoint)
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .send()
        .await
        .ok()?
        .error_for_status()
        .ok()?;
    let release = response.json::<Release>().await.ok()?;
    validated_update(version, release)
}

impl Updates {
    async fn check(&self) -> ReleaseUpdate {
        self.result
            .get_or_init(|| async {
                ReleaseUpdate {
                    tag: fetch_update(&self.version, &self.endpoint).await,
                }
            })
            .await
            .clone()
    }
}

pub fn start(app: &tauri::App) {
    let updates = Arc::new(Updates {
        version: app.package_info().version.to_string(),
        result: OnceCell::new(),
        endpoint: API.into(),
    });
    app.manage(updates.clone());
    // Start once per desktop process, independently of unlocking or React mounts.
    tauri::async_runtime::spawn(async move {
        updates.check().await;
    });
}

#[tauri::command]
pub fn get_app_version(app: tauri::AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
pub async fn get_release_update(
    state: tauri::State<'_, Arc<Updates>>,
) -> Result<ReleaseUpdate, String> {
    Ok(state.check().await)
}

#[tauri::command]
pub async fn open_release_update(
    app: tauri::AppHandle,
    state: tauri::State<'_, Arc<Updates>>,
) -> Result<(), String> {
    let update = state.check().await;
    let tag = update.tag.ok_or("没有可用更新")?;
    tauri::api::shell::open(&app.shell_scope(), format!("{RELEASES}{tag}"), None)
        .map_err(|_| "无法打开下载页，请稍后重试".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    fn release(tag: &str) -> Release {
        Release {
            tag_name: tag.into(),
            draft: false,
            prerelease: false,
        }
    }
    #[test]
    fn compares_stable_semver_and_rejects_untrusted_tags() {
        for tag in [
            "v0.1.0",
            "0.0.9",
            "v0.1.0+build",
            "v0.2.0-beta.1",
            "https://evil.test",
            "v1.0.0/../../",
            "v01.2.3",
        ] {
            assert_eq!(validated_update("0.1.0", release(tag)), None, "{tag}");
        }
        assert_eq!(
            validated_update("0.9.0", release("v0.10.0")),
            Some("v0.10.0".into())
        );
        assert_eq!(
            validated_update("1.0.0-beta.1", release("v1.0.0")),
            Some("v1.0.0".into())
        );
        let mut draft = release("v2.0.0");
        draft.draft = true;
        assert_eq!(validated_update("0.1.0", draft), None);
        let mut pre = release("v2.0.0");
        pre.prerelease = true;
        assert_eq!(validated_update("0.1.0", pre), None);
    }

    #[tokio::test]
    async fn handles_http_errors_offline_and_untrusted_metadata() {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_millis(300))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap();
        for (status, body, expected) in [
            (
                "200 OK",
                r#"{"tag_name":"v0.2.0","draft":false,"prerelease":false,"html_url":"https://evil.test"}"#,
                Some("v0.2.0"),
            ),
            (
                "200 OK",
                r#"{"tag_name":"v0.1.0","draft":false,"prerelease":false}"#,
                None,
            ),
            (
                "200 OK",
                r#"{"tag_name":"v0.0.9","draft":false,"prerelease":false}"#,
                None,
            ),
            ("200 OK", "invalid json", None),
            ("403 Forbidden", "{}", None),
            ("429 Too Many Requests", "{}", None),
            ("500 Internal Server Error", "{}", None),
            ("404 Not Found", "{}", None),
            ("302 Found", "{}", None),
        ] {
            let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
            let endpoint = format!("http://{}/", listener.local_addr().unwrap());
            let server = std::thread::spawn(move || {
                let (mut stream, _) = listener.accept().unwrap();
                let mut request = [0; 4096];
                let n = stream.read(&mut request).unwrap();
                let request = String::from_utf8_lossy(&request[..n]).to_lowercase();
                assert!(!request.contains("authorization:"));
                assert!(!request.contains("cookie:"));
                write!(
                    stream,
                    "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                )
                .unwrap();
            });
            assert_eq!(
                fetch_from(&client, &endpoint, "0.1.0").await.as_deref(),
                expected
            );
            server.join().unwrap();
        }
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let endpoint = format!("http://{}/", listener.local_addr().unwrap());
        drop(listener);
        assert_eq!(fetch_from(&client, &endpoint, "0.1.0").await, None);
        assert_eq!(
            format!("{RELEASES}v0.2.0"),
            "https://github.com/benson-singapore/authenticator-4-desktop/releases/tag/v0.2.0"
        );
    }

    #[tokio::test]
    async fn concurrent_mounts_and_repeated_checks_share_one_request_even_on_failure() {
        for status in ["200 OK", "429 Too Many Requests"] {
            let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
            let state = Updates {
                version: "0.1.0".into(),
                result: OnceCell::new(),
                endpoint: format!("http://{}/", listener.local_addr().unwrap()),
            };
            let server = std::thread::spawn(move || {
                let (mut stream, _) = listener.accept().unwrap();
                let mut buffer = [0; 4096];
                stream.read(&mut buffer).unwrap();
                let body = r#"{"tag_name":"v0.2.0","draft":false,"prerelease":false}"#;
                write!(
                    stream,
                    "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                )
                .unwrap();
                // Closing the only listener makes an accidental second request fail.
            });
            let (a, b) = tokio::join!(state.check(), state.check());
            let expected = if status == "200 OK" {
                Some("v0.2.0")
            } else {
                None
            };
            assert_eq!(a.tag.as_deref(), expected);
            assert_eq!(b.tag, a.tag);
            assert_eq!(state.check().await.tag, a.tag);
            server.join().unwrap();
        }
    }
}
