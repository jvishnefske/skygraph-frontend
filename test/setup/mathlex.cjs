// app/utils/mathParser.js expects the MathLex parser as a global, the way the
// page provides it with <script src="js/mathlex.js">. The bundle only
// publishes itself on `window`, so lend it one while it loads; the tests then
// run against the real parser rather than a stand-in.
globalThis.window = globalThis;
require('../../app/js/mathlex.js');
delete globalThis.window;
