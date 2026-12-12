import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectCandidateName, detectJobDetails } from '../web/src/document-details.mjs';

test('job title and company from a structured header', () => {
  assert.deepEqual(detectJobDetails('Position: Product Owner\r\nEmployer: Example & Co.'), {
    title: 'Product Owner', company: 'Example & Co.',
  });
});
test('job title and employer from an at-style heading', () => {
  assert.deepEqual(detectJobDetails('Data Analyst at Acme\nResponsibilities\nAnalyze data.'), {
    title: 'Data Analyst', company: 'Acme',
  });
});
test('job importer leaves an uncertain company blank', () => {
  assert.deepEqual(detectJobDetails('Frontend Developer\nRemote\nRequired skills\nJavaScript'), {
    title: 'Frontend Developer', company: '',
  });
});
test('job importer does not infer details from body text', () => {
  assert.deepEqual(detectJobDetails('Responsibilities\nData Analyst at Acme'), { title: '', company: '' });
});
test('name detected from resume header', () => {
  assert.equal(detectCandidateName('RESUME\n\nRen\nFrontend Developer / Pune / ren@example.com\nProfile'), 'Ren');
});
test('name retains Unicode and apostrophe', () => {
  assert.equal(detectCandidateName("Candidate name: Élodie O'Neil\nSkills\nReact"), "Élodie O'Neil");
});
test('uncertain candidate is not guessed', () => {
  assert.equal(detectCandidateName('Frontend Developer\ncontact@example.com\nExperience\nAnother Person'), '');
});
test('empty document safely returns empty details', () => {
  assert.equal(detectCandidateName(''), '');
  assert.deepEqual(detectJobDetails(''), { title: '', company: '' });
});
