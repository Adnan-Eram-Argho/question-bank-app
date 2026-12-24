import SEO from '../components/SEO';
import { TrashIcon } from '../components/icons';
import { GRADES, weightedAverage } from '../lib/gpa';
import { useLocalStore } from '../lib/localStore';

interface Row { id: number; name: string; point: string; credit: string }
interface SheetProps { storeKey: string; initial: Row[]; title: string; help: string; nameLabel: string; resultLabel: string; byGrade: boolean }

const COURSE_ROWS: Row[] = [1, 2, 3, 4].map((id) => ({ id, name: '', point: '', credit: '3' }));
const SEMESTER_ROWS: Row[] = [1, 2].map((id) => ({ id, name: '', point: '', credit: '' }));
const FIELD = 'min-h-11 w-full rounded-md border border-border-subtle bg-surface-canvas px-3 text-text-primary placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary';
const BUTTON = 'min-h-11 rounded-md border border-border-subtle px-4 text-sm font-semibold text-text-primary transition-colors hover:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2';

const Sheet = ({ storeKey, initial, title, help, nameLabel, resultLabel, byGrade }: SheetProps) => {
    const [rows, setRows] = useLocalStore(storeKey, initial);
    const edit = (id: number, change: Partial<Row>) => setRows((list) => list.map((r) => (r.id === id ? { ...r, ...change } : r)));
    const average = weightedAverage(rows.filter((r) => r.point !== '').map((r) => ({ point: Number(r.point), credit: Number(r.credit) })));

    return (
        <section className="space-y-4 rounded-lg border border-border-subtle bg-surface-card p-4 sm:p-6">
            <div>
                <h2 className="text-xl font-semibold text-text-primary">{title}</h2>
                <p className="text-sm text-text-muted">{help}</p>
            </div>
            <div className="space-y-3">
                {rows.map((row, i) => (
                    <div key={row.id} className="grid grid-cols-[1fr_1fr_2.75rem] gap-2 sm:grid-cols-[2fr_1fr_1fr_2.75rem]">
                        <input className={`${FIELD} col-span-3 sm:col-span-1`} value={row.name} placeholder={`${nameLabel} ${i + 1}`} aria-label={`${nameLabel} ${i + 1} name`} onChange={(e) => edit(row.id, { name: e.target.value })} />
                        {byGrade ? (
                            <select className={FIELD} value={row.point} aria-label={`${nameLabel} ${i + 1} grade`} onChange={(e) => edit(row.id, { point: e.target.value })}>
                                <option value="">Grade</option>
                                {GRADES.map((g) => <option key={g.letter} value={String(g.point)}>{g.letter} ({g.point.toFixed(2)})</option>)}
                            </select>
                        ) : (
                            <input className={FIELD} type="number" min="0" max="4" step="0.01" inputMode="decimal" value={row.point} placeholder="GPA" aria-label={`${nameLabel} ${i + 1} GPA`} onChange={(e) => edit(row.id, { point: e.target.value })} />
                        )}
                        <input className={FIELD} type="number" min="0" step="0.5" inputMode="decimal" value={row.credit} placeholder="Credits" aria-label={`${nameLabel} ${i + 1} credits`} onChange={(e) => edit(row.id, { credit: e.target.value })} />
                        <button type="button" aria-label={`Remove ${nameLabel} ${i + 1}`} onClick={() => setRows((list) => list.filter((r) => r.id !== row.id))} className="inline-flex h-11 w-11 items-center justify-center rounded-md text-text-muted hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
                            <TrashIcon />
                        </button>
                    </div>
                ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
                <div className="flex gap-2">
                    <button type="button" className={BUTTON} onClick={() => setRows((list) => [...list, { id: Math.max(0, ...list.map((r) => r.id)) + 1, name: '', point: '', credit: byGrade ? '3' : '' }])}>Add {nameLabel.toLowerCase()}</button>
                    <button type="button" className={BUTTON} onClick={() => setRows(() => initial)}>Clear</button>
                </div>
                <p className="text-text-muted" aria-live="polite">
                    {resultLabel} <span className="ml-2 text-3xl font-semibold text-brand-primary">{average === null ? '0.00' : average.toFixed(2)}</span>
                </p>
            </div>
        </section>
    );
};

const CgpaCalculator = () => (
    <div className="mx-auto max-w-3xl space-y-8">
        <SEO title="SAU CGPA Calculator | GPA by Course and Semester" description="Free GPA and CGPA calculator for Sher-e-Bangla Agricultural University students. Works in your browser and saves on your device." canonicalPath="/cgpa-calculator" />
        <header className="space-y-2">
            <h1 className="text-3xl font-semibold text-text-primary">CGPA calculator</h1>
            <p className="text-text-muted">Your entries stay on this device. This is an estimate; your official transcript is final.</p>
        </header>
        <Sheet storeKey="sau:gpa" initial={COURSE_ROWS} title="Semester GPA" help="Choose the grade and credit hours of each course." nameLabel="Course" resultLabel="GPA" byGrade />
        <Sheet storeKey="sau:cgpa" initial={SEMESTER_ROWS} title="Overall CGPA" help="Enter the GPA and total credit hours of each semester." nameLabel="Semester" resultLabel="CGPA" byGrade={false} />
        <section className="rounded-lg border border-border-subtle bg-surface-card p-4 sm:p-6">
            <h2 className="mb-3 text-xl font-semibold text-text-primary">Grading scale</h2>
            <table className="w-full text-left text-sm text-text-primary">
                <thead className="text-text-muted"><tr><th className="py-2 font-medium">Marks (%)</th><th className="font-medium">Grade</th><th className="font-medium">Point</th></tr></thead>
                <tbody>
                    {GRADES.map((g) => <tr key={g.letter} className="border-t border-border-subtle"><td className="py-2">{g.marks}</td><td>{g.letter}</td><td>{g.point.toFixed(2)}</td></tr>)}
                </tbody>
            </table>
        </section>
    </div>
);

export default CgpaCalculator;
