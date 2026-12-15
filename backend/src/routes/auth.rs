use serde_json::{Value, json};

use crate::core::app::{AppError, HResult, Reply, Req, Routes, require_auth};
use crate::core::{db, password, session};
use crate::params;

/// `const { username, password } = req.body` - body 가 undefined/null 이면 TypeError
pub fn destructure(req: &Req, first: &str) -> Result<(Option<Value>, Option<Value>), AppError> {
    match req.body() {
        None => Err(AppError::type_error(format!(
            "Cannot destructure property '{first}' of 'req.body' as it is undefined."
        ))),
        Some(Value::Null) => Err(AppError::type_error(format!(
            "Cannot destructure property '{first}' of 'req.body' as it is null."
        ))),
        Some(Value::Object(m)) => Ok((m.get("username").cloned(), m.get("password").cloned())),
        Some(_) => Ok((None, None)),
    }
}

async fn login(req: Req) -> HResult {
    let (username, password) = destructure(&req, "username")?;
    let addr = req.client_ip().unwrap_or_default();
    let Some(_turn) = password::wait_turn(&addr).await else {
        return Ok(Reply::error(429, "too_many_attempts"));
    };
    let user = {
        let c = db::conn();
        db::get(
            &c,
            "SELECT id, username, password_hash FROM users WHERE username = ?",
            &db::js_arg(username.as_ref()),
        )?
    };
    // 없는 아이디도 같은 검사를 거친다
    let ok = match (&user, password) {
        (_, Some(Value::String(pw))) if !pw.is_empty() => match &user {
            Some(u) => {
                let hash = db::text(u, "password_hash").unwrap_or("").to_string();
                password::verify(hash, pw).await
            }
            None => password::verify_absent(pw).await,
        },
        _ => false,
    };
    let Some(user) = user.filter(|_| ok) else {
        password::failed(&addr);
        return Ok(Reply::error(401, "invalid_credentials"));
    };
    password::succeeded(&addr);
    let old = req.with_session(|s| s.as_mut().map(|s| s.regenerate()));
    if let Some(old) = old {
        tokio::task::spawn_blocking(move || session::forget(&old))
            .await
            .map_err(|e| AppError::internal(e.to_string()))??;
    }
    req.with_session(|s| {
        if let Some(s) = s {
            s.set("userId", user["id"].clone());
        }
    });
    Ok(Reply::ok(
        json!({ "id": user["id"], "username": user["username"] }),
    ))
}

async fn logout(req: Req) -> HResult {
    let s = req.with_session(|s| s.take());
    if let Some(s) = s {
        session::destroy(&s)?;
    }
    Ok(Reply::ok(json!({ "ok": true })))
}

async fn me(req: Req) -> HResult {
    let c = db::conn();
    match db::get(
        &c,
        "SELECT id, username FROM users WHERE id = ?",
        params![req.user_id()],
    )? {
        Some(u) => Ok(Reply::ok(Value::Object(u))),
        None => Ok(Reply::error(401, "unauthorized")),
    }
}

pub fn register(r: &mut Routes) {
    let p = "/api/auth";
    r.add("POST", p, "/login", None, login);
    r.add("POST", p, "/logout", Some(require_auth), logout);
    r.add("GET", p, "/me", Some(require_auth), me);
}
