use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::time::{Duration, Instant};

const OFFERED_FOR: Duration = Duration::from_secs(25);
/// Safari asks once to look and once more to load.
const AFTER_TAKEN: Duration = Duration::from_secs(8);
const LONGEST_REQUEST: usize = 8 * 1024;
const PATIENCE: Duration = Duration::from_secs(2);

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
		let mut until = Instant::now() + OFFERED_FOR;
		while Instant::now() < until {
			match self.listener.accept() {
				Ok((stream, _)) => {
					if self.answer(stream).unwrap_or(false) {
						until = until.min(Instant::now() + AFTER_TAKEN);
					}
				}
				Err(error) if error.kind() == io::ErrorKind::WouldBlock => {
					std::thread::sleep(Duration::from_millis(50));
				}
				Err(_) => return,
			}
		}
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
		assert!(ask(&address, "/").starts_with("HTTP/1.1 404"));
		let answer = ask(&address, &format!("/{path}"));
		assert!(answer.contains("application/x-apple-aspen-config"));
		assert!(answer.ends_with("the profile"));
	}
}
