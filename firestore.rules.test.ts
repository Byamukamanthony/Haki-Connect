/**
 * Dirty Dozen security rule verification specification for HakiConnect.
 * Run with @firebase/rules-unit-testing in emulator environments.
 */
export const DIRTY_DOZEN_CASES = [
  { name: '1. Unauthenticated read on user profile', path: '/users/sarah123', op: 'get', auth: null, expected: 'PERMISSION_DENIED' },
  { name: '2. Cross-user read on family assessment', path: '/users/sarah123/familyAssessments/fa1', op: 'get', auth: { uid: 'attacker' }, expected: 'PERMISSION_DENIED' },
  { name: '3. Self-assigned admin role on signup', path: '/users/attacker', op: 'create', auth: { uid: 'attacker' }, data: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { name: '4. Role escalation via user update', path: '/users/attacker', op: 'update', auth: { uid: 'attacker' }, data: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { name: '5. Self-verified lawyer registration', path: '/providers/p1', op: 'create', auth: { uid: 'lawyer1' }, data: { verificationStatus: 'Verified' }, expected: 'PERMISSION_DENIED' },
  { name: '6. Non-admin verification approval', path: '/providers/p1', op: 'update', auth: { uid: 'lawyer1' }, data: { verificationStatus: 'Verified' }, expected: 'PERMISSION_DENIED' },
  { name: '7. Case ownership spoofing', path: '/cases/c1', op: 'create', auth: { uid: 'attacker' }, data: { userId: 'sarah123' }, expected: 'PERMISSION_DENIED' },
  { name: '8. Unscoped list query on cases', path: '/cases', op: 'list', auth: { uid: 'attacker' }, expected: 'PERMISSION_DENIED' },
  { name: '9. Path ID resource poisoning (>128 chars)', path: `/users/${'a'.repeat(300)}`, op: 'get', auth: { uid: 'attacker' }, expected: 'PERMISSION_DENIED' },
  { name: '10. Unverified admin email spoof', path: '/admins/attacker', op: 'list', auth: { uid: 'attacker', email: 'anthonybyamukama111@gmail.com', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { name: '11. Mutating immutable createdAt on referral', path: '/referrals/r1', op: 'update', auth: { uid: 'sarah123' }, data: { createdAt: '2099-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { name: '12. Ghost field injection on UserProfile', path: '/users/sarah123', op: 'create', auth: { uid: 'sarah123' }, data: { isVerified: true }, expected: 'PERMISSION_DENIED' },
];
