use sha2::{Digest, Sha256};
use zeroize::{Zeroize, ZeroizeOnDrop};

use super::PrivateHistoryError;
use crate::chat_cache::Key;
use crate::hex::hex;

const LEN: usize = 15;
const GROUP: usize = 4;
/// No I, L, O or U, which are easily misread.
const ALPHABET: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/// 120 random bits, written down as six groups of four characters.
#[derive(Clone, Zeroize, ZeroizeOnDrop)]
#[cfg_attr(test, derive(Debug, PartialEq, Eq))]
pub struct Secret([u8; LEN]);

impl Secret {
	pub fn generate() -> Result<Self, PrivateHistoryError> {
		let mut bytes = [0u8; LEN];
		getrandom::fill(&mut bytes).map_err(|_| PrivateHistoryError::Failed)?;
		Ok(Self(bytes))
	}

	pub fn from_bytes(bytes: &[u8]) -> Option<Self> {
		bytes.try_into().ok().map(Self)
	}

	pub fn as_bytes(&self) -> &[u8] {
		&self.0
	}

	pub fn key(&self) -> Key {
		let mut digest = Sha256::new();
		digest.update(b"open-grind private history 1");
		digest.update(self.0);
		digest.finalize().into()
	}

	/// For what is sealed without Face ID. It does not lead back to the secret.
	pub fn archive_key(&self) -> Key {
		let mut digest = Sha256::new();
		digest.update(b"open-grind archive 1");
		digest.update(self.0);
		digest.finalize().into()
	}

	/// A keyed file name, so that the files do not tell what they are.
	pub fn name_of(&self, id: &str) -> String {
		let mut digest = Sha256::new();
		digest.update(self.key());
		digest.update(id.as_bytes());
		hex(&digest.finalize())
	}

	pub fn code(&self) -> String {
		let mut code = String::new();
		for (index, value) in five_bit_values(&self.0).enumerate() {
			if index > 0 && index % GROUP == 0 {
				code.push('-');
			}
			code.push(char::from(ALPHABET[usize::from(value)]));
		}
		code
	}

	pub fn from_code(code: &str) -> Option<Self> {
		let mut bytes = [0u8; LEN];
		let mut bits = 0;
		for typed in code.chars() {
			let letter = match typed.to_ascii_uppercase() {
				'O' => '0',
				'I' | 'L' => '1',
				'-' => continue,
				space if space.is_whitespace() => continue,
				other => other,
			};
			let value = ALPHABET
				.iter()
				.position(|known| char::from(*known) == letter)?;
			for bit in (0..5).rev() {
				let byte = bytes.get_mut(bits / 8)?;
				*byte |= u8::from(value >> bit & 1 == 1) << (7 - bits % 8);
				bits += 1;
			}
		}
		(bits == LEN * 8).then_some(Self(bytes))
	}
}

fn five_bit_values(bytes: &[u8; LEN]) -> impl Iterator<Item = u8> + '_ {
	(0..LEN * 8).step_by(5).map(|start| {
		(start..start + 5).fold(0, |value, bit| {
			value << 1 | (bytes[bit / 8] >> (7 - bit % 8) & 1)
		})
	})
}
