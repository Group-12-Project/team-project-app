import { demoAccounts } from '../server/auth/accounts.ts'
import type { PrismaClient } from '../server/generated/prisma/client.ts'

// Optional fictional catalog records shared by the local demo and HTTP verification.
export async function seedFullApp(db: PrismaClient, advisorPasswordHash?: string) {
  return db.$transaction(async (tx) => {
    const courses = []
    for (const [code, title, description] of [
      ['ITCS 6114', 'Algorithms and Data Structures', 'Analyze algorithms and data structures.'],
      ['GP-DEMO 501', 'Accessibility Engineering', 'Build accessible software and evaluate inclusive interfaces.'],
      ['GP-DEMO 502', 'Applied Data Visualization', 'Communicate data with accessible charts and visual design.'],
    ]) {
      courses.push(await tx.courses.upsert({
        where: { course_code: code }, update: {},
        create: { course_code: code, title, description, credits: 3, publication_status: 'published' },
      }))
    }
    const [completed, next, other] = courses
    const skill = await tx.skills.upsert({
      where: { skill_name: 'Accessible interface testing' }, update: {},
      create: { skill_name: 'Accessible interface testing', category: 'Software engineering',
        description: 'Evaluate interfaces with keyboard navigation, screen readers, and accessibility checklists.' },
    })
    await tx.course_skills.upsert({
      where: { course_id_skill_id: { course_id: next.course_id, skill_id: skill.skill_id } },
      create: { course_id: next.course_id, skill_id: skill.skill_id }, update: {},
    })
    const resource = await tx.career_opportunities.findFirst({
      where: { title: 'Learn Web Accessibility', related_skill_id: skill.skill_id },
    })
    if (!resource) await tx.career_opportunities.create({ data: {
      title: 'Learn Web Accessibility', category: 'skill_course', summary: 'Introductory guidance and practice.',
      next_action: 'Choose an introductory lesson and test a page with your keyboard.',
      resource_url: 'https://www.w3.org/WAI/fundamentals/', related_skill_id: skill.skill_id,
      publication_status: 'published',
    } })
    const program = await tx.programs.findUnique({
      where: { program_name_degree_level: { program_name: 'M.S. Computer Science', degree_level: 'masters' } },
    })
    if (program) for (const course of courses) {
      await tx.program_courses.upsert({
        where: { program_id_course_id: { program_id: program.program_id, course_id: course.course_id } },
        create: { program_id: program.program_id, course_id: course.course_id, requirement_type: course === other ? 'elective' : 'required' },
        update: {},
      })
    }
    await tx.course_prerequisites.upsert({
      where: { course_id_prerequisite_course_id: { course_id: next.course_id, prerequisite_course_id: completed.course_id } },
      create: { course_id: next.course_id, prerequisite_course_id: completed.course_id }, update: {},
    })
    const futureYear = new Date().getUTCFullYear() + 1
    const term = await tx.terms.upsert({
      where: { term_name_academic_year: { term_name: 'GradPath demo future term', academic_year: futureYear } },
      create: { term_name: 'GradPath demo future term', academic_year: futureYear,
        start_date: new Date(Date.UTC(futureYear, 8, 1)), end_date: new Date(Date.UTC(futureYear, 11, 15)) },
      update: {},
    })
    const offerings = []
    for (const [course, section] of [[next, '001'], [next, '002'], [other, '001']] as const) {
      offerings.push(await tx.course_offerings.upsert({
        where: { course_id_term_id_section: { course_id: course.course_id, term_id: term.term_id, section } },
        create: { course_id: course.course_id, term_id: term.term_id, section }, update: {},
      }))
    }
    if (advisorPasswordHash) {
      const advisor = await tx.users.upsert({
        where: { university_email: 'demo.advisor@example.invalid', role: 'advisor', account_status: 'active' },
        create: { full_name: 'Demo Advisor', university_email: 'demo.advisor@example.invalid',
          role: 'advisor', account_status: 'active', password_hash: advisorPasswordHash },
        update: { password_hash: advisorPasswordHash }, select: { id: true },
      })
      await tx.student_sessions.deleteMany({ where: { user_id: advisor.id } })
      for (const account of demoAccounts) {
        await tx.advisor_assignments.upsert({
          where: { advisor_user_id_student_user_id: { advisor_user_id: advisor.id, student_user_id: account.userId } },
          create: { advisor_user_id: advisor.id, student_user_id: account.userId, assigned_at: new Date(Math.floor(Date.now() / 1000) * 1000) }, update: {},
        })
      }
    }
    return { completed, next, other, term, offerings, skill }
  })
}
