//! One phone number from the contacts of the phone. iOS shows its own window
//! and hands over only what was chosen, so the app needs no permission and
//! never sees the address book.

#[cfg(target_os = "ios")]
mod ios;

use tauri::AppHandle;

use crate::private_history::{Outcome, PrivateHistoryError};

/// None when the window was closed without choosing.
#[tauri::command]
pub async fn contact_number_pick(app: AppHandle) -> Outcome<Option<String>> {
	#[cfg(target_os = "ios")]
	return ios::pick(&app).await;
	#[cfg(not(target_os = "ios"))]
	{
		let _ = app;
		Err(PrivateHistoryError::Failed)
	}
}
