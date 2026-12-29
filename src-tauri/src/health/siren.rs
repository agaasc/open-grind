//! The sound of the loud reminder. Made here, so no file has to come along.

const RATE: u32 = 11_025;
/// iOS plays no more than 30 seconds of a notification.
const SECONDS: u32 = 28;

/// Two tones in turn as a WAV file, 16 bits, one channel.
pub fn wav() -> Vec<u8> {
	let count = RATE * SECONDS;
	let bytes = count * 2;
	let mut file = Vec::with_capacity(44 + bytes as usize);
	file.extend_from_slice(b"RIFF");
	file.extend_from_slice(&(36 + bytes).to_le_bytes());
	file.extend_from_slice(b"WAVEfmt ");
	file.extend_from_slice(&16_u32.to_le_bytes());
	file.extend_from_slice(&1_u16.to_le_bytes());
	file.extend_from_slice(&1_u16.to_le_bytes());
	file.extend_from_slice(&RATE.to_le_bytes());
	file.extend_from_slice(&(RATE * 2).to_le_bytes());
	file.extend_from_slice(&2_u16.to_le_bytes());
	file.extend_from_slice(&16_u16.to_le_bytes());
	file.extend_from_slice(b"data");
	file.extend_from_slice(&bytes.to_le_bytes());
	let mut turn = 0.0_f64;
	for index in 0..count {
		let at = f64::from(index) / f64::from(RATE);
		// Half a second each, and a short breath after four of them.
		let step = (at * 2.0).fract();
		let quiet = at % 3.0 > 2.0;
		let high = (at * 2.0) as u32 % 2 == 0;
		turn += if high { 988.0 } else { 740.0 } / f64::from(RATE);
		let edge = (step * 40.0).min((1.0 - step) * 40.0).min(1.0);
		let loud = if quiet { 0.0 } else { 0.85 * edge };
		let wave = (turn * std::f64::consts::TAU).sin();
		// A little squared, which is heard better over other noise.
		let sample = (wave * 1.6).clamp(-1.0, 1.0) * loud;
		#[allow(clippy::cast_possible_truncation)]
		let sample = (sample * f64::from(i16::MAX)) as i16;
		file.extend_from_slice(&sample.to_le_bytes());
	}
	file
}

#[cfg(test)]
mod tests {
	#[test]
	fn is_a_whole_wav_file_that_ios_plays() {
		let file = super::wav();
		assert_eq!(&file[..4], b"RIFF");
		assert_eq!(&file[8..12], b"WAVE");
		let said = u32::from_le_bytes(file[40..44].try_into().unwrap());
		assert_eq!(said as usize, file.len() - 44);
		assert!(super::SECONDS < 30);
		assert!(file[44..].iter().any(|byte| *byte != 0));
	}
}
