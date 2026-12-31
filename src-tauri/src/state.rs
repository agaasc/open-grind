use std::sync::OnceLock;

use crate::error::AppError;

static SHARED: OnceLock<grindr::GrindrClient> = OnceLock::new();

pub struct AppState {
	pub client: OnceLock<grindr::GrindrClient>,
}

impl AppState {
	pub fn client(&self) -> Result<&grindr::GrindrClient, AppError> {
		// MyMeets has no account, and nothing in it may ask any server.
		if cfg!(feature = "mymeets") {
			return Err(AppError::NotInitialized);
		}
		self.client.get().ok_or(AppError::NotInitialized)
	}
}

#[cfg(any(target_os = "android", target_os = "ios"))]
pub fn shared() -> Option<grindr::GrindrClient> {
	SHARED.get().filter(|_| !cfg!(feature = "mymeets")).cloned()
}

pub fn share(
	build: impl FnOnce() -> grindr::GrindrClient,
) -> grindr::GrindrClient {
	SHARED.get_or_init(build).clone()
}
