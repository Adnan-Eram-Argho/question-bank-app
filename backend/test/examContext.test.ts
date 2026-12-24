/// <reference types="node" />
import test from 'node:test';
import assert from 'node:assert/strict';
import { courseCodeIn, buildExamContext, findCourse, questionCounts, relevantPapers, withExamKind } from '../src/lib/examContext';

const AEC = 'Agricultural Economics';
const courses = [
  { faculty: AEC, course_name: 'Micro Economics-I', course_code: 'AECO 105' },
  { faculty: AEC, course_name: 'Micro Economics-II', course_code: 'AECO 203' },
  { faculty: 'Agriculture', course_name: 'Olericulture', course_code: 'HORT 305' },
];
const name = (texts: string[]) => findCourse(texts, courses, AEC)?.course_name;

test('finds the course by name or code', () => {
  assert.equal(name(['micro economics ii te kon chapter important?']), 'Micro Economics-II');
  assert.equal(name(['Micro Economics-I question']), 'Micro Economics-I');
  assert.equal(name(['AECO-203 er question dao']), 'Micro Economics-II');
  assert.equal(name(['aeco203']), 'Micro Economics-II');
});

test('newest text wins, other faculties are a fallback, unknown courses do not match', () => {
  assert.equal(name(['ar kon chapter?', 'Micro Economics-I']), 'Micro Economics-I');
  assert.equal(name(['hort 305 e ki ki asche?']), 'Olericulture');
  assert.equal(name(['ento 275 e ki ki asche?']), undefined);
  assert.equal(name(['hello']), undefined);
});

test('context stays inside the size limit and shows missing years', () => {
  const papers = Array.from({ length: 20 }, () => ({ question_type: 'Theory', exam_year: null, body: 'x'.repeat(6000) }));
  const text = buildExamContext('Micro Economics-I', papers);
  assert.ok(text.length < 15_000);
  assert.match(text, /year: not printed/);
  const mixed = buildExamContext('X', [{ ...papers[0], body: 'y'.repeat(9000) }, { ...papers[0], body: `${'z'.repeat(50)}END` }, { ...papers[0], body: 'w'.repeat(9000) }]);
  assert.match(mixed, /zEND/);
  assert.equal(mixed.match(/[yw] \[cut\]/g)?.length, 2);
});

test('mid, final and unknown papers are kept in separate groups', () => {
  const paper = (body: string) => ({ question_type: 'Theory', exam_year: 2025, body });
  const text = buildExamContext('Crop Protection-I', [
    paper(withExamKind('final', 'IPM')), paper(withExamKind('mid', 'pests')), paper(withExamKind('final', 'ET')), paper('old row'), paper(withExamKind('guess', 'odd')),
  ]);
  assert.match(text, /MID EXAM 1, FINAL EXAM 2, EXAM NOT KNOWN 2/);
  assert.match(text, /=== FINAL EXAM: 2 papers ===[\s\S]*IPM[\s\S]*ET/);
  assert.doesNotMatch(text, /\[Exam:/);
});

test('a named exam or year narrows the papers, otherwise all are used', () => {
  const list = [['final', 2022], ['final', 2021], ['mid', 2022]].map(([kind, exam_year]) => ({ question_type: 'Theory', exam_year: Number(exam_year), body: withExamKind(kind, 'q') }));
  const count = (q: string) => relevantPapers(list, q).length;
  assert.deepEqual(['ki ki asche?', 'final e ki asche', 'final 2022', 'mid', '2022 er proshno', 'class test', '2015', 'ফাইনাল'].map(count), [3, 2, 1, 1, 2, 3, 3, 2]);
});

test('questions are counted per block', () => {
  const paper = { question_type: 'Theory', exam_year: 2026, body: withExamKind('final', 'Group-A\nAnswer any 1\n1. a\n2. b\n\nGroup-B\n1. c') };
  assert.match(questionCounts([paper]), /2026: 3 questions \(Group-A 2, Group-B 1\)/);
  assert.equal(questionCounts(Array(5).fill(paper)), '');
});

test('course codes are recognised, ordinary numbers are not', () => {
  for (const [text, code] of [['ento 276 theke ki ki aste pare?', 'ENTO 276'], ['AGBM-459', 'AGBM-459'], ['hort305?', 'HORT305']]) {
    assert.equal(courseCodeIn(text), code);
  }
  for (const text of ['top 100 questions', 'npk 200 kg', 'exam 2023', 'explain demand curve', 'ph 7']) {
    assert.equal(courseCodeIn(text), null);
  }
});

test('"2" and "II" mean the same course', () => {
  const list = ['Crop Protection-I', 'Crop Protection-II'].map((course_name) => ({ faculty: 'Agricultural Economics', course_name, course_code: null }));
  const find = (text: string) => findCourse([text], list, 'Agricultural Economics')?.course_name;
  assert.equal(find('crop protection 2 er kon chapter important?'), 'Crop Protection-II');
  assert.equal(find('Crop Protection I'), 'Crop Protection-I');
  assert.equal(find('crop protection'), undefined);
});
