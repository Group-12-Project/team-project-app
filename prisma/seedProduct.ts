import type { PrismaClient } from '../server/generated/prisma/client.ts'
import type { users_role } from '../server/generated/prisma/enums.ts'
import { demoAccounts } from '../server/auth/accounts.ts'
import { hashPassword } from '../server/auth/password.ts'

const demoProvider = 'gradpath_local_product'
const people: { email: string; name: string; role: users_role; status?: string }[] = [
  { email: 'prospective', name: 'Avery Jordan', role: 'student', status: 'Prospective student' },
  { email: 'returning', name: 'Jordan Lee', role: 'student', status: 'Returning student' },
  { email: 'alumni', name: 'Taylor Nguyen', role: 'student', status: 'Alumni' },
  { email: 'advisor', name: 'Ana Martinez', role: 'advisor' },
  { email: 'other-advisor', name: 'Morgan Reed', role: 'advisor' },
  { email: 'moderator', name: 'Casey Rivera', role: 'admin' },
]

const courseFixtures = [
  ['GP 6101', 'Secure Software Foundations', 'Learn security design, threat modeling, and defensive software testing.', 'Analyze a design and explain its security tradeoffs.'],
  ['GP 6201', 'Applied Cyber Defense', 'Practice cybersecurity monitoring and incident response using fictional event logs.', 'Interpret evidence and communicate an incident response.'],
  ['GP 6202', 'Databases for Analytics', 'Study relational data, SQL, query design, and data analysis.', 'Build and explain a database query for an analytics task.'],
  ['GP 6301', 'Research Methods', 'Practice research design, reading, and scientific writing for graduate work.', 'Evaluate sources and draft a research proposal.'],
  ['GP 6302', 'Technical Communication', 'Communicate engineering decisions through writing, presentations, and team collaboration.', 'Explain a technical decision to nontechnical stakeholders.'],
  ['GP 6401', 'Cloud Security Engineering', 'Explore cloud deployment, infrastructure, security controls, and automation.', 'Evaluate a cloud security configuration and propose improvements.'],
] as const

const skills = [
  ['Threat modeling', 'Security', 'Identify assets, trust boundaries, and risks in a design.', 'Draw a data-flow diagram and label the places where data crosses a boundary.', 'https://owasp.org/www-community/Threat_Modeling'],
  ['SQL analysis', 'Data', 'Use SQL to inspect, join, and summarize data.', 'Write a grouped query that answers a question about a fictional dataset.', 'https://www.postgresql.org/docs/current/tutorial-sql.html'],
  ['Technical writing', 'Communication', 'Explain decisions and tradeoffs to the people who will use the work.', 'Write a short decision record with the problem, options, and reason for your choice.', 'https://developers.google.com/tech-writing'],
  ['Version control', 'Software engineering', 'Track changes and coordinate reviews with Git.', 'Make a branch, write a focused commit, and review the diff.', 'https://git-scm.com/book/en/v2'],
] as const

