/** UGC Bangladesh uniform grading scale. */
export const GRADES = [
    { letter: 'A+', point: 4.0, marks: '80 and above' },
    { letter: 'A', point: 3.75, marks: '75 to 79' },
    { letter: 'A-', point: 3.5, marks: '70 to 74' },
    { letter: 'B+', point: 3.25, marks: '65 to 69' },
    { letter: 'B', point: 3.0, marks: '60 to 64' },
    { letter: 'B-', point: 2.75, marks: '55 to 59' },
    { letter: 'C+', point: 2.5, marks: '50 to 54' },
    { letter: 'C', point: 2.25, marks: '45 to 49' },
    { letter: 'D', point: 2.0, marks: '40 to 44' },
    { letter: 'F', point: 0, marks: 'Below 40' },
] as const;

export interface WeightedPoint { point: number; credit: number }

/** Credit-weighted average, or null when there is nothing valid to average. */
export const weightedAverage = (rows: WeightedPoint[]): number | null => {
    const valid = rows.filter((r) => Number.isFinite(r.point) && r.point >= 0 && r.point <= 4 && Number.isFinite(r.credit) && r.credit > 0);
    const credits = valid.reduce((sum, r) => sum + r.credit, 0);
    return credits === 0 ? null : valid.reduce((sum, r) => sum + r.point * r.credit, 0) / credits;
};
