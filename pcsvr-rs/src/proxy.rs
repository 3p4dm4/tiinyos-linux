//! Device proxy for TiinyOS 1.1.0 (PC service capabilities `service-paths-v1`
//! and `device-proxy-v1`).
//!
//! From 1.1.0 the app no longer resolves `*.api.tiiny` itself: it calls
//! `http://127.0.0.1:60000/services/<service>/<path>` (and the guarded form
//! `/device-proxy/v1/services/<service>/<path>`), and the PC service forwards
//! the request to the device's port 80 with the matching virtual host. The
//! service -> host table is the one embedded in Tiiny's own Windows service
//! (pcsvr 1.0.90.20261127, bundled with TiinyOS 1.1.0).
//!
//! Forwarding is a byte splice after a rewritten head: the request line loses
//! the `/services/<service>` prefix, `Host` becomes the device name, and the
//! upstream connection is `Connection: close` (or kept as an upgrade for
//! websockets). Bodies, chunked encoding, server-sent events and websocket
//! frames pass through untouched and unbuffered. One proxied request per
//! client connection: the client connection closes with the upstream one.

use std::io::{Read, Write};
use std::net::{Shutdown, SocketAddr, TcpStream, ToSocketAddrs};
use std::time::Duration;

use crate::http::Request;

/// `(service, device virtual host)` — Tiiny pcsvr 1.0.90 route table.
pub const ROUTES: &[(&str, &str)] = &[
    ("api", "api.tiiny"),
    ("auth", "auth.api.tiiny"),
    ("model", "p8800.api.tiiny"),
    ("kb", "kb.api.tiiny"),
    ("chat-history", "chat-history.api.tiiny"),
    ("agent-services", "agent-services.api.tiiny"),
    ("connector", "connector.api.tiiny"),
    ("wifi", "wifi.api.tiiny"),
    ("tts", "tts.api.tiiny"),
    ("hardware-upgrade", "hardware-upgrade.api.tiiny"),
    ("title-model", "title-model.api.tiiny"),
    ("backup", "backup.managed.tiiny"),
    ("presenton", "presenton.managed.tiiny"),
    ("managed-model", "tiiny-model.managed.tiiny"),
    ("managed-kb", "kb-service.managed.tiiny"),
    ("managed-compose", "compose-manager.managed.tiiny"),
    ("conversation-service", "conversation-service.managed.tiiny"),
    ("skill-host", "skill-host.managed.tiiny"),
];

pub const CAPABILITIES: &[&str] = &["device-proxy-v1", "service-paths-v1"];

pub const DEVICE_HTTP_PORT: u16 = 80;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
/// Idle limit on either direction. Long enough for a model to think before
/// the first streamed token; a stuck peer still releases the threads.
const IDLE_TIMEOUT: Duration = Duration::from_secs(600);
/// Idle limit for a spliced websocket: quiet sessions are normal there, so it
/// matches the app's own websocket lifetime cap (`server.rs`).
const WS_IDLE_TIMEOUT: Duration = Duration::from_secs(3600);
/// Proxied connections at the same time. Below `max_connections`, so slow or
/// stuck proxied requests cannot take every slot from the app's own requests.
pub const MAX_PROXIED: usize = 64;

/// Percent-decode until stable (a few rounds: `%252e` -> `%2e` -> `.`).
/// Invalid escapes stay as they are.
fn decode_fully(seg: &str) -> String {
    let mut cur = seg.to_string();
    for _ in 0..4 {
        let b = cur.as_bytes();
        let mut out = Vec::with_capacity(b.len());
        let mut i = 0;
        while i < b.len() {
            if b[i] == b'%' && i + 2 < b.len() {
                let hex = std::str::from_utf8(&b[i + 1..i + 3]).ok();
                if let Some(v) = hex.and_then(|h| u8::from_str_radix(h, 16).ok()) {
                    out.push(v);
                    i += 3;
                    continue;
                }
            }
            out.push(b[i]);
            i += 1;
        }
        let next = String::from_utf8_lossy(&out).into_owned();
        if next == cur {
            break;
        }
        cur = next;
    }
    cur
}

/// A path segment that would leave its directory once the device decodes it.
fn unsafe_segment(seg: &str) -> bool {
    let d = decode_fully(seg);
    d == "." || d == ".." || d.contains('/') || d.contains('\\') || d.contains('\0')
}

