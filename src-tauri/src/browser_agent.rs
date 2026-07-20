//! A deliberately small, closed browser action language.  Browser agents never
//! receive an escape hatch to execute JavaScript or arbitrary URLs.
use serde::{Deserialize, Serialize};
use std::time::Duration;

pub const MAX_STEPS: usize = 20;
pub const MAX_STEP_TIMEOUT_MS: u64 = 30_000;
pub const MAX_TOTAL_TIMEOUT_MS: u64 = 120_000;
pub const MAX_TEXT_LENGTH: usize = 4_000;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(tag = "type", deny_unknown_fields)]
pub enum BrowserAction {
    #[serde(rename = "navigate")]
    Navigate { url: String },
    #[serde(rename = "click")]
    Click { selector: String },
    #[serde(rename = "type")]
    Type { selector: String, text: String },
    #[serde(rename = "wait")]
    Wait { milliseconds: u64 },
    #[serde(rename = "screenshot")]
    Screenshot,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct BrowserPlan {
    pub actions: Vec<BrowserAction>,
    #[serde(default = "default_timeout")]
    pub timeout_ms: u64,
}
fn default_timeout() -> u64 {
    MAX_TOTAL_TIMEOUT_MS
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ValidationError {
    EmptyPlan,
    TooManySteps,
    TimeoutOutOfRange,
    StepTimeoutExceeded,
    WaitTooLong,
    TotalWaitExceeded,
    InvalidUrl,
    UnsafeSelector,
    TextTooLong,
}

pub fn validate_plan(plan: &BrowserPlan) -> Result<(), ValidationError> {
    if plan.actions.is_empty() {
        return Err(ValidationError::EmptyPlan);
    }
    if plan.actions.len() > MAX_STEPS {
        return Err(ValidationError::TooManySteps);
    }
    if plan.timeout_ms == 0 || plan.timeout_ms > MAX_TOTAL_TIMEOUT_MS {
        return Err(ValidationError::TimeoutOutOfRange);
    }
    let mut total_wait = 0u64;
    for action in &plan.actions {
        match action {
            BrowserAction::Navigate { url } => validate_url(url)?,
            BrowserAction::Click { selector } => validate_selector(selector)?,
            BrowserAction::Type { selector, text } => {
                validate_selector(selector)?;
                if text.len() > MAX_TEXT_LENGTH {
                    return Err(ValidationError::TextTooLong);
                }
            }
            BrowserAction::Wait { milliseconds } => {
                if *milliseconds > MAX_STEP_TIMEOUT_MS {
                    return Err(ValidationError::WaitTooLong);
                }
                total_wait = total_wait.saturating_add(*milliseconds);
            }
            BrowserAction::Screenshot => {}
        }
    }
    if total_wait > plan.timeout_ms {
        return Err(ValidationError::TotalWaitExceeded);
    }
    Ok(())
}

fn validate_url(raw: &str) -> Result<(), ValidationError> {
    let parsed = url::Url::parse(raw).map_err(|_| ValidationError::InvalidUrl)?;
    if parsed.scheme() != "https"
        || parsed.port().is_some()
        || parsed.username() != ""
        || parsed.password().is_some()
        || !matches!(parsed.host_str(), Some("facebook.com" | "www.facebook.com"))
    {
        return Err(ValidationError::InvalidUrl);
    }
    Ok(())
}

fn validate_selector(selector: &str) -> Result<(), ValidationError> {
    // Keep selectors bounded and purely declarative; no selector can contain a
    // script URL or HTML event handler. Playwright still performs final lookup.
    if selector.is_empty()
        || selector.len() > 512
        || selector.contains('\0')
        || selector.to_ascii_lowercase().contains("javascript:")
        || selector.contains("=>")
        || selector.contains(";")
    {
        return Err(ValidationError::UnsafeSelector);
    }
    Ok(())
}

pub fn step_timeout() -> Duration {
    Duration::from_millis(MAX_STEP_TIMEOUT_MS)
}

/// Lifecycle of a guarded browser run.  The mock adapter below intentionally
/// exposes the same seam a Playwright implementation will use, without ever
/// starting a browser or evaluating script.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AgentState {
    New,
    Prepared,
    AwaitingApproval,
    ManualActionRequired,
    Completed,
    Verified,
    Failed,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MockSnapshot {
    pub url: String,
    pub selectors: Vec<String>,
    pub screenshot: bool,
}

pub trait BrowserPage {
    fn navigate(&mut self, url: &str) -> Result<(), String>;
    fn click(&mut self, selector: &str) -> Result<(), String>;
    fn type_text(&mut self, selector: &str, text: &str) -> Result<(), String>;
    fn wait(&mut self, milliseconds: u64) -> Result<(), String>;
    fn screenshot(&mut self) -> Result<(), String>;
    fn snapshot(&self) -> MockSnapshot;
}

#[derive(Debug, Clone)]
pub struct MockPlaywrightPage {
    snapshot: MockSnapshot,
}
impl MockPlaywrightPage {
    pub fn new(url: &str, selectors: impl IntoIterator<Item = String>) -> Self {
        Self {
            snapshot: MockSnapshot {
                url: url.into(),
                selectors: selectors.into_iter().collect(),
                screenshot: false,
            },
        }
    }
}
impl BrowserPage for MockPlaywrightPage {
    fn navigate(&mut self, url: &str) -> Result<(), String> {
        self.snapshot.url = url.into();
        Ok(())
    }
    fn click(&mut self, selector: &str) -> Result<(), String> {
        if self.snapshot.selectors.iter().any(|s| s == selector) {
            Ok(())
        } else {
            Err(format!("selector not found: {selector}"))
        }
    }
    fn type_text(&mut self, selector: &str, _text: &str) -> Result<(), String> {
        self.click(selector)
    }
    fn wait(&mut self, _milliseconds: u64) -> Result<(), String> {
        Ok(())
    }
    fn screenshot(&mut self) -> Result<(), String> {
        self.snapshot.screenshot = true;
        Ok(())
    }
    fn snapshot(&self) -> MockSnapshot {
        self.snapshot.clone()
    }
}

pub struct MockBrowserAgent<P: BrowserPage> {
    page: P,
    plan: BrowserPlan,
    state: AgentState,
    next_action: usize,
    approval_required: bool,
    manual_reason: Option<String>,
    error: Option<String>,
}
impl<P: BrowserPage> MockBrowserAgent<P> {
    pub fn new(page: P, plan: BrowserPlan, approval_required: bool) -> Self {
        Self {
            page,
            plan,
            state: AgentState::New,
            next_action: 0,
            approval_required,
            manual_reason: None,
            error: None,
        }
    }
    pub fn state(&self) -> AgentState {
        self.state
    }
    pub fn snapshot(&self) -> MockSnapshot {
        self.page.snapshot()
    }
    pub fn prepare(&mut self) -> Result<MockSnapshot, String> {
        validate_plan(&self.plan).map_err(|e| format!("invalid browser plan: {e:?}"))?;
        self.state = if self.approval_required {
            AgentState::AwaitingApproval
        } else {
            AgentState::Prepared
        };
        Ok(self.snapshot())
    }
    pub fn approve(&mut self) -> Result<(), String> {
        if self.state != AgentState::AwaitingApproval {
            return Err("approval is not pending".into());
        }
        self.state = AgentState::Prepared;
        Ok(())
    }
    pub fn manual_action(&mut self, reason: impl Into<String>) -> Result<(), String> {
        if !matches!(
            self.state,
            AgentState::Prepared | AgentState::AwaitingApproval
        ) {
            return Err("manual action unavailable".into());
        }
        self.manual_reason = Some(reason.into());
        self.state = AgentState::ManualActionRequired;
        Ok(())
    }
    pub fn complete(&mut self) -> Result<MockSnapshot, String> {
        if self.state != AgentState::Prepared {
            return Err("agent is not ready".into());
        }
        while self.next_action < self.plan.actions.len() {
            let result = match &self.plan.actions[self.next_action] {
                BrowserAction::Navigate { url } => self.page.navigate(url),
                BrowserAction::Click { selector } => self.page.click(selector),
                BrowserAction::Type { selector, text } => self.page.type_text(selector, text),
                BrowserAction::Wait { milliseconds } => self.page.wait(*milliseconds),
                BrowserAction::Screenshot => self.page.screenshot(),
            };
            if let Err(e) = result {
                self.error = Some(e.clone());
                self.state = AgentState::Failed;
                return Err(e);
            }
            self.next_action += 1;
        }
        self.state = AgentState::Completed;
        Ok(self.snapshot())
    }
    pub fn verify(&mut self, expected_url: Option<&str>) -> Result<MockSnapshot, String> {
        if self.state != AgentState::Completed {
            return Err("agent has not completed".into());
        }
        if expected_url.is_some_and(|url| self.snapshot().url != url) {
            self.state = AgentState::Failed;
            return Err("verification failed".into());
        }
        self.state = AgentState::Verified;
        Ok(self.snapshot())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn plan(action: BrowserAction) -> BrowserPlan {
        BrowserPlan {
            actions: vec![action],
            timeout_ms: 30_000,
        }
    }
    #[test]
    fn allows_facebook_only() {
        assert!(validate_plan(&plan(BrowserAction::Navigate {
            url: "https://www.facebook.com/me".into()
        }))
        .is_ok());
    }
    #[test]
    fn rejects_subdomains_and_http() {
        for url in [
            "http://facebook.com",
            "https://evil.facebook.com",
            "https://facebook.com.evil.test",
            "javascript:alert(1)",
        ] {
            assert_eq!(
                validate_plan(&plan(BrowserAction::Navigate { url: url.into() })),
                Err(ValidationError::InvalidUrl)
            );
        }
    }
    #[test]
    fn rejects_script_and_unknown_actions() {
        assert_eq!(
            validate_plan(&plan(BrowserAction::Click {
                selector: "javascript:alert(1)".into()
            })),
            Err(ValidationError::UnsafeSelector)
        );
        assert!(serde_json::from_str::<BrowserAction>(
            r#"{"type":"evaluate","script":"alert(1)"}"#
        )
        .is_err());
    }
    #[test]
    fn enforces_limits() {
        let p = BrowserPlan {
            actions: vec![BrowserAction::Wait {
                milliseconds: 30_001,
            }],
            timeout_ms: 30_000,
        };
        assert_eq!(validate_plan(&p), Err(ValidationError::WaitTooLong));
    }

    #[test]
    fn mock_lifecycle_is_deterministic_and_guarded() {
        let plan = BrowserPlan {
            actions: vec![
                BrowserAction::Navigate {
                    url: "https://facebook.com/me".into(),
                },
                BrowserAction::Screenshot,
            ],
            timeout_ms: 30_000,
        };
        let page = MockPlaywrightPage::new("https://facebook.com", vec![]);
        let mut agent = MockBrowserAgent::new(page, plan, true);
        assert_eq!(agent.prepare().unwrap().url, "https://facebook.com");
        assert_eq!(agent.state(), AgentState::AwaitingApproval);
        agent.approve().unwrap();
        agent.complete().unwrap();
        assert_eq!(agent.state(), AgentState::Completed);
        assert!(agent.snapshot().screenshot);
        agent.verify(Some("https://facebook.com/me")).unwrap();
        assert_eq!(agent.state(), AgentState::Verified);
    }

    #[test]
    fn mock_stops_for_manual_action_without_executing() {
        let plan = BrowserPlan {
            actions: vec![BrowserAction::Screenshot],
            timeout_ms: 30_000,
        };
        let mut agent = MockBrowserAgent::new(
            MockPlaywrightPage::new("https://facebook.com", []),
            plan,
            false,
        );
        agent.prepare().unwrap();
        agent.manual_action("login required").unwrap();
        assert_eq!(agent.state(), AgentState::ManualActionRequired);
        assert!(!agent.snapshot().screenshot);
    }
}
