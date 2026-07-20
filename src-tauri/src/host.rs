//! Pure automation-host lease rules. Persistence/concurrency belongs to the repository layer.
use std::time::{Duration, SystemTime};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HostLease {
    pub host_id: String,
    pub expires_at: SystemTime,
}

impl HostLease {
    pub fn is_valid_at(&self, now: SystemTime) -> bool {
        self.expires_at > now
    }
    pub fn can_acquire_at(&self, host_id: &str, now: SystemTime) -> bool {
        self.host_id == host_id || !self.is_valid_at(now)
    }
    pub fn renew(&mut self, host_id: &str, now: SystemTime, ttl: Duration) -> bool {
        if self.host_id != host_id || !self.is_valid_at(now) {
            return false;
        }
        self.expires_at = now + ttl;
        true
    }
    pub fn takeover(&mut self, host_id: &str, now: SystemTime, ttl: Duration) {
        self.host_id = host_id.to_owned();
        self.expires_at = now + ttl;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn t(s: u64) -> SystemTime {
        SystemTime::UNIX_EPOCH + Duration::from_secs(s)
    }
    #[test]
    fn valid_lease_blocks_other_host() {
        let lease = HostLease {
            host_id: "a".into(),
            expires_at: t(100),
        };
        assert!(!lease.can_acquire_at("b", t(99)));
        assert!(lease.can_acquire_at("a", t(99)));
    }
    #[test]
    fn expiry_allows_safe_acquisition_and_renewal_is_owner_only() {
        let mut lease = HostLease {
            host_id: "a".into(),
            expires_at: t(10),
        };
        assert!(lease.can_acquire_at("b", t(10)));
        assert!(!lease.renew("a", t(10), Duration::from_secs(5)));
        lease.takeover("b", t(10), Duration::from_secs(20));
        assert!(lease.renew("b", t(15), Duration::from_secs(30)));
        assert_eq!(lease.expires_at, t(45));
    }
}
