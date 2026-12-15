// 다섯 앱(donote, dogroo, donoti, docook, doquiz) 공통 사본 - 고칠 때 다섯 곳을 같이 고친다.
//
// node `argon2` 0.41 기본값과 같은 argon2id (m=65536, t=3, p=4, 출력 32바이트, salt 16바이트).
// 기존 해시는 PHC 문자열의 파라미터대로 검증된다. CPU 와 메모리를 쓰므로 blocking 스레드에서 동시에 SLOTS 개까지.
//
// 로그인 실패는 접속 주소마다 세고, FREE_FAILURES 번을 넘으면 다음 시도를 그만큼 늦게 받는다.
// 같은 주소의 시도는 하나씩 차례로 받는다. 아이디는 잠그지 않는다.
use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};

use argon2::password_hash::{PasswordHasher, PasswordVerifier};
use argon2::{Algorithm, Argon2, Params, Version};
use tokio::sync::{OwnedMutexGuard, Semaphore};

const SLOTS: usize = 2;
static RUNNING: Semaphore = Semaphore::const_new(SLOTS);

/// 없는 아이디도 같은 검사를 거치게 하는 해시 (아무도 모르는 비밀번호, 같은 파라미터)
const ABSENT: &str = "$argon2id$v=19$m=65536,t=3,p=4$DWSSMhRnAb8ulWwB8dZ95g$cGjYI+BnaKgNRzdA3ZyvRYdv8G8Pvq/oUCH7nJC/Dek";

const FREE_FAILURES: u32 = 5;
const MAX_DELAY: Duration = Duration::from_secs(10);
/// 마지막 실패에서 이만큼 지나면 잊는다
const FORGET: Duration = Duration::from_secs(15 * 60);
const MAX_ADDRS: usize = 10_000;
/// 한 주소에서 차례를 기다릴 수 있는 시도 수 (차례를 쥔 것 포함)
const MAX_WAITING: usize = 4;

struct Failures {
    count: u32,
    last: Instant,
}

static FAILED: LazyLock<Mutex<HashMap<String, Failures>>> = LazyLock::new(Default::default);

type Gate = Arc<tokio::sync::Mutex<()>>;

/// 주소마다 지금 시도 중이거나 기다리는 차례. 아무도 없으면 지운다
static GATES: LazyLock<Mutex<HashMap<String, Gate>>> = LazyLock::new(Default::default);

/// 이 주소의 차례. 검사 결과를 failed 나 succeeded 로 적을 때까지 쥐고 있는다
#[must_use]
pub struct Turn {
    addr: String,
    guard: Option<OwnedMutexGuard<()>>,
}

impl Drop for Turn {
    fn drop(&mut self) {
        let mut gates = GATES.lock().unwrap_or_else(|e| e.into_inner());
        drop(self.guard.take());
        if gates
            .get(&self.addr)
            .is_some_and(|g| Arc::strong_count(g) == 1)
        {
            gates.remove(&self.addr);
        }
    }
}

fn hasher() -> Argon2<'static> {
    Argon2::new(
        Algorithm::Argon2id,
        Version::V0x13,
        Params::new(65536, 3, 4, Some(32)).expect("argon2 params"),
    )
}

pub fn hash_sync(plain: &str) -> String {
    let mut salt = [0u8; 16];
    rand::fill(&mut salt);
    hasher()
        .hash_password_with_salt(plain.as_bytes(), &salt)
        .expect("argon2 hash")
        .to_string()
}

pub fn verify_sync(hash: &str, plain: &str) -> bool {
    // 해시 문자열의 m/t/p 를 따른다 (Argon2::default 로 검증해도 파라미터는 해시에서 읽음)
    Argon2::default()
        .verify_password(plain.as_bytes(), hash)
        .is_ok()
}

pub async fn hash(plain: String) -> String {
    let _slot = RUNNING.acquire().await.expect("password slots");
    tokio::task::spawn_blocking(move || hash_sync(&plain))
        .await
        .expect("argon2 task")
}

