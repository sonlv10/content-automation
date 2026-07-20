//! Pure fixed-hour scheduling policy. Runtime timers and publication adapters live outside this module.
use std::time::{Duration, SystemTime};

pub const HOUR: Duration = Duration::from_secs(60 * 60);

pub trait Clock {
    fn now(&self) -> SystemTime;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FakeClock {
    now: SystemTime,
}

impl FakeClock {
    pub fn new(now: SystemTime) -> Self {
        Self { now }
    }
    pub fn advance(&mut self, by: Duration) {
        self.now += by;
    }
}

impl Clock for FakeClock {
    fn now(&self) -> SystemTime {
        self.now
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Check {
    pub slot: SystemTime,
    pub startup: bool,
}

#[derive(Debug, Default)]
pub struct HourlyScheduler {
    last_slot: Option<SystemTime>,
    startup_done: bool,
}

impl HourlyScheduler {
    pub fn new() -> Self {
        Self::default()
    }

    /// Runs exactly once for the process startup, irrespective of the current minute.
    pub fn startup_check(&mut self, now: SystemTime) -> Option<Check> {
        if self.startup_done {
            return None;
        }
        self.startup_done = true;
        self.last_slot = Some(hour_slot(now));
        Some(Check {
            slot: hour_slot(now),
            startup: true,
        })
    }

    /// Returns one check when entering a new fixed UTC hour. Repeated calls are no-ops.
    pub fn hourly_check(&mut self, now: SystemTime) -> Option<Check> {
        let slot = hour_slot(now);
        if self.last_slot == Some(slot) {
            return None;
        }
        self.last_slot = Some(slot);
        Some(Check {
            slot,
            startup: false,
        })
    }

    pub fn reset(&mut self) {
        *self = Self::default();
    }
}

pub fn hour_slot(now: SystemTime) -> SystemTime {
    let seconds = now
        .duration_since(SystemTime::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    SystemTime::UNIX_EPOCH + Duration::from_secs(seconds / HOUR.as_secs() * HOUR.as_secs())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn t(seconds: u64) -> SystemTime {
        SystemTime::UNIX_EPOCH + Duration::from_secs(seconds)
    }

    #[test]
    fn startup_is_immediate_and_at_most_once() {
        let mut clock = FakeClock::new(t(3_725));
        let mut scheduler = HourlyScheduler::new();
        assert!(scheduler.startup_check(clock.now()).is_some());
        assert!(scheduler.startup_check(clock.now()).is_none());
        assert!(scheduler.hourly_check(clock.now()).is_none());
        clock.advance(Duration::from_secs(3_600));
        assert!(scheduler.hourly_check(clock.now()).is_some());
        assert!(scheduler.hourly_check(clock.now()).is_none());
    }

    #[test]
    fn checks_only_once_per_hour_boundary_even_when_polled_often() {
        let mut clock = FakeClock::new(t(3_599));
        let mut scheduler = HourlyScheduler::new();
        assert!(scheduler.hourly_check(clock.now()).is_some());
        assert!(scheduler.hourly_check(clock.now()).is_none());
        clock.advance(Duration::from_secs(1));
        assert!(scheduler.hourly_check(clock.now()).is_some());
        clock.advance(Duration::from_secs(1_800));
        assert!(scheduler.hourly_check(clock.now()).is_none());
    }
}
