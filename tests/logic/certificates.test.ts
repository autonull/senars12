import { describe, expect, it } from 'vitest';
import { atom, implies } from '@senars/logics/axiomatic/ast';
import { CertificateGenerator, CertificateVerifier } from '@senars/logics/axiomatic/certificates';

/** Certificate metadata theorem strings come from the one ast formatter —
 * compound theorems must never collapse to a placeholder label. */
describe('CertificateVerifier.getMetadata theorem formatting', () => {
  it('formats compound theorems structurally', () => {
    const theorem = implies(atom('p', []), atom('q', []));
    const certificate = new CertificateGenerator(theorem, 'test-engine').generate();
    expect(new CertificateVerifier(certificate).getMetadata().theorem).toBe('(p() ==> q())');
  });

  it('formats negated atoms', () => {
    const certificate = new CertificateGenerator(atom('p', [], true), 'test-engine').generate();
    expect(new CertificateVerifier(certificate).getMetadata().theorem).toBe('~p()');
  });
});
