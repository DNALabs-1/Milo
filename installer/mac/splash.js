// Milo's first-time loading window on a Mac (shown while Milo gets its engine and app window).
// Native window, no browser. Reads progress lines "percent|text" from a file the Milo app writes.
// osascript -l JavaScript splash.js <status-file> <logo.png>   (the Milo app closes it when it's done)
ObjC.import('Cocoa');
function run(argv) {
  const statusFile = argv[0], logoPath = argv[1];
  const app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
  const rgb = (r, g, b, a) => $.NSColor.colorWithSRGBRedGreenBlueAlpha(r / 255, g / 255, b / 255, a === undefined ? 1 : a);
  const W = 520, H = 330;
  const scr = $.NSScreen.mainScreen.frame;
  const win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer($.NSMakeRect((scr.size.width - W) / 2, (scr.size.height - H) / 2 + 60, W, H), $.NSWindowStyleMaskBorderless, $.NSBackingStoreBuffered, false);
  win.opaque = false; win.backgroundColor = $.NSColor.clearColor; win.hasShadow = true; win.level = $.NSFloatingWindowLevel; win.movableByWindowBackground = true;
  const root = $.NSView.alloc.initWithFrame($.NSMakeRect(0, 0, W, H));
  root.wantsLayer = true; root.layer.cornerRadius = 20; root.layer.masksToBounds = true;
  root.layer.backgroundColor = rgb(5, 11, 15).CGColor; root.layer.borderWidth = 1; root.layer.borderColor = rgb(92, 255, 224, 0.18).CGColor;
  win.contentView = root;
  const img = $.NSImage.alloc.initWithContentsOfFile(logoPath);
  if (img) { const iv = $.NSImageView.alloc.initWithFrame($.NSMakeRect((W - 128) / 2, 152, 128, 128)); iv.image = img; iv.imageScaling = $.NSImageScaleProportionallyUpOrDown; root.addSubview(iv); }
  const label = (text, y, size, weight, color) => {
    const t = $.NSTextField.labelWithString(text); t.frame = $.NSMakeRect(20, y, W - 40, size + 12);
    t.alignment = $.NSTextAlignmentCenter; t.font = $.NSFont.systemFontOfSizeWeight(size, weight); t.textColor = color; root.addSubview(t); return t;
  };
  label('Milo', 108, 30, 0.4, rgb(233, 255, 251));
  const st = label('Getting Milo ready…', 74, 13, 0, rgb(127, 181, 174));
  const track = $.NSView.alloc.initWithFrame($.NSMakeRect(70, 52, W - 140, 4)); track.wantsLayer = true; track.layer.cornerRadius = 2; track.layer.backgroundColor = rgb(92, 255, 224, 0.14).CGColor; root.addSubview(track);
  const fill = $.NSView.alloc.initWithFrame($.NSMakeRect(70, 52, 8, 4)); fill.wantsLayer = true; fill.layer.cornerRadius = 2; fill.layer.backgroundColor = rgb(92, 255, 224).CGColor; root.addSubview(fill);
  label('THIS HAPPENS ONCE', 16, 10, 0, rgb(127, 181, 174, 0.6));
  win.makeKeyAndOrderFront(null);
  app.activateIgnoringOtherApps(true);
  const t0 = Date.now(); let last = '';
  while (Date.now() - t0 < 20 * 60 * 1000) {
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.12));
    const s = $.NSString.stringWithContentsOfFileEncodingError(statusFile, $.NSUTF8StringEncoding, null);
    const line = s && s.js ? s.js.trim().split('\n').pop() : '';
    if (line && line !== last) {
      last = line; const i = line.indexOf('|'); const pct = Number(line.slice(0, i)); const text = line.slice(i + 1);
      if (text === 'DONE') break;
      st.stringValue = text;
      if (pct >= 0) fill.frame = $.NSMakeRect(70, 52, Math.max(8, (W - 140) * Math.min(100, pct) / 100), 4);
    }
  }
  win.orderOut(null);
}
