//! Development and demo builds off iOS have no Face ID to ask.

use super::{Outcome, PrivateHistoryError, Protection};
use crate::error::AppError;
use crate::storage::PrivateHistoryKeyStorage;

impl From<AppError> for PrivateHistoryError {
	fn from(_: AppError) -> Self {
		Self::Failed
	}
}

pub fn load() -> Outcome<Vec<u8>> {
	PrivateHistoryKeyStorage::load()?.ok_or(PrivateHistoryError::KeyLost)
}

pub fn save(secret: &[u8], _protection: Protection) -> Outcome<()> {
	Ok(PrivateHistoryKeyStorage::save(secret)?)
}

pub fn delete() -> Outcome<()> {
	Ok(PrivateHistoryKeyStorage::delete()?)
}