pub async fn verify(hash: String, plain: String) -> bool {
    let _slot = RUNNING.acquire().await.expect("password slots");
    tokio::task::spawn_blocking(move || verify_sync(&hash, &plain))
        .await
        .unwrap_or(false)
}

/// 없는 아이디도 같은 검사를 거친다. 늘 false
pub async fn verify_absent(plain: String) -> bool {
    verify(ABSENT.to_string(), plain).await;
    false
}

fn delay_for(count: u32) -> Duration {
    match count.checked_sub(FREE_FAILURES) {
        None | Some(0) => Duration::ZERO,
        Some(n) => Duration::from_secs(1u64 << (n - 1).min(10)).min(MAX_DELAY),
    }
}

/// 이 주소의 차례를 받고, 앞선 실패만큼 기다린다. 이미 MAX_WAITING 개가 기다리면 None
pub async fn wait_turn(addr: &str) -> Option<Turn> {
    let gate = {
        let mut gates = GATES.lock().unwrap_or_else(|e| e.into_inner());
        let gate = gates.entry(addr.to_string()).or_default();
        // 표가 하나를 쥐고 있다
        if Arc::strong_count(gate) > MAX_WAITING {
            return None;
        }
        gate.clone()
    };
    let turn = Turn {
        addr: addr.to_string(),
        guard: Some(gate.lock_owned().await),
    };
    let delay = {
        let mut failed = FAILED.lock().unwrap_or_else(|e| e.into_inner());
        match failed.get(addr) {
            Some(f) if f.last.elapsed() >= FORGET => {
                failed.remove(addr);
                Duration::ZERO
            }
            Some(f) => delay_for(f.count),
            None => Duration::ZERO,
        }
    };
    if !delay.is_zero() {
        tokio::time::sleep(delay).await;
    }
    Some(turn)
}

pub fn failed(addr: &str) {
    let mut failed = FAILED.lock().unwrap_or_else(|e| e.into_inner());
    if !failed.contains_key(addr) && failed.len() >= MAX_ADDRS {
        failed.retain(|_, f| f.last.elapsed() < FORGET);
        if failed.len() >= MAX_ADDRS {
            return;
        }
    }
    let f = failed.entry(addr.to_string()).or_insert(Failures {
        count: 0,
        last: Instant::now(),
    });
    f.count = f.count.saturating_add(1);
    f.last = Instant::now();
}

pub fn succeeded(addr: &str) {
    FAILED
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .remove(addr);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_and_format() {
        let h = hash_sync("pw1234");
        assert!(h.starts_with("$argon2id$v=19$m=65536,t=3,p=4$"));
        assert!(verify_sync(&h, "pw1234"));
        assert!(!verify_sync(&h, "nope"));
        assert!(!verify_sync("garbage", "pw1234"));
    }

    #[test]
    fn absent_hash_has_same_params() {
        assert!(ABSENT.starts_with("$argon2id$v=19$m=65536,t=3,p=4$"));
        assert!(!verify_sync(ABSENT, ""));
    }

    #[test]
    fn delay_grows_after_free_failures() {
        let secs: Vec<u64> = (0..=12).map(|n| delay_for(n).as_secs()).collect();
        assert_eq!(secs, [0, 0, 0, 0, 0, 0, 1, 2, 4, 8, 10, 10, 10]);
    }

    #[tokio::test]
    async fn same_address_waits_for_turn() {
        let addr = "test:turn";
        let first = wait_turn(addr).await.unwrap();
        let waiting: Vec<_> = (1..MAX_WAITING)
            .map(|_| tokio::spawn(async move { wait_turn(addr).await.is_some() }))
            .collect();
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(waiting.iter().all(|w| !w.is_finished()));
        assert!(wait_turn(addr).await.is_none());
        drop(first);
        for w in waiting {
            assert!(w.await.unwrap());
        }
        assert!(!GATES.lock().unwrap().contains_key(addr));
    }
}
