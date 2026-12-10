/**
 * Generated journal headers (TODO17 §1.3/P6) — the paste-verbatim header
 * line for a dogfood run, formatted from its receipt so §7 journal numbers
 * are generated from verdicts, never hand-typed. Human annotation is
 * appended separately by the journal author.
 */
export interface DogfoodReceiptLike {
  readonly program: string;
  readonly runId: string;
  readonly digest: string;
  readonly rev?: string;
  readonly exitCode: number;
  readonly httpStatus?: number;
  readonly passed: boolean;
  readonly walls?: Record<string, number>;
  readonly startedAt?: string;
}

/** One-line paste-ready header: program, run, digest, exit, verdict, walls. */
export function journalHeader(receipt: DogfoodReceiptLike): string {
  const rev = (receipt.rev ?? '').slice(0, 8);
  const http = receipt.httpStatus !== undefined ? ` http=${receipt.httpStatus}` : '';
  const walls = receipt.walls ? ` walls=${JSON.stringify(receipt.walls)}` : '';
  return (
    `#### dogfood:${receipt.program} — runId=${receipt.runId} digest=${receipt.digest.slice(0, 12)} ` +
    `exit=${receipt.exitCode}${http} passed=${receipt.passed} rev=${rev}${walls}`
  );
}
