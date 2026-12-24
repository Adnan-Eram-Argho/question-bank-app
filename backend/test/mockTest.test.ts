/// <reference types="node" />
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMockTest } from '../src/lib/mockTest';
import { parseSubmission } from '../src/lib/submission';

const q = { question: 'Q', options: ['a', 'b', 'c', 'd'], answer: 1, explanation: 'x' };

test('mock test drops malformed questions and rejects a short test', () => {
  const bad = [{ ...q, answer: 4 }, { ...q, options: ['a', 'a', 'b', 'c'] }, { ...q, options: ['a'] }, null];
  assert.equal(parseMockTest(JSON.stringify({ questions: [...bad, q, q, q, q, q] })).length, 5);
  assert.throws(() => parseMockTest(JSON.stringify({ questions: [q, ...bad] })));
  assert.throws(() => parseMockTest('null'));
});

test('student submission needs every field and a known faculty', () => {
  const form = { faculty: 'ASVM', level: 'Level-1', semester: 'Semester-I', course_name: ' Anatomy ', question_type: 'Theory' };
  assert.equal(parseSubmission(form)?.course_name, 'Anatomy');
  assert.equal(parseSubmission(form)?.exam_year, null);
  assert.equal(parseSubmission({ ...form, exam_year: '2022' })?.exam_year, 2022);
  for (const wrong of [{ exam_year: 'abc' }, { faculty: 'Law' }, { course_name: '' }, { level: 5 }]) {
    assert.equal(parseSubmission({ ...form, ...wrong }), null);
  }
});
