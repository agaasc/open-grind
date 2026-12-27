// A tiny app that asks iOS for a folder, to see what a signature changes.
#import <UIKit/UIKit.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#import <objc/message.h>
#import <objc/runtime.h>

typedef struct __SecTask *SecTaskRef;
extern SecTaskRef SecTaskCreateFromSelf(CFAllocatorRef);
extern CFTypeRef SecTaskCopyValueForEntitlement(SecTaskRef, CFStringRef, CFErrorRef *);

static NSString *Signed(void) {
	SecTaskRef task = SecTaskCreateFromSelf(NULL);
	id value = task ? CFBridgingRelease(SecTaskCopyValueForEntitlement(task, CFSTR("application-identifier"), NULL)) : nil;
	return [value description] ?: @"none";
}

static void Say(NSString *text) {
	NSString *line = [NSString stringWithFormat:@"LAB %@ %@\n", NSBundle.mainBundle.bundleIdentifier, text];
	NSLog(@"%@", line);
	NSString *path = [NSHomeDirectory() stringByAppendingPathComponent:@"Documents/result.txt"];
	NSMutableString *all = [NSMutableString stringWithContentsOfFile:path encoding:4 error:nil] ?: [NSMutableString string];
	[all appendString:line];
	[all writeToFile:path atomically:YES encoding:4 error:nil];
}

#ifdef HOST
static NSString *Swap(NSString *value) {
	return [value isKindOfClass:NSString.class] && [value isEqualToString:NSBundle.mainBundle.bundleIdentifier] ? HOST : value;
}
static void Rename(void) {
	Class known = NSClassFromString(@"DOCConfiguration");
	if (!known) { Say(@"no DOCConfiguration"); return; }
	unsigned count = 0;
	const char **names = objc_copyClassNamesForImage(class_getImageName(known), &count);
	for (unsigned i = 0; i < count; i++) {
		Class class = objc_getClass(names[i]);
		unsigned number = 0;
		Method *methods = class_copyMethodList(class, &number);
		for (unsigned j = 0; j < number; j++) {
			SEL name = method_getName(methods[j]);
			IMP old = method_getImplementation(methods[j]);
			if (sel_isEqual(name, @selector(setHostIdentifier:))) {
				method_setImplementation(methods[j], imp_implementationWithBlock(^(id me, id value) {
					((void (*)(id, SEL, id))old)(me, name, Swap(value));
				}));
				Say([NSString stringWithFormat:@"renamed in %s", names[i]]);
			} else if (sel_isEqual(name, @selector(hostIdentifier))) {
				method_setImplementation(methods[j], imp_implementationWithBlock(^id(id me) {
					return Swap(((id (*)(id, SEL))old)(me, name));
				}));
			}
		}
		free(methods);
	}
	free(names);
}
#endif

