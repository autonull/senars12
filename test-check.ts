const fs = require('fs');
const content = fs.readFileSync('/home/me/senars12/.cache/observations/01M8MPBR5F9DXZM4F7YA3HHFX7/manifest.json', 'utf8');
const manifest = JSON.parse(content);

const sr = manifest.scenarioResult;
console.log('sr:', JSON.stringify(sr, null, 2));

const min_derivations = (sr: any, v: number) => {
  const count = sr?.derived_beliefs?.length ?? 0;
  const passed = count >= v;
  return { passed, score: passed ? 1 : count / v, details: `${count}/${v} derivations` };
};

const result = min_derivations(sr, 5);
console.log('min_derivations result:', result);

const contradiction_detected_within = (sr: any, v: number) => {
  const passed = (sr?.contradictions_detected ?? 0) > 0 && (sr?.steps_executed ?? 0) <= v;
  return { passed, score: passed ? 1 : 0.5, details: passed ? `Contradiction at step ${sr?.steps_executed}` : `No contradiction within ${v} steps` };
};

const result2 = contradiction_detected_within(sr, 10);
console.log('contradiction_detected_within result:', result2);

const no_crash = (sr: any) => ({ passed: sr?.success ?? false, score: sr?.success ? 1 : 0, details: sr?.success ? 'No crash' : `Crashed: ${sr?.error ?? 'unknown'}` });

const result3 = no_crash(sr);
console.log('no_crash result:', result3);