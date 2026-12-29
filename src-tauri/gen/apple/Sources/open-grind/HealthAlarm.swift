// The loud reminder for a pill, which rings through silent mode like the alarm
// of the Clock. AlarmKit is only for Swift, so this file is the way to it for
// `src-tauri/src/health/ios.rs`. Nothing leaves the device.

import ActivityKit
import AlarmKit
import AppIntents
import CryptoKit
import Foundation
import SwiftUI

@_silgen_name("og_health_answer")
private func answer(_ group: UnsafePointer<CChar>, _ action: UnsafePointer<CChar>)

@_silgen_name("og_health_alarm_allowed")
private func allowed(_ yes: Bool)

private struct Ring: Codable {
	/// The medicine and when it is due, as the app names it.
	let group: String
	/// In milliseconds since 1970.
	let at: Double
	let title: String
	let taken: String
	let stop: String
	let snoozeMinutes: Double
	/// A file in Library/Sounds.
	let sound: String
}

private let memory = "health-alarms"

@available(iOS 26.0, *)
private struct Nothing: AlarmMetadata {}

@available(iOS 26.0, *)
struct HealthTakenIntent: LiveActivityIntent {
	static let title: LocalizedStringResource = "Taken"
	static let isDiscoverable = false
	@Parameter(title: "Group") var group: String
	init() {}
	init(group: String) { self.group = group }

	func perform() async throws -> some IntentResult {
		answer(group, "taken")
		return .result()
	}
}

/// The cross only makes it quiet. It never counts as taken, so it comes back.
@available(iOS 26.0, *)
struct HealthQuietIntent: LiveActivityIntent {
	static let title: LocalizedStringResource = "Quiet"
	static let isDiscoverable = false
	@Parameter(title: "Group") var group: String
	init() {}
	init(group: String) { self.group = group }

	func perform() async throws -> some IntentResult {
		if let ring = HealthAlarms.remembered().first(where: { $0.group == group }) {
			let again = Date.now.addingTimeInterval(ring.snoozeMinutes * 60)
			try? await HealthAlarms.plan(ring, at: again)
		}
		return .result()
	}
}

@available(iOS 26.0, *)
private enum HealthAlarms {
	/// The same for the same dose, so that a changed one takes its place.
	static func id(_ group: String) -> UUID {
		let bytes = Array(SHA256.hash(data: Data(group.utf8)).prefix(16))
		return bytes.withUnsafeBytes { UUID(uuid: $0.loadUnaligned(as: uuid_t.self)) }
	}

	static func remembered() -> [Ring] {
		guard let data = UserDefaults.standard.data(forKey: memory) else { return [] }
		return (try? JSONDecoder().decode([Ring].self, from: data)) ?? []
	}

	static func plan(_ ring: Ring, at: Date) async throws {
		let alert = AlarmPresentation.Alert(
			title: "\(ring.title)",
			stopButton: AlarmButton(
				text: "\(ring.stop)", textColor: .white, systemImageName: "xmark"),
			secondaryButton: AlarmButton(
				text: "\(ring.taken)", textColor: .black, systemImageName: "checkmark"),
			secondaryButtonBehavior: .custom)
		let looks = AlarmAttributes<Nothing>(
			presentation: AlarmPresentation(alert: alert), metadata: Nothing(),
			tintColor: Color(red: 1, green: 0.8, blue: 0))
		_ = try await AlarmManager.shared.schedule(
			id: id(ring.group),
			configuration: .alarm(
				schedule: .fixed(at), attributes: looks,
				stopIntent: HealthQuietIntent(group: ring.group),
				secondaryIntent: HealthTakenIntent(group: ring.group),
				sound: .named(ring.sound)))
	}

	/// These and no others ring from now on.
	static func replace(with rings: [Ring]) async {
		UserDefaults.standard.set(try? JSONEncoder().encode(rings), forKey: memory)
		let wanted = Set(rings.map { id($0.group) })
		for alarm in (try? AlarmManager.shared.alarms) ?? [] where !wanted.contains(alarm.id) {
			try? AlarmManager.shared.cancel(id: alarm.id)
		}
		guard AlarmManager.shared.authorizationState == .authorized else { return }
		for ring in rings {
			let at = Date(timeIntervalSince1970: ring.at / 1000)
			// One that rings now, or was made quiet, keeps its own time.
			guard at > .now else { continue }
			do { try await plan(ring, at: at) } catch {
				NSLog("[health] no alarm: %@", String(describing: error))
			}
		}
	}

	static func drop(_ group: String) {
		let left = remembered().filter { $0.group != group }
		UserDefaults.standard.set(try? JSONEncoder().encode(left), forKey: memory)
		try? AlarmManager.shared.stop(id: id(group))
		try? AlarmManager.shared.cancel(id: id(group))
	}
}

@objc(OGHealthAlarm) public final class OGHealthAlarm: NSObject {
	@objc public static func isAvailable() -> Bool {
		if #available(iOS 26.0, *) { return true }
		return false
	}

	@objc public static func ask() {
		guard #available(iOS 26.0, *) else { return allowed(false) }
		Task {
			let state = try? await AlarmManager.shared.requestAuthorization()
			allowed(state == .authorized)
		}
	}

	@objc public static func replace(_ rings: String) {
		guard #available(iOS 26.0, *),
			let list = try? JSONDecoder().decode([Ring].self, from: Data(rings.utf8))
		else { return }
		Task { await HealthAlarms.replace(with: list) }
	}

	@objc public static func drop(_ group: String) {
		if #available(iOS 26.0, *) { HealthAlarms.drop(group) }
	}
}