/// A request the proxy will forward.
#[derive(Debug, PartialEq, Eq)]
pub struct Target {
    pub service: &'static str,
    pub host: &'static str,
    /// path on the device, query string included
    pub path: String,
    /// the guarded `/device-proxy/v1` form
    pub guarded: bool,
}

/// The two OpenAI paths that TiinyOS 1.1.2's desktop agents (opencode,
/// Hermes, KiloCode, ...) reach through the app's own model gateway
/// (`native-agent-model-gateway`): it calls `http://127.0.0.1:60000/v1/models`
/// and `/v1/chat/completions` with the device key and `X-Device-Id`. They go
/// to the `api` service, as the app's own chat does
/// (`/services/api/v1/chat/completions`); the path is kept as it is.
pub const AGENT_MODEL_PATHS: &[&str] = &["/v1/models", "/v1/chat/completions"];

fn agent_model_target(path: &str, query: &str) -> Option<Target> {
    if !AGENT_MODEL_PATHS.contains(&path) {
        return None;
    }
    let &(service, host) = ROUTES.iter().find(|(s, _)| *s == "api")?;
    let path = if query.is_empty() {
        path.to_string()
    } else {
        format!("{path}?{query}")
    };
    Some(Target {
        service,
        host,
        path,
        guarded: false,
    })
}

/// Map `/services/<svc>/<rest>` or `/device-proxy/v1/services/<svc>/<rest>`,
/// plus the desktop agents' `/v1/models` and `/v1/chat/completions`.
/// `None` = not a proxy path; `Some(Err)` = a proxy path that must be refused.
pub fn target(path: &str, query: &str) -> Option<Result<Target, &'static str>> {
    if let Some(t) = agent_model_target(path, query) {
        return Some(Ok(t));
    }
    let (rest, guarded) = if let Some(r) = path.strip_prefix("/device-proxy/v1/services/") {
        (r, true)
    } else {
        (path.strip_prefix("/services/")?, false)
    };
    let (svc, tail) = match rest.find('/') {
        Some(i) => (&rest[..i], &rest[i..]),
        None => (rest, "/"),
    };
    let Some(&(service, host)) = ROUTES.iter().find(|(s, _)| *s == svc) else {
        return Some(Err("unknown service"));
    };
    let bad = tail.contains("//") || tail.contains('\\') || tail.split('/').any(unsafe_segment);
    if bad {
        return Some(Err("invalid path"));
    }
    let path = if query.is_empty() {
        tail.to_string()
    } else {
        format!("{tail}?{query}")
    };
    Some(Ok(Target {
        service,
        host,
        path,
        guarded,
    }))
}

pub fn is_upgrade(req: &Request) -> bool {
    req.header("upgrade").is_some()
        && req
            .header("connection")
            .map(|c| c.to_ascii_lowercase().contains("upgrade"))
            .unwrap_or(false)
}

/// A CORS preflight (`OPTIONS` + `Access-Control-Request-Method`). The app's
/// renderer (origin `tiiny-app://desktop`) sends one before most calls; several
/// device services answer it with 401 and no CORS headers, which blocks the
/// real request, so the PC service answers it itself.
pub fn is_preflight(req: &Request) -> bool {
    req.method == "OPTIONS" && req.header("access-control-request-method").is_some()
}

/// 204 reply to a preflight: echo the origin and the requested headers.
pub fn preflight_response(req: &Request) -> Vec<u8> {
    let origin = req
        .header("origin")
        .filter(|o| !o.is_empty())
        .unwrap_or("*");
    let headers = req
        .header("access-control-request-headers")
        .filter(|h| !h.is_empty())
        .unwrap_or("Authorization, Content-Type, Accept");
    let safe = |v: &str| !v.chars().any(|c| c == '\r' || c == '\n');
    let origin = if safe(origin) { origin } else { "*" };
    let headers = if safe(headers) {
        headers
    } else {
        "Authorization, Content-Type, Accept"
    };
    format!(
        "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: {origin}\r\nAccess-Control-Allow-Credentials: true\r\nAccess-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS\r\nAccess-Control-Allow-Headers: {headers}\r\nAccess-Control-Max-Age: 600\r\nVary: Origin\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
    )
    .into_bytes()
}

