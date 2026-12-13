import { describe, expect, it } from 'vitest';
import { runCommand } from '../../observe/src/run/record.js';

describe('observe record runCommand', () => {
  it('captures output and exit code of a plain command', async () => {
    const { code, output } = await runCommand(`${process.execPath} -e 'console.log("hello-record")'`);
    expect(code).toBe(0);
    expect(output).toContain('hello-record');
  });

  // The recording spawn used stdio:'pipe' and never ended stdin, so any
  // stdin-reading command hung forever (probe: still running when killed
  // at 4s; ended stdin exits 0 at EOF). Recording is unattended output
  // capture — stdin gets EOF, as driveCli already does (S70 audit).
  it('ends stdin so a stdin-reading command terminates instead of hanging', async () => {
    const cmd = `${process.execPath} -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log("stdin-eof"))'`;
    const { code, output } = await runCommand(cmd);
    expect(code).toBe(0);
    expect(output).toContain('stdin-eof');
  });
});
