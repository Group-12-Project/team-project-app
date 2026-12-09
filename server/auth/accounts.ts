export const demoAccounts = [
  {
    userId: 900001n, publicId: 'sample-current-student-001',
    email: 'demo.student@example.invalid', passwordVariable: 'SPRINT3_STUDENT_1_PASSWORD',
  },
  {
    userId: 900002n, publicId: 'sample-current-student-002',
    email: 'second.student@example.invalid', passwordVariable: 'SPRINT3_STUDENT_2_PASSWORD',
  },
] as const

export function studentPublicId(userId: bigint) {
  return demoAccounts.find((account) => account.userId === userId)?.publicId ?? `student-${userId}`
}
