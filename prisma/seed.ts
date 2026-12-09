import { demoAccounts } from '../server/auth/accounts.ts'
import { hashPassword } from '../server/auth/password.ts'
import { prisma } from '../server/db.ts'
import { seedProductDemo } from './seedProduct.ts'
import { seedFullApp } from './seedFullApp.ts'
import { seedDevelopmentProfile } from './seedProfile.ts'

try {
  const [firstPassword, secondPassword] = demoAccounts.map(({ passwordVariable }) => process.env[passwordVariable])
  if (firstPassword || secondPassword) {
    if (!firstPassword || !secondPassword || firstPassword === secondPassword ||
        [firstPassword, secondPassword].some((password) => password.length < 12 || password.length > 256)) {
      throw new Error('Provisioning requires two distinct passwords of 12–256 characters.')
    }
    const hashes = await Promise.all([hashPassword(firstPassword), hashPassword(secondPassword)])
    for (const [index, account] of demoAccounts.entries()) {
      await seedDevelopmentProfile(prisma, account, hashes[index])
    }
  } else {
    await seedDevelopmentProfile(prisma)
  }
  if (process.env.GRADPATH_FULL_APP_FIXTURES === 'true') {
    const advisorPassword = process.env.GRADPATH_FULL_APP_ADVISOR_PASSWORD
    if (advisorPassword !== undefined && (advisorPassword.length < 12 || advisorPassword.length > 256)) {
      throw new Error('The fictional advisor password must contain 12–256 characters.')
    }
    await seedFullApp(prisma, advisorPassword ? await hashPassword(advisorPassword) : undefined)
  }
  const productPassword = process.env.GRADPATH_PRODUCT_DEMO_PASSWORD
  if (productPassword) {
    const local = new URL(process.env.DATABASE_URL ?? '')
    if (process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(local.hostname)) {
      throw new Error('Product demo provisioning is limited to local databases.')
    }
    await seedProductDemo(prisma, productPassword)
  }
  console.log('Fictional development profile and academic data seeded; saved edits preserved.')
} catch {
  console.error('Seeding failed. Check local configuration and applied migrations.')
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
