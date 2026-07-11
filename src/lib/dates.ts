/**
 * Date utility helpers for Sprintify.
 */

/**
 * Returns the Monday and Sunday dates representing the boundaries
 * of the current week (Monday 00:00:00 to Sunday 23:59:59).
 */
export function getThisWeekRange(refDate = new Date()) {
  const day = refDate.getDay();
  // In JS, getDay() returns: 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  // Calculate difference to Monday
  const diffToMonday = day === 0 ? -6 : 1 - day;
  
  const monday = new Date(refDate);
  monday.setDate(refDate.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  return { monday, sunday };
}

/**
 * Checks if a date string (YYYY-MM-DD) falls within the current week (Mon-Sun).
 */
export function isCompletedThisWeek(completedDateStr: string | null | undefined): boolean {
  if (!completedDateStr) return false;
  try {
    const { monday, sunday } = getThisWeekRange();
    
    // Parse YYYY-MM-DD in local time
    const [year, month, day] = completedDateStr.split('-').map(Number);
    const completedDate = new Date(year, month - 1, day, 12, 0, 0, 0); // use noon to avoid timezone shifts
    
    return completedDate >= monday && completedDate <= sunday;
  } catch {
    return false;
  }
}
