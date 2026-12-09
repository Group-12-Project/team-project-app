export interface PathwayCourse {
  code: string
  title: string
  credits: number
  category: string
  prerequisites: string[]
}

export const defaultCourses: PathwayCourse[]
export function normalizeCourseCode(code: unknown): string
export function calculateProgress(input: { completedCourses?: string[]; requiredCourses?: PathwayCourse[] }): {
  totalRequired: number; completed: number; remaining: string[]; percentage: number
}
export function getNextCourses(input: { completedCourses?: string[]; requiredCourses?: PathwayCourse[]; limit?: number }):
  Omit<PathwayCourse, 'prerequisites'>[]
export function generateSemesterPlan(input: { completedCourses?: string[]; requiredCourses?: PathwayCourse[]; creditsPerSemester?: number }):
  { semester: number; courses: Omit<PathwayCourse, 'prerequisites'>[]; credits: number }[]
