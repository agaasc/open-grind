// A tiny test app: plans one loud alarm and says what iOS answers. No Open
// Grind code, no account.
import ActivityKit
import AlarmKit
import AppIntents
import SwiftUI

struct Empty: AlarmMetadata {}

func note(_ text: String) {
	NSLog("ALARMLAB %@", text)
	let file = URL.documentsDirectory.appending(path: "log.txt")
	let old = (try? String(contentsOf: file, encoding: .utf8)) ?? ""
	try? (old + "\(Date.now) \(text)\n").write(to: file, atomically: true, encoding: .utf8)
}

struct TakenIntent: LiveActivityIntent {
	static let title: LocalizedStringResource = "Taken"
	func perform() async throws -> some IntentResult { note("taken"); return .result() }
}

struct SnoozeIntent: LiveActivityIntent {
	static let title: LocalizedStringResource = "Snooze"
	func perform() async throws -> some IntentResult {
		note("snooze")
		await plan(in: 20)
		return .result()
	}
}

func plan(in seconds: TimeInterval) async {
	do {
		let alert = AlarmPresentation.Alert(
			title: "Time for your pill",
			stopButton: AlarmButton(text: "Taken", textColor: .black, systemImageName: "checkmark"),
			secondaryButton: AlarmButton(text: "Snooze", textColor: .white, systemImageName: "zzz"),
			secondaryButtonBehavior: .custom)
		let looks = AlarmAttributes<Empty>(
			presentation: AlarmPresentation(alert: alert), metadata: Empty(), tintColor: .yellow)
		let alarm = try await AlarmManager.shared.schedule(
			id: UUID(),
			configuration: .alarm(
				schedule: .fixed(Date.now.addingTimeInterval(seconds)), attributes: looks,
				stopIntent: TakenIntent(), secondaryIntent: SnoozeIntent()))
		note("planned \(alarm.state) in \(seconds) s")
	} catch { note("FAILED \(error)") }
}

@main struct AlarmLab: App {
	@State private var said = "Waiting"
	var body: some Scene {
		WindowGroup {
			Text(said).font(.title).task {
				note("before \(AlarmManager.shared.authorizationState)")
				do {
					let answer = try await AlarmManager.shared.requestAuthorization()
					note("answer \(answer)")
					await plan(in: 45)
					said = "Planned"
				} catch { note("FAILED to ask \(error)"); said = "Failed" }
			}
		}
	}
}