/// The head sent upstream: same method, version and headers, with the path
/// rewritten, `Host` set to the device name and the hop-by-hop `Connection`
/// replaced (close, or upgrade for websockets).
pub fn upstream_head(req: &Request, t: &Target) -> Vec<u8> {
    let upgrade = is_upgrade(req);
    let mut out = format!("{} {} {}\r\n", req.method, t.path, req.version);
    out.push_str(&format!("Host: {}\r\n", t.host));
    for (k, v) in &req.headers {
        let lk = k.to_ascii_lowercase();
        if matches!(
            lk.as_str(),
            "host" | "connection" | "keep-alive" | "proxy-connection"
        ) {
            continue;
        }
        out.push_str(&format!("{k}: {v}\r\n"));
    }
    out.push_str(if upgrade {
        "Connection: Upgrade\r\n"
    } else {
        "Connection: close\r\n"
    });
    out.push_str("\r\n");
    out.into_bytes()
}

fn connect(ip: &str, port: u16) -> std::io::Result<TcpStream> {
    let addrs: Vec<SocketAddr> = (ip, port).to_socket_addrs()?.collect();
    let mut last = std::io::Error::new(std::io::ErrorKind::NotFound, "no address");
    for a in addrs {
        match TcpStream::connect_timeout(&a, CONNECT_TIMEOUT) {
            Ok(s) => return Ok(s),
            Err(e) => last = e,
        }
    }
    Err(last)
}

/// Copy until EOF or error, then half-close the destination.
fn pump(mut from: TcpStream, mut to: TcpStream) -> u64 {
    let mut buf = [0u8; 16 * 1024];
    let mut total = 0u64;
    loop {
        match from.read(&mut buf) {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                if to.write_all(&buf[..n]).is_err() {
                    break;
                }
                total += n as u64;
            }
        }
    }
    let _ = to.shutdown(Shutdown::Write);
    total
}