export async function seedProductDemo(db: PrismaClient, password: string) {
  if (password.length < 12 || password.length > 256) throw new Error('Use a fictional product-demo password of 12–256 characters.')
  const passwordHash = await hashPassword(password)
  await db.$transaction(async (tx) => {
    const student = await tx.student_profiles.findUnique({
      where: { user_id: demoAccounts[0].userId }, select: { program_id: true },
    })
    if (!student) throw new Error('Provision the original GradPath student fixtures first.')
    const programId = student.program_id ?? (await tx.programs.upsert({
      where: { program_name_degree_level: { program_name: 'GradPath Computing Demo', degree_level: 'masters' } },
      create: { program_name: 'GradPath Computing Demo', degree_level: 'masters', required_credits: 30, publication_status: 'published' },
      update: {},
    })).program_id
    const accounts = new Map<string, bigint>()
    for (const person of people) {
      const email = `${person.email}@gradpath.example.invalid`
      const existing = await tx.users.findUnique({ where: { university_email: email }, select: { id: true, auth_provider: true, role: true } })
      if (existing && (existing.auth_provider !== demoProvider || existing.role !== person.role)) {
        throw new Error('A non-fixture account uses a product-demo email address.')
      }
      const user = await tx.users.upsert({
        where: { university_email: email },
        create: { university_email: email, full_name: person.name, role: person.role, auth_provider: demoProvider,
          account_status: 'active', password_hash: passwordHash },
        update: { password_hash: passwordHash, account_status: 'active' }, select: { id: true },
      })
      await tx.student_sessions.deleteMany({ where: { user_id: user.id } })
      accounts.set(person.email, user.id)
      if (person.status) {
        await tx.student_profiles.upsert({
          where: { user_id: user.id },
          create: { user_id: user.id, preferred_name: person.name, student_status: person.status,
            ...(person.email !== 'prospective' && { program_id: programId }) },
          update: {},
        })
      }
    }

    const courses = []
    for (const [course_code, title, description, learning_outcomes] of courseFixtures) {
      courses.push(await tx.courses.upsert({
        where: { course_code }, create: { course_code, title, description, learning_outcomes, credits: 3, publication_status: 'published' },
        update: {}, select: { course_id: true },
      }))
    }
    for (const [index, course] of courses.entries()) {
      const key = { program_id: programId, course_id: course.course_id }
      await tx.program_courses.upsert({ where: { program_id_course_id: key },
        create: { ...key, requirement_type: index < 4 ? 'required' : 'elective' }, update: {} })
    }
    for (const [course, previous] of [[1, 0], [5, 1]] as const) {
      const key = { course_id: courses[course].course_id, prerequisite_course_id: courses[previous].course_id }
      await tx.course_prerequisites.upsert({ where: { course_id_prerequisite_course_id: key }, create: key, update: {} })
    }

    const year = new Date().getUTCFullYear()
    const date = (days: number) => new Date(new Date(new Date().toISOString().slice(0, 10)).getTime() + days * 86400000)
    const terms = []
    for (const [term_name, start, end] of [['GradPath current term', -45, 35], ['GradPath next term', 60, 165], ['GradPath later term', 180, 285]] as const) {
      terms.push(await tx.terms.upsert({
        where: { term_name_academic_year: { term_name, academic_year: year } },
        create: { term_name, academic_year: year, start_date: date(start), end_date: date(end) },
        update: {}, select: { term_id: true },
      }))
    }
    for (const [termIndex, term] of terms.entries()) {
      for (const [index, course] of courses.entries()) {
        if (termIndex === 0 && index > 2) continue
        for (const section of termIndex === 1 && index === 1 ? ['01', '02'] : ['01']) {
          const key = { course_id: course.course_id, term_id: term.term_id, section }
          const offering = await tx.course_offerings.upsert({
            where: { course_id_term_id_section: key },
            create: { ...key, delivery_mode: index === 4 ? 'online' : 'in_person' },
            update: {}, select: { offering_id: true },
          })
          if (index !== 4 && !(await tx.meeting_times.count({ where: offering }))) {
            const hours = section === '02' ? 17 : 9 + index
            await tx.meeting_times.create({ data: {
              ...offering, weekday: 1 + index % 5,
              start_time: new Date(Date.UTC(1970, 0, 1, hours)),
              end_time: new Date(Date.UTC(1970, 0, 1, hours + 1, 15)),
            } })
          }
        }
      }
    }

    for (const owner of [demoAccounts[0].userId, accounts.get('returning')!, accounts.get('alumni')!]) {
      for (const [index, completion_status] of [[0, 'completed'], [2, 'in_progress']] as const) {
        if (owner === accounts.get('alumni') && completion_status === 'in_progress') continue
        const key = { student_user_id: owner, course_id: courses[index].course_id }
        if (!(await tx.course_history.count({ where: key }))) {
          await tx.course_history.create({ data: { ...key, term_id: terms[0].term_id, completion_status,
            earned_credits: completion_status === 'completed' ? 3 : 0 } })
        }
      }
    }

    const ended = { advisor_user_id: accounts.get('other-advisor')!, student_user_id: demoAccounts[0].userId }
    await tx.advisor_assignments.upsert({ where: { advisor_user_id_student_user_id: ended },
      create: { ...ended, assigned_at: date(-30), ended_at: date(-1) }, update: {} })

    const advisor = accounts.get('advisor')!
    for (const owner of [demoAccounts[0].userId, accounts.get('returning')!]) {
      const key = { advisor_user_id: advisor, student_user_id: owner }
      await tx.advisor_assignments.upsert({ where: { advisor_user_id_student_user_id: key }, create: { ...key, assigned_at: date(-1) }, update: {} })
    }

    for (const [index, [skill_name, category, description, next_step, resource_url]] of skills.entries()) {
      const skill = await tx.skills.upsert({
        where: { skill_name }, create: { skill_name, category, description, next_step, resource_url }, update: {},
      })
      const key = { skill_id: skill.skill_id, course_id: courses[index === 1 ? 2 : index === 2 ? 4 : 0].course_id }
      await tx.course_skills.upsert({ where: { course_id_skill_id: key }, create: key, update: {} })
    }

    const review = { student_user_id: accounts.get('alumni')!, course_id: courses[0].course_id, product_slot: 1 }
    await tx.course_reviews.upsert({
      where: { student_user_id_course_id_product_slot: review },
      create: { ...review, rating: 4, workload_rating: 3, difficulty_rating: 4, reading_rating: 3, testing_rating: 2, group_work_rating: 4,
        moderation_status: 'approved', review_text: 'The fictional design review exercise helped me explain security tradeoffs.' },
      update: {},
    })
  }, { timeout: 20000 })
}
