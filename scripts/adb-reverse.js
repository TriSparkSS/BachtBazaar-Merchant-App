const { execFileSync } = require('child_process');

const METRO_PORT = 8081;

const run = (cmd, args) => {
  try {
    execFileSync(cmd, args, { stdio: 'inherit' });
    return true;
  } catch {
    return false;
  }
};

const listDevices = () => {
  try {
    const out = execFileSync('adb', ['devices'], { encoding: 'utf8' });
    return out
      .split('\n')
      .slice(1)
      .map((line) => line.trim().split('\t'))
      .filter(([id, state]) => id && state === 'device')
      .map(([id]) => id);
  } catch {
    return [];
  }
};

const devices = listDevices();
if (devices.length === 0) {
  console.warn('[adb-reverse] No Android device/emulator found. Plug in USB or start an emulator.');
  process.exit(0);
}

let ok = true;
for (const id of devices) {
  const reversed = run('adb', ['-s', id, 'reverse', `tcp:${METRO_PORT}`, `tcp:${METRO_PORT}`]);
  if (!reversed) {
    ok = false;
    console.warn(`[adb-reverse] Failed for device ${id}`);
  } else {
    console.log(`[adb-reverse] ${id}: tcp:${METRO_PORT} → host tcp:${METRO_PORT}`);
  }
}

if (ok) {
  console.log('');
  console.log('Dev menu "Open DevTools" opens React Native DevTools on this Mac (Chrome), not on the phone.');
  console.log('Requirements: Metro running (`npm start`), debug build, Hermes enabled.');
  console.log('Shortcut: focus the Metro terminal and press `j` to open DevTools from the host.');
  console.log('If DevTools still does nothing, check Metro logs for "Unable to find debugger target".');
}