/// Forward one request: `head` is the rewritten request head, `early` the
/// body bytes already read from the client. Returns `Err` (nothing sent to
/// the client yet) when the device cannot be reached.
pub fn forward(
    client: TcpStream,
    head: &[u8],
    early: &[u8],
    device_ip: &str,
    port: u16,
    websocket: bool,
) -> std::io::Result<()> {
    let idle = if websocket {
        WS_IDLE_TIMEOUT
    } else {
        IDLE_TIMEOUT
    };
    let upstream = connect(device_ip, port)?;
    upstream.set_read_timeout(Some(idle))?;
    upstream.set_write_timeout(Some(idle))?;
    client.set_read_timeout(Some(idle))?;
    client.set_write_timeout(Some(idle))?;
    {
        let mut u = &upstream;
        u.write_all(head)?;
        if !early.is_empty() {
            u.write_all(early)?;
        }
    }
    // client -> device on a helper thread, device -> client here; whichever
    // side ends first shuts the other down so both threads return
    let (c_in, u_out) = (client.try_clone()?, upstream.try_clone()?);
    let up = std::thread::Builder::new()
        .stack_size(64 * 1024)
        .spawn(move || pump(c_in, u_out))?;
    pump(upstream.try_clone()?, client.try_clone()?);
    let _ = client.shutdown(Shutdown::Both);
    let _ = upstream.shutdown(Shutdown::Both);
    let _ = up.join();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::http::parse_request;
    use std::net::TcpListener;

    #[test]
    fn maps_agent_model_paths_to_api() {
        let t = target("/v1/chat/completions", "").unwrap().unwrap();
        assert_eq!(
            (t.service, t.host, t.path.as_str(), t.guarded),
            ("api", "api.tiiny", "/v1/chat/completions", false)
        );
        let t = target("/v1/models", "a=1").unwrap().unwrap();
        assert_eq!((t.host, t.path.as_str()), ("api.tiiny", "/v1/models?a=1"));
        // only those two: other /v1 paths and near misses are not proxied
        for p in [
            "/v1/embeddings",
            "/v1/models/",
            "/v1/chat/completions/x",
            "/v1/../v1/models",
            "/v1",
            "/devices",
        ] {
            assert_eq!(target(p, ""), None, "{p}");
        }
    }

    #[test]
    fn agent_chat_head_keeps_key_and_device() {
        let req = parse_request(
            b"POST /v1/chat/completions HTTP/1.1\r\nHost: 127.0.0.1:60000\r\nAuthorization: Bearer k\r\nX-Device-Id: d1\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n",
        )
        .unwrap();
        let t = target(&req.path, &req.query).unwrap().unwrap();
        let head = String::from_utf8(upstream_head(&req, &t)).unwrap();
        assert!(head.starts_with("POST /v1/chat/completions HTTP/1.1\r\nHost: api.tiiny\r\n"));
        assert!(head.contains("Authorization: Bearer k\r\n"));
        assert!(head.contains("X-Device-Id: d1\r\n"));
    }

    #[test]
    fn maps_services_and_strips_prefix() {
        let t = target("/services/auth/api/v1/connect", "")
            .unwrap()
            .unwrap();
        assert_eq!(
            (t.host, t.path.as_str(), t.guarded),
            ("auth.api.tiiny", "/api/v1/connect", false)
        );
        let t = target("/services/model/api/v1/models", "a=1&b=2")
            .unwrap()
            .unwrap();
        assert_eq!(
            (t.host, t.path.as_str()),
            ("p8800.api.tiiny", "/api/v1/models?a=1&b=2")
        );
        let t = target("/device-proxy/v1/services/api/v1/data/state", "")
            .unwrap()
            .unwrap();
        assert_eq!(
            (t.host, t.path.as_str(), t.guarded),
            ("api.tiiny", "/v1/data/state", true)
        );
        let t = target("/services/kb", "").unwrap().unwrap();
        assert_eq!(t.path, "/");
    }

    #[test]
    fn not_a_proxy_path_or_refused() {
        assert_eq!(target("/status", ""), None);
        assert_eq!(target("/servicesx/api/x", ""), None);
        assert_eq!(target("/services/nope/x", ""), Some(Err("unknown service")));
        assert_eq!(
            target("/services/api/../secret", ""),
            Some(Err("invalid path"))
        );
        assert_eq!(target("/services/api/a//b", ""), Some(Err("invalid path")));
        assert_eq!(
            target("/services/api/%2E%2E/x", ""),
            Some(Err("invalid path"))
        );
    }

    #[test]
    fn encoded_traversal_refused_after_decoding() {
        // found by the local-model review: each segment is checked decoded
        for p in [
            "/services/api/..%2f..%2fetc%2fpasswd",
            "/services/api/%252e%252e/x",
            "/services/api/a%5c..%5cb",
            "/services/api/%2e%2E/x",
            "/services/api/x%00y",
        ] {
            assert_eq!(target(p, ""), Some(Err("invalid path")), "{p}");
        }
        // ordinary escapes and dots inside a name still pass
        let t = target("/services/api/api/v1/models/a%20b/v1.2..3", "").unwrap();
        assert_eq!(t.unwrap().path, "/api/v1/models/a%20b/v1.2..3");
        assert!(target("/services/api/x%zz", "").unwrap().is_ok());
    }

    #[test]
    fn route_table_matches_official_names() {
        assert_eq!(ROUTES.len(), 18);
        for (svc, host) in ROUTES {
            assert!(host.ends_with(".tiiny"), "{svc}");
        }
    }

    #[test]
    fn head_rewrites_host_and_connection() {
        let req = parse_request(
            b"POST /services/auth/api/v1/connect HTTP/1.1\r\nHost: 127.0.0.1:60000\r\nConnection: keep-alive\r\nContent-Length: 2\r\nX-Device-Id: SN1\r\n\r\n",
        )
        .unwrap();
        let t = target(&req.path, &req.query).unwrap().unwrap();
        let head = String::from_utf8(upstream_head(&req, &t)).unwrap();
        assert!(head.starts_with("POST /api/v1/connect HTTP/1.1\r\nHost: auth.api.tiiny\r\n"));
        assert!(head.contains("Content-Length: 2\r\n"));
        assert!(head.contains("X-Device-Id: SN1\r\n"));
        assert!(head.ends_with("Connection: close\r\n\r\n"));
        assert!(!head.contains("keep-alive"));
        assert!(!head.contains("127.0.0.1:60000"));
    }

    #[test]
    fn preflight_answered_locally_with_cors() {
        let req = parse_request(
            b"OPTIONS /services/agent-services/api/services/apps/metadata HTTP/1.1\r\nOrigin: tiiny-app://desktop\r\nAccess-Control-Request-Method: GET\r\nAccess-Control-Request-Headers: authorization,x-device-id\r\n\r\n",
        )
        .unwrap();
        assert!(is_preflight(&req));
        let r = String::from_utf8(preflight_response(&req)).unwrap();
        assert!(r.starts_with("HTTP/1.1 204 No Content\r\n"));
        assert!(r.contains("Access-Control-Allow-Origin: tiiny-app://desktop\r\n"));
        assert!(r.contains("Access-Control-Allow-Headers: authorization,x-device-id\r\n"));
        // a plain OPTIONS (no preflight header) still goes to the device
        let plain = parse_request(b"OPTIONS /services/api/x HTTP/1.1\r\n\r\n").unwrap();
        assert!(!is_preflight(&plain));
    }

    #[test]
    fn head_keeps_websocket_upgrade() {
        let req = parse_request(
            b"GET /services/model/ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: k\r\n\r\n",
        )
        .unwrap();
        let t = target(&req.path, &req.query).unwrap().unwrap();
        let head = String::from_utf8(upstream_head(&req, &t)).unwrap();
        assert!(head.contains("Upgrade: websocket\r\n"));
        assert!(head.ends_with("Connection: Upgrade\r\n\r\n"));
    }

    /// End to end over real sockets: the fake device sees the rewritten head
    /// and the body, and its streamed answer reaches the client unchanged.
    #[test]
    fn forwards_request_and_streams_response() {
        let dev = TcpListener::bind("127.0.0.1:0").unwrap();
        let dev_port = dev.local_addr().unwrap().port();
        let seen = std::thread::spawn(move || {
            let (mut s, _) = dev.accept().unwrap();
            let mut got = Vec::new();
            let mut buf = [0u8; 4096];
            while !got.windows(4).any(|w| w == b"\r\n\r\n") || !got.ends_with(b"{}") {
                let n = s.read(&mut buf).unwrap();
                if n == 0 {
                    break;
                }
                got.extend_from_slice(&buf[..n]);
            }
            s.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\n\r\ndata: 1\n\n")
                .unwrap();
            std::thread::sleep(Duration::from_millis(50));
            s.write_all(b"data: 2\n\n").unwrap();
            String::from_utf8(got).unwrap()
        });

        let front = TcpListener::bind("127.0.0.1:0").unwrap();
        let front_port = front.local_addr().unwrap().port();
        let client = std::thread::spawn(move || {
            let mut c = TcpStream::connect(("127.0.0.1", front_port)).unwrap();
            c.write_all(b"POST /services/model/v1/chat HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 2\r\n\r\n{}").unwrap();
            let mut out = String::new();
            c.read_to_string(&mut out).unwrap();
            out
        });
        let (s, _) = front.accept().unwrap();
        let mut raw = Vec::new();
        let mut buf = [0u8; 4096];
        let mut r = s.try_clone().unwrap();
        while !raw.windows(4).any(|w| w == b"\r\n\r\n") {
            let n = r.read(&mut buf).unwrap();
            raw.extend_from_slice(&buf[..n]);
        }
        let end = raw.windows(4).position(|w| w == b"\r\n\r\n").unwrap() + 4;
        let req = parse_request(&raw[..end]).unwrap();
        let t = target(&req.path, &req.query).unwrap().unwrap();
        forward(
            s,
            &upstream_head(&req, &t),
            &raw[end..],
            "127.0.0.1",
            dev_port,
            false,
        )
        .unwrap();

        let upstream_saw = seen.join().unwrap();
        assert!(upstream_saw.starts_with("POST /v1/chat HTTP/1.1\r\nHost: p8800.api.tiiny\r\n"));
        assert!(upstream_saw.ends_with("\r\n\r\n{}"));
        let got = client.join().unwrap();
        assert!(got.starts_with("HTTP/1.1 200 OK\r\n"));
        assert!(got.ends_with("data: 1\n\ndata: 2\n\n"));
    }

    #[test]
    fn unreachable_device_is_an_error_before_any_reply() {
        let closed = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = closed.local_addr().unwrap().port();
        drop(closed);
        let front = TcpListener::bind("127.0.0.1:0").unwrap();
        let fp = front.local_addr().unwrap().port();
        let _c = TcpStream::connect(("127.0.0.1", fp)).unwrap();
        let (s, _) = front.accept().unwrap();
        assert!(forward(s, b"GET / HTTP/1.1\r\n\r\n", b"", "127.0.0.1", port, false).is_err());
    }
}
