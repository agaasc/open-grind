// A tiny app that plans one reminder and is then ended, to see whether iOS
// shows it without the app. Invented name, no network.
#import <UIKit/UIKit.h>
#import <UserNotifications/UserNotifications.h>

static UILabel *label;

static void Plan(void) {
	NSString *path = [NSTemporaryDirectory() stringByAppendingPathComponent:@"face.png"];
	UIGraphicsImageRenderer *draw = [[UIGraphicsImageRenderer alloc] initWithSize:CGSizeMake(200, 200)];
	[[draw PNGDataWithActions:^(UIGraphicsImageRendererContext *to) {
		[UIColor.systemTealColor setFill];
		[to fillRect:CGRectMake(0, 0, 200, 200)];
		[@"T" drawAtPoint:CGPointMake(62, 30) withAttributes:@{NSFontAttributeName : [UIFont boldSystemFontOfSize:110], NSForegroundColorAttributeName : UIColor.whiteColor}];
	}] writeToFile:path atomically:YES];
	UNMutableNotificationContent *content = [UNMutableNotificationContent new];
	content.title = @"Theo at 22:00";
	content.body = @"His place, in 1 hour";
	content.sound = UNNotificationSound.defaultSound;
	UNNotificationAttachment *face = [UNNotificationAttachment attachmentWithIdentifier:@"face" URL:[NSURL fileURLWithPath:path] options:nil error:nil];
	if (face) content.attachments = @[ face ];
	NSDate *when = [NSDate dateWithTimeIntervalSinceNow:75];
	NSDateComponents *parts = [NSCalendar.currentCalendar components:NSCalendarUnitYear | NSCalendarUnitMonth | NSCalendarUnitDay | NSCalendarUnitHour | NSCalendarUnitMinute | NSCalendarUnitSecond fromDate:when];
	UNCalendarNotificationTrigger *at = [UNCalendarNotificationTrigger triggerWithDateMatchingComponents:parts repeats:NO];
	[UNUserNotificationCenter.currentNotificationCenter addNotificationRequest:[UNNotificationRequest requestWithIdentifier:@"meet" content:content trigger:at] withCompletionHandler:^(NSError *error) {
		dispatch_async(dispatch_get_main_queue(), ^{ label.text = error ? error.description : @"Planned"; });
	}];
}

@interface Lab : UIResponder <UIApplicationDelegate>
@property UIWindow *window;
@end
@implementation Lab
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
	self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
	UIViewController *screen = [UIViewController new];
	screen.view.backgroundColor = UIColor.whiteColor;
	label = [[UILabel alloc] initWithFrame:CGRectMake(40, 200, 300, 60)];
	label.text = @"Waiting";
	[screen.view addSubview:label];
	self.window.rootViewController = screen;
	[self.window makeKeyAndVisible];
	[UNUserNotificationCenter.currentNotificationCenter requestAuthorizationWithOptions:UNAuthorizationOptionAlert | UNAuthorizationOptionSound completionHandler:^(BOOL yes, NSError *error) {
		dispatch_async(dispatch_get_main_queue(), ^{ if (yes) Plan(); else label.text = @"Refused"; });
	}];
	return YES;
}
@end

int main(int argc, char **argv) {
	@autoreleasepool { return UIApplicationMain(argc, argv, nil, @"Lab"); }
}