@interface Screen : UIViewController <UIDocumentPickerDelegate>
@end
@implementation Screen
- (void)viewDidLoad {
	[super viewDidLoad];
	self.view.backgroundColor = UIColor.whiteColor;
	UIButton *button = [UIButton buttonWithType:UIButtonTypeSystem];
	[button setTitle:@"Pick" forState:UIControlStateNormal];
	button.titleLabel.font = [UIFont systemFontOfSize:40];
	button.frame = CGRectMake(60, 300, 260, 90);
	[button addTarget:self action:@selector(pick) forControlEvents:UIControlEventTouchUpInside];
	[self.view addSubview:button];
	NSArray *names = @[@"CopyOut", @"MoveOut", @"Again"];
	SEL does[] = {@selector(copyOut), @selector(moveOut), @selector(again)};
	for (int i = 0; i < 3; i++) {
		UIButton *more = [UIButton buttonWithType:UIButtonTypeSystem];
		[more setTitle:names[i] forState:UIControlStateNormal];
		more.titleLabel.font = [UIFont systemFontOfSize:40];
		more.frame = CGRectMake(60, 400 + 100 * i, 260, 90);
		[more addTarget:self action:does[i] forControlEvents:UIControlEventTouchUpInside];
		[self.view addSubview:more];
	}
	Say([@"signed as " stringByAppendingString:Signed()]);
}
- (void)pick {
#ifdef HOST
	static dispatch_once_t once;
	dispatch_once(&once, ^{ Rename(); });
#endif
	UIDocumentPickerViewController *picker = [[UIDocumentPickerViewController alloc] initForOpeningContentTypes:@[UTTypeFolder] asCopy:NO];
	picker.delegate = self;
	[self presentViewController:picker animated:YES completion:nil];
	Say(@"opened");
}
- (void)hand:(BOOL)copy {
	NSFileManager *files = NSFileManager.defaultManager;
	NSURL *mine = [files.temporaryDirectory URLByAppendingPathComponent:copy ? @"LabCopy" : @"LabMove"];
	[files createDirectoryAtURL:mine withIntermediateDirectories:YES attributes:nil error:nil];
	[@"first" writeToURL:[mine URLByAppendingPathComponent:@"first.txt"] atomically:YES encoding:4 error:nil];
	UIDocumentPickerViewController *picker = [[UIDocumentPickerViewController alloc] initForExportingURLs:@[mine] asCopy:copy];
	picker.delegate = self;
	[self presentViewController:picker animated:YES completion:nil];
	Say(copy ? @"copy out" : @"move out");
}
- (void)copyOut { [self hand:YES]; }
- (void)moveOut { [self hand:NO]; }
/** After a restart, only the remembered folder is left. */
- (void)again {
	NSUserDefaults *kept = NSUserDefaults.standardUserDefaults;
	NSDictionary *marks = [kept dictionaryForKey:@"marks"];
	for (NSString *kind in marks) {
		for (NSNumber *how in @[@0, @(1 << 8), @((1 << 8) | (1 << 9)), @(1 << 15)]) {
			BOOL stale = NO;
			NSError *error = nil;
			NSURL *url = [NSURL URLByResolvingBookmarkData:marks[kind] options:how.unsignedIntegerValue relativeToURL:nil bookmarkDataIsStale:&stale error:&error];
			[self use:url named:[NSString stringWithFormat:@"mark %@ how %@ stale %d %ld", kind, how, stale, (long)error.code]];
		}
	}
	if ([kept stringForKey:@"path"]) [self use:[NSURL fileURLWithPath:[kept stringForKey:@"path"] isDirectory:YES] named:@"plain path"];
}
- (void)use:(NSURL *)url named:(NSString *)name {
	BOOL scope = [url startAccessingSecurityScopedResource];
	NSError *failed = nil;
	BOOL wrote = url && [@"y" writeToURL:[url URLByAppendingPathComponent:@"again.txt"] atomically:NO encoding:4 error:&failed];
	NSArray *held = url ? [NSFileManager.defaultManager contentsOfDirectoryAtPath:url.path error:nil] : nil;
	Say([NSString stringWithFormat:@"AGAIN %@ url %d scope %d wrote %d holds %@ %ld", name, url != nil, scope, wrote, [held componentsJoinedByString:@","], (long)failed.code]);
	if (scope) [url stopAccessingSecurityScopedResource];
}
- (void)documentPickerWasCancelled:(UIDocumentPickerViewController *)picker { Say(@"cancelled"); }
- (void)documentPicker:(UIDocumentPickerViewController *)picker didPickDocumentsAtURLs:(NSArray<NSURL *> *)urls {
	NSURL *url = urls.firstObject;
	BOOL scope = [url startAccessingSecurityScopedResource];
	NSError *error = nil;
	BOOL wrote = [@"x" writeToURL:[url URLByAppendingPathComponent:@"lab.txt"] atomically:YES encoding:4 error:&error];
	NSData *mark = [url bookmarkDataWithOptions:0 includingResourceValuesForKeys:nil relativeToURL:nil error:nil];
	NSMutableDictionary *marks = [NSMutableDictionary dictionary];
	NSUInteger kinds[] = {0, 1 << 9, 1 << 10, 1 << 29, (1 << 9) | (1 << 29)};
	for (int i = 0; i < 5; i++) {
		NSError *no = nil;
		NSData *one = [url bookmarkDataWithOptions:kinds[i] includingResourceValuesForKeys:nil relativeToURL:nil error:&no];
		if (one) marks[@(kinds[i]).stringValue] = one;
		else Say([NSString stringWithFormat:@"no mark %lu %@", kinds[i], no]);
	}
	[NSUserDefaults.standardUserDefaults setObject:marks forKey:@"marks"];
	[NSUserDefaults.standardUserDefaults setObject:url.path forKey:@"path"];
	Say([NSString stringWithFormat:@"GOT %lu %@ scope %d wrote %d bookmark %lu %@", (unsigned long)urls.count, url.path, scope, wrote, (unsigned long)mark.length, error ?: @""]);
}
@end

@interface App : UIResponder <UIApplicationDelegate>
@property(nonatomic) UIWindow *window;
@end
@implementation App
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options {
	self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
	self.window.rootViewController = [Screen new];
	[self.window makeKeyAndVisible];
	return YES;
}
@end
int main(int count, char **values) {
	@autoreleasepool { return UIApplicationMain(count, values, nil, @"App"); }
}
