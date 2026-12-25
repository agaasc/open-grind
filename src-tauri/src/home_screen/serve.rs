use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

/// iOS gives an app behind another one about 30 seconds.
const OFFERED_FOR: Duration = Duration::from_secs(28);
/// Safari asks once to look and once more to load.
const AFTER_TAKEN: Duration = Duration::from_secs(8);
const LONGEST_REQUEST: usize = 8 * 1024;
const PATIENCE: Duration = Duration::from_secs(5);
/// How a TLS connection begins. Safari tries that first, and only once it is
/// refused, asks again without it.
const TLS_HANDSHAKE: u8 = 0x16;

/// One file, for a short time, on this device only, at an address nobody can guess.
pub struct Offer {
	listener: TcpListener,
	address: String,
	path: String,
	content: String,
}

impl Offer {
	pub fn new(content: String) -> io::Result<Self> {
		let mut secret = [0u8; 16];
		getrandom::fill(&mut secret).map_err(io::Error::other)?;
		let secret = secret.map(|byte| format!("{byte:02x}")).concat();
		let path = format!("/{secret}/icon.mobileconfig");
		let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?;
		listener.set_nonblocking(true)?;
		let address = format!("http://{}{path}", listener.local_addr()?);
		Ok(Self {
			listener,
			address,
			path,
			content,
		})
	}

	#[cfg_attr(not(any(target_os = "ios", test)), allow(dead_code))]
	pub fn address(&self) -> &str {
		&self.address
	}

	#[cfg_attr(not(any(target_os = "ios", test)), allow(dead_code))]
	pub fn until_taken(&self) {
		let taken = AtomicBool::new(false);
		let mut until = Instant::now() + OFFERED_FOR;
		// Safari also opens connections that it never uses, so none may hold
		// up another one.
		std::thread::scope(|scope| {
			while Instant::now() < until {
				match self.listener.accept() {
					Ok((stream, _)) => {
						scope.spawn(|| {
							if self.answer(stream).unwrap_or(false) {
								taken.store(true, Ordering::SeqCst);
							}
						});
					}
					Err(error) if error.kind() == io::ErrorKind::WouldBlock => {
						std::thread::sleep(Duration::from_millis(50));
					}
					Err(_) => return,
				}
				if taken.swap(false, Ordering::SeqCst) {
					until = until.min(Instant::now() + AFTER_TAKEN);
				}
			}
		});
	}

	fn answer(&self, mut stream: TcpStream) -> io::Result<bool> {
		stream.set_nonblocking(false)?;
		stream.set_read_timeout(Some(PATIENCE))?;
		stream.set_write_timeout(Some(PATIENCE))?;
		let mut request = Vec::new();
		let mut part = [0u8; 1024];
		while !request.windows(4).any(|end| end == b"\r\n\r\n")
			&& request.len() < LONGEST_REQUEST
		{
			match stream.read(&mut part)? {
				0 => break,
				_ if request.is_empty() && part[0] == TLS_HANDSHAKE => {
					return Ok(false);
				}
				read => request.extend_from_slice(&part[..read]),
			}
		}
		let request = String::from_utf8_lossy(&request);
		let mut words = request.split_whitespace();
		let (method, path) = (words.next(), words.next());
		if path != Some(self.path.as_str())
			|| !matches!(method, Some("GET" | "HEAD"))
		{
			stream.write_all(
				b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
			)?;
			return Ok(false);
		}
		write!(
			stream,
			"HTTP/1.1 200 OK\r\nContent-Type: application/x-apple-aspen-config\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
			self.content.len()
		)?;
		if method == Some("GET") {
			stream.write_all(self.content.as_bytes())?;
			return Ok(true);
		}
		Ok(false)
	}
}

#[cfg(test)]
mod tests {
	use super::*;

	fn ask(address: &str, path: &str) -> String {
		let host = address
			.trim_start_matches("http://")
			.split('/')
			.next()
			.unwrap();
		let mut stream = TcpStream::connect(host).unwrap();
		write!(stream, "GET {path} HTTP/1.1\r\nHost: {host}\r\n\r\n").unwrap();
		let mut answer = String::new();
		stream.read_to_string(&mut answer).unwrap();
		answer
	}

	#[test]
	fn gives_the_file_only_to_who_knows_the_address() {
		let offer = Offer::new("the profile".to_owned()).unwrap();
		let address = offer.address().to_owned();
		assert!(address.starts_with("http://127.0.0.1:"));
		let path = address.splitn(4, '/').nth(3).unwrap().to_owned();
		std::thread::spawn(move || offer.until_taken());
		// Neither an idle connection nor an attempt at TLS holds it up.
		let host = address.split('/').nth(2).unwrap();
		let _idle = TcpStream::connect(host).unwrap();
		let mut secure = TcpStream::connect(host).unwrap();
		secure.write_all(&[TLS_HANDSHAKE, 3, 1, 2, 0]).unwrap();
		let asked = Instant::now();
		assert_eq!(secure.read(&mut [0; 8]).unwrap_or(0), 0);
		assert!(ask(&address, "/").starts_with("HTTP/1.1 404"));
		assert!(asked.elapsed() < PATIENCE);
		let answer = ask(&address, &format!("/{path}"));
		assert!(answer.contains("application/x-apple-aspen-config"));
		assert!(answer.ends_with("the profile"));
	}
}
